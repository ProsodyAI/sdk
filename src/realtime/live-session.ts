import { Conversation } from '../conversation/index.js';
import { errorFromRealtimeEvent } from '../client/errors.js';
import {
  ProsodyRealtimeStream,
  type ProsodyRealtimeConfig,
  type ListeningCapability,
  type RealtimeEncoding,
} from './realtime.js';
import {
  transcriptionFromConversation,
  type Transcription,
  type TranscribeOptions,
} from '../analysis/transcription.js';
import type {
  BargeInEvent,
  DirectiveEvent,
  IdentityResolvedEvent,
  LiveEntitySpanEvent,
  LiveIntonationPhraseEvent,
  LiveProminenceEvent,
  MomentRecordEvent,
  ProsodyEvent,
  SessionEndEvent,
  SpeakerProfile,
  StateDeltaEvent,
  SynthesisReferenceStatusEvent,
  TurnBoundaryEvent,
} from '../types/index.js';

export interface LiveSessionStartOptions {
  source?: string;
  sourceOffsetMs?: number;
  sampleRate?: number;
  encoding?: RealtimeEncoding;
  container?: 'ogg' | 'webm';
  analysisMode?: string;
  chunkSeconds?: number;
  sessionId?: string;
  /** The capabilities this session runs. Omit for all of them. */
  capabilities?: ListeningCapability[];
  /** Whether to track/persist cross-session speaker identity lineages (`track_speaker`). */
  trackSpeaker?: boolean;
}

export interface LiveSessionOptions {
  apiKey: string;
  baseUrl?: string;
  /** Defaults applied on {@link LiveSession.start}. */
  defaults?: LiveSessionStartOptions;
  WebSocketImpl?: typeof WebSocket;
  /** Fired after every conversation-affecting wire event. */
  onUpdate?: (session: LiveSession) => void;
  onError?: (error: Error) => void;
  onClose?: (code: number, reason: string) => void;
  /** Escape hatch for demo UI surfaces (mel, synthesis refs, …). */
  onEvent?: (event: ProsodyEvent | Record<string, unknown>) => void;
}

/**
 * Live analysis over `WS /v1/stream/realtime`: sends PCM or Opus bytes and
 * builds a {@link Conversation} from wire events.
 */
export class LiveSession implements AsyncIterable<ProsodyEvent> {
  private _conversation = new Conversation();
  private readonly options: LiveSessionOptions;
  private stream: ProsodyRealtimeStream | null = null;
  private _sessionId: string | null = null;
  private _latestDirective: DirectiveEvent | null = null;
  private _speakerProfiles: SpeakerProfile[] = [];
  private _identities = new Map<string, IdentityResolvedEvent>();
  private _momentRecords: MomentRecordEvent[] = [];
  private _turnBoundaries: TurnBoundaryEvent[] = [];
  private _bargeIns: BargeInEvent[] = [];
  private _stateDeltas: StateDeltaEvent[] = [];
  private _entitySpans: LiveEntitySpanEvent[] = [];
  private _intonationPhrases: LiveIntonationPhraseEvent[] = [];
  private _prominences: LiveProminenceEvent[] = [];
  private _synthesisReferences = new Map<string, SynthesisReferenceStatusEvent>();
  private _sessionEnd: SessionEndEvent | null = null;
  private _started = false;
  private frameWaiters: Array<() => void> = [];
  private sessionEndWaiters: Array<(event: SessionEndEvent | null) => void> = [];
  private iterators: Set<{
    queue: ProsodyEvent[];
    waiter: ((result: IteratorResult<ProsodyEvent>) => void) | null;
    done: boolean;
  }> = new Set();

  constructor(options: LiveSessionOptions) {
    if (!options.apiKey) throw new Error('LiveSession requires apiKey');
    this.options = options;
  }

  get conversation(): Conversation {
    return this._conversation;
  }

  get sessionId(): string | null {
    return this._sessionId;
  }

  get started(): boolean {
    return this._started;
  }

  get latestDirective(): DirectiveEvent | null {
    return this._latestDirective;
  }

  get speakerProfiles(): SpeakerProfile[] {
    return this._speakerProfiles;
  }

  /** Resolved durable speaker identities keyed by session-local `speaker_id`. */
  get identities(): ReadonlyMap<string, IdentityResolvedEvent> {
    return this._identities;
  }

  /** Committed turn-level moment records observed during this session. */
  get momentRecords(): readonly MomentRecordEvent[] {
    return this._momentRecords;
  }

  /** Committed `turn_boundary` conversation events observed during this session. */
  get turnBoundaries(): readonly TurnBoundaryEvent[] {
    return this._turnBoundaries;
  }

  /** Committed `barge_in` conversation events observed during this session. */
  get bargeIns(): readonly BargeInEvent[] {
    return this._bargeIns;
  }

  /** Committed `state_delta` conversation events observed during this session. */
  get stateDeltas(): readonly StateDeltaEvent[] {
    return this._stateDeltas;
  }

  /** Committed `entity_span` conversation events observed during this session. */
  get entitySpans(): readonly LiveEntitySpanEvent[] {
    return this._entitySpans;
  }

  /** Committed `intonation_phrase` conversation events observed during this session. */
  get intonationPhrases(): readonly LiveIntonationPhraseEvent[] {
    return this._intonationPhrases;
  }

  /** Committed `prominence` conversation events observed during this session. */
  get prominences(): readonly LiveProminenceEvent[] {
    return this._prominences;
  }

  /** Latest synthesis-reference capture status keyed by `speaker_id`. */
  get synthesisReferences(): ReadonlyMap<string, SynthesisReferenceStatusEvent> {
    return this._synthesisReferences;
  }

  get sessionEnd(): SessionEndEvent | null {
    return this._sessionEnd;
  }

  get readyState(): number {
    return this.stream?.readyState ?? WebSocket.CLOSED;
  }

  /** Open the socket and send the config frame. Resolves on `config_ack`. */
  async start(overrides: LiveSessionStartOptions = {}): Promise<void> {
    if (this._started) {
      await this.stop({ waitForSessionEndMs: 0 });
    }

    this._conversation = new Conversation();
    const conversation = this._conversation;
    const defaults = this.options.defaults ?? {};
    const startOpts: LiveSessionStartOptions = { ...defaults, ...overrides };

    this._sessionId = null;
    this._latestDirective = null;
    this._speakerProfiles = [];
    this._identities = new Map();
    this._momentRecords = [];
    this._turnBoundaries = [];
    this._bargeIns = [];
    this._stateDeltas = [];
    this._entitySpans = [];
    this._intonationPhrases = [];
    this._prominences = [];
    this._synthesisReferences = new Map();
    this._sessionEnd = null;
    this.clearFrameWaiters();

    const config: ProsodyRealtimeConfig = {
      apiKey: this.options.apiKey,
      baseUrl: this.options.baseUrl,
      sessionId: startOpts.sessionId,
      encoding: startOpts.encoding ?? 'pcm16',
      sampleRate: startOpts.sampleRate ?? 16_000,
      container: startOpts.container,
      analysisMode: startOpts.analysisMode,
      source: startOpts.source ?? 'sdk',
      sourceOffsetMs: startOpts.sourceOffsetMs,
      chunkSeconds: startOpts.chunkSeconds ?? 1,
      capabilities: startOpts.capabilities,
      trackSpeaker: startOpts.trackSpeaker,
      WebSocketImpl: this.options.WebSocketImpl,
    };

    const stream = new ProsodyRealtimeStream(config, {
      conversation,
      onConfigAck: (event) => {
        const id = typeof event.session_id === 'string' ? event.session_id : null;
        this._sessionId = id;
        this.emitUpdate();
      },
      onDirective: (event) => {
        this._latestDirective = event;
        this.releaseFrameWaiters();
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onFrameAck: () => {
        this.releaseFrameWaiters();
      },
      onTranscriptUpdate: (event) => {
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onTranscriptRevision: (event) => {
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onTurnBoundary: (event) => {
        this._turnBoundaries.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onBargeIn: (event) => {
        this._bargeIns.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onSpeakerUpdate: (event) => {
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      // A committed delta changes what `snapshot().moments` reports.
      onStateDelta: (event) => {
        this._stateDeltas.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onEntitySpan: (event) => {
        this._entitySpans.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onIntonationPhrase: (event) => {
        this._intonationPhrases.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onProminence: (event) => {
        this._prominences.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onSpeakerProfiles: (event) => {
        if (event.profiles?.length) this._speakerProfiles = event.profiles;
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onIdentityResolved: (event) => {
        this._identities.set(event.speaker_id, event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onMomentRecord: (event) => {
        this._momentRecords.push(event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onSynthesisReferenceStatus: (event) => {
        this._synthesisReferences.set(event.speaker_id, event);
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onSynthesisReferenceConsentAck: (event) => {
        if (event.status?.speaker_id) {
          this._synthesisReferences.set(event.status.speaker_id, {
            ...event.status,
            type: 'synthesis_reference_status',
          });
        }
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onVoiceProfileUpdateAck: (event) => {
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onWarning: (event) => {
        this.pushIteratorEvent(event);
        this.emitUpdate();
      },
      onSessionEnd: (event) => {
        this._sessionEnd = event;
        conversation.apply(event);
        this.pushIteratorEvent(event);
        this.closeIterators();
        this.resolveSessionEnd(event);
        this.emitUpdate();
      },
      onEvent: (event) => {
        this.options.onEvent?.(event);
      },
      onError: (error) => {
        this.options.onError?.(error);
      },
      onClose: (code, reason) => {
        this._started = false;
        this.releaseFrameWaiters();
        this.closeIterators();
        this.resolveSessionEnd(this._sessionEnd);
        this.options.onClose?.(code, reason);
        this.emitUpdate();
      },
      onServerError: (event) => {
        this.pushIteratorEvent(event);
        this.options.onError?.(errorFromRealtimeEvent(event));
      },
    });

    this.stream = stream;
    await stream.connect();
    this._started = true;
    this.emitUpdate();
  }

  /** Send one PCM (or Opus) audio chunk. */
  send(chunk: ArrayBuffer | Uint8Array | Buffer | Int16Array): void {
    if (!this.stream) throw new Error('LiveSession is not started');
    if (chunk instanceof Int16Array) {
      const view = new Uint8Array(
        chunk.buffer,
        chunk.byteOffset,
        chunk.byteLength,
      );
      this.stream.sendAudio(view);
      return;
    }
    this.stream.sendAudio(chunk);
  }

  /** Send one JSON control frame (e.g. `voice_profile_update`) as a text message. */
  sendControl(message: Record<string, unknown>): void {
    if (!this.stream) throw new Error('LiveSession is not started');
    this.stream.sendControl(message);
  }

  /** Label a committed speaker lane on this live session. */
  updateVoiceProfile(speakerId: string, displayName: string): void {
    if (!this.stream) throw new Error('LiveSession is not started');
    this.stream.sendVoiceProfileUpdate(speakerId, displayName);
  }

  /** Grant or withdraw synthesis-reference capture consent on this live session. */
  updateSynthesisReferenceConsent(params: {
    action: 'grant' | 'withdraw';
    speakerId: string;
    consentGrantId?: string;
    version?: string;
    purpose?: string;
    retentionSeconds?: number;
  }): void {
    if (!this.stream) throw new Error('LiveSession is not started');
    this.stream.sendSynthesisReferenceConsent(params);
  }

  /** Wait until the server acks the current analysis second. Used for paced file replay. */
  waitForFrame(timeoutMs = 10_000): Promise<void> {
    if (!this._started) {
      return Promise.reject(new Error('LiveSession is not started'));
    }
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | 0 = 0;
      const release = () => {
        if (timer) clearTimeout(timer);
        resolve();
      };
      timer = setTimeout(() => {
        this.frameWaiters = this.frameWaiters.filter((item) => item !== release);
        reject(new Error('Live analysis timed out'));
      }, timeoutMs);
      this.frameWaiters.push(release);
    });
  }

  /** Ask for `session_end`, wait for it (optional), then close the socket. */
  async stop(options: { waitForSessionEndMs?: number } = {}): Promise<SessionEndEvent | null> {
    const waitMs = options.waitForSessionEndMs ?? 20_000;
    const stream = this.stream;
    if (!stream) {
      this._started = false;
      return this._sessionEnd;
    }

    let endEvent: SessionEndEvent | null = this._sessionEnd;
    if (stream.readyState === WebSocket.OPEN) {
      const endPromise = new Promise<SessionEndEvent | null>((resolve) => {
        if (waitMs <= 0) {
          resolve(this._sessionEnd);
          return;
        }
        const timer = setTimeout(() => {
          this.sessionEndWaiters = this.sessionEndWaiters.filter((w) => w !== onEnd);
          resolve(this._sessionEnd);
        }, waitMs);
        const onEnd = (event: SessionEndEvent | null) => {
          clearTimeout(timer);
          resolve(event);
        };
        this.sessionEndWaiters.push(onEnd);
      });
      stream.end();
      endEvent = await endPromise;
    }

    stream.close();
    this.stream = null;
    this._started = false;
    this.clearFrameWaiters();
    this.emitUpdate();
    return endEvent;
  }

  /** Immediate close without waiting for session_end. */
  close(): void {
    this.stream?.close();
    this.stream = null;
    this._started = false;
    this.clearFrameWaiters();
    this.closeIterators();
    this.resolveSessionEnd(this._sessionEnd);
    this.emitUpdate();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.stop({ waitForSessionEndMs: 0 });
  }

  /**
   * Iterate over parsed live wire events (`transcript_update`, `speaker_update`,
   * `directive`, `state_delta`, `turn_boundary`, `barge_in`, `session_end`, etc.)
   * until the session ends or closes.
   */
  [Symbol.asyncIterator](): AsyncIterator<ProsodyEvent> {
    const sub: {
      queue: ProsodyEvent[];
      waiter: ((result: IteratorResult<ProsodyEvent>) => void) | null;
      done: boolean;
    } = { queue: [], waiter: null, done: false };
    this.iterators.add(sub);

    return {
      next: (): Promise<IteratorResult<ProsodyEvent>> => {
        if (sub.queue.length > 0) {
          return Promise.resolve({ value: sub.queue.shift()!, done: false });
        }
        if (sub.done) {
          return Promise.resolve({ value: undefined, done: true });
        }
        return new Promise<IteratorResult<ProsodyEvent>>((resolve) => {
          sub.waiter = resolve;
        });
      },
      return: (): Promise<IteratorResult<ProsodyEvent>> => {
        sub.done = true;
        this.iterators.delete(sub);
        if (sub.waiter) {
          const w = sub.waiter;
          sub.waiter = null;
          w({ value: undefined, done: true });
        }
        return Promise.resolve({ value: undefined, done: true });
      },
    };
  }

  /** Current turns with the same optional prosody shape as batch transcription. */
  snapshot(options?: TranscribeOptions): Transcription {
    return transcriptionFromConversation(this._conversation, options);
  }

  private pushIteratorEvent(event: ProsodyEvent): void {
    for (const sub of this.iterators) {
      if (sub.done) continue;
      if (sub.waiter) {
        const w = sub.waiter;
        sub.waiter = null;
        w({ value: event, done: false });
      } else {
        sub.queue.push(event);
      }
    }
  }

  private closeIterators(): void {
    for (const sub of this.iterators) {
      sub.done = true;
      if (sub.waiter) {
        const w = sub.waiter;
        sub.waiter = null;
        w({ value: undefined, done: true });
      }
    }
    this.iterators.clear();
  }

  private emitUpdate(): void {
    this.options.onUpdate?.(this);
  }

  private releaseFrameWaiters(): void {
    const waiters = this.frameWaiters;
    this.frameWaiters = [];
    for (const release of waiters) release();
  }

  private clearFrameWaiters(): void {
    this.frameWaiters = [];
  }

  private resolveSessionEnd(event: SessionEndEvent | null): void {
    const waiters = this.sessionEndWaiters;
    this.sessionEndWaiters = [];
    for (const resolve of waiters) resolve(event);
  }
}
