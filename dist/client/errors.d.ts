export declare class ProsodyError extends Error {
    statusCode: number;
    responseBody?: unknown | undefined;
    code?: string;
    requestId?: string;
    readonly isRetryable: boolean;
    constructor(statusCode: number, message: string, responseBody?: unknown | undefined, options?: {
        cause?: unknown;
        isRetryable?: boolean;
    });
}
export declare class AuthenticationError extends ProsodyError {
    constructor(message?: string, statusCode?: number, responseBody?: unknown);
}
export declare class InsufficientCreditsError extends ProsodyError {
    balanceCents?: number;
    requiredCents?: number;
    billingUrl?: string;
    constructor(message?: string, details?: {
        balanceCents?: number;
        requiredCents?: number;
        billingUrl?: string;
        responseBody?: unknown;
    });
}
export declare class RateLimitError extends ProsodyError {
    retryAfterMs: number;
    constructor(retryAfterMs?: number, message?: string, responseBody?: unknown);
}
export declare class ValidationError extends ProsodyError {
    details?: Record<string, string[]> | undefined;
    constructor(message: string, details?: Record<string, string[]> | undefined, responseBody?: unknown);
}
export declare class TimeoutError extends ProsodyError {
    constructor(message?: string, cause?: unknown);
}
export declare class ConnectionError extends ProsodyError {
    constructor(message?: string, cause?: unknown);
}
export declare function errorFromResponse(status: number, body: unknown): ProsodyError;
export declare function errorFromRealtimeEvent(payload: unknown): ProsodyError;
export declare function errorFromRealtimeClose(code: number, reason?: string): ProsodyError;
