import { parseAnalysisResult } from '../analysis/analysis.js';
import { Conversation } from '../conversation/index.js';
import { resolveConfig } from './config.js';
import { callDelete, callDeleteVoid, callForm, callJSON, callPatch, callPostVoid, callPut, callQuery, endpoints, } from './endpoints.js';
import { AdaptersClient } from './adapters.js';
import { CallsClient } from './calls.js';
import { ControlClient } from './control.js';
import { SimulationClient } from '../simulate/client.js';
import { audioFormData, isAudioUrl } from './forms.js';
import { ProsodyRealtimeStream, } from '../realtime/realtime.js';
import { createWavBuffer } from '../analysis/wav.js';
import { LiveSession } from '../realtime/live-session.js';
import { transcriptionFromConversation, } from '../analysis/transcription.js';
/**
 * Developer client authenticated with a `psk_*` API key. Covers recorded
 * analysis (`transcribe`, `analyze`, `ipa`), live WebSocket analysis (`stream`),
 * voice agent rooms and phone calls (`realtime`), persistent speaker identity
 * (`speakers`, `memory`), and agent configuration (`control`).
 */
export class ProsodyClient {
    opts;
    apiKey;
    baseUrl;
    /** The analysis WebSocket transport (`WS /v1/stream/realtime`) and stream history. */
    stream;
    /** Voice agent LiveKit rooms and outbound phone calls (`/v1/realtime/*`). */
    realtime;
    /** Batch analysis: analyze one recording into a `Conversation`. */
    conversations;
    /** Speaker identity: list, enroll, rename, inspect, and forget resolved people. */
    speakers;
    /** Operator surface: a saved person's persisted significant moments. */
    memory;
    /** Managed MCP connectors: catalog, OAuth 2.1, API-key credentials, and live tool probes (`/v1/connectors/*`). */
    connectors;
    /** Tenant KPI schemas, adapters, session labels, and predictions (`/v1/kpi/*`). */
    kpi;
    /** Stored sessions, audio metadata, transcripts, and post-call analysis (`/v1/sessions/*`). */
    sessions;
    adapters;
    calls;
    control;
    /** First-class ProsodySSM simulation observer, grader, and control-plane simulation decks/runs. */
    simulations;
    constructor(config) {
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
            authenticationReleaseNotice: (signal) => callQuery(endpoints.voiceAuthenticationReleaseNotice, this.opts, undefined, signal),
            createAuthenticationRelease: (request, signal) => callJSON(endpoints.createVoiceAuthenticationRelease, this.opts, request, signal),
            rename: this.renameSpeaker.bind(this),
            delete: this.deleteSpeaker.bind(this),
            transcript: this.speakerTranscript.bind(this),
        });
        this.memory = Object.freeze({
            recall: Object.freeze({ post: this.recallMemory.bind(this) }),
        });
        this.connectors = Object.freeze({
            list: (secretRefs, signal) => callQuery(endpoints.listConnectors, this.opts, secretRefs?.length ? { secret_refs: secretRefs } : undefined, signal),
            startOAuth: (request, signal) => callJSON(endpoints.startConnectorOAuth, this.opts, request, signal),
            completeOAuth: (request, signal) => callJSON(endpoints.completeConnectorOAuth, this.opts, request, signal),
            putCredential: (secretRef, request, signal) => callPut(endpoints.putConnectorCredential, this.opts, { secret_ref: secretRef }, request, signal),
            delete: (secretRef, signal) => callDelete(endpoints.deleteConnector, this.opts, { secret_ref: secretRef }, signal),
            test: (secretRef, request, signal) => callJSON(endpoints.testConnector, this.opts, request ?? {}, signal, { secret_ref: secretRef }),
        });
        this.kpi = Object.freeze({
            listSchemas: (signal) => callQuery(endpoints.listKpiSchemas, this.opts, undefined, signal),
            createSchema: (request, signal) => callJSON(endpoints.createKpiSchema, this.opts, request, signal),
            getSchema: (schemaId, signal) => callQuery(endpoints.getKpiSchema, this.opts, undefined, signal, { schema_id: schemaId }),
            reviseSchema: (schemaId, request, signal) => callPut(endpoints.reviseKpiSchema, this.opts, { schema_id: schemaId }, request, signal),
            archiveSchema: (schemaId, signal) => callDeleteVoid(endpoints.archiveKpiSchema, this.opts, { schema_id: schemaId }, signal),
            listAdapters: (signal) => callQuery(endpoints.listKpiAdapters, this.opts, undefined, signal),
            fitAdapter: (request, signal) => callJSON(endpoints.fitKpiAdapter, this.opts, request, signal),
            getSessionLabels: (sessionId, signal) => callQuery(endpoints.getSessionKpiLabels, this.opts, undefined, signal, { session_id: sessionId }),
            writeSessionLabel: (sessionId, request, signal) => callPut(endpoints.writeSessionKpiLabel, this.opts, { session_id: sessionId }, request, signal),
            predictSession: (sessionId, signal) => callJSON(endpoints.predictSessionKpi, this.opts, {}, signal, { session_id: sessionId }),
        });
        this.sessions = Object.freeze({
            list: (limit, signal) => callQuery(endpoints.listSessions, this.opts, limit !== undefined ? { limit } : undefined, signal),
            create: (signal) => callJSON(endpoints.createSession, this.opts, {}, signal),
            getAnalysis: (sessionId, signal) => callQuery(endpoints.getSessionAnalysis, this.opts, undefined, signal, { session_id: sessionId }),
            registerAudio: (sessionId, request, signal) => callPostVoid(endpoints.registerSessionAudio, this.opts, { session_id: sessionId }, request, signal),
            addTranscript: (sessionId, request, signal) => callPostVoid(endpoints.addSessionTranscript, this.opts, { session_id: sessionId }, request, signal),
        });
        this.realtime = Object.freeze({
            createSession: this.createRealtimeSession.bind(this),
            createCall: this.createRealtimeCall.bind(this),
            endCall: this.endRealtimeCall.bind(this),
        });
        this.stream = Object.freeze({
            session: (options) => this.openRealtimeSession(options),
            connect: (handlers, options) => this.openRealtimeStream(handlers, options),
            health: (signal) => callQuery(endpoints.streamHealth, this.opts, undefined, signal),
            sessions: (signal) => callQuery(endpoints.listStreamSessions, this.opts, undefined, signal),
            history: (orgSlug, limit, signal) => callQuery(endpoints.listStreamHistory, this.opts, limit !== undefined ? { limit } : undefined, signal, { org_slug: orgSlug }),
            transcript: (orgSlug, sessionId, signal) => callQuery(endpoints.getStreamTranscript, this.opts, undefined, signal, { org_slug: orgSlug, session_id: sessionId }),
            updateSynthesisReferenceConsent: (sessionId, command, signal) => callJSON(endpoints.updateSynthesisReferenceConsent, this.opts, command, signal, { session_id: sessionId }),
        });
    }
    // ──────────────────────── Transcription (REST) ────────────────────
    /** Transcribe a recording over REST; diarization and vocal measurement are options. */
    async transcribe(audio, options, signal) {
        const conversation = await this.analyzeConversation(audio, options, signal);
        return transcriptionFromConversation(conversation, options);
    }
    // ──────────────────────────── Phonetics ───────────────────────────
    /**
     * Acoustic IPA transcription (`POST /v1/phonetics/ipa`): the recording as
     * timed IPA segments, read off the audio itself. "nope" versus "mope" is
     * decided by the word-initial nasal's spectrum, not by parsing text.
     */
    async ipa(audio, signal) {
        const formData = await audioFormData(audio);
        return callForm(endpoints.phoneticsIpa, this.opts, formData, signal);
    }
    // ──────────────────────────── Analysis ────────────────────────────
    /**
     * Raw batch analysis result, parsed as `AnalysisResult`. A local path,
     * Buffer, Uint8Array, or Blob is uploaded (`POST /v1/analyze/audio`); an
     * `http(s)` URL is fetched by the API (`POST /v1/analyze/url`).
     */
    async analyze(audio, options, signal) {
        if (isAudioUrl(audio)) {
            const fetched = await callJSON(endpoints.analyzeUrl, this.opts, {
                audio_url: audio,
                language: options?.language,
                session_id: options?.sessionId,
            }, signal);
            return parseAnalysisResult(fetched);
        }
        const formData = await audioFormData(audio);
        if (options?.language)
            formData.append('language', options.language);
        if (options?.sessionId)
            formData.append('session_id', options.sessionId);
        const diarize = options?.diarize !== false;
        formData.append('diarize', diarize ? 'true' : 'false');
        const raw = await callForm(endpoints.analyzeAudio, this.opts, formData, signal);
        return parseAnalysisResult(raw);
    }
    /** Analyze one recording into a diarized conversation with vocal measurements. */
    async analyzeConversation(audio, options, signal) {
        return Conversation.fromAnalysis(await this.analyze(audio, options, signal));
    }
    // ────────────────── One-call readouts (batch analysis) ───────────
    /** Diarized turns with text: who said what, and when. */
    async getTurns(audio, options, signal) {
        return (await this.analyzeConversation(audio, options, signal)).getTurns();
    }
    /** Turn timing on the model's 80ms frame clock: `{speaker_id, start_ms, end_ms}`, no text. */
    async getTurnBoundaries(audio, options, signal) {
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
    async getEvents(audio, options, signal) {
        const result = await this.analyze(audio, options, signal);
        return [...(result.events ?? [])];
    }
    /** The recording-local speakers with talk time and turn counts. */
    async getSpeakers(audio, options, signal) {
        return (await this.analyzeConversation(audio, options, signal)).getSpeakers();
    }
    /** Analyze base64-encoded audio over the JSON endpoint. */
    async analyzeBase64(base64Audio, options, signal) {
        const raw = await callJSON(endpoints.analyzeBase64, this.opts, {
            audio_base64: base64Audio,
            language: options?.language,
            session_id: options?.sessionId,
            output_format: 'json',
        }, signal);
        return parseAnalysisResult(raw);
    }
    /** Analyze raw PCM (Int16/Float32/ArrayBuffer) by wrapping it as WAV first. */
    async analyzePCM(pcmData, options, signal) {
        const sampleRate = options?.sampleRate || 16000;
        const channels = options?.channels || 1;
        const bitDepth = options?.bitDepth || 16;
        let samples;
        if (pcmData instanceof Float32Array) {
            samples = new Int16Array(pcmData.length);
            for (let i = 0; i < pcmData.length; i++) {
                samples[i] = Math.max(-32768, Math.min(32767, pcmData[i] * 32768));
            }
        }
        else if (pcmData instanceof ArrayBuffer) {
            samples = new Int16Array(pcmData);
        }
        else {
            samples = pcmData;
        }
        const wavBuffer = createWavBuffer(samples, sampleRate, channels, bitDepth);
        return this.analyze(Buffer.from(wavBuffer), options, signal);
    }
    // ───────────────────────── Speaker identity ──────────────────────
    /** People resolved from stored speaker profiles within this API key's data scope. */
    async listSpeakers(limit = 500, signal) {
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
            throw new Error('listSpeakers limit must be an integer from 1 to 1000');
        }
        return callQuery(endpoints.listSpeakers, this.opts, { limit }, signal);
    }
    /** Diarize an enrollment recording without persisting any identity yet. */
    async previewSpeakerEnrollment(audio, signal, releaseId) {
        const formData = await enrollmentForm(audio);
        if (releaseId)
            formData.append('release_id', releaseId);
        return callForm(endpoints.previewEnrollment, this.opts, formData, signal);
    }
    /** Persist an operator-confirmed mapping from every previewed lane to a person. */
    async confirmSpeakerEnrollment(audio, previewSha256, mappings, signal, releaseId) {
        if (!previewSha256)
            throw new Error('confirmSpeakerEnrollment requires previewSha256');
        if (mappings.length === 0)
            throw new Error('confirmSpeakerEnrollment requires mappings');
        const formData = await enrollmentForm(audio);
        formData.append('preview_sha256', previewSha256);
        formData.append('mapping_json', JSON.stringify(mappings));
        if (releaseId)
            formData.append('release_id', releaseId);
        return callForm(endpoints.confirmEnrollment, this.opts, formData, signal);
    }
    /** Rename an enrolled person (`PATCH /v1/voice/speakers/{person_id}`). */
    async renameSpeaker(personId, displayName, signal) {
        if (!personId)
            throw new Error('speakers.rename requires personId');
        if (!displayName.trim())
            throw new Error('speakers.rename requires a non-empty displayName');
        return callPatch(endpoints.renameSpeaker, this.opts, { person_id: personId }, { display_name: displayName }, signal);
    }
    /** Forget an enrolled person and their stored moments (`DELETE /v1/voice/speakers/{person_id}`). */
    async deleteSpeaker(personId, signal) {
        if (!personId)
            throw new Error('speakers.delete requires personId');
        return callDelete(endpoints.deleteSpeaker, this.opts, { person_id: personId }, signal);
    }
    /** Turns attributed to one enrolled person across stored sessions. */
    async speakerTranscript(personId, maxTurns = 200, signal) {
        if (!personId)
            throw new Error('speakers.transcript requires personId');
        if (!Number.isInteger(maxTurns) || maxTurns < 1 || maxTurns > 1000) {
            throw new Error('speakers.transcript maxTurns must be an integer from 1 to 1000');
        }
        return callQuery(endpoints.speakerTranscript, this.opts, { max_turns: maxTurns }, signal, { person_id: personId });
    }
    // ────────────────────── Realtime rooms & calls ───────────────────
    async createRealtimeSession(request = {}, signal) {
        return callJSON(endpoints.createRealtimeSession, this.opts, request, signal);
    }
    async createRealtimeCall(request, signal) {
        if (!request.to_number) {
            throw new Error('realtime.createCall requires to_number in E.164 format');
        }
        return callJSON(endpoints.createRealtimeCall, this.opts, request, signal);
    }
    async endRealtimeCall(sessionId, signal) {
        if (!sessionId)
            throw new Error('realtime.endCall requires sessionId');
        return callDeleteVoid(endpoints.endRealtimeCall, this.opts, { session_id: sessionId }, signal);
    }
    // ───────────────────────────── Memory ────────────────────────────
    /** A saved person's top-K significant moments, recency-ranked. */
    async recallMemory(personId, topK = 5, signal) {
        if (!personId)
            throw new Error('memory.recall.post requires personId');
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
    async submitCorrection(options, signal) {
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
    async submitSessionOutcome(options, signal) {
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
    async health(signal) {
        return callQuery(endpoints.health, this.opts, undefined, signal);
    }
    /** Deep model reachability health check (`GET /health/model`). */
    async modelHealth(signal) {
        return callQuery(endpoints.modelHealth, this.opts, undefined, signal);
    }
    // ─────────────────────── Realtime construction ───────────────────
    openRealtimeStream(handlers, options) {
        return new ProsodyRealtimeStream({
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
        }, handlers ?? {});
    }
    openRealtimeSession(options) {
        const { onUpdate, onError, onClose, onEvent, WebSocketImpl, ...defaults } = options ?? {};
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
function assertFeedbackRange(field, value, minimum, maximum) {
    if (value === undefined)
        return;
    if (!Number.isFinite(value) || value < minimum || value > maximum) {
        throw new Error(`${field} must be a finite number from ${minimum} to ${maximum}`);
    }
}
async function enrollmentForm(audio) {
    if (isAudioUrl(audio)) {
        throw new Error('Speaker enrollment requires an uploaded audio file');
    }
    return audioFormData(audio, {
        filename: typeof audio === 'string' ? undefined : 'enrollment.wav',
    });
}
