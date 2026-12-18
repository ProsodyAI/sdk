export function normalizeSpeakerId(id) {
    const value = (id ?? '').trim();
    return value || 'unknown';
}
export function isKnownSpeaker(id) {
    const normalized = normalizeSpeakerId(id);
    return normalized !== 'unknown' && normalized !== 'caller';
}
export function overlapMs(startA, endA, startB, endB) {
    return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}
