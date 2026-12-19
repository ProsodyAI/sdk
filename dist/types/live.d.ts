import type { AcousticChange, AcousticState } from './acoustic.js';
import type { ProsodyTimelinePoint } from './analysis.js';
import type { DiarizationSegment, PerSpeakerAnalysis, SessionTranscript, SpeakerProfile } from './diarization.js';
import type { ConfigAck, FrameAck, IdentityResolved, MomentRecord as StreamMomentRecord, RecalledMoment, SynthesisReferenceConsentAck, SynthesisReferenceQuality, SynthesisReferenceStatus, VoiceProfileUpdateAck } from './stream.js';
export type { RecalledMoment, SynthesisReferenceQuality, };
/** Reply sent once after the client's `config` frame on `WS /v1/stream/realtime`. */
export type ConfigAckEvent = ConfigAck & {
    type: 'config_ack';
};
/** Model tick without a directive payload; carries the audio clock. */
export type FrameAckEvent = FrameAck & {
    type: 'frame_ack';
};
export interface ProsodyEmbedding {
    log_mel_means?: number[];
    mel_contour?: number[];
    n_mels?: number;
    n_frames?: number;
    f0_contour?: number[];
    energy_contour?: number[];
    f0_mean?: number;
    f0_std?: number;
    energy_mean?: number;
    energy_std?: number;
}
export type ProsodyEventType = 'directive' | 'transcript_update' | 'transcript_revision' | 'speaker_update' | 'speaker_verdict' | 'speaker_profiles' | 'identity_resolved' | 'state_delta' | 'moment_record' | 'turn_boundary' | 'barge_in' | 'entity_span' | 'intonation_phrase' | 'prominence' | 'synthesis_reference_status' | 'synthesis_reference.consent_ack' | 'voice_profile_update_ack' | 'session_end' | 'warning' | 'error';
/** Live analysis event. Optional `generation`/`seq` let clients drop stale packets. */
export interface ProsodyEventEnvelope<T extends ProsodyEventType> {
    session_id: string;
    generation?: number;
    seq?: number;
    type: T;
}
/** The three affect dimensions as a nested block (stream `Prosody`). */
export interface AffectReading {
    /** Valence reading. Null on an unvoiced frame. */
    valence: number | null;
    /** Arousal reading. Null on an unvoiced frame. */
    arousal: number | null;
    /** Dominance reading. Null on an unvoiced frame. */
    dominance: number | null;
}
/** Matches api/models/stream_events.py Directive, the live product event. */
export interface DirectiveEvent extends ProsodyEventEnvelope<'directive'> {
    acoustic_state?: AcousticState | null;
    acoustic_change?: AcousticChange | null;
    prosody: AffectReading;
    /** Valence reading. Null on an unvoiced frame. */
    valence: number | null;
    /** Arousal reading. Null on an unvoiced frame. */
    arousal: number | null;
    /** Dominance reading. Null on an unvoiced frame. */
    dominance: number | null;
    timings_ms: Record<string, number>;
    text: string;
    frames_processed: number;
    timestamp_ms: number;
    speaker_id: string;
    speaker_changed: boolean;
    num_speakers: number;
    diar_segments: DiarizationSegment[];
    is_agent?: boolean;
    phonemes: string[];
    ipa_transcript: string;
    /** Acoustic contour data for spectrogram rendering. */
    prosody_embedding: ProsodyEmbedding | null;
    /** L2-normalized vocal-tract timbre vector from ProsodySSM on this frame. */
    speaker_profile?: number[] | null;
    /** Pooled ProsodySSM state embedding vector for streaming dispersion / moment geometry. */
    prosody_vector?: number[] | null;
}
/** Segments sharing a `result_id` replace the prior interim; `is_final: true` commits it. */
export interface TranscriptUpdateSegment {
    start_ms: number;
    end_ms: number;
    /** CTC-proven partial acoustic support, independent of display timestamps. Both fields must be present together. */
    acoustic_support_start_ms?: number;
    acoustic_support_end_ms?: number;
    speaker_id: string;
    /** Pending raw source, when the producer can identify one before membership settles. */
    source_speaker_id?: string;
    speaker_authority?: 'unverified';
    text: string;
    /** Causal 50 Hz acoustic IPA for this word when emitted by the model. */
    ipa?: string;
    provider: string;
    result_id: string;
    is_final: boolean;
}
/** One lane-attributed word with session-absolute times (stream `TranscriptWord`). */
export interface TranscriptWord {
    word?: string | null;
    start_ms?: number | null;
    end_ms?: number | null;
    speaker_id?: string | null;
}
export interface TranscriptUpdateEvent extends ProsodyEventEnvelope<'transcript_update'> {
    provider: string;
    streaming: boolean;
    result_id: string;
    start_ms: number;
    end_ms: number;
    is_final: boolean;
    speech_final: boolean;
    segments: TranscriptUpdateSegment[];
    words?: TranscriptWord[];
}
/**
 * The settled words for one closed span of audio. The second pass
 * re-decoded `[start_ms, end_ms)` as one contiguous utterance; `segments`
 * are its words, all final. Drop the transcript results whose midpoint
 * falls inside the span and keep these in their place.
 */
export interface TranscriptRevisionEvent extends ProsodyEventEnvelope<'transcript_revision'> {
    provider: string;
    streaming: boolean;
    result_id: string;
    start_ms: number;
    end_ms: number;
    is_final: boolean;
    speech_final: boolean;
    origin?: string | null;
    authority_id?: string | null;
    source_uri?: string | null;
    content_sha256?: string | null;
    record_version?: string | null;
    rung?: number | null;
    peg_id?: string | null;
    target_id?: string | null;
    authority?: string | null;
    raw_text?: string | null;
    raw_ipa?: string | null;
    canonical_ipa?: string | null;
    evidence_quote?: string | null;
    support_ids?: string[] | null;
    segments: TranscriptUpdateSegment[];
}
/** Committed identity-lane attribution for one live interval. */
export interface SpeakerUpdateEvent extends ProsodyEventEnvelope<'speaker_update'> {
    start_ms: number;
    end_ms: number;
    speaker_id: string;
    /** Durable person identity when the model has resolved this lane. */
    person_id?: string | null;
    /** Label on the matched person when the org has one stored. */
    display_name?: string | null;
    dominant_speaker_id?: string | null;
    speaker_changed: boolean;
    num_speakers: number;
    backend?: string | null;
    is_agent: boolean;
}
/** Exact source-backed speaker decision for one audio interval. */
export interface SpeakerVerdictEvent extends ProsodyEventEnvelope<'speaker_verdict'> {
    start_ms: number;
    end_ms: number;
    source_speaker_id: string;
    speaker_id: string;
    authority: 'verified' | 'held';
}
/** Rolling speaker lanes with identity attached; re-emitted as a stored person resolves. */
export interface SpeakerProfilesEvent extends ProsodyEventEnvelope<'speaker_profiles'> {
    profiles: SpeakerProfile[];
    timestamp_ms?: number | null;
}
/** Committed person resolution, with the person's recalled δ_t moments attached. */
export type IdentityResolvedEvent = Omit<IdentityResolved, 'type'> & {
    type: 'identity_resolved';
    peg_id?: string | null;
    rung?: number | null;
    generation?: number;
    seq?: number;
};
/**
 * The lane's state moved decisively against its own baseline. `frame_ms` is
 * retrodictive to the excursion's onset; `commit_ms` is where the decision landed.
 */
export interface StateDeltaEvent extends ProsodyEventEnvelope<'state_delta'> {
    frame_ms: number;
    commit_ms: number;
    duration_ms: number;
    magnitude: number;
    resolved: boolean;
}
/** One committed turn joined to the state movement over its span. */
export type MomentRecordEvent = Omit<StreamMomentRecord, 'type'> & {
    type: 'moment_record';
    generation?: number;
    seq?: number;
};
/** The model committed the floor passing between voices. */
export interface TurnBoundaryEvent extends ProsodyEventEnvelope<'turn_boundary'> {
    frame_ms: number;
    commit_ms: number;
}
/** A second voice entered against held speech. Emitted at commit and when the overlap ends. */
export interface BargeInEvent extends ProsodyEventEnvelope<'barge_in'> {
    frame_ms: number;
    commit_ms: number;
    duration_ms: number;
    resolved: boolean;
}
/** ProsodySSM's entity_span_head committed a spoken entity span. */
export interface LiveEntitySpanEvent extends ProsodyEventEnvelope<'entity_span'> {
    frame_ms: number;
    commit_ms: number;
    duration_ms: number;
    kind: string;
}
/** ProsodySSM's prosody_grid_head committed a phrase-final tune. */
export interface LiveIntonationPhraseEvent extends ProsodyEventEnvelope<'intonation_phrase'> {
    frame_ms: number;
    commit_ms: number;
    duration_ms: number;
    terminal: string;
    glide_st: number;
}
/** ProsodySSM's prosody_grid_head committed a stressed/emphasized span. */
export interface LiveProminenceEvent extends ProsodyEventEnvelope<'prominence'> {
    frame_ms: number;
    commit_ms: number;
    duration_ms: number;
}
/** Voice-reference capture progress for one speaker, and its consent state. */
export type SynthesisReferenceStatusEvent = Omit<SynthesisReferenceStatus, 'type'> & {
    type: 'synthesis_reference_status';
    generation?: number;
    seq?: number;
};
export type SynthesisReferenceConsentAckEvent = Omit<SynthesisReferenceConsentAck, 'type'> & {
    type: 'synthesis_reference.consent_ack';
    generation?: number;
    seq?: number;
};
export type VoiceProfileUpdateAckEvent = Omit<VoiceProfileUpdateAck, 'type'> & {
    type: 'voice_profile_update_ack';
    generation?: number;
    seq?: number;
};
export interface SessionDiagnostic {
    bytes_received?: number;
    chunks_received?: number;
    frames_received?: number;
    audio_silent?: boolean;
    /** Enrolled voice profiles predate the serving checkpoint; none resolve until re-enrollment. */
    known_speaker_space_mismatch?: boolean;
}
export interface SessionEndEvent extends ProsodyEventEnvelope<'session_end'> {
    frames_processed: number;
    transcript: SessionTranscript;
    prosody_timeline?: ProsodyTimelinePoint[] | null;
    per_speaker?: PerSpeakerAnalysis[] | null;
    synthesis_references?: SynthesisReferenceStatusEvent[];
    diagnostic?: SessionDiagnostic;
}
export interface WarningEvent extends ProsodyEventEnvelope<'warning'> {
    code: string;
    message: string;
    diagnostic?: Partial<SessionDiagnostic>;
}
export interface ServerErrorEvent extends ProsodyEventEnvelope<'error'> {
    code?: string;
    message: string;
}
export type ProsodyEvent = DirectiveEvent | TranscriptUpdateEvent | TranscriptRevisionEvent | SpeakerUpdateEvent | SpeakerVerdictEvent | SpeakerProfilesEvent | IdentityResolvedEvent | StateDeltaEvent | MomentRecordEvent | TurnBoundaryEvent | BargeInEvent | LiveEntitySpanEvent | LiveIntonationPhraseEvent | LiveProminenceEvent | SynthesisReferenceStatusEvent | SynthesisReferenceConsentAckEvent | VoiceProfileUpdateAckEvent | SessionEndEvent | WarningEvent | ServerErrorEvent;
