import type { BargeInEvent, ConfigAckEvent, DirectiveEvent, FrameAckEvent, IdentityResolvedEvent, LiveEntitySpanEvent, LiveIntonationPhraseEvent, LiveProminenceEvent, MomentRecordEvent, ProsodyEvent, ServerErrorEvent, SessionEndEvent, SpeakerProfilesEvent, SpeakerUpdateEvent, StateDeltaEvent, SynthesisReferenceConsentAckEvent, SynthesisReferenceStatusEvent, TranscriptRevisionEvent, TranscriptUpdateEvent, TurnBoundaryEvent, VoiceProfileUpdateAckEvent, WarningEvent } from '../types/index.js';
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
export declare class ProsodyRealtimeStream {
    private readonly config;
    private readonly handlers;
    private socket;
    private opened;
    private closed;
    constructor(config: ProsodyRealtimeConfig, handlers?: ProsodyRealtimeHandlers);
    get sessionId(): string | undefined;
    get readyState(): number;
    /** Open the socket and send the config frame. Resolves on `config_ack`. */
    connect(signal?: AbortSignal): Promise<ConfigAckEvent>;
    /** Send mono PCM16 (or Opus container) audio bytes. */
    sendAudio(chunk: ArrayBuffer | Uint8Array | Buffer | Int16Array): void;
    /** Ask the server for `session_end` and close after. */
    end(): void;
    /** Send one JSON control frame as a text message (e.g. `voice_profile_update`). */
    sendControl(message: Record<string, unknown>): void;
    /** Label a committed speaker lane on this live session. */
    sendVoiceProfileUpdate(speakerId: string, displayName: string): void;
    /** Grant or withdraw synthesis-reference capture consent on this live session. */
    sendSynthesisReferenceConsent(params: {
        action: 'grant' | 'withdraw';
        speakerId: string;
        consentGrantId?: string;
        version?: string;
        purpose?: string;
        retentionSeconds?: number;
    }): void;
    close(code?: number, reason?: string): void;
    [Symbol.asyncDispose](): Promise<void>;
    private buildConfig;
    private dispatch;
}
export declare function realtimeWsUrl(baseUrl: string): string;
