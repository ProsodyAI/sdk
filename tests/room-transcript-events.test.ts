import { describe, expect, it } from 'vitest';
import { Conversation } from '../src/conversation.js';
import { RoomTranscript } from '../src/conversation/room-transcript.js';
import {
  applyTranscriptRevisionToSegments,
  mergeTranscriptUpdateSegments,
} from '../src/conversation/transcript-merge.js';
import type { LiveSegment } from '../src/conversation/turn-model.js';

const a = '0d1c9da3-fa65-5d6a-9246-3e3972cfa3a3';
const b = '07bf0cc3-d627-58e3-9890-14273056d2c9';

function word(speaker_id: string, text: string, start_ms: number, end_ms: number,
  final: boolean, source_speaker_id?: string, ipa?: string) {
  return {
    type: 'prosodyai.transcript', speaker_id,
    ...(source_speaker_id ? { speaker_authority: 'unverified', source_speaker_id } : {}),
    deltas: [{ text, start_ms, end_ms, final, ...(ipa ? { ipa } : {}) }],
  };
}

function verdict(source_speaker_id: string, speaker_id: string, start_ms: number, end_ms: number) {
  return { type: 'prosodyai.speaker_verdict', session_id: 'call-1', source_speaker_id,
    speaker_id, start_ms, end_ms, authority: 'verified' };
}

const revision = {
  type: 'prosodyai.transcript_revision', speaker_id: a,
  start_ms: 800, end_ms: 960, result_id: 'semantic-a-800',
  origin: 'semantic', authority_id: 'source-1', source_uri: 'https://example.test/record',
  content_sha256: 'f'.repeat(64), record_version: '1',
  deltas: [{ text: 'founded', start_ms: 800, end_ms: 960, final: true, ipa: 'faʊndɪd' }],
};

describe('room transcript event integrity', () => {
  it('keeps interleaved caller interims separate through both finals and replays', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word(a, 'same', 800, 880, false));
    transcript.observe(word(b, 'same', 800, 880, false));
    expect(transcript.forming()).toHaveLength(2);
    transcript.observe(word(a, 'same', 800, 960, true));
    expect(transcript.all().map((segment) => [segment.speaker_id, segment.is_final]))
      .toEqual([[b, false], [a, true]]);
    transcript.observe(word(b, 'same', 800, 960, true));
    transcript.observe(word(a, 'same', 800, 960, true));
    transcript.observe(word(b, 'same', 800, 960, true));
    expect(transcript.words()).toHaveLength(2);
    expect(transcript.words().map((segment) => [segment.speaker_id, segment.text]))
      .toEqual(expect.arrayContaining([[a, 'same'], [b, 'same']]));
    expect(transcript.forming()).toEqual([]);
  });

  it('preserves an unauthenticated caller role alongside an overlapping verified lane', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('caller', 'building', 800, 1040, true));
    transcript.observe(word('caller', 'next', 1120, 1200, true));
    transcript.observe(word(a, 'building', 800, 1040, true, undefined, 'bɪldɪŋ'));
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id]))
      .toEqual([['building', 'caller'], ['building', a], ['next', 'caller']]);
  });

  it('closes the observed source-less interim when a sourced final arrives', () => {
    for (const [partial, whole, endMs, speakerId, source, ipa] of [
      ['inbo', 'inbound', 1040, 'unknown', a, 'ɪnbaʊnd'],
      ['Bred', 'Brett', 960, 'unknown', a, 'bɹɛt'],
      ['found', 'founded', 1040, a, undefined, 'faʊndɪd'],
    ] as const) {
      const transcript = new RoomTranscript();
      transcript.observe(word('unknown', partial, 800, 880, false));
      const final = word(speakerId, whole, 800, endMs, true, source, ipa);
      transcript.observe(final);
      transcript.observe(final);
      expect(transcript.all().map((segment) => [segment.text, segment.is_final, segment.ipa]))
        .toEqual([[whole, true, ipa]]);
    }
  });

  it('opens separate results for two word deltas in one packet', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.transcript', speaker_id: a, deltas: [
      { text: 'first', start_ms: 800, end_ms: 880, final: false },
      { text: 'second', start_ms: 960, end_ms: 1040, final: false },
    ] });
    transcript.observe(word(b, 'other', 800, 880, false));
    transcript.observe({ type: 'prosodyai.transcript', speaker_id: a, deltas: [
      { text: 'first', start_ms: 800, end_ms: 960, final: true },
      { text: 'second', start_ms: 960, end_ms: 1120, final: true },
    ] });
    expect(transcript.words().map((segment) => segment.text)).toEqual(['first', 'second']);
    expect(transcript.forming().map((segment) => segment.text)).toEqual(['other']);
    expect(new Set(transcript.all().map((segment) => segment.result_id)).size).toBe(3);
  });

  it('closes a zero-duration final clamped at the recording boundary', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word(a, 'co', 800, 880, false));
    transcript.observe(word(a, 'cost', 800, 800, true));
    expect(transcript.forming()).toEqual([]);
    expect(transcript.words().map((segment) => segment.text)).toEqual(['cost']);
    const sourceTransition = new RoomTranscript();
    sourceTransition.observe(word('unknown', 'co', 800, 880, false));
    sourceTransition.observe(word('unknown', 'cost', 800, 800, true, a));
    expect(sourceTransition.all().map((segment) => [segment.text, segment.is_final]))
      .toEqual([['cost', true]]);
  });

  it('attributes a source-bound zero-duration final only under its covering verdict', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'cost', 800, 800, true, b));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['unknown']);
    transcript.observe(verdict(b, a, 800, 960));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual([a]);
  });

  it('retains source-distinct provisional finals at the same span and abstains on conflicting verdicts', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'same', 800, 960, true, a));
    transcript.observe(word('unknown', 'same', 800, 960, true, b));
    transcript.observe(verdict(a, a, 800, 960));
    transcript.observe(verdict(b, b, 800, 960));
    transcript.observe(word('unknown', 'same', 800, 960, true, a));
    transcript.observe(word('unknown', 'same', 800, 960, true, b));
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id]))
      .toEqual([['same', 'unknown'], ['same', 'unknown']]);
  });

  it('keeps one word when a final replays after its source gets a later verdict', () => {
    const transcript = new RoomTranscript();
    const final = word('unknown', 'inbound', 800, 960, true, a, 'ɪnbaʊnd');
    transcript.observe(final);
    transcript.observe(verdict(a, a, 800, 960));
    transcript.observe(final);
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id, segment.ipa]))
      .toEqual([['inbound', a, 'ɪnbaʊnd']]);
  });

  it('keeps a source-less final once when it replays after a late identity', () => {
    const transcript = new RoomTranscript();
    const final = word('unknown', 'hello', 320, 400, true);
    transcript.observe(final);
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0,
      speaker_id: a, is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 480,
      speaker_id: a, person_id: 'person:a', verified: true });
    transcript.observe(final);
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id]))
      .toEqual([['hello', a]]);
  });

  it('preserves an overlapping other speaker during a semantic revision', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word(a, 'found', 800, 960, true, undefined, 'faʊnd'));
    transcript.observe(word(b, 'other', 880, 960, true, undefined, 'ʌðəɹ'));
    transcript.observe(revision);
    expect(transcript.all().map((segment) => [segment.text, segment.speaker_id, segment.ipa]))
      .toEqual([['founded', a, 'faʊndɪd'], ['other', b, 'ʌðəɹ']]);
  });

  it('retains raw IPA from the original words when a semantic revision omits raw_ipa', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word(a, 'found', 800, 880, true, undefined, 'faʊnd'));
    transcript.observe(word(a, 'in', 880, 960, true, undefined, 'ɪn'));
    transcript.observe(revision);
    expect(transcript.revisions()).toHaveLength(1);
    expect(transcript.revisions()[0]?.raw_text).toBe('found in');
    expect(transcript.revisions()[0]?.raw_ipa).toBe('faʊnd ɪn');
    expect(transcript.words().map((segment) => [segment.text, segment.ipa]))
      .toEqual([['founded', 'faʊndɪd']]);
  });

  it('does not erase overlapping provisional words from two raw sources with a source-less revision', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'found', 800, 960, true, a));
    transcript.observe(word('unknown', 'other', 880, 960, true, b));
    transcript.observe(revision);
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id]))
      .toEqual([['found', 'unknown'], ['other', 'unknown']]);
    expect(transcript.revisions()).toEqual([]);
  });

  it('does not record a source-less revision over simultaneous unresolved words', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'found', 800, 960, true));
    transcript.observe(word('unknown', 'other', 880, 1040, true));
    transcript.observe(revision);
    expect(transcript.words().map((segment) => segment.text).sort()).toEqual(['found', 'other']);
    expect(transcript.revisions()).toEqual([]);
  });

  it('does not let a revision of one known speaker consume an overlapping unknown word', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word(a, 'found', 800, 960, true));
    transcript.observe(word('unknown', 'other', 880, 1040, true));
    transcript.observe(revision);
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id]))
      .toEqual([['found', a], ['other', 'unknown']]);
    expect(transcript.revisions()).toEqual([]);
  });
});

describe('SDK live result IDs', () => {
  const segment = (speaker_id: string, text: string, start_ms: number): LiveSegment => ({
    speaker_id, text, start_ms, end_ms: start_ms + 80,
    provider: 'prosody_ssm', result_id: 'shared-result', is_final: false,
  });

  it('does not consume another speaker interim when one final arrives on a reused result ID', () => {
    let current = mergeTranscriptUpdateSegments([], [segment(a, 'first', 0)], 'shared-result', false);
    current = mergeTranscriptUpdateSegments(current, [segment(b, 'other', 0)], 'shared-result', false);
    expect(current).toHaveLength(2);
    current = mergeTranscriptUpdateSegments(current, [segment(a, 'first', 0)], 'shared-result', true);
    expect(current.map((item) => [item.speaker_id, item.is_final]))
      .toEqual([[b, false], [a, true]]);
    current = mergeTranscriptUpdateSegments(current, [segment(b, 'other', 0)], 'shared-result', true);
    current = mergeTranscriptUpdateSegments(current, [segment(a, 'next', 80)], 'shared-result', false);
    current = mergeTranscriptUpdateSegments(current, [segment(a, 'next', 80)], 'shared-result', true);
    expect(current.filter((item) => item.is_final).map((item) => item.text))
      .toEqual(['first', 'other', 'next']);
  });

  it('closes a unique same-result interim when its speaker changes before the final', () => {
    const interim = segment('unknown', 'inbo', 320);
    const final = { ...segment(a, 'inbound', 320), end_ms: 560, ipa: 'ɪnbaʊnd' };
    const current = mergeTranscriptUpdateSegments(
      mergeTranscriptUpdateSegments([], [interim], 'model-word-1', false),
      [final], 'model-word-1', true,
    );
    expect(current.map((item) => [item.text, item.speaker_id, item.ipa]))
      .toEqual([['inbound', a, 'ɪnbaʊnd']]);
  });

  it('does not cross two explicit acoustic sources that collide on a result ID', () => {
    const interim = { ...segment('unknown', 'same', 320), sourceSpeakerId: a };
    const final = { ...segment('unknown', 'same', 320), sourceSpeakerId: b };
    const current = mergeTranscriptUpdateSegments(
      mergeTranscriptUpdateSegments([], [interim], 'shared-result', false),
      [final], 'shared-result', true,
    );
    expect(current.map((item) => [item.is_final, (item as typeof interim).sourceSpeakerId]))
      .toEqual([[false, a], [true, b]]);
    const committed = { ...segment(a, 'same', 320), speaker_committed: true };
    const conflicting = mergeTranscriptUpdateSegments(
      mergeTranscriptUpdateSegments([], [committed], 'shared-result', false),
      [segment(b, 'same', 320)], 'shared-result', true,
    );
    expect(conflicting.map((item) => [item.speaker_id, item.is_final]))
      .toEqual([[a, false], [b, true]]);
  });

  it('does not cross an anonymous interim while a competing raw source overlaps it', () => {
    const anonymous = segment('unknown', 'inbo', 320);
    const competing = { ...segment('unknown', 'other', 320), sourceSpeakerId: b };
    const final = { ...segment('unknown', 'inbound', 320), sourceSpeakerId: a };
    let current = mergeTranscriptUpdateSegments([], [anonymous, competing], 'shared-result', false);
    current = mergeTranscriptUpdateSegments(current, [final], 'shared-result', true);
    expect(current.map((item) => [item.text, item.is_final,
      (item as typeof competing).sourceSpeakerId]))
      .toEqual([['inbo', false, undefined], ['other', false, b], ['inbound', true, a]]);
    current = mergeTranscriptUpdateSegments(current, [final], 'shared-result', true);
    expect(current).toHaveLength(3);
  });

  it('does not claim a sourced interim when a colliding final loses raw source', () => {
    const sourced = { ...segment('unknown', 'same', 320), sourceSpeakerId: b };
    const sourceLess = segment('unknown', 'same', 320);
    let current = mergeTranscriptUpdateSegments([], [sourced], 'shared-result', false);
    current = mergeTranscriptUpdateSegments(current, [sourceLess], 'shared-result', true);
    expect(current.map((item) => [item.is_final, (item as typeof sourced).sourceSpeakerId]))
      .toEqual([[false, b], [true, undefined]]);

    const anonymous = segment('unknown', 'same', 320);
    current = mergeTranscriptUpdateSegments([], [anonymous, sourced], 'shared-result', false);
    current = mergeTranscriptUpdateSegments(current, [sourceLess], 'shared-result', true);
    expect(current.map((item) => [item.is_final, (item as typeof sourced).sourceSpeakerId]))
      .toEqual([[false, undefined], [false, b], [true, undefined]]);
  });

  it('abstains from a live revision over conflicting sources or simultaneous unknown words', () => {
    const corrected = [{ ...segment(a, 'founded', 800), end_ms: 1040 }];
    const distinctSources = [
      { ...segment('unknown', 'found', 800), end_ms: 960, sourceSpeakerId: a },
      { ...segment('unknown', 'other', 880), end_ms: 1040, sourceSpeakerId: b },
    ];
    expect(applyTranscriptRevisionToSegments(distinctSources, corrected, 'revision', 800, 1040))
      .toBe(distinctSources);
    const anonymous = distinctSources.map(({ sourceSpeakerId: _source, ...word }) => word);
    expect(applyTranscriptRevisionToSegments(anonymous, corrected, 'revision', 800, 1040))
      .toBe(anonymous);
  });

  it('keeps simultaneous unknown live-socket words when a revision lacks source authority', () => {
    const live = new Conversation();
    for (const [resultId, text, startMs, endMs] of [
      ['word-1', 'found', 800, 960],
      ['word-2', 'other', 880, 1040],
    ] as const) {
      live.apply({ type: 'transcript_update', result_id: resultId, is_final: true,
        segments: [{ ...segment('unknown', text, startMs), end_ms: endMs }] });
    }
    live.apply({ type: 'transcript_revision', result_id: 'revision', start_ms: 800, end_ms: 1040,
      segments: [{ ...segment(a, 'founded', 800), end_ms: 1040 }] });
    expect(live.getTranscript()).toBe('found other');
  });

  it('abstains on a live-socket revision spanning a different known speaker', () => {
    const live = new Conversation();
    for (const [resultId, speakerId, text, startMs, endMs] of [
      ['word-1', a, 'found', 800, 960],
      ['word-2', b, 'other', 880, 1040],
    ] as const) {
      live.apply({ type: 'transcript_update', result_id: resultId, is_final: true,
        segments: [{ ...segment(speakerId, text, startMs), end_ms: endMs }] });
    }
    live.apply({ type: 'transcript_revision', result_id: 'revision', start_ms: 800, end_ms: 960,
      segments: [{ ...segment(a, 'founded', 800), end_ms: 960 }] });
    expect(live.getTranscript()).toBe('found other');
  });

  it('allows a live revision to merge sequential found in into founded once', () => {
    const raw = [
      { ...segment('unknown', 'found', 800), end_ms: 880, result_id: 'word-1' },
      { ...segment('unknown', 'in', 880), end_ms: 960, result_id: 'word-2' },
    ];
    const corrected = [{ ...segment(a, 'founded', 800), end_ms: 960 }];
    let current = applyTranscriptRevisionToSegments(raw, corrected, 'revision', 800, 960);
    current = applyTranscriptRevisionToSegments(current, corrected, 'revision', 800, 960);
    expect(current.map((item) => [item.text, item.speaker_id, item.is_final]))
      .toEqual([['founded', a, true]]);
  });
});
