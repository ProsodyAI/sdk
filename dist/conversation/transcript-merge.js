import { isKnownSpeaker, normalizeSpeakerId, validAcousticSupport, } from './turn-model.js';
function stableSource(segment) {
    const withSource = segment;
    return withSource.sourceSpeakerId
        ?? segment.source_speaker_id
        ?? normalizeSpeakerId(withSource.arrivalSpeakerId ?? segment.speaker_id);
}
function rawSource(segment) {
    return segment.sourceSpeakerId ?? segment.source_speaker_id ?? null;
}
function matchingSource(segment) {
    const source = stableSource(segment);
    return isKnownSpeaker(source) ? source : 'unbound';
}
/**
 * Merge one transcript update by result ID, raw source, and acoustic span.
 * A replayed final is idempotent; an interleaved lane's forming word and an
 * earlier committed word survive a producer result-ID collision.
 */
export function mergeTranscriptUpdateSegments(current, incoming, resultId, isFinal, speechFinal = false) {
    const closesSpeech = isFinal && speechFinal;
    const lastIncomingIndex = incoming.length - 1;
    const nextSegments = incoming.map((segment, index) => ({
        ...segment,
        speaker_id: normalizeSpeakerId(segment.speaker_id),
        result_id: resultId || segment.result_id,
        is_final: isFinal,
        speech_final: closesSpeech && index === lastIncomingIndex,
    }));
    if (!resultId) {
        if (!isFinal)
            return [...current, ...nextSegments];
        const key = (segment) => JSON.stringify([
            stableSource(segment), segment.start_ms, segment.end_ms, segment.text,
        ]);
        const seen = new Map(current.flatMap((segment, index) => segment.is_final ? [[key(segment), index]] : []));
        let result = null;
        for (const segment of nextSegments) {
            const signature = key(segment);
            const priorIndex = seen.get(signature);
            if (priorIndex !== undefined) {
                const prior = (result ?? current)[priorIndex];
                if (segment.speech_final && prior && !prior.speech_final) {
                    result ??= [...current];
                    result[priorIndex] = { ...prior, speech_final: true };
                }
                continue;
            }
            result ??= [...current];
            seen.set(signature, result.length);
            result.push(segment);
        }
        return result ?? current;
    }
    const span = (segment) => JSON.stringify([
        matchingSource(segment), segment.start_ms, segment.end_ms,
    ]);
    const accepted = isFinal ? nextSegments : nextSegments.filter((segment) => !current.some((prior) => prior.result_id === resultId && prior.is_final
        && span(prior) === span(segment)));
    if (accepted.length === 0) {
        if (!isFinal)
            return current;
        const open = current.filter((segment) => segment.result_id === resultId && !segment.is_final);
        const retained = open.length <= 1
            ? current.filter((segment) => segment.result_id !== resultId || segment.is_final)
            : current;
        if (!closesSpeech || retained.length === 0)
            return retained;
        const withEndpoint = [...retained];
        withEndpoint[withEndpoint.length - 1] = {
            ...withEndpoint[withEndpoint.length - 1], speech_final: true,
        };
        return withEndpoint;
    }
    const incomingSpans = new Set(accepted.map(span));
    const incomingSources = new Set(accepted.map(matchingSource));
    const crossed = new Set();
    const ambiguousFinals = new Set();
    if (isFinal) {
        for (const next of accepted) {
            const simultaneous = current.filter((prior) => prior.result_id === resultId
                && !prior.is_final && (prior.start_ms === next.start_ms
                || (prior.start_ms < next.end_ms && next.start_ms < prior.end_ms)));
            const competingSource = simultaneous.some((prior) => rawSource(prior) !== null
                && rawSource(prior) !== rawSource(next));
            if (competingSource)
                ambiguousFinals.add(next);
            const overlapping = simultaneous.filter((prior) => !(rawSource(prior) !== null && rawSource(prior) !== rawSource(next))
                && !(prior.speaker_committed && normalizeSpeakerId(prior.speaker_id)
                    !== normalizeSpeakerId(next.speaker_id)
                    && !next.explicitUnverified
                    && next.speaker_authority !== 'unverified'));
            if (!competingSource && overlapping.length === 1)
                crossed.add(overlapping[0]);
        }
    }
    const retained = current.filter((segment) => {
        if (segment.result_id !== resultId)
            return true;
        if (!segment.is_final) {
            if (crossed.has(segment))
                return false;
            const source = matchingSource(segment);
            if (!incomingSources.has(source))
                return true;
            if (source !== 'unbound')
                return false;
            return !accepted.some((next) => !ambiguousFinals.has(next) && matchingSource(next) === source
                && segment.start_ms === next.start_ms);
        }
        return !incomingSpans.has(span(segment));
    });
    return [...retained, ...accepted];
}
/**
 * Apply one settled span from the second pass: drop the held segments whose
 * midpoint falls inside `[startMs, endMs)` and keep the revision's words,
 * all final, in their place. The live socket can require whole-window
 * abstention because its revision payload does not carry a source lane.
 */
export function applyTranscriptRevisionToSegments(current, incoming, resultId, startMs, endMs, abstainOnOtherSpeaker = false) {
    if (endMs <= startMs || incoming.length === 0)
        return current;
    const revisionSpeaker = normalizeSpeakerId(incoming[0]?.speaker_id);
    if (incoming.some((segment) => normalizeSpeakerId(segment.speaker_id) !== revisionSpeaker))
        return current;
    if (abstainOnOtherSpeaker && current.some((segment) => segment.start_ms < endMs && Math.max(segment.start_ms + 1, segment.end_ms) > startMs
        && isKnownSpeaker(segment.speaker_id)
        && normalizeSpeakerId(segment.speaker_id) !== revisionSpeaker))
        return current;
    const overlapping = current.filter((segment) => {
        if (segment.start_ms >= endMs || Math.max(segment.start_ms + 1, segment.end_ms) <= startMs)
            return false;
        const speaker = normalizeSpeakerId(segment.speaker_id);
        return speaker === revisionSpeaker || !isKnownSpeaker(speaker);
    });
    // A revision carries no source lane on the live socket. Distinct raw
    // sources, or simultaneous unresolved words, cannot be assigned to one
    // corrected speaker just because their midpoints share a revision window.
    const sourced = overlapping.filter((segment) => rawSource(segment) !== null);
    if (sourced.length > 0 && (sourced.length !== overlapping.length
        || sourced.some((segment) => rawSource(segment) !== rawSource(sourced[0]))))
        return current;
    const stronglyOverlaps = (left, right) => {
        const leftEnd = Math.max(left.start_ms + 1, left.end_ms);
        const rightEnd = Math.max(right.start_ms + 1, right.end_ms);
        const overlap = Math.max(0, Math.min(leftEnd, rightEnd) - Math.max(left.start_ms, right.start_ms));
        return overlap * 2 >= Math.min(leftEnd - left.start_ms, rightEnd - right.start_ms);
    };
    if (overlapping.some((segment, index) => overlapping.slice(index + 1).some((other) => (!isKnownSpeaker(segment.speaker_id) || !isKnownSpeaker(other.speaker_id))
        && stronglyOverlaps(segment, other))))
        return current;
    const retained = current.filter((segment) => {
        const midpoint = Math.floor((segment.start_ms + segment.end_ms) / 2);
        if (midpoint < startMs || midpoint >= endMs)
            return true;
        const speaker = normalizeSpeakerId(segment.speaker_id);
        return speaker !== revisionSpeaker && isKnownSpeaker(speaker);
    });
    const revised = incoming.map((segment) => ({
        ...segment,
        speaker_id: normalizeSpeakerId(segment.speaker_id),
        result_id: resultId || segment.result_id,
        is_final: true,
        speech_final: false,
    }));
    return [...retained, ...revised].sort((a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms);
}
/**
 * Relabel the segments a committed speaker span covers. A segment the model
 * already committed to a speaker (`speaker_committed`) keeps its label; any
 * other segment must fit entirely inside the committed audio span. A word
 * crossing a turn boundary stays unresolved until exact evidence settles it.
 */
export function applySpeakerUpdateToSegments(segments, startMs, endMs, speakerId) {
    const resolved = normalizeSpeakerId(speakerId);
    if (!isKnownSpeaker(resolved) || !segments.length)
        return segments;
    const spanEnd = Math.max(startMs + 1, endMs);
    let changed = false;
    const next = segments.map((segment) => {
        if (segment.speaker_committed)
            return segment;
        if (segment.speaker_authority === 'unverified')
            return segment;
        // A partial CTC support interval needs an exact source verdict. The generic
        // speaker update has no raw-source identity and cannot settle this word.
        if (segment.acoustic_support_start_ms !== undefined)
            return segment;
        const segEnd = Math.max(segment.start_ms + 1, segment.end_ms);
        if (segment.start_ms < startMs || segEnd > spanEnd)
            return segment;
        changed = true;
        return { ...segment, speaker_id: resolved, speaker_committed: true };
    });
    return changed ? next : segments;
}
/** Apply only continuous, unique raw-source verdict coverage to pending words. */
export function applySpeakerVerdictsToSegments(segments, verdicts) {
    let changed = false;
    const next = segments.map((segment) => {
        const hasAcousticStart = segment.acoustic_support_start_ms !== undefined;
        const hasAcousticEnd = segment.acoustic_support_end_ms !== undefined;
        if (hasAcousticStart !== hasAcousticEnd)
            return segment;
        const supportStart = segment.acoustic_support_start_ms;
        const supportEnd = segment.acoustic_support_end_ms;
        if (hasAcousticStart && !validAcousticSupport(supportStart, supportEnd, segment.start_ms, segment.end_ms))
            return segment;
        const pending = segment.speaker_authority === 'unverified'
            || (normalizeSpeakerId(segment.speaker_id) === 'unknown' && hasAcousticStart);
        if (!pending || (!segment.source_speaker_id && !hasAcousticStart))
            return segment;
        const startMs = supportStart ?? segment.start_ms;
        const endMs = supportEnd ?? Math.max(segment.start_ms + 1, segment.end_ms);
        const overlapping = verdicts.filter((verdict) => verdict.start_ms < endMs
            && verdict.end_ms > startMs);
        const verified = overlapping.filter((verdict) => verdict.authority === 'verified'
            && (!segment.source_speaker_id || verdict.source_speaker_id === segment.source_speaker_id));
        const sources = [...new Set(verified.map((verdict) => verdict.source_speaker_id))];
        const targets = [...new Set(verified.map((verdict) => verdict.speaker_id))];
        const tailConflict = supportEnd !== undefined && verdicts.some((verdict) => verdict.start_ms < segment.end_ms && verdict.end_ms > endMs
            && (verdict.authority !== 'verified' || verdict.source_speaker_id !== sources[0]
                || verdict.speaker_id !== targets[0]));
        if (segment.speaker_verdict === 'held' || verified.length !== overlapping.length
            || sources.length > 1 || targets.length > 1 || tailConflict
            || (segment.speaker_verdict_source_speaker_id !== undefined && sources.length > 0
                && sources[0] !== segment.speaker_verdict_source_speaker_id)
            || (segment.speaker_verdict_speaker_id !== undefined && targets.length > 0
                && targets[0] !== segment.speaker_verdict_speaker_id)) {
            if (segment.speaker_verdict === 'held' && segment.speaker_id === 'unknown')
                return segment;
            changed = true;
            return { ...segment, speaker_id: 'unknown', speaker_committed: false,
                speaker_verdict: 'held', speaker_verdict_speaker_id: undefined };
        }
        let coveredUntil = startMs;
        for (const verdict of verified.sort((a, b) => a.start_ms - b.start_ms)) {
            if (verdict.start_ms > coveredUntil)
                break;
            coveredUntil = Math.max(coveredUntil, verdict.end_ms);
        }
        const target = targets[0];
        if (target !== undefined && coveredUntil >= endMs) {
            if (segment.speaker_verdict === 'verified' && segment.speaker_id === target)
                return segment;
            changed = true;
            return { ...segment, speaker_id: target, speaker_verdict_source_speaker_id: sources[0],
                speaker_authority: 'unverified', speaker_committed: true,
                speaker_verdict: 'verified', speaker_verdict_speaker_id: target };
        }
        if (segment.speaker_verdict === 'verified') {
            changed = true;
            return { ...segment, speaker_id: 'unknown', speaker_committed: false,
                speaker_verdict: undefined, speaker_verdict_speaker_id: undefined };
        }
        return segment;
    });
    return changed ? next : segments;
}
/**
 * Re-apply every committed span to the segments on hand. A span's verdict and
 * the words inside it arrive on separate cadences, so words for an
 * already-decided span can land after its commit.
 */
export function applyCommittedSpans(segments, spans) {
    let next = segments;
    for (const span of spans) {
        next = applySpeakerUpdateToSegments(next, span.startMs, span.endMs, span.speakerId);
    }
    return next;
}
