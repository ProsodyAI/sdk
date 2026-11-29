import { Conversation } from './conversation.js';
import { type ListeningCapability, type RealtimeEncoding } from './realtime.js';
import { type Transcription, type TranscribeOptions } from './transcription.js';
import type { DirectiveEvent, ProsodyEvent, SessionEndEvent, SpeakerProfile } from './types.js';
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
    get sessionEnd(): SessionEndEvent | null;
    get readyState(): number;
    /** Open the socket and send the config frame. Resolves on `config_ack`. */
    start(overrides?: LiveSessionStartOptions): Promise<void>;
    /** Send one PCM (or Opus) audio chunk. */
    send(chunk: ArrayBuffer | Uint8Array | Buffer | Int16Array): void;
    /** Send one JSON control frame (e.g. `voice_profile_update`) as a text message. */
    sendControl(message: Record<string, unknown>): void;
    /** Wait until the server acks the current analysis second. Used for paced file replay. */
    waitForFrame(timeoutMs?: number): Promise<void>;
    /** Ask for `session_end`, wait for it (optional), then close the socket. */
    stop(options?: {
        waitForSessionEndMs?: number;
    }): Promise<SessionEndEvent | null>;
    /** Immediate close without waiting for session_end. */
    close(): void;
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
