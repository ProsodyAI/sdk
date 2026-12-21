import { describe, expect, it } from 'vitest';
import { Conversation } from '../src/conversation/index.js';
import { RoomTranscript, parseRoomTranscriptInput } from '../src/conversation/room-transcript.js';
import {
  applySpeakerUpdateToSegments,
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
  it('uses a source-bound acoustic onset for a verdict without moving or duplicating its RNNT word', () => {
    for (const verdictFirst of [false, true]) {
      const transcript = new RoomTranscript();
      const interim = { type: 'prosodyai.transcript', speaker_id: 'unknown',
        speaker_authority: 'unverified', source_speaker_id: a,
        deltas: [{ text: 'ac', start_ms: 12000, end_ms: 12040, final: false,
          acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }] };
      const final = { ...interim, deltas: [{ text: 'act', start_ms: 12000, end_ms: 12080,
        final: true, acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }] };
      const first = verdict(a, a, 11680, 11760);
      const second = verdict(a, a, 11760, 11920);
      if (verdictFirst) { transcript.observe(first); transcript.observe(second); }
      transcript.observe(interim);
      const resultId = transcript.forming()[0]?.result_id;
      expect(resultId).toBeTruthy();
      transcript.observe(verdictFirst
        ? { type: 'prosodyai.transcript', speaker_id: a, deltas: final.deltas } : final);
      if (!verdictFirst) { transcript.observe(first); transcript.observe(second); }
      transcript.observe(verdictFirst
        ? { type: 'prosodyai.transcript', speaker_id: a, deltas: final.deltas } : final);
      expect(transcript.all().map((segment) => [segment.text, segment.start_ms,
        segment.end_ms, segment.acoustic_support_start_ms, segment.acoustic_support_end_ms,
        segment.speaker_id, segment.result_id, segment.is_final]))
        .toEqual([['act', 12000, 12080, 11700, 11860, a, resultId, true]]);
    }
  });

  it('retracts KNW Act interim when the final source verdict is unverified', () => {
    const caller = new RoomTranscript();
    const source = '0f7a0b7e-ddeb-550a-91c7-a247cf35b2c7';
    const verified = verdict(source, source, 12960, 15120);
    const interim = { type: 'prosodyai.transcript', speaker_id: source,
      deltas: [{ text: 'act', start_ms: 15280, end_ms: 15360, final: false,
        acoustic_support_start_ms: 14960, acoustic_support_end_ms: 15100 }] };
    const final = { type: 'prosodyai.transcript', speaker_id: 'unknown',
      speaker_authority: 'unverified', source_speaker_id: source,
      deltas: [{ ...interim.deltas[0], final: true }] };
    caller.observe(verified);
    caller.observe(interim);
    const resultId = caller.forming()[0]?.result_id;
    expect(caller.forming()[0]?.speaker_id).toBe(source);
    caller.observe(final);
    caller.observe(final);
    caller.observe(verified);
    expect(caller.all().map((word) => [word.text, word.speaker_id, word.is_final,
      word.result_id])).toEqual([['act', 'unknown', true, resultId]]);
    expect(caller.forming()).toEqual([]);
    caller.observe(verdict(source, source, 14960, 15100));
    expect(caller.words()[0]?.speaker_id).toBe('unknown', 'a support-only replay cannot clear the suffix hold');
    caller.observe(verdict(source, source, 14960, 15360));
    expect(caller.words()[0]?.speaker_id).toBe(source, 'new exact full-word proof may restore attribution');
    for (const conflicting of [
      { ...verdict(source, source, 15100, 15360), authority: 'held' },
      verdict(b, b, 15100, 15360),
    ]) {
      for (const beforeFinal of [false, true]) {
        const held = new RoomTranscript();
        held.observe(verified);
        held.observe(interim);
        if (beforeFinal) held.observe(conflicting);
        held.observe(final);
        if (!beforeFinal) held.observe(conflicting);
        held.observe(verdict(source, source, 14960, 15360));
        expect(held.words().map((word) => [word.text, word.speaker_id, word.is_final]))
          .toEqual([['act', 'unknown', true]]);
      }
    }
  });

  it('holds acoustic support without continuous unique source coverage', () => {
    for (const conflict of [
      verdict(b, b, 11760, 11920),
      { ...verdict(a, a, 11760, 11920), authority: 'held' },
    ]) {
      const transcript = new RoomTranscript();
      transcript.observe({ type: 'prosodyai.transcript', speaker_id: 'unknown',
        speaker_authority: 'unverified', source_speaker_id: a,
        deltas: [{ text: 'act', start_ms: 12000, end_ms: 12080, final: true,
          acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }] });
      transcript.observe(verdict(a, a, 11680, 11760));
      transcript.observe(conflict);
      expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['unknown']);
    }
  });

  it('retro-binds a source-less supported word only under one fully verified source', () => {
    const pending = { type: 'prosodyai.transcript', speaker_id: 'unknown',
      deltas: [{ text: 'act', start_ms: 12000, end_ms: 12080, final: true,
        acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }] };
    const complete = new RoomTranscript();
    complete.observe(pending);
    complete.observe(verdict(a, a, 11680, 11760));
    expect(complete.words()[0]?.speaker_id).toBe('unknown');
    complete.observe(verdict(a, a, 11760, 11920));
    expect(complete.words().map((segment) => [segment.text, segment.speaker_id,
      segment.start_ms, segment.end_ms])).toEqual([['act', a, 12000, 12080]]);
    for (const conflicting of [
      verdict(b, b, 11760, 11920),
      { ...verdict(a, a, 11760, 11920), authority: 'held' },
    ]) {
      const held = new RoomTranscript();
      held.observe(pending);
      held.observe(verdict(a, a, 11680, 11760));
      held.observe(conflicting);
      expect(held.words()[0]?.speaker_id).toBe('unknown');
    }
    complete.observe(verdict(b, b, 11760, 11920));
    expect(complete.words()[0]?.speaker_id).toBe('unknown');
    const tail = new RoomTranscript();
    tail.observe(pending);
    tail.observe(verdict(a, a, 11680, 11920));
    expect(tail.words()[0]?.speaker_id).toBe(a);
    tail.observe(verdict(b, b, 11920, 12000));
    expect(tail.words()[0]?.speaker_id).toBe('unknown');
  });

  it('closes a source-less interim after a verdict without a duplicate final', () => {
    const transcript = new RoomTranscript();
    const pending = (text: string, final: boolean) => ({
      type: 'prosodyai.transcript', speaker_id: 'unknown',
      deltas: [{ text, start_ms: 12000, end_ms: final ? 12080 : 12040,
        final, acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }],
    });
    transcript.observe(pending('ac', false));
    transcript.observe(verdict(a, a, 11680, 11920));
    const attributedFinal = { type: 'prosodyai.transcript', speaker_id: a,
      deltas: pending('act', true).deltas };
    transcript.observe(attributedFinal);
    transcript.observe(attributedFinal);
    expect(transcript.all().map((segment) => [segment.text, segment.speaker_id,
      segment.is_final])).toEqual([['act', a, true]]);
  });

  it('settles direct live support only through exact verdicts and keeps one final word', () => {
    const conversation = new Conversation();
    const update = (text: string, final: boolean) => ({ type: 'transcript_update',
      session_id: 'call-1', provider: 'nemotron', streaming: true, result_id: 'act-r1',
      start_ms: 12000, end_ms: final ? 12080 : 12040, is_final: final,
      speech_final: false, segments: [{ text, start_ms: 12000,
        end_ms: final ? 12080 : 12040, speaker_id: 'unknown', provider: 'nemotron',
        result_id: 'act-r1', is_final: final,
        acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860 }],
    });
    conversation.apply(update('ac', false));
    conversation.apply({ type: 'speaker_update', session_id: 'call-1',
      start_ms: 11680, end_ms: 11920, speaker_id: a, speaker_changed: true,
      num_speakers: 1, is_agent: false });
    expect(conversation.getTurns().map((turn) => turn.speaker_id)).toEqual(['unknown']);
    conversation.apply({ ...verdict(a, a, 11680, 11920), type: 'speaker_verdict' });
    conversation.apply(update('act', true));
    conversation.apply(update('act', true));
    expect(conversation.getTurns().map((turn) => [turn.text, turn.speaker_id,
      turn.start_ms, turn.end_ms])).toEqual([['act', a, 12000, 12080]]);
    conversation.apply({ ...verdict(b, b, 11920, 12000), type: 'speaker_verdict' });
    expect(conversation.getTurns().map((turn) => turn.speaker_id)).toEqual(['unknown']);
  });

  it('holds a forged direct-live support interval without losing its transcript', () => {
    const conversation = new Conversation();
    conversation.apply({ type: 'transcript_update', session_id: 'call-1',
      provider: 'nemotron', streaming: true, result_id: 'forged',
      start_ms: 12000, end_ms: 12080, is_final: true, speech_final: false,
      segments: [{ text: 'act', start_ms: 12000, end_ms: 12080,
        speaker_id: 'unknown', provider: 'nemotron', result_id: 'forged', is_final: true,
        acoustic_support_start_ms: 11340, acoustic_support_end_ms: 11400 }],
    });
    conversation.apply({ ...verdict(a, a, 11320, 11440), type: 'speaker_verdict' });
    expect(conversation.getTurns().map((turn) => [turn.text, turn.speaker_id]))
      .toEqual([['act', 'unknown']]);
  });

  it('discards one-sided or invalid acoustic support but keeps the raw word', () => {
    const base = word('unknown', 'act', 12000, 12080, true, a);
    for (const pair of [
      { acoustic_support_start_ms: 11700 },
      { acoustic_support_end_ms: 11860 },
      { acoustic_support_start_ms: 11860, acoustic_support_end_ms: 11700 },
      { acoustic_support_start_ms: -1, acoustic_support_end_ms: 11860 },
      { acoustic_support_start_ms: '11700', acoustic_support_end_ms: 11860 },
      { acoustic_support_start_ms: 11700.5, acoustic_support_end_ms: 11860 },
      { acoustic_support_start_ms: 11340, acoustic_support_end_ms: 11400 },
      { acoustic_support_start_ms: 11700, acoustic_support_end_ms: 12100 },
    ]) {
      const parsed = parseRoomTranscriptInput({ ...base, deltas: [{ ...base.deltas[0], ...pair }] });
      expect(parsed?.type).toBe('prosodyai.transcript');
      if (parsed?.type === 'prosodyai.transcript') {
        expect(parsed.deltas[0]?.text).toBe('act');
        expect(parsed.speaker_authority).toBe('unverified');
        expect(parsed.deltas[0]?.acoustic_support_start_ms).toBeUndefined();
        expect(parsed.deltas[0]?.acoustic_support_end_ms).toBeUndefined();
      }
    }
  });

  it('holds an acoustic-supported word against a generic live speaker update', () => {
    const updated = applySpeakerUpdateToSegments([{ text: 'act', start_ms: 12000, end_ms: 12080,
      acoustic_support_start_ms: 11700, acoustic_support_end_ms: 11860,
      speaker_id: 'unknown', provider: 'nemotron', result_id: 'r1', is_final: true }],
    11680, 11920, a);
    expect(updated.map((segment) => [segment.speaker_id, segment.start_ms, segment.end_ms,
      segment.result_id])).toEqual([['unknown', 12000, 12080, 'r1']]);
  });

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

  it('applies one verified semantic name revision to exact first-turn finals whose source frames arrived late', () => {
    const transcript = new RoomTranscript();
    const nameRevision = {
      ...revision, start_ms: 3680, end_ms: 4400, result_id: 'semantic-founder-3680',
      rung: 4, raw_text: 'Bred Hadcock', support_ids: ['source', 'subject', 'relation'],
      deltas: [
        { text: 'Brett', start_ms: 3680, end_ms: 3840, final: true },
        { text: 'Adcock', start_ms: 3920, end_ms: 4400, final: true },
      ],
    };
    const sourceLess = (text: string, start_ms: number, end_ms: number) => ({
      type: 'prosodyai.transcript', speaker_id: 'unknown', speaker_authority: 'unverified',
      deltas: [{ text, start_ms, end_ms, final: true }],
    });
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0,
      speaker_id: a, is_agent: false });
    transcript.observe(sourceLess('Bred', 3680, 3840));
    transcript.observe(sourceLess('Hadcock', 3920, 4400));
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 5760,
      speaker_id: a, person_id: 'person:a', verified: true });
    transcript.observe(nameRevision);
    transcript.observe(nameRevision);
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id,
      segment.speaker_committed, segment.is_final])).toEqual([
      ['Brett', a, true, true], ['Adcock', a, true, true],
    ]);
    expect(transcript.revisions()).toHaveLength(1);
    expect(transcript.forming()).toEqual([]);
  });

  it('revises a source-less first name followed by a directly attributed same-speaker surname', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0,
      speaker_id: a, is_agent: false });
    transcript.observe({ type: 'prosodyai.transcript', speaker_id: 'unknown',
      speaker_authority: 'unverified',
      deltas: [{ text: 'Bred', start_ms: 3680, end_ms: 3840, final: true }] });
    transcript.observe(word(a, 'Hadcock', 3920, 4400, true));
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 5760,
      speaker_id: a, person_id: 'person:a', verified: true });
    transcript.observe({ ...revision, start_ms: 3680, end_ms: 4400,
      rung: 4, raw_text: 'Bred Hadcock', support_ids: ['source', 'subject', 'relation'],
      deltas: [
        { text: 'Brett', start_ms: 3680, end_ms: 3840, final: true },
        { text: 'Adcock', start_ms: 3920, end_ms: 4400, final: true },
      ] });
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id,
      segment.speaker_committed])).toEqual([['Brett', a, true], ['Adcock', a, true]]);
    expect(transcript.revisions()).toHaveLength(1);
  });

  it('keeps source-less raw words when a semantic revision lacks exact source or person proof', () => {
    const nameRevision = {
      ...revision, start_ms: 3680, end_ms: 4400, result_id: 'semantic-founder-3680',
      rung: 4, raw_text: 'Bred Hadcock', support_ids: ['source', 'subject', 'relation'],
      deltas: [
        { text: 'Brett', start_ms: 3680, end_ms: 3840, final: true },
        { text: 'Adcock', start_ms: 3920, end_ms: 4400, final: true },
      ],
    };
    const baseWords = [
      { type: 'prosodyai.transcript', speaker_id: 'unknown', speaker_authority: 'unverified',
        deltas: [{ text: 'Bred', start_ms: 3680, end_ms: 3840, final: true }] },
      { type: 'prosodyai.transcript', speaker_id: 'unknown', speaker_authority: 'unverified',
        deltas: [{ text: 'Hadcock', start_ms: 3920, end_ms: 4400, final: true }] },
    ];
    for (const [name, extra, correction] of [
      ['no identity', [], nameRevision],
      ['wrong raw text', [], { ...nameRevision, raw_text: 'Brad Hadcock' }],
      ['crossing voice', [{ type: 'prosodyai.speaker_change', timestamp_ms: 4000,
        speaker_id: b, is_agent: false }], nameRevision],
      ['conflicting verdict', [verdict(b, b, 3920, 4000)], nameRevision],
      ['held verdict', [{ ...verdict(a, a, 3920, 4000), authority: 'held' }], nameRevision],
      ['overlapping unknown', [{ type: 'prosodyai.transcript', speaker_id: 'unknown',
        deltas: [{ text: 'other', start_ms: 4000, end_ms: 4160, final: true }] }], nameRevision],
    ] as const) {
      const transcript = new RoomTranscript();
      transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0,
        speaker_id: a, is_agent: false });
      for (const raw of baseWords) transcript.observe(raw);
      if (name !== 'no identity') transcript.observe({ type: 'prosodyai.identity_resolved',
        timestamp_ms: 5760, speaker_id: a, person_id: 'person:a', verified: true });
      for (const item of extra) transcript.observe(item);
      transcript.observe(correction);
      expect(transcript.revisions(), name).toEqual([]);
      expect(transcript.words().map((segment) => segment.text).sort(), name)
        .toEqual(name === 'overlapping unknown' ? ['Bred', 'Hadcock', 'other'] : ['Bred', 'Hadcock']);
    }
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
