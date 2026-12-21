import { patchJSON, postForm, postJSON, putJSON, request, requestJSON, requestVoid } from './http.js';
function endpoint(method, path) {
    return { method, path };
}
function control(path, method) {
    return { path, method };
}
/** The whole REST surface. Adding an endpoint is one entry here. */
export const endpoints = {
    analyzeAudio: endpoint('POST', '/v1/analyze/audio'),
    analyzeUrl: endpoint('POST', '/v1/analyze/url'),
    analyzeBase64: endpoint('POST', '/v1/analyze/base64'),
    submitCorrection: endpoint('POST', '/v1/feedback/correction'),
    submitSessionOutcome: endpoint('POST', '/v1/feedback/session_outcome'),
    listSpeakers: endpoint('GET', '/v1/voice/speakers'),
    renameSpeaker: endpoint('PATCH', '/v1/voice/speakers/{person_id}'),
    deleteSpeaker: endpoint('DELETE', '/v1/voice/speakers/{person_id}'),
    speakerTranscript: endpoint('GET', '/v1/voice/speakers/{person_id}/transcript'),
    previewEnrollment: endpoint('POST', '/v1/voice/enrollments/preview'),
    confirmEnrollment: endpoint('POST', '/v1/voice/enrollments/confirm'),
    voiceAuthenticationReleaseNotice: endpoint('GET', '/v1/voice/authentication-release-notice'),
    createVoiceAuthenticationRelease: endpoint('POST', '/v1/voice/authentication-releases'),
    memoryRecall: endpoint('POST', '/v1/memory/recall'),
    phoneticsIpa: endpoint('POST', '/v1/phonetics/ipa'),
    createRealtimeSession: endpoint('POST', '/v1/realtime/sessions'),
    createRealtimeCall: endpoint('POST', '/v1/realtime/calls'),
    endRealtimeCall: endpoint('DELETE', '/v1/realtime/calls/{session_id}'),
    streamHealth: endpoint('GET', '/v1/stream/health'),
    listStreamSessions: endpoint('GET', '/v1/stream/sessions'),
    listStreamHistory: endpoint('GET', '/v1/stream/history/{org_slug}'),
    getStreamTranscript: endpoint('GET', '/v1/stream/history/{org_slug}/{session_id}'),
    updateSynthesisReferenceConsent: endpoint('POST', '/v1/stream/sessions/{session_id}/synthesis-reference/consent'),
    listConnectors: endpoint('GET', '/v1/connectors'),
    startConnectorOAuth: endpoint('POST', '/v1/connectors/oauth/start'),
    completeConnectorOAuth: endpoint('POST', '/v1/connectors/oauth/complete'),
    putConnectorCredential: endpoint('PUT', '/v1/connectors/{secret_ref}/credential'),
    deleteConnector: endpoint('DELETE', '/v1/connectors/{secret_ref}'),
    testConnector: endpoint('POST', '/v1/connectors/{secret_ref}/test'),
    listAdapters: endpoint('GET', '/v1/adapters'),
    provisionAdapter: endpoint('POST', '/v1/adapters/provision'),
    getAdapterJob: endpoint('GET', '/v1/adapters/jobs/{job_id}'),
    publishAdapter: endpoint('POST', '/v1/adapters'),
    getAdapter: endpoint('GET', '/v1/adapters/{adapter_id}'),
    getAdapterVerification: endpoint('GET', '/v1/adapters/{adapter_id}/verification'),
    bindAdapter: endpoint('POST', '/v1/adapters/{adapter_id}/bind'),
    deleteAdapter: endpoint('DELETE', '/v1/adapters/{adapter_id}'),
    listKpiSchemas: endpoint('GET', '/v1/kpi/schemas'),
    createKpiSchema: endpoint('POST', '/v1/kpi/schemas'),
    getKpiSchema: endpoint('GET', '/v1/kpi/schemas/{schema_id}'),
    reviseKpiSchema: endpoint('PUT', '/v1/kpi/schemas/{schema_id}'),
    archiveKpiSchema: endpoint('DELETE', '/v1/kpi/schemas/{schema_id}'),
    listKpiAdapters: endpoint('GET', '/v1/kpi/adapters'),
    fitKpiAdapter: endpoint('POST', '/v1/kpi/adapters'),
    getSessionKpiLabels: endpoint('GET', '/v1/kpi/sessions/{session_id}/labels'),
    writeSessionKpiLabel: endpoint('PUT', '/v1/kpi/sessions/{session_id}/labels'),
    predictSessionKpi: endpoint('POST', '/v1/kpi/sessions/{session_id}/predictions'),
    listSessions: endpoint('GET', '/v1/sessions'),
    createSession: endpoint('POST', '/v1/sessions'),
    getSessionAnalysis: endpoint('GET', '/v1/sessions/{session_id}/analysis'),
    registerSessionAudio: endpoint('POST', '/v1/sessions/{session_id}/audio'),
    addSessionTranscript: endpoint('POST', '/v1/sessions/{session_id}/transcript'),
    health: endpoint('GET', '/health'),
    modelHealth: endpoint('GET', '/health/model'),
    putDirective: control('/v1/accounts/{account}/directives/{directive}', 'put'),
    listDirectives: control('/v1/accounts/{account}/directives', 'get'),
    putLexicon: control('/v1/accounts/{account}/lexicon', 'put'),
    createBundle: control('/v1/accounts/{account}/bundles', 'post'),
    getBundle: control('/v1/accounts/{account}/bundles/{bundle}', 'get'),
    putPolicy: control('/v1/accounts/{account}/policies/{policy}', 'put'),
    getPolicy: control('/v1/accounts/{account}/policies/{policy}', 'get'),
    getCallState: control('/v1/calls/{call}/state', 'get'),
    listTransitions: control('/v1/calls/{call}/transitions', 'get'),
    createAgent: control('/v1/accounts/{account}/agents', 'post'),
    updateAgent: control('/v1/accounts/{account}/agents/{agent}', 'patch'),
    getAgent: control('/v1/accounts/{account}/agents/{agent}', 'get'),
    listAgents: control('/v1/accounts/{account}/agents', 'get'),
    getSimulationDeck: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/deck', 'get'),
    putSimulationDeck: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/deck', 'put'),
    listSimulationRuns: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs', 'get'),
    createSimulationRun: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs', 'post'),
    getSimulationRun: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}', 'get'),
    putSimulationRun: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}', 'put'),
    postSimulationSample: control('/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}/samples', 'post'),
    listAccounts: control('/v1/accounts', 'get'),
    upsertAccount: control('/v1/accounts/{account}', 'put'),
    getAccount: control('/v1/accounts/{account}', 'get'),
    setAccountLimits: control('/v1/accounts/{account}/limits', 'put'),
    assignPhoneNumber: control('/v1/accounts/{account}/phone-numbers', 'post'),
    listPhoneNumbers: control('/v1/accounts/{account}/phone-numbers', 'get'),
    getPhoneNumber: control('/v1/accounts/{account}/phone-numbers/{number}', 'get'),
    unassignPhoneNumber: control('/v1/accounts/{account}/phone-numbers/{number}', 'delete'),
    listKnowledgeBases: control('/v1/knowledge-bases', 'get'),
    getKnowledgeBase: control('/v1/knowledge-bases/{name}', 'get'),
    putKnowledgeBase: control('/v1/knowledge-bases/{name}', 'put'),
    deleteKnowledgeBase: control('/v1/knowledge-bases/{name}', 'delete'),
    listKnowledgeDocuments: control('/v1/knowledge-bases/{name}/documents', 'get'),
    addKnowledgeDocument: control('/v1/knowledge-bases/{name}/documents', 'post'),
    deleteKnowledgeDocument: control('/v1/knowledge-bases/{name}/documents/{document_id}', 'delete'),
    searchKnowledgeBase: control('/v1/knowledge-bases/{name}/search', 'post'),
    listSkills: control('/v1/skills', 'get'),
    getSkill: control('/v1/skills/{name}', 'get'),
    putSkill: control('/v1/skills/{name}', 'put'),
    deleteSkill: control('/v1/skills/{name}', 'delete'),
    listPlugins: control('/v1/plugins', 'get'),
    getPlugin: control('/v1/plugins/{name}', 'get'),
    putPlugin: control('/v1/plugins/{name}', 'put'),
    deletePlugin: control('/v1/plugins/{name}', 'delete'),
};
function fillTemplate(template, params) {
    return template.replace(/\{([a-z_]+)\}/g, (_, name) => {
        const value = params[name];
        if (!value)
            throw new Error(`${template} needs ${name}`);
        return encodeURIComponent(value);
    });
}
function versionOf(etag) {
    if (!etag)
        return null;
    const version = Number(etag.replace(/^W\//, '').replace(/"/g, ''));
    return Number.isInteger(version) ? version : null;
}
export async function callControl(route, opts, call, signal) {
    const query = call.query
        ? new URLSearchParams(Object.entries(call.query)
            .filter(([, value]) => value !== undefined && value !== null)
            .map(([key, value]) => [key, String(value)])).toString()
        : '';
    const pathParams = (call.path ?? {});
    const path = `${fillTemplate(route.path, pathParams)}${query ? `?${query}` : ''}`;
    const headers = {};
    if (call.body !== undefined)
        headers['Content-Type'] = 'application/json';
    if (call.ifMatch !== undefined)
        headers['If-Match'] = `"${call.ifMatch}"`;
    if (call.ifNoneMatch)
        headers['If-None-Match'] = '*';
    if (call.idempotencyKey)
        headers['Idempotency-Key'] = call.idempotencyKey;
    const response = await request(route.method.toUpperCase(), path, opts, call.body === undefined ? null : JSON.stringify(call.body), headers, signal);
    return {
        body: (response.status === 204 ? undefined : await response.json()),
        version: versionOf(response.headers.get('etag')),
        replayed: response.headers.get('idempotent-replayed') === 'true',
        requestId: response.headers.get('x-request-id'),
    };
}
export function callJSON(target, opts, payload, signal, params) {
    const path = params ? fillTemplate(target.path, params) : target.path;
    return postJSON(path, opts, payload, signal);
}
export function callPostVoid(target, opts, params, payload, signal) {
    return requestVoid('POST', fillTemplate(target.path, params), opts, JSON.stringify(payload), { 'Content-Type': 'application/json' }, signal);
}
export function callPut(target, opts, params, payload, signal) {
    return putJSON(fillTemplate(target.path, params), opts, payload, signal);
}
export function callPatch(target, opts, params, payload, signal) {
    return patchJSON(fillTemplate(target.path, params), opts, payload, signal);
}
export function callDelete(target, opts, params, signal) {
    return requestJSON('DELETE', fillTemplate(target.path, params), opts, null, undefined, signal);
}
export function callDeleteVoid(target, opts, params, signal) {
    return requestVoid('DELETE', fillTemplate(target.path, params), opts, null, undefined, signal);
}
export function callForm(target, opts, formData, signal) {
    return postForm(target.path, opts, formData, signal);
}
export function callQuery(target, opts, query, signal, params) {
    const basePath = params ? fillTemplate(target.path, params) : target.path;
    const searchParams = new URLSearchParams();
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value === undefined || value === null)
                continue;
            if (Array.isArray(value)) {
                for (const item of value)
                    searchParams.append(key, item);
            }
            else {
                searchParams.append(key, String(value));
            }
        }
    }
    const search = searchParams.toString();
    const path = search ? `${basePath}?${search}` : basePath;
    return requestJSON(target.method, path, opts, null, undefined, signal);
}
