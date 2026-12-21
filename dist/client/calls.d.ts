import { type RequestOptions } from './http.js';
import type { components } from '../types/control.js';
type Schemas = components['schemas'];
export type CallLogSummary = Schemas['CallLogSummary'];
export type CallLogEventRow = Schemas['CallLogEventRow'];
export type CallLogEvents = Schemas['CallLogEventsResponse'];
export type CallLogEventDetail = Schemas['CallLogEventDetailResponse'];
export type CallLogList = Schemas['CallLogListResponse'];
export interface CallLookup {
    readonly account_id?: string;
    readonly date?: string;
}
export interface CallEventQuery extends CallLookup {
    readonly kinds?: readonly CallLogEventRow['kind'][];
    readonly origins?: readonly CallLogEventRow['origin'][];
    readonly speaker_id?: string;
    readonly search?: string;
    readonly after_ms?: number;
    readonly before_ms?: number;
    readonly cursor?: number;
    readonly limit?: number;
}
export interface CallAudioQuery extends CallLookup {
    readonly download?: boolean;
}
export declare class CallsClient {
    private readonly opts;
    constructor(opts: RequestOptions);
    list(accountId: string, query: {
        readonly date: string;
        readonly limit?: number;
        readonly cursor?: string;
    }, signal?: AbortSignal): Promise<CallLogList>;
    summary(callId: string, query?: CallLookup, signal?: AbortSignal): Promise<CallLogSummary>;
    events(callId: string, query?: CallEventQuery, signal?: AbortSignal): Promise<CallLogEvents>;
    event(callId: string, eventId: string, query?: CallLookup & {
        readonly context_window?: number;
    }, signal?: AbortSignal): Promise<CallLogEventDetail>;
    /** Original recording. Seek using the event's recorded span, when present. */
    audio(callId: string, query?: CallAudioQuery, signal?: AbortSignal): Promise<Response>;
    private json;
}
export {};
