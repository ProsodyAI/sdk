import type {
  BargeInEvent,
  ConfigAckEvent,
  DirectiveEvent,
  FrameAckEvent,
  IdentityResolvedEvent,
  LiveEntitySpanEvent,
  LiveIntonationPhraseEvent,
  LiveProminenceEvent,
  MomentRecordEvent,
  ProsodyEvent,
  ServerErrorEvent,
  SessionEndEvent,
  SpeakerProfilesEvent,
  SpeakerUpdateEvent,
  StateDeltaEvent,
  SynthesisReferenceConsentAckEvent,
  SynthesisReferenceStatusEvent,
  TranscriptRevisionEvent,
  TranscriptUpdateEvent,
  TurnBoundaryEvent,
  VoiceProfileUpdateAckEvent,
  WarningEvent,
} from '../types/index.js';
import { isProsodyEventType, parseProsodyEvent } from './events.js';
import { errorFromRealtimeClose, errorFromRealtimeEvent } from '../client/errors.js';
import { VoiceFrame } from '../analysis/step.js';
import type { Conversation } from '../conversation/index.js';

export type RealtimeEncoding = 'pcm16' | 'linear16' | 'opus';

/** What a live session asks the listening side to do with its audio. */
export type ListeningCapability = 'transcription' | 'diarization' | 'acoustic_state';

export interface ProsodyRealtimeConfig {
  apiKey: string;
  baseUrl?: string;
  sessionId?: string;
  /** Defaults to pcm16 at 16 kHz mono for live analysis ingress. */
  encoding?: RealtimeEncoding;
  sampleRate?: number;
  /** Required when encoding is opus (`ogg` or `webm`). */
  container?: 'ogg' | 'webm';
  analysisMode?: string;
  source?: string;
  /** Match demo stream-file seek: analysis clock starts at this offset. */
  sourceOffsetMs?: number;
  /** Analysis chunk length in seconds. Defaults to 1. */
  chunkSeconds?: number;
  /**
   * The capabilities this session runs. Omit for all of them. A session
   * without `acoustic_state` is transcribed (and diarized, if asked) without
   * the acoustic model, which is what a telephone line usually wants.
   */
  capabilities?: ListeningCapability[];
  /**
   * Whether the listening session tracks and persists cross-session speaker
   * identity lineages (`track_speaker`). Defaults to the server default
   * (`true`) when omitted; set `false` for read-only observers.
   */
  trackSpeaker?: boolean;
  /** WebSocket constructor. Inject in tests; defaults to global WebSocket. */
  WebSocketImpl?: typeof WebSocket;
}

export interface ProsodyRealtimeHandlers {
  onConfigAck?: (event: ConfigAckEvent) => void;
  onDirective?: (event: DirectiveEvent) => void;
  onVoiceFrame?: (frame: VoiceFrame) => void;
  conversation?: Conversation;
  onTranscriptUpdate?: (event: TranscriptUpdateEvent) => void;
  /** The second pass settled a span; its words replace the streamed ones. */
  onTranscriptRevision?: (event: TranscriptRevisionEvent) => void;
  onSpeakerUpdate?: (event: SpeakerUpdateEvent) => void;
  onSpeakerProfiles?: (event: SpeakerProfilesEvent) => void;
  /** Committed person resolution, with recalled δ_t moments attached. */
  onIdentityResolved?: (event: IdentityResolvedEvent) => void;
  /** The lane's state moved decisively against its own baseline. */
  onStateDelta?: (event: StateDeltaEvent) => void;
  /** One committed turn joined to the state movement over its span. */
  onMomentRecord?: (event: MomentRecordEvent) => void;
  /** The model committed the floor passing between voices. */
  onTurnBoundary?: (event: TurnBoundaryEvent) => void;
  /** A second voice entered against held speech. */
  onBargeIn?: (event: BargeInEvent) => void;
  /** ProsodySSM committed a spoken entity span. */
  onEntitySpan?: (event: LiveEntitySpanEvent) => void;
  /** ProsodySSM committed an intonation phrase boundary. */
  onIntonationPhrase?: (event: LiveIntonationPhraseEvent) => void;
  /** ProsodySSM committed a prominent/stressed span. */
  onProminence?: (event: LiveProminenceEvent) => void;
  /** Voice-reference capture progress for one speaker, and its consent state. */
  onSynthesisReferenceStatus?: (event: SynthesisReferenceStatusEvent) => void;
  /** Reply to a synthesis-reference consent update control frame. */
  onSynthesisReferenceConsentAck?: (event: SynthesisReferenceConsentAckEvent) => void;
  /** Reply to a `voice_profile_update` control frame. */
  onVoiceProfileUpdateAck?: (event: VoiceProfileUpdateAckEvent) => void;
  onSessionEnd?: (event: SessionEndEvent) => void;
  /** Fired on `frame_ack` (and after directives) for paced file replay. */
  onFrameAck?: (event: FrameAckEvent) => void;
  onWarning?: (event: WarningEvent) => void;
  onServerError?: (event: ServerErrorEvent) => void;
  onEvent?: (event: ProsodyEvent | Record<string, unknown>) => void;
  onError?: (error: Error) => void;
  onClose?: (code: number, reason: string) => void;
}

/**
 * Lower-level live analysis client for `WS /v1/stream/realtime`. Requires a
 * developer `psk_*` key, so it belongs on trusted servers and Node workers.
 */
export class ProsodyRealtimeStream {
  private readonly config: ProsodyRealtimeConfig;
  private readonly handlers: ProsodyRealtimeHandlers;
  private socket: WebSocket | null = null;
  private opened = false;
  private closed = false;

  constructor(config: ProsodyRealtimeConfig, handlers: ProsodyRealtimeHandlers = {}) {
    if (!config.apiKey) {
      throw new Error('ProsodyRealtimeStream requires apiKey');
    }
    this.config = config;
    this.handlers = handlers;
  }

  get sessionId(): string | undefined {
    return this.config.sessionId;
  }

  get readyState(): number {
    return this.socket?.readyState ?? WebSocket.CLOSED;
  }

  /** Open the socket and send the config frame. Resolves on `config_ack`. */
  connect(signal?: AbortSignal): Promise<ConfigAckEvent> {
    if (this.socket) {
      return Promise.reject(new Error('ProsodyRealtimeStream already connected'));
    }
    if (signal?.aborted) {
      return Promise.reject(signal.reason instanceof Error ? signal.reason : new Error('Connection aborted'));
    }
    const WS = this.config.WebSocketImpl ?? WebSocket;
    if (!WS) {
      return Promise.reject(new Error('WebSocket is not available in this runtime'));
    }

    const url = realtimeWsUrl(this.config.baseUrl ?? 'https://api.prosodyai.app');
    const socket = new WS(url);
    this.socket = socket;
    this.closed = false;

    return new Promise((resolve, reject) => {
      let settled = false;

      const onAbort = () => {
        this.close(1000, 'aborted');
        fail(signal?.reason instanceof Error ? signal.reason : new Error('Connection aborted'));
      };

      const cleanupAbort = () => {
        signal?.removeEventListener('abort', onAbort);
      };

      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        cleanupAbort();
        reject(error);
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      socket.onopen = () => {
        this.opened = true;
        try {
          socket.send(JSON.stringify(this.buildConfig()));
        } catch (error) {
          fail(toError(error));
        }
      };

      socket.onmessage = (event) => {
        try {
          const payload = decodeSocketData(event.data);
          if (!isRecord(payload) || typeof payload.type !== 'string') {
            return;
          }
          this.handlers.onEvent?.(payload as ProsodyEvent | Record<string, unknown>);

          if (payload.type === 'config_ack') {
            const ack = payload as unknown as ConfigAckEvent;
            if (!settled) {
              settled = true;
              cleanupAbort();
              resolve(ack);
            }
            this.handlers.onConfigAck?.(ack);
            return;
          }

          if (payload.type === 'frame_ack') {
            this.handlers.onFrameAck?.(payload as unknown as FrameAckEvent);
            return;
          }

          if (isProsodyEventType(payload.type)) {
            // Wire events may omit generation/seq; parseProsodyEvent allows that.
            const parsed = parseProsodyEvent(payload);
            this.dispatch(parsed);
            if (payload.type === 'error' && !settled) {
              fail(errorFromRealtimeEvent(payload));
            }
          }
        } catch (error) {
          const err = toError(error);
          this.handlers.onError?.(err);
          if (!settled) fail(err);
        }
      };

      socket.onerror = () => {
        fail(new Error('ProsodyRealtimeStream WebSocket error'));
      };

      socket.onclose = (event) => {
        this.closed = true;
        this.opened = false;
        cleanupAbort();
        this.handlers.onClose?.(event.code, event.reason);
        if (!settled) {
          fail(errorFromRealtimeClose(event.code, event.reason));
        }
      };
    });
  }

  /** Send mono PCM16 (or Opus container) audio bytes. */
  sendAudio(chunk: ArrayBuffer | Uint8Array | Buffer | Int16Array): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      throw new Error('ProsodyRealtimeStream is not open');
    }
    if (chunk instanceof Int16Array) {
      this.socket.send(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
      return;
    }
    if (chunk instanceof Uint8Array) {
      this.socket.send(chunk);
      return;
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(chunk)) {
      this.socket.send(chunk);
      return;
    }
    this.socket.send(chunk);
  }

  /** Ask the server for `session_end` and close after. */
  end(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type: 'end' }));
  }

  /** Send one JSON control frame as a text message (e.g. `voice_profile_update`). */
  sendControl(message: Record<string, unknown>): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify(message));
  }

  /** Label a committed speaker lane on this live session. */
  sendVoiceProfileUpdate(speakerId: string, displayName: string): void {
    this.sendControl({
      type: 'voice_profile_update',
      speaker_id: speakerId,
      display_name: displayName,
    });
  }

  /** Grant or withdraw synthesis-reference capture consent on this live session. */
  sendSynthesisReferenceConsent(params: {
    action: 'grant' | 'withdraw';
    speakerId: string;
    consentGrantId?: string;
    version?: string;
    purpose?: string;
    retentionSeconds?: number;
  }): void {
    this.sendControl({
      type: 'synthesis_reference.consent',
      action: params.action,
      speaker_id: params.speakerId,
      ...(params.consentGrantId !== undefined ? { consent_grant_id: params.consentGrantId } : {}),
      ...(params.version !== undefined ? { version: params.version } : {}),
      ...(params.purpose !== undefined ? { purpose: params.purpose } : {}),
      ...(params.retentionSeconds !== undefined ? { retention_seconds: params.retentionSeconds } : {}),
    });
  }

  close(code = 1000, reason = 'client_close'): void {
    if (this.closed || !this.socket) return;
    this.closed = true;
    try {
      this.socket.close(code, reason);
    } catch {
      // ignore
    }
    this.socket = null;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.close();
  }

  private buildConfig(): Record<string, unknown> {
    const encoding = (this.config.encoding ?? 'pcm16').toLowerCase() as RealtimeEncoding;
    const sampleRate = this.config.sampleRate ?? 16_000;
    const config: Record<string, unknown> = {
      type: 'config',
      api_key: this.config.apiKey,
      encoding,
      sample_rate: sampleRate,
      source: this.config.source ?? 'sdk',
    };
    if (this.config.sessionId) config.session_id = this.config.sessionId;
    if (this.config.analysisMode) config.analysis_mode = this.config.analysisMode;
    if (this.config.sourceOffsetMs != null) {
      config.source_offset_ms = this.config.sourceOffsetMs;
    }
    if (this.config.chunkSeconds != null) {
      config.chunk_seconds = this.config.chunkSeconds;
    }
    if (encoding === 'opus') {
      config.container = this.config.container ?? 'ogg';
    }
    if (this.config.capabilities?.length) {
      config.capabilities = this.config.capabilities;
    }
    if (typeof this.config.trackSpeaker === 'boolean') {
      config.track_speaker = this.config.trackSpeaker;
    }
    return config;
  }

  private dispatch(event: ProsodyEvent): void {
    switch (event.type) {
      case 'directive': {
        this.handlers.onDirective?.(event);
        const frame = VoiceFrame.fromDirective(event);
        this.handlers.onVoiceFrame?.(frame);
        this.handlers.conversation?.apply(event);
        break;
      }
      case 'transcript_update':
        this.handlers.onTranscriptUpdate?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'transcript_revision':
        this.handlers.onTranscriptRevision?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'speaker_update':
        this.handlers.onSpeakerUpdate?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'speaker_profiles':
        this.handlers.onSpeakerProfiles?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'identity_resolved':
        this.handlers.onIdentityResolved?.(event);
        break;
      case 'state_delta':
        this.handlers.onStateDelta?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'moment_record':
        this.handlers.onMomentRecord?.(event);
        break;
      case 'turn_boundary':
        this.handlers.onTurnBoundary?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'barge_in':
        this.handlers.onBargeIn?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'entity_span':
        this.handlers.onEntitySpan?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'intonation_phrase':
        this.handlers.onIntonationPhrase?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'prominence':
        this.handlers.onProminence?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'synthesis_reference_status':
        this.handlers.onSynthesisReferenceStatus?.(event);
        break;
      case 'synthesis_reference.consent_ack':
        this.handlers.onSynthesisReferenceConsentAck?.(event);
        break;
      case 'voice_profile_update_ack':
        this.handlers.onVoiceProfileUpdateAck?.(event);
        break;
      case 'session_end':
        this.handlers.onSessionEnd?.(event);
        this.handlers.conversation?.apply(event);
        break;
      case 'warning':
        this.handlers.onWarning?.(event);
        break;
      case 'error':
        this.handlers.onServerError?.(event);
        break;
    }
  }
}

export function realtimeWsUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/$/, '');
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) {
    return `${trimmed}/v1/stream/realtime`;
  }
  if (trimmed.startsWith('https://')) {
    return `wss://${trimmed.slice('https://'.length)}/v1/stream/realtime`;
  }
  if (trimmed.startsWith('http://')) {
    return `ws://${trimmed.slice('http://'.length)}/v1/stream/realtime`;
  }
  return `wss://${trimmed}/v1/stream/realtime`;
}

function decodeSocketData(data: unknown): unknown {
  if (typeof data === 'string') return JSON.parse(data);
  if (data instanceof ArrayBuffer) {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(data)));
  }
  if (ArrayBuffer.isView(data)) {
    return JSON.parse(new TextDecoder().decode(data as ArrayBufferView as Uint8Array));
  }
  // Node ws may deliver Buffer
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(data)) {
    return JSON.parse(data.toString('utf8'));
  }
  throw new Error('Unsupported WebSocket message type');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
