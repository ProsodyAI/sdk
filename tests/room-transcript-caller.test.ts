import { describe, expect, it } from 'vitest';
import { RoomTranscript } from '../src/conversation/room-transcript.js';
import { gradeSpeakers } from '../src/simulate/grade.js';

const word = (speaker_id: string, text: string, start_ms: number) => ({
  type: 'prosodyai.transcript', speaker_id,
  deltas: [{ text, start_ms, end_ms: start_ms + 80, final: true }],
});

describe('caller role is not a committed voice', () => {
  it('keeps early slot words unverified when one listening speaker and identity arrive later', () => {
    const transcript = new RoomTranscript();
    transcript.observe(word('caller', 'We', 0));
    transcript.observe(word('caller', 'do', 80));
    expect(transcript.speakers()).toEqual([]);

    transcript.observe({ type: 'prosodyai.speaker_change', timestamp_ms: 160, speaker_id: 'voice-a', is_agent: false });
    transcript.observe({ type: 'prosodyai.identity_resolved', timestamp_ms: 160, speaker_id: 'voice-a', person_id: 'person:verified', verified: true });
    transcript.observe(word('voice-a', 'build', 240));

    expect(transcript.all().map((segment) => [segment.text, segment.speaker_id])).toEqual([
      ['We', 'caller'], ['do', 'caller'], ['build', 'voice-a'],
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
    expect(transcript.words().map((segment) => segment.speaker_id)).toEqual(['voice-a', 'voice-b', 'unknown']);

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
