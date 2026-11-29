/**
 * Rigorous live end-to-end test suite against the production ProsodyAI API
 * using real single-speaker and multi-speaker recordings.
 *
 * Run with:
 *   PROSODY_API_KEY=... npm run test:e2e
 */
import { describe, it, expect } from 'vitest';
import { createReadStream, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  ProsodyClient,
  AuthenticationError,
  voiceFrames,
  measurementSeries,
} from '../index.js';

function readEnvFileKey(filePath: string, name: string): string {
  if (!existsSync(filePath)) return '';
  for (const line of readFileSync(filePath, 'utf8').split('\n')) {
    const match = line.match(new RegExp(`^${name}=(.*)$`));
    if (match) return match[1].trim().replace(/^['"]|['"]$/g, '');
  }
  return '';
}

const repoRoot = resolve(__dirname, '../../../..');
const apiKey =
  process.env.PROSODY_API_KEY
  || process.env.PROSODYAI_API_KEY
  || process.env.PROSODYAI_DEMO_API_KEY
  || readEnvFileKey(resolve(repoRoot, 'website/.env.local'), 'PROSODYAI_DEMO_API_KEY')
  || readEnvFileKey(resolve(repoRoot, '.env'), 'PROSODYAI_API_KEY');

const baseUrl = process.env.PROSODY_BASE_URL || 'https://api.prosodyai.app';
const singleSpeakerWav =
  process.env.PROSODY_E2E_WAV
  || resolve(repoRoot, 'prosody_ssm/train/prosody_train/probes/audio/b_1.wav');
const multiSpeakerWav = resolve(
  repoRoot,
  'experiments/diarization_check/output_turns/call_handoff.wav',
);
const bargeInWav = resolve(
  repoRoot,
  'experiments/diarization_check/output_turns/EN2002a_t00005.4_bargein.wav',
);

const canRun = Boolean(apiKey && existsSync(singleSpeakerWav));

describe.skipIf(!canRun)('ProsodyAI SDK live E2E (real audio)', () => {
  const client = new ProsodyClient({
    apiKey: apiKey || 'unused',
    baseUrl,
    timeoutMs: 90_000,
  });

  it('health() reaches GET /health', async () => {
    const res = await client.health();
    expect(res.status).toBe('healthy');
  });

  it('invalid API key throws AuthenticationError (401) on REST and WebSocket', async () => {
    const bad = new ProsodyClient({ apiKey: 'psk_invalid_e2e_key', baseUrl, retry: { maxRetries: 0 } });
    await expect(bad.speakers.list(5)).rejects.toThrow(AuthenticationError);

    const badSession = bad.stream.session({ encoding: 'pcm16', sampleRate: 16_000 });
    await expect(badSession.start()).rejects.toThrow(AuthenticationError);
  }, 30_000);

  it('transcribe() analyzes a real WAV file with speakers, turns, physical prosody, and frames', async () => {
    const result = await client.transcribe(singleSpeakerWav);
    expect(result.text.trim().length).toBeGreaterThan(10);
    expect(result.turns.length).toBeGreaterThanOrEqual(1);
    expect(result.speakers.length).toBeGreaterThanOrEqual(1);
    expect(result.frames.length).toBeGreaterThanOrEqual(1);
    const [firstTurn] = result.turns;
    expect(firstTurn.speaker).toBe(result.getSpeaker(firstTurn.speaker.id));
    expect(firstTurn.prosody?.state.stress.loudness).not.toBeNull();
    expect(firstTurn.prosody?.state.intonation.pitch).not.toBeNull();
  }, 90_000);

  it('transcribe() accepts Buffer, File, and fs.ReadStream inputs cleanly', async () => {
    const bytes = readFileSync(singleSpeakerWav);
    const fromBuffer = await client.transcribe(bytes, { prosody: false });
    expect(fromBuffer.text.trim().length).toBeGreaterThan(10);
    expect(fromBuffer.turns[0]).not.toHaveProperty('prosody');

    const fromStream = await client.transcribe(createReadStream(singleSpeakerWav));
    expect(fromStream.text.trim().length).toBeGreaterThan(10);
    expect(fromStream.speakers.length).toBeGreaterThanOrEqual(1);
  }, 90_000);

  it('analyze() pairs with voiceFrames() and measurementSeries()', async () => {
    const raw = await client.analyze(singleSpeakerWav);
    const frames = voiceFrames(raw);
    expect(frames.length).toBeGreaterThanOrEqual(1);
    const loudness = measurementSeries(raw, 'stress.loudness');
    expect(loudness.length).toBeGreaterThanOrEqual(1);
    expect(typeof loudness[0].value).toBe('number');
  }, 90_000);

  it('analyzePCM() accepts raw 16 kHz Int16Array samples', async () => {
    const wav = readFileSync(singleSpeakerWav);
    const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.byteLength - 44) >> 1);
    const raw = await client.analyzePCM(pcm, { sampleRate: 16_000 });
    expect(raw.text.trim().length).toBeGreaterThan(10);
  }, 90_000);

  it.skipIf(!existsSync(multiSpeakerWav))(
    'transcribe() diarizes real multi-speaker call handoff audio with speaker baselines',
    async () => {
      const result = await client.transcribe(multiSpeakerWav);
      expect(result.text.trim().length).toBeGreaterThan(5);
      expect(result.turns.length).toBeGreaterThanOrEqual(1);
      expect(result.speakers.length).toBeGreaterThanOrEqual(1);
      const totalShare = result.speakers.reduce((sum, s) => sum + s.talkShare, 0);
      expect(totalShare).toBeGreaterThan(0.95);
      expect(totalShare).toBeLessThanOrEqual(1.01);
    },
    90_000,
  );

  it.skipIf(!existsSync(bargeInWav))(
    'transcribe() handles real overlapping barge-in audio cleanly',
    async () => {
      const result = await client.transcribe(bargeInWav);
      expect(result.text.trim().length).toBeGreaterThan(5);
      expect(result.frames.length).toBeGreaterThanOrEqual(1);
    },
    90_000,
  );

  it('ipa() returns timed acoustic phoneme segments from real speech', async () => {
    const result = await client.ipa(singleSpeakerWav);
    expect(result.ipa.length).toBeGreaterThan(5);
    expect(result.segments.length).toBeGreaterThan(5);
  }, 90_000);

  it('speakers.list() and speakers.previewEnrollment() work against real audio', async () => {
    const dir = await client.speakers.list(10);
    expect(Array.isArray(dir.speakers)).toBe(true);

    const preview = await client.speakers.previewEnrollment(singleSpeakerWav);
    expect(preview.preview_sha256.length).toBeGreaterThan(10);
    expect(preview.lanes.length).toBeGreaterThanOrEqual(1);
  }, 90_000);

  it('realtime.createSession() opens a scoped LiveKit room', async () => {
    const room = await client.realtime.createSession({ participant_name: 'SDK E2E' });
    expect(room.server_url).toMatch(/^wss?:\/\//);
    expect(room.room_name.length).toBeGreaterThan(0);
    expect(room.participant_token.length).toBeGreaterThan(20);
    expect(room.event_topic.length).toBeGreaterThan(0);
    expect(room.control_topic.length).toBeGreaterThan(0);
  });

  it('stream.session() streams real 16 kHz PCM16 audio over WS /v1/stream/realtime and yields typed events via for-await', async () => {
    const wav = readFileSync(singleSpeakerWav);
    const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.byteLength - 44) >> 1);
    const frameSamples = 16_000 * 0.08;
    const errors: Error[] = [];

    const session = client.stream.session({
      encoding: 'pcm16',
      sampleRate: 16_000,
      source: 'sdk_e2e',
      onError: (err) => errors.push(err),
    });

    await session.start();
    expect(session.sessionId).toBeTruthy();

    const receivedTypes = new Set<string>();
    const consumer = (async () => {
      for await (const event of session) {
        receivedTypes.add(event.type);
      }
    })();

    const startedAt = Date.now();
    const totalFrames = Math.floor(pcm.length / frameSamples);
    for (let i = 0; i < totalFrames; i += 1) {
      session.send(pcm.subarray(i * frameSamples, (i + 1) * frameSamples));
      const due = startedAt + (i + 1) * 80;
      const waitMs = due - Date.now();
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    }

    const end = await session.stop({ waitForSessionEndMs: 25_000 });
    await consumer;
    const snap = session.snapshot();

    expect(errors).toEqual([]);
    expect(end).not.toBeNull();
    expect(receivedTypes.has('transcript_update')).toBe(true);
    expect(receivedTypes.has('session_end')).toBe(true);
    expect(snap.text.trim().split(/\s+/).length).toBeGreaterThanOrEqual(5);
    expect(snap.speakers.length).toBeGreaterThanOrEqual(1);
    expect(snap.turns.length).toBeGreaterThanOrEqual(1);
  }, 90_000);
});
