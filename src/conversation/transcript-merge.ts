import type { TranscriptUpdateSegment } from '../types.js';
import {
  isKnownSpeaker,
  normalizeSpeakerId,
  type LiveSegment,
} from './turn-model.js';

type AcousticProvenance = LiveSegment & {
  sourceSpeakerId?: string | null;
  arrivalSpeakerId?: string;
};

function stableSource(segment: LiveSegment): string {
  const withSource = segment as AcousticProvenance;
  return withSource.sourceSpeakerId
    ?? normalizeSpeakerId(withSource.arrivalSpeakerId ?? segment.speaker_id);
}

function rawSource(segment: LiveSegment): string | null {
  return (segment as AcousticProvenance).sourceSpeakerId ?? null;
}

function matchingSource(segment: LiveSegment): string {
  const source = stableSource(segment);
  return isKnownSpeaker(source) ? source : 'unbound';
}

/**
 * Merge one transcript update by result ID, raw source, and acoustic span.
 * A replayed final is idempotent; an interleaved lane's forming word and an
 * earlier committed word survive a producer result-ID collision.
 */
export function mergeTranscriptUpdateSegments(
  current: LiveSegment[],
  incoming: LiveSegment[],
  resultId: string,
  isFinal: boolean,
  speechFinal = false,
): LiveSegment[] {
  const closesSpeech = isFinal && speechFinal;
  const lastIncomingIndex = incoming.length - 1;
  const nextSegments: LiveSegment[] = incoming.map((segment, index) => ({
    ...segment,
    speaker_id: normalizeSpeakerId(segment.speaker_id),
    result_id: resultId || segment.result_id,
    is_final: isFinal,
    speech_final: closesSpeech && index === lastIncomingIndex,
  }));
  if (!resultId) {
    if (!isFinal) return [...current, ...nextSegments];
    const key = (segment: LiveSegment) => JSON.stringify([
      stableSource(segment), segment.start_ms, segment.end_ms, segment.text,
    ]);
    const seen = new Map(current.flatMap((segment, index) =>
      segment.is_final ? [[key(segment), index] as const] : []));
    let result: LiveSegment[] | null = null;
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
  const span = (segment: LiveSegment) => JSON.stringify([
    matchingSource(segment), segment.start_ms, segment.end_ms,
  ]);
  const accepted = isFinal ? nextSegments : nextSegments.filter((segment) =>
    !current.some((prior) => prior.result_id === resultId && prior.is_final
      && span(prior) === span(segment)));
  if (accepted.length === 0) {
    if (!isFinal) return current;
    const open = current.filter((segment) => segment.result_id === resultId && !segment.is_final);
    const retained = open.length <= 1
      ? current.filter((segment) => segment.result_id !== resultId || segment.is_final)
      : current;
    if (!closesSpeech || retained.length === 0) return retained;
    const withEndpoint = [...retained];
    withEndpoint[withEndpoint.length - 1] = {
      ...withEndpoint[withEndpoint.length - 1], speech_final: true,
    };
    return withEndpoint;
  }
  const incomingSpans = new Set(accepted.map(span));
  const incomingSources = new Set(accepted.map(matchingSource));
  const crossed = new Set<LiveSegment>();
  const ambiguousFinals = new Set<LiveSegment>();
  if (isFinal) {
    for (const next of accepted) {
      const simultaneous = current.filter((prior) => prior.result_id === resultId
        && !prior.is_final && (prior.start_ms === next.start_ms
          || (prior.start_ms < next.end_ms && next.start_ms < prior.end_ms)));
      const competingSource = simultaneous.some((prior) => rawSource(prior) !== null
        && rawSource(prior) !== rawSource(next));
      if (competingSource) ambiguousFinals.add(next);
      const overlapping = simultaneous.filter((prior) =>
        !(rawSource(prior) !== null && rawSource(prior) !== rawSource(next))
        && !(prior.speaker_committed && normalizeSpeakerId(prior.speaker_id)
          !== normalizeSpeakerId(next.speaker_id)));
      if (!competingSource && overlapping.length === 1) crossed.add(overlapping[0]!);
    }
  }
  const retained = current.filter((segment) => {
    if (segment.result_id !== resultId) return true;
    if (!segment.is_final) {
      if (crossed.has(segment)) return false;
      const source = matchingSource(segment);
      if (!incomingSources.has(source)) return true;
      if (source !== 'unbound') return false;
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
export function applyTranscriptRevisionToSegments(
  current: LiveSegment[],
  incoming: TranscriptUpdateSegment[],
  resultId: string,
  startMs: number,
  endMs: number,
  abstainOnOtherSpeaker = false,
): LiveSegment[] {
  if (endMs <= startMs || incoming.length === 0) return current;
  const revisionSpeaker = normalizeSpeakerId(incoming[0]?.speaker_id);
  if (incoming.some((segment) => normalizeSpeakerId(segment.speaker_id) !== revisionSpeaker)) return current;
  if (abstainOnOtherSpeaker && current.some((segment) =>
    segment.start_ms < endMs && Math.max(segment.start_ms + 1, segment.end_ms) > startMs
    && isKnownSpeaker(segment.speaker_id)
    && normalizeSpeakerId(segment.speaker_id) !== revisionSpeaker)) return current;
  const overlapping = current.filter((segment) => {
    if (segment.start_ms >= endMs || Math.max(segment.start_ms + 1, segment.end_ms) <= startMs) return false;
    const speaker = normalizeSpeakerId(segment.speaker_id);
    return speaker === revisionSpeaker || !isKnownSpeaker(speaker);
  });
  // A revision carries no source lane on the live socket. Distinct raw
  // sources, or simultaneous unresolved words, cannot be assigned to one
  // corrected speaker just because their midpoints share a revision window.
  const sourced = overlapping.filter((segment) => rawSource(segment) !== null);
  if (sourced.length > 0 && (sourced.length !== overlapping.length
    || sourced.some((segment) => rawSource(segment) !== rawSource(sourced[0]!)))) return current;
  const stronglyOverlaps = (left: LiveSegment, right: LiveSegment) => {
    const leftEnd = Math.max(left.start_ms + 1, left.end_ms);
    const rightEnd = Math.max(right.start_ms + 1, right.end_ms);
    const overlap = Math.max(0, Math.min(leftEnd, rightEnd) - Math.max(left.start_ms, right.start_ms));
    return overlap * 2 >= Math.min(leftEnd - left.start_ms, rightEnd - right.start_ms);
  };
  if (overlapping.some((segment, index) => overlapping.slice(index + 1).some((other) =>
    (!isKnownSpeaker(segment.speaker_id) || !isKnownSpeaker(other.speaker_id))
      && stronglyOverlaps(segment, other)))) return current;
  const retained = current.filter((segment) => {
    const midpoint = Math.floor((segment.start_ms + segment.end_ms) / 2);
    if (midpoint < startMs || midpoint >= endMs) return true;
    const speaker = normalizeSpeakerId(segment.speaker_id);
    return speaker !== revisionSpeaker && isKnownSpeaker(speaker);
  });
  const revised: LiveSegment[] = incoming.map((segment) => ({
    ...segment,
    speaker_id: normalizeSpeakerId(segment.speaker_id),
    result_id: resultId || segment.result_id,
    is_final: true,
    speech_final: false,
  }));
  return [...retained, ...revised].sort(
    (a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms,
  );
}

/**
 * Relabel the segments a committed speaker span covers. A segment the model
 * already committed to a speaker (`speaker_committed`) keeps its label; any
 * other segment must fit entirely inside the committed audio span. A word
 * crossing a turn boundary stays unresolved until exact evidence settles it.
 */
export function applySpeakerUpdateToSegments(
  segments: LiveSegment[],
  startMs: number,
  endMs: number,
  speakerId: string,
): LiveSegment[] {
  const resolved = normalizeSpeakerId(speakerId);
  if (!isKnownSpeaker(resolved) || !segments.length) return segments;
  const spanEnd = Math.max(startMs + 1, endMs);
  let changed = false;
  const next = segments.map((segment) => {
    if (segment.speaker_committed) return segment;
    const segEnd = Math.max(segment.start_ms + 1, segment.end_ms);
    if (segment.start_ms < startMs || segEnd > spanEnd) return segment;
    changed = true;
    return { ...segment, speaker_id: resolved, speaker_committed: true };
  });
  return changed ? next : segments;
}

/** A committed speaker span on the session clock. */
export type CommittedSpan = { startMs: number; endMs: number; speakerId: string };

/**
 * Re-apply every committed span to the segments on hand. A span's verdict and
 * the words inside it arrive on separate cadences, so words for an
 * already-decided span can land after its commit.
 */
export function applyCommittedSpans(
  segments: LiveSegment[],
  spans: readonly CommittedSpan[],
): LiveSegment[] {
  let next = segments;
  for (const span of spans) {
    next = applySpeakerUpdateToSegments(next, span.startMs, span.endMs, span.speakerId);
  }
  return next;
}
