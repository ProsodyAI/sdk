import { request, requestJSON, type RequestOptions } from './http.js';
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

function withQuery(path: string, query: object): string {
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(query)) {
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      search.set(key, String(val));
    } else if (Array.isArray(val)) {
      for (const item of val) if (typeof item === 'string') search.append(key, item);
    }
  }
  return search.size ? `${path}?${search}` : path;
}

const callPath = (callId: string) => `/v1/calls/${encodeURIComponent(callId)}`;

export class CallsClient {
  constructor(private readonly opts: RequestOptions) {}

  list(accountId: string, query: { readonly date: string; readonly limit?: number; readonly cursor?: string }, signal?: AbortSignal): Promise<CallLogList> {
    return this.json(`/v1/accounts/${encodeURIComponent(accountId)}/calls/logs`, query, signal);
  }

  summary(callId: string, query: CallLookup = {}, signal?: AbortSignal): Promise<CallLogSummary> {
    return this.json(`${callPath(callId)}/logs`, query, signal);
  }

  events(callId: string, query: CallEventQuery = {}, signal?: AbortSignal): Promise<CallLogEvents> {
    return this.json(`${callPath(callId)}/events`, query, signal);
  }

  event(callId: string, eventId: string, query: CallLookup & { readonly context_window?: number } = {}, signal?: AbortSignal): Promise<CallLogEventDetail> {
    return this.json(`${callPath(callId)}/events/${encodeURIComponent(eventId)}`, query, signal);
  }

  /** Original recording. Seek using the event's recorded span, when present. */
  audio(callId: string, query: CallAudioQuery = {}, signal?: AbortSignal): Promise<Response> {
    return request('GET', withQuery(`${callPath(callId)}/audio`, query), this.opts, undefined, undefined, signal);
  }

  private json<T>(path: string, query: object, signal?: AbortSignal): Promise<T> {
    return requestJSON('GET', withQuery(path, query), this.opts, undefined, undefined, signal);
  }

}
