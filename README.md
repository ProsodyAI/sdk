<div align="center">

<img src="./logo.png" alt="ProsodyAI" width="120" height="120" />

# @prosodyai/sdk

TypeScript SDK for ProsodyAI.

Acoustic analysis of recorded and live speech: diarized turns, speaker
identity, per-speaker prosody measurements, and memory recall from one client.

[![npm version](https://img.shields.io/npm/v/@prosodyai/sdk?color=cb77df&label=npm)](https://www.npmjs.com/package/@prosodyai/sdk)
[![CI](https://github.com/ProsodyAI/sdk/actions/workflows/ci.yml/badge.svg)](https://github.com/ProsodyAI/sdk/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-3c3c3c?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

</div>

---

ProsodyAI measures the suprasegmental layer of speech: intonation, stress,
rhythm, and voice quality, the prosodic properties that span syllables and
phrases. The quantities are the ones the paralinguistics literature
standardized: F0 on a semitone scale, loudness in dBFS, voicing and pause
ratios, spectral tilt. Every measurement is speaker-relative. The same F0 is
emphatic for one voice and habitual for another, so the baseline is the
reference and the movement is the meaning.

This SDK exposes two transports, named after the API's own prefixes:

| Transport | Method | What it does |
| --- | --- | --- |
| **analyze** | `prosody.transcribe()`, `prosody.analyze()` | REST batch over `POST /v1/analyze/audio` |
| **stream** | `prosody.stream` | WebSocket at `WS /v1/stream/realtime`; you send PCM/Opus, events come back |

Around them sit the resources that outlive one call: `prosody.speakers` for
the speaker directory, biometric release consent, and enrollment; `prosody.memory.recall`
for a saved person's significant moments; `prosody.connectors` for OAuth 2.1 and API-key
MCP integrations; `prosody.kpi` for tenant KPI schemas and adapters; `prosody.sessions`
for stored session records; and `prosody.control` for voice agents, policies, and QA
simulations.

## Features

- **Recorded transcription** with speaker diarization and prosody on by default
- **Realtime analysis** over a single WebSocket, paced by the model's codec frame clock
- **Measurement series**: `voiceFrames` and `measurementSeries` read one quantity across a call
- **Speaker identity** directory and a preview-then-confirm enrollment flow
- **Memory recall** of a saved person's significant moments
- **Voice agents** configured from tool calls, a knowledge base, connectors, roles and a conversational flow
- **Acoustic IPA transcription**: timed phoneme segments read off the audio itself
- **Connectors & Simulations**: OAuth 2.1 / API-key MCP connector management (`prosody.connectors`) and tenant QA simulation decks/runs (`prosody.control`)
- **KPIs & Sessions**: KPI schemas, adapters, session labels/predictions (`prosody.kpi`) and stored session records (`prosody.sessions`)
- **Semantic Tool Dispatch**: `SemanticToolDispatcher` and `defineSemanticTool` over Rust `DynamicState` / `UuidHamt` tool derivations
- **Typed readouts & generated contracts**: OpenAPI (`types:control`) and stream (`types:stream`) codegen, `AbortSignal`, `Symbol.asyncDispose`, and `isRetryable` error hierarchy
- **Strict TypeScript**, zero runtime dependencies, ESM, tree-shakeable (CI and release on Node 26 LTS; `engines.node >= 20`)

## Installation

```bash
npm install @prosodyai/sdk
```

```bash
export PROSODY_API_KEY=psk_...
```

Create organization keys at [prosodyai.app](https://prosodyai.app/login).

## Quick start

### Recorded audio

```typescript
import { ProsodyClient } from '@prosodyai/sdk';

const prosody = new ProsodyClient({
  apiKey: process.env.PROSODY_API_KEY!,
});

const result = await prosody.transcribe('./call.wav');

for (const turn of result.turns) {
  console.log({
    speaker: turn.speaker.label,
    text: turn.text,
    pitch: turn.prosody?.state.intonation.pitch,
    loudness: turn.prosody?.state.stress.loudness,
    pitchChange: turn.prosody?.change?.intonation.pitch,
  });
}
```

`transcribe` accepts a local path, an HTTPS URL, or a Node.js `Buffer`.
Speaker diarization and prosody measurement are enabled by default.

### Realtime WebSocket

```typescript
const session = prosody.stream.session({
  encoding: 'pcm16',
  sampleRate: 16_000,
  onUpdate: (current) => render(current.snapshot()),
});

await session.start();
session.send(pcmChunk);
await session.stop();
```

Pace file replay against the server's frame ack:

```typescript
for (const chunk of chunks) {
  session.send(chunk);
  await session.waitForFrame();
}
```

## Speakers

```typescript
const [speaker] = result.speakers;

speaker.id;                              // stable within this call
speaker.label;                           // diarization label ("Speaker 1")
speaker.talkSeconds;                     // attributed speaking time
speaker.state.intonation.pitch?.median;  // their baseline pitch
speaker.state.stress.loudness?.median;   // their baseline loudness

result.getSpeaker(speaker.id);
result.turnsBySpeaker(speaker);
```

Diarization answers who spoke when: each turn and frame carries the label of
the speaker the model attributed it to. `speaker.id` is recording-local.
Durable cross-session identity is a separate resource. See
[Speaker directory and enrollment](#speaker-directory-and-enrollment).

## What a frame measures

A frame is one measured interval of the call, on the clock of the model's
streaming audio codec. Each frame reports the prosodic layer for one speaker
at one moment, in physical units.

```typescript
turn.prosody.state.intonation.pitch    // median F0, Hz
turn.prosody.state.intonation.range    // F0 span, semitones
turn.prosody.state.intonation.slope    // contour direction: rising or falling
turn.prosody.state.stress.loudness     // loudness, dBFS
turn.prosody.state.stress.peak         // loudest instant, dBFS
turn.prosody.state.rhythm.voiced       // voicing ratio, 0 to 1
turn.prosody.state.rhythm.pause        // pause ratio, 0 to 1
turn.prosody.state.rhythm.onset        // phonation onsets per second
turn.prosody.state.tilt                // voice quality: spectral tilt
turn.prosody.state.clipping           // signal health
```

A field is `null` when the audio did not support the measurement. Pitch is
`null` on an unvoiced frame, because F0 does not exist on unphonated audio.

`turn.prosody.change` carries the signed movement against the speaker's own
preceding audio, the same families and names as `state`:

```typescript
turn.prosody.change?.intonation.pitch   // semitones against baseline
turn.prosody.change?.stress.loudness    // dB against baseline
```

## Frames

`result.frames` lists the measured frames of the call in order. Each frame
is attributed to a speaker and carries its state, its change, and its
emotional-attribute reading:

```typescript
for (const frame of result.frames) {
  frame.speakerId;                 // the speaker this frame was attributed to
  frame.startMs;                   // where it sits on the call clock
  frame.state.intonation.pitch;    // how they sounded
  frame.change?.intonation.pitch;  // how they moved
  frame.vad;                       // valence/arousal/dominance, when available
}
```

`frame.vad` is the dimensional affect reading of the speech emotion
literature: valence (negative to positive), arousal (calm to active), and
dominance (weak to strong). Each component is `null` on an unvoiced frame.

## Measurement series

For the raw batch result, `voiceFrames` returns the measured frames and
`measurementSeries` reads one quantity across the call by its family path,
skipping frames where it was not measurable:

```typescript
import { measurementSeries, voiceFrames } from '@prosodyai/sdk';

const raw = await prosody.analyze('./call.wav');

voiceFrames(raw);                           // measured frames, in order
measurementSeries(raw, 'intonation.pitch'); // [{ start_ms, end_ms, speaker_id, value }, …]
measurementSeries(raw, 'stress.loudness');
```

## Phonetics

`prosody.ipa` transcribes what the audio *sounds like*: IPA symbols with
their timings, read off the acoustic stream itself — no transcript, no
dictionary. One 80ms frame is roughly one phoneme, so "nope" versus "mope"
is decided by the word-initial nasal's spectrum:

```typescript
const result = await prosody.ipa('./nope.wav');

result.ipa;       // "noʊp"
result.segments;  // [{ ipa: 'n', start_s: 0, end_s: 0.16, confidence: 0.91 }, …]
```

Each segment is one symbol's run on the 80ms grid with its mean posterior
confidence. Word boundaries arrive as spaces, so `result.ipa` reads as
spaced words. The head is a CTC classifier on frozen Mimi latents, trained
against silver labels from a wav2vec2 phoneme recognizer; the eval report
(per-phoneme error rate and the nasal confusions) publishes alongside the
model.

## Speaker directory and enrollment

```typescript
const directory = await prosody.speakers.list();
const preview = await prosody.speakers.previewEnrollment('./enroll.wav');

await prosody.speakers.confirmEnrollment(
  './enroll.wav',
  preview.preview_sha256,
  preview.lanes.map((lane) => ({
    speaker_id: lane.speaker_id,
    display_name: nameFor(lane),
  })),
);
```

Enrollment uses a preview-confirm transaction. Preview returns the speakers
detected in the recording; confirm persists the supplied mappings. This is
where durable, cross-session `person_id` identity comes from, distinct from
the recording-local `speaker.id` on a `Transcription`.

## Memory recall

A saved person's significant moments, recency-ranked, each with the measured
facts that selected it:

```typescript
const recall = await prosody.memory.recall.post(personId, 5);

for (const moment of recall.memories) {
  moment.metadata.at_ms;              // onset on its session's clock
  moment.metadata.significance;       // magnitude of the measured state delta
  moment.metadata.text;               // words around the moment
}
```

## Voice agent rooms and phone calls

Open a scoped LiveKit room from your server and hand the credentials to the caller:

```typescript
const session = await prosody.realtime.createSession({
  participant_name: 'Caller',
});

// session.server_url, session.participant_token, session.event_topic
```

Dial an outbound phone call with a configured agent and end it by `session_id`:

```typescript
const call = await prosody.realtime.createCall({
  to_number: '+14155550100',
  agent: { account_id: 'front-desk', agent_id: 'agent_1' },
});

await prosody.realtime.endCall(call.session_id);
```

## Agents

An agent is configuration in an account, written through `prosody.control`.
It is made of its instructions and opening, the tool calls it may make, the
knowledge base it answers from, the connectors it reaches with your own
credential, the roles that decide who each of those exists for, and the flow
of its conversation. Every write is a new version, and a call keeps the
version it started with.

```typescript
import type { AgentConfig } from '@prosodyai/sdk';

const config: AgentConfig = {
  selections: [],
  language: 'en',
  instructions: 'You answer the front desk for Elm Street Dental. Short turns, one question at a time.',
  greeting: 'Say hello, say who you are, and ask how you can help with their appointment.',
  knowledge: [{ title: 'Hours', content: 'Open weekdays 8 to 5. Closed weekends and public holidays.' }],
  roles: [{ name: 'staff', people: [], phoneNumbers: ['+15551234567'] }],
  tools: [
    {
      name: 'book_appointment',
      description: 'Book the slot the caller agreed to, after reading it back.',
      parameters: { type: 'object', properties: { slot: { type: 'string' } }, required: ['slot'] },
      effect: 'TOOL_EFFECT_WRITE',
      http: { url: 'https://example.com/agent-tools', secretRef: 'front-desk', timeoutMs: 8000 },
      roles: [],
    },
  ],
  connectors: [
    {
      connectorId: 'stripe',
      url: '',
      secretRef: 'stripe',
      tools: ['stripe_api_read'],
      limits: [{ tool: 'stripe_api_read', argument: 'stripe_api_operation_id', values: ['GetProducts', 'GetPrices'] }],
      roles: [],
    },
  ],
  policy: {
    initial: 'opening',
    states: [
      {
        name: 'opening',
        goal: 'Find out whether they are booking, moving or cancelling an appointment.',
        tools: [],
        on: { reason_heard: 'booking' },
        when: { reason_heard: 'the caller has said what they need' },
      },
      { name: 'booking', goal: 'Agree a slot and book it.', tools: ['book_appointment'], on: {}, when: {} },
    ],
  },
};

const created = await prosody.control.createAgent('front-desk', { accountId: 'front-desk', displayName: 'Front desk', config }, crypto.randomUUID());
```

- **Tool calls** run at your own https endpoint. `requires` holds one to a
  recognized or verified speaker, and `roles` to speakers holding a role.
- **Knowledge base** passages are given to the agent with its instructions.
- **Connectors** are tool servers reached with the credential in your named
  secret. A connector is read-only unless `effect` grants writing, `tools`
  names what it grants, and `limits` holds a tool's argument to listed values.
- **Roles** are held by the people the listening model resolves and by the
  numbers phone callers are on, never by what a caller says.
- **Flow** stages each have a goal, the tools that exist in them, and the ways
  out: `when` conditions the agent judges, and events the platform reports
  such as `tool.book_appointment.ok`.

An agent never takes card details by voice. To take a payment, grant the
Stripe connector the `PostPaymentLinks` operation and send the buyer the page
it returns.

## Configuration

```typescript
const prosody = new ProsodyClient({
  apiKey: process.env.PROSODY_API_KEY!,
  headers: { 'X-Trace-Id': traceId },
  debug: true,
});
```

`baseUrl`, `timeoutMs`, and `retry` are optional and have sensible defaults. The client also accepts a bare key: `new ProsodyClient('psk_...')`.

## Error handling

```typescript
import {
  ProsodyClient,
  AuthenticationError,
  InsufficientCreditsError,
  RateLimitError,
  ValidationError,
} from '@prosodyai/sdk';

try {
  await prosody.transcribe('./call.wav');
} catch (error) {
  if (error instanceof AuthenticationError) {
    // 401 or 403: key is missing, invalid, or lacks access
  } else if (error instanceof InsufficientCreditsError) {
    // 402: wallet balance cannot cover the charge; enable auto-reload in Billing
    console.error(error.balanceCents, error.requiredCents, error.billingUrl);
  } else if (error instanceof RateLimitError) {
    // 429: back off for error.retryAfterMs
  } else if (error instanceof ValidationError) {
    // 422: inspect error.details
  }
}
```

## Requirements

- Node.js 20 or newer (CI and release run on Node 26 LTS)
- A ProsodyAI API key (`psk_*`)

## Documentation

- [Quickstart](https://prosodyai.app/docs/quickstart)
- [ProsodyClient](https://prosodyai.app/docs/reference)
- [Speaker](https://prosodyai.app/docs/reference/speaker)
- [Prosody](https://prosodyai.app/docs/reference/prosody)
- [LiveSession](https://prosodyai.app/docs/reference/live-session)
- [Live analysis](https://prosodyai.app/docs/live)

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). Run the suite from the package root:

```bash
npm run build      # tsc into dist/
npm run typecheck  # tsc --noEmit
npm test           # vitest unit suite
npm run test:e2e   # live E2E suite against https://api.prosodyai.app
```

## License

MIT. See [LICENSE](./LICENSE).
