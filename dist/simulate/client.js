import { ProsodyReadoutGrader, ProsodySsmObserver, } from './prosody.js';
/**
 * First-class Simulations & ProsodySSM grading client on {@link ProsodyClient}.
 *
 * Combines tenant control-plane decks/runs/samples with live (`WS /v1/stream/realtime`)
 * and batch (`POST /v1/analyze/audio`) ProsodySSM acoustic & timbre grading.
 */
export class SimulationClient {
    #deps;
    #grader = new ProsodyReadoutGrader();
    constructor(deps) {
        this.#deps = deps;
    }
    async getDeck(accountId, agentId, signal) {
        const res = await this.#deps.control.getSimulationDeck(accountId, agentId, signal);
        return res.body;
    }
    async putDeck(accountId, agentId, deck, signal) {
        const res = await this.#deps.control.putSimulationDeck(accountId, agentId, deck, signal);
        return res.body;
    }
    async listRuns(accountId, agentId, query, signal) {
        const res = await this.#deps.control.listSimulationRuns(accountId, agentId, query, signal);
        return res.body;
    }
    async createRun(accountId, agentId, request, signal) {
        const res = await this.#deps.control.createSimulationRun(accountId, agentId, request, signal);
        return res.body;
    }
    async getRun(accountId, agentId, runId, signal) {
        const res = await this.#deps.control.getSimulationRun(accountId, agentId, runId, signal);
        return res.body;
    }
    /** Persist a completed or updated SDK simulation run (with ProsodySSM readouts). */
    async recordRun(accountId, agentId, runId, body, signal) {
        const res = await this.#deps.control.putSimulationRun(accountId, agentId, runId, body, signal);
        return res.body;
    }
    /** Merge one completed SDK simulation sample into an existing or new run. */
    async recordSample(accountId, agentId, runId, body, signal) {
        const res = await this.#deps.control.postSimulationSample(accountId, agentId, runId, body, signal);
        return res.body;
    }
    /** Poll a control-plane simulation run until it completes or fails. */
    async waitForRun(accountId, agentId, runId, options = {}) {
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
    createObserver(options = {}) {
        return new ProsodySsmObserver({
            ...options,
            apiKey: this.#deps.apiKey,
            baseUrl: this.#deps.baseUrl,
        });
    }
    /** Analyze real recorded audio through ProsodySSM and grade its acoustic/timbre readouts. */
    async gradeAudio(audio, options = {}) {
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
    gradeProsody(expectation, prosody) {
        return this.#grader.evaluate(expectation, prosody);
    }
}
function sleep(ms, signal) {
    if (ms <= 0)
        return Promise.resolve();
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
