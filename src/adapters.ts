import type { RequestOptions } from './http.js';
import { callDelete, callJSON, callQuery, endpoints } from './endpoints.js';
import type { components } from './types/control.js';

type Schemas = components['schemas'];

export type AdapterKind = Schemas['AdapterKind'];
export type AdapterSourceKind = Schemas['AdapterSourceKind'];
export type AdapterOperationProtocol = Schemas['AdapterOperationProtocol'];
export type AdapterAuthScheme = Schemas['AdapterAuthScheme'];
export type AdapterAuthBinding = Schemas['AdapterAuthBinding'];
export type AdapterBuildStatus = Schemas['AdapterBuildStatus'];
export type AdapterSensitivity = Schemas['AdapterSensitivity'];
export type AdapterHttpMethod = Schemas['AdapterHttpMethod'];
export type AdapterDeonticModality = Schemas['AdapterDeonticModality'];
export type AdapterRuleStrength = Schemas['AdapterRuleStrength'];
export type AdapterGroundingRequirement = Schemas['AdapterGroundingRequirement'];
export type AdapterVerificationCheckName = Schemas['AdapterVerificationCheckName'];
export type AdapterDocExcerpt = Schemas['AdapterDocExcerpt'];
export type AdapterSourceFile = Schemas['AdapterSourceFile'];
export type AdapterDeclaredTool = Schemas['AdapterDeclaredTool'];
export type AdapterPluginSource = Schemas['AdapterPluginSource'];
export type AdapterSkillSource = Schemas['AdapterSkillSource'];
export type AdapterRepositorySource = Schemas['AdapterRepositorySource'];
export type AdapterSourceProvenance = Schemas['AdapterSourceProvenance'];
export type AdapterCompiledSkillMetadata = Schemas['AdapterCompiledSkillMetadata'];
export type AdapterCompiledPluginMetadata = Schemas['AdapterCompiledPluginMetadata'];
export type AdapterProvisionRequest = Schemas['AdapterProvisionRequest'];
export type AdapterProvisionJobOut = Schemas['AdapterProvisionJobOut'];
export type AdapterPublishRequest = Schemas['AdapterPublishRequest'];
export type AdapterRecord = Schemas['AdapterRecord'];
export type AdapterListResponse = Schemas['AdapterListResponse'];
export type AdapterToolSpec = Schemas['AdapterToolSpec'];
export type AdapterOperationSpec = Schemas['AdapterOperationSpec'];
export type AdapterSemanticPolicy = Schemas['AdapterSemanticPolicy'];
export type AdapterSemanticParameterRule = Schemas['AdapterSemanticParameterRule'];
export type AdapterVerificationCheck = Schemas['AdapterVerificationCheck'];
export type AdapterVerificationReport = Schemas['AdapterVerificationReport'];
export type AdapterVerificationResponse = Schemas['AdapterVerificationResponse'];
export type AdapterBindScope = Schemas['AdapterBindScope'];
export type AdapterBindTarget = Schemas['AdapterBindTarget'];
export type AdapterBindRequest = Schemas['AdapterBindRequest'];
export type AdapterBoundAgentOut = Schemas['AdapterBoundAgentOut'];
export type AdapterBindResponse = Schemas['AdapterBindResponse'];
export type AdapterDeleteResponse = Schemas['AdapterDeleteResponse'];
export type AdapterInvokeRequest = Schemas['AdapterInvokeRequest'];
export type AdapterWebhookAck = Schemas['AdapterWebhookAck'];

/**
 * Typed client for ProsodyAI's Offline Dynamic Adapter Sandbox (`/v1/adapters/*`).
 *
 * Customers submit structured intent (`provision`) or sandbox-verified bundles (`publish`);
 * ProsodyAI mints canonical `adapter_id` UUIDs and `canonical_url` endpoints automatically.
 */
export class AdaptersClient {
  constructor(private readonly opts: RequestOptions) {}

  list(signal?: AbortSignal): Promise<AdapterListResponse> {
    return callQuery(endpoints.listAdapters, this.opts, undefined, signal);
  }

  provision(request: AdapterProvisionRequest, signal?: AbortSignal): Promise<AdapterProvisionJobOut> {
    return callJSON(endpoints.provisionAdapter, this.opts, request, signal);
  }

  getJob(jobId: string, signal?: AbortSignal): Promise<AdapterProvisionJobOut> {
    if (!jobId) throw new Error('adapters.getJob requires jobId');
    return callQuery(endpoints.getAdapterJob, this.opts, undefined, signal, { job_id: jobId });
  }

  publish(request: AdapterPublishRequest, signal?: AbortSignal): Promise<AdapterRecord> {
    return callJSON(endpoints.publishAdapter, this.opts, request, signal);
  }

  get(adapterId: string, signal?: AbortSignal): Promise<AdapterRecord> {
    if (!adapterId) throw new Error('adapters.get requires adapterId');
    return callQuery(endpoints.getAdapter, this.opts, undefined, signal, { adapter_id: adapterId });
  }

  getVerification(adapterId: string, signal?: AbortSignal): Promise<AdapterVerificationResponse> {
    if (!adapterId) throw new Error('adapters.getVerification requires adapterId');
    return callQuery(endpoints.getAdapterVerification, this.opts, undefined, signal, { adapter_id: adapterId });
  }

  bind(adapterId: string, request: AdapterBindRequest, signal?: AbortSignal): Promise<AdapterBindResponse> {
    if (!adapterId) throw new Error('adapters.bind requires adapterId');
    return callJSON(endpoints.bindAdapter, this.opts, request, signal, { adapter_id: adapterId });
  }

  delete(adapterId: string, signal?: AbortSignal): Promise<AdapterDeleteResponse> {
    if (!adapterId) throw new Error('adapters.delete requires adapterId');
    return callDelete(endpoints.deleteAdapter, this.opts, { adapter_id: adapterId }, signal);
  }
}
