import type { SimulationProsodyReadouts } from '../client/control.js';
import { type ListeningCapability, type RealtimeEncoding } from '../realtime/realtime.js';
import type { AnalysisResult, ProsodyEvent } from '../types/index.js';
import { type RecordedTurn, type WordLagStats } from './grade.js';
export interface ProsodyIdentityReadouts {
    readonly speakers: readonly string[];
    readonly personIds: readonly string[];
    readonly speakerChanges: number;
    readonly newSpeakers: number;
    readonly identitiesResolved: number;
}
export interface ProsodyTurnReadouts {
    readonly turnBoundaries: number;
    readonly bargeIns: number;
}
export interface ProsodyStateDeltaReadouts {
    readonly count: number;
    readonly maxMagnitude: number | null;
}
export interface ProsodyTimbreReadouts {
    readonly frames: number;
    readonly profileDim: number | null;
    readonly dispersion: number | null;
    readonly maxShift: number | null;
    readonly spectralTiltDbPerOctave: number | null;
    readonly spectralTiltChange: number | null;
    readonly prosodyEmbeddingFrames: number;
    readonly prosodyEmbeddingDispersion: number | null;
}
export interface ProsodyAcousticReadouts {
    readonly frames: number;
    readonly voicedFrames: number;
    readonly f0MedianHz: number | null;
    readonly f0RangeSemitones: number | null;
    readonly f0SlopeSemitonesPerSecond: number | null;
    readonly rmsDbfs: number | null;
    readonly peakDbfs: number | null;
    readonly voicedRatio: number | null;
    readonly pauseRatio: number | null;
    readonly clippingRatio: number | null;
    readonly voiceOnsetRateHz: number | null;
    readonly tempoSps: number | null;
    readonly valence: number | null;
    readonly arousal: number | null;
    readonly dominance: number | null;
    readonly rmsDbChange: number | null;
    readonly f0SemitoneChange: number | null;
    readonly intonationPhrases: number;
    readonly prominenceEvents: number;
    readonly entitySpans: number;
    readonly ipaFrames: number;
    readonly ipaPhonemeCount: number;
    readonly ipaPreview: string | null;
}
export interface ProsodyTurnAcoustics {
    readonly f0MedianHz?: number;
    readonly rmsDbfs?: number;
    readonly spectralTiltDbPerOctave?: number;
    readonly tempoSps?: number;
    readonly valence?: number;
    readonly arousal?: number;
    readonly dominance?: number;
    readonly ipa?: string;
}
export interface ProsodySsmReadouts {
    readonly connected: boolean;
    readonly events: number;
    readonly identity: ProsodyIdentityReadouts;
    readonly turnTaking: ProsodyTurnReadouts;
    readonly stateDelta: ProsodyStateDeltaReadouts;
    readonly timbre: ProsodyTimbreReadouts;
    readonly acoustics: ProsodyAcousticReadouts;
    readonly wordLag: WordLagStats;
    readonly firstWordMs: number | null;
}
export interface ProsodyExpectation {
    readonly requireConnected?: boolean;
    readonly minAcousticFrames?: number;
    readonly minTimbreFrames?: number;
    readonly maxTimbreDispersion?: number;
    readonly maxClippingRatio?: number;
}
export interface ProsodyFrameValues {
    readonly valence?: number | null;
    readonly arousal?: number | null;
    readonly dominance?: number | null;
    readonly f0MedianHz?: number | null;
    readonly f0RangeSemitones?: number | null;
    readonly f0SlopeSemitonesPerSecond?: number | null;
    readonly rmsDbfs?: number | null;
    readonly peakDbfs?: number | null;
    readonly voicedRatio?: number | null;
    readonly pauseRatio?: number | null;
    readonly clippingRatio?: number | null;
    readonly voiceOnsetRateHz?: number | null;
    readonly tempoSyllablesPerSecond?: number | null;
    readonly spectralTiltDbPerOctave?: number | null;
    readonly rmsDbChange?: number | null;
    readonly f0MedianSemitoneChange?: number | null;
    readonly spectralTiltDbPerOctaveChange?: number | null;
}
export interface ProsodyFrameInput {
    readonly callStartMs: number;
    readonly callEndMs: number;
    readonly speakerId?: string | null;
    readonly prosody: ProsodyFrameValues;
    readonly speakerProfile?: readonly number[] | null;
    readonly prosodyEmbedding?: readonly number[] | null;
    readonly ipaTranscript?: string | null;
}
export interface ProsodyTranscriptDeltaInput {
    readonly speakerId?: string | null;
    readonly text: string;
    readonly endMs?: number | null;
    readonly final?: boolean;
    readonly tempoSps?: number | null;
    readonly ipa?: string | null;
}
export type ProsodySemanticEventKind = 'speakerChange' | 'newSpeaker' | 'identityResolved' | 'turnBoundary' | 'bargeIn' | 'intonationPhrase' | 'prominence' | 'entitySpan' | 'stateDelta';
export interface ProsodySemanticEventInput {
    readonly kind: ProsodySemanticEventKind;
    readonly speakerId?: string | null;
    readonly personId?: string | null;
    readonly magnitude?: number | null;
}
export interface ProsodyObserverOptions {
    readonly apiKey?: string;
    readonly baseUrl?: string;
    readonly sessionId?: string;
    readonly source?: string;
    /** Input PCM16 sample rate passed to `sendAudio`; resampled to 16 kHz for `WS /v1/stream/realtime`. */
    readonly inputSampleRate?: number;
    readonly encoding?: RealtimeEncoding;
    readonly capabilities?: ListeningCapability[];
    /** Whether to track/persist cross-session speaker identity lineages (`track_speaker`). */
    readonly trackSpeaker?: boolean;
    readonly WebSocketImpl?: typeof WebSocket;
    readonly clockNowMs?: () => number;
}
/** Linear mono PCM16 resampler so 24/48 kHz voice streams feed 16 kHz `WS /v1/stream/realtime` seamlessly. */
export declare function resamplePcm16(samples: Int16Array, fromRate: number, toRate: number): Int16Array;
export declare function emptyProsodyReadouts(): ProsodySsmReadouts;
/**
 * First-class ProsodySSM acoustic, vocal-tract timbre, affect, phonetics, identity,
 * turn-taking, and word-lag observer.
 *
 * Works directly over public `WS /v1/stream/realtime` via `ProsodyRealtimeStream`
 * (`PROSODYAI_API_KEY`), from batch `AnalysisResult`, or from custom frame/event adapters.
 */
export declare class ProsodySsmObserver {
    #private;
    constructor(options?: ProsodyObserverOptions);
    /** Build a `ProsodySsmObserver` populated from a batch `POST /v1/analyze/audio` result. */
    static fromAnalysis(result: AnalysisResult): ProsodySsmObserver;
    get connected(): boolean;
    setClock(clockNowMs: () => number): void;
    setConnected(connected: boolean): void;
    /** Open a live ProsodySSM analysis stream over `WS /v1/stream/realtime` using `apiKey`. */
    connect(signal?: AbortSignal): Promise<boolean>;
    /** Attach live audio push callback to `WS /v1/stream/realtime` (non-blocking connect + PCM buffering). */
    attachStream(subscribePcm: (listener: (pcm: Int16Array, startMs?: number) => void) => () => void, inputSampleRate?: number): void;
    /** Push mono PCM16 samples (automatically resampled to 16 kHz and framed into 80 ms chunks). */
    sendAudio(pcm: Int16Array, inputSampleRate?: number): void;
    /** End the live stream, wait briefly for final `session_end` / readouts, and close the socket. */
    close(waitForSessionEndMs?: number): Promise<void>;
    /** Ingest one parsed wire event from `WS /v1/stream/realtime` (`ProsodyRealtimeStream` / `LiveSession`). */
    ingestEvent(event: ProsodyEvent): void;
    /** Ingest one physical/acoustic ProsodySSM frame sample (transport-agnostic). */
    ingestFrame(frame: ProsodyFrameInput): void;
    /** Ingest one streaming transcript delta for word-lag & tempo/IPA accounting. */
    ingestTranscriptDelta(delta: ProsodyTranscriptDeltaInput): void;
    /** Ingest one committed identity/turn-taking/state-delta/prosody-grid event. */
    ingestSemanticEvent(event: ProsodySemanticEventInput): void;
    /** Ingest a batch `POST /v1/analyze/audio` `AnalysisResult` into the same readout summary. */
    ingestAnalysisResult(result: AnalysisResult): void;
    /** Record one counted event externally (for custom transports such as internal tap adapters). */
    noteEvent(): void;
    /** Measure ProsodySSM acoustics overlapping `[startMs, endMs]` for one turn. */
    acousticsForWindow(startMs: number, endMs: number): ProsodyTurnAcoustics | undefined;
    /** Attach ProsodySSM acoustic/timbre readouts to every turn matching `targetRole`. */
    annotateTurns<TRole extends string>(turns: readonly RecordedTurn<TRole>[], targetRole: TRole): readonly (RecordedTurn<TRole> & {
        readonly acoustics?: ProsodyTurnAcoustics;
    })[];
    snapshot(): ProsodySsmReadouts;
}
/** Deterministic grader enforcing ProsodySSM acoustic & vocal-tract timbre readout contracts. */
export declare class ProsodyReadoutGrader {
    evaluate(expectation: ProsodyExpectation | undefined, prosody: ProsodySsmReadouts | undefined): string[];
}
/** Convert camelCase `ProsodySsmReadouts` to the canonical snake_case `SimulationProsodyReadouts` API wire shape. */
export declare function serializeProsodyReadouts(prosody: ProsodySsmReadouts | undefined): SimulationProsodyReadouts | null;
/** Render compact factual ProsodySSM timbre & acoustic readout context for an LLM judge. */
export declare function formatProsodyForJudge(prosody: ProsodySsmReadouts | undefined): string;
