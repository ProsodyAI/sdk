<div align="center">

<img src="./logo.png" alt="ProsodyAI" width="120" height="120" />

# @prosodyai/sdk

TypeScript SDK for ProsodyAI — long-term acoustic memory, speaker-relative prosody, real-time duplex voice rooms, semantic tool dispatch, and call-simulation grading from one zero-dependency client.

[![npm version](https://img.shields.io/npm/v/@prosodyai/sdk?color=cb77df&label=npm)](https://www.npmjs.com/package/@prosodyai/sdk)
[![CI](https://github.com/ProsodyAI/sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/ProsodyAI/sdk/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-3c3c3c?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

</div>

---

ProsodyAI operates on the suprasegmental layer of speech on an **80 ms / 12.5 Hz** acoustic frame clock: intonation (F0 in Hz/semitones and contour slope), stress (loudness and peak in dBFS), rhythm (voicing, pause ratio, phonation onsets), voice quality (spectral tilt, clipping), dimensional affect (valence/arousal/dominance), and acoustic IPA. Every measurement is speaker-relative: the speaker's recurrent acoustic baseline (`h₀`) is the reference and the signed movement (`h_t − h₀`) is the signal.

## Architecture & Module Map

```text
src/
├── index.ts                      # Primary package barrel (@prosodyai/sdk)
├── client/
│   ├── client.ts                 # ProsodyClient: REST/WS root facade across all resources
│   ├── control.ts                # ControlClient: accounts, agents, directives, policies, numbers, simulation runs
│   ├── adapters.ts               # AdaptersClient: MCP/plugin/skill adapter provisioning, verification, binding, invocation
│   ├── calls.ts                  # CallsClient: recorded call logs, event timelines, audio retrieval
│   ├── endpoints.ts              # Typed OpenAPI route table & callControl() helper
│   ├── config.ts                 # ProsodyClientConfig, RetryConfig, defaults
│   ├── http.ts                   # Fetch transport with AbortSignal, timeout, exponential backoff
│   ├── forms.ts                  # Multipart audio upload helpers (path, URL, Buffer, Blob)
│   └── errors.ts                 # ProsodyError hierarchy with isRetryable classification
├── analysis/
│   ├── analysis.ts               # ConversationAnalysis, parseAnalysisResult(), voiceFrames(), measurementSeries()
│   ├── step.ts                   # VoiceFrame & AffectVad typed frame accessors
│   ├── transcription.ts          # Transcription, Speaker, VoiceProfile, transcriptionFromConversation()
│   └── wav.ts                    # createWavBuffer() PCM16-to-WAV encoder
├── conversation/
│   ├── turn-model.ts             # Conversation container, ConversationTurn, Moment, Prosody types
│   ├── turn-builder.ts           # buildTurnsFromSegments()
│   ├── transcript-merge.ts       # mergeTranscriptUpdateSegments(), applyTranscriptRevisionToSegments()
│   ├── speaker-resolution.ts     # applyCommittedSpans(), applySpeakerUpdateToSegments()
│   ├── prosody.ts                # prosodyFromState(), prosodyFromFrame()
│   ├── moments.ts                # byMagnitude() moment ranking
│   ├── room-transcript.ts        # RoomTranscript state reducer for LiveKit room data-topic events
│   └── room-tools.ts             # registerRoomTools() & LiveKit RPC tool manifest/dispatch protocol
├── realtime/
│   ├── realtime.ts               # ProsodyRealtimeStream (WS /v1/stream/realtime) & realtimeWsUrl()
│   ├── live-session.ts           # LiveSession high-level accumulator with snapshot() & waitForFrame()
│   ├── events.ts                 # parseProsodyEvent() & isProsodyEventType()
│   └── semantics.ts              # SemanticToolDispatcher & defineSemanticTool() over Rust/WASM semantic engine
├── simulate/                     # Subpath export (@prosodyai/sdk/simulate)
│   ├── client.ts                 # SimulationClient: run creation, sample recording, polling
│   ├── prosody.ts                # ProsodySsmObserver & ProsodyReadoutGrader
│   └── grade.ts                  # CallProfiler, evaluateTurns(), gradeWords/Speakers/Attribution/MustHear/TurnCompletion
└── types/
    ├── control.ts                # Generated from api/openapi.json (npm run types:control)
    ├── stream.ts                 # Generated from api/stream_schema.json (npm run types:stream)
    └── {acoustic,analysis,diarization,enrollment,live,memory,phonetics,index}.ts
```

## Surface Matrix

| Resource / Export | Transport | Responsibility |
| --- | --- | --- |
| `prosody.transcribe()` / `prosody.analyze()` / `prosody.ipa()` | `POST /v1/analyze/audio`, `/v1/analyze/phonetics` | Batch transcription, speaker diarization, 80 ms prosody frames, and timed acoustic IPA |
| `prosody.stream` (`LiveSession` / `ProsodyRealtimeStream`) | `WS /v1/stream/realtime` | Low-latency PCM16/Opus streaming with `frame_ack` uplink pacing and typed event parsing |
| `prosody.realtime` | `POST/DELETE /v1/realtime/{sessions,calls}` | Scoped LiveKit room credentials and outbound SIP/telephony call lifecycle |
| `prosody.speakers` | `/v1/speakers/*` | Cross-session speaker directory (`person_id`), biometric release consent, preview→confirm enrollment |
| `prosody.memory` | `/v1/memory/recall` | Recency- and significance-ranked recall of a person's committed acoustic moments |
| `prosody.conversations` / `prosody.sessions` | `/v1/sessions/*` | Stored session transcripts, analyses, and conversation summaries |
| `prosody.calls` (`CallsClient`) | `/v1/calls/*` | Call log listing, per-call event inspection, and audio retrieval |
| `prosody.connectors` | `/v1/connectors/*` | OAuth 2.1 and encrypted API-key MCP connector vault + live handshake probing |
| `prosody.adapters` (`AdaptersClient`) | `/v1/adapters/*` | Plugin/skill/repo adapter provisioning, semantic policy compilation, verification, binding, and invocation |
| `prosody.control` (`ControlClient`) | `/v1/accounts/*` | Multi-tenant accounts, agents, directives, lexicons, dialogue policies, phone numbers, limits |
| `prosody.kpi` | `/v1/kpi/*` | Outcome KPI schemas, adapter fitting, session labels, and predictions |
| `prosody.simulations` & `@prosodyai/sdk/simulate` | `/v1/accounts/*/simulations/*` | Live voice-call profiling (`CallProfiler`), acoustic observer (`ProsodySsmObserver`), and turn/attribution graders |
| `RoomTranscript` & `registerRoomTools()` | LiveKit data topic + RPC | Client-side transcript merging and participant-hosted RPC tool serving (`prosodyai.tools` / `prosodyai.tool.<name>`) |
| `SemanticToolDispatcher` | In-process | Deterministic precondition/monitor/grounding gating for agent tool execution |

## Installation & Configuration

```bash
npm install @prosodyai/sdk
export PROSODY_API_KEY=psk_...
```

```typescript
import { ProsodyClient } from '@prosodyai/sdk';

const prosody = new ProsodyClient({
  apiKey: process.env.PROSODY_API_KEY!,
  baseUrl: 'https://api.prosodyai.app', // optional default
  timeoutMs: 60_000,                    // optional
  retry: { maxAttempts: 3 },            // optional exponential backoff on retryable errors
  headers: { 'X-Trace-Id': traceId },   // optional per-client headers
});
```

Shorthand constructor: `new ProsodyClient('psk_...')`. All async methods accept an optional `AbortSignal`, and streaming sessions support `Symbol.asyncDispose` (`await using`).

## Core Workflows

### 1. Batch Transcription, Prosody & Measurement Series

```typescript
import { ProsodyClient, measurementSeries, voiceFrames } from '@prosodyai/sdk';

const prosody = new ProsodyClient(process.env.PROSODY_API_KEY!);
const result = await prosody.transcribe('./call.wav'); // accepts file path, HTTPS URL, Buffer, or Blob

for (const turn of result.turns) {
  console.log({
    speaker: turn.speaker.label,               // recording-local diarization label
    text: turn.text,
    pitchHz: turn.prosody?.state.intonation.pitch,
    loudnessDbfs: turn.prosody?.state.stress.loudness,
    pitchDeltaSt: turn.prosody?.change?.intonation.pitch,
    loudnessDeltaDb: turn.prosody?.change?.stress.loudness,
  });
}

// Raw frame series (unvoiced or unmeasurable frames carry null and are skipped by measurementSeries)
const raw = await prosody.analyze('./call.wav');
const frames = voiceFrames(raw);
const f0Track = measurementSeries(raw, 'intonation.pitch');
const ipa = await prosody.ipa('./call.wav');   // timed 80 ms phoneme segments
```

Physical units on `turn.prosody.state` and `frame.state`:
- `intonation`: `pitch` (median F0, Hz), `range` (F0 span, semitones), `slope` (contour slope)
- `stress`: `loudness` (dBFS), `peak` (dBFS)
- `rhythm`: `voiced` (0–1), `pause` (0–1), `onset` (phonation onsets/s)
- Voice quality: `tilt` (spectral tilt), `clipping`
- `change`: signed deltas against the speaker's preceding trajectory (`intonation.pitch` in semitones, `stress.loudness` in dB)
- `frame.vad`: dimensional affect (`valence`, `arousal`, `dominance`), `null` on unvoiced frames

### 2. Realtime Streaming (`WS /v1/stream/realtime`)

```typescript
const session = prosody.stream.session({
  encoding: 'pcm16',
  sampleRate: 16_000,
  onUpdate: (current) => render(current.snapshot()),
});

await session.start();
for (const chunk of chunks) {
  session.send(chunk);
  await session.waitForFrame(); // pace replay against server frame_ack
}
await session.stop();
```

Use `ProsodyRealtimeStream` directly when you need raw event callbacks (`transcript_update`, `transcript_revision`, `speaker_update`, `identity_resolved`, `state_delta`, `turn_boundary`, `barge_in`, `entity_span`, `intonation_phrase`, `prominence`, `moment_record`).

### 3. Cross-Session Identity & Memory Recall

`speaker.id` is session-local diarization; durable cross-session identity is `person_id`, created through preview→confirm enrollment:

```typescript
const preview = await prosody.speakers.previewEnrollment('./enroll.wav');
await prosody.speakers.confirmEnrollment(
  './enroll.wav',
  preview.preview_sha256,
  preview.lanes.map((lane) => ({ speaker_id: lane.speaker_id, display_name: nameFor(lane) })),
);

const recall = await prosody.memory.recall.post(personId, 5);
for (const moment of recall.memories) {
  console.log(moment.metadata.at_ms, moment.metadata.significance, moment.metadata.text);
}
```

### 4. Voice Rooms, Outbound Calls, Connectors & Adapters

```typescript
// Web voice room
const room = await prosody.realtime.createSession({ participant_name: 'Caller' });

// Outbound SIP call with a control-plane agent
const call = await prosody.realtime.createCall({
  to_number: '+14155550100',
  agent: { account_id: 'front-desk', agent_id: 'agent_1' },
});
await prosody.realtime.endCall(call.session_id);

// External MCP connector + live handshake verification
await prosody.connectors.putCredential('stripe_live', { api_key: process.env.STRIPE_RESTRICTED_KEY! });
const check = await prosody.connectors.test('stripe_live', { connector_id: 'stripe' });

// Provision & bind a compiled tool adapter
const job = await prosody.adapters.provision({ /* AdapterProvisionRequest */ });
```

### 5. Participant RPC Tools & Semantic Dispatch

Participants in a LiveKit room can expose browser/device-local tools over LiveKit RPC (`prosodyai.tools` manifest and `prosodyai.tool.<name>` handlers) via `registerRoomTools()`, and guard side-effecting tools against semantic preconditions, argument bindings, and monitors with `SemanticToolDispatcher` + `defineSemanticTool()`.

### 6. Simulation Profiling & Grading (`@prosodyai/sdk/simulate`)

```typescript
import { CallProfiler, ProsodySsmObserver, ProsodyReadoutGrader, evaluateTurns } from '@prosodyai/sdk/simulate';
```

Provides reusable turn-completion, word-lag, speaker-attribution, must-hear phrase, and acoustic-readout grading utilities shared by `packages/simulate` and customer evaluation harnesses.

## Error Hierarchy

Every API failure throws a typed subclass of `ProsodyError` with `.status`, `.code`, and `.isRetryable`:
- `AuthenticationError` (401/403)
- `InsufficientCreditsError` (402 — exposes `balanceCents`, `requiredCents`, `billingUrl`)
- `RateLimitError` (429 — exposes `retryAfterMs`)
- `ValidationError` (422 — exposes `details`)
- `TimeoutError` / `ConnectionError` (transport failures)

## Code Generation & Verification

Generated wire contracts stay synchronized with `api/openapi.json` and `api/stream_schema.json`:

```bash
npm run types:control  # regenerate src/types/control.ts from ../../api/openapi.json
npm run types:stream   # regenerate src/types/stream.ts from ../../api/stream_schema.json
npm run typecheck      # tsc --noEmit
npm run build          # clean + tsc -p tsconfig.build.json (dist/)
npm test               # vitest unit suite
npm run test:e2e       # live E2E suite against https://api.prosodyai.app
```

Requires Node.js `>= 20` (CI and release run on Node 26 LTS), ESM-only, `sideEffects: false`, zero runtime dependencies.

## License

MIT. See [LICENSE](./LICENSE).
