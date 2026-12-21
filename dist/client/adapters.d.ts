import type { RequestOptions } from './http.js';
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
/** Validated canonical RFC 4122 Dynamic Adapter UUID handle. */
export declare class AdapterUuid {
    #private;
    private constructor();
    static parse(raw: AdapterUuid | string): AdapterUuid;
    get value(): string;
    get connectorId(): string;
    toString(): string;
    toJSON(): string;
}
/** Validated Dynamic Adapter provisioning job handle (`adpjob_<ulid>`). */
export declare class AdapterJobId {
    #private;
    private constructor();
    static parse(raw: AdapterJobId | string): AdapterJobId;
    get value(): string;
    toString(): string;
    toJSON(): string;
}
/**
 * Typed client for ProsodyAI's Offline Dynamic Adapter Sandbox (`/v1/adapters/*`)
 * across all four customer extension sources (`connector`, `plugin`, `skill`, `repository`).
 *
 * Customers submit structured intent (`provision`) or sandbox-verified bundles (`publish`);
 * ProsodyAI mints canonical `adapter_id` UUIDs and `canonical_url` endpoints automatically.
 */
export declare class AdaptersClient {
    private readonly opts;
    constructor(opts: RequestOptions);
    list(signal?: AbortSignal): Promise<AdapterListResponse>;
    provision(request: AdapterProvisionRequest, signal?: AbortSignal): Promise<AdapterProvisionJobOut>;
    getJob(jobId: AdapterJobId | string, signal?: AbortSignal): Promise<AdapterProvisionJobOut>;
    publish(request: AdapterPublishRequest, signal?: AbortSignal): Promise<AdapterRecord>;
    get(adapterId: AdapterUuid | string, signal?: AbortSignal): Promise<AdapterRecord>;
    getVerification(adapterId: AdapterUuid | string, signal?: AbortSignal): Promise<AdapterVerificationResponse>;
    bind(adapterId: AdapterUuid | string, request: AdapterBindRequest, signal?: AbortSignal): Promise<AdapterBindResponse>;
    delete(adapterId: AdapterUuid | string, signal?: AbortSignal): Promise<AdapterDeleteResponse>;
}
export {};
