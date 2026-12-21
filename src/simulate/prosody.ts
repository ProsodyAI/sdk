import type { SimulationProsodyReadouts } from '../client/control.js';
import {
  ProsodyRealtimeStream,
  type ListeningCapability,
  type RealtimeEncoding,
} from '../realtime/realtime.js';
import type {
  AnalysisResult,
  DirectiveEvent,
  ProsodyEvent,
  TranscriptUpdateEvent,
} from '../types/index.js';
import { percentile, type RecordedTurn, type WordLagStats } from './grade.js';

const BUCKET_MS = 1_000;
const MAX_IPA_PREVIEW_CHARS = 180;
const REALTIME_SAMPLE_RATE = 16_000;
const REALTIME_FRAME_SAMPLES = 1_280; // 80 ms @ 16 kHz

export interface ProsodyIdentityReadouts {
  readonly speakers: readonly string[];
  readonly personIds: readonly string[];
  readonly speakerChanges: number;
  readonly newSpeakers: number;
  readonly identitiesResolved: number;
}

export interface ProsodyTurnReadouts {
  readonly turnBoundaries: number;
  readonly bargeIns: number;
}

export interface ProsodyStateDeltaReadouts {
  readonly count: number;
  readonly maxMagnitude: number | null;
}

export interface ProsodyTimbreReadouts {
  readonly frames: number;
  readonly profileDim: number | null;
  readonly dispersion: number | null;
  readonly maxShift: number | null;
  readonly spectralTiltDbPerOctave: number | null;
  readonly spectralTiltChange: number | null;
  readonly prosodyEmbeddingFrames: number;
  readonly prosodyEmbeddingDispersion: number | null;
}

export interface ProsodyAcousticReadouts {
  readonly frames: number;
  readonly voicedFrames: number;
  readonly f0MedianHz: number | null;
  readonly f0RangeSemitones: number | null;
  readonly f0SlopeSemitonesPerSecond: number | null;
  readonly rmsDbfs: number | null;
  readonly peakDbfs: number | null;
  readonly voicedRatio: number | null;
  readonly pauseRatio: number | null;
  readonly clippingRatio: number | null;
  readonly voiceOnsetRateHz: number | null;
  readonly tempoSps: number | null;
  readonly valence: number | null;
  readonly arousal: number | null;
  readonly dominance: number | null;
  readonly rmsDbChange: number | null;
  readonly f0SemitoneChange: number | null;
  readonly intonationPhrases: number;
  readonly prominenceEvents: number;
  readonly entitySpans: number;
  readonly ipaFrames: number;
  readonly ipaPhonemeCount: number;
  readonly ipaPreview: string | null;
}

export interface ProsodyTurnAcoustics {
  readonly f0MedianHz?: number;
  readonly rmsDbfs?: number;
  readonly spectralTiltDbPerOctave?: number;
  readonly tempoSps?: number;
  readonly valence?: number;
  readonly arousal?: number;
  readonly dominance?: number;
  readonly ipa?: string;
}

export interface ProsodySsmReadouts {
  readonly connected: boolean;
  readonly events: number;
  readonly identity: ProsodyIdentityReadouts;
  readonly turnTaking: ProsodyTurnReadouts;
  readonly stateDelta: ProsodyStateDeltaReadouts;
  readonly timbre: ProsodyTimbreReadouts;
  readonly acoustics: ProsodyAcousticReadouts;
  readonly wordLag: WordLagStats;
  readonly firstWordMs: number | null;
}

export interface ProsodyExpectation {
  readonly requireConnected?: boolean;
  readonly minAcousticFrames?: number;
  readonly minTimbreFrames?: number;
  readonly maxTimbreDispersion?: number;
  readonly maxClippingRatio?: number;
}

export interface ProsodyFrameValues {
  readonly valence?: number | null;
  readonly arousal?: number | null;
  readonly dominance?: number | null;
  readonly f0MedianHz?: number | null;
  readonly f0RangeSemitones?: number | null;
  readonly f0SlopeSemitonesPerSecond?: number | null;
  readonly rmsDbfs?: number | null;
  readonly peakDbfs?: number | null;
  readonly voicedRatio?: number | null;
  readonly pauseRatio?: number | null;
  readonly clippingRatio?: number | null;
  readonly voiceOnsetRateHz?: number | null;
  readonly tempoSyllablesPerSecond?: number | null;
  readonly spectralTiltDbPerOctave?: number | null;
  readonly rmsDbChange?: number | null;
  readonly f0MedianSemitoneChange?: number | null;
  readonly spectralTiltDbPerOctaveChange?: number | null;
}

export interface ProsodyFrameInput {
  readonly callStartMs: number;
  readonly callEndMs: number;
  readonly speakerId?: string | null;
  readonly prosody: ProsodyFrameValues;
  readonly speakerProfile?: readonly number[] | null;
  readonly prosodyEmbedding?: readonly number[] | null;
  readonly ipaTranscript?: string | null;
}

export interface ProsodyTranscriptDeltaInput {
  readonly speakerId?: string | null;
  readonly text: string;
  readonly endMs?: number | null;
  readonly final?: boolean;
  readonly tempoSps?: number | null;
  readonly ipa?: string | null;
}

export type ProsodySemanticEventKind =
  | 'speakerChange'
  | 'newSpeaker'
  | 'identityResolved'
  | 'turnBoundary'
  | 'bargeIn'
  | 'intonationPhrase'
  | 'prominence'
  | 'entitySpan'
  | 'stateDelta';

export interface ProsodySemanticEventInput {
  readonly kind: ProsodySemanticEventKind;
  readonly speakerId?: string | null;
  readonly personId?: string | null;
  readonly magnitude?: number | null;
}

export interface ProsodyObserverOptions {
  readonly apiKey?: string;
  readonly baseUrl?: string;
  readonly sessionId?: string;
  readonly source?: string;
  /** Input PCM16 sample rate passed to `sendAudio`; resampled to 16 kHz for `WS /v1/stream/realtime`. */
  readonly inputSampleRate?: number;
  readonly encoding?: RealtimeEncoding;
  readonly capabilities?: ListeningCapability[];
  /** Whether to track/persist cross-session speaker identity lineages (`track_speaker`). */
  readonly trackSpeaker?: boolean;
  readonly WebSocketImpl?: typeof WebSocket;
  readonly clockNowMs?: () => number;
}

class MeanAcc {
  sum = 0;
  count = 0;

  add(value: number | null | undefined, abs = false): void {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    this.sum += abs ? Math.abs(value) : value;
    this.count += 1;
  }

  mean(digits = 3): number | null {
    return this.count > 0 ? Number((this.sum / this.count).toFixed(digits)) : null;
  }
}

/** O(D) streaming spherical dispersion and max consecutive L2 shift on unit-norm vectors. */
class UnitVectorDispersionAcc {
  #sum: Float64Array | null = null;
  #prev: Float64Array | null = null;
  #dim: number | null = null;
  #count = 0;
  #maxShift: number | null = null;

  get count(): number {
    return this.#count;
  }
  get dim(): number | null {
    return this.#dim;
  }
  get maxShift(): number | null {
    return this.#maxShift === null ? null : Number(this.#maxShift.toFixed(4));
  }

  add(vec: readonly number[] | null | undefined): void {
    if (!vec || vec.length === 0) return;
    let normSq = 0;
    for (let i = 0; i < vec.length; i += 1) {
      const x = vec[i]!;
      if (!Number.isFinite(x)) return;
      normSq += x * x;
    }
    const norm = Math.sqrt(normSq);
    if (norm <= 1e-8) return;

    if (this.#dim === null) {
      this.#dim = vec.length;
      this.#sum = new Float64Array(vec.length);
      this.#prev = new Float64Array(vec.length);
    } else if (vec.length !== this.#dim || this.#sum === null || this.#prev === null) {
      return;
    }

    let shiftSq = 0;
    for (let i = 0; i < vec.length; i += 1) {
      const u = vec[i]! / norm;
      this.#sum[i] = this.#sum[i]! + u;
      if (this.#count > 0) {
        const diff = u - this.#prev[i]!;
        shiftSq += diff * diff;
      }
      this.#prev[i] = u;
    }
    if (this.#count > 0) {
      const shift = Math.sqrt(shiftSq);
      if (this.#maxShift === null || shift > this.#maxShift) this.#maxShift = shift;
    }
    this.#count += 1;
  }

  /** Spherical dispersion `1 - ||(1/N) sum(u_i)||_2` in `[0, 1]`; 0 means identical direction every frame. */
  dispersion(): number | null {
    if (this.#count === 0 || this.#sum === null) return null;
    let meanNormSq = 0;
    for (let i = 0; i < this.#sum.length; i += 1) {
      const m = this.#sum[i]! / this.#count;
      meanNormSq += m * m;
    }
    return Number(Math.max(0, Math.min(1, 1 - Math.sqrt(meanNormSq))).toFixed(4));
  }
}

interface AcousticBucket {
  readonly startMs: number;
  endMs: number;
  readonly f0: MeanAcc;
  readonly rms: MeanAcc;
  readonly tilt: MeanAcc;
  readonly tempo: MeanAcc;
  readonly valence: MeanAcc;
  readonly arousal: MeanAcc;
  readonly dominance: MeanAcc;
  readonly ipa: string[];
}

const makeBucket = (bucketIdx: number, endMs: number): AcousticBucket => ({
  startMs: bucketIdx * BUCKET_MS,
  endMs,
  f0: new MeanAcc(),
  rms: new MeanAcc(),
  tilt: new MeanAcc(),
  tempo: new MeanAcc(),
  valence: new MeanAcc(),
  arousal: new MeanAcc(),
  dominance: new MeanAcc(),
  ipa: [],
});

const finiteNum = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** Linear mono PCM16 resampler so 24/48 kHz voice streams feed 16 kHz `WS /v1/stream/realtime` seamlessly. */
export function resamplePcm16(samples: Int16Array, fromRate: number, toRate: number): Int16Array {
  if (fromRate === toRate || samples.length === 0) return samples;
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(s0 + (s1 - s0) * frac)));
  }
  return out;
}

export function emptyProsodyReadouts(): ProsodySsmReadouts {
  return {
    connected: false,
    events: 0,
    identity: { speakers: [], personIds: [], speakerChanges: 0, newSpeakers: 0, identitiesResolved: 0 },
    turnTaking: { turnBoundaries: 0, bargeIns: 0 },
    stateDelta: { count: 0, maxMagnitude: null },
    timbre: {
      frames: 0,
      profileDim: null,
      dispersion: null,
      maxShift: null,
      spectralTiltDbPerOctave: null,
      spectralTiltChange: null,
      prosodyEmbeddingFrames: 0,
      prosodyEmbeddingDispersion: null,
    },
    acoustics: {
      frames: 0,
      voicedFrames: 0,
      f0MedianHz: null,
      f0RangeSemitones: null,
      f0SlopeSemitonesPerSecond: null,
      rmsDbfs: null,
      peakDbfs: null,
      voicedRatio: null,
      pauseRatio: null,
      clippingRatio: null,
      voiceOnsetRateHz: null,
      tempoSps: null,
      valence: null,
      arousal: null,
      dominance: null,
      rmsDbChange: null,
      f0SemitoneChange: null,
      intonationPhrases: 0,
      prominenceEvents: 0,
      entitySpans: 0,
      ipaFrames: 0,
      ipaPhonemeCount: 0,
      ipaPreview: null,
    },
    wordLag: { p50Ms: undefined, p95Ms: undefined, maxMs: undefined, samples: 0 },
    firstWordMs: null,
  };
}

/**
 * First-class ProsodySSM acoustic, vocal-tract timbre, affect, phonetics, identity,
 * turn-taking, and word-lag observer.
 *
 * Works directly over public `WS /v1/stream/realtime` via `ProsodyRealtimeStream`
 * (`PROSODYAI_API_KEY`), from batch `AnalysisResult`, or from custom frame/event adapters.
 */
export class ProsodySsmObserver {
  readonly #options: ProsodyObserverOptions;
  readonly #speakers = new Set<string>();
  readonly #personIds = new Set<string>();
  readonly #counts: Record<string, number> = {};
  readonly #timbre = new UnitVectorDispersionAcc();
  readonly #prosodyEmbed = new UnitVectorDispersionAcc();
  readonly #f0Median = new MeanAcc();
  readonly #f0Range = new MeanAcc();
  readonly #f0Slope = new MeanAcc();
  readonly #rms = new MeanAcc();
  readonly #peak = new MeanAcc();
  readonly #voicedRatio = new MeanAcc();
  readonly #pauseRatio = new MeanAcc();
  readonly #clippingRatio = new MeanAcc();
  readonly #onsetRate = new MeanAcc();
  readonly #tempo = new MeanAcc();
  readonly #spectralTilt = new MeanAcc();
  readonly #spectralTiltChange = new MeanAcc();
  readonly #rmsChange = new MeanAcc();
  readonly #f0Change = new MeanAcc();
  readonly #valence = new MeanAcc();
  readonly #arousal = new MeanAcc();
  readonly #dominance = new MeanAcc();
  readonly #ipaChunks: string[] = [];
  readonly #buckets = new Map<number, AcousticBucket>();
  readonly #wordLags: number[] = [];
  #firstWordMs: number | null = null;
  #acousticFrames = 0;
  #voicedFrames = 0;
  #ipaFrames = 0;
  #ipaPhonemes = 0;
  #maxDelta: number | null = null;
  #connected = false;
  #startedAtMs = Date.now();
  #clockNowMs: () => number;
  #stream: ProsodyRealtimeStream | null = null;
  #connectPromise: Promise<boolean> | null = null;
  #sessionEndResolve: (() => void) | null = null;
  #pcmStash: Int16Array = new Int16Array(0);
  #pendingPcm: Int16Array[] = [];
  #unsubAudio?: () => void;

  constructor(options: ProsodyObserverOptions = {}) {
    this.#options = options;
    this.#clockNowMs = options.clockNowMs ?? (() => Math.max(0, Date.now() - this.#startedAtMs));
  }

  /** Build a `ProsodySsmObserver` populated from a batch `POST /v1/analyze/audio` result. */
  static fromAnalysis(result: AnalysisResult): ProsodySsmObserver {
    const observer = new ProsodySsmObserver();
    observer.ingestAnalysisResult(result);
    return observer;
  }

  get connected(): boolean {
    return this.#connected;
  }

  setClock(clockNowMs: () => number): void {
    this.#clockNowMs = clockNowMs;
  }

  setConnected(connected: boolean): void {
    this.#connected = connected;
  }

  /** Open a live ProsodySSM analysis stream over `WS /v1/stream/realtime` using `apiKey`. */
  async connect(signal?: AbortSignal): Promise<boolean> {
    if (this.#connectPromise) return this.#connectPromise;
    const apiKey = this.#options.apiKey?.trim();
    if (!apiKey) return false;
    this.#startedAtMs = Date.now();
    const stream = new ProsodyRealtimeStream(
      {
        apiKey,
        baseUrl: this.#options.baseUrl,
        sessionId: this.#options.sessionId,
        encoding: this.#options.encoding ?? 'pcm16',
        sampleRate: REALTIME_SAMPLE_RATE,
        source: this.#options.source ?? 'simulate-sdk',
        capabilities: this.#options.capabilities,
        trackSpeaker: this.#options.trackSpeaker,
        WebSocketImpl: this.#options.WebSocketImpl,
      },
      {
        onConfigAck: () => {
          this.#connected = true;
          this.#flushPendingPcm();
        },
        onDirective: (event) => this.ingestEvent(event),
        onTranscriptUpdate: (event) => this.ingestEvent(event),
        onTranscriptRevision: (event) => this.ingestEvent(event),
        onSpeakerUpdate: (event) => this.ingestEvent(event),
        onIdentityResolved: (event) => this.ingestEvent(event),
        onStateDelta: (event) => this.ingestEvent(event),
        onTurnBoundary: (event) => this.ingestEvent(event),
        onBargeIn: (event) => this.ingestEvent(event),
        onEntitySpan: (event) => this.ingestEvent(event),
        onIntonationPhrase: (event) => this.ingestEvent(event),
        onProminence: (event) => this.ingestEvent(event),
        onSessionEnd: (event) => {
          this.ingestEvent(event);
          this.#sessionEndResolve?.();
        },
        onClose: () => {
          this.#sessionEndResolve?.();
        },
      },
    );
    this.#stream = stream;
    this.#connectPromise = stream
      .connect(signal)
      .then(() => {
        this.#connected = true;
        this.#flushPendingPcm();
        return true;
      })
      .catch(() => {
        this.#connected = false;
        this.#pendingPcm = [];
        return false;
      });
    return this.#connectPromise;
  }

  /** Attach live audio push callback to `WS /v1/stream/realtime` (non-blocking connect + PCM buffering). */
  attachStream(
    subscribePcm: (listener: (pcm: Int16Array, startMs?: number) => void) => () => void,
    inputSampleRate = this.#options.inputSampleRate ?? 24_000,
  ): void {
    void this.connect();
    this.#unsubAudio = subscribePcm((pcm) => {
      this.sendAudio(pcm, inputSampleRate);
    });
  }

  /** Push mono PCM16 samples (automatically resampled to 16 kHz and framed into 80 ms chunks). */
  sendAudio(pcm: Int16Array, inputSampleRate = this.#options.inputSampleRate ?? REALTIME_SAMPLE_RATE): void {
    if (pcm.length === 0) return;
    const pcm16k = resamplePcm16(pcm, inputSampleRate, REALTIME_SAMPLE_RATE);
    if (!this.#connected || !this.#stream || this.#stream.readyState !== WebSocket.OPEN) {
      if (!this.#connected && this.#connectPromise && this.#pendingPcm.length < 256) {
        this.#pendingPcm.push(pcm16k);
      }
      return;
    }
    this.#enqueueAndEmit16k(pcm16k);
  }

  /** End the live stream, wait briefly for final `session_end` / readouts, and close the socket. */
  async close(waitForSessionEndMs = 3_000): Promise<void> {
    this.#unsubAudio?.();
    this.#unsubAudio = undefined;
    const stream = this.#stream;
    if (!stream) return;
    if (this.#connectPromise) {
      await this.#connectPromise.catch(() => false);
    }
    if (this.#connected && stream.readyState === WebSocket.OPEN) {
      if (this.#pcmStash.length > 0) {
        try {
          stream.sendAudio(this.#pcmStash);
        } catch {
          // ignore close race
        }
        this.#pcmStash = new Int16Array(0);
      }
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.#sessionEndResolve = null;
          resolve();
        };
        const timer = setTimeout(done, Math.max(0, waitForSessionEndMs));
        this.#sessionEndResolve = done;
        try {
          stream.end();
        } catch {
          done();
        }
      });
    }
    stream.close();
    this.#stream = null;
  }

  /** Ingest one parsed wire event from `WS /v1/stream/realtime` (`ProsodyRealtimeStream` / `LiveSession`). */
  ingestEvent(event: ProsodyEvent): void {
    this.#bump('events');
    switch (event.type) {
      case 'directive':
        this.#ingestDirective(event);
        break;
      case 'transcript_update':
        this.#ingestTranscriptUpdate(event);
        break;
      case 'transcript_revision':
        for (const seg of event.segments ?? []) {
          this.ingestTranscriptDelta({
            speakerId: seg.speaker_id,
            text: seg.text,
            endMs: seg.end_ms,
            final: seg.is_final !== false,
          });
        }
        break;
      case 'speaker_update': {
        const speakerId = event.speaker_id?.trim();
        const isNew = Boolean(speakerId && speakerId !== 'unknown' && !this.#speakers.has(speakerId));
        if (isNew) {
          this.ingestSemanticEvent({
            kind: 'newSpeaker',
            speakerId,
            personId: event.person_id ?? null,
          });
        }
        if (event.speaker_changed) {
          this.ingestSemanticEvent({
            kind: 'speakerChange',
            speakerId,
            personId: event.person_id ?? null,
          });
        } else {
          if (speakerId && speakerId !== 'unknown') this.#speakers.add(speakerId);
          if (event.person_id?.trim()) this.#personIds.add(event.person_id.trim());
        }
        break;
      }
      case 'identity_resolved':
        this.ingestSemanticEvent({
          kind: 'identityResolved',
          speakerId: event.speaker_id,
          personId: event.person_id,
        });
        break;
      case 'state_delta':
        this.ingestSemanticEvent({ kind: 'stateDelta', magnitude: event.magnitude });
        break;
      case 'turn_boundary':
        this.ingestSemanticEvent({ kind: 'turnBoundary' });
        break;
      case 'barge_in':
        this.ingestSemanticEvent({ kind: 'bargeIn' });
        break;
      case 'entity_span':
        this.ingestSemanticEvent({ kind: 'entitySpan' });
        break;
      case 'intonation_phrase':
        this.ingestSemanticEvent({ kind: 'intonationPhrase' });
        break;
      case 'prominence':
        this.ingestSemanticEvent({ kind: 'prominence' });
        break;
      default:
        break;
    }
  }

  /** Ingest one physical/acoustic ProsodySSM frame sample (transport-agnostic). */
  ingestFrame(frame: ProsodyFrameInput): void {
    const p = frame.prosody;
    this.#acousticFrames += 1;
    if (frame.speakerId && frame.speakerId.trim() && frame.speakerId.trim() !== 'unknown') {
      this.#speakers.add(frame.speakerId.trim());
    }
    const isVoiced =
      (p.voicedRatio !== null && p.voicedRatio !== undefined && p.voicedRatio >= 0.25) ||
      (p.f0MedianHz !== null && p.f0MedianHz !== undefined) ||
      (p.rmsDbfs !== null && p.rmsDbfs !== undefined && p.rmsDbfs > -48);
    if (isVoiced) this.#voicedFrames += 1;

    this.#f0Median.add(p.f0MedianHz);
    this.#f0Range.add(p.f0RangeSemitones);
    this.#f0Slope.add(p.f0SlopeSemitonesPerSecond);
    this.#rms.add(p.rmsDbfs);
    this.#peak.add(p.peakDbfs);
    this.#voicedRatio.add(p.voicedRatio);
    this.#pauseRatio.add(p.pauseRatio);
    this.#clippingRatio.add(p.clippingRatio);
    this.#onsetRate.add(p.voiceOnsetRateHz);
    this.#tempo.add(p.tempoSyllablesPerSecond);
    this.#spectralTilt.add(p.spectralTiltDbPerOctave);
    this.#spectralTiltChange.add(p.spectralTiltDbPerOctaveChange, true);
    this.#rmsChange.add(p.rmsDbChange, true);
    this.#f0Change.add(p.f0MedianSemitoneChange, true);
    this.#valence.add(p.valence);
    this.#arousal.add(p.arousal);
    this.#dominance.add(p.dominance);

    if (isVoiced && frame.speakerProfile) this.#timbre.add(frame.speakerProfile);
    if (isVoiced && frame.prosodyEmbedding) this.#prosodyEmbed.add(frame.prosodyEmbedding);

    if (frame.ipaTranscript) {
      const cleaned = frame.ipaTranscript.trim();
      if (cleaned) {
        this.#ipaFrames += 1;
        this.#ipaPhonemes += cleaned.split(/\s+/).filter(Boolean).length;
        if (this.#ipaChunks.length < 32) this.#ipaChunks.push(cleaned);
      }
    }

    const bucketIdx = Math.floor(Math.max(0, frame.callStartMs) / BUCKET_MS);
    let bucket = this.#buckets.get(bucketIdx);
    if (!bucket) {
      bucket = makeBucket(bucketIdx, Math.round(frame.callEndMs));
      this.#buckets.set(bucketIdx, bucket);
    } else {
      bucket.endMs = Math.max(bucket.endMs, Math.round(frame.callEndMs));
    }
    bucket.f0.add(p.f0MedianHz);
    bucket.rms.add(p.rmsDbfs);
    bucket.tilt.add(p.spectralTiltDbPerOctave);
    bucket.tempo.add(p.tempoSyllablesPerSecond);
    bucket.valence.add(p.valence);
    bucket.arousal.add(p.arousal);
    bucket.dominance.add(p.dominance);
    if (frame.ipaTranscript && bucket.ipa.length < 8) bucket.ipa.push(frame.ipaTranscript.trim());
  }

  /** Ingest one streaming transcript delta for word-lag & tempo/IPA accounting. */
  ingestTranscriptDelta(delta: ProsodyTranscriptDeltaInput): void {
    if (delta.speakerId && delta.speakerId.trim() && delta.speakerId.trim() !== 'unknown') {
      this.#speakers.add(delta.speakerId.trim());
    }
    const text = delta.text.trim();
    if (!text) return;
    const nowCallMs = this.#clockNowMs();
    if (this.#firstWordMs === null) this.#firstWordMs = Math.max(0, Math.round(nowCallMs));
    if (delta.final !== false && typeof delta.endMs === 'number' && Number.isFinite(delta.endMs)) {
      const lag = nowCallMs - delta.endMs;
      if (Number.isFinite(lag)) this.#wordLags.push(Math.max(0, Math.round(lag)));
    }
    if (typeof delta.tempoSps === 'number' && Number.isFinite(delta.tempoSps)) {
      this.#tempo.add(delta.tempoSps);
    }
    if (typeof delta.ipa === 'string' && delta.ipa.trim()) {
      const tokens = delta.ipa.trim().split(/\s+/).filter(Boolean);
      this.#ipaPhonemes += tokens.length;
    }
  }

  /** Ingest one committed identity/turn-taking/state-delta/prosody-grid event. */
  ingestSemanticEvent(event: ProsodySemanticEventInput): void {
    const speakerId = event.speakerId?.trim();
    const personId = event.personId?.trim();
    if (speakerId && speakerId !== 'unknown') this.#speakers.add(speakerId);
    if (personId) this.#personIds.add(personId);
    switch (event.kind) {
      case 'speakerChange':
        this.#bump('speakerChanges');
        break;
      case 'newSpeaker':
        this.#bump('newSpeakers');
        break;
      case 'identityResolved':
        this.#bump('identitiesResolved');
        break;
      case 'turnBoundary':
        this.#bump('turnBoundaries');
        break;
      case 'bargeIn':
        this.#bump('bargeIns');
        break;
      case 'intonationPhrase':
        this.#bump('intonationPhrases');
        break;
      case 'prominence':
        this.#bump('prominenceEvents');
        break;
      case 'entitySpan':
        this.#bump('entitySpans');
        break;
      case 'stateDelta': {
        this.#bump('stateDeltas');
        const mag = typeof event.magnitude === 'number' && Number.isFinite(event.magnitude) ? event.magnitude : 0;
        if (this.#maxDelta === null || mag > this.#maxDelta) this.#maxDelta = Number(mag.toFixed(3));
        break;
      }
    }
  }

  /** Ingest a batch `POST /v1/analyze/audio` `AnalysisResult` into the same readout summary. */
  ingestAnalysisResult(result: AnalysisResult): void {
    this.#connected = true;
    let ingestedTimeline = 0;
    for (const point of result.prosody_timeline ?? []) {
      const v = point.acoustic_state?.values;
      const c = point.acoustic_change?.values;
      if (
        !v &&
        point.valence == null &&
        point.arousal == null &&
        point.dominance == null
      ) {
        continue;
      }
      ingestedTimeline += 1;
      this.#bump('events');
      this.ingestFrame({
        callStartMs: point.start_ms,
        callEndMs: point.end_ms,
        speakerId: point.speaker_id ?? null,
        prosody: {
          valence: finiteNum(point.valence),
          arousal: finiteNum(point.arousal),
          dominance: finiteNum(point.dominance),
          f0MedianHz: finiteNum(v?.f0_median_hz),
          f0RangeSemitones: finiteNum(v?.f0_range_semitones),
          f0SlopeSemitonesPerSecond: finiteNum(v?.f0_slope_semitones_per_second),
          rmsDbfs: finiteNum(v?.rms_dbfs),
          peakDbfs: finiteNum(v?.peak_dbfs),
          voicedRatio: finiteNum(v?.voiced_ratio),
          pauseRatio: finiteNum(v?.pause_ratio),
          clippingRatio: finiteNum(v?.clipping_ratio),
          voiceOnsetRateHz: finiteNum(v?.voice_onset_rate_hz),
          tempoSyllablesPerSecond: finiteNum(v?.tempo_syllables_per_second),
          spectralTiltDbPerOctave: finiteNum(v?.spectral_tilt_db_per_octave),
          rmsDbChange: finiteNum(c?.rms_db_change),
          f0MedianSemitoneChange: finiteNum(c?.f0_median_semitone_change),
          spectralTiltDbPerOctaveChange: finiteNum(c?.spectral_tilt_db_per_octave_change),
        },
      });
    }
    if (ingestedTimeline === 0 && result.prosody?.acoustic_state?.values) {
      const v = result.prosody.acoustic_state.values;
      const c = result.prosody.acoustic_change?.values;
      this.#bump('events');
      this.ingestFrame({
        callStartMs: 0,
        callEndMs: Math.round((result.duration ?? 0) * 1_000),
        speakerId: result.per_speaker?.[0]?.speaker_id ?? null,
        prosody: {
          valence: finiteNum(result.prosody.valence),
          arousal: finiteNum(result.prosody.arousal),
          dominance: finiteNum(result.prosody.dominance),
          f0MedianHz: finiteNum(v.f0_median_hz),
          f0RangeSemitones: finiteNum(v.f0_range_semitones),
          f0SlopeSemitonesPerSecond: finiteNum(v.f0_slope_semitones_per_second),
          rmsDbfs: finiteNum(v.rms_dbfs),
          peakDbfs: finiteNum(v.peak_dbfs),
          voicedRatio: finiteNum(v.voiced_ratio),
          pauseRatio: finiteNum(v.pause_ratio),
          clippingRatio: finiteNum(v.clipping_ratio),
          voiceOnsetRateHz: finiteNum(v.voice_onset_rate_hz),
          tempoSyllablesPerSecond: finiteNum(v.tempo_syllables_per_second),
          spectralTiltDbPerOctave: finiteNum(v.spectral_tilt_db_per_octave),
          rmsDbChange: finiteNum(c?.rms_db_change),
          f0MedianSemitoneChange: finiteNum(c?.f0_median_semitone_change),
          spectralTiltDbPerOctaveChange: finiteNum(c?.spectral_tilt_db_per_octave_change),
        },
      });
    }
    for (const sp of result.per_speaker ?? []) {
      if (sp.speaker_id && sp.speaker_id !== 'unknown') this.#speakers.add(sp.speaker_id);
      if (sp.identity?.person_id) {
        this.#personIds.add(sp.identity.person_id);
        this.#bump('identitiesResolved');
      }
    }
    for (const ev of result.events ?? []) {
      switch (ev.type) {
        case 'turn_boundary':
          this.ingestSemanticEvent({ kind: 'turnBoundary' });
          break;
        case 'barge_in':
          this.ingestSemanticEvent({ kind: 'bargeIn' });
          break;
        case 'state_delta':
          this.ingestSemanticEvent({ kind: 'stateDelta', magnitude: ev.magnitude });
          break;
        case 'entity_span':
          this.ingestSemanticEvent({ kind: 'entitySpan' });
          break;
        case 'intonation_phrase':
          this.ingestSemanticEvent({ kind: 'intonationPhrase' });
          break;
        case 'prominence':
          this.ingestSemanticEvent({ kind: 'prominence' });
          break;
      }
    }
  }

  /** Record one counted event externally (for custom transports such as internal tap adapters). */
  noteEvent(): void {
    this.#bump('events');
  }

  /** Measure ProsodySSM acoustics overlapping `[startMs, endMs]` for one turn. */
  acousticsForWindow(startMs: number, endMs: number): ProsodyTurnAcoustics | undefined {
    if (this.#buckets.size === 0) return undefined;
    const lo = Math.max(0, startMs - 400);
    const hi = Math.max(lo, endMs) + 400;
    const f0 = new MeanAcc();
    const rms = new MeanAcc();
    const tilt = new MeanAcc();
    const tempo = new MeanAcc();
    const valence = new MeanAcc();
    const arousal = new MeanAcc();
    const dominance = new MeanAcc();
    const ipaParts: string[] = [];
    for (const b of this.#buckets.values()) {
      if (b.endMs < lo || b.startMs > hi) continue;
      f0.sum += b.f0.sum;
      f0.count += b.f0.count;
      rms.sum += b.rms.sum;
      rms.count += b.rms.count;
      tilt.sum += b.tilt.sum;
      tilt.count += b.tilt.count;
      tempo.sum += b.tempo.sum;
      tempo.count += b.tempo.count;
      valence.sum += b.valence.sum;
      valence.count += b.valence.count;
      arousal.sum += b.arousal.sum;
      arousal.count += b.arousal.count;
      dominance.sum += b.dominance.sum;
      dominance.count += b.dominance.count;
      if (ipaParts.length < 6 && b.ipa.length > 0) ipaParts.push(...b.ipa.slice(0, 6 - ipaParts.length));
    }
    const out: Record<string, number | string> = {};
    const mF0 = f0.mean(1);
    if (mF0 !== null) out.f0MedianHz = mF0;
    const mRms = rms.mean(1);
    if (mRms !== null) out.rmsDbfs = mRms;
    const mTilt = tilt.mean(2);
    if (mTilt !== null) out.spectralTiltDbPerOctave = mTilt;
    const mTempo = tempo.mean(2);
    if (mTempo !== null) out.tempoSps = mTempo;
    const mVal = valence.mean(3);
    if (mVal !== null) out.valence = mVal;
    const mAro = arousal.mean(3);
    if (mAro !== null) out.arousal = mAro;
    const mDom = dominance.mean(3);
    if (mDom !== null) out.dominance = mDom;
    if (ipaParts.length > 0) out.ipa = ipaParts.join(' ').slice(0, 96);
    return Object.keys(out).length > 0 ? (out as ProsodyTurnAcoustics) : undefined;
  }

  /** Attach ProsodySSM acoustic/timbre readouts to every turn matching `targetRole`. */
  annotateTurns<TRole extends string>(
    turns: readonly RecordedTurn<TRole>[],
    targetRole: TRole,
  ): readonly (RecordedTurn<TRole> & { readonly acoustics?: ProsodyTurnAcoustics })[] {
    return turns.map((turn, idx) => {
      if (turn.role !== targetRole) return turn;
      const nextAt = turns[idx + 1]?.atMs ?? turn.atMs + 2_000;
      const acoustics = this.acousticsForWindow(
        turn.atMs,
        Math.min(turn.atMs + 4_000, Math.max(turn.atMs + 500, nextAt)),
      );
      return acoustics ? { ...turn, acoustics } : turn;
    });
  }

  snapshot(): ProsodySsmReadouts {
    const n = (k: string) => this.#counts[k] ?? 0;
    const ipaPreview =
      this.#ipaChunks.length > 0
        ? this.#ipaChunks.join(' ').replace(/\s+/g, ' ').trim().slice(0, MAX_IPA_PREVIEW_CHARS)
        : null;
    return {
      connected: this.#connected,
      events: n('events'),
      identity: {
        speakers: [...this.#speakers].sort(),
        personIds: [...this.#personIds].sort(),
        speakerChanges: n('speakerChanges'),
        newSpeakers: n('newSpeakers'),
        identitiesResolved: n('identitiesResolved'),
      },
      turnTaking: { turnBoundaries: n('turnBoundaries'), bargeIns: n('bargeIns') },
      stateDelta: { count: n('stateDeltas'), maxMagnitude: this.#maxDelta },
      timbre: {
        frames: this.#timbre.count,
        profileDim: this.#timbre.dim,
        dispersion: this.#timbre.dispersion(),
        maxShift: this.#timbre.maxShift,
        spectralTiltDbPerOctave: this.#spectralTilt.mean(2),
        spectralTiltChange: this.#spectralTiltChange.mean(2),
        prosodyEmbeddingFrames: this.#prosodyEmbed.count,
        prosodyEmbeddingDispersion: this.#prosodyEmbed.dispersion(),
      },
      acoustics: {
        frames: this.#acousticFrames,
        voicedFrames: this.#voicedFrames,
        f0MedianHz: this.#f0Median.mean(2),
        f0RangeSemitones: this.#f0Range.mean(2),
        f0SlopeSemitonesPerSecond: this.#f0Slope.mean(2),
        rmsDbfs: this.#rms.mean(2),
        peakDbfs: this.#peak.mean(2),
        voicedRatio: this.#voicedRatio.mean(3),
        pauseRatio: this.#pauseRatio.mean(3),
        clippingRatio: this.#clippingRatio.mean(4),
        voiceOnsetRateHz: this.#onsetRate.mean(3),
        tempoSps: this.#tempo.mean(2),
        valence: this.#valence.mean(3),
        arousal: this.#arousal.mean(3),
        dominance: this.#dominance.mean(3),
        rmsDbChange: this.#rmsChange.mean(2),
        f0SemitoneChange: this.#f0Change.mean(2),
        intonationPhrases: n('intonationPhrases'),
        prominenceEvents: n('prominenceEvents'),
        entitySpans: n('entitySpans'),
        ipaFrames: this.#ipaFrames,
        ipaPhonemeCount: this.#ipaPhonemes,
        ipaPreview,
      },
      wordLag: {
        p50Ms: percentile(this.#wordLags, 50),
        p95Ms: percentile(this.#wordLags, 95),
        maxMs: this.#wordLags.length ? Math.round(Math.max(...this.#wordLags)) : undefined,
        samples: this.#wordLags.length,
      },
      firstWordMs: this.#firstWordMs,
    };
  }

  #bump(key: string): void {
    this.#counts[key] = (this.#counts[key] ?? 0) + 1;
  }

  #ingestDirective(event: DirectiveEvent): void {
    const v = event.acoustic_state?.values;
    const c = event.acoustic_change?.values;
    const ts = Math.max(0, Math.round(event.timestamp_ms ?? 0));
    this.ingestFrame({
      callStartMs: ts,
      callEndMs: ts + 80,
      speakerId: event.speaker_id,
      prosody: {
        valence: finiteNum(event.valence ?? event.prosody?.valence),
        arousal: finiteNum(event.arousal ?? event.prosody?.arousal),
        dominance: finiteNum(event.dominance ?? event.prosody?.dominance),
        f0MedianHz: finiteNum(v?.f0_median_hz),
        f0RangeSemitones: finiteNum(v?.f0_range_semitones),
        f0SlopeSemitonesPerSecond: finiteNum(v?.f0_slope_semitones_per_second),
        rmsDbfs: finiteNum(v?.rms_dbfs),
        peakDbfs: finiteNum(v?.peak_dbfs),
        voicedRatio: finiteNum(v?.voiced_ratio),
        pauseRatio: finiteNum(v?.pause_ratio),
        clippingRatio: finiteNum(v?.clipping_ratio),
        voiceOnsetRateHz: finiteNum(v?.voice_onset_rate_hz),
        tempoSyllablesPerSecond: finiteNum(v?.tempo_syllables_per_second),
        spectralTiltDbPerOctave: finiteNum(v?.spectral_tilt_db_per_octave),
        rmsDbChange: finiteNum(c?.rms_db_change),
        f0MedianSemitoneChange: finiteNum(c?.f0_median_semitone_change),
        spectralTiltDbPerOctaveChange: finiteNum(c?.spectral_tilt_db_per_octave_change),
      },
      speakerProfile: event.speaker_profile ?? null,
      prosodyEmbedding: event.prosody_vector ?? null,
      ipaTranscript: event.ipa_transcript || null,
    });
    if (event.speaker_changed) {
      this.#bump('speakerChanges');
    }
  }

  #ingestTranscriptUpdate(event: TranscriptUpdateEvent): void {
    const segs = event.segments ?? [];
    if (segs.length > 0) {
      for (const seg of segs) {
        this.ingestTranscriptDelta({
          speakerId: seg.speaker_id,
          text: seg.text,
          endMs: seg.end_ms,
          final: seg.is_final !== false && event.is_final !== false,
        });
      }
      return;
    }
    for (const w of event.words ?? []) {
      if (!w.word) continue;
      this.ingestTranscriptDelta({
        speakerId: w.speaker_id ?? null,
        text: w.word,
        endMs: w.end_ms ?? event.end_ms,
        final: event.is_final !== false,
      });
    }
  }

  #flushPendingPcm(): void {
    if (!this.#connected || !this.#stream || this.#stream.readyState !== WebSocket.OPEN) return;
    const queued = this.#pendingPcm;
    this.#pendingPcm = [];
    for (const chunk of queued) {
      this.#enqueueAndEmit16k(chunk);
    }
  }

  #enqueueAndEmit16k(chunk: Int16Array): void {
    if (!this.#connected || !this.#stream || this.#stream.readyState !== WebSocket.OPEN) return;
    const merged = new Int16Array(this.#pcmStash.length + chunk.length);
    merged.set(this.#pcmStash, 0);
    merged.set(chunk, this.#pcmStash.length);
    let offset = 0;
    while (offset + REALTIME_FRAME_SAMPLES <= merged.length) {
      const frame = merged.slice(offset, offset + REALTIME_FRAME_SAMPLES);
      try {
        this.#stream.sendAudio(frame);
      } catch {
        break;
      }
      offset += REALTIME_FRAME_SAMPLES;
    }
    this.#pcmStash = merged.slice(offset);
  }
}

/** Deterministic grader enforcing ProsodySSM acoustic & vocal-tract timbre readout contracts. */
export class ProsodyReadoutGrader {
  evaluate(
    expectation: ProsodyExpectation | undefined,
    prosody: ProsodySsmReadouts | undefined,
  ): string[] {
    if (!expectation) return [];
    if (!prosody) {
      return expectation.requireConnected ? ['ProsodySSM listening tap produced no readouts'] : [];
    }
    const failures: string[] = [];
    if (expectation.requireConnected && !prosody.connected) {
      failures.push('ProsodySSM listening tap did not connect during the call');
    }
    if (
      expectation.minAcousticFrames !== undefined &&
      prosody.acoustics.frames < expectation.minAcousticFrames
    ) {
      failures.push(
        `ProsodySSM produced ${prosody.acoustics.frames} acoustic readout frames; scenario requires at least ${expectation.minAcousticFrames}`,
      );
    }
    if (
      expectation.minTimbreFrames !== undefined &&
      prosody.timbre.frames < expectation.minTimbreFrames
    ) {
      failures.push(
        `ProsodySSM produced ${prosody.timbre.frames} vocal-tract timbre frames; scenario requires at least ${expectation.minTimbreFrames}`,
      );
    }
    if (
      expectation.maxTimbreDispersion !== undefined &&
      prosody.timbre.dispersion !== null &&
      prosody.timbre.dispersion > expectation.maxTimbreDispersion
    ) {
      failures.push(
        `ProsodySSM timbre dispersion ${prosody.timbre.dispersion} exceeded limit ${expectation.maxTimbreDispersion}`,
      );
    }
    if (
      expectation.maxClippingRatio !== undefined &&
      prosody.acoustics.clippingRatio !== null &&
      prosody.acoustics.clippingRatio > expectation.maxClippingRatio
    ) {
      failures.push(
        `ProsodySSM clipping ratio ${prosody.acoustics.clippingRatio} exceeded limit ${expectation.maxClippingRatio}`,
      );
    }
    return failures;
  }
}

/** Convert camelCase `ProsodySsmReadouts` to the canonical snake_case `SimulationProsodyReadouts` API wire shape. */
export function serializeProsodyReadouts(
  prosody: ProsodySsmReadouts | undefined,
): SimulationProsodyReadouts | null {
  if (!prosody) return null;
  return {
    connected: prosody.connected,
    speakers: [...prosody.identity.speakers],
    person_ids: [...prosody.identity.personIds],
    speaker_changes: prosody.identity.speakerChanges,
    new_speakers: prosody.identity.newSpeakers,
    identities_resolved: prosody.identity.identitiesResolved,
    turn_boundaries: prosody.turnTaking.turnBoundaries,
    barge_ins: prosody.turnTaking.bargeIns,
    state_deltas: prosody.stateDelta.count,
    max_state_delta_magnitude: prosody.stateDelta.maxMagnitude,
    events: prosody.events,
    timbre: {
      frames: prosody.timbre.frames,
      profile_dim: prosody.timbre.profileDim,
      dispersion: prosody.timbre.dispersion,
      max_shift: prosody.timbre.maxShift,
      spectral_tilt_db_per_octave: prosody.timbre.spectralTiltDbPerOctave,
      spectral_tilt_change: prosody.timbre.spectralTiltChange,
      prosody_embedding_frames: prosody.timbre.prosodyEmbeddingFrames,
      prosody_embedding_dispersion: prosody.timbre.prosodyEmbeddingDispersion,
    },
    acoustics: {
      frames: prosody.acoustics.frames,
      voiced_frames: prosody.acoustics.voicedFrames,
      f0_median_hz: prosody.acoustics.f0MedianHz,
      f0_range_semitones: prosody.acoustics.f0RangeSemitones,
      f0_slope_semitones_per_second: prosody.acoustics.f0SlopeSemitonesPerSecond,
      rms_dbfs: prosody.acoustics.rmsDbfs,
      peak_dbfs: prosody.acoustics.peakDbfs,
      voiced_ratio: prosody.acoustics.voicedRatio,
      pause_ratio: prosody.acoustics.pauseRatio,
      clipping_ratio: prosody.acoustics.clippingRatio,
      voice_onset_rate_hz: prosody.acoustics.voiceOnsetRateHz,
      tempo_sps: prosody.acoustics.tempoSps,
      valence: prosody.acoustics.valence,
      arousal: prosody.acoustics.arousal,
      dominance: prosody.acoustics.dominance,
      rms_db_change: prosody.acoustics.rmsDbChange,
      f0_semitone_change: prosody.acoustics.f0SemitoneChange,
      intonation_phrases: prosody.acoustics.intonationPhrases,
      prominence_events: prosody.acoustics.prominenceEvents,
      entity_spans: prosody.acoustics.entitySpans,
      ipa_frames: prosody.acoustics.ipaFrames,
      ipa_phoneme_count: prosody.acoustics.ipaPhonemeCount,
      ipa_preview: prosody.acoustics.ipaPreview,
    },
  };
}

/** Render compact factual ProsodySSM timbre & acoustic readout context for an LLM judge. */
export function formatProsodyForJudge(prosody: ProsodySsmReadouts | undefined): string {
  if (!prosody || !prosody.connected) return '';
  const a = prosody.acoustics;
  const t = prosody.timbre;
  const parts: string[] = [
    `connected=true`,
    `acoustic_frames=${a.voicedFrames}/${a.frames}`,
    `timbre_frames=${t.frames}${t.profileDim ? ` (${t.profileDim}-d)` : ''}`,
  ];
  if (t.dispersion !== null) parts.push(`timbre_dispersion=${t.dispersion}`);
  if (t.maxShift !== null) parts.push(`timbre_max_shift=${t.maxShift}`);
  if (t.spectralTiltDbPerOctave !== null) parts.push(`spectral_tilt=${t.spectralTiltDbPerOctave}dB/oct`);
  if (a.f0MedianHz !== null) parts.push(`f0_median=${a.f0MedianHz}Hz`);
  if (a.rmsDbfs !== null) parts.push(`rms=${a.rmsDbfs}dBFS`);
  if (a.tempoSps !== null) parts.push(`tempo=${a.tempoSps}syl/s`);
  if (a.voicedRatio !== null) parts.push(`voiced_ratio=${a.voicedRatio}`);
  if (a.valence !== null || a.arousal !== null || a.dominance !== null) {
    parts.push(`vad=(${a.valence ?? 'n/a'}, ${a.arousal ?? 'n/a'}, ${a.dominance ?? 'n/a'})`);
  }
  parts.push(`turn_boundaries=${prosody.turnTaking.turnBoundaries}`);
  parts.push(`barge_ins=${prosody.turnTaking.bargeIns}`);
  if (prosody.stateDelta.count > 0) {
    parts.push(`state_deltas=${prosody.stateDelta.count} (max=${prosody.stateDelta.maxMagnitude ?? 'n/a'})`);
  }
  if (prosody.wordLag.p50Ms !== undefined) {
    parts.push(`word_lag_p50=${prosody.wordLag.p50Ms}ms word_lag_p95=${prosody.wordLag.p95Ms ?? 'n/a'}ms`);
  }
  if (a.ipaPreview) {
    parts.push(`ipa_preview="${a.ipaPreview}"`);
  }
  return `ProsodySSM Acoustic & Timbre Readouts (agent voice): ${parts.join(', ')}`;
}
