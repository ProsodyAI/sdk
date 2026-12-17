import { AGENT_SPEAKER_ID, ROOM_TRANSCRIPT_EVENT, RoomTranscript, parseRoomTranscriptInput, } from '../conversation/room-transcript.js';
export const normalizedTokens = (text) => new Set(text
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
    .filter(Boolean));
export function percentile(values, p) {
    if (!values.length)
        return undefined;
    const sorted = [...values].sort((a, b) => a - b);
    return Math.round(sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]);
}
/** Computes streaming latency, word-lag quantiles, and turn completion profiles. */
export class CallProfiler {
    evaluateTurns(transcript, turnMustHear, recordingCount) {
        const heard = normalizedTokens(transcript.text());
        if (!turnMustHear.length) {
            const completed = transcript.words().length > 0;
            return Array.from({ length: Math.max(1, recordingCount) }, (_, turnIndex) => ({
                turnIndex,
                expected: [],
                missing: [],
                completed,
            }));
        }
        return turnMustHear.map((expected, turnIndex) => {
            const missing = expected.filter((w) => !heard.has(w.toLowerCase()));
            return { turnIndex, expected, missing, completed: missing.length === 0 };
        });
    }
    profile({ timestamps: ts, timedEvents, transcript, turnMustHear, recordingCount, }) {
        const readyMs = ts.readyAt === undefined ? undefined : Math.max(0, ts.readyAt - ts.startedAt);
        const publishBase = ts.publishStartedAt ?? ts.readyAt ?? ts.startedAt;
        const clockOrigin = ts.readyAt ?? publishBase;
        let firstWordMs;
        let firstFinalWordMs;
        let interimCount = 0;
        const lags = [];
        for (const item of timedEvents) {
            const parsed = parseRoomTranscriptInput(item.event);
            if (!parsed || parsed.type !== ROOM_TRANSCRIPT_EVENT || parsed.speaker_id === AGENT_SPEAKER_ID)
                continue;
            const sincePublish = Math.max(0, item.receivedAt - publishBase);
            const sinceReady = item.receivedAt - clockOrigin;
            for (const delta of parsed.deltas) {
                if (!delta.text.trim())
                    continue;
                firstWordMs ??= sincePublish;
                if (delta.final) {
                    firstFinalWordMs ??= sincePublish;
                    const lag = sinceReady - delta.end_ms;
                    if (Number.isFinite(lag))
                        lags.push(Math.max(0, lag));
                }
                else {
                    interimCount += 1;
                }
            }
        }
        const items = this.evaluateTurns(transcript, turnMustHear, recordingCount);
        const completed = items.filter((t) => t.completed).length;
        return {
            timing: {
                readyMs,
                audioDurationMs: ts.audioDurationMs,
                callDurationMs: Math.max(0, ts.finishedAt - publishBase),
                firstWordMs,
                firstFinalWordMs,
                agentFirstAudioMs: ts.agentFirstAudioAt === undefined ? undefined : Math.max(0, ts.agentFirstAudioAt - publishBase),
            },
            wordLag: {
                p50Ms: percentile(lags, 50),
                p95Ms: percentile(lags, 95),
                maxMs: lags.length ? Math.round(Math.max(...lags)) : undefined,
                samples: lags.length,
            },
            words: {
                finalCount: transcript.words().length,
                interimCount,
                unclosedInterims: transcript.forming().length,
                orphanCount: transcript.unattributedWords().length,
                speakerCount: transcript.speakers().length,
            },
            turns: { total: items.length, completed, completionRate: items.length ? completed / items.length : 1, items },
        };
    }
    fromTurns(turns, speakerCount, elapsedMs, options) {
        const lastTurnAtMs = turns.length ? Math.max(...turns.map((t) => Math.max(0, Math.round(t.atMs)))) : 0;
        const turnFirstWordMs = turns[0] ? Math.max(0, Math.round(turns[0].atMs)) : undefined;
        const firstWordMs = typeof options?.prosodyFirstWordMs === 'number' && Number.isFinite(options.prosodyFirstWordMs)
            ? Math.max(0, Math.round(options.prosodyFirstWordMs))
            : turnFirstWordMs;
        const firstAgent = turns.find((t) => t.role === 'agent');
        const items = turns.map((t, turnIndex) => ({
            turnIndex,
            expected: [],
            missing: [],
            completed: t.text.trim().length > 0,
        }));
        const completed = items.filter((t) => t.completed).length;
        const wordLag = options?.wordLag ?? {
            p50Ms: undefined,
            p95Ms: undefined,
            maxMs: undefined,
            samples: 0,
        };
        return {
            timing: {
                readyMs: turnFirstWordMs ?? firstWordMs ?? elapsedMs,
                audioDurationMs: lastTurnAtMs,
                callDurationMs: Math.max(lastTurnAtMs, Math.max(0, elapsedMs)),
                firstWordMs,
                firstFinalWordMs: firstWordMs,
                agentFirstAudioMs: firstAgent ? Math.max(0, Math.round(firstAgent.atMs)) : undefined,
            },
            wordLag,
            words: {
                finalCount: turns.reduce((sum, t) => sum + t.text.trim().split(/\s+/).filter(Boolean).length, 0),
                interimCount: 0,
                unclosedInterims: 0,
                orphanCount: 0,
                speakerCount: Math.max(1, speakerCount),
            },
            turns: { total: items.length, completed, completionRate: items.length ? completed / items.length : 0, items },
        };
    }
    empty(recordingCount = 1) {
        return {
            timing: {
                readyMs: undefined,
                audioDurationMs: 0,
                callDurationMs: 0,
                firstWordMs: undefined,
                firstFinalWordMs: undefined,
                agentFirstAudioMs: undefined,
            },
            wordLag: { p50Ms: undefined, p95Ms: undefined, maxMs: undefined, samples: 0 },
            words: { finalCount: 0, interimCount: 0, unclosedInterims: 0, orphanCount: 0, speakerCount: 0 },
            turns: { total: Math.max(1, recordingCount), completed: 0, completionRate: 0, items: [] },
        };
    }
    summarizeDeck(samples) {
        const pick = (fn) => samples.map((s) => fn(s.profile)).filter((v) => v !== undefined);
        const total = samples.reduce((sum, s) => sum + s.profile.turns.total, 0);
        const completed = samples.reduce((sum, s) => sum + s.profile.turns.completed, 0);
        const maxLags = pick((p) => p.wordLag.maxMs);
        return {
            scenarios: { total: samples.length, passed: samples.filter((s) => s.passed).length },
            turns: { total, completed, completionRate: total > 0 ? completed / total : 1 },
            readyP50Ms: percentile(pick((p) => p.timing.readyMs), 50),
            firstWordP50Ms: percentile(pick((p) => p.timing.firstWordMs), 50),
            wordLag: {
                p50Ms: percentile(pick((p) => p.wordLag.p50Ms), 50),
                p95Ms: percentile(pick((p) => p.wordLag.p95Ms), 95),
                maxMs: maxLags.length ? Math.max(...maxLags) : undefined,
            },
        };
    }
}
const defaultProfiler = new CallProfiler();
export const evaluateTurns = defaultProfiler.evaluateTurns.bind(defaultProfiler);
export const profileCall = defaultProfiler.profile.bind(defaultProfiler);
export const emptyCallProfile = defaultProfiler.empty.bind(defaultProfiler);
export const summarizeDeckProfiles = defaultProfiler.summarizeDeck.bind(defaultProfiler);
export function roomTranscript(events) {
    const transcript = new RoomTranscript();
    for (const event of events)
        transcript.observe(event);
    return transcript;
}
export const gradeWords = (t, min) => t.words().length < min ? [`${t.words().length} caller words arrived; the scenario needs ${min}`] : [];
export function gradeAttribution(t) {
    if (t.words().length === 0)
        return ['the call produced no caller words'];
    const orphans = t.unattributedWords().map((s) => s.text);
    return orphans.length
        ? [`${orphans.length} caller words arrived with no speaker: ${JSON.stringify(orphans)}`]
        : [];
}
export function gradeInterims(t) {
    const forming = t.forming().map((s) => s.text);
    return forming.length
        ? [`a word was left forming with no final after it: ${JSON.stringify(forming)}`]
        : [];
}
export function gradeMustHear(t, mustHear) {
    if (!mustHear.length)
        return [];
    const heard = normalizedTokens(t.text());
    const missing = mustHear.filter((w) => !heard.has(w.toLowerCase()));
    return missing.length
        ? [`${missing.length} expected words did not arrive whole: ${JSON.stringify(missing)}`]
        : [];
}
export function gradeSpeakers(t, [low, high]) {
    const speakers = t.speakers();
    return low <= speakers.length && speakers.length <= high
        ? []
        : [`${speakers.length} caller speakers (${JSON.stringify(speakers)}); the scenario allows ${low}..${high}`];
}
export function gradeTurnCompletion(t, turnMustHear) {
    if (!turnMustHear?.length)
        return [];
    const heard = normalizedTokens(t.text());
    return turnMustHear.flatMap((expected, i) => {
        const missing = expected.filter((w) => !heard.has(w.toLowerCase()));
        return missing.length ? [`turn ${i + 1}/${turnMustHear.length} failed: missing ${JSON.stringify(missing)}`] : [];
    });
}
