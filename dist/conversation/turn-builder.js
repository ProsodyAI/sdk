import { resolveLiveSpeakers } from './speaker-resolution.js';
import { isKnownSpeaker, normalizeSpeakerId, overlapMs, } from './turn-model.js';
import { prosodyFromState } from './prosody.js';
/** Append one ASR delta onto a turn. Punctuation sticks; words take a space. */
export function appendTranscriptPiece(existing, incoming) {
    const piece = incoming.trim();
    if (!piece)
        return existing;
    if (!existing)
        return piece;
    if (/^[.,!?;:]/.test(piece))
        return `${existing}${piece}`;
    return `${existing} ${piece}`;
}
/** Build speaker-owned turns and attach overlapping vocal measurements.
 *
 * Committed ``turn_boundary`` and ``barge_in`` edges and committed speaker
 * changes both cut turns, while each turn's ``[start_ms, end_ms]`` stays
 * anchored to its actual spoken segments.
 */
export function buildTurnsFromSegments(segments, steps, turnBoundaries = []) {
    const sorted = resolveLiveSpeakers(segments, steps)
        .map((segment) => ({ ...segment }))
        .sort((a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms);
    const prosodyAt = (startMs, endMs) => {
        let best = null;
        let bestOverlap = 0;
        for (const step of steps) {
            const overlap = overlapMs(startMs, endMs, step.timestamp_ms, step.timestamp_ms + 1000);
            if (overlap > bestOverlap) {
                bestOverlap = overlap;
                best = step;
            }
        }
        if (!best?.acoustic_state)
            return null;
        return prosodyFromState(best.acoustic_state, best.acoustic_change);
    };
    const edges = [...new Set(turnBoundaries.filter((ms) => Number.isFinite(ms)))].sort((a, b) => a - b);
    const spanIndex = (ms) => {
        let lo = 0;
        let hi = edges.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (ms < edges[mid])
                hi = mid;
            else
                lo = mid + 1;
        }
        return lo;
    };
    const turns = [];
    let lastSpanIdx = -1;
    for (const seg of sorted) {
        const text = seg.text.trim();
        if (!text)
            continue;
        const speakerId = normalizeSpeakerId(seg.speaker_id);
        const currentSpanIdx = edges.length ? spanIndex(seg.start_ms) : 0;
        const last = turns[turns.length - 1];
        const boundaryCrossed = Boolean(last && edges.length > 0 && currentSpanIdx !== lastSpanIdx);
        const speakerChanged = Boolean(last && last.speaker_id !== speakerId);
        const unknownInterim = seg.is_final === false && !isKnownSpeaker(speakerId);
        const shouldStartNew = !last || boundaryCrossed || (speakerChanged && !unknownInterim);
        if (!shouldStartNew && last) {
            last.text = appendTranscriptPiece(last.text, text);
            last.end_ms = Math.max(last.end_ms, seg.end_ms);
            last.final = seg.is_final === true;
            if (!last.prosody)
                last.prosody = prosodyAt(last.start_ms, last.end_ms);
            continue;
        }
        lastSpanIdx = currentSpanIdx;
        turns.push({
            speaker_id: speakerId,
            start_ms: seg.start_ms,
            end_ms: seg.end_ms,
            text,
            final: seg.is_final === true,
            prosody: prosodyAt(seg.start_ms, Math.max(seg.start_ms + 1, seg.end_ms)),
        });
    }
    return turns;
}
