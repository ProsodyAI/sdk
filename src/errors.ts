export class ProsodyError extends Error {
  code?: string;
  requestId?: string;
  readonly isRetryable: boolean;

  constructor(
    public statusCode: number,
    message: string,
    public responseBody?: unknown,
    options?: { cause?: unknown; isRetryable?: boolean },
  ) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'ProsodyError';
    this.isRetryable = options?.isRetryable ?? (statusCode === 429 || statusCode >= 500);
  }
}

export class AuthenticationError extends ProsodyError {
  constructor(
    message = 'Invalid or missing API key',
    statusCode = 401,
    responseBody?: unknown,
  ) {
    super(statusCode, message, responseBody, { isRetryable: false });
    this.name = 'AuthenticationError';
  }
}

export class InsufficientCreditsError extends ProsodyError {
  balanceCents?: number;
  requiredCents?: number;
  billingUrl?: string;

  constructor(
    message = 'Insufficient credits',
    details?: {
      balanceCents?: number;
      requiredCents?: number;
      billingUrl?: string;
      responseBody?: unknown;
    },
  ) {
    super(402, message, details?.responseBody, { isRetryable: false });
    this.name = 'InsufficientCreditsError';
    this.balanceCents = details?.balanceCents;
    this.requiredCents = details?.requiredCents;
    this.billingUrl = details?.billingUrl;
  }
}

export class RateLimitError extends ProsodyError {
  retryAfterMs: number;

  constructor(
    retryAfterMs = 1000,
    message = 'Rate limit exceeded',
    responseBody?: unknown,
  ) {
    super(429, message, responseBody, { isRetryable: true });
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

export class ValidationError extends ProsodyError {
  constructor(
    message: string,
    public details?: Record<string, string[]>,
    responseBody?: unknown,
  ) {
    super(422, message, responseBody ?? details, { isRetryable: false });
    this.name = 'ValidationError';
  }
}

export class TimeoutError extends ProsodyError {
  constructor(message = 'Request timed out', cause?: unknown) {
    super(0, message, undefined, { cause, isRetryable: true });
    this.name = 'TimeoutError';
  }
}

export class ConnectionError extends ProsodyError {
  constructor(message = 'Failed to connect', cause?: unknown) {
    super(0, message, undefined, { cause, isRetryable: true });
    this.name = 'ConnectionError';
  }
}

interface ParsedEnvelope {
  message?: string;
  code?: string;
  requestId?: string;
  balanceCents?: number;
  requiredCents?: number;
  billingUrl?: string;
  details?: Record<string, string[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFastApiDetail(detail: unknown): {
  message?: string;
  details?: Record<string, string[]>;
} {
  if (typeof detail === 'string') return { message: detail };
  if (!Array.isArray(detail)) return {};
  const details: Record<string, string[]> = {};
  const messages: string[] = [];
  for (const item of detail) {
    if (!isRecord(item)) continue;
    const msg = typeof item.msg === 'string' ? item.msg : undefined;
    const loc = Array.isArray(item.loc)
      ? item.loc.map(String).join('.')
      : 'request';
    if (msg) {
      if (!details[loc]) details[loc] = [];
      details[loc].push(msg);
      messages.push(`${loc}: ${msg}`);
    }
  }
  return {
    message: messages.length > 0 ? messages.join('; ') : undefined,
    details: Object.keys(details).length > 0 ? details : undefined,
  };
}

function parseEnvelope(body: unknown): ParsedEnvelope {
  if (!isRecord(body)) return {};

  const out: ParsedEnvelope = {};
  const outerError = isRecord(body.error) ? body.error : undefined;
  // FastAPI's HTTPException handler wraps typed error bodies under `error.message.error`.
  const nestedWrapper = outerError && isRecord(outerError.message) ? outerError.message : undefined;
  const innerError = nestedWrapper && isRecord(nestedWrapper.error)
    ? nestedWrapper.error
    : nestedWrapper;

  const layers = [innerError, outerError, body].filter(isRecord);

  for (const layer of layers) {
    if (!out.message && typeof layer.message === 'string' && layer.message.trim()) {
      out.message = layer.message;
    }
    if (!out.code) {
      if (typeof layer.code === 'string' && layer.code.trim()) {
        out.code = layer.code;
      } else if (
        typeof layer.type === 'string'
        && layer.type !== 'api_error'
        && layer.type !== 'error'
        && layer.type.trim()
      ) {
        out.code = layer.type;
      }
    }
    if (!out.requestId && typeof layer.request_id === 'string' && layer.request_id.trim()) {
      out.requestId = layer.request_id;
    }
    if (out.balanceCents === undefined && typeof layer.balance_cents === 'number') {
      out.balanceCents = layer.balance_cents;
    }
    if (out.requiredCents === undefined && typeof layer.required_cents === 'number') {
      out.requiredCents = layer.required_cents;
    }
    if (!out.billingUrl && typeof layer.billing_url === 'string') {
      out.billingUrl = layer.billing_url;
    }
  }

  if (!out.message && typeof body.error === 'string') {
    out.message = body.error;
  }

  if (body.detail !== undefined) {
    const parsedDetail = parseFastApiDetail(body.detail);
    if (!out.message && parsedDetail.message) out.message = parsedDetail.message;
    if (parsedDetail.details) out.details = parsedDetail.details;
  }

  if (!out.details && isRecord(body.details)) {
    out.details = body.details as Record<string, string[]>;
  }

  return out;
}

function attachMeta(error: ProsodyError, parsed: ParsedEnvelope): ProsodyError {
  if (parsed.code) error.code = parsed.code;
  if (parsed.requestId) error.requestId = parsed.requestId;
  return error;
}

export function errorFromResponse(status: number, body: unknown): ProsodyError {
  const parsed = parseEnvelope(body);
  const message = parsed.message || `Request failed with status ${status}`;

  switch (status) {
    case 401:
    case 403:
      return attachMeta(new AuthenticationError(message, status, body), parsed);
    case 402:
      return attachMeta(
        new InsufficientCreditsError(message, {
          balanceCents: parsed.balanceCents,
          requiredCents: parsed.requiredCents,
          billingUrl: parsed.billingUrl,
          responseBody: body,
        }),
        parsed,
      );
    case 422:
      return attachMeta(new ValidationError(message, parsed.details, body), parsed);
    case 429: {
      const retryAfter = isRecord(body) && typeof body.retry_after_ms === 'number'
        ? body.retry_after_ms
        : 1000;
      return attachMeta(new RateLimitError(retryAfter, message, body), parsed);
    }
    default:
      return attachMeta(new ProsodyError(status, message, body), parsed);
  }
}

export function errorFromRealtimeEvent(payload: unknown): ProsodyError {
  const parsed = parseEnvelope(payload);
  const code = parsed.code;
  const message = parsed.message || 'Realtime stream error';
  const normalizedMsg = message.toLowerCase();

  if (code === 'insufficient_credits' || code === 'credits_required') {
    return attachMeta(
      new InsufficientCreditsError(message, {
        balanceCents: parsed.balanceCents,
        requiredCents: parsed.requiredCents,
        billingUrl: parsed.billingUrl,
        responseBody: payload,
      }),
      parsed,
    );
  }
  if (
    code === 'invalid_api_key'
    || code === 'authentication_failed'
    || code === 'unauthorized'
    || code === 'forbidden'
    || code === 'org_not_in_beta'
    || code === 'plan_required'
    || (!code && (
      normalizedMsg === 'invalid api key'
      || normalizedMsg === 'missing key'
      || normalizedMsg === 'invalid key'
    ))
  ) {
    const status = code === 'forbidden' || code === 'org_not_in_beta' || code === 'plan_required'
      ? 403
      : 401;
    return attachMeta(new AuthenticationError(message, status, payload), parsed);
  }
  if (code === 'unsupported_audio_format') {
    return attachMeta(new ValidationError(message, undefined, payload), parsed);
  }
  return attachMeta(new ProsodyError(0, message, payload), parsed);
}

export function errorFromRealtimeClose(code: number, reason = ''): ProsodyError {
  if (code === 4002) {
    const err = new InsufficientCreditsError(
      reason || 'Insufficient credits for realtime stream',
    );
    err.code = 'insufficient_credits';
    return err;
  }
  if (code === 4001 || code === 4003) {
    return new AuthenticationError(
      reason || `Realtime authentication failed (${code})`,
      code === 4003 ? 403 : 401,
    );
  }
  return new ConnectionError(
    reason || `ProsodyRealtimeStream closed before config_ack (${code})`,
  );
}
