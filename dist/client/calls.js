import { request, requestJSON } from './http.js';
function withQuery(path, query) {
    const search = new URLSearchParams();
    for (const [key, val] of Object.entries(query)) {
        if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
            search.set(key, String(val));
        }
        else if (Array.isArray(val)) {
            for (const item of val)
                if (typeof item === 'string')
                    search.append(key, item);
        }
    }
    return search.size ? `${path}?${search}` : path;
}
const callPath = (callId) => `/v1/calls/${encodeURIComponent(callId)}`;
export class CallsClient {
    opts;
    constructor(opts) {
        this.opts = opts;
    }
    list(accountId, query, signal) {
        return this.json(`/v1/accounts/${encodeURIComponent(accountId)}/calls/logs`, query, signal);
    }
    summary(callId, query = {}, signal) {
        return this.json(`${callPath(callId)}/logs`, query, signal);
    }
    events(callId, query = {}, signal) {
        return this.json(`${callPath(callId)}/events`, query, signal);
    }
    event(callId, eventId, query = {}, signal) {
        return this.json(`${callPath(callId)}/events/${encodeURIComponent(eventId)}`, query, signal);
    }
    /** Original recording. Seek using the event's recorded span, when present. */
    audio(callId, query = {}, signal) {
        return request('GET', withQuery(`${callPath(callId)}/audio`, query), this.opts, undefined, undefined, signal);
    }
    json(path, query, signal) {
        return requestJSON('GET', withQuery(path, query), this.opts, undefined, undefined, signal);
    }
}
