import { isProsodyEventType, parseProsodyEvent } from './events.js';
import { errorFromRealtimeClose, errorFromRealtimeEvent } from '../client/errors.js';
import { VoiceFrame } from '../analysis/step.js';
/**
 * Lower-level live analysis client for `WS /v1/stream/realtime`. Requires a
 * developer `psk_*` key, so it belongs on trusted servers and Node workers.
 */
export class ProsodyRealtimeStream {
    config;
    handlers;
    socket = null;
    opened = false;
    closed = false;
    constructor(config, handlers = {}) {
        if (!config.apiKey) {
            throw new Error('ProsodyRealtimeStream requires apiKey');
        }
        this.config = config;
        this.handlers = handlers;
    }
    get sessionId() {
        return this.config.sessionId;
    }
    get readyState() {
        return this.socket?.readyState ?? WebSocket.CLOSED;
    }
    /** Open the socket and send the config frame. Resolves on `config_ack`. */
    connect(signal) {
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
            const fail = (error) => {
                if (settled)
                    return;
                settled = true;
                cleanupAbort();
                reject(error);
            };
            signal?.addEventListener('abort', onAbort, { once: true });
            socket.onopen = () => {
                this.opened = true;
                try {
                    socket.send(JSON.stringify(this.buildConfig()));
                }
                catch (error) {
                    fail(toError(error));
                }
            };
            socket.onmessage = (event) => {
                try {
                    const payload = decodeSocketData(event.data);
                    if (!isRecord(payload) || typeof payload.type !== 'string') {
                        return;
                    }
                    this.handlers.onEvent?.(payload);
                    if (payload.type === 'config_ack') {
                        const ack = payload;
                        if (!settled) {
                            settled = true;
                            cleanupAbort();
                            resolve(ack);
                        }
                        this.handlers.onConfigAck?.(ack);
                        return;
                    }
                    if (payload.type === 'frame_ack') {
                        this.handlers.onFrameAck?.(payload);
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
                }
                catch (error) {
                    const err = toError(error);
                    this.handlers.onError?.(err);
                    if (!settled)
                        fail(err);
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
    sendAudio(chunk) {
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
    end() {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN)
            return;
        this.socket.send(JSON.stringify({ type: 'end' }));
    }
    /** Send one JSON control frame as a text message (e.g. `voice_profile_update`). */
    sendControl(message) {
        if (!this.socket || this.socket.readyState !== WebSocket.OPEN)
            return;
        this.socket.send(JSON.stringify(message));
    }
    /** Label a committed speaker lane on this live session. */
    sendVoiceProfileUpdate(speakerId, displayName) {
        this.sendControl({
            type: 'voice_profile_update',
            speaker_id: speakerId,
            display_name: displayName,
        });
    }
    /** Grant or withdraw synthesis-reference capture consent on this live session. */
    sendSynthesisReferenceConsent(params) {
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
    close(code = 1000, reason = 'client_close') {
        if (this.closed || !this.socket)
            return;
        this.closed = true;
        try {
            this.socket.close(code, reason);
        }
        catch {
            // ignore
        }
        this.socket = null;
    }
    async [Symbol.asyncDispose]() {
        this.close();
    }
    buildConfig() {
        const encoding = (this.config.encoding ?? 'pcm16').toLowerCase();
        const sampleRate = this.config.sampleRate ?? 16_000;
        const config = {
            type: 'config',
            api_key: this.config.apiKey,
            encoding,
            sample_rate: sampleRate,
            source: this.config.source ?? 'sdk',
        };
        if (this.config.sessionId)
            config.session_id = this.config.sessionId;
        if (this.config.analysisMode)
            config.analysis_mode = this.config.analysisMode;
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
    dispatch(event) {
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
export function realtimeWsUrl(baseUrl) {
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
function decodeSocketData(data) {
    if (typeof data === 'string')
        return JSON.parse(data);
    if (data instanceof ArrayBuffer) {
        return JSON.parse(new TextDecoder().decode(new Uint8Array(data)));
    }
    if (ArrayBuffer.isView(data)) {
        return JSON.parse(new TextDecoder().decode(data));
    }
    // Node ws may deliver Buffer
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(data)) {
        return JSON.parse(data.toString('utf8'));
    }
    throw new Error('Unsupported WebSocket message type');
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function toError(error) {
    return error instanceof Error ? error : new Error(String(error));
}
