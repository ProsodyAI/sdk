export const DEFAULT_BASE_URL = 'https://api.prosodyai.app';
export const DEFAULT_RETRY = {
    maxRetries: 2,
    initialDelayMs: 500,
    maxDelayMs: 5000,
    backoffMultiplier: 2,
    retryableStatuses: [408, 429, 500, 502, 503, 504],
};
function envApiKey() {
    if (typeof process === 'undefined' || !process.env)
        return '';
    return (process.env.PROSODY_API_KEY || process.env.PROSODYAI_API_KEY || '').trim();
}
function normalizeBaseUrl(raw) {
    const url = (raw || DEFAULT_BASE_URL).trim();
    return url.replace(/\/+$/, '');
}
export function resolveConfig(input) {
    if (typeof input === 'string') {
        const apiKey = input.trim();
        if (!apiKey) {
            throw new Error('ProsodyClient requires a non-empty apiKey');
        }
        return {
            apiKey,
            baseUrl: DEFAULT_BASE_URL,
            timeoutMs: 30_000,
            retry: { ...DEFAULT_RETRY },
            headers: {},
            debug: false,
        };
    }
    const explicit = input && 'apiKey' in input && input.apiKey !== undefined;
    const apiKey = explicit ? (input.apiKey ?? '').trim() : envApiKey();
    if (!apiKey) {
        throw new Error('ProsodyClient requires a non-empty apiKey (pass apiKey or set PROSODY_API_KEY)');
    }
    return {
        apiKey,
        baseUrl: normalizeBaseUrl(input?.baseUrl),
        timeoutMs: input?.timeoutMs ?? 30_000,
        retry: { ...DEFAULT_RETRY, ...input?.retry },
        headers: input?.headers ?? {},
        debug: input?.debug ?? false,
        onRequest: input?.onRequest,
        onResponse: input?.onResponse,
    };
}
