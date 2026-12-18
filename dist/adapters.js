import { callDelete, callJSON, callQuery, endpoints } from './endpoints.js';
/**
 * Typed client for ProsodyAI's Offline Dynamic Adapter Sandbox (`/v1/adapters/*`).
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
        if (!jobId)
            throw new Error('adapters.getJob requires jobId');
        return callQuery(endpoints.getAdapterJob, this.opts, undefined, signal, { job_id: jobId });
    }
    publish(request, signal) {
        return callJSON(endpoints.publishAdapter, this.opts, request, signal);
    }
    get(adapterId, signal) {
        if (!adapterId)
            throw new Error('adapters.get requires adapterId');
        return callQuery(endpoints.getAdapter, this.opts, undefined, signal, { adapter_id: adapterId });
    }
    getVerification(adapterId, signal) {
        if (!adapterId)
            throw new Error('adapters.getVerification requires adapterId');
        return callQuery(endpoints.getAdapterVerification, this.opts, undefined, signal, { adapter_id: adapterId });
    }
    bind(adapterId, request, signal) {
        if (!adapterId)
            throw new Error('adapters.bind requires adapterId');
        return callJSON(endpoints.bindAdapter, this.opts, request, signal, { adapter_id: adapterId });
    }
    delete(adapterId, signal) {
        if (!adapterId)
            throw new Error('adapters.delete requires adapterId');
        return callDelete(endpoints.deleteAdapter, this.opts, { adapter_id: adapterId }, signal);
    }
}
