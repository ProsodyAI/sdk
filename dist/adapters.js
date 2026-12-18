import { callDelete, callJSON, callQuery, endpoints } from './endpoints.js';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JOB_ID_RE = /^adpjob_[A-Za-z0-9_-]{8,64}$/;
/** Validated canonical RFC 4122 Dynamic Adapter UUID handle. */
export class AdapterUuid {
    #value;
    constructor(value) {
        this.#value = value;
        Object.freeze(this);
    }
    static parse(raw) {
        if (raw instanceof AdapterUuid)
            return raw;
        const cleaned = raw.trim().toLowerCase();
        if (!UUID_RE.test(cleaned)) {
            throw new Error(`Invalid canonical adapter UUID: "${raw}"`);
        }
        return new AdapterUuid(cleaned);
    }
    get value() {
        return this.#value;
    }
    get connectorId() {
        return `adp_${this.#value}`;
    }
    toString() {
        return this.#value;
    }
    toJSON() {
        return this.#value;
    }
}
/** Validated Dynamic Adapter provisioning job handle (`adpjob_<ulid>`). */
export class AdapterJobId {
    #value;
    constructor(value) {
        this.#value = value;
        Object.freeze(this);
    }
    static parse(raw) {
        if (raw instanceof AdapterJobId)
            return raw;
        const cleaned = raw.trim();
        if (!JOB_ID_RE.test(cleaned)) {
            throw new Error(`Invalid adapter job ID: "${raw}"`);
        }
        return new AdapterJobId(cleaned);
    }
    get value() {
        return this.#value;
    }
    toString() {
        return this.#value;
    }
    toJSON() {
        return this.#value;
    }
}
/**
 * Typed client for ProsodyAI's Offline Dynamic Adapter Sandbox (`/v1/adapters/*`)
 * across all four customer extension sources (`connector`, `plugin`, `skill`, `repository`).
 *
 * Customers submit structured intent (`provision`) or sandbox-verified bundles (`publish`);
 * ProsodyAI mints canonical `adapter_id` UUIDs and `canonical_url` endpoints automatically.
 */
export class AdaptersClient {
    opts;
    constructor(opts) {
        this.opts = opts;
    }
    list(signal) {
        return callQuery(endpoints.listAdapters, this.opts, undefined, signal);
    }
    provision(request, signal) {
        return callJSON(endpoints.provisionAdapter, this.opts, request, signal);
    }
    getJob(jobId, signal) {
        const parsed = AdapterJobId.parse(jobId);
        return callQuery(endpoints.getAdapterJob, this.opts, undefined, signal, { job_id: parsed.value });
    }
    publish(request, signal) {
        return callJSON(endpoints.publishAdapter, this.opts, request, signal);
    }
    get(adapterId, signal) {
        const parsed = AdapterUuid.parse(adapterId);
        return callQuery(endpoints.getAdapter, this.opts, undefined, signal, { adapter_id: parsed.value });
    }
    getVerification(adapterId, signal) {
        const parsed = AdapterUuid.parse(adapterId);
        return callQuery(endpoints.getAdapterVerification, this.opts, undefined, signal, {
            adapter_id: parsed.value,
        });
    }
    bind(adapterId, request, signal) {
        const parsed = AdapterUuid.parse(adapterId);
        return callJSON(endpoints.bindAdapter, this.opts, request, signal, { adapter_id: parsed.value });
    }
    delete(adapterId, signal) {
        const parsed = AdapterUuid.parse(adapterId);
        return callDelete(endpoints.deleteAdapter, this.opts, { adapter_id: parsed.value }, signal);
    }
}
