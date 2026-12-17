import {
  AGENT_SPEAKER_ID,
  ROOM_TRANSCRIPT_EVENT,
  RoomTranscript,
  parseRoomTranscriptInput,
} from '../conversation/room-transcript.js';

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

export const normalizedTokens = (text: string): Set<string> =>
  new Set(
    text
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
      .filter(Boolean),
  );

export function percentile(values: readonly number[], p: number): number | undefined {
  if (!values.length) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(
    sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]!,
  );
}

/** Computes streaming latency, word-lag quantiles, and turn completion profiles. */
export class CallProfiler {
  evaluateTurns(
    transcript: RoomTranscript,
    turnMustHear: readonly (readonly string[])[],
    recordingCount: number,
  ): readonly TurnCompletion[] {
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

  profile({
    timestamps: ts,
    timedEvents,
    transcript,
    turnMustHear,
    recordingCount,
  }: ProfileCallInput): CallProfile {
    const readyMs = ts.readyAt === undefined ? undefined : Math.max(0, ts.readyAt - ts.startedAt);
    const publishBase = ts.publishStartedAt ?? ts.readyAt ?? ts.startedAt;
    const clockOrigin = ts.readyAt ?? publishBase;
    let firstWordMs: number | undefined;
    let firstFinalWordMs: number | undefined;
    let interimCount = 0;
    const lags: number[] = [];

    for (const item of timedEvents) {
      const parsed = parseRoomTranscriptInput(item.event);
      if (!parsed || parsed.type !== ROOM_TRANSCRIPT_EVENT || parsed.speaker_id === AGENT_SPEAKER_ID) continue;
      const sincePublish = Math.max(0, item.receivedAt - publishBase);
      const sinceReady = item.receivedAt - clockOrigin;
      for (const delta of parsed.deltas) {
        if (!delta.text.trim()) continue;
        firstWordMs ??= sincePublish;
        if (delta.final) {
          firstFinalWordMs ??= sincePublish;
          const lag = sinceReady - delta.end_ms;
          if (Number.isFinite(lag)) lags.push(Math.max(0, lag));
        } else {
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
        agentFirstAudioMs:
          ts.agentFirstAudioAt === undefined ? undefined : Math.max(0, ts.agentFirstAudioAt - publishBase),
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

  fromTurns(
    turns: readonly RecordedTurn<'caller' | 'agent'>[],
    speakerCount: number,
    elapsedMs: number,
    options?: { readonly wordLag?: WordLagStats; readonly prosodyFirstWordMs?: number | null },
  ): CallProfile {
    const lastTurnAtMs = turns.length ? Math.max(...turns.map((t) => Math.max(0, Math.round(t.atMs)))) : 0;
    const turnFirstWordMs = turns[0] ? Math.max(0, Math.round(turns[0].atMs)) : undefined;
    const firstWordMs =
      typeof options?.prosodyFirstWordMs === 'number' && Number.isFinite(options.prosodyFirstWordMs)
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
    const wordLag: WordLagStats = options?.wordLag ?? {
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

  empty(recordingCount = 1): CallProfile {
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

  summarizeDeck(
    samples: readonly { readonly passed: boolean; readonly profile: CallProfile }[],
  ): DeckProfileSummary {
    const pick = (fn: (p: CallProfile) => number | undefined) =>
      samples.map((s) => fn(s.profile)).filter((v): v is number => v !== undefined);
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

export function roomTranscript(events: readonly unknown[]): RoomTranscript {
  const transcript = new RoomTranscript();
  for (const event of events) transcript.observe(event);
  return transcript;
}

export const gradeWords = (t: RoomTranscript, min: number): string[] =>
  t.words().length < min ? [`${t.words().length} caller words arrived; the scenario needs ${min}`] : [];

export function gradeAttribution(t: RoomTranscript): string[] {
  if (t.words().length === 0) return ['the call produced no caller words'];
  const orphans = t.unattributedWords().map((s) => s.text);
  return orphans.length
    ? [`${orphans.length} caller words arrived with no speaker: ${JSON.stringify(orphans)}`]
    : [];
}

export function gradeInterims(t: RoomTranscript): string[] {
  const forming = t.forming().map((s) => s.text);
  return forming.length
    ? [`a word was left forming with no final after it: ${JSON.stringify(forming)}`]
    : [];
}

export function gradeMustHear(t: RoomTranscript, mustHear: readonly string[]): string[] {
  if (!mustHear.length) return [];
  const heard = normalizedTokens(t.text());
  const missing = mustHear.filter((w) => !heard.has(w.toLowerCase()));
  return missing.length
    ? [`${missing.length} expected words did not arrive whole: ${JSON.stringify(missing)}`]
    : [];
}

export function gradeSpeakers(t: RoomTranscript, [low, high]: readonly [number, number]): string[] {
  const speakers = t.speakers();
  return low <= speakers.length && speakers.length <= high
    ? []
    : [`${speakers.length} caller speakers (${JSON.stringify(speakers)}); the scenario allows ${low}..${high}`];
}

export function gradeTurnCompletion(
  t: RoomTranscript,
  turnMustHear: readonly (readonly string[])[] | undefined,
): string[] {
  if (!turnMustHear?.length) return [];
  const heard = normalizedTokens(t.text());
  return turnMustHear.flatMap((expected, i) => {
    const missing = expected.filter((w) => !heard.has(w.toLowerCase()));
    return missing.length ? [`turn ${i + 1}/${turnMustHear.length} failed: missing ${JSON.stringify(missing)}`] : [];
  });
}
