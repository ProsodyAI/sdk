import type { AnalysisEvent, AnalysisResult, DiarizedSpeaker, ProsodyEvent } from './types.js';
import { VoiceFrame, type AffectVad } from './step.js';
import { type ChangePoint, type MeasurementPoint } from './analysis.js';
import { type ConversationTurn } from './conversation/turn-model.js';
import { type MeasurementPath, type Prosody } from './conversation/prosody.js';
import { type Moment } from './conversation/moments.js';
export type { ConversationTurn } from './conversation/turn-model.js';
export { prosodyFromState, prosodyFromFrame, type MeasurementPath, type Prosody, type ProsodyChange, type ProsodyDelta, type ProsodyState, } from './conversation/prosody.js';
export { applyCommittedSpans, applySpeakerUpdateToSegments, applyTranscriptRevisionToSegments, mergeTranscriptUpdateSegments, type CommittedSpan, } from './conversation/transcript-merge.js';
export { AGENT_SPEAKER_ID, ROOM_IDENTITY_RESOLVED_EVENT, ROOM_SPEAKER_CHANGE_EVENT, ROOM_TRANSCRIPT_EVENT, RoomTranscript, UNKNOWN_SPEAKER_ID, parseRoomTranscriptInput, type RoomIdentityResolvedEvent, type RoomSpeakerChangeEvent, type RoomTranscriptDelta, type RoomTranscriptEvent, type RoomTranscriptInput, } from './conversation/room-transcript.js';
export { ROOM_TOOLS_METHOD, ROOM_TOOL_METHOD_PREFIX, parseRoomToolArguments, parseRoomToolManifest, parseRoomToolReply, registerRoomTools, roomToolManifest, roomToolMethod, type RoomRpcHost, type RoomTool, type RoomToolArguments, type RoomToolDefinition, type RoomToolHandler, type RoomToolManifest, type RoomToolReply, } from './conversation/room-tools.js';
export { appendTranscriptPiece, buildTurnsFromSegments } from './conversation/turn-builder.js';
export { byMagnitude, type Moment } from './conversation/moments.js';
/**
 * Shared state model for diarized turns and voice measurements. Live: feed
 * wire events via `apply`. Batch: build from `Conversation.fromAnalysis`.
 */
export declare class Conversation {
    private segments;
    private speakerVerdicts;
    private steps;
    private deltas;
    private events;
    private turnBoundaries;
    private finalizedTurns;
    private batch;
    /** Build a conversation from a batch analysis result. */
    static fromAnalysis(result: AnalysisResult): Conversation;
    /** Ingest one live Prosody event (`directive`, `transcript_update`, …). */
    apply(event: ProsodyEvent | Record<string, unknown>): this;
    /** Full transcript text, built from the current turns. */
    getTranscript(): string;
    /** Diarized turns with speaker ids and attached prosody. */
    getTurns(): ConversationTurn[];
    /** Committed conversation events (`turn_boundary`, `barge_in`, `state_delta`, …) in commit order. */
    getEvents(): AnalysisEvent[];
    /** Committed `turn_boundary` events, ordered by onset `frame_ms`. */
    getTurnBoundaries(): Array<Extract<AnalysisEvent, {
        type: 'turn_boundary';
    }>>;
    /** One turn by index, or null when out of range. */
    getTurn(index: number): ConversationTurn | null;
    /** Measurement bundle for a turn (`turnIndex`) or the most recent recurrent step. */
    getProsody(turnIndex?: number): Prosody | null;
    /** Speakers on this call, with talk time and frame counts. */
    getSpeakers(): DiarizedSpeaker[];
    /** Measured affect for the call. Each component is null on an unvoiced frame. */
    getVad(): AffectVad | null;
    /** All measured frames, optionally limited to one recording-local speaker. */
    getFrames(speakerId?: string): VoiceFrame[];
    /** One frame by index, or null when out of range. */
    getVoiceFrame(index: number): VoiceFrame | null;
    /** One measurement across the call, by typed path, optionally for one speaker. */
    getMeasurementSeries(path: MeasurementPath, speakerId?: string): MeasurementPoint[];
    /** Speaker-relative changes. The first frame in each speaker lane has none. */
    getChanges(speakerId?: string): ChangePoint[];
    /** Moments the model committed, in commit order. */
    getMoments(speakerId?: string): Moment[];
    /** The moments that moved the speaker furthest, largest first. */
    getTopMoments(limit?: number, speakerId?: string): Moment[];
    private batchTurn;
}
