import type {
  AnalysisEvent,
  AnalysisOptions,
  AnalysisResult,
  DiarizedSpeaker,
  PCMOptions,
  TurnBoundary,
  FeedbackCorrectionOptions,
  SessionOutcomeOptions,
  SpeakerDirectoryResult,
  VoiceEnrollmentMapping,
  VoiceEnrollmentPreview,
  VoiceEnrollmentResult,
} from '../types/index.js';
import type { ProsodyClientConfig } from './config.js';
import type { RequestOptions } from './http.js';
import type { RecallResult } from '../types/memory.js';
import type { IpaTranscription } from '../types/phonetics.js';
import type { components } from '../types/control.js';
import { parseAnalysisResult } from '../analysis/analysis.js';
import { Conversation } from '../conversation/index.js';
import { resolveConfig } from './config.js';
import {
  callDelete,
  callDeleteVoid,
  callForm,
  callJSON,
  callPatch,
  callPostVoid,
  callPut,
  callQuery,
  endpoints,
  type ActiveStreamSession,
  type ActiveStreamSessionsResponse,
  type StreamHealthResponse,
  type SynthesisReferenceConsentResponse,
} from './endpoints.js';
import { AdaptersClient } from './adapters.js';
import { CallsClient } from './calls.js';
import { ControlClient } from './control.js';
import { SimulationClient } from '../simulate/client.js';
import { audioFormData, isAudioUrl, type AudioInput } from './forms.js';
import {
  ProsodyRealtimeStream,
  type ProsodyRealtimeHandlers,
  type ListeningCapability,
  type RealtimeEncoding,
} from '../realtime/realtime.js';
import { createWavBuffer } from '../analysis/wav.js';
import { LiveSession, type LiveSessionOptions, type LiveSessionStartOptions } from '../realtime/live-session.js';
import {
  transcriptionFromConversation,
  type Transcription,
  type TranscribeOptions,
} from '../analysis/transcription.js';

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
export type {
  ActiveStreamSession,
  ActiveStreamSessionsResponse,
  StreamHealthResponse,
  SynthesisReferenceConsentResponse,
};

type RealtimeSessionOpts = LiveSessionStartOptions & Pick<
  LiveSessionOptions,
  'onUpdate' | 'onError' | 'onClose' | 'onEvent' | 'WebSocketImpl'
>;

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
export class ProsodyClient {
  private readonly opts: RequestOptions;
  readonly apiKey: string;
  readonly baseUrl: string;

  /** The analysis WebSocket transport (`WS /v1/stream/realtime`) and stream history. */
  readonly stream: {
    /** Session with Conversation: `start` → `send` → `stop`. */
    session: (options?: RealtimeSessionOpts) => LiveSession;
    /** Low-level stream if you want handlers without Conversation. */
    connect: (
      handlers?: ProsodyRealtimeHandlers,
      options?: RealtimeConnectOpts,
    ) => ProsodyRealtimeStream;
    /** `GET /v1/stream/health`: streaming service status and active session count. */
    health: (signal?: AbortSignal) => Promise<StreamHealthResponse>;
    /** `GET /v1/stream/sessions`: active live sessions for this organization. */
    sessions: (signal?: AbortSignal) => Promise<ActiveStreamSessionsResponse>;
    /** `GET /v1/stream/history/{org_slug}`: stored session history for an organization. */
    history: (orgSlug: string, limit?: number, signal?: AbortSignal) => Promise<StoredSessionList>;
    /** `GET /v1/stream/history/{org_slug}/{session_id}`: stored session transcript. */
    transcript: (orgSlug: string, sessionId: string, signal?: AbortSignal) => Promise<StoredTranscript>;
    /** `POST /v1/stream/sessions/{session_id}/synthesis-reference/consent`. */
    updateSynthesisReferenceConsent: (
      sessionId: string,
      command: SynthesisReferenceConsentCommand,
      signal?: AbortSignal,
    ) => Promise<SynthesisReferenceConsentResponse>;
  };

  /** Voice agent LiveKit rooms and outbound phone calls (`/v1/realtime/*`). */
  readonly realtime: {
    /** Open a LiveKit room (or join an existing one) and mint one participant token. */
    createSession: (
      request?: RealtimeSessionCreateRequest,
      signal?: AbortSignal,
    ) => Promise<RealtimeSessionCreateResponse>;
    /** Dial an E.164 phone number and dispatch the configured agent into the call. */
    createCall: (
      request: RealtimeCallCreateRequest,
      signal?: AbortSignal,
    ) => Promise<RealtimeCallCreateResponse>;
    /** End an active outbound call by its `session_id`. */
    endCall: (sessionId: string, signal?: AbortSignal) => Promise<void>;
  };

  /** Batch analysis: analyze one recording into a `Conversation`. */
  readonly conversations: {
    /** Analyze one recording into a diarized conversation with vocal measurements. */
    analyze: (
      audio: AudioInput,
      options?: AnalysisOptions,
      signal?: AbortSignal,
    ) => Promise<Conversation>;
  };

  /** Speaker identity: list, enroll, rename, inspect, and forget resolved people. */
  readonly speakers: {
    /** People resolved from stored speaker profiles within this API key's data scope. */
    list: (limit?: number, signal?: AbortSignal) => Promise<SpeakerDirectoryResult>;
    /** Diarize an enrollment recording without persisting any identity yet. */
    previewEnrollment: (
      audio: AudioInput,
      signal?: AbortSignal,
      releaseId?: string,
    ) => Promise<VoiceEnrollmentPreview>;
    /** Persist an operator-confirmed mapping from every previewed lane to a person. */
    confirmEnrollment: (
      audio: AudioInput,
      previewSha256: string,
      mappings: VoiceEnrollmentMapping[],
      signal?: AbortSignal,
      releaseId?: string,
    ) => Promise<VoiceEnrollmentResult>;
    /** Current biometric / voice authentication release notice (`GET /v1/voice/authentication-release-notice`). */
    authenticationReleaseNotice: (signal?: AbortSignal) => Promise<VoiceAuthenticationNotice>;
    /** Record a person's signed voice authentication release (`POST /v1/voice/authentication-releases`). */
    createAuthenticationRelease: (
      request: VoiceAuthenticationReleaseCreate,
      signal?: AbortSignal,
    ) => Promise<VoiceAuthenticationRelease>;
    /** Set the display name carried on this person's enrolled profile. */
    rename: (
      personId: string,
      displayName: string,
      signal?: AbortSignal,
    ) => Promise<RenameSpeakerResponse>;
    /** Forget a person: their enrollment and every moment attributed to them. */
    delete: (personId: string, signal?: AbortSignal) => Promise<DeleteSpeakerResponse>;
    /** Turns attributed to this person across stored sessions. */
    transcript: (
      personId: string,
      maxTurns?: number,
      signal?: AbortSignal,
    ) => Promise<SpeakerTranscriptResponse>;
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

  constructor(config?: ProsodyClientConfig | string) {
    const resolved = resolveConfig(config);
    this.apiKey = resolved.apiKey;
    this.baseUrl = resolved.baseUrl;
    this.opts = resolved;
    this.adapters = new AdaptersClient(resolved);
    this.calls = new CallsClient(resolved);
    this.control = new ControlClient(resolved);
    this.simulations = new SimulationClient({
      apiKey: this.apiKey,
      baseUrl: this.baseUrl,
      control: this.control,
      analyzeAudio: this.analyze.bind(this),
    });
    this.conversations = Object.freeze({
      analyze: this.analyzeConversation.bind(this),
    });
    this.speakers = Object.freeze({
      list: this.listSpeakers.bind(this),
      previewEnrollment: this.previewSpeakerEnrollment.bind(this),
      confirmEnrollment: this.confirmSpeakerEnrollment.bind(this),
      authenticationReleaseNotice: (signal?: AbortSignal) =>
        callQuery(endpoints.voiceAuthenticationReleaseNotice, this.opts, undefined, signal),
      createAuthenticationRelease: (request: VoiceAuthenticationReleaseCreate, signal?: AbortSignal) =>
        callJSON(endpoints.createVoiceAuthenticationRelease, this.opts, request, signal),
      rename: this.renameSpeaker.bind(this),
      delete: this.deleteSpeaker.bind(this),
      transcript: this.speakerTranscript.bind(this),
    });
    this.memory = Object.freeze({
      recall: Object.freeze({ post: this.recallMemory.bind(this) }),
    });
    this.connectors = Object.freeze({
      list: (secretRefs?: readonly string[], signal?: AbortSignal) =>
        callQuery(
          endpoints.listConnectors,
          this.opts,
          secretRefs?.length ? { secret_refs: secretRefs } : undefined,
          signal,
        ),
      startOAuth: (request: ConnectorOAuthStartRequest, signal?: AbortSignal) =>
        callJSON(endpoints.startConnectorOAuth, this.opts, request, signal),
      completeOAuth: (request: ConnectorOAuthCompleteRequest, signal?: AbortSignal) =>
        callJSON(endpoints.completeConnectorOAuth, this.opts, request, signal),
      putCredential: (secretRef: string, request: ConnectorCredentialRequest, signal?: AbortSignal) =>
        callPut(endpoints.putConnectorCredential, this.opts, { secret_ref: secretRef }, request, signal),
      delete: (secretRef: string, signal?: AbortSignal) =>
        callDelete(endpoints.deleteConnector, this.opts, { secret_ref: secretRef }, signal),
      test: (secretRef: string, request?: ConnectorTestRequest, signal?: AbortSignal) =>
        callJSON(endpoints.testConnector, this.opts, request ?? {}, signal, { secret_ref: secretRef }),
    });
    this.kpi = Object.freeze({
      listSchemas: (signal?: AbortSignal) =>
        callQuery(endpoints.listKpiSchemas, this.opts, undefined, signal),
      createSchema: (request: KpiSchemaCreate, signal?: AbortSignal) =>
        callJSON(endpoints.createKpiSchema, this.opts, request, signal),
      getSchema: (schemaId: string, signal?: AbortSignal) =>
        callQuery(endpoints.getKpiSchema, this.opts, undefined, signal, { schema_id: schemaId }),
      reviseSchema: (schemaId: string, request: KpiSchemaRevise, signal?: AbortSignal) =>
        callPut(endpoints.reviseKpiSchema, this.opts, { schema_id: schemaId }, request, signal),
      archiveSchema: (schemaId: string, signal?: AbortSignal) =>
        callDeleteVoid(endpoints.archiveKpiSchema, this.opts, { schema_id: schemaId }, signal),
      listAdapters: (signal?: AbortSignal) =>
        callQuery(endpoints.listKpiAdapters, this.opts, undefined, signal),
      fitAdapter: (request: KpiAdapterFitRequest, signal?: AbortSignal) =>
        callJSON(endpoints.fitKpiAdapter, this.opts, request, signal),
      getSessionLabels: (sessionId: string, signal?: AbortSignal) =>
        callQuery(endpoints.getSessionKpiLabels, this.opts, undefined, signal, { session_id: sessionId }),
      writeSessionLabel: (sessionId: string, request: KpiLabelWrite, signal?: AbortSignal) =>
        callPut(endpoints.writeSessionKpiLabel, this.opts, { session_id: sessionId }, request, signal),
      predictSession: (sessionId: string, signal?: AbortSignal) =>
        callJSON(endpoints.predictSessionKpi, this.opts, {}, signal, { session_id: sessionId }),
    });
    this.sessions = Object.freeze({
      list: (limit?: number, signal?: AbortSignal) =>
        callQuery(endpoints.listSessions, this.opts, limit !== undefined ? { limit } : undefined, signal),
      create: (signal?: AbortSignal) =>
        callJSON(endpoints.createSession, this.opts, {}, signal),
      getAnalysis: (sessionId: string, signal?: AbortSignal) =>
        callQuery(endpoints.getSessionAnalysis, this.opts, undefined, signal, { session_id: sessionId }),
      registerAudio: (sessionId: string, request: AudioRequest, signal?: AbortSignal) =>
        callPostVoid(endpoints.registerSessionAudio, this.opts, { session_id: sessionId }, request, signal),
      addTranscript: (sessionId: string, request: TranscriptRequest, signal?: AbortSignal) =>
        callPostVoid(endpoints.addSessionTranscript, this.opts, { session_id: sessionId }, request, signal),
    });
    this.realtime = Object.freeze({
      createSession: this.createRealtimeSession.bind(this),
      createCall: this.createRealtimeCall.bind(this),
      endCall: this.endRealtimeCall.bind(this),
    });
    this.stream = Object.freeze({
      session: (options?: RealtimeSessionOpts) => this.openRealtimeSession(options),
      connect: (
        handlers?: ProsodyRealtimeHandlers,
        options?: RealtimeConnectOpts,
      ) => this.openRealtimeStream(handlers, options),
      health: (signal?: AbortSignal) =>
        callQuery(endpoints.streamHealth, this.opts, undefined, signal),
      sessions: (signal?: AbortSignal) =>
        callQuery(endpoints.listStreamSessions, this.opts, undefined, signal),
      history: (orgSlug: string, limit?: number, signal?: AbortSignal) =>
        callQuery(
          endpoints.listStreamHistory,
          this.opts,
          limit !== undefined ? { limit } : undefined,
          signal,
          { org_slug: orgSlug },
        ),
      transcript: (orgSlug: string, sessionId: string, signal?: AbortSignal) =>
        callQuery(
          endpoints.getStreamTranscript,
          this.opts,
          undefined,
          signal,
          { org_slug: orgSlug, session_id: sessionId },
        ),
      updateSynthesisReferenceConsent: (
        sessionId: string,
        command: SynthesisReferenceConsentCommand,
        signal?: AbortSignal,
      ) =>
        callJSON(
          endpoints.updateSynthesisReferenceConsent,
          this.opts,
          command,
          signal,
          { session_id: sessionId },
        ),
    });
  }

  // ──────────────────────── Transcription (REST) ────────────────────

  /** Transcribe a recording over REST; diarization and vocal measurement are options. */
  async transcribe(
    audio: AudioInput,
    options?: TranscribeOptions,
    signal?: AbortSignal,
  ): Promise<Transcription> {
    const conversation = await this.analyzeConversation(audio, options, signal);
    return transcriptionFromConversation(conversation, options);
  }

  // ──────────────────────────── Phonetics ───────────────────────────

  /**
   * Acoustic IPA transcription (`POST /v1/phonetics/ipa`): the recording as
   * timed IPA segments, read off the audio itself. "nope" versus "mope" is
   * decided by the word-initial nasal's spectrum, not by parsing text.
   */
  async ipa(audio: AudioInput, signal?: AbortSignal): Promise<IpaTranscription> {
    const formData = await audioFormData(audio);
    return callForm(endpoints.phoneticsIpa, this.opts, formData, signal);
  }

  // ──────────────────────────── Analysis ────────────────────────────

  /**
   * Raw batch analysis result, parsed as `AnalysisResult`. A local path,
   * Buffer, Uint8Array, or Blob is uploaded (`POST /v1/analyze/audio`); an
   * `http(s)` URL is fetched by the API (`POST /v1/analyze/url`).
   */
  async analyze(audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal): Promise<AnalysisResult> {
    if (isAudioUrl(audio)) {
      const fetched = await callJSON(endpoints.analyzeUrl, this.opts, {
        audio_url: audio,
        language: options?.language,
        session_id: options?.sessionId,
      }, signal);
      return parseAnalysisResult(fetched);
    }
    const formData = await audioFormData(audio);
    if (options?.language) formData.append('language', options.language);
    if (options?.sessionId) formData.append('session_id', options.sessionId);
    const diarize = options?.diarize !== false;
    formData.append('diarize', diarize ? 'true' : 'false');

    const raw = await callForm(endpoints.analyzeAudio, this.opts, formData, signal);
    return parseAnalysisResult(raw);
  }

  /** Analyze one recording into a diarized conversation with vocal measurements. */
  async analyzeConversation(
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ): Promise<Conversation> {
    return Conversation.fromAnalysis(await this.analyze(audio, options, signal));
  }

  // ────────────────── One-call readouts (batch analysis) ───────────

  /** Diarized turns with text: who said what, and when. */
  async getTurns(
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ) {
    return (await this.analyzeConversation(audio, options, signal)).getTurns();
  }

  /** Turn timing on the model's 80ms frame clock: `{speaker_id, start_ms, end_ms}`, no text. */
  async getTurnBoundaries(
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ): Promise<TurnBoundary[]> {
    const result = await this.analyze(audio, options, signal);
    const diarTurns = result.diarization?.turns;
    if (diarTurns?.length) {
      return diarTurns.map((turn) => ({
        speaker_id: turn.speaker,
        start_ms: turn.start_ms,
        end_ms: turn.end_ms,
      }));
    }
    return (result.turns ?? []).map((turn) => ({
      speaker_id: turn.speaker_id,
      start_ms: turn.start_ms,
      end_ms: turn.end_ms,
    }));
  }

  /** Committed conversation events in commit order, each with its retrodictive `frame_ms`. */
  async getEvents(
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ): Promise<AnalysisEvent[]> {
    const result = await this.analyze(audio, options, signal);
    return [...(result.events ?? [])];
  }

  /** The recording-local speakers with talk time and turn counts. */
  async getSpeakers(
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ): Promise<DiarizedSpeaker[]> {
    return (await this.analyzeConversation(audio, options, signal)).getSpeakers();
  }

  /** Analyze base64-encoded audio over the JSON endpoint. */
  async analyzeBase64(base64Audio: string, options?: AnalysisOptions, signal?: AbortSignal): Promise<AnalysisResult> {
    const raw = await callJSON(endpoints.analyzeBase64, this.opts, {
      audio_base64: base64Audio,
      language: options?.language,
      session_id: options?.sessionId,
      output_format: 'json',
    }, signal);
    return parseAnalysisResult(raw);
  }

  /** Analyze raw PCM (Int16/Float32/ArrayBuffer) by wrapping it as WAV first. */
  async analyzePCM(
    pcmData: Int16Array | Float32Array | ArrayBuffer,
    options?: PCMOptions,
    signal?: AbortSignal,
  ): Promise<AnalysisResult> {
    const sampleRate = options?.sampleRate || 16000;
    const channels = options?.channels || 1;
    const bitDepth = options?.bitDepth || 16;

    let samples: Int16Array;
    if (pcmData instanceof Float32Array) {
      samples = new Int16Array(pcmData.length);
      for (let i = 0; i < pcmData.length; i++) {
        samples[i] = Math.max(-32768, Math.min(32767, pcmData[i] * 32768));
      }
    } else if (pcmData instanceof ArrayBuffer) {
      samples = new Int16Array(pcmData);
    } else {
      samples = pcmData;
    }

    const wavBuffer = createWavBuffer(samples, sampleRate, channels, bitDepth);
    return this.analyze(Buffer.from(wavBuffer), options, signal);
  }

  // ───────────────────────── Speaker identity ──────────────────────

  /** People resolved from stored speaker profiles within this API key's data scope. */
  async listSpeakers(limit = 500, signal?: AbortSignal): Promise<SpeakerDirectoryResult> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new Error('listSpeakers limit must be an integer from 1 to 1000');
    }
    return callQuery(endpoints.listSpeakers, this.opts, { limit }, signal);
  }

  /** Diarize an enrollment recording without persisting any identity yet. */
  async previewSpeakerEnrollment(
    audio: AudioInput,
    signal?: AbortSignal,
    releaseId?: string,
  ): Promise<VoiceEnrollmentPreview> {
    const formData = await enrollmentForm(audio);
    if (releaseId) formData.append('release_id', releaseId);
    return callForm(endpoints.previewEnrollment, this.opts, formData, signal);
  }

  /** Persist an operator-confirmed mapping from every previewed lane to a person. */
  async confirmSpeakerEnrollment(
    audio: AudioInput,
    previewSha256: string,
    mappings: VoiceEnrollmentMapping[],
    signal?: AbortSignal,
    releaseId?: string,
  ): Promise<VoiceEnrollmentResult> {
    if (!previewSha256) throw new Error('confirmSpeakerEnrollment requires previewSha256');
    if (mappings.length === 0) throw new Error('confirmSpeakerEnrollment requires mappings');
    const formData = await enrollmentForm(audio);
    formData.append('preview_sha256', previewSha256);
    formData.append('mapping_json', JSON.stringify(mappings));
    if (releaseId) formData.append('release_id', releaseId);
    return callForm(endpoints.confirmEnrollment, this.opts, formData, signal);
  }

  /** Rename an enrolled person (`PATCH /v1/voice/speakers/{person_id}`). */
  private async renameSpeaker(
    personId: string,
    displayName: string,
    signal?: AbortSignal,
  ): Promise<RenameSpeakerResponse> {
    if (!personId) throw new Error('speakers.rename requires personId');
    if (!displayName.trim()) throw new Error('speakers.rename requires a non-empty displayName');
    return callPatch(
      endpoints.renameSpeaker,
      this.opts,
      { person_id: personId },
      { display_name: displayName },
      signal,
    );
  }

  /** Forget an enrolled person and their stored moments (`DELETE /v1/voice/speakers/{person_id}`). */
  private async deleteSpeaker(
    personId: string,
    signal?: AbortSignal,
  ): Promise<DeleteSpeakerResponse> {
    if (!personId) throw new Error('speakers.delete requires personId');
    return callDelete(endpoints.deleteSpeaker, this.opts, { person_id: personId }, signal);
  }

  /** Turns attributed to one enrolled person across stored sessions. */
  private async speakerTranscript(
    personId: string,
    maxTurns = 200,
    signal?: AbortSignal,
  ): Promise<SpeakerTranscriptResponse> {
    if (!personId) throw new Error('speakers.transcript requires personId');
    if (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 1000) {
      throw new Error('speakers.transcript maxTurns must be an integer from 1 to 1000');
    }
    return callQuery(
      endpoints.speakerTranscript,
      this.opts,
      { max_turns: maxTurns },
      signal,
      { person_id: personId },
    );
  }

  // ────────────────────── Realtime rooms & calls ───────────────────

  private async createRealtimeSession(
    request: RealtimeSessionCreateRequest = {},
    signal?: AbortSignal,
  ): Promise<RealtimeSessionCreateResponse> {
    return callJSON(endpoints.createRealtimeSession, this.opts, request, signal);
  }

  private async createRealtimeCall(
    request: RealtimeCallCreateRequest,
    signal?: AbortSignal,
  ): Promise<RealtimeCallCreateResponse> {
    if (!request.to_number) {
      throw new Error('realtime.createCall requires to_number in E.164 format');
    }
    return callJSON(endpoints.createRealtimeCall, this.opts, request, signal);
  }

  private async endRealtimeCall(
    sessionId: string,
    signal?: AbortSignal,
  ): Promise<void> {
    if (!sessionId) throw new Error('realtime.endCall requires sessionId');
    return callDeleteVoid(endpoints.endRealtimeCall, this.opts, { session_id: sessionId }, signal);
  }

  // ───────────────────────────── Memory ────────────────────────────

  /** A saved person's top-K significant moments, recency-ranked. */
  private async recallMemory(
    personId: string,
    topK = 5,
    signal?: AbortSignal,
  ): Promise<RecallResult> {
    if (!personId) throw new Error('memory.recall.post requires personId');
    if (!Number.isInteger(topK) || topK < 1 || topK > 50) {
      throw new Error('memory.recall.post topK must be an integer from 1 to 50');
    }
    return callJSON(endpoints.memoryRecall, this.opts, {
      person_id: personId,
      top_k: topK,
      include_recent: true,
    }, signal);
  }

  // ───────────────────────────── Feedback ──────────────────────────

  /** Submit corrected emotional attributes (valence, arousal, dominance) for a prediction, for model feedback. */
  async submitCorrection(options: FeedbackCorrectionOptions, signal?: AbortSignal): Promise<{ status: string }> {
    const hasCorrection = options.correctedValence !== undefined
      || options.correctedArousal !== undefined
      || options.correctedDominance !== undefined;
    if (!hasCorrection) {
      throw new Error('submitCorrection requires at least one corrected value');
    }
    assertFeedbackRange('correctedValence', options.correctedValence, -1, 1);
    assertFeedbackRange('correctedArousal', options.correctedArousal, 0, 1);
    assertFeedbackRange('correctedDominance', options.correctedDominance, 0, 1);
    return callJSON(endpoints.submitCorrection, this.opts, {
      prediction_id: options.predictionId,
      corrected_valence: options.correctedValence,
      corrected_arousal: options.correctedArousal,
      corrected_dominance: options.correctedDominance,
      notes: options.notes,
    }, signal);
  }

  /** Submit per-session KPI outcomes for a call, for outcome labeling. */
  async submitSessionOutcome(options: SessionOutcomeOptions, signal?: AbortSignal): Promise<{ status: string }> {
    if (options.outcomes.length === 0) {
      throw new Error('submitSessionOutcome requires at least one KPI outcome');
    }
    return callJSON(endpoints.submitSessionOutcome, this.opts, {
      session_id: options.sessionId,
      outcomes: options.outcomes,
      notes: options.notes,
    }, signal);
  }

  /** Service health check (`GET /health`). */
  async health(signal?: AbortSignal): Promise<{ status: string }> {
    return callQuery(endpoints.health, this.opts, undefined, signal);
  }

  /** Deep model reachability health check (`GET /health/model`). */
  async modelHealth(signal?: AbortSignal): Promise<Record<string, unknown>> {
    return callQuery(endpoints.modelHealth, this.opts, undefined, signal);
  }

  // ─────────────────────── Realtime construction ───────────────────

  private openRealtimeStream(
    handlers?: ProsodyRealtimeHandlers,
    options?: RealtimeConnectOpts,
  ): ProsodyRealtimeStream {
    return new ProsodyRealtimeStream(
      {
        apiKey: this.apiKey,
        baseUrl: this.baseUrl,
        sessionId: options?.sessionId,
        encoding: options?.encoding,
        sampleRate: options?.sampleRate,
        container: options?.container,
        analysisMode: options?.analysisMode,
        source: options?.source,
        sourceOffsetMs: options?.sourceOffsetMs,
        chunkSeconds: options?.chunkSeconds,
        capabilities: options?.capabilities,
        trackSpeaker: options?.trackSpeaker,
        WebSocketImpl: options?.WebSocketImpl,
      },
      handlers ?? {},
    );
  }

  private openRealtimeSession(options?: RealtimeSessionOpts): LiveSession {
    const {
      onUpdate,
      onError,
      onClose,
      onEvent,
      WebSocketImpl,
      ...defaults
    } = options ?? {};
    return new LiveSession({
      apiKey: this.apiKey,
      baseUrl: this.baseUrl,
      defaults,
      WebSocketImpl,
      onUpdate,
      onError,
      onClose,
      onEvent,
    });
  }
}

function assertFeedbackRange(
  field: string,
  value: number | undefined,
  minimum: number,
  maximum: number,
): void {
  if (value === undefined) return;
  if (!Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${field} must be a finite number from ${minimum} to ${maximum}`);
  }
}

async function enrollmentForm(audio: AudioInput): Promise<FormData> {
  if (isAudioUrl(audio)) {
    throw new Error('Speaker enrollment requires an uploaded audio file');
  }
  return audioFormData(audio, {
    filename: typeof audio === 'string' ? undefined : 'enrollment.wav',
  });
}
