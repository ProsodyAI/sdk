import { measurementFromState, } from '../conversation/prosody.js';
import { byMagnitude, momentsFromEvents, } from '../conversation/moments.js';
import { VoiceFrame, } from './step.js';
/**
 * Validate the stable batch envelope. Affect dimensions may each be `null`
 * on an unvoiced frame; a payload with only acoustic state is valid.
 */
export function parseAnalysisResult(value) {
    if (!isRecord(value)) {
        throw new Error('Analysis result must be a JSON object');
    }
    if (typeof value.prediction_id !== 'string' || !value.prediction_id) {
        throw new Error('Analysis result missing prediction_id');
    }
    if (typeof value.text !== 'string') {
        throw new Error('Analysis result missing text');
    }
    if (!isRecord(value.prosody)) {
        throw new Error('Analysis result missing prosody');
    }
    if (typeof value.duration !== 'number' || typeof value.word_count !== 'number') {
        throw new Error('Analysis result missing audio metadata');
    }
    return value;
}
/** Consumer view of one analyzed recording: timeline, transcript, and lanes. */
export class ConversationAnalysis {
    result;
    constructor(data) {
        this.result = data;
    }
    /** Full transcript text. */
    getTranscript() {
        return this.result.text;
    }
    /** Diarized turns, in order. */
    getTurns() {
        return [...(this.result.turns ?? [])];
    }
    /** One turn by index, or null when out of range. */
    getTurn(index) {
        if (!Number.isInteger(index) || index < 0)
            return null;
        return this.result.turns?.[index] ?? null;
    }
    /** Recording-local speakers with talk time and turn counts. */
    getSpeakers() {
        return recordingSpeakers(this.result);
    }
    /** Measured frames produced from Mimi-latent recurrent analysis. */
    getFrames(speakerId) {
        return voiceFrames(this.result)
            .filter((point) => speakerId === undefined || point.speaker_id === speakerId)
            .map((point) => VoiceFrame.fromTimelinePoint(point));
    }
    /** One frame by index, or null when out of range. */
    getVoiceFrame(index) {
        const frames = this.getFrames();
        if (!Number.isInteger(index) || index < 0 || index >= frames.length)
            return null;
        return frames[index] ?? null;
    }
    /** One physical measurement across the recording, optionally for one speaker. */
    getMeasurementSeries(path, speakerId) {
        return this.getFrames(speakerId).flatMap((frame) => {
            const value = measurementFromState(frame.getAcousticState(), path);
            return value === null ? [] : [{
                    startMs: frame.startMs,
                    endMs: frame.endMs,
                    speakerId: frame.speakerId,
                    value,
                }];
        });
    }
    /** Speaker-relative changes. The first frame in each speaker lane has none. */
    getChanges(speakerId) {
        return this.getFrames(speakerId).flatMap((frame) => {
            const delta = frame.getChange();
            if (!delta)
                return [];
            return [{
                    startMs: frame.startMs,
                    endMs: frame.endMs,
                    speakerId: frame.speakerId,
                    reference: delta.reference,
                    values: delta.values,
                }];
        });
    }
    /** Committed conversation events (`turn_boundary`, `barge_in`, `state_delta`, …) in commit order. */
    getEvents() {
        return [...(this.result.events ?? [])];
    }
    /** Committed `turn_boundary` events, ordered by onset `frame_ms`. */
    getTurnBoundaries() {
        return (this.result.events ?? [])
            .filter((event) => event.type === 'turn_boundary')
            .sort((a, b) => a.frame_ms - b.frame_ms || a.commit_ms - b.commit_ms);
    }
    /** Committed `state_delta` moments, in commit order. */
    getMoments(speakerId) {
        return momentsFromEvents(this.result.events, this.result.turns).filter((moment) => speakerId === undefined || moment.speakerId === speakerId);
    }
    /** Committed moments sorted by descending magnitude. */
    getTopMoments(limit = 10, speakerId) {
        return byMagnitude(this.getMoments(speakerId)).slice(0, Math.max(0, limit));
    }
    /** The measurement bundle on the latest (or indexed) frame. */
    getProsody(frameIndex) {
        if (frameIndex === undefined) {
            const frames = this.getFrames();
            return frames[frames.length - 1]?.getProsody() ?? null;
        }
        return this.getVoiceFrame(frameIndex)?.getProsody() ?? null;
    }
    /** File-level emotional attributes. Null when every dimension is null. */
    getVad() {
        const { valence, arousal, dominance } = this.result.prosody;
        if (valence == null && arousal == null && dominance == null)
            return null;
        return { valence, arousal, dominance };
    }
    /** Valence for the whole file, or for one turn. Null on an unvoiced frame. */
    getValence(turnIndex) {
        if (turnIndex === undefined)
            return finiteOrNull(this.result.prosody.valence);
        return finiteOrNull(this.getTurn(turnIndex)?.prosody?.valence ?? null);
    }
    /** Raw API timeline for consumers that need the wire shape. */
    getTimeline() {
        return [...(this.result.prosody_timeline ?? [])];
    }
}
function recordingSpeakers(result) {
    const ids = [];
    const seen = new Set();
    const turnCounts = new Map();
    const turnDurations = new Map();
    const frameCounts = new Map();
    const add = (speakerId) => {
        if (speakerId && !seen.has(speakerId)) {
            seen.add(speakerId);
            ids.push(speakerId);
        }
    };
    for (const turn of result.turns ?? []) {
        add(turn.speaker_id);
        turnCounts.set(turn.speaker_id, (turnCounts.get(turn.speaker_id) ?? 0) + 1);
        turnDurations.set(turn.speaker_id, (turnDurations.get(turn.speaker_id) ?? 0) + Math.max(0, turn.end_ms - turn.start_ms));
    }
    for (const speaker of result.per_speaker ?? [])
        add(speaker.speaker_id);
    for (const speakerId of result.diarization?.speakers ?? [])
        add(speakerId);
    for (const point of result.prosody_timeline ?? []) {
        add(point.speaker_id);
        if (point.speaker_id) {
            frameCounts.set(point.speaker_id, (frameCounts.get(point.speaker_id) ?? 0) + 1);
        }
    }
    const summaries = new Map((result.per_speaker ?? []).map((speaker) => [speaker.speaker_id, speaker]));
    return ids.map((speakerId) => {
        const summary = summaries.get(speakerId);
        return {
            speaker_id: speakerId,
            talk_ms: summary?.talk_ms ?? turnDurations.get(speakerId) ?? 0,
            turn_count: turnCounts.get(speakerId) ?? 0,
            window_count: summary?.window_count ?? frameCounts.get(speakerId) ?? 0,
        };
    });
}
/** The measured frames of a call, in order. Empty when `diarize: false`. */
export function voiceFrames(result) {
    return (result.prosody_timeline ?? []).filter((point) => point.acoustic_state != null);
}
/** Read one measurement across a call, skipping frames where it was not measurable. */
export function measurementSeries(result, path) {
    const series = [];
    for (const point of voiceFrames(result)) {
        const value = measurementFromState(point.acoustic_state ?? null, path);
        if (value !== null) {
            series.push({
                start_ms: point.start_ms,
                end_ms: point.end_ms,
                speaker_id: point.speaker_id,
                value,
            });
        }
    }
    return series;
}
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function finiteOrNull(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
