import type { RetryConfig } from './config.js';
import { errorFromResponse, ProsodyError, TimeoutError, ConnectionError, RateLimitError } from './errors.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function combineSignals(
  external: AbortSignal | undefined,
  internal: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  if (!external) {
    return { signal: internal, cleanup: () => {} };
  }
  if (typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any([external, internal]), cleanup: () => {} };
  }
  // Node 18 fallback: forward either signal into a combined AbortController.
  const combined = new AbortController();
  const forward = (src: AbortSignal) => () => combined.abort(src.reason);
  if (external.aborted) {
    combined.abort(external.reason);
    return { signal: combined.signal, cleanup: () => {} };
  }
  if (internal.aborted) {
    combined.abort(internal.reason);
    return { signal: combined.signal, cleanup: () => {} };
  }
  const onExternal = forward(external);
  const onInternal = forward(internal);
  external.addEventListener('abort', onExternal, { once: true });
  internal.addEventListener('abort', onInternal, { once: true });
  return {
    signal: combined.signal,
    cleanup: () => {
      external.removeEventListener('abort', onExternal);
      internal.removeEventListener('abort', onInternal);
    },
  };
}

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}

export interface RequestOptions {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  retry: RetryConfig;
  headers: Record<string, string>;
  debug: boolean;
  onRequest?: (url: string, init: RequestInit) => void;
  onResponse?: (url: string, response: Response) => void;
}

export async function request(
  method: string,
  path: string,
  opts: RequestOptions,
  body?: BodyInit | null,
  extraHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<Response> {
  const url = `${opts.baseUrl}${path}`;
  const headers: Record<string, string> = {
    'X-API-Key': opts.apiKey,
    ...opts.headers,
    ...extraHeaders,
  };

  const init: RequestInit = { method, headers, body };

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= opts.retry.maxRetries; attempt++) {
    const controller = new AbortController();
    const { signal: combinedSignal, cleanup } = combineSignals(signal, controller.signal);

    const timeout = setTimeout(() => controller.abort(), opts.timeoutMs);

    try {
      if (opts.debug) {
        console.debug(`[prosody] ${method} ${url} (attempt ${attempt + 1})`);
      }
      opts.onRequest?.(url, init);

      const response = await fetch(url, { ...init, signal: combinedSignal });
      clearTimeout(timeout);
      cleanup();

      opts.onResponse?.(url, response);

      if (response.ok) return response;

      const responseBody = await response.json().catch(() => ({}));

      if (!opts.retry.retryableStatuses.includes(response.status) || attempt === opts.retry.maxRetries) {
        throw errorFromResponse(response.status, responseBody);
      }

      lastError = errorFromResponse(response.status, responseBody);

      if (response.status === 429) {
        const headerMs = parseRetryAfterMs(response.headers.get('retry-after'));
        const bodyRetryMs =
          typeof responseBody?.retry_after_ms === 'number' && Number.isFinite(responseBody.retry_after_ms)
            ? responseBody.retry_after_ms
            : null;
        const retryAfter = bodyRetryMs ?? headerMs ?? (lastError as RateLimitError).retryAfterMs;
        await sleep(retryAfter);
        continue;
      }
    } catch (err: any) {
      clearTimeout(timeout);
      cleanup();

      if (err?.name === 'AbortError') {
        if (signal?.aborted) throw err;
        throw new TimeoutError(`Request timed out after ${opts.timeoutMs}ms`);
      }

      if (err instanceof ProsodyError) {
        throw err;
      }

      if (attempt === opts.retry.maxRetries) {
        throw new ConnectionError(err?.message || 'Failed to connect');
      }

      lastError = err;
    }

    const delay = Math.min(
      opts.retry.initialDelayMs * Math.pow(opts.retry.backoffMultiplier, attempt),
      opts.retry.maxDelayMs,
    );
    if (opts.debug) {
      console.debug(`[prosody] Retry in ${delay}ms (attempt ${attempt + 1}/${opts.retry.maxRetries + 1})`);
    }
    await sleep(delay);
  }

  throw lastError || new ConnectionError();
}

export async function requestJSON<T>(
  method: string,
  path: string,
  opts: RequestOptions,
  body?: BodyInit | null,
  extraHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await request(method, path, opts, body, extraHeaders, signal);
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json();
}

export async function requestVoid(
  method: string,
  path: string,
  opts: RequestOptions,
  body?: BodyInit | null,
  extraHeaders?: Record<string, string>,
  signal?: AbortSignal,
): Promise<void> {
  await request(method, path, opts, body, extraHeaders, signal);
}

export async function postJSON<T>(
  path: string,
  opts: RequestOptions,
  payload: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return requestJSON<T>('POST', path, opts, JSON.stringify(payload), { 'Content-Type': 'application/json' }, signal);
}

export async function patchJSON<T>(
  path: string,
  opts: RequestOptions,
  payload: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return requestJSON<T>('PATCH', path, opts, JSON.stringify(payload), { 'Content-Type': 'application/json' }, signal);
}

export async function putJSON<T>(
  path: string,
  opts: RequestOptions,
  payload: unknown,
  signal?: AbortSignal,
): Promise<T> {
  return requestJSON<T>('PUT', path, opts, JSON.stringify(payload), { 'Content-Type': 'application/json' }, signal);
}

export async function postForm<T>(
  path: string,
  opts: RequestOptions,
  formData: FormData,
  signal?: AbortSignal,
): Promise<T> {
  return requestJSON<T>('POST', path, opts, formData, undefined, signal);
}
