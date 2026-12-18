import { describe, expect, it } from 'vitest';
import { RoomTranscript } from '../src/conversation/room-transcript.js';
import { gradeSpeakers } from '../src/simulate/grade.js';

const word = (speaker_id: string, text: string, start_ms: number) => ({
  type: 'prosodyai.transcript', speaker_id,
  deltas: [{ text, start_ms, end_ms: start_ms + 80, final: true }],
});

describe('caller role is not a committed voice', () => {
  it('commits the first Gold R4 word only when the verified lane covers its audio', () => {
    const transcript = new RoomTranscript();
    const lane = 'e9ac0401-4c9e-564f-953f-c855a73cac54';
    transcript.observe({
      type: 'prosodyai.transcript', speaker_id: 'caller',
      deltas: [
        { text: 'The', start_ms: 1120, end_ms: 1200, final: true },
        { text: 'eviden', start_ms: 1280, end_ms: 1520, final: false },
      ],
    });
    transcript.observe({
      type: 'prosodyai.transcript', speaker_id: lane,
      deltas: [{ text: 'evidence', start_ms: 1280, end_ms: 1920, final: true }],
    });
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id, segment.speaker_committed]))
      .toEqual([['The', 'caller', false], ['evidence', lane, true]]);
    expect(transcript.unattributedWords().map((segment) => segment.text)).toEqual(['The']);
    transcript.observe({
      type: 'prosodyai.speaker_change', timestamp_ms: 720, speaker_id: lane, is_agent: false,
    });
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 6480, speaker_id: lane,
      person_id: 'person:4367cd2d-28ac-531c-a967-dc51f9a52e71', verified: false,
    });
    expect(transcript.words()[0]).toMatchObject({ speaker_id: 'caller', speaker_committed: false });
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 6480, speaker_id: lane,
      person_id: 'person:4367cd2d-28ac-531c-a967-dc51f9a52e71', verified: true,
    });
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id, segment.speaker_committed]))
      .toEqual([['The', lane, true], ['evidence', lane, true]]);
    expect(transcript.forming()).toEqual([]);
    expect(transcript.unattributedWords()).toEqual([]);
  });

  it('keeps early slot words unverified when one listening speaker and identity arrive later', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('caller', 'We', 0));
    transcript.observe(word('caller', 'do', 80));
    expect(transcript.speakers()).toEqual([]);

    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 160, speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 160, speaker_id: 'voice-a', person_id: 'person:verified', verified: true });
    transcript.observe(word('voice-a', 'build', 240));

    expect(transcript.all().map((segment) => [segment.text, segment.speaker_id, segment.speaker_committed])).toEqual([
      ['We', 'caller', false], ['do', 'caller', false], ['build', 'voice-a', true],
    ]);
    expect(transcript.speakers()).toEqual(['voice-a']);
    expect(gradeSpeakers(transcript, [1, 1])).toEqual([]);
  });

  it('counts two attributed voices despite interleaved fallback words', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('caller', 'before', 0));
    transcript.observe(word('voice-a', 'first', 160));
    transcript.observe(word('caller', 'unverified', 240));
    transcript.observe(word('voice-b', 'second', 320));
    expect(transcript.speakers()).toEqual(['voice-a', 'voice-b']);
    expect(gradeSpeakers(transcript, [1, 1])).toHaveLength(1);
  });
});

describe('late verified speaker evidence', () => {
  it('keeps distinct same-lane turns separate and ignores a repeated onset', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('caller', 'earlier', 160));
    transcript.observe(word('unknown', 'later', 480));
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 80,
      speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 400,
      speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 400,
      speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 640,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true });
    expect(transcript.words().map((segment) =>
      [segment.text, segment.speaker_id, segment.speaker_committed])).toEqual([
      ['earlier', 'caller', false], ['later', 'voice-a', true],
    ]);
  });

  it('keeps a caller-role word crossing the verified onset unresolved', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.transcript', speaker_id: 'caller',
      deltas: [{ text: 'boundary', start_ms: 1120, end_ms: 1280, final: true }] });
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 1200,
      speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 2000,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true });
    expect(transcript.words()[0]).toMatchObject({ text: 'boundary', speaker_id: 'caller', speaker_committed: false });
    expect(transcript.unattributedWords().map((segment) => segment.text)).toEqual(['boundary']);
  });

  it('relabels the gold25 unknown words from onset 2080 through verification 13920 once', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'The', 3120));
    transcript.observe({
      type: 'prosodyai.transcript', speaker_id: 'unknown',
      deltas: [{ text: 'evi', start_ms: 3280, end_ms: 3360, final: false }],
    });
    transcript.observe({
      type: 'prosodyai.transcript', speaker_id: 'unknown',
      deltas: [{ text: 'evidence', start_ms: 3280, end_ms: 3760, final: true }],
    });
    const remaining = ['is', 'in', 'their', 'flagrant', 'violation', 'of', 'the',
      'Withdrawal', 'Agreement', 'and', 'our', 'Good', 'Friday'];
    for (const [index, text] of remaining.entries()) {
      transcript.observe(word('unknown', text, 3840 + index * 400));
    }
    transcript.observe(word('unknown', 'Agreement.', 8960));
    expect(transcript.words()).toHaveLength(16);
    expect(transcript.unattributedWords()).toHaveLength(16);

    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 2080, speaker_id: 'voice-a', is_agent: false });
    expect(transcript.unattributedWords()).toHaveLength(16);
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 13920,
      speaker_id: 'voice-a', person_id: 'person:verified', verified: true,
    });

    expect(transcript.words()).toHaveLength(16);
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(Array(16).fill('voice-a'));
    expect(transcript.unattributedWords()).toEqual([]);
    expect(transcript.speakers()).toEqual(['voice-a']);
    expect(transcript.forming()).toEqual([]);
    expect(transcript.words()[1]?.text).toBe('evidence');
    expect(transcript.text()).toBe('The evidence is in their flagrant violation of the Withdrawal Agreement and our Good Friday Agreement.');
  });

  it('does not extend one verified lane across the next speaker onset', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'first', 3120));
    transcript.observe(word('voice-b', 'second', 6960));
    transcript.observe(word('unknown', 'unresolved', 7200));
    transcript.observe(word('agent', 'reply', 7360));
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 2080, speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 6000, speaker_id: 'voice-b', is_agent: false });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['unknown', 'voice-b', 'unknown']);

    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 13920,
      speaker_id: 'voice-b', person_id: 'person:b', verified: false,
    });
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 13920,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true,
    });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'voice-b', 'unknown']);
    expect(transcript.agentText()).toBe('reply');

    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 14000,
      speaker_id: 'voice-b', person_id: 'person:b', verified: true,
    });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'voice-b', 'voice-b']);
    expect(transcript.words().map((segment) => segment.text)).toEqual(['first', 'second', 'unresolved']);
  });

  it('retracts an inferred label when a second onset arrives after the first verification', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('unknown', 'first', 3120));
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 2080, speaker_id: 'voice-a', is_agent: false });
    transcript.observe(word('unknown', 'second', 6960));
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 13920,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true,
    });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'voice-a']);

    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 6000, speaker_id: 'voice-b', is_agent: false });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'unknown']);
    transcript.observe({
      type: 'prosodyai.identity_resolved', timestamp_ms: 16000,
      speaker_id: 'voice-b', person_id: 'person:b', verified: true,
    });
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'voice-b']);
    expect(transcript.text()).toBe('first second');
  });
});

describe('bound turn authority', () => {
  const unresolved = (source_speaker_id: string, text: string, start_ms: number, end_ms = start_ms + 80) => ({
    type: 'prosodyai.transcript', speaker_id: 'unknown',
    speaker_authority: 'unverified', source_speaker_id,
    deltas: [{ text, start_ms, end_ms, final: true }],
  });
  const verdict = (source_speaker_id: string, authority: 'verified' | 'held', start_ms: number,
    end_ms: number, speaker_id = source_speaker_id) => ({
    type: 'prosodyai.speaker_verdict', session_id: 'call-1', source_speaker_id, speaker_id,
    start_ms, end_ms, authority,
  });

  it('never lets a prior floor, bridge, or identity claim an explicitly held word', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0, speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 160,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true });
    transcript.observe(word('voice-a', 'before', 160));
    transcript.observe(unresolved('voice-a', 'conflict', 320));
    transcript.observe(word('voice-a', 'after', 480));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'unknown', 'voice-a']);
    transcript.observe(verdict('voice-a', 'held', 320, 400));
    transcript.observe(verdict('voice-a', 'held', 320, 400));
    transcript.observe(verdict('voice-a', 'verified', 320, 400));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'unknown', 'voice-a']);
    expect(transcript.unattributedWords().map((segment) => segment.text)).toEqual(['conflict']);
    expect(transcript.text()).toBe('before conflict after');
  });

  it('retains a mixed-source word without granting either source ownership', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0, speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 640,
      speaker_id: 'voice-a', person_id: 'person:a', verified: true });
    transcript.observe(word('voice-a', 'before', 160));
    transcript.observe({ type: 'prosodyai.transcript', speaker_id: 'unknown',
      speaker_authority: 'unverified',
      deltas: [{ text: 'mixed', start_ms: 320, end_ms: 400, final: true }] });
    transcript.observe(word('voice-a', 'after', 480));
    transcript.observe(verdict('voice-a', 'verified', 320, 400));
    transcript.observe(verdict('voice-b', 'verified', 320, 400));
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id])).toEqual([
      ['before', 'voice-a'], ['mixed', 'unknown'], ['after', 'voice-a'],
    ]);
    expect(transcript.unattributedWords().map((segment) => segment.text)).toEqual(['mixed']);
    expect(transcript.text()).toBe('before mixed after');
  });

  it('relabels only exact source words fully covered by a verified verdict, including late arrivals', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 0, speaker_id: 'voice-a', is_agent: false });
    transcript.observe(unresolved('voice-a', 'return', 320));
    transcript.observe(unresolved('voice-b', 'other', 400));
    transcript.observe(unresolved('voice-a', 'boundary', 480, 640));
    transcript.observe(verdict('voice-a', 'verified', 320, 560));
    transcript.observe(unresolved('voice-a', 'late', 480));
    expect(transcript.words().map((segment) => [segment.text, segment.speaker_id])).toEqual([
      ['return', 'voice-a'], ['other', 'unknown'], ['late', 'voice-a'], ['boundary', 'unknown'],
    ]);
    expect(transcript.speakers()).toEqual(['voice-a']);
    expect(transcript.words()).toHaveLength(4);
  });

  it('requires the full union of 80 ms verdicts and retracts on a gap or conflicting frame', () => {
    const framed = () => {
      const transcript = new RoomTranscript();
      transcript.observe(unresolved('voice-a', 'agreement', 320, 560));
      return transcript;
    };
    const complete = framed();
    complete.observe(verdict('voice-a', 'verified', 320, 400));
    complete.observe(verdict('voice-a', 'verified', 400, 480));
    expect(complete.words()[0]?.speaker_id).toBe('unknown');
    complete.observe(verdict('voice-a', 'verified', 480, 560));
    expect(complete.words().map((word) => [word.text, word.speaker_id])).toEqual([
      ['agreement', 'voice-a'],
    ]);

    const gap = framed();
    gap.observe(verdict('voice-a', 'verified', 320, 400));
    gap.observe(verdict('voice-a', 'verified', 480, 560));
    expect(gap.words()[0]?.speaker_id).toBe('unknown');

    for (const contradiction of [
      verdict('voice-a', 'held', 400, 480),
      verdict('voice-b', 'verified', 400, 480),
      verdict('voice-a', 'verified', 400, 480, 'voice-b'),
    ]) {
      const conflict = framed();
      conflict.observe(verdict('voice-a', 'verified', 320, 560));
      expect(conflict.words()[0]?.speaker_id).toBe('voice-a');
      conflict.observe(contradiction);
      expect(conflict.words()[0]?.speaker_id).toBe('unknown');
      expect(conflict.words()).toHaveLength(1);
    }
  });

  it('uses the target lane only after a verified transfer and holds contradictory targets', () => {
    const transcript = new RoomTranscript();
    transcript.observe(unresolved('voice-a', 'transfer', 800));
    transcript.observe(verdict('voice-a', 'verified', 800, 880, 'voice-b'));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-b']);
    transcript.observe(verdict('voice-a', 'verified', 800, 880, 'voice-c'));
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['unknown']);
  });

  it('rejects malformed authority and verdict events', () => {
    const transcript = new RoomTranscript();
    transcript.observe({ ...unresolved('voice-a', 'bad', 80), source_speaker_id: '' });
    transcript.observe({ ...unresolved('voice-a', 'bad', 120), source_speaker_id: null });
    transcript.observe({ ...word('unknown', 'bad', 160), speaker_authority: 'verified' });
    transcript.observe({ ...verdict('voice-a', 'verified', 240, 320), end_ms: 240 });
    expect(transcript.words()).toEqual([]);
  });
});
