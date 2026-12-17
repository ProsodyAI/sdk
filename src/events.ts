import type { ProsodyEvent, ProsodyEventType } from './types.js';

const PROSODY_EVENT_TYPES: ReadonlySet<ProsodyEventType> = new Set([
  'directive',
  'transcript_update',
  'transcript_revision',
  'speaker_update',
  'speaker_profiles',
  'identity_resolved',
  'state_delta',
  'moment_record',
  'turn_boundary',
  'barge_in',
  'entity_span',
  'intonation_phrase',
  'prominence',
  'synthesis_reference_status',
  'synthesis_reference.consent_ack',
  'voice_profile_update_ack',
  'session_end',
  'warning',
  'error',
]);

export function isProsodyEventType(type: string): type is ProsodyEventType {
  return PROSODY_EVENT_TYPES.has(type as ProsodyEventType);
}

type EventInput = string | Uint8Array | ArrayBuffer | Record<string, unknown>;

export function parseProsodyEvent(input: EventInput): ProsodyEvent {
  const value = decodeEventInput(input);
  if (!isRecord(value)) {
    throw new Error('Prosody event must be a JSON object');
  }

  const sessionId = value.session_id;
  const generation = value.generation;
  const seq = value.seq;
  const type = value.type;

  // session_id is the socket's own scope: conversation events (state_delta,
  // turn_boundary, barge_in) may arrive without repeating it. When present
  // it must be a string; a missing id is never fatal to a live socket.
  if (sessionId !== undefined && sessionId !== null && typeof sessionId !== 'string') {
    throw new Error('Prosody event session_id must be a string');
  }
  // generation/seq are optional on the API wire today; when present they must
  // be non-negative integers so clients can drop stale or repeated events.
  if (
    generation !== undefined
    && (typeof generation !== 'number' || !Number.isInteger(generation) || generation < 0)
  ) {
    throw new Error('Prosody event generation must be a non-negative integer');
  }
  if (
    seq !== undefined
    && (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 0)
  ) {
    throw new Error('Prosody event seq must be a non-negative integer');
  }
  if (typeof type !== 'string' || !PROSODY_EVENT_TYPES.has(type as ProsodyEventType)) {
    throw new Error(`Unsupported Prosody event type: ${String(type)}`);
  }

  return value as unknown as ProsodyEvent;
}

function decodeEventInput(input: EventInput): unknown {
  if (typeof input === 'string') return JSON.parse(input);
  if (input instanceof Uint8Array) {
    return JSON.parse(new TextDecoder().decode(input));
  }
  if (input instanceof ArrayBuffer) {
    return JSON.parse(new TextDecoder().decode(new Uint8Array(input)));
  }
  return input;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
