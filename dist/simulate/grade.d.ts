import { RoomTranscript } from '../conversation/room-transcript.js';
export interface RecordedTurn<TRole extends string = 'caller' | 'agent'> {
    readonly role: TRole;
    readonly text: string;
    readonly atMs: number;
}
export interface TimedRoomEvent {
    readonly receivedAt: number;
    readonly event: Record<string, unknown>;
}
export interface TurnCompletion {
    readonly turnIndex: number;
    readonly expected: readonly string[];
    readonly missing: readonly string[];
    readonly completed: boolean;
}
export interface CallTiming {
    readonly readyMs: number | undefined;
    readonly audioDurationMs: number;
    readonly callDurationMs: number;
    readonly firstWordMs: number | undefined;
    readonly firstFinalWordMs: number | undefined;
    readonly agentFirstAudioMs: number | undefined;
}
export interface WordLagStats {
    readonly p50Ms: number | undefined;
    readonly p95Ms: number | undefined;
    readonly maxMs: number | undefined;
    readonly samples: number;
}
export interface WordMetrics {
    readonly finalCount: number;
    readonly interimCount: number;
    readonly unclosedInterims: number;
    readonly orphanCount: number;
    readonly speakerCount: number;
}
export interface TurnSummary {
    readonly total: number;
    readonly completed: number;
    readonly completionRate: number;
    readonly items: readonly TurnCompletion[];
}
/** Composed streaming latency, word, and turn-completion profile for one call. */
export interface CallProfile {
    readonly timing: CallTiming;
    readonly wordLag: WordLagStats;
    readonly words: WordMetrics;
    readonly turns: TurnSummary;
}
export interface ScenarioCounts {
    readonly total: number;
    readonly passed: number;
}
export interface DeckTurnCounts {
    readonly total: number;
    readonly completed: number;
    readonly completionRate: number;
}
export interface WordLagSummary {
    readonly p50Ms: number | undefined;
    readonly p95Ms: number | undefined;
    readonly maxMs: number | undefined;
}
export interface DeckProfileSummary {
    readonly scenarios: ScenarioCounts;
    readonly turns: DeckTurnCounts;
    readonly readyP50Ms: number | undefined;
    readonly firstWordP50Ms: number | undefined;
    readonly wordLag: WordLagSummary;
}
export interface ProfileTimestamps {
    readonly startedAt: number;
    readonly readyAt: number | undefined;
    readonly publishStartedAt: number | undefined;
    readonly finishedAt: number;
    readonly audioDurationMs: number;
    readonly agentFirstAudioAt: number | undefined;
}
export interface ProfileCallInput {
    readonly timestamps: ProfileTimestamps;
    readonly timedEvents: readonly TimedRoomEvent[];
    readonly transcript: RoomTranscript;
    readonly turnMustHear: readonly (readonly string[])[];
    readonly recordingCount: number;
}
export declare const normalizedTokens: (text: string) => Set<string>;
export declare function percentile(values: readonly number[], p: number): number | undefined;
/** Computes streaming latency, word-lag quantiles, and turn completion profiles. */
export declare class CallProfiler {
    evaluateTurns(transcript: RoomTranscript, turnMustHear: readonly (readonly string[])[], recordingCount: number): readonly TurnCompletion[];
    profile({ timestamps: ts, timedEvents, transcript, turnMustHear, recordingCount, }: ProfileCallInput): CallProfile;
    fromTurns(turns: readonly RecordedTurn<'caller' | 'agent'>[], speakerCount: number, elapsedMs: number, options?: {
        readonly wordLag?: WordLagStats;
        readonly prosodyFirstWordMs?: number | null;
    }): CallProfile;
    empty(recordingCount?: number): CallProfile;
    summarizeDeck(samples: readonly {
        readonly passed: boolean;
        readonly profile: CallProfile;
    }[]): DeckProfileSummary;
}
export declare const evaluateTurns: (transcript: RoomTranscript, turnMustHear: readonly (readonly string[])[], recordingCount: number) => readonly TurnCompletion[];
export declare const profileCall: ({ timestamps: ts, timedEvents, transcript, turnMustHear, recordingCount, }: ProfileCallInput) => CallProfile;
export declare const emptyCallProfile: (recordingCount?: number) => CallProfile;
export declare const summarizeDeckProfiles: (samples: readonly {
    readonly passed: boolean;
    readonly profile: CallProfile;
}[]) => DeckProfileSummary;
export declare function roomTranscript(events: readonly unknown[]): RoomTranscript;
export declare const gradeWords: (t: RoomTranscript, min: number) => string[];
export declare function gradeAttribution(t: RoomTranscript): string[];
export declare function gradeInterims(t: RoomTranscript): string[];
export declare function gradeMustHear(t: RoomTranscript, mustHear: readonly string[]): string[];
export declare function gradeSpeakers(t: RoomTranscript, [low, high]: readonly [number, number]): string[];
export declare function gradeTurnCompletion(t: RoomTranscript, turnMustHear: readonly (readonly string[])[] | undefined): string[];
