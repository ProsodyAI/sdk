import {
  applyCommittedSpans,
  mergeTranscriptUpdateSegments,
  type CommittedSpan,
} from './transcript-merge.js';
import { isKnownSpeaker, normalizeSpeakerId, type LiveSegment } from './turn-model.js';

/** The agent is the other party on the call; its words carry this fixed label. */
export const AGENT_SPEAKER_ID = 'agent';
/** Caller words the deployment attributed to no speaker carry this label. */
export const UNKNOWN_SPEAKER_ID = 'unknown';
/** Speech slot fallback uses a role label before the listening model attributes a voice. */
export const UNVERIFIED_CALLER_ROLE = 'caller';

export const ROOM_TRANSCRIPT_EVENT = 'prosodyai.transcript';
export const ROOM_SPEAKER_CHANGE_EVENT = 'prosodyai.speaker_change';
export const ROOM_IDENTITY_RESOLVED_EVENT = 'prosodyai.identity_resolved';
export const ROOM_SPEAKER_VERDICT_EVENT = 'prosodyai.speaker_verdict';
/** The words on a room's data topic come from the ProsodyAI deployment. */
const ROOM_PROVIDER = 'prosodyai';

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

type RoomSegment = LiveSegment & {
  /** A floor visible when this word arrived is provisional until boundaries settle. */
  arrivalFloor: { speakerId: string; onsetMs: number } | null;
  sourceSpeakerId: string | null;
  explicitUnverified: boolean;
  verdictAuthority: 'verified' | 'held' | null;
  verdictSpeakerId: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Decode one room data-topic payload into the events this model reads, or
 * null for any other event type or a malformed one.
 */
export function parseRoomTranscriptInput(payload: unknown): RoomTranscriptInput | null {
  if (!isRecord(payload)) return null;
  if (payload.type === ROOM_TRANSCRIPT_EVENT) {
    const speakerId = typeof payload.speaker_id === 'string' ? payload.speaker_id : null;
    if (speakerId === null || !Array.isArray(payload.deltas)) return null;
    const authority = payload.speaker_authority;
    const sourceSpeakerId = payload.source_speaker_id;
    if (authority !== undefined && (authority !== 'unverified' || speakerId !== UNKNOWN_SPEAKER_ID
      || (sourceSpeakerId !== undefined && (typeof sourceSpeakerId !== 'string'
        || !sourceSpeakerId.trim() || sourceSpeakerId === UNKNOWN_SPEAKER_ID)))) return null;
    const deltas: RoomTranscriptDelta[] = [];
    for (const entry of payload.deltas) {
      if (!isRecord(entry) || typeof entry.text !== 'string') return null;
      const startMs = finiteNumber(entry.start_ms);
      const endMs = finiteNumber(entry.end_ms);
      if (startMs === null || endMs === null) return null;
      deltas.push({ text: entry.text, start_ms: startMs, end_ms: endMs, final: entry.final !== false });
    }
    return { type: ROOM_TRANSCRIPT_EVENT, speaker_id: speakerId, deltas,
      ...(authority === 'unverified' ? { speaker_authority: authority } : {}),
      ...(typeof sourceSpeakerId === 'string' && authority === 'unverified'
        ? { source_speaker_id: sourceSpeakerId } : {}) };
  }
  if (payload.type === ROOM_SPEAKER_VERDICT_EVENT) {
    const startMs = finiteNumber(payload.start_ms);
    const endMs = finiteNumber(payload.end_ms);
    if (typeof payload.session_id !== 'string' || !payload.session_id.trim()
      || typeof payload.source_speaker_id !== 'string' || !payload.source_speaker_id.trim()
      || payload.source_speaker_id === UNKNOWN_SPEAKER_ID
      || typeof payload.speaker_id !== 'string' || !payload.speaker_id.trim()
      || payload.speaker_id === UNKNOWN_SPEAKER_ID
      || startMs === null || endMs === null || startMs < 0 || endMs <= startMs
      || !Number.isInteger(startMs) || !Number.isInteger(endMs)
      || (payload.authority !== 'verified' && payload.authority !== 'held')) return null;
    return { type: ROOM_SPEAKER_VERDICT_EVENT, session_id: payload.session_id,
      start_ms: startMs, end_ms: endMs, source_speaker_id: payload.source_speaker_id,
      speaker_id: payload.speaker_id,
      authority: payload.authority };
  }
  if (payload.type === ROOM_SPEAKER_CHANGE_EVENT) {
    const timestampMs = finiteNumber(payload.timestamp_ms);
    if (timestampMs === null || typeof payload.speaker_id !== 'string') return null;
    return {
      type: ROOM_SPEAKER_CHANGE_EVENT,
      timestamp_ms: timestampMs,
      speaker_id: payload.speaker_id,
      is_agent: payload.is_agent === true,
    };
  }
  if (payload.type === ROOM_IDENTITY_RESOLVED_EVENT) {
    const timestampMs = finiteNumber(payload.timestamp_ms);
    const personId = payload.person_id;
    if (
      timestampMs === null
      || typeof payload.speaker_id !== 'string'
      || (personId !== null && typeof personId !== 'string')
    ) return null;
    return {
      type: ROOM_IDENTITY_RESOLVED_EVENT,
      timestamp_ms: timestampMs,
      speaker_id: payload.speaker_id,
      person_id: personId,
      verified: payload.verified === true,
    };
  }
  return null;
}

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
export class RoomTranscript {
  private segments: RoomSegment[] = [];
  private onsets: RoomSpeakerChangeEvent[] = [];
  private verified: RoomIdentityResolvedEvent[] = [];
  private verdicts: RoomSpeakerVerdictEvent[] = [];
  private floor: RoomSpeakerChangeEvent | null = null;
  private agentSpeakerIds = new Set<string>([normalizeSpeakerId(AGENT_SPEAKER_ID)]);
  private openWordResult: string | null = null;
  private wordResults = 0;

  /** Feed one decoded room payload; events this model does not read are ignored. */
  observe(payload: unknown): void {
    const event = parseRoomTranscriptInput(payload);
    if (event === null) return;
    if (event.type === ROOM_TRANSCRIPT_EVENT) this.transcript(event);
    else if (event.type === ROOM_SPEAKER_CHANGE_EVENT) this.speakerChange(event);
    else if (event.type === ROOM_IDENTITY_RESOLVED_EVENT) this.identityResolved(event);
    else this.speakerVerdict(event);
  }

  /**
   * Every held segment, agent lines included, in session-clock order, with
   * the callers' unattributed runs resolved the way a reader resolves them:
   * a run before any caller voice belongs to the first voice after it, and a
   * run between two spans of the same voice belongs to that voice. Only whole
   * words resolve; a word still forming keeps its label.
   */
  all(): LiveSegment[] {
    const sorted = this.projectedSegments()
      .sort((a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms);
    const callers = sorted.filter((segment) => !this.isAgent(segment.speaker_id));
    for (let index = 0; index < callers.length;) {
      if (isKnownSpeaker(callers[index].speaker_id) || callers[index].explicitUnverified) {
        index += 1;
        continue;
      }
      const runStart = index;
      while (index < callers.length && !isKnownSpeaker(callers[index].speaker_id)
        && !callers[index].explicitUnverified) index += 1;
      const left = callers[runStart - 1];
      const right = callers[index];
      const run = callers.slice(runStart, index);
      if (!right?.is_final || !run.every((segment) => segment.is_final)) continue;
      const owner = normalizeSpeakerId(right.speaker_id);
      const bridged = left === undefined || (left.is_final && normalizeSpeakerId(left.speaker_id) === owner);
      if (!bridged) continue;
      for (const segment of run) segment.speaker_id = owner;
    }
    return sorted.map(({ arrivalFloor: _arrivalFloor, sourceSpeakerId: _sourceSpeakerId,
      explicitUnverified: _explicitUnverified, verdictAuthority: _verdictAuthority,
      verdictSpeakerId: _verdictSpeakerId, ...segment }) => segment);
  }

  /** The callers' whole words, in session-clock order. */
  words(): LiveSegment[] {
    return this.all().filter((segment) => segment.is_final && !this.isAgent(segment.speaker_id));
  }

  /** The callers' words still forming: an interim no final has superseded. */
  forming(): LiveSegment[] {
    return this.all().filter((segment) => !segment.is_final && !this.isAgent(segment.speaker_id));
  }

  /** The callers' whole words no speaker owns. */
  unattributedWords(): LiveSegment[] {
    return this.words().filter((segment) => !isKnownSpeaker(segment.speaker_id));
  }

  /** The distinct caller speakers that own whole words. */
  speakers(): string[] {
    return [...new Set(
      this.words().map((segment) => segment.speaker_id).filter((id) => isKnownSpeaker(id) && id !== UNVERIFIED_CALLER_ROLE),
    )].sort();
  }

  /** The callers' transcript as text. */
  text(): string {
    return this.words().map((segment) => segment.text).join(' ');
  }

  /** The agent's line as text. */
  agentText(): string {
    return this.all()
      .filter((segment) => this.isAgent(segment.speaker_id))
      .map((segment) => segment.text)
      .join(' ');
  }

  private isAgent(speakerId: string): boolean {
    return this.agentSpeakerIds.has(normalizeSpeakerId(speakerId));
  }

  private transcript(event: RoomTranscriptEvent): void {
    if (this.isAgent(event.speaker_id)) {
      this.segments = mergeTranscriptUpdateSegments(
        this.segments,
        event.deltas.map((delta) => ({
          start_ms: delta.start_ms,
          end_ms: delta.end_ms,
          text: delta.text,
          speaker_id: event.speaker_id,
          provider: ROOM_PROVIDER,
          result_id: '',
          is_final: true,
          speaker_committed: true,
          arrivalFloor: null,
          sourceSpeakerId: null,
          explicitUnverified: false,
          verdictAuthority: null,
          verdictSpeakerId: null,
        })),
        '',
        true,
      ) as RoomSegment[];
      return;
    }
    for (const delta of event.deltas) {
      let resultId = this.openWordResult ?? '';
      if (!delta.final && this.openWordResult === null) {
        resultId = `room-word-${this.wordResults}`;
        this.wordResults += 1;
      }
      this.openWordResult = delta.final ? null : resultId;
      const attributed = isKnownSpeaker(event.speaker_id);
      const explicitUnverified = event.speaker_authority === 'unverified';
      const floor = this.floor;
      const incoming: RoomSegment = this.applyVerdicts({
        start_ms: delta.start_ms,
        end_ms: delta.end_ms,
        text: delta.text,
        speaker_id: attributed && !explicitUnverified ? event.speaker_id : UNKNOWN_SPEAKER_ID,
        provider: ROOM_PROVIDER,
        result_id: resultId,
        is_final: delta.final,
        speaker_committed: attributed && !explicitUnverified,
        arrivalFloor: !attributed && !explicitUnverified && floor !== null && !this.isAgent(floor.speaker_id)
          && delta.start_ms >= floor.timestamp_ms
          ? { speakerId: floor.speaker_id, onsetMs: floor.timestamp_ms }
          : null,
        sourceSpeakerId: explicitUnverified ? event.source_speaker_id ?? null : null,
        explicitUnverified,
        verdictAuthority: null,
        verdictSpeakerId: null,
      });
      this.segments = mergeTranscriptUpdateSegments(
        this.segments,
        [incoming],
        resultId,
        delta.final,
      ) as RoomSegment[];
    }
  }

  private speakerChange(event: RoomSpeakerChangeEvent): void {
    if (event.is_agent) this.agentSpeakerIds.add(normalizeSpeakerId(event.speaker_id));
    const floor = this.floor;
    if (floor !== null && floor.speaker_id === event.speaker_id
      && event.timestamp_ms >= floor.timestamp_ms) {
      this.floor = { ...floor, is_agent: floor.is_agent || event.is_agent };
      return;
    }
    if (this.onsets.some((onset) => onset.timestamp_ms === event.timestamp_ms
      && onset.speaker_id === event.speaker_id)) return;
    this.onsets.push(event);
    this.onsets.sort((a, b) => a.timestamp_ms - b.timestamp_ms);
    this.floor = this.onsets[this.onsets.length - 1] ?? null;
  }

  private identityResolved(event: RoomIdentityResolvedEvent): void {
    if (!event.verified || !event.person_id?.trim() || this.isAgent(event.speaker_id)) return;
    this.verified.push(event);
  }

  private speakerVerdict(event: RoomSpeakerVerdictEvent): void {
    if (this.isAgent(event.speaker_id)) return;
    if (!this.verdicts.some((prior) => prior.session_id === event.session_id
      && prior.start_ms === event.start_ms && prior.end_ms === event.end_ms
      && prior.source_speaker_id === event.source_speaker_id
      && prior.speaker_id === event.speaker_id && prior.authority === event.authority)) {
      this.verdicts.push(event);
      this.verdicts = this.verdicts.slice(-512);
    }
    this.segments = this.segments.map((segment) => this.applyVerdicts(segment));
  }

  private applyVerdicts(segment: RoomSegment): RoomSegment {
    if (!segment.explicitUnverified || segment.sourceSpeakerId === null) return segment;
    const overlapping = this.verdicts.filter((verdict) => verdict.start_ms < segment.end_ms
      && verdict.end_ms > segment.start_ms);
    const verified = overlapping.filter((verdict) => verdict.authority === 'verified'
      && verdict.source_speaker_id === segment.sourceSpeakerId);
    const targets = [...new Set(verified
      .map((verdict) => verdict.speaker_id))];
    if (segment.verdictAuthority === 'held' || verified.length !== overlapping.length
      || targets.length > 1 || (segment.verdictSpeakerId !== null
        && targets.length > 0 && targets[0] !== segment.verdictSpeakerId)) {
      return { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false,
        verdictAuthority: 'held', verdictSpeakerId: null };
    }
    const target = targets[0] ?? null;
    let coveredUntil = segment.start_ms;
    for (const verdict of verified.sort((a, b) => a.start_ms - b.start_ms)) {
      if (verdict.start_ms > coveredUntil) break;
      coveredUntil = Math.max(coveredUntil, verdict.end_ms);
    }
    if (target !== null && coveredUntil >= segment.end_ms) {
      return { ...segment, speaker_id: target, speaker_committed: true,
        verdictAuthority: 'verified', verdictSpeakerId: target };
    }
    return segment.verdictAuthority === 'verified'
      ? { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false,
        verdictAuthority: null, verdictSpeakerId: null }
      : segment;
  }

  private onsetIndexAt(timestampMs: number, speakerId?: string): number {
    for (let index = this.onsets.length - 1; index >= 0; index -= 1) {
      const onset = this.onsets[index]!;
      if (onset.timestamp_ms <= timestampMs && (speakerId === undefined || onset.speaker_id === speakerId)) {
        return index;
      }
    }
    return -1;
  }

  /** Rebuild inferred labels from raw words as retrodictive onsets arrive. */
  private projectedSegments(): RoomSegment[] {
    const projected = this.segments.map((segment) => {
      const { arrivalFloor } = segment;
      if (segment.explicitUnverified) return segment;
      if (segment.speaker_committed || arrivalFloor === null) return segment;
      const currentFloor = this.onsets[this.onsetIndexAt(segment.start_ms)];
      return currentFloor?.speaker_id === arrivalFloor.speakerId
        && currentFloor.timestamp_ms === arrivalFloor.onsetMs
        ? { ...segment, speaker_id: arrivalFloor.speakerId }
        : segment;
    });
    const spans: CommittedSpan[] = [];
    const first = this.onsets[0];
    if (first !== undefined && !first.is_agent && first.timestamp_ms > 0) {
      spans.push({ startMs: 0, endMs: first.timestamp_ms, speakerId: first.speaker_id });
    }
    for (let index = 0; index < this.onsets.length - 1; index += 1) {
      const onset = this.onsets[index]!;
      const next = this.onsets[index + 1]!;
      if (!onset.is_agent && next.timestamp_ms > onset.timestamp_ms) {
        spans.push({ startMs: onset.timestamp_ms, endMs: next.timestamp_ms, speakerId: onset.speaker_id });
      }
    }
    for (const event of this.verified) {
      const index = this.onsetIndexAt(event.timestamp_ms, event.speaker_id);
      if (index < 0) continue;
      const onset = this.onsets[index]!;
      const endMs = Math.min(event.timestamp_ms, this.onsets[index + 1]?.timestamp_ms ?? event.timestamp_ms);
      if (!onset.is_agent && endMs > onset.timestamp_ms) {
        spans.push({ startMs: onset.timestamp_ms, endMs, speakerId: event.speaker_id });
      }
    }
    // Generic floor spans must never claim words the model explicitly held.
    const protectedWords = projected.map((segment) => segment.explicitUnverified
      ? { ...segment, speaker_committed: true } : segment);
    return (applyCommittedSpans(protectedWords, spans) as RoomSegment[]).map((segment) =>
      segment.explicitUnverified && segment.verdictAuthority !== 'verified'
        ? { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false }
        : segment);
  }
}
