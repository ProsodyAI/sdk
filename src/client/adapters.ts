import type { RequestOptions } from './http.js';
import { callDelete, callJSON, callQuery, endpoints } from './endpoints.js';
import type { components } from '../types/control.js';

type Schemas = components['schemas'];

export type AdapterKind = Schemas['AdapterKind'];
export type AdapterSourceKind = Schemas['AdapterSourceKind'];
export type AdapterOperationProtocol = Schemas['AdapterOperationProtocol'];
export type AdapterCompilationTier = Schemas['AdapterCompilationTier'];
export type AdapterJudgeDecision = Schemas['AdapterJudgeDecision'];
export type AdapterJudgeVerdict = Schemas['AdapterJudgeVerdict'];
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

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const JOB_ID_RE = /^adpjob_[A-Za-z0-9_-]{8,64}$/;

/** Validated canonical RFC 4122 Dynamic Adapter UUID handle. */
export class AdapterUuid {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
    Object.freeze(this);
  }

  static parse(raw: AdapterUuid | string): AdapterUuid {
    if (raw instanceof AdapterUuid) return raw;
    const cleaned = raw.trim().toLowerCase();
    if (!UUID_RE.test(cleaned)) {
      throw new Error(`Invalid canonical adapter UUID: "${raw}"`);
    }
    return new AdapterUuid(cleaned);
  }

  get value(): string {
    return this.#value;
  }

  get connectorId(): string {
    return `adp_${this.#value}`;
  }

  toString(): string {
    return this.#value;
  }

  toJSON(): string {
    return this.#value;
  }
}

/** Validated Dynamic Adapter provisioning job handle (`adpjob_<ulid>`). */
export class AdapterJobId {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
    Object.freeze(this);
  }

  static parse(raw: AdapterJobId | string): AdapterJobId {
    if (raw instanceof AdapterJobId) return raw;
    const cleaned = raw.trim();
    if (!JOB_ID_RE.test(cleaned)) {
      throw new Error(`Invalid adapter job ID: "${raw}"`);
    }
    return new AdapterJobId(cleaned);
  }

  get value(): string {
    return this.#value;
  }

  toString(): string {
    return this.#value;
  }

  toJSON(): string {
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
  constructor(private readonly opts: RequestOptions) {}

  list(signal?: AbortSignal): Promise<AdapterListResponse> {
    return callQuery(endpoints.listAdapters, this.opts, undefined, signal);
  }

  provision(request: AdapterProvisionRequest, signal?: AbortSignal): Promise<AdapterProvisionJobOut> {
    return callJSON(endpoints.provisionAdapter, this.opts, request, signal);
  }

  getJob(jobId: AdapterJobId | string, signal?: AbortSignal): Promise<AdapterProvisionJobOut> {
    const parsed = AdapterJobId.parse(jobId);
    return callQuery(endpoints.getAdapterJob, this.opts, undefined, signal, { job_id: parsed.value });
  }

  publish(request: AdapterPublishRequest, signal?: AbortSignal): Promise<AdapterRecord> {
    return callJSON(endpoints.publishAdapter, this.opts, request, signal);
  }

  get(adapterId: AdapterUuid | string, signal?: AbortSignal): Promise<AdapterRecord> {
    const parsed = AdapterUuid.parse(adapterId);
    return callQuery(endpoints.getAdapter, this.opts, undefined, signal, { adapter_id: parsed.value });
  }

  getVerification(
    adapterId: AdapterUuid | string,
    signal?: AbortSignal,
  ): Promise<AdapterVerificationResponse> {
    const parsed = AdapterUuid.parse(adapterId);
    return callQuery(endpoints.getAdapterVerification, this.opts, undefined, signal, {
      adapter_id: parsed.value,
    });
  }

  bind(
    adapterId: AdapterUuid | string,
    request: AdapterBindRequest,
    signal?: AbortSignal,
  ): Promise<AdapterBindResponse> {
    const parsed = AdapterUuid.parse(adapterId);
    return callJSON(endpoints.bindAdapter, this.opts, request, signal, { adapter_id: parsed.value });
  }

  delete(adapterId: AdapterUuid | string, signal?: AbortSignal): Promise<AdapterDeleteResponse> {
    const parsed = AdapterUuid.parse(adapterId);
    return callDelete(endpoints.deleteAdapter, this.opts, { adapter_id: parsed.value }, signal);
  }
}
