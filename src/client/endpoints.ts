import type { RequestOptions } from './http.js';
import { patchJSON, postForm, postJSON, putJSON, request, requestJSON, requestVoid } from './http.js';
import type { components, paths } from '../types/control.js';
import type { RecallResult } from '../types/memory.js';
import type { IpaTranscription } from '../types/phonetics.js';
import type {
  SpeakerDirectoryResult,
  VoiceEnrollmentPreview,
  VoiceEnrollmentResult,
} from '../types/index.js';

type Schemas = components['schemas'];

/**
 * One REST endpoint: method, path, and response type. The response type rides
 * along as a phantom so call sites stay typed from the table alone.
 */
export interface Endpoint<Response> {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly path: string;
  readonly response?: Response;
}

function endpoint<Response>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string): Endpoint<Response> {
  return { method, path };
}

export type ControlMethod = 'get' | 'put' | 'post' | 'patch' | 'delete';

type Operation<P extends keyof paths, M extends ControlMethod> = NonNullable<paths[P][M]>;

type Declared<P extends keyof paths, M extends ControlMethod> = [Operation<P, M>] extends [never] ? never : M;

export interface ControlRoute<P extends keyof paths = keyof paths, M extends ControlMethod = ControlMethod> {
  readonly path: P;
  readonly method: M;
}

function control<P extends keyof paths, M extends ControlMethod>(path: P, method: Declared<P, M>): ControlRoute<P, M> {
  return { path, method };
}

type Json<Content> = Content extends { content: { 'application/json': infer Body } } ? Body : never;

type Success<Responses> = Responses extends { 200: infer Ok }
  ? Json<Ok>
  : Responses extends { 201: infer Created }
    ? Json<Created>
    : Responses extends { 202: infer Accepted }
      ? Json<Accepted>
      : Responses extends { 204: unknown }
        ? void
        : never;

export type ControlResponse<R extends ControlRoute> =
  Operation<R['path'], R['method']> extends { responses: infer Responses } ? Success<Responses> : never;

export type ControlBody<R extends ControlRoute> =
  Operation<R['path'], R['method']> extends { requestBody?: infer Req } ? Json<NonNullable<Req>> : never;

export type ControlPath<R extends ControlRoute> =
  Operation<R['path'], R['method']> extends { parameters: { path: infer Params } } ? Params : never;

export type ControlQuery<R extends ControlRoute> =
  Operation<R['path'], R['method']> extends { parameters: { query?: infer Query } } ? NonNullable<Query> : never;

export type ControlCall<R extends ControlRoute> = {
  query?: ControlQuery<R>;
  body?: ControlBody<R>;
  ifMatch?: number;
  ifNoneMatch?: boolean;
  idempotencyKey?: string;
} & ([ControlPath<R>] extends [never] ? { path?: never } : { path: ControlPath<R> });

export interface ControlResult<Body> {
  body: Body;
  version: number | null;
  replayed: boolean;
  requestId: string | null;
}

export interface StreamHealthResponse {
  status: string;
  active_sessions: number;
}

export interface ActiveStreamSession {
  session_id: string;
  org_id: string | null;
  org_slug: string | null;
  created_at: number;
  updated_at: number;
  frames_processed: number;
  last_text: string;
  duration_seconds: number;
}

export interface ActiveStreamSessionsResponse {
  sessions: ActiveStreamSession[];
}

export interface SynthesisReferenceConsentResponse {
  type: 'synthesis_reference.consent_ack';
  version: string;
  ok: boolean;
  action: 'grant' | 'withdraw';
  session_id: string;
  speaker_id: string;
  status: Record<string, unknown>;
}

/** The whole REST surface. Adding an endpoint is one entry here. */
export const endpoints = {
  analyzeAudio: endpoint<Record<string, unknown>>('POST', '/v1/analyze/audio'),
  analyzeUrl: endpoint<Record<string, unknown>>('POST', '/v1/analyze/url'),
  analyzeBase64: endpoint<Record<string, unknown>>('POST', '/v1/analyze/base64'),
  submitCorrection: endpoint<{ status: string }>('POST', '/v1/feedback/correction'),
  submitSessionOutcome: endpoint<{ status: string }>('POST', '/v1/feedback/session_outcome'),
  listSpeakers: endpoint<SpeakerDirectoryResult>('GET', '/v1/voice/speakers'),
  renameSpeaker: endpoint<Schemas['RenameSpeakerResponse']>('PATCH', '/v1/voice/speakers/{person_id}'),
  deleteSpeaker: endpoint<Schemas['DeleteSpeakerResponse']>('DELETE', '/v1/voice/speakers/{person_id}'),
  speakerTranscript: endpoint<Schemas['SpeakerTranscriptResponse']>('GET', '/v1/voice/speakers/{person_id}/transcript'),
  previewEnrollment: endpoint<VoiceEnrollmentPreview>('POST', '/v1/voice/enrollments/preview'),
  confirmEnrollment: endpoint<VoiceEnrollmentResult>('POST', '/v1/voice/enrollments/confirm'),
  voiceAuthenticationReleaseNotice: endpoint<Schemas['VoiceAuthenticationNotice']>('GET', '/v1/voice/authentication-release-notice'),
  createVoiceAuthenticationRelease: endpoint<Schemas['VoiceAuthenticationRelease']>('POST', '/v1/voice/authentication-releases'),
  memoryRecall: endpoint<RecallResult>('POST', '/v1/memory/recall'),
  phoneticsIpa: endpoint<IpaTranscription>('POST', '/v1/phonetics/ipa'),
  createRealtimeSession: endpoint<Schemas['RealtimeSessionCreateResponse']>('POST', '/v1/realtime/sessions'),
  createRealtimeCall: endpoint<Schemas['RealtimeCallCreateResponse']>('POST', '/v1/realtime/calls'),
  endRealtimeCall: endpoint<void>('DELETE', '/v1/realtime/calls/{session_id}'),
  streamHealth: endpoint<StreamHealthResponse>('GET', '/v1/stream/health'),
  listStreamSessions: endpoint<ActiveStreamSessionsResponse>('GET', '/v1/stream/sessions'),
  listStreamHistory: endpoint<Schemas['StoredSessionList']>('GET', '/v1/stream/history/{org_slug}'),
  getStreamTranscript: endpoint<Schemas['StoredTranscript']>('GET', '/v1/stream/history/{org_slug}/{session_id}'),
  updateSynthesisReferenceConsent: endpoint<SynthesisReferenceConsentResponse>('POST', '/v1/stream/sessions/{session_id}/synthesis-reference/consent'),
  listConnectors: endpoint<Schemas['ConnectorListResponse']>('GET', '/v1/connectors'),
  startConnectorOAuth: endpoint<Schemas['ConnectorOAuthStartResponse']>('POST', '/v1/connectors/oauth/start'),
  completeConnectorOAuth: endpoint<Schemas['ConnectorOAuthCompleteResponse']>('POST', '/v1/connectors/oauth/complete'),
  putConnectorCredential: endpoint<Schemas['ConnectorStatus']>('PUT', '/v1/connectors/{secret_ref}/credential'),
  deleteConnector: endpoint<Schemas['ConnectorStatus']>('DELETE', '/v1/connectors/{secret_ref}'),
  testConnector: endpoint<Schemas['ConnectorTestResponse']>('POST', '/v1/connectors/{secret_ref}/test'),
  listAdapters: endpoint<Schemas['AdapterListResponse']>('GET', '/v1/adapters'),
  provisionAdapter: endpoint<Schemas['AdapterProvisionJobOut']>('POST', '/v1/adapters/provision'),
  getAdapterJob: endpoint<Schemas['AdapterProvisionJobOut']>('GET', '/v1/adapters/jobs/{job_id}'),
  publishAdapter: endpoint<Schemas['AdapterRecord']>('POST', '/v1/adapters'),
  getAdapter: endpoint<Schemas['AdapterRecord']>('GET', '/v1/adapters/{adapter_id}'),
  getAdapterVerification: endpoint<Schemas['AdapterVerificationResponse']>('GET', '/v1/adapters/{adapter_id}/verification'),
  bindAdapter: endpoint<Schemas['AdapterBindResponse']>('POST', '/v1/adapters/{adapter_id}/bind'),
  deleteAdapter: endpoint<Schemas['AdapterDeleteResponse']>('DELETE', '/v1/adapters/{adapter_id}'),
  listKpiSchemas: endpoint<Schemas['KpiSchemaListOut']>('GET', '/v1/kpi/schemas'),
  createKpiSchema: endpoint<Schemas['KpiSchemaOut']>('POST', '/v1/kpi/schemas'),
  getKpiSchema: endpoint<Schemas['KpiSchemaOut']>('GET', '/v1/kpi/schemas/{schema_id}'),
  reviseKpiSchema: endpoint<Schemas['KpiSchemaOut']>('PUT', '/v1/kpi/schemas/{schema_id}'),
  archiveKpiSchema: endpoint<void>('DELETE', '/v1/kpi/schemas/{schema_id}'),
  listKpiAdapters: endpoint<Schemas['KpiAdapterListOut']>('GET', '/v1/kpi/adapters'),
  fitKpiAdapter: endpoint<Schemas['KpiAdapterOut']>('POST', '/v1/kpi/adapters'),
  getSessionKpiLabels: endpoint<Schemas['KpiSessionLabelsOut']>('GET', '/v1/kpi/sessions/{session_id}/labels'),
  writeSessionKpiLabel: endpoint<Schemas['KpiLabelOut']>('PUT', '/v1/kpi/sessions/{session_id}/labels'),
  predictSessionKpi: endpoint<Schemas['KpiPredictionRunOut']>('POST', '/v1/kpi/sessions/{session_id}/predictions'),
  listSessions: endpoint<Schemas['ListSessionsResponse']>('GET', '/v1/sessions'),
  createSession: endpoint<Schemas['CreateSessionResponse']>('POST', '/v1/sessions'),
  getSessionAnalysis: endpoint<Schemas['SessionAnalysisResponse']>('GET', '/v1/sessions/{session_id}/analysis'),
  registerSessionAudio: endpoint<void>('POST', '/v1/sessions/{session_id}/audio'),
  addSessionTranscript: endpoint<void>('POST', '/v1/sessions/{session_id}/transcript'),
  health: endpoint<{ status: string }>('GET', '/health'),
  modelHealth: endpoint<Record<string, unknown>>('GET', '/health/model'),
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
} as const;

function fillTemplate(template: string, params: Record<string, string>): string {
  return template.replace(/\{([a-z_]+)\}/g, (_, name: string) => {
    const value = params[name];
    if (!value) throw new Error(`${template} needs ${name}`);
    return encodeURIComponent(value);
  });
}

function versionOf(etag: string | null): number | null {
  if (!etag) return null;
  const version = Number(etag.replace(/^W\//, '').replace(/"/g, ''));
  return Number.isInteger(version) ? version : null;
}

export async function callControl<R extends ControlRoute>(
  route: R,
  opts: RequestOptions,
  call: ControlCall<R>,
  signal?: AbortSignal,
): Promise<ControlResult<ControlResponse<R>>> {
  const query = call.query
    ? new URLSearchParams(
        Object.entries(call.query as Record<string, unknown>)
          .filter(([, value]) => value !== undefined && value !== null)
          .map(([key, value]) => [key, String(value)]),
      ).toString()
    : '';
  const pathParams = (call.path ?? {}) as Record<string, string>;
  const path = `${fillTemplate(route.path, pathParams)}${query ? `?${query}` : ''}`;
  const headers: Record<string, string> = {};
  if (call.body !== undefined) headers['Content-Type'] = 'application/json';
  if (call.ifMatch !== undefined) headers['If-Match'] = `"${call.ifMatch}"`;
  if (call.ifNoneMatch) headers['If-None-Match'] = '*';
  if (call.idempotencyKey) headers['Idempotency-Key'] = call.idempotencyKey;
  const response = await request(
    route.method.toUpperCase(),
    path,
    opts,
    call.body === undefined ? null : JSON.stringify(call.body),
    headers,
    signal,
  );
  return {
    body: (response.status === 204 ? undefined : await response.json()) as ControlResponse<R>,
    version: versionOf(response.headers.get('etag')),
    replayed: response.headers.get('idempotent-replayed') === 'true',
    requestId: response.headers.get('x-request-id'),
  };
}

export function callJSON<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  payload: unknown,
  signal?: AbortSignal,
  params?: Record<string, string>,
): Promise<Response> {
  const path = params ? fillTemplate(target.path, params) : target.path;
  return postJSON<Response>(path, opts, payload, signal);
}

export function callPostVoid(
  target: Endpoint<void>,
  opts: RequestOptions,
  params: Record<string, string>,
  payload: unknown,
  signal?: AbortSignal,
): Promise<void> {
  return requestVoid(
    'POST',
    fillTemplate(target.path, params),
    opts,
    JSON.stringify(payload),
    { 'Content-Type': 'application/json' },
    signal,
  );
}

export function callPut<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  params: Record<string, string>,
  payload: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  return putJSON<Response>(fillTemplate(target.path, params), opts, payload, signal);
}

export function callPatch<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  params: Record<string, string>,
  payload: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  return patchJSON<Response>(fillTemplate(target.path, params), opts, payload, signal);
}

export function callDelete<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<Response> {
  return requestJSON<Response>('DELETE', fillTemplate(target.path, params), opts, null, undefined, signal);
}

export function callDeleteVoid(
  target: Endpoint<void>,
  opts: RequestOptions,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<void> {
  return requestVoid('DELETE', fillTemplate(target.path, params), opts, null, undefined, signal);
}

export function callForm<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  formData: FormData,
  signal?: AbortSignal,
): Promise<Response> {
  return postForm<Response>(target.path, opts, formData, signal);
}

export function callQuery<Response>(
  target: Endpoint<Response>,
  opts: RequestOptions,
  query?: Record<string, string | number | readonly string[] | undefined | null>,
  signal?: AbortSignal,
  params?: Record<string, string>,
): Promise<Response> {
  const basePath = params ? fillTemplate(target.path, params) : target.path;
  const searchParams = new URLSearchParams();
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      if (Array.isArray(value)) {
        for (const item of value) searchParams.append(key, item);
      } else {
        searchParams.append(key, String(value));
      }
    }
  }
  const search = searchParams.toString();
  const path = search ? `${basePath}?${search}` : basePath;
  return requestJSON<Response>(target.method, path, opts, null, undefined, signal);
}
