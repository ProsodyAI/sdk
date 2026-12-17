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
    transcript.observe({ type: 'prosodyai.identity_resolved', speaker_id: 'voice-a', person_id: 'person:verified', verified: true });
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
