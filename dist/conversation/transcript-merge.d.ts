import type { SpeakerVerdictEvent, TranscriptUpdateSegment } from '../types/index.js';
import { type LiveSegment } from './turn-model.js';
/**
 * Merge one transcript update by result ID, raw source, and acoustic span.
 * A replayed final is idempotent; an interleaved lane's forming word and an
 * earlier committed word survive a producer result-ID collision.
 */
export declare function mergeTranscriptUpdateSegments(current: LiveSegment[], incoming: LiveSegment[], resultId: string, isFinal: boolean, speechFinal?: boolean): LiveSegment[];
/**
 * Apply one settled span from the second pass: drop the held segments whose
 * midpoint falls inside `[startMs, endMs)` and keep the revision's words,
 * all final, in their place. The live socket can require whole-window
 * abstention because its revision payload does not carry a source lane.
 */
export declare function applyTranscriptRevisionToSegments(current: LiveSegment[], incoming: TranscriptUpdateSegment[], resultId: string, startMs: number, endMs: number, abstainOnOtherSpeaker?: boolean): LiveSegment[];
/**
 * Relabel the segments a committed speaker span covers. A segment the model
 * already committed to a speaker (`speaker_committed`) keeps its label; any
 * other segment must fit entirely inside the committed audio span. A word
 * crossing a turn boundary stays unresolved until exact evidence settles it.
 */
export declare function applySpeakerUpdateToSegments(segments: LiveSegment[], startMs: number, endMs: number, speakerId: string): LiveSegment[];
/** Apply only continuous, unique raw-source verdict coverage to pending words. */
export declare function applySpeakerVerdictsToSegments(segments: LiveSegment[], verdicts: readonly SpeakerVerdictEvent[]): LiveSegment[];
/** A committed speaker span on the session clock. */
export type CommittedSpan = {
    startMs: number;
    endMs: number;
    speakerId: string;
};
/**
 * Re-apply every committed span to the segments on hand. A span's verdict and
 * the words inside it arrive on separate cadences, so words for an
 * already-decided span can land after its commit.
 */
export declare function applyCommittedSpans(segments: LiveSegment[], spans: readonly CommittedSpan[]): LiveSegment[];
