export interface RetryConfig {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  backoffMultiplier: number;
  retryableStatuses: number[];
}

export interface ProsodyClientConfig {
  /** Organization API key (`psk_*`). Falls back to `PROSODY_API_KEY` or `PROSODYAI_API_KEY` when omitted. */
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  retry?: Partial<RetryConfig>;
  headers?: Record<string, string>;
  debug?: boolean;
  onRequest?: (url: string, init: RequestInit) => void;
  onResponse?: (url: string, response: Response) => void;
}

export const DEFAULT_BASE_URL = 'https://api.prosodyai.app';

export const DEFAULT_RETRY: RetryConfig = {
  maxRetries: 2,
  initialDelayMs: 500,
  maxDelayMs: 5000,
  backoffMultiplier: 2,
  retryableStatuses: [408, 429, 500, 502, 503, 504],
};

function envApiKey(): string {
  if (typeof process === 'undefined' || !process.env) return '';
  return (process.env.PROSODY_API_KEY || process.env.PROSODYAI_API_KEY || '').trim();
}

function normalizeBaseUrl(raw?: string): string {
  const url = (raw || DEFAULT_BASE_URL).trim();
  return url.replace(/\/+$/, '');
}

export function resolveConfig(input?: ProsodyClientConfig | string): {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  retry: RetryConfig;
  headers: Record<string, string>;
  debug: boolean;
  onRequest?: (url: string, init: RequestInit) => void;
  onResponse?: (url: string, response: Response) => void;
} {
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
    throw new Error(
      'ProsodyClient requires a non-empty apiKey (pass apiKey or set PROSODY_API_KEY)',
    );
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
