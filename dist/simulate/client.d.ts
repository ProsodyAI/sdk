import type { ControlClient, CreateSimulationRunRequest, RecordSimulationRunBody, RecordSimulationSampleBody, SimulationDeck, SimulationRun, SimulationRunList } from '../client/control.js';
import type { ControlQuery, endpoints } from '../client/endpoints.js';
import type { AudioInput } from '../client/forms.js';
import type { AnalysisOptions, AnalysisResult } from '../types/index.js';
import { ProsodySsmObserver, type ProsodyExpectation, type ProsodyObserverOptions, type ProsodySsmReadouts } from './prosody.js';
export interface WaitForSimulationRunOptions {
    readonly pollIntervalMs?: number;
    readonly timeoutMs?: number;
    readonly signal?: AbortSignal;
}
export interface GradeAudioOptions {
    readonly analysis?: AnalysisOptions;
    readonly expectation?: ProsodyExpectation;
    readonly signal?: AbortSignal;
}
export interface GradedAudioResult {
    readonly analysis: AnalysisResult;
    readonly prosody: ProsodySsmReadouts;
    readonly failures: readonly string[];
    readonly passed: boolean;
}
export interface SimulationClientDeps {
    readonly apiKey: string;
    readonly baseUrl: string;
    readonly control: ControlClient;
    readonly analyzeAudio: (audio: AudioInput, options?: AnalysisOptions, signal?: AbortSignal) => Promise<AnalysisResult>;
}
/**
 * First-class Simulations & ProsodySSM grading client on {@link ProsodyClient}.
 *
 * Combines tenant control-plane decks/runs/samples with live (`WS /v1/stream/realtime`)
 * and batch (`POST /v1/analyze/audio`) ProsodySSM acoustic & timbre grading.
 */
export declare class SimulationClient {
    #private;
    constructor(deps: SimulationClientDeps);
    getDeck(accountId: string, agentId: string, signal?: AbortSignal): Promise<SimulationDeck>;
    putDeck(accountId: string, agentId: string, deck: SimulationDeck, signal?: AbortSignal): Promise<SimulationDeck>;
    listRuns(accountId: string, agentId: string, query?: ControlQuery<typeof endpoints.listSimulationRuns>, signal?: AbortSignal): Promise<SimulationRunList>;
    createRun(accountId: string, agentId: string, request?: CreateSimulationRunRequest, signal?: AbortSignal): Promise<SimulationRun>;
    getRun(accountId: string, agentId: string, runId: string, signal?: AbortSignal): Promise<SimulationRun>;
    /** Persist a completed or updated SDK simulation run (with ProsodySSM readouts). */
    recordRun(accountId: string, agentId: string, runId: string, body: RecordSimulationRunBody, signal?: AbortSignal): Promise<SimulationRun>;
    /** Merge one completed SDK simulation sample into an existing or new run. */
    recordSample(accountId: string, agentId: string, runId: string, body: RecordSimulationSampleBody, signal?: AbortSignal): Promise<SimulationRun>;
    /** Poll a control-plane simulation run until it completes or fails. */
    waitForRun(accountId: string, agentId: string, runId: string, options?: WaitForSimulationRunOptions): Promise<SimulationRun>;
    /** Create a live ProsodySSM observer bound to this client's `apiKey` & `baseUrl` (`WS /v1/stream/realtime`). */
    createObserver(options?: Omit<ProsodyObserverOptions, 'apiKey' | 'baseUrl'>): ProsodySsmObserver;
    /** Analyze real recorded audio through ProsodySSM and grade its acoustic/timbre readouts. */
    gradeAudio(audio: AudioInput, options?: GradeAudioOptions): Promise<GradedAudioResult>;
    gradeProsody(expectation: ProsodyExpectation | undefined, prosody: ProsodySsmReadouts | undefined): string[];
}
