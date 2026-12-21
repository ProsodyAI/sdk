import { Conversation } from '../conversation/index.js';
import { type ListeningCapability, type RealtimeEncoding } from './realtime.js';
import { type Transcription, type TranscribeOptions } from '../analysis/transcription.js';
import type { BargeInEvent, DirectiveEvent, IdentityResolvedEvent, LiveEntitySpanEvent, LiveIntonationPhraseEvent, LiveProminenceEvent, MomentRecordEvent, ProsodyEvent, SessionEndEvent, SpeakerProfile, StateDeltaEvent, SynthesisReferenceStatusEvent, TurnBoundaryEvent } from '../types/index.js';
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
export declare class LiveSession implements AsyncIterable<ProsodyEvent> {
    private _conversation;
    private readonly options;
    private stream;
    private _sessionId;
    private _latestDirective;
    private _speakerProfiles;
    private _identities;
    private _momentRecords;
    private _turnBoundaries;
    private _bargeIns;
    private _stateDeltas;
    private _entitySpans;
    private _intonationPhrases;
    private _prominences;
    private _synthesisReferences;
    private _sessionEnd;
    private _started;
    private frameWaiters;
    private sessionEndWaiters;
    private iterators;
    constructor(options: LiveSessionOptions);
    get conversation(): Conversation;
    get sessionId(): string | null;
    get started(): boolean;
    get latestDirective(): DirectiveEvent | null;
    get speakerProfiles(): SpeakerProfile[];
    /** Resolved durable speaker identities keyed by session-local `speaker_id`. */
    get identities(): ReadonlyMap<string, IdentityResolvedEvent>;
    /** Committed turn-level moment records observed during this session. */
    get momentRecords(): readonly MomentRecordEvent[];
    /** Committed `turn_boundary` conversation events observed during this session. */
    get turnBoundaries(): readonly TurnBoundaryEvent[];
    /** Committed `barge_in` conversation events observed during this session. */
    get bargeIns(): readonly BargeInEvent[];
    /** Committed `state_delta` conversation events observed during this session. */
    get stateDeltas(): readonly StateDeltaEvent[];
    /** Committed `entity_span` conversation events observed during this session. */
    get entitySpans(): readonly LiveEntitySpanEvent[];
    /** Committed `intonation_phrase` conversation events observed during this session. */
    get intonationPhrases(): readonly LiveIntonationPhraseEvent[];
    /** Committed `prominence` conversation events observed during this session. */
    get prominences(): readonly LiveProminenceEvent[];
    /** Latest synthesis-reference capture status keyed by `speaker_id`. */
    get synthesisReferences(): ReadonlyMap<string, SynthesisReferenceStatusEvent>;
    get sessionEnd(): SessionEndEvent | null;
    get readyState(): number;
    /** Open the socket and send the config frame. Resolves on `config_ack`. */
    start(overrides?: LiveSessionStartOptions): Promise<void>;
    /** Send one PCM (or Opus) audio chunk. */
    send(chunk: ArrayBuffer | Uint8Array | Buffer | Int16Array): void;
    /** Send one JSON control frame (e.g. `voice_profile_update`) as a text message. */
    sendControl(message: Record<string, unknown>): void;
    /** Label a committed speaker lane on this live session. */
    updateVoiceProfile(speakerId: string, displayName: string): void;
    /** Grant or withdraw synthesis-reference capture consent on this live session. */
    updateSynthesisReferenceConsent(params: {
        action: 'grant' | 'withdraw';
        speakerId: string;
        consentGrantId?: string;
        version?: string;
        purpose?: string;
        retentionSeconds?: number;
    }): void;
    /** Wait until the server acks the current analysis second. Used for paced file replay. */
    waitForFrame(timeoutMs?: number): Promise<void>;
    /** Ask for `session_end`, wait for it (optional), then close the socket. */
    stop(options?: {
        waitForSessionEndMs?: number;
    }): Promise<SessionEndEvent | null>;
    /** Immediate close without waiting for session_end. */
    close(): void;
    [Symbol.asyncDispose](): Promise<void>;
    /**
     * Iterate over parsed live wire events (`transcript_update`, `speaker_update`,
     * `directive`, `state_delta`, `turn_boundary`, `barge_in`, `session_end`, etc.)
     * until the session ends or closes.
     */
    [Symbol.asyncIterator](): AsyncIterator<ProsodyEvent>;
    /** Current turns with the same optional prosody shape as batch transcription. */
    snapshot(options?: TranscribeOptions): Transcription;
    private pushIteratorEvent;
    private closeIterators;
    private emitUpdate;
    private releaseFrameWaiters;
    private clearFrameWaiters;
    private resolveSessionEnd;
}
