import type { AcousticChange, AcousticState, TranscriptUpdateSegment } from '../types/index.js';
import type { AffectVad } from '../analysis/step.js';
import type { Prosody } from './prosody.js';
/** One diarized transcript turn with the covering acoustic measurement. */
export interface ConversationTurn {
    speaker_id: string;
    start_ms: number;
    end_ms: number;
    text: string;
    final?: boolean;
    prosody?: Prosody | null;
}
export type LiveSegment = TranscriptUpdateSegment & {
    speech_final?: boolean;
    is_final?: boolean;
    /** The model committed this segment to its speaker; no later span relabels it. */
    speaker_committed?: boolean;
    speaker_verdict?: 'verified' | 'held';
    speaker_verdict_speaker_id?: string;
    /** Verified source provenance; raw source_speaker_id remains unchanged for interim/final matching. */
    speaker_verdict_source_speaker_id?: string;
};
/** One recurrent step's committed readout, anchored on the audio clock. */
export type StepAnchor = {
    speaker_id: string;
    timestamp_ms: number;
    acoustic_state: AcousticState | null;
    acoustic_change: AcousticChange | null;
    affect?: AffectVad | null;
};
export declare function normalizeSpeakerId(id: string | undefined | null): string;
export declare function isKnownSpeaker(id: string | undefined | null): boolean;
/** Accept only a bounded, earlier partial onset within this RNNT word's call clock. */
export declare function validAcousticSupport(startMs: unknown, endMs: unknown, wordStartMs: number, wordEndMs: number): boolean;
export declare function overlapMs(startA: number, endA: number, startB: number, endB: number): number;
