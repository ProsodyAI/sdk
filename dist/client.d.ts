import type { AnalysisEvent, AnalysisOptions, AnalysisResult, DiarizedSpeaker, PCMOptions, TurnBoundary, FeedbackCorrectionOptions, SessionOutcomeOptions, SpeakerDirectoryResult, VoiceEnrollmentMapping, VoiceEnrollmentPreview, VoiceEnrollmentResult } from './types.js';
import type { ProsodyClientConfig } from './config.js';
import type { RecallResult } from './types/memory.js';
import type { IpaTranscription } from './types/phonetics.js';
import type { components } from './types/control.js';
import { Conversation } from './conversation.js';
import { ControlClient } from './control.js';
import { type AudioInput } from './forms.js';
import { ProsodyRealtimeStream, type ProsodyRealtimeHandlers, type ListeningCapability, type RealtimeEncoding } from './realtime.js';
import { LiveSession, type LiveSessionOptions, type LiveSessionStartOptions } from './live-session.js';
import { type Transcription, type TranscribeOptions } from './transcription.js';
type Schemas = components['schemas'];
export type RealtimeSessionCreateRequest = Schemas['RealtimeSessionCreateRequest'];
export type RealtimeSessionCreateResponse = Schemas['RealtimeSessionCreateResponse'];
export type RealtimeCallCreateRequest = Schemas['RealtimeCallCreateRequest'];
export type RealtimeCallCreateResponse = Schemas['RealtimeCallCreateResponse'];
export type RealtimeCallAgent = Schemas['RealtimeCallAgent'];
export type RenameSpeakerResponse = Schemas['RenameSpeakerResponse'];
export type DeleteSpeakerResponse = Schemas['DeleteSpeakerResponse'];
export type SpeakerTranscriptResponse = Schemas['SpeakerTranscriptResponse'];
type RealtimeSessionOpts = LiveSessionStartOptions & Pick<LiveSessionOptions, 'onUpdate' | 'onError' | 'onClose' | 'onEvent' | 'WebSocketImpl'>;
type RealtimeConnectOpts = {
    sessionId?: string;
    encoding?: RealtimeEncoding;
    sampleRate?: number;
    container?: 'ogg' | 'webm';
    analysisMode?: string;
    source?: string;
    sourceOffsetMs?: number;
    chunkSeconds?: number;
    capabilities?: ListeningCapability[];
    WebSocketImpl?: typeof WebSocket;
};
/**
 * Developer client authenticated with a `psk_*` API key. Covers recorded
 * analysis (`transcribe`, `analyze`, `ipa`), live WebSocket analysis (`stream`),
 * voice agent rooms and phone calls (`realtime`), persistent speaker identity
 * (`speakers`, `memory`), and agent configuration (`control`).
 */
export declare class ProsodyClient {
    private readonly opts;
    readonly apiKey: string;
    readonly baseUrl: string;
    /** The analysis WebSocket transport (`WS /v1/stream/realtime`). */
    readonly stream: {
        /** Session with Conversation: `start` → `send` → `stop`. */
        session: (options?: RealtimeSessionOpts) => LiveSession;
        /** Low-level stream if you want handlers without Conversation. */
        connect: (handlers?: ProsodyRealtimeHandlers, options?: RealtimeConnectOpts) => ProsodyRealtimeStream;
    };
    /** Voice agent LiveKit rooms and outbound phone calls (`/v1/realtime/*`). */
    readonly realtime: {
        /** Open a LiveKit room (or join an existing one) and mint one participant token. */
        createSession: (request?: RealtimeSessionCreateRequest, signal?: AbortSignal) => Promise<RealtimeSessionCreateResponse>;
        /** Dial an E.164 phone number and dispatch the configured agent into the call. */
        createCall: (request: RealtimeCallCreateRequest, signal?: AbortSignal) => Promise<RealtimeCallCreateResponse>;
        /** End an active outbound call by its `session_id`. */
        endCall: (sessionId: string, signal?: AbortSignal) => Promise<void>;
    };
    /** Batch analysis: analyze one recording into a `Conversation`. */
    readonly conversations: {
        /** Analyze one recording into a diarized conversation with vocal measurements. */
        analyze: (audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal) => Promise<Conversation>;
    };
    /** Speaker identity: list, enroll, rename, inspect, and forget resolved people. */
    readonly speakers: {
        /** People resolved from stored speaker profiles within this API key's data scope. */
        list: (limit?: number, signal?: AbortSignal) => Promise<SpeakerDirectoryResult>;
        /** Diarize an enrollment recording without persisting any identity yet. */
        previewEnrollment: (audio: AudioInput, signal?: AbortSignal) => Promise<VoiceEnrollmentPreview>;
        /** Persist an operator-confirmed mapping from every previewed lane to a person. */
        confirmEnrollment: (audio: AudioInput, previewSha256: string, mappings: VoiceEnrollmentMapping[], signal?: AbortSignal) => Promise<VoiceEnrollmentResult>;
        /** Set the display name carried on this person's enrolled profile. */
        rename: (personId: string, displayName: string, signal?: AbortSignal) => Promise<RenameSpeakerResponse>;
        /** Forget a person: their enrollment and every moment attributed to them. */
        delete: (personId: string, signal?: AbortSignal) => Promise<DeleteSpeakerResponse>;
        /** Turns attributed to this person across stored sessions. */
        transcript: (personId: string, maxTurns?: number, signal?: AbortSignal) => Promise<SpeakerTranscriptResponse>;
    };
    /** Operator surface: a saved person's persisted significant moments. */
    readonly memory: {
        recall: {
            /** `POST /v1/memory/recall`: `memory.recall.post(personId, topK)`. */
            post: (personId: string, topK?: number, signal?: AbortSignal) => Promise<RecallResult>;
        };
    };
    readonly control: ControlClient;
    constructor(config?: ProsodyClientConfig | string);
    /** Transcribe a recording over REST; diarization and vocal measurement are options. */
    transcribe(audio: AudioInput, options?: TranscribeOptions, signal?: AbortSignal): Promise<Transcription>;
    /**
     * Acoustic IPA transcription (`POST /v1/phonetics/ipa`): the recording as
     * timed IPA segments, read off the audio itself. "nope" versus "mope" is
     * decided by the word-initial nasal's spectrum, not by parsing text.
     */
    ipa(audio: AudioInput, signal?: AbortSignal): Promise<IpaTranscription>;
    /**
     * Raw batch analysis result, parsed as `AnalysisResult`. A local path,
     * Buffer, Uint8Array, or Blob is uploaded (`POST /v1/analyze/audio`); an
     * `http(s)` URL is fetched by the API (`POST /v1/analyze/url`).
     */
    analyze(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<AnalysisResult>;
    /** Analyze one recording into a diarized conversation with vocal measurements. */
    analyzeConversation(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<Conversation>;
    /** Diarized turns with text: who said what, and when. */
    getTurns(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<import("./conversation.js").ConversationTurn[]>;
    /** Turn timing on the model's 80ms frame clock: `{speaker_id, start_ms, end_ms}`, no text. */
    getTurnBoundaries(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<TurnBoundary[]>;
    /** Committed conversation events in commit order, each with its retrodictive `frame_ms`. */
    getEvents(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<AnalysisEvent[]>;
    /** The recording-local speakers with talk time and turn counts. */
    getSpeakers(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<DiarizedSpeaker[]>;
    /** Analyze base64-encoded audio over the JSON endpoint. */
    analyzeBase64(base64Audio: string, options?: AnalysisOptions, signal?: AbortSignal): Promise<AnalysisResult>;
    /** Analyze raw PCM (Int16/Float32/ArrayBuffer) by wrapping it as WAV first. */
    analyzePCM(pcmData: Int16Array | Float32Array | ArrayBuffer, options?: PCMOptions, signal?: AbortSignal): Promise<AnalysisResult>;
    /** People resolved from stored speaker profiles within this API key's data scope. */
    listSpeakers(limit?: number, signal?: AbortSignal): Promise<SpeakerDirectoryResult>;
    /** Diarize an enrollment recording without persisting any identity yet. */
    previewSpeakerEnrollment(audio: AudioInput, signal?: AbortSignal): Promise<VoiceEnrollmentPreview>;
    /** Persist an operator-confirmed mapping from every previewed lane to a person. */
    confirmSpeakerEnrollment(audio: AudioInput, previewSha256: string, mappings: VoiceEnrollmentMapping[], signal?: AbortSignal): Promise<VoiceEnrollmentResult>;
    /** Rename an enrolled person (`PATCH /v1/voice/speakers/{person_id}`). */
    private renameSpeaker;
    /** Forget an enrolled person and their stored moments (`DELETE /v1/voice/speakers/{person_id}`). */
    private deleteSpeaker;
    /** Turns attributed to one enrolled person across stored sessions. */
    private speakerTranscript;
    private createRealtimeSession;
    private createRealtimeCall;
    private endRealtimeCall;
    /** A saved person's top-K significant moments, recency-ranked. */
    private recallMemory;
    /** Submit corrected emotional attributes (valence, arousal, dominance) for a prediction, for model feedback. */
    submitCorrection(options: FeedbackCorrectionOptions, signal?: AbortSignal): Promise<{
        status: string;
    }>;
    /** Submit per-session KPI outcomes for a call, for outcome labeling. */
    submitSessionOutcome(options: SessionOutcomeOptions, signal?: AbortSignal): Promise<{
        status: string;
    }>;
    /** Service health check (`GET /health`). */
    health(signal?: AbortSignal): Promise<{
        status: string;
    }>;
    private openRealtimeStream;
    private openRealtimeSession;
}
export {};
