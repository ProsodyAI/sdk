import type {
  ControlClient,
  CreateSimulationRunRequest,
  RecordSimulationRunBody,
  RecordSimulationSampleBody,
  SimulationDeck,
  SimulationRun,
  SimulationRunList,
} from '../client/control.js';
import type { ControlQuery, endpoints } from '../client/endpoints.js';
import type { AudioInput } from '../client/forms.js';
import type { AnalysisOptions, AnalysisResult } from '../types/index.js';
import {
  ProsodyReadoutGrader,
  ProsodySsmObserver,
  type ProsodyExpectation,
  type ProsodyObserverOptions,
  type ProsodySsmReadouts,
} from './prosody.js';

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
  readonly analyzeAudio: (
    audio: AudioInput,
    options?: AnalysisOptions,
    signal?: AbortSignal,
  ) => Promise<AnalysisResult>;
}

/**
 * First-class Simulations & ProsodySSM grading client on {@link ProsodyClient}.
 *
 * Combines tenant control-plane decks/runs/samples with live (`WS /v1/stream/realtime`)
 * and batch (`POST /v1/analyze/audio`) ProsodySSM acoustic & timbre grading.
 */
export class SimulationClient {
  readonly #deps: SimulationClientDeps;
  readonly #grader = new ProsodyReadoutGrader();

  constructor(deps: SimulationClientDeps) {
    this.#deps = deps;
  }

  async getDeck(accountId: string, agentId: string, signal?: AbortSignal): Promise<SimulationDeck> {
    const res = await this.#deps.control.getSimulationDeck(accountId, agentId, signal);
    return res.body;
  }

  async putDeck(
    accountId: string,
    agentId: string,
    deck: SimulationDeck,
    signal?: AbortSignal,
  ): Promise<SimulationDeck> {
    const res = await this.#deps.control.putSimulationDeck(accountId, agentId, deck, signal);
    return res.body;
  }

  async listRuns(
    accountId: string,
    agentId: string,
    query?: ControlQuery<typeof endpoints.listSimulationRuns>,
    signal?: AbortSignal,
  ): Promise<SimulationRunList> {
    const res = await this.#deps.control.listSimulationRuns(accountId, agentId, query, signal);
    return res.body;
  }

  async createRun(
    accountId: string,
    agentId: string,
    request?: CreateSimulationRunRequest,
    signal?: AbortSignal,
  ): Promise<SimulationRun> {
    const res = await this.#deps.control.createSimulationRun(accountId, agentId, request, signal);
    return res.body;
  }

  async getRun(
    accountId: string,
    agentId: string,
    runId: string,
    signal?: AbortSignal,
  ): Promise<SimulationRun> {
    const res = await this.#deps.control.getSimulationRun(accountId, agentId, runId, signal);
    return res.body;
  }

  /** Persist a completed or updated SDK simulation run (with ProsodySSM readouts). */
  async recordRun(
    accountId: string,
    agentId: string,
    runId: string,
    body: RecordSimulationRunBody,
    signal?: AbortSignal,
  ): Promise<SimulationRun> {
    const res = await this.#deps.control.putSimulationRun(accountId, agentId, runId, body, signal);
    return res.body;
  }

  /** Merge one completed SDK simulation sample into an existing or new run. */
  async recordSample(
    accountId: string,
    agentId: string,
    runId: string,
    body: RecordSimulationSampleBody,
    signal?: AbortSignal,
  ): Promise<SimulationRun> {
    const res = await this.#deps.control.postSimulationSample(accountId, agentId, runId, body, signal);
    return res.body;
  }

  /** Poll a control-plane simulation run until it completes or fails. */
  async waitForRun(
    accountId: string,
    agentId: string,
    runId: string,
    options: WaitForSimulationRunOptions = {},
  ): Promise<SimulationRun> {
    const pollMs = Math.max(250, options.pollIntervalMs ?? 2_000);
    const timeoutMs = Math.max(pollMs, options.timeoutMs ?? 300_000);
    const deadline = Date.now() + timeoutMs;
    while (true) {
      options.signal?.throwIfAborted();
      const run = await this.getRun(accountId, agentId, runId, options.signal);
      if (run.status !== 'queued' && run.status !== 'running') {
        return run;
      }
      if (Date.now() >= deadline) {
        return run;
      }
      await sleep(Math.min(pollMs, Math.max(0, deadline - Date.now())), options.signal);
    }
  }

  /** Create a live ProsodySSM observer bound to this client's `apiKey` & `baseUrl` (`WS /v1/stream/realtime`). */
  createObserver(options: Omit<ProsodyObserverOptions, 'apiKey' | 'baseUrl'> = {}): ProsodySsmObserver {
    return new ProsodySsmObserver({
      ...options,
      apiKey: this.#deps.apiKey,
      baseUrl: this.#deps.baseUrl,
    });
  }

  /** Analyze real recorded audio through ProsodySSM and grade its acoustic/timbre readouts. */
  async gradeAudio(audio: AudioInput, options: GradeAudioOptions = {}): Promise<GradedAudioResult> {
    const analysis = await this.#deps.analyzeAudio(audio, options.analysis, options.signal);
    const prosody = ProsodySsmObserver.fromAnalysis(analysis).snapshot();
    const failures = this.gradeProsody(options.expectation, prosody);
    return {
      analysis,
      prosody,
      failures,
      passed: failures.length === 0,
    };
  }

  gradeProsody(
    expectation: ProsodyExpectation | undefined,
    prosody: ProsodySsmReadouts | undefined,
  ): string[] {
    return this.#grader.evaluate(expectation, prosody);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason instanceof Error ? signal.reason : new Error('Aborted'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
