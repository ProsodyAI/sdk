export function normalizeSpeakerId(id) {
    const value = (id ?? '').trim();
    return value || 'unknown';
}
export function isKnownSpeaker(id) {
    const normalized = normalizeSpeakerId(id);
    return normalized !== 'unknown' && normalized !== 'caller';
}
/** Accept only a bounded, earlier partial onset within this RNNT word's call clock. */
export function validAcousticSupport(startMs, endMs, wordStartMs, wordEndMs) {
    return typeof startMs === 'number' && Number.isInteger(startMs)
        && typeof endMs === 'number' && Number.isInteger(endMs)
        && Number.isFinite(wordStartMs) && Number.isFinite(wordEndMs)
        && startMs >= 0 && startMs < endMs && endMs <= wordEndMs
        && endMs - startMs <= 640 && startMs <= wordStartMs
        && wordStartMs - startMs <= 640;
}
export function overlapMs(startA, endA, startB, endB) {
    return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}
