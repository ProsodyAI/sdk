import { type ConversationTurn, type LiveSegment, type StepAnchor } from './turn-model.js';
/** Append one ASR delta onto a turn. Punctuation sticks; words take a space. */
export declare function appendTranscriptPiece(existing: string, incoming: string): string;
/** Build speaker-owned turns and attach overlapping vocal measurements.
 *
 * Committed ``turn_boundary`` and ``barge_in`` edges and committed speaker
 * changes both cut turns, while each turn's ``[start_ms, end_ms]`` stays
 * anchored to its actual spoken segments.
 */
export declare function buildTurnsFromSegments(segments: LiveSegment[], steps: StepAnchor[], turnBoundaries?: number[]): ConversationTurn[];
