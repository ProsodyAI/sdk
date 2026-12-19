import { applyCommittedSpans, applyTranscriptRevisionToSegments, mergeTranscriptUpdateSegments, } from './transcript-merge.js';
import { isKnownSpeaker, normalizeSpeakerId, validAcousticSupport } from './turn-model.js';
/** The agent is the other party on the call; its words carry this fixed label. */
export const AGENT_SPEAKER_ID = 'agent';
/** Caller words the deployment attributed to no speaker carry this label. */
export const UNKNOWN_SPEAKER_ID = 'unknown';
/** Speech slot fallback uses a role label before the listening model attributes a voice. */
export const UNVERIFIED_CALLER_ROLE = 'caller';
export const ROOM_TRANSCRIPT_EVENT = 'prosodyai.transcript';
export const ROOM_TRANSCRIPT_REVISION_EVENT = 'prosodyai.transcript_revision';
export const ROOM_SPEAKER_CHANGE_EVENT = 'prosodyai.speaker_change';
export const ROOM_IDENTITY_EVENT = 'prosodyai.identity';
export const ROOM_IDENTITY_RESOLVED_EVENT = 'prosodyai.identity_resolved';
export const ROOM_SPEAKER_VERDICT_EVENT = 'prosodyai.speaker_verdict';
/** The words on a room's data topic come from the ProsodyAI deployment. */
const ROOM_PROVIDER = 'prosodyai';
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function finiteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function optionalString(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
function optionalInt(value) {
    return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
}
function optionalStringArray(value) {
    if (!Array.isArray(value))
        return undefined;
    return value.filter((item) => typeof item === 'string' && item.trim().length > 0);
}
/**
 * Decode one room data-topic payload into the events this model reads, or
 * null for any other event type or a malformed one.
 */
export function parseRoomTranscriptInput(payload) {
    if (!isRecord(payload))
        return null;
    if (payload.type === ROOM_TRANSCRIPT_EVENT) {
        const speakerId = typeof payload.speaker_id === 'string' ? payload.speaker_id : null;
        if (speakerId === null || !Array.isArray(payload.deltas))
            return null;
        const authority = payload.speaker_authority;
        const sourceSpeakerId = payload.source_speaker_id;
        if (authority !== undefined && (authority !== 'unverified' || speakerId !== UNKNOWN_SPEAKER_ID
            || (sourceSpeakerId !== undefined && (typeof sourceSpeakerId !== 'string'
                || !sourceSpeakerId.trim() || sourceSpeakerId === UNKNOWN_SPEAKER_ID))))
            return null;
        const deltas = [];
        let sawAcousticSupport = false;
        for (const entry of payload.deltas) {
            if (!isRecord(entry) || typeof entry.text !== 'string')
                return null;
            const startMs = finiteNumber(entry.start_ms);
            const endMs = finiteNumber(entry.end_ms);
            if (startMs === null || endMs === null)
                return null;
            const hasAcousticStart = entry.acoustic_support_start_ms !== undefined;
            const hasAcousticEnd = entry.acoustic_support_end_ms !== undefined;
            sawAcousticSupport ||= hasAcousticStart || hasAcousticEnd;
            const acousticStartMs = hasAcousticStart ? finiteNumber(entry.acoustic_support_start_ms) : null;
            const acousticEndMs = hasAcousticEnd ? finiteNumber(entry.acoustic_support_end_ms) : null;
            const validSupport = hasAcousticStart && hasAcousticEnd && validAcousticSupport(acousticStartMs, acousticEndMs, startMs, endMs);
            const ipa = optionalString(entry.ipa);
            deltas.push({
                text: entry.text,
                start_ms: startMs,
                end_ms: endMs,
                ...(validSupport && acousticStartMs !== null && acousticEndMs !== null
                    ? { acoustic_support_start_ms: acousticStartMs, acoustic_support_end_ms: acousticEndMs } : {}),
                final: entry.final !== false,
                ...(ipa ? { ipa } : {}),
            });
        }
        return { type: ROOM_TRANSCRIPT_EVENT, speaker_id: speakerId, deltas,
            ...(authority === 'unverified' || (speakerId === UNKNOWN_SPEAKER_ID && sawAcousticSupport)
                ? { speaker_authority: 'unverified' } : {}),
            ...(typeof sourceSpeakerId === 'string' && authority === 'unverified'
                ? { source_speaker_id: sourceSpeakerId } : {}) };
    }
    if (payload.type === ROOM_TRANSCRIPT_REVISION_EVENT) {
        const speakerId = optionalString(payload.speaker_id);
        const startMs = finiteNumber(payload.start_ms);
        const endMs = finiteNumber(payload.end_ms);
        const resultId = optionalString(payload.result_id);
        const origin = optionalString(payload.origin);
        const authorityId = optionalString(payload.authority_id);
        const sourceUri = optionalString(payload.source_uri);
        const contentSha256 = optionalString(payload.content_sha256);
        const recordVersion = optionalString(payload.record_version);
        if (!speakerId || startMs === null || endMs === null || endMs <= startMs
            || !resultId || !origin || !authorityId || !sourceUri || !contentSha256 || !recordVersion
            || !Array.isArray(payload.deltas) || payload.deltas.length === 0)
            return null;
        const deltas = [];
        for (const entry of payload.deltas) {
            if (!isRecord(entry) || typeof entry.text !== 'string' || entry.final !== true)
                return null;
            const dStart = finiteNumber(entry.start_ms);
            const dEnd = finiteNumber(entry.end_ms);
            if (dStart === null || dEnd === null || dStart < startMs || dEnd > endMs || dEnd <= dStart)
                return null;
            const ipa = optionalString(entry.ipa);
            deltas.push({ text: entry.text, start_ms: dStart, end_ms: dEnd, final: true, ...(ipa ? { ipa } : {}) });
        }
        const rung = optionalInt(payload.rung);
        const pegId = optionalString(payload.peg_id);
        const targetId = optionalString(payload.target_id);
        const authority = optionalString(payload.authority);
        const rawText = optionalString(payload.raw_text);
        const rawIpa = optionalString(payload.raw_ipa);
        const canonicalIpa = optionalString(payload.canonical_ipa);
        const evidenceQuote = optionalString(payload.evidence_quote);
        const supportIds = optionalStringArray(payload.support_ids);
        return {
            type: ROOM_TRANSCRIPT_REVISION_EVENT,
            speaker_id: speakerId,
            start_ms: startMs,
            end_ms: endMs,
            result_id: resultId,
            deltas,
            origin,
            authority_id: authorityId,
            source_uri: sourceUri,
            content_sha256: contentSha256,
            record_version: recordVersion,
            ...(rung !== undefined ? { rung } : {}),
            ...(pegId ? { peg_id: pegId } : {}),
            ...(targetId ? { target_id: targetId } : {}),
            ...(authority ? { authority } : {}),
            ...(rawText ? { raw_text: rawText } : {}),
            ...(rawIpa ? { raw_ipa: rawIpa } : {}),
            ...(canonicalIpa ? { canonical_ipa: canonicalIpa } : {}),
            ...(evidenceQuote ? { evidence_quote: evidenceQuote } : {}),
            ...(supportIds ? { support_ids: supportIds } : {}),
        };
    }
    if (payload.type === ROOM_SPEAKER_VERDICT_EVENT) {
        const startMs = finiteNumber(payload.start_ms);
        const endMs = finiteNumber(payload.end_ms);
        if (typeof payload.session_id !== 'string' || !payload.session_id.trim()
            || typeof payload.source_speaker_id !== 'string' || !payload.source_speaker_id.trim()
            || payload.source_speaker_id === UNKNOWN_SPEAKER_ID
            || typeof payload.speaker_id !== 'string' || !payload.speaker_id.trim()
            || payload.speaker_id === UNKNOWN_SPEAKER_ID
            || startMs === null || endMs === null || startMs < 0 || endMs <= startMs
            || !Number.isInteger(startMs) || !Number.isInteger(endMs)
            || (payload.authority !== 'verified' && payload.authority !== 'held'))
            return null;
        const pegId = optionalString(payload.peg_id);
        const rung = optionalInt(payload.rung);
        const displayName = optionalString(payload.display_name);
        const resumed = typeof payload.resumed === 'boolean' ? payload.resumed : undefined;
        return { type: ROOM_SPEAKER_VERDICT_EVENT, session_id: payload.session_id,
            start_ms: startMs, end_ms: endMs, source_speaker_id: payload.source_speaker_id,
            speaker_id: payload.speaker_id,
            authority: payload.authority,
            ...(pegId ? { peg_id: pegId } : {}),
            ...(rung !== undefined ? { rung } : {}),
            ...(displayName ? { display_name: displayName } : {}),
            ...(resumed !== undefined ? { resumed } : {}) };
    }
    if (payload.type === ROOM_SPEAKER_CHANGE_EVENT) {
        const timestampMs = finiteNumber(payload.timestamp_ms);
        if (timestampMs === null || typeof payload.speaker_id !== 'string')
            return null;
        return {
            type: ROOM_SPEAKER_CHANGE_EVENT,
            timestamp_ms: timestampMs,
            speaker_id: payload.speaker_id,
            is_agent: payload.is_agent === true,
        };
    }
    if (payload.type === ROOM_IDENTITY_EVENT) {
        const resolvedAtMs = finiteNumber(payload.resolved_at_ms);
        const speakerId = optionalString(payload.speaker_id);
        const personId = optionalString(payload.person_id);
        if (resolvedAtMs === null || !speakerId || !personId || typeof payload.resumed !== 'boolean')
            return null;
        const pegId = optionalString(payload.peg_id);
        const rung = optionalInt(payload.rung);
        return {
            type: ROOM_IDENTITY_EVENT,
            speaker_id: speakerId,
            person_id: personId,
            display_name: optionalString(payload.display_name) ?? null,
            resumed: payload.resumed,
            resolved_at_ms: resolvedAtMs,
            ...(pegId ? { peg_id: pegId } : {}),
            ...(rung !== undefined ? { rung } : {}),
        };
    }
    if (payload.type === ROOM_IDENTITY_RESOLVED_EVENT) {
        const timestampMs = finiteNumber(payload.timestamp_ms);
        const personId = payload.person_id;
        if (timestampMs === null
            || typeof payload.speaker_id !== 'string'
            || (personId !== null && typeof personId !== 'string'))
            return null;
        const pegId = optionalString(payload.peg_id);
        const rung = optionalInt(payload.rung);
        const displayName = optionalString(payload.display_name);
        const resumed = typeof payload.resumed === 'boolean' ? payload.resumed : undefined;
        return {
            type: ROOM_IDENTITY_RESOLVED_EVENT,
            timestamp_ms: timestampMs,
            speaker_id: payload.speaker_id,
            person_id: personId,
            ...(displayName !== undefined ? { display_name: displayName } : {}),
            verified: payload.verified === true,
            ...(pegId ? { peg_id: pegId } : {}),
            ...(rung !== undefined ? { rung } : {}),
            ...(resumed !== undefined ? { resumed } : {}),
        };
    }
    return null;
}
/**
 * The transcript a room's data topic builds, as a reader sees it.
 *
 * Words: an interim opens a result and later interims keep it; the next final
 * takes the same id, so the whole word replaces the forming one, whichever
 * speaker either arrived under. A final with nothing forming is appended.
 *
 * Speakers: a `speaker_change` is an onset, not membership authority. A
 * verified identity settles unknown words fully inside that lane's onset
 * through resolution, bounded by the next onset. Retrodictive onsets rebuild
 * that coverage from the original words.
 * A word the model already attributed keeps its speaker, and agent words stay
 * on their fixed lane. The `caller` role is only a fallback label, never a
 * committed voice. No event here assigns a person to words.
 */
export class RoomTranscript {
    segments = [];
    onsets = [];
    verified = [];
    verdicts = [];
    revisionLog = [];
    agentSpeakerIds = new Set([normalizeSpeakerId(AGENT_SPEAKER_ID)]);
    openWordResults = [];
    wordResults = 0;
    /** Feed one decoded room payload; events this model does not read are ignored. */
    observe(payload) {
        const event = parseRoomTranscriptInput(payload);
        if (event === null)
            return;
        if (event.type === ROOM_TRANSCRIPT_EVENT)
            this.transcript(event);
        else if (event.type === ROOM_TRANSCRIPT_REVISION_EVENT)
            this.transcriptRevision(event);
        else if (event.type === ROOM_SPEAKER_CHANGE_EVENT)
            this.speakerChange(event);
        else if (event.type === ROOM_IDENTITY_EVENT)
            return;
        else if (event.type === ROOM_IDENTITY_RESOLVED_EVENT)
            this.identityResolved(event);
        else
            this.speakerVerdict(event);
    }
    /** Every applied Rung-4 transcript revision observed on the room topic. */
    revisions() {
        return [...this.revisionLog];
    }
    /**
     * Every held segment, agent lines included, in session-clock order.
     * Unattributed words retain their label until a covering model span or
     * exact speaker verdict settles them.
     */
    all() {
        return this.projectedSegments()
            .sort((a, b) => a.start_ms - b.start_ms || a.end_ms - b.end_ms)
            .map(({ arrivalSpeakerId: _arrivalSpeakerId, sourceSpeakerId: _sourceSpeakerId, explicitUnverified: _explicitUnverified, verdictAuthority: _verdictAuthority, verdictSpeakerId: _verdictSpeakerId, verdictFloor: _verdictFloor, requiresSuffixProof: _requiresSuffixProof, ...segment }) => segment);
    }
    /** The callers' whole words, in session-clock order. */
    words() {
        return this.all().filter((segment) => segment.is_final && !this.isAgent(segment.speaker_id));
    }
    /** The callers' words still forming: an interim no final has superseded. */
    forming() {
        return this.all().filter((segment) => !segment.is_final && !this.isAgent(segment.speaker_id));
    }
    /** The callers' whole words no speaker owns. */
    unattributedWords() {
        return this.words().filter((segment) => !isKnownSpeaker(segment.speaker_id));
    }
    /** The distinct caller speakers that own whole words. */
    speakers() {
        return [...new Set(this.words().map((segment) => segment.speaker_id).filter((id) => isKnownSpeaker(id) && id !== UNVERIFIED_CALLER_ROLE))].sort();
    }
    /** The callers' transcript as text. */
    text() {
        return this.words().map((segment) => segment.text).join(' ');
    }
    /** The agent's line as text. */
    agentText() {
        return this.all()
            .filter((segment) => this.isAgent(segment.speaker_id))
            .map((segment) => segment.text)
            .join(' ');
    }
    isAgent(speakerId) {
        return this.agentSpeakerIds.has(normalizeSpeakerId(speakerId));
    }
    transcript(event) {
        if (this.isAgent(event.speaker_id)) {
            this.segments = mergeTranscriptUpdateSegments(this.segments, event.deltas.map((delta) => ({
                start_ms: delta.start_ms,
                end_ms: delta.end_ms,
                ...(delta.acoustic_support_start_ms !== undefined && delta.acoustic_support_end_ms !== undefined
                    ? { acoustic_support_start_ms: delta.acoustic_support_start_ms,
                        acoustic_support_end_ms: delta.acoustic_support_end_ms } : {}),
                text: delta.text,
                speaker_id: event.speaker_id,
                arrivalSpeakerId: event.speaker_id,
                ...(delta.ipa ? { ipa: delta.ipa } : {}),
                provider: ROOM_PROVIDER,
                result_id: '',
                is_final: true,
                speaker_committed: true,
                sourceSpeakerId: null,
                explicitUnverified: false,
                verdictAuthority: null,
                verdictSpeakerId: null,
            })), '', true);
            return;
        }
        const explicitUnverified = event.speaker_authority === 'unverified'
            || (event.speaker_id === UNKNOWN_SPEAKER_ID
                && event.deltas.some((delta) => delta.acoustic_support_start_ms !== undefined));
        const attributed = isKnownSpeaker(event.speaker_id) && !explicitUnverified;
        const source = event.source_speaker_id
            ?? (isKnownSpeaker(event.speaker_id) ? normalizeSpeakerId(event.speaker_id) : null);
        for (const delta of event.deltas) {
            const matches = this.openWordResults.flatMap((word, index) => word.source === source && word.startMs === delta.start_ms ? [index] : []);
            let match = matches.length === 1 ? matches[0] : undefined;
            if (match === undefined && matches.length === 0 && delta.final && source !== null) {
                const anonymous = this.openWordResults.flatMap((word, index) => word.source === null && word.startMs === delta.start_ms
                    && (word.endMs <= delta.end_ms || delta.end_ms === delta.start_ms) ? [index] : []);
                const competingSource = this.openWordResults.some((word) => word.source !== null
                    && word.source !== source && (word.startMs === delta.start_ms
                    || (word.startMs < delta.end_ms && delta.start_ms < word.endMs)));
                if (anonymous.length === 1 && !competingSource)
                    match = anonymous[0];
            }
            let resultId = match === undefined ? '' : this.openWordResults[match].resultId;
            if (delta.final) {
                if (match !== undefined)
                    this.openWordResults.splice(match, 1);
            }
            else if (match !== undefined) {
                this.openWordResults[match] = { ...this.openWordResults[match], endMs: delta.end_ms };
            }
            else {
                resultId = `room-word-${this.wordResults++}`;
                this.openWordResults.push({ source, startMs: delta.start_ms,
                    endMs: delta.end_ms, resultId });
            }
            const arrivalSpeakerId = explicitUnverified ? UNKNOWN_SPEAKER_ID
                : attributed || normalizeSpeakerId(event.speaker_id) === UNVERIFIED_CALLER_ROLE
                    ? event.speaker_id : UNKNOWN_SPEAKER_ID;
            const priorInterim = delta.final && explicitUnverified ? this.segments.find((segment) => !segment.is_final && segment.result_id === resultId && segment.start_ms === delta.start_ms) : undefined;
            const requiresSuffixProof = priorInterim?.speaker_committed === true
                && isKnownSpeaker(priorInterim.speaker_id)
                && normalizeSpeakerId(priorInterim.speaker_id) === source;
            const incoming = this.applyVerdicts({
                start_ms: delta.start_ms,
                end_ms: delta.end_ms,
                ...(delta.acoustic_support_start_ms !== undefined && delta.acoustic_support_end_ms !== undefined
                    ? { acoustic_support_start_ms: delta.acoustic_support_start_ms,
                        acoustic_support_end_ms: delta.acoustic_support_end_ms } : {}),
                text: delta.text,
                speaker_id: arrivalSpeakerId,
                arrivalSpeakerId,
                ...(delta.ipa ? { ipa: delta.ipa } : {}),
                provider: ROOM_PROVIDER,
                result_id: resultId,
                is_final: delta.final,
                speaker_committed: attributed,
                sourceSpeakerId: explicitUnverified ? event.source_speaker_id ?? null : null,
                explicitUnverified,
                verdictAuthority: null,
                verdictSpeakerId: null,
                ...(requiresSuffixProof ? { verdictFloor: this.verdicts.length,
                    requiresSuffixProof: true } : {}),
            });
            this.segments = mergeTranscriptUpdateSegments(this.segments, [incoming], resultId, delta.final);
        }
    }
    transcriptRevision(event) {
        if (this.revisionLog.some((prior) => prior.result_id === event.result_id
            && prior.start_ms === event.start_ms && prior.end_ms === event.end_ms))
            return;
        const revisionSpeaker = normalizeSpeakerId(event.speaker_id);
        const overlapping = this.segments.filter((segment) => {
            if (segment.start_ms >= event.end_ms
                || Math.max(segment.start_ms + 1, segment.end_ms) <= event.start_ms)
                return false;
            const speaker = normalizeSpeakerId(segment.speaker_id);
            return speaker === revisionSpeaker || !isKnownSpeaker(speaker);
        });
        const covered = overlapping.filter((segment) => segment.explicitUnverified);
        const sourceLessSemantic = covered.length > 0
            && covered.every((segment) => segment.sourceSpeakerId === null)
            && this.verifiedSourceLessSemanticRevision(event, overlapping);
        if (covered.length > 0 && ((covered.length !== overlapping.length && !sourceLessSemantic)
            || (covered[0]?.sourceSpeakerId === null && !sourceLessSemantic)
            || covered.some((segment) => segment.sourceSpeakerId !== covered[0]?.sourceSpeakerId)))
            return;
        const sharedSource = covered.length > 0 && !sourceLessSemantic && covered.length === overlapping.length
            && covered[0].sourceSpeakerId !== null
            && covered.every((segment) => segment.sourceSpeakerId === covered[0].sourceSpeakerId)
            ? covered[0].sourceSpeakerId : null;
        const held = covered.some((segment) => segment.verdictAuthority === 'held');
        const attributed = isKnownSpeaker(event.speaker_id);
        const rawText = event.raw_text ?? overlapping.map((segment) => segment.text.trim()).filter(Boolean).join(' ');
        const rawIpa = event.raw_ipa ?? overlapping.map((segment) => segment.ipa?.trim()).filter(Boolean).join(' ');
        const incoming = event.deltas.map((delta) => this.applyVerdicts({
            start_ms: delta.start_ms,
            end_ms: delta.end_ms,
            text: delta.text,
            speaker_id: covered.length > 0 && !sourceLessSemantic ? UNKNOWN_SPEAKER_ID
                : attributed ? event.speaker_id : UNKNOWN_SPEAKER_ID,
            arrivalSpeakerId: covered.length > 0 && !sourceLessSemantic ? UNKNOWN_SPEAKER_ID
                : attributed ? event.speaker_id : UNKNOWN_SPEAKER_ID,
            ...(delta.ipa ? { ipa: delta.ipa } : {}),
            provider: ROOM_PROVIDER,
            result_id: event.result_id,
            is_final: true,
            speaker_committed: (covered.length === 0 || sourceLessSemantic) && attributed,
            sourceSpeakerId: sharedSource,
            explicitUnverified: covered.length > 0 && !sourceLessSemantic,
            verdictAuthority: held ? 'held' : null,
            verdictSpeakerId: null,
        }));
        const revised = applyTranscriptRevisionToSegments(this.segments, incoming, event.result_id, event.start_ms, event.end_ms);
        if (revised === this.segments)
            return;
        this.segments = revised;
        this.revisionLog.push({ ...event,
            ...(rawText ? { raw_text: rawText } : {}),
            ...(rawIpa ? { raw_ipa: rawIpa } : {}),
        });
        if (this.revisionLog.length > 256)
            this.revisionLog = this.revisionLog.slice(-256);
    }
    verifiedSourceLessSemanticRevision(event, overlapping) {
        // The worker may settle an early word whose raw final preceded its source
        // frame. Only its later, source-checked and person-checked semantic event
        // may promote that exact raw text; ordinary revisions cannot do so.
        if (event.origin !== 'semantic' || event.rung !== 4 || !event.raw_text
            || !event.support_ids || event.support_ids.length < 3
            || !/^[a-f0-9]{64}$/i.test(event.content_sha256)
            || !this.verified.some((identity) => identity.speaker_id === event.speaker_id
                && identity.verified && Boolean(identity.person_id?.trim())))
            return false;
        const ordered = [...overlapping].sort((left, right) => left.start_ms - right.start_ms);
        if (ordered.length === 0 || ordered[0].start_ms !== event.start_ms
            || ordered[ordered.length - 1].end_ms !== event.end_ms
            || ordered.some((segment, index) => !segment.is_final
                || (segment.speaker_id !== UNKNOWN_SPEAKER_ID
                    && normalizeSpeakerId(segment.speaker_id) !== normalizeSpeakerId(event.speaker_id))
                || (segment.speaker_id === UNKNOWN_SPEAKER_ID
                    && (!segment.explicitUnverified || segment.sourceSpeakerId !== null))
                || (segment.speaker_id !== UNKNOWN_SPEAKER_ID && !segment.speaker_committed)
                || segment.verdictAuthority === 'held'
                || (index > 0 && ordered[index - 1].end_ms > segment.start_ms))
            || ordered.map((segment) => segment.text.trim()).join(' ') !== event.raw_text.trim())
            return false;
        if (this.segments.some((segment) => !overlapping.includes(segment)
            && segment.start_ms < event.end_ms && segment.end_ms > event.start_ms
            && isKnownSpeaker(segment.speaker_id)))
            return false;
        if (this.onsets.some((onset) => onset.timestamp_ms > event.start_ms
            && onset.timestamp_ms < event.end_ms
            && normalizeSpeakerId(onset.speaker_id) !== normalizeSpeakerId(event.speaker_id)))
            return false;
        const verdicts = this.verdicts.filter((verdict) => verdict.start_ms < event.end_ms
            && verdict.end_ms > event.start_ms);
        if (new Set(verdicts.map((verdict) => verdict.source_speaker_id)).size > 1
            || verdicts.some((verdict) => verdict.authority !== 'verified'
                || normalizeSpeakerId(verdict.speaker_id) !== normalizeSpeakerId(event.speaker_id)))
            return false;
        return true;
    }
    speakerChange(event) {
        if (event.is_agent)
            this.agentSpeakerIds.add(normalizeSpeakerId(event.speaker_id));
        if (this.onsets.some((onset) => onset.timestamp_ms === event.timestamp_ms
            && onset.speaker_id === event.speaker_id))
            return;
        this.onsets.push(event);
        this.onsets.sort((a, b) => a.timestamp_ms - b.timestamp_ms);
    }
    identityResolved(event) {
        if (!event.verified || !event.person_id?.trim() || this.isAgent(event.speaker_id))
            return;
        this.verified.push(event);
    }
    speakerVerdict(event) {
        if (this.isAgent(event.speaker_id))
            return;
        if (!this.verdicts.some((prior) => prior.session_id === event.session_id
            && prior.start_ms === event.start_ms && prior.end_ms === event.end_ms
            && prior.source_speaker_id === event.source_speaker_id
            && prior.speaker_id === event.speaker_id && prior.authority === event.authority)) {
            this.verdicts.push(event);
            this.verdicts = this.verdicts.slice(-512);
        }
        this.segments = this.segments.map((segment) => this.applyVerdicts(segment));
    }
    applyVerdicts(segment) {
        if (!segment.explicitUnverified
            || (segment.sourceSpeakerId === null && segment.acoustic_support_start_ms === undefined))
            return segment;
        const segmentStart = segment.acoustic_support_start_ms ?? segment.start_ms;
        const segmentEnd = segment.requiresSuffixProof
            ? Math.max(segment.start_ms + 1, segment.end_ms)
            : segment.acoustic_support_end_ms ?? Math.max(segment.start_ms + 1, segment.end_ms);
        const eligibleVerdicts = this.verdicts.slice(segment.verdictFloor ?? 0);
        const priorContradiction = segment.verdictFloor !== undefined
            && this.verdicts.slice(0, segment.verdictFloor).some((verdict) => verdict.start_ms < segmentEnd && verdict.end_ms > segmentStart
                && (verdict.authority !== 'verified'
                    || verdict.source_speaker_id !== segment.sourceSpeakerId
                    || verdict.speaker_id !== segment.sourceSpeakerId));
        const overlapping = eligibleVerdicts.filter((verdict) => verdict.start_ms < segmentEnd
            && verdict.end_ms > segmentStart);
        const verified = overlapping.filter((verdict) => verdict.authority === 'verified'
            && (segment.sourceSpeakerId === null
                || verdict.source_speaker_id === segment.sourceSpeakerId));
        const sources = [...new Set(verified.map((verdict) => verdict.source_speaker_id))];
        const targets = [...new Set(verified
                .map((verdict) => verdict.speaker_id))];
        const tailConflict = segment.acoustic_support_end_ms !== undefined
            && eligibleVerdicts.some((verdict) => verdict.start_ms < segment.end_ms
                && verdict.end_ms > segmentEnd
                && (verdict.authority !== 'verified' || verdict.source_speaker_id !== sources[0]
                    || verdict.speaker_id !== targets[0]));
        if (segment.verdictAuthority === 'held' || priorContradiction
            || verified.length !== overlapping.length
            || sources.length > 1 || targets.length > 1 || tailConflict
            || (segment.speaker_verdict_source_speaker_id !== undefined && sources.length > 0
                && sources[0] !== segment.speaker_verdict_source_speaker_id)
            || (segment.verdictSpeakerId !== null
                && targets.length > 0 && targets[0] !== segment.verdictSpeakerId)) {
            return { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false,
                verdictAuthority: 'held', verdictSpeakerId: null };
        }
        const target = targets[0] ?? null;
        let coveredUntil = segmentStart;
        for (const verdict of verified.sort((a, b) => a.start_ms - b.start_ms)) {
            if (verdict.start_ms > coveredUntil)
                break;
            coveredUntil = Math.max(coveredUntil, verdict.end_ms);
        }
        if (target !== null && coveredUntil >= segmentEnd) {
            return { ...segment, speaker_id: target,
                speaker_verdict_source_speaker_id: sources[0],
                speaker_committed: true,
                verdictAuthority: 'verified', verdictSpeakerId: target };
        }
        return segment.verdictAuthority === 'verified'
            ? { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false,
                verdictAuthority: null, verdictSpeakerId: null }
            : segment;
    }
    onsetIndexAt(timestampMs, speakerId) {
        for (let index = this.onsets.length - 1; index >= 0; index -= 1) {
            const onset = this.onsets[index];
            if (onset.timestamp_ms <= timestampMs && (speakerId === undefined || onset.speaker_id === speakerId)) {
                return index;
            }
        }
        return -1;
    }
    /** Rebuild verified coverage from raw words as retrodictive onsets arrive. */
    projectedSegments() {
        const spans = [];
        for (const event of this.verified) {
            const index = this.onsetIndexAt(event.timestamp_ms, event.speaker_id);
            if (index < 0)
                continue;
            const onset = this.onsets[index];
            const endMs = Math.min(event.timestamp_ms, this.onsets[index + 1]?.timestamp_ms ?? event.timestamp_ms);
            if (!onset.is_agent && endMs > onset.timestamp_ms) {
                spans.push({ startMs: onset.timestamp_ms, endMs, speakerId: event.speaker_id });
            }
        }
        // A verified turn span cannot claim words the model explicitly held.
        const protectedWords = this.segments.map((segment) => segment.explicitUnverified
            ? { ...segment, speaker_committed: true } : segment);
        return applyCommittedSpans(protectedWords, spans).map((segment) => segment.explicitUnverified && segment.verdictAuthority !== 'verified'
            ? { ...segment, speaker_id: UNKNOWN_SPEAKER_ID, speaker_committed: false }
            : segment);
    }
}
