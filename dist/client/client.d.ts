import type { AnalysisEvent, AnalysisOptions, AnalysisResult, DiarizedSpeaker, PCMOptions, TurnBoundary, FeedbackCorrectionOptions, SessionOutcomeOptions, SpeakerDirectoryResult, VoiceEnrollmentMapping, VoiceEnrollmentPreview, VoiceEnrollmentResult } from '../types/index.js';
import type { ProsodyClientConfig } from './config.js';
import type { RecallResult } from '../types/memory.js';
import type { IpaTranscription } from '../types/phonetics.js';
import type { components } from '../types/control.js';
import { Conversation } from '../conversation/index.js';
import { type ActiveStreamSession, type ActiveStreamSessionsResponse, type StreamHealthResponse, type SynthesisReferenceConsentResponse } from './endpoints.js';
import { AdaptersClient } from './adapters.js';
import { CallsClient } from './calls.js';
import { ControlClient } from './control.js';
import { SimulationClient } from '../simulate/client.js';
import { type AudioInput } from './forms.js';
import { ProsodyRealtimeStream, type ProsodyRealtimeHandlers, type ListeningCapability, type RealtimeEncoding } from '../realtime/realtime.js';
import { LiveSession, type LiveSessionOptions, type LiveSessionStartOptions } from '../realtime/live-session.js';
import { type Transcription, type TranscribeOptions } from '../analysis/transcription.js';
type Schemas = components['schemas'];
export type RealtimeSessionCreateRequest = Schemas['RealtimeSessionCreateRequest'];
export type RealtimeSessionCreateResponse = Schemas['RealtimeSessionCreateResponse'];
export type RealtimeCallCreateRequest = Schemas['RealtimeCallCreateRequest'];
export type RealtimeCallCreateResponse = Schemas['RealtimeCallCreateResponse'];
export type RealtimeCallAgent = Schemas['RealtimeCallAgent'];
export type RenameSpeakerResponse = Schemas['RenameSpeakerResponse'];
export type DeleteSpeakerResponse = Schemas['DeleteSpeakerResponse'];
export type SpeakerTranscriptResponse = Schemas['SpeakerTranscriptResponse'];
export type VoiceAuthenticationNotice = Schemas['VoiceAuthenticationNotice'];
export type VoiceAuthenticationReleaseCreate = Schemas['VoiceAuthenticationReleaseCreate'];
export type VoiceAuthenticationRelease = Schemas['VoiceAuthenticationRelease'];
export type ConnectorListResponse = Schemas['ConnectorListResponse'];
export type ConnectorCatalogItem = Schemas['ConnectorCatalogItem'];
export type ConnectorStatus = Schemas['ConnectorStatus'];
export type ConnectorCredentialKind = Schemas['ConnectorCredentialKind'];
export type ConnectorOAuthStartRequest = Schemas['ConnectorOAuthStartRequest'];
export type ConnectorOAuthStartResponse = Schemas['ConnectorOAuthStartResponse'];
export type ConnectorOAuthCompleteRequest = Schemas['ConnectorOAuthCompleteRequest'];
export type ConnectorOAuthCompleteResponse = Schemas['ConnectorOAuthCompleteResponse'];
export type ConnectorCredentialRequest = Schemas['ConnectorCredentialRequest'];
export type ConnectorTestRequest = Schemas['ConnectorTestRequest'];
export type ConnectorTestResponse = Schemas['ConnectorTestResponse'];
export type ConnectorToolInfo = Schemas['ConnectorToolInfo'];
export type KpiSchemaListOut = Schemas['KpiSchemaListOut'];
export type KpiSchemaOut = Schemas['KpiSchemaOut'];
export type KpiSchemaCreate = Schemas['KpiSchemaCreate'];
export type KpiSchemaRevise = Schemas['KpiSchemaRevise'];
export type KpiAdapterListOut = Schemas['KpiAdapterListOut'];
export type KpiAdapterOut = Schemas['KpiAdapterOut'];
export type KpiAdapterFitRequest = Schemas['KpiAdapterFitRequest'];
export type KpiSessionLabelsOut = Schemas['KpiSessionLabelsOut'];
export type KpiLabelWrite = Schemas['KpiLabelWrite'];
export type KpiLabelOut = Schemas['KpiLabelOut'];
export type KpiPredictionRunOut = Schemas['KpiPredictionRunOut'];
export type ListSessionsResponse = Schemas['ListSessionsResponse'];
export type CreateSessionResponse = Schemas['CreateSessionResponse'];
export type SessionAnalysisResponse = Schemas['SessionAnalysisResponse'];
export type AudioRequest = Schemas['AudioRequest'];
export type TranscriptRequest = Schemas['TranscriptRequest'];
export type StoredSessionList = Schemas['StoredSessionList'];
export type StoredTranscript = Schemas['StoredTranscript'];
export type SynthesisReferenceConsentCommand = Schemas['SynthesisReferenceConsentCommand'];
export type { ActiveStreamSession, ActiveStreamSessionsResponse, StreamHealthResponse, SynthesisReferenceConsentResponse, };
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
    trackSpeaker?: boolean;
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
    /** The analysis WebSocket transport (`WS /v1/stream/realtime`) and stream history. */
    readonly stream: {
        /** Session with Conversation: `start` → `send` → `stop`. */
        session: (options?: RealtimeSessionOpts) => LiveSession;
        /** Low-level stream if you want handlers without Conversation. */
        connect: (handlers?: ProsodyRealtimeHandlers, options?: RealtimeConnectOpts) => ProsodyRealtimeStream;
        /** `GET /v1/stream/health`: streaming service status and active session count. */
        health: (signal?: AbortSignal) => Promise<StreamHealthResponse>;
        /** `GET /v1/stream/sessions`: active live sessions for this organization. */
        sessions: (signal?: AbortSignal) => Promise<ActiveStreamSessionsResponse>;
        /** `GET /v1/stream/history/{org_slug}`: stored session history for an organization. */
        history: (orgSlug: string, limit?: number, signal?: AbortSignal) => Promise<StoredSessionList>;
        /** `GET /v1/stream/history/{org_slug}/{session_id}`: stored session transcript. */
        transcript: (orgSlug: string, sessionId: string, signal?: AbortSignal) => Promise<StoredTranscript>;
        /** `POST /v1/stream/sessions/{session_id}/synthesis-reference/consent`. */
        updateSynthesisReferenceConsent: (sessionId: string, command: SynthesisReferenceConsentCommand, signal?: AbortSignal) => Promise<SynthesisReferenceConsentResponse>;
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
        previewEnrollment: (audio: AudioInput, signal?: AbortSignal, releaseId?: string) => Promise<VoiceEnrollmentPreview>;
        /** Persist an operator-confirmed mapping from every previewed lane to a person. */
        confirmEnrollment: (audio: AudioInput, previewSha256: string, mappings: VoiceEnrollmentMapping[], signal?: AbortSignal, releaseId?: string) => Promise<VoiceEnrollmentResult>;
        /** Current biometric / voice authentication release notice (`GET /v1/voice/authentication-release-notice`). */
        authenticationReleaseNotice: (signal?: AbortSignal) => Promise<VoiceAuthenticationNotice>;
        /** Record a person's signed voice authentication release (`POST /v1/voice/authentication-releases`). */
        createAuthenticationRelease: (request: VoiceAuthenticationReleaseCreate, signal?: AbortSignal) => Promise<VoiceAuthenticationRelease>;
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
    /** Managed MCP connectors: catalog, OAuth 2.1, API-key credentials, and live tool probes (`/v1/connectors/*`). */
    readonly connectors: {
        list: (secretRefs?: readonly string[], signal?: AbortSignal) => Promise<ConnectorListResponse>;
        startOAuth: (request: ConnectorOAuthStartRequest, signal?: AbortSignal) => Promise<ConnectorOAuthStartResponse>;
        completeOAuth: (request: ConnectorOAuthCompleteRequest, signal?: AbortSignal) => Promise<ConnectorOAuthCompleteResponse>;
        putCredential: (secretRef: string, request: ConnectorCredentialRequest, signal?: AbortSignal) => Promise<ConnectorStatus>;
        delete: (secretRef: string, signal?: AbortSignal) => Promise<ConnectorStatus>;
        test: (secretRef: string, request?: ConnectorTestRequest, signal?: AbortSignal) => Promise<ConnectorTestResponse>;
    };
    /** Tenant KPI schemas, adapters, session labels, and predictions (`/v1/kpi/*`). */
    readonly kpi: {
        listSchemas: (signal?: AbortSignal) => Promise<KpiSchemaListOut>;
        createSchema: (request: KpiSchemaCreate, signal?: AbortSignal) => Promise<KpiSchemaOut>;
        getSchema: (schemaId: string, signal?: AbortSignal) => Promise<KpiSchemaOut>;
        reviseSchema: (schemaId: string, request: KpiSchemaRevise, signal?: AbortSignal) => Promise<KpiSchemaOut>;
        archiveSchema: (schemaId: string, signal?: AbortSignal) => Promise<void>;
        listAdapters: (signal?: AbortSignal) => Promise<KpiAdapterListOut>;
        fitAdapter: (request: KpiAdapterFitRequest, signal?: AbortSignal) => Promise<KpiAdapterOut>;
        getSessionLabels: (sessionId: string, signal?: AbortSignal) => Promise<KpiSessionLabelsOut>;
        writeSessionLabel: (sessionId: string, request: KpiLabelWrite, signal?: AbortSignal) => Promise<KpiLabelOut>;
        predictSession: (sessionId: string, signal?: AbortSignal) => Promise<KpiPredictionRunOut>;
    };
    /** Stored sessions, audio metadata, transcripts, and post-call analysis (`/v1/sessions/*`). */
    readonly sessions: {
        list: (limit?: number, signal?: AbortSignal) => Promise<ListSessionsResponse>;
        create: (signal?: AbortSignal) => Promise<CreateSessionResponse>;
        getAnalysis: (sessionId: string, signal?: AbortSignal) => Promise<SessionAnalysisResponse>;
        registerAudio: (sessionId: string, request: AudioRequest, signal?: AbortSignal) => Promise<void>;
        addTranscript: (sessionId: string, request: TranscriptRequest, signal?: AbortSignal) => Promise<void>;
    };
    readonly adapters: AdaptersClient;
    readonly calls: CallsClient;
    readonly control: ControlClient;
    /** First-class ProsodySSM simulation observer, grader, and control-plane simulation decks/runs. */
    readonly simulations: SimulationClient;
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
    getTurns(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<import("../conversation/turn-model.js").ConversationTurn[]>;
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
    previewSpeakerEnrollment(audio: AudioInput, signal?: AbortSignal, releaseId?: string): Promise<VoiceEnrollmentPreview>;
    /** Persist an operator-confirmed mapping from every previewed lane to a person. */
    confirmSpeakerEnrollment(audio: AudioInput, previewSha256: string, mappings: VoiceEnrollmentMapping[], signal?: AbortSignal, releaseId?: string): Promise<VoiceEnrollmentResult>;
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
    /** Deep model reachability health check (`GET /health/model`). */
    modelHealth(signal?: AbortSignal): Promise<Record<string, unknown>>;
    private openRealtimeStream;
    private openRealtimeSession;
}
