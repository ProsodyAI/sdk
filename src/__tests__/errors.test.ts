import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ProsodyClient,
  ProsodyError,
  AuthenticationError,
  InsufficientCreditsError,
  ValidationError,
  RateLimitError,
  ConnectionError,
  Conversation,
} from '../index.js';
import {
  errorFromResponse,
  errorFromRealtimeEvent,
  errorFromRealtimeClose,
} from '../errors.js';
import { audioFormData } from '../forms.js';

const originalProsodyKey = process.env.PROSODY_API_KEY;
const originalProsodyAiKey = process.env.PROSODYAI_API_KEY;

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  if (originalProsodyKey === undefined) delete process.env.PROSODY_API_KEY;
  else process.env.PROSODY_API_KEY = originalProsodyKey;
  if (originalProsodyAiKey === undefined) delete process.env.PROSODYAI_API_KEY;
  else process.env.PROSODYAI_API_KEY = originalProsodyAiKey;
});

describe('real-boundary error parsing', () => {
  it('unwraps FastAPI double-wrapped 402 insufficient_credits into InsufficientCreditsError', () => {
    const wire = {
      error: {
        code: 402,
        message: {
          error: {
            code: 402,
            type: 'insufficient_credits',
            message: 'Insufficient credits. Add a payment method or top up your balance at https://prosodyai.app',
            balance_cents: 1,
            required_cents: 8,
          },
        },
        type: 'api_error',
      },
    };
    const err = errorFromResponse(402, wire);
    expect(err).toBeInstanceOf(InsufficientCreditsError);
    expect(err).toBeInstanceOf(ProsodyError);
    const creditErr = err as InsufficientCreditsError;
    expect(creditErr.statusCode).toBe(402);
    expect(creditErr.code).toBe('insufficient_credits');
    expect(creditErr.message).toContain('Insufficient credits');
    expect(creditErr.message).not.toContain('[object Object]');
    expect(creditErr.balanceCents).toBe(1);
    expect(creditErr.requiredCents).toBe(8);
    expect(creditErr.responseBody).toEqual(wire);
  });

  it('unwraps FastAPI double-wrapped 402 credits_required with billingUrl', () => {
    const wire = {
      error: {
        code: 402,
        message: {
          error: {
            code: 402,
            type: 'credits_required',
            message: 'Credits are required to use the API. Add credits in billing settings at https://prosodyai.app to continue.',
            billing_url: 'https://prosodyai.app/organizations/org_123/billing',
          },
        },
        type: 'api_error',
      },
    };
    const err = errorFromResponse(402, wire) as InsufficientCreditsError;
    expect(err).toBeInstanceOf(InsufficientCreditsError);
    expect(err.code).toBe('credits_required');
    expect(err.billingUrl).toBe('https://prosodyai.app/organizations/org_123/billing');
  });

  it('preserves statusCode 403 and responseBody on AuthenticationError', () => {
    const wire = { error: { code: 403, message: 'Organization is not in the private beta', type: 'api_error' } };
    const err = errorFromResponse(403, wire);
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.statusCode).toBe(403);
    expect(err.message).toBe('Organization is not in the private beta');
    expect(err.responseBody).toEqual(wire);
  });

  it('parses FastAPI 422 RequestValidationError detail arrays', () => {
    const wire = {
      detail: [
        { loc: ['body', 'to_number'], msg: 'Field required', type: 'missing' },
      ],
    };
    const err = errorFromResponse(422, wire) as ValidationError;
    expect(err).toBeInstanceOf(ValidationError);
    expect(err.statusCode).toBe(422);
    expect(err.message).toBe('body.to_number: Field required');
    expect(err.details).toEqual({ 'body.to_number': ['Field required'] });
  });

  it('preserves responseBody on RateLimitError', () => {
    const wire = { message: 'Slow down', retry_after_ms: 1500 };
    const err = errorFromResponse(429, wire) as RateLimitError;
    expect(err).toBeInstanceOf(RateLimitError);
    expect(err.retryAfterMs).toBe(1500);
    expect(err.responseBody).toEqual(wire);
  });

  it('maps WebSocket error frames and close codes through the shared error module', () => {
    const creditEvent = errorFromRealtimeEvent({
      type: 'error',
      code: 'insufficient_credits',
      message: 'Balance depleted',
      balance_cents: 0,
      required_cents: 8,
    });
    expect(creditEvent).toBeInstanceOf(InsufficientCreditsError);
    expect((creditEvent as InsufficientCreditsError).balanceCents).toBe(0);
    expect((creditEvent as InsufficientCreditsError).requiredCents).toBe(8);

    const creditClose = errorFromRealtimeClose(4002, 'Out of credits');
    expect(creditClose).toBeInstanceOf(InsufficientCreditsError);
    expect(creditClose.code).toBe('insufficient_credits');

    const authClose = errorFromRealtimeClose(4001, 'Invalid key');
    expect(authClose).toBeInstanceOf(AuthenticationError);
    expect(authClose.statusCode).toBe(401);

    // Exact wire payload sent by production /v1/stream/realtime before close(4001)
    const prodAuthEvent = errorFromRealtimeEvent({
      type: 'error',
      message: 'Invalid API key',
    });
    expect(prodAuthEvent).toBeInstanceOf(AuthenticationError);
    expect(prodAuthEvent.statusCode).toBe(401);

    const genericClose = errorFromRealtimeClose(1006, 'Abnormal closure');
    expect(genericClose).toBeInstanceOf(ConnectionError);
  });
});

describe('zero-config & URL normalization', () => {
  it('reads PROSODY_API_KEY from environment when constructed with no arguments', () => {
    process.env.PROSODY_API_KEY = 'psk_from_env';
    const client = new ProsodyClient();
    expect(client.apiKey).toBe('psk_from_env');
    expect(client.baseUrl).toBe('https://api.prosodyai.app');
  });

  it('trims trailing slashes from baseUrl', () => {
    const client = new ProsodyClient({ apiKey: 'psk_test', baseUrl: 'https://api.prosodyai.app///' });
    expect(client.baseUrl).toBe('https://api.prosodyai.app');
  });
});

describe('audioFormData inputs & filename preservation', () => {
  it('preserves the original file extension when uploading a local file', async () => {
    const tmpPath = join(tmpdir(), `prosody-sdk-test-${Date.now()}.mp3`);
    writeFileSync(tmpPath, Buffer.from('fake-mp3-bytes'));
    try {
      const form = await audioFormData(tmpPath);
      const entry = form.get('file') as File;
      expect(entry.name.endsWith('.mp3')).toBe(true);
    } finally {
      unlinkSync(tmpPath);
    }
  });

  it('preserves File.name and accepts ReadableStream<Uint8Array>', async () => {
    const fileLike = typeof globalThis.File === 'function'
      ? new globalThis.File([new Uint8Array([1, 2, 3])], 'meeting.m4a', { type: 'audio/mp4' })
      : Object.assign(new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/mp4' }), { name: 'meeting.m4a' });
    const fileForm = await audioFormData(fileLike);
    expect((fileForm.get('file') as { name: string }).name).toBe('meeting.m4a');

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([4, 5]));
        controller.enqueue(new Uint8Array([6, 7]));
        controller.close();
      },
    });
    const streamForm = await audioFormData(stream, { filename: 'streamed.ogg' });
    const uploaded = streamForm.get('file') as File;
    expect(uploaded.name).toBe('streamed.ogg');
    expect(new Uint8Array(await uploaded.arrayBuffer())).toEqual(new Uint8Array([4, 5, 6, 7]));
  });
});

describe('realtime rooms, calls, and speaker mutations', () => {
  it('creates a realtime session via POST /v1/realtime/sessions', async () => {
    const response = {
      server_url: 'wss://lk.prosodyai.app',
      room_name: 'call-abc',
      participant_token: 'tok',
      participant_identity: 'client-1',
      session_id: 'rt_1',
      expires_at: '2026-11-29T09:00:00Z',
      event_topic: 'prosodyai.events',
      control_topic: 'prosodyai.control',
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201, json: () => Promise.resolve(response) });
    vi.stubGlobal('fetch', fetchMock);
    const client = new ProsodyClient('psk_test');
    const session = await client.realtime.createSession({ participant_name: 'Caller' });
    expect(session).toEqual(response);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.prosodyai.app/v1/realtime/sessions');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ participant_name: 'Caller' });
  });

  it('dials and ends an outbound call via /v1/realtime/calls', async () => {
    const callResp = {
      session_id: 'call_1',
      room_name: 'room_1',
      participant_identity: 'sip_1',
      event_topic: 'prosodyai.events',
      to_number: '+14155550100',
      status: 'ringing',
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 202, json: () => Promise.resolve(callResp) })
      .mockResolvedValueOnce({ ok: true, status: 204 });
    vi.stubGlobal('fetch', fetchMock);
    const client = new ProsodyClient('psk_test');
    const placed = await client.realtime.createCall({ to_number: '+14155550100' });
    expect(placed.session_id).toBe('call_1');
    await client.realtime.endCall('call_1');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.prosodyai.app/v1/realtime/calls/call_1');
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
  });

  it('renames, inspects transcript, and deletes a speaker', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ person_id: 'p_1', display_name: 'Elena' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ person_id: 'p_1', display_name: 'Elena', sessions: [] }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: () => Promise.resolve({ person_id: 'p_1', deleted_memories: 2 }) });
    vi.stubGlobal('fetch', fetchMock);
    const client = new ProsodyClient('psk_test');
    await client.speakers.rename('p_1', 'Elena');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.prosodyai.app/v1/voice/speakers/p_1');
    expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
    await client.speakers.transcript('p_1', 50);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.prosodyai.app/v1/voice/speakers/p_1/transcript?max_turns=50');
    await client.speakers.delete('p_1');
    expect(fetchMock.mock.calls[2][0]).toBe('https://api.prosodyai.app/v1/voice/speakers/p_1');
    expect(fetchMock.mock.calls[2][1].method).toBe('DELETE');
  });
});

describe('live Conversation affect preservation', () => {
  it('preserves valence, arousal, dominance from directive events on VoiceFrame and getVad()', () => {
    const conversation = new Conversation();
    conversation.apply({
      type: 'directive',
      session_id: 'sess-live',
      speaker_id: 'speaker_0',
      timestamp_ms: 1000,
      valence: 0.42,
      arousal: 0.61,
      dominance: 0.55,
      acoustic_state: {
        values: { rms_dbfs: -19, f0_median_hz: 165 },
        masks: { f0_available: true },
      },
    });
    expect(conversation.getVad()).toEqual({ valence: 0.42, arousal: 0.61, dominance: 0.55 });
    expect(conversation.getFrames()[0]?.vad).toEqual({ valence: 0.42, arousal: 0.61, dominance: 0.55 });
  });
});
