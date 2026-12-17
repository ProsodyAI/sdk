import { type LiveSegment } from './turn-model.js';
/** The agent is the other party on the call; its words carry this fixed label. */
export declare const AGENT_SPEAKER_ID = "agent";
/** Caller words the deployment attributed to no speaker carry this label. */
export declare const UNKNOWN_SPEAKER_ID = "unknown";
/** Speech slot fallback uses a role label before the listening model attributes a voice. */
export declare const UNVERIFIED_CALLER_ROLE = "caller";
export declare const ROOM_TRANSCRIPT_EVENT = "prosodyai.transcript";
export declare const ROOM_SPEAKER_CHANGE_EVENT = "prosodyai.speaker_change";
export declare const ROOM_IDENTITY_RESOLVED_EVENT = "prosodyai.identity_resolved";
export declare const ROOM_SPEAKER_VERDICT_EVENT = "prosodyai.speaker_verdict";
/**
 * One span of a speaker's words on the session audio clock. A final delta is
 * whole words and never changes. An interim delta (`final` false) is the word
 * still being spoken; it replaces the stream's previous interim, and the
 * stream's next final supersedes it.
 */
export type RoomTranscriptDelta = {
    text: string;
    start_ms: number;
    end_ms: number;
    final: boolean;
};
export type RoomTranscriptEvent = {
    type: typeof ROOM_TRANSCRIPT_EVENT;
    speaker_id: string;
    deltas: RoomTranscriptDelta[];
    speaker_authority?: 'unverified';
    source_speaker_id?: string;
};
/** Exact membership verdict for one bound turn on the session audio clock. */
export type RoomSpeakerVerdictEvent = {
    type: typeof ROOM_SPEAKER_VERDICT_EVENT;
    session_id: string;
    start_ms: number;
    end_ms: number;
    source_speaker_id: string;
    speaker_id: string;
    authority: 'verified' | 'held';
};
/** Sortformer moved the caller surface; `timestamp_ms` is the new voice's onset. */
export type RoomSpeakerChangeEvent = {
    type: typeof ROOM_SPEAKER_CHANGE_EVENT;
    timestamp_ms: number;
    speaker_id: string;
    is_agent: boolean;
};
/** Verified membership settles the currently open lane through this audio time. */
export type RoomIdentityResolvedEvent = {
    type: typeof ROOM_IDENTITY_RESOLVED_EVENT;
    timestamp_ms: number;
    speaker_id: string;
    person_id: string | null;
    verified: boolean;
};
export type RoomTranscriptInput = RoomTranscriptEvent | RoomSpeakerChangeEvent | RoomIdentityResolvedEvent | RoomSpeakerVerdictEvent;
/**
 * Decode one room data-topic payload into the events this model reads, or
 * null for any other event type or a malformed one.
 */
export declare function parseRoomTranscriptInput(payload: unknown): RoomTranscriptInput | null;
/**
 * The transcript a room's data topic builds, as a reader sees it.
 *
 * Words: an interim opens a result and later interims keep it; the next final
 * takes the same id, so the whole word replaces the forming one, whichever
 * speaker either arrived under. A final with nothing forming is appended.
 *
 * Speakers: a `speaker_change` is an onset. Closed floor spans settle their
 * unattributed words; the first onset also settles leading unknown words.
 * Words arriving under the current floor display its
 * provisional lane. A verified identity settles earlier unknown words from
 * that lane's onset through its resolution, bounded by the next onset. Later
 * retrodictive onsets rebuild inferred labels from the original word source.
 * A word the model already attributed keeps its speaker, and agent words stay
 * on their fixed lane. No event here assigns a person to words.
 */
export declare class RoomTranscript {
    private segments;
    private onsets;
    private verified;
    private verdicts;
    private floor;
    private agentSpeakerIds;
    private openWordResult;
    private wordResults;
    /** Feed one decoded room payload; events this model does not read are ignored. */
    observe(payload: unknown): void;
    /**
     * Every held segment, agent lines included, in session-clock order, with
     * the callers' unattributed runs resolved the way a reader resolves them:
     * a run before any caller voice belongs to the first voice after it, and a
     * run between two spans of the same voice belongs to that voice. Only whole
     * words resolve; a word still forming keeps its label.
     */
    all(): LiveSegment[];
    /** The callers' whole words, in session-clock order. */
    words(): LiveSegment[];
    /** The callers' words still forming: an interim no final has superseded. */
    forming(): LiveSegment[];
    /** The callers' whole words no speaker owns. */
    unattributedWords(): LiveSegment[];
    /** The distinct caller speakers that own whole words. */
    speakers(): string[];
    /** The callers' transcript as text. */
    text(): string;
    /** The agent's line as text. */
    agentText(): string;
    private isAgent;
    private transcript;
    private speakerChange;
    private identityResolved;
    private speakerVerdict;
    private applyVerdicts;
    private onsetIndexAt;
    /** Rebuild inferred labels from raw words as retrodictive onsets arrive. */
    private projectedSegments;
}
