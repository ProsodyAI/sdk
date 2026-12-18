/** Generated from api/stream_schema.json. Do not edit. */
export type Event = ConfigAck | Directive | FrameAck | TranscriptUpdate | TranscriptRevision | SpeakerUpdate | SpeakerProfiles | IdentityResolved | StateDelta | MomentRecord | TurnBoundary | BargeIn | EntitySpan | IntonationPhrase | Prominence | SynthesisReferenceStatus | SessionEnd | VoiceProfileUpdateAck | SynthesisReferenceConsentAck | StreamWarning | StreamError | Keepalive | Pong;
export type Channels = number;
export type Container = string | null;
export type Encoding = string;
export type MaxSpeakers = number | null;
export type SourceOffsetMs = number | null;
export type Capabilities = ListeningCapability[] | null;
/**
 * What a live session asks the listening side to do with its audio.
 *
 * A session that names none gets all of them. One that leaves
 * ``acoustic_state`` out is never encoded or stepped through the
 * recurrence: it costs only the capabilities it named.
 */
export type ListeningCapability = "transcription" | "diarization" | "acoustic_state";
export type Encoder = {
    [k: string]: unknown;
} | null;
export type SessionId = string | null;
export type Source = string;
export type Type = "config_ack";
export type Vertical = string | null;
export type FeatureVersion = string | null;
export type Kind = string | null;
export type Reference = string | null;
export type F0MedianSemitoneChange = number | null;
export type F0RangeSemitoneChange = number | null;
export type F0SlopeSemitonesPerSecondChange = number | null;
export type PauseRatioChange = number | null;
export type PeakDbChange = number | null;
export type RmsDbChange = number | null;
export type SpectralTiltDbPerOctaveChange = number | null;
export type VoiceOnsetRateHzChange = number | null;
export type VoicedRatioChange = number | null;
export type F0Hz = (number | null)[];
export type FrameRateHz = number | null;
export type RmsDbfs = number[];
export type SpectralTiltDbPerOctave = (number | null)[];
export type F0Available = boolean;
export type F0RangeAvailable = boolean;
export type F0SlopeAvailable = boolean;
export type SpectralTiltAvailable = boolean;
export type VoicedMask = boolean[];
export type ClippingRatio = number | null;
export type F0MedianHz = number | null;
export type F0RangeSemitones = number | null;
export type F0SlopeSemitonesPerSecond = number | null;
export type PauseRatio = number | null;
export type PeakDbfs = number | null;
export type RmsDbfs1 = number | null;
export type SpectralTiltDbPerOctave1 = number | null;
export type TempoSyllablesPerSecond = number | null;
export type VoiceOnsetRateHz = number | null;
export type VoicedRatio = number | null;
export type Arousal = number | null;
export type EndMs = number | null;
export type Speaker = string | null;
export type StartMs = number | null;
export type DiarSegments = DiarSegment[];
export type Dominance = number | null;
export type FramesProcessed = number;
export type IpaTranscript = string;
export type IsAgent = boolean;
export type NumSpeakers = number;
export type Phonemes = unknown[];
export type Arousal1 = number | null;
export type Dominance1 = number | null;
export type Valence = number | null;
export type EnergyContour = number[] | null;
export type EnergyMean = number | null;
export type EnergyStd = number | null;
export type F0Contour = number[] | null;
export type F0Mean = number | null;
export type F0Std = number | null;
export type LogMelMeans = number[] | null;
export type MelContour = number[] | null;
export type NFrames = number | null;
export type NMels = number | null;
export type ProsodyVector = number[] | null;
export type SessionId1 = string | null;
export type SpeakerChanged = boolean;
export type SpeakerId = string;
export type SpeakerProfile = number[] | null;
export type Text = string;
export type TimestampMs = number;
export type Type1 = "directive";
export type Valence1 = number | null;
export type AnalyzedThroughMs = number | null;
export type SessionId2 = string | null;
export type Skipped = boolean;
export type TimestampMs1 = number;
export type Type2 = "frame_ack";
export type EndMs1 = number;
export type IsFinal = boolean;
export type Provider = string;
export type ResultId = string;
export type EndMs2 = number;
export type IsFinal1 = boolean | null;
export type Provider1 = string | null;
export type ResultId1 = string | null;
export type SpeakerId1 = string;
export type SpeechFinal = boolean | null;
export type StartMs1 = number;
export type Text1 = string;
export type Segments = TranscriptSegment[];
export type SessionId3 = string | null;
export type SpeechFinal1 = boolean;
export type StartMs2 = number;
export type Streaming = boolean;
export type Type3 = "transcript_update";
export type EndMs3 = number | null;
export type SpeakerId2 = string | null;
export type StartMs3 = number | null;
export type Word = string | null;
export type Words = TranscriptWord[];
export type Authority = string | null;
export type AuthorityId = string | null;
export type CanonicalIpa = string | null;
export type ContentSha256 = string | null;
export type EndMs4 = number;
export type EvidenceQuote = string | null;
export type IsFinal2 = boolean;
export type Origin = string | null;
export type PegId = string | null;
export type Provider2 = string;
export type RawIpa = string | null;
export type RawText = string | null;
export type RecordVersion = string | null;
export type ResultId2 = string;
export type Rung = number | null;
export type Segments1 = TranscriptSegment[];
export type SessionId4 = string | null;
export type SourceUri = string | null;
export type SpeechFinal2 = boolean;
export type StartMs4 = number;
export type Streaming1 = boolean;
export type SupportIds = string[] | null;
export type TargetId = string | null;
export type Type4 = "transcript_revision";
export type Backend = string | null;
export type DisplayName = string | null;
export type DominantSpeakerId = string | null;
export type EndMs5 = number;
export type IsAgent1 = boolean;
export type NumSpeakers1 = number;
export type PersonId = string | null;
export type SessionId5 = string | null;
export type SpeakerChanged1 = boolean;
export type SpeakerId3 = string;
export type StartMs5 = number;
export type Type5 = "speaker_update";
export type Profiles = {
    [k: string]: unknown;
}[];
export type SessionId6 = string | null;
export type TimestampMs2 = number | null;
export type Type6 = "speaker_profiles";
export type DisplayName1 = string | null;
export type Id = string;
export type Arousal2 = number | null;
export type AtMs = number | null;
export type CreatedAt = number | null;
export type Detail = string | null;
export type Dominance2 = number | null;
export type EmbeddingSpace = string | null;
export type MimiCodesB64 = string | null;
export type MimiCodesShape = string | null;
export type PersonId1 = string | null;
export type SessionId7 = string | null;
export type Significance = number | null;
export type SpeakerId4 = string | null;
export type StateRef = string | null;
export type Text2 = string | null;
export type Title = string | null;
export type Valence2 = number | null;
export type Memories = RecalledMoment[];
export type PegId1 = string | null;
export type PersonId2 = string;
export type Preamble = string | null;
export type ResolvedAtMs = number;
export type Resumed = boolean;
export type Rung1 = number | null;
export type SessionId8 = string | null;
export type SpeakerId5 = string;
export type Type7 = "identity_resolved";
export type CommitMs = number;
export type DurationMs = number;
export type FrameMs = number;
export type Magnitude = number;
export type Resolved = boolean;
export type SessionId9 = string | null;
export type Type8 = "state_delta";
export type EndMs6 = number;
export type PersonId3 = string | null;
export type SessionId10 = string | null;
export type SpeakerId6 = string;
export type StartMs6 = number;
export type Text3 = string;
export type Type9 = "moment_record";
export type CommitMs1 = number;
export type FrameMs1 = number;
export type SessionId11 = string | null;
export type Type10 = "turn_boundary";
export type CommitMs2 = number;
export type DurationMs1 = number;
export type FrameMs2 = number;
export type Resolved1 = boolean;
export type SessionId12 = string | null;
export type Type11 = "barge_in";
export type CommitMs3 = number;
export type DurationMs2 = number;
export type FrameMs3 = number;
export type Kind1 = string;
export type SessionId13 = string | null;
export type Type12 = "entity_span";
export type CommitMs4 = number;
export type DurationMs3 = number;
export type FrameMs4 = number;
export type GlideSt = number;
export type SessionId14 = string | null;
export type Terminal = string;
export type Type13 = "intonation_phrase";
export type CommitMs5 = number;
export type DurationMs4 = number;
export type FrameMs5 = number;
export type SessionId15 = string | null;
export type Type14 = "prominence";
export type ArtifactId = string | null;
export type CapturedSeconds = number;
export type ConsentStatus = string | null;
export type DisplayName2 = string | null;
export type PersonId4 = string | null;
export type ClippingRatio1 = number | null;
export type Dbfs = number | null;
export type DurationSeconds = number | null;
export type Rms = number | null;
export type SegmentCount = number | null;
export type SnrProxyDb = number | null;
export type TranscriptCoverage = number | null;
export type Quarantined = boolean;
export type ReferenceReady = boolean;
export type RequiredSeconds = number | null;
export type SessionId16 = string | null;
export type SpeakerId7 = string;
export type Type15 = "synthesis_reference_status";
export type Version = string | null;
export type AudioSilent = boolean | null;
export type BytesReceived = number | null;
export type FramesReceived = number | null;
export type KnownSpeakerSpaceMismatch = boolean | null;
export type FramesProcessed1 = number;
export type PerSpeaker = {
    [k: string]: unknown;
}[] | null;
export type ProsodyTimeline = {
    [k: string]: unknown;
}[] | null;
export type SessionId17 = string | null;
export type SynthesisReferences = SynthesisReferenceStatus[];
export type Type16 = "session_end";
export type Error = string | null;
export type Ok = boolean;
export type Profile = {
    [k: string]: unknown;
} | null;
export type SessionId18 = string | null;
export type Type17 = "voice_profile_update_ack";
export type Error1 = string | null;
export type Ok1 = boolean;
export type SessionId19 = string | null;
export type Type18 = "synthesis_reference.consent_ack";
export type Code = string;
export type Message = string;
export type SessionId20 = string | null;
export type Type19 = "warning";
export type Code1 = string | null;
export type Message1 = string;
export type SessionId21 = string | null;
export type Type20 = "error";
export type SessionId22 = string | null;
export type Type21 = "keepalive";
export type SessionId23 = string | null;
export type Type22 = "pong";
/**
 * Wrapper that exists only to give the union a schema to publish under.
 */
export interface ServerEventEnvelope {
    event: Event;
}
/**
 * Sent once, in reply to the client's ``config`` message.
 */
export interface ConfigAck {
    audio_config: ConfigAckAudio;
    capabilities?: Capabilities;
    encoder?: Encoder;
    session_id?: SessionId;
    source?: Source;
    transcription?: Transcription;
    type?: Type;
    vertical?: Vertical;
}
export interface ConfigAckAudio {
    channels: Channels;
    container?: Container;
    encoding: Encoding;
    max_speakers?: MaxSpeakers;
    source_offset_ms?: SourceOffsetMs;
}
export interface Transcription {
    [k: string]: unknown;
}
/**
 * Measurements and committed attribution for one second of audio.
 *
 * None on an affect dimension means the frame was unvoiced.
 */
export interface Directive {
    acoustic_change?: AcousticChange | null;
    acoustic_state?: AcousticState | null;
    arousal?: Arousal;
    diar_segments?: DiarSegments;
    dominance?: Dominance;
    frames_processed?: FramesProcessed;
    ipa_transcript?: IpaTranscript;
    is_agent?: IsAgent;
    num_speakers?: NumSpeakers;
    phonemes?: Phonemes;
    prosody: Prosody;
    prosody_embedding?: ProsodyEmbedding | null;
    prosody_vector?: ProsodyVector;
    session_id?: SessionId1;
    speaker_changed?: SpeakerChanged;
    speaker_id?: SpeakerId;
    speaker_profile?: SpeakerProfile;
    text?: Text;
    timestamp_ms?: TimestampMs;
    timings_ms?: TimingsMs;
    type?: Type1;
    valence?: Valence1;
}
/**
 * How this window differs from the reference the model was trained against.
 */
export interface AcousticChange {
    provenance?: AcousticProvenance;
    reference?: Reference;
    values?: AcousticChangeValues;
    [k: string]: unknown;
}
/**
 * Why the serving checkpoint is allowed to publish this head.
 */
export interface AcousticProvenance {
    feature_version?: FeatureVersion;
    kind?: Kind;
    [k: string]: unknown;
}
/**
 * Signed deltas against the reference chunk. Zero is a real reading.
 */
export interface AcousticChangeValues {
    f0_median_semitone_change?: F0MedianSemitoneChange;
    f0_range_semitone_change?: F0RangeSemitoneChange;
    f0_slope_semitones_per_second_change?: F0SlopeSemitonesPerSecondChange;
    pause_ratio_change?: PauseRatioChange;
    peak_db_change?: PeakDbChange;
    rms_db_change?: RmsDbChange;
    spectral_tilt_db_per_octave_change?: SpectralTiltDbPerOctaveChange;
    voice_onset_rate_hz_change?: VoiceOnsetRateHzChange;
    voiced_ratio_change?: VoicedRatioChange;
    [k: string]: unknown;
}
/**
 * What the waveform measured over this window.
 *
 * ``frames`` is absent in the batch report. Every sub-block defaults empty,
 * so a partial response degrades to "nothing measured"; nothing defaults to a number.
 */
export interface AcousticState {
    frames?: AcousticStateFrames | null;
    masks?: AcousticStateMasks;
    provenance?: AcousticProvenance;
    values?: AcousticStateValues;
    [k: string]: unknown;
}
/**
 * Per-Mimi-frame trajectory across the chunk (12.5 Hz).
 *
 * ``f0_hz`` and ``spectral_tilt_db_per_octave`` hold ``None`` on unvoiced frames.
 */
export interface AcousticStateFrames {
    f0_hz?: F0Hz;
    frame_rate_hz?: FrameRateHz;
    rms_dbfs?: RmsDbfs;
    spectral_tilt_db_per_octave?: SpectralTiltDbPerOctave;
    [k: string]: unknown;
}
/**
 * Availability of each masked feature, and the per-frame voicing decision.
 */
export interface AcousticStateMasks {
    f0_available?: F0Available;
    f0_range_available?: F0RangeAvailable;
    f0_slope_available?: F0SlopeAvailable;
    spectral_tilt_available?: SpectralTiltAvailable;
    voiced_mask?: VoicedMask;
    [k: string]: unknown;
}
/**
 * Window measurements, in the units of ``ACOUSTIC_FEATURE_DEFINITIONS``.
 *
 * ``tempo_syllables_per_second`` is reserved and stays empty on current checkpoints.
 */
export interface AcousticStateValues {
    clipping_ratio?: ClippingRatio;
    f0_median_hz?: F0MedianHz;
    f0_range_semitones?: F0RangeSemitones;
    f0_slope_semitones_per_second?: F0SlopeSemitonesPerSecond;
    pause_ratio?: PauseRatio;
    peak_dbfs?: PeakDbfs;
    rms_dbfs?: RmsDbfs1;
    spectral_tilt_db_per_octave?: SpectralTiltDbPerOctave1;
    tempo_syllables_per_second?: TempoSyllablesPerSecond;
    voice_onset_rate_hz?: VoiceOnsetRateHz;
    voiced_ratio?: VoicedRatio;
    [k: string]: unknown;
}
export interface DiarSegment {
    end_ms?: EndMs;
    speaker?: Speaker;
    start_ms?: StartMs;
}
/**
 * The three affect dimensions; None means the frame was unvoiced.
 */
export interface Prosody {
    arousal?: Arousal1;
    dominance?: Dominance1;
    valence?: Valence;
}
/**
 * Per-frame acoustic detail. ``log_mel_means`` drives the live spectrogram.
 */
export interface ProsodyEmbedding {
    energy_contour?: EnergyContour;
    energy_mean?: EnergyMean;
    energy_std?: EnergyStd;
    f0_contour?: F0Contour;
    f0_mean?: F0Mean;
    f0_std?: F0Std;
    log_mel_means?: LogMelMeans;
    mel_contour?: MelContour;
    n_frames?: NFrames;
    n_mels?: NMels;
    [k: string]: unknown;
}
export interface TimingsMs {
    [k: string]: number;
}
/**
 * A model tick without a directive payload. Carries the audio clock.
 */
export interface FrameAck {
    analyzed_through_ms?: AnalyzedThroughMs;
    session_id?: SessionId2;
    skipped?: Skipped;
    timestamp_ms?: TimestampMs1;
    type?: Type2;
}
/**
 * Committed model ASR deltas for the transcript spine.
 */
export interface TranscriptUpdate {
    end_ms?: EndMs1;
    is_final?: IsFinal;
    provider?: Provider;
    result_id?: ResultId;
    segments?: Segments;
    session_id?: SessionId3;
    speech_final?: SpeechFinal1;
    start_ms?: StartMs2;
    streaming?: Streaming;
    type?: Type3;
    words?: Words;
}
export interface TranscriptSegment {
    end_ms: EndMs2;
    is_final?: IsFinal1;
    provider?: Provider1;
    result_id?: ResultId1;
    speaker_id?: SpeakerId1;
    speech_final?: SpeechFinal;
    start_ms: StartMs1;
    text: Text1;
    [k: string]: unknown;
}
export interface TranscriptWord {
    end_ms?: EndMs3;
    speaker_id?: SpeakerId2;
    start_ms?: StartMs3;
    word?: Word;
}
/**
 * The settled words for one closed span of audio.
 *
 * The second pass re-decoded ``[start_ms, end_ms)`` as one contiguous
 * utterance; ``segments`` are its words, all final. A consumer drops the
 * transcript results it holds whose midpoint falls inside the span and
 * keeps these in their place. One that never heard of revisions keeps the
 * streamed words.
 */
export interface TranscriptRevision {
    authority?: Authority;
    authority_id?: AuthorityId;
    canonical_ipa?: CanonicalIpa;
    content_sha256?: ContentSha256;
    end_ms?: EndMs4;
    evidence_quote?: EvidenceQuote;
    is_final?: IsFinal2;
    origin?: Origin;
    peg_id?: PegId;
    provider?: Provider2;
    raw_ipa?: RawIpa;
    raw_text?: RawText;
    record_version?: RecordVersion;
    result_id?: ResultId2;
    rung?: Rung;
    segments?: Segments1;
    session_id?: SessionId4;
    source_uri?: SourceUri;
    speech_final?: SpeechFinal2;
    start_ms?: StartMs4;
    streaming?: Streaming1;
    support_ids?: SupportIds;
    target_id?: TargetId;
    type?: Type4;
}
/**
 * Committed model lane attribution for one source-audio interval.
 */
export interface SpeakerUpdate {
    backend?: Backend;
    display_name?: DisplayName;
    dominant_speaker_id?: DominantSpeakerId;
    end_ms: EndMs5;
    is_agent?: IsAgent1;
    num_speakers?: NumSpeakers1;
    person_id?: PersonId;
    session_id?: SessionId5;
    speaker_changed?: SpeakerChanged1;
    speaker_id?: SpeakerId3;
    start_ms: StartMs5;
    type?: Type5;
}
/**
 * Rolling per-speaker prosody baselines and resolved identity.
 */
export interface SpeakerProfiles {
    profiles?: Profiles;
    session_id?: SessionId6;
    timestamp_ms?: TimestampMs2;
    type?: Type6;
}
/**
 * A committed person resolution, with the recalled δ_t moments attached.
 */
export interface IdentityResolved {
    display_name?: DisplayName1;
    memories?: Memories;
    peg_id?: PegId1;
    person_id: PersonId2;
    preamble?: Preamble;
    resolved_at_ms: ResolvedAtMs;
    resumed?: Resumed;
    rung?: Rung1;
    session_id?: SessionId8;
    speaker_id: SpeakerId5;
    type?: Type7;
}
/**
 * One δ_t-keyed moment from the person's stored memory index.
 */
export interface RecalledMoment {
    id: Id;
    metadata?: MomentMetadata;
}
/**
 * The measured facts a stored moment carries.
 *
 * Extra keys are allowed through verbatim: records written by earlier
 * releases carry fields this contract no longer documents.
 */
export interface MomentMetadata {
    arousal?: Arousal2;
    at_ms?: AtMs;
    created_at?: CreatedAt;
    detail?: Detail;
    dominance?: Dominance2;
    embedding_space?: EmbeddingSpace;
    mimi_codes_b64?: MimiCodesB64;
    mimi_codes_shape?: MimiCodesShape;
    person_id?: PersonId1;
    session_id?: SessionId7;
    significance?: Significance;
    speaker_id?: SpeakerId4;
    state_ref?: StateRef;
    text?: Text2;
    title?: Title;
    valence?: Valence2;
    [k: string]: unknown;
}
/**
 * ``state_delta``: the lane's state moved decisively against its own baseline.
 *
 * ``frame_ms`` is retrodictive to the excursion's onset; ``commit_ms`` is
 * where the decision landed. ``magnitude`` is the L2 norm of the mean
 * per-frame departure from baseline over the excursion, in state units.
 */
export interface StateDelta {
    commit_ms: CommitMs;
    duration_ms: DurationMs;
    frame_ms: FrameMs;
    magnitude: Magnitude;
    resolved: Resolved;
    session_id?: SessionId9;
    type?: Type8;
}
/**
 * One committed turn joined to the state movement over its span.
 *
 * ``delta`` is None when the model committed no excursion over the span.
 */
export interface MomentRecord {
    delta?: StateDelta | null;
    end_ms?: EndMs6;
    person_id?: PersonId3;
    session_id?: SessionId10;
    speaker_id: SpeakerId6;
    start_ms?: StartMs6;
    text?: Text3;
    type?: Type9;
}
/**
 * ``turn_boundary``: the model committed the floor passing between voices.
 *
 * ``frame_ms`` is retrodictive to where the boundary evidence began on the
 * model's frame clock; ``commit_ms`` is where the decision landed.
 */
export interface TurnBoundary {
    commit_ms: CommitMs1;
    frame_ms: FrameMs1;
    session_id?: SessionId11;
    type?: Type10;
}
/**
 * ``barge_in``: the model committed a second voice entering against held
 * speech. Emitted at commit and again when the overlap ends.
 */
export interface BargeIn {
    commit_ms: CommitMs2;
    duration_ms: DurationMs1;
    frame_ms: FrameMs2;
    resolved: Resolved1;
    session_id?: SessionId12;
    type?: Type11;
}
/**
 * ``entity_span``: ProsodySSM's entity_span_head committed a spoken entity span.
 */
export interface EntitySpan {
    commit_ms: CommitMs3;
    duration_ms: DurationMs2;
    frame_ms: FrameMs3;
    kind: Kind1;
    session_id?: SessionId13;
    type?: Type12;
}
/**
 * ``intonation_phrase``: ProsodySSM's prosody_grid_head committed a phrase-final tune.
 */
export interface IntonationPhrase {
    commit_ms: CommitMs4;
    duration_ms: DurationMs3;
    frame_ms: FrameMs4;
    glide_st: GlideSt;
    session_id?: SessionId14;
    terminal: Terminal;
    type?: Type13;
}
/**
 * ``prominence``: ProsodySSM's prosody_grid_head committed a stressed/emphasized span.
 */
export interface Prominence {
    commit_ms: CommitMs5;
    duration_ms: DurationMs4;
    frame_ms: FrameMs5;
    session_id?: SessionId15;
    type?: Type14;
}
/**
 * Voice-reference capture progress for one speaker, and its consent state.
 */
export interface SynthesisReferenceStatus {
    artifact_id?: ArtifactId;
    captured_seconds?: CapturedSeconds;
    consent_status?: ConsentStatus;
    display_name?: DisplayName2;
    person_id?: PersonId4;
    quality?: SynthesisReferenceQuality | null;
    quarantined?: Quarantined;
    reference_ready?: ReferenceReady;
    rejection_counts?: RejectionCounts;
    required_seconds?: RequiredSeconds;
    session_id?: SessionId16;
    speaker_id: SpeakerId7;
    type?: Type15;
    version?: Version;
}
export interface SynthesisReferenceQuality {
    clipping_ratio?: ClippingRatio1;
    dbfs?: Dbfs;
    duration_seconds?: DurationSeconds;
    rms?: Rms;
    segment_count?: SegmentCount;
    snr_proxy_db?: SnrProxyDb;
    transcript_coverage?: TranscriptCoverage;
}
export interface RejectionCounts {
    [k: string]: number;
}
/**
 * Terminal event: the whole session, assembled.
 */
export interface SessionEnd {
    diagnostic?: SessionDiagnostic | null;
    frames_processed?: FramesProcessed1;
    per_speaker?: PerSpeaker;
    prosody_timeline?: ProsodyTimeline;
    session_id?: SessionId17;
    synthesis_references?: SynthesisReferences;
    transcript?: Transcript;
    type?: Type16;
}
export interface SessionDiagnostic {
    audio_silent?: AudioSilent;
    bytes_received?: BytesReceived;
    frames_received?: FramesReceived;
    known_speaker_space_mismatch?: KnownSpeakerSpaceMismatch;
    [k: string]: unknown;
}
export interface Transcript {
    [k: string]: unknown;
}
export interface VoiceProfileUpdateAck {
    error?: Error;
    ok: Ok;
    profile?: Profile;
    session_id?: SessionId18;
    type?: Type17;
}
export interface SynthesisReferenceConsentAck {
    error?: Error1;
    ok: Ok1;
    session_id?: SessionId19;
    status?: SynthesisReferenceStatus | null;
    type?: Type18;
}
/**
 * Non-fatal: the stream continues, but the client is probably misconfigured.
 */
export interface StreamWarning {
    code: Code;
    diagnostic?: SessionDiagnostic | null;
    message: Message;
    session_id?: SessionId20;
    type?: Type19;
}
/**
 * Fatal for the operation. The socket may close after this.
 */
export interface StreamError {
    code?: Code1;
    message: Message1;
    session_id?: SessionId21;
    type?: Type20;
}
export interface Keepalive {
    session_id?: SessionId22;
    type?: Type21;
}
export interface Pong {
    session_id?: SessionId23;
    type?: Type22;
}
