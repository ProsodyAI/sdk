import { prosodyDeltaFromWire, prosodyFromState, prosodyStateFromWire, } from '../conversation/prosody.js';
/**
 * One measured interval of a call, built from a live `directive` event or a
 * batch `prosody_timeline` frame. `state` is what was measured; `change` is
 * what it moved; both share the same family shape.
 */
export class VoiceFrame {
    /** Conversation-local lane this frame was attributed to. */
    speakerId;
    /** Position of this frame's tip on the session audio clock, in ms. */
    timestampMs;
    /** Start of the measured interval, in ms. */
    startMs;
    /** End of the measured interval, in ms. */
    endMs;
    /** How the voice sounded. Null when this frame carried no acoustic state. */
    state;
    /** What this frame moved against this speaker's own baseline. Null on the speaker's first frame. */
    change;
    /** Measured valence/arousal/dominance. Null when the frame carried no affect block; each component is null on an unvoiced frame. */
    vad;
    wireState;
    wireChange;
    constructor(args) {
        this.speakerId = args.speakerId;
        this.timestampMs = args.timestampMs;
        this.startMs = args.startMs;
        this.endMs = args.endMs;
        this.wireState = args.state;
        this.wireChange = args.change;
        this.state = prosodyStateFromWire(args.state);
        this.change = prosodyStateFromWire(args.state)
            ? prosodyDeltaFromWire(args.change)?.values ?? null
            : null;
        this.vad = args.affect;
    }
    /** Build a frame from a live `directive` event off `/v1/stream/realtime`. */
    static fromDirective(event) {
        const valence = event.valence ?? event.prosody?.valence ?? null;
        const arousal = event.arousal ?? event.prosody?.arousal ?? null;
        const dominance = event.dominance ?? event.prosody?.dominance ?? null;
        return new VoiceFrame({
            speakerId: event.speaker_id,
            timestampMs: event.timestamp_ms,
            startMs: Math.max(0, event.timestamp_ms - 1000),
            endMs: event.timestamp_ms,
            state: event.acoustic_state ?? null,
            change: event.acoustic_change ?? null,
            affect: affectVadFrom(valence, arousal, dominance),
        });
    }
    /** Build a frame from one diarized batch point on `prosody_timeline`. */
    static fromTimelinePoint(point) {
        return new VoiceFrame({
            speakerId: point.speaker_id ?? 'unknown',
            timestampMs: point.end_ms,
            startMs: point.start_ms,
            endMs: point.end_ms,
            state: point.acoustic_state ?? null,
            change: point.acoustic_change ?? null,
            affect: affectVadFrom(point.valence, point.arousal, point.dominance),
        });
    }
    /** Build a frame from a live step without a full directive payload. */
    static fromLiveStep(args) {
        return new VoiceFrame({
            speakerId: args.speakerId,
            timestampMs: args.timestampMs,
            startMs: Math.max(0, args.timestampMs - 1000),
            endMs: args.timestampMs,
            state: args.acousticState,
            change: args.acousticChange ?? null,
            affect: args.affect ?? null,
        });
    }
    /** Conversation-local lane this frame was attributed to. */
    getSpeakerId() {
        return this.speakerId;
    }
    /** Raw wire `acoustic_state` payload, for consumers that parse the wire themselves. */
    getAcousticState() {
        return this.wireState;
    }
    /** Raw wire `acoustic_change` payload, for consumers that parse the wire themselves. */
    getAcousticChange() {
        return this.wireChange;
    }
    /** The measurement bundle for this frame: `state` plus `change`. */
    getProsody() {
        return prosodyFromState(this.wireState, this.wireChange);
    }
    /** The committed movement with the baseline it was judged against. */
    getChange() {
        return prosodyDeltaFromWire(this.wireChange);
    }
}
/** Build an `AffectVad` from the wire; `null` when every dimension is null. */
function affectVadFrom(valence, arousal, dominance) {
    if (valence == null && arousal == null && dominance == null)
        return null;
    return { valence, arousal, dominance };
}
