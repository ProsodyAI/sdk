import type { RequestOptions } from './http.js';
import type { components, paths } from '../types/control.js';
import type { RecallResult } from '../types/memory.js';
import type { IpaTranscription } from '../types/phonetics.js';
import type { SpeakerDirectoryResult, VoiceEnrollmentPreview, VoiceEnrollmentResult } from '../types/index.js';
/**
 * One REST endpoint: method, path, and response type. The response type rides
 * along as a phantom so call sites stay typed from the table alone.
 */
export interface Endpoint<Response> {
    readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    readonly path: string;
    readonly response?: Response;
}
export type ControlMethod = 'get' | 'put' | 'post' | 'patch' | 'delete';
type Operation<P extends keyof paths, M extends ControlMethod> = NonNullable<paths[P][M]>;
export interface ControlRoute<P extends keyof paths = keyof paths, M extends ControlMethod = ControlMethod> {
    readonly path: P;
    readonly method: M;
}
type Json<Content> = Content extends {
    content: {
        'application/json': infer Body;
    };
} ? Body : never;
type Success<Responses> = Responses extends {
    200: infer Ok;
} ? Json<Ok> : Responses extends {
    201: infer Created;
} ? Json<Created> : Responses extends {
    202: infer Accepted;
} ? Json<Accepted> : Responses extends {
    204: unknown;
} ? void : never;
export type ControlResponse<R extends ControlRoute> = Operation<R['path'], R['method']> extends {
    responses: infer Responses;
} ? Success<Responses> : never;
export type ControlBody<R extends ControlRoute> = Operation<R['path'], R['method']> extends {
    requestBody?: infer Req;
} ? Json<NonNullable<Req>> : never;
export type ControlPath<R extends ControlRoute> = Operation<R['path'], R['method']> extends {
    parameters: {
        path: infer Params;
    };
} ? Params : never;
export type ControlQuery<R extends ControlRoute> = Operation<R['path'], R['method']> extends {
    parameters: {
        query?: infer Query;
    };
} ? NonNullable<Query> : never;
export type ControlCall<R extends ControlRoute> = {
    query?: ControlQuery<R>;
    body?: ControlBody<R>;
    ifMatch?: number;
    ifNoneMatch?: boolean;
    idempotencyKey?: string;
} & ([ControlPath<R>] extends [never] ? {
    path?: never;
} : {
    path: ControlPath<R>;
});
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
export declare const endpoints: {
    readonly analyzeAudio: Endpoint<Record<string, unknown>>;
    readonly analyzeUrl: Endpoint<Record<string, unknown>>;
    readonly analyzeBase64: Endpoint<Record<string, unknown>>;
    readonly submitCorrection: Endpoint<{
        status: string;
    }>;
    readonly submitSessionOutcome: Endpoint<{
        status: string;
    }>;
    readonly listSpeakers: Endpoint<SpeakerDirectoryResult>;
    readonly renameSpeaker: Endpoint<{
        display_name: string;
        person_id: string;
    }>;
    readonly deleteSpeaker: Endpoint<{
        deleted_lineage_objects: number;
        deleted_memories: number;
        person_id: string;
    }>;
    readonly speakerTranscript: Endpoint<{
        person_id: string;
        sessions: components["schemas"]["SpeakerSession"][];
    }>;
    readonly previewEnrollment: Endpoint<VoiceEnrollmentPreview>;
    readonly confirmEnrollment: Endpoint<VoiceEnrollmentResult>;
    readonly voiceAuthenticationReleaseNotice: Endpoint<{
        notice: string;
        notice_hash: string;
        policy_version: string;
    }>;
    readonly createVoiceAuthenticationRelease: Endpoint<{
        consumed_at?: string | null;
        id: string;
        notice_hash: string;
        organization_id: string;
        person_id?: string | null;
        policy_version: string;
        purpose: components["schemas"]["VoiceAuthenticationPurpose"];
        revoked_at?: string | null;
        signed_at: string;
        signer_capacity: components["schemas"]["VoiceAuthenticationSignerCapacity"];
        signer_name: string;
        subject_name: string;
    }>;
    readonly memoryRecall: Endpoint<RecallResult>;
    readonly phoneticsIpa: Endpoint<IpaTranscription>;
    readonly createRealtimeSession: Endpoint<{
        control_topic: string;
        event_topic: string;
        expires_at: string;
        participant_identity: string;
        participant_token: string;
        room_name: string;
        server_url: string;
        session_id: string;
    }>;
    readonly createRealtimeCall: Endpoint<{
        event_topic: string;
        from_number?: string | null;
        participant_identity: string;
        room_name: string;
        session_id: string;
        status: components["schemas"]["RealtimeCallStatus"];
        to_number: string;
    }>;
    readonly endRealtimeCall: Endpoint<void>;
    readonly streamHealth: Endpoint<StreamHealthResponse>;
    readonly listStreamSessions: Endpoint<ActiveStreamSessionsResponse>;
    readonly listStreamHistory: Endpoint<{
        error?: string | null;
        sessions?: components["schemas"]["StoredSessionEntry"][];
    }>;
    readonly getStreamTranscript: Endpoint<{
        diarization?: {
            [key: string]: unknown;
        } | null;
        error?: string | null;
        per_speaker?: {
            [key: string]: unknown;
        }[] | null;
        prosody_timeline?: {
            [key: string]: unknown;
        }[] | null;
        session_id?: string | null;
        turns?: {
            [key: string]: unknown;
        }[] | null;
    } & {
        [key: string]: unknown;
    }>;
    readonly updateSynthesisReferenceConsent: Endpoint<SynthesisReferenceConsentResponse>;
    readonly listConnectors: Endpoint<{
        agents: components["schemas"]["ConnectorAgentSummary"][];
        catalog: components["schemas"]["ConnectorCatalogItem"][];
        connectors: components["schemas"]["ConnectorStatus"][];
    }>;
    readonly startConnectorOAuth: Endpoint<{
        authorize_url: string;
        expires_at: string;
        secret_ref: string;
        state: string;
    }>;
    readonly completeConnectorOAuth: Endpoint<{
        builtin: boolean;
        category?: components["schemas"]["ConnectorCategory"] | null;
        connected: boolean;
        connector_id?: string | null;
        display_name?: string | null;
        expires_at?: string | null;
        fingerprint?: string | null;
        kind?: components["schemas"]["ConnectorCredentialKind"] | null;
        registered: boolean;
        registry_name?: string | null;
        return_to?: string | null;
        scopes: string[];
        secret_ref: string;
        summary?: string | null;
        url?: string | null;
        verification_error?: string | null;
        verified_at?: string | null;
        version: number;
    }>;
    readonly putConnectorCredential: Endpoint<{
        builtin: boolean;
        category?: components["schemas"]["ConnectorCategory"] | null;
        connected: boolean;
        connector_id?: string | null;
        display_name?: string | null;
        expires_at?: string | null;
        fingerprint?: string | null;
        kind?: components["schemas"]["ConnectorCredentialKind"] | null;
        registered: boolean;
        registry_name?: string | null;
        scopes: string[];
        secret_ref: string;
        summary?: string | null;
        url?: string | null;
        verification_error?: string | null;
        verified_at?: string | null;
        version: number;
    }>;
    readonly deleteConnector: Endpoint<{
        builtin: boolean;
        category?: components["schemas"]["ConnectorCategory"] | null;
        connected: boolean;
        connector_id?: string | null;
        display_name?: string | null;
        expires_at?: string | null;
        fingerprint?: string | null;
        kind?: components["schemas"]["ConnectorCredentialKind"] | null;
        registered: boolean;
        registry_name?: string | null;
        scopes: string[];
        secret_ref: string;
        summary?: string | null;
        url?: string | null;
        verification_error?: string | null;
        verified_at?: string | null;
        version: number;
    }>;
    readonly testConnector: Endpoint<{
        error?: string | null;
        ok: boolean;
        tools: components["schemas"]["ConnectorToolInfo"][];
    }>;
    readonly listAdapters: Endpoint<{
        adapters: components["schemas"]["AdapterRecord"][];
    }>;
    readonly provisionAdapter: Endpoint<{
        adapter_id: string;
        canonical_url: string;
        connector_id: string;
        created_at: string;
        domain: string;
        error?: string | null;
        job_id: string;
        kind: components["schemas"]["AdapterKind"];
        organization_id: string;
        source_kind: components["schemas"]["AdapterSourceKind"];
        status: components["schemas"]["AdapterBuildStatus"];
        target_key: string;
        target_name: string;
        updated_at: string;
    }>;
    readonly getAdapterJob: Endpoint<{
        adapter_id: string;
        canonical_url: string;
        connector_id: string;
        created_at: string;
        domain: string;
        error?: string | null;
        job_id: string;
        kind: components["schemas"]["AdapterKind"];
        organization_id: string;
        source_kind: components["schemas"]["AdapterSourceKind"];
        status: components["schemas"]["AdapterBuildStatus"];
        target_key: string;
        target_name: string;
        updated_at: string;
    }>;
    readonly publishAdapter: Endpoint<{
        adapter_id: string;
        auth: components["schemas"]["AdapterAuthBinding"];
        bundle_sha256: string;
        canonical_url: string;
        compilation_tier: components["schemas"]["AdapterCompilationTier"];
        connector_id: string;
        created_at: string;
        domain: string;
        goal: string;
        kind: components["schemas"]["AdapterKind"];
        organization_id: string;
        plugin_metadata?: components["schemas"]["AdapterCompiledPluginMetadata"] | null;
        registered_plugin_name?: string | null;
        registered_plugin_version?: number | null;
        registered_skill_name?: string | null;
        registered_skill_version?: number | null;
        semantic_policy: components["schemas"]["AdapterSemanticPolicy"];
        skill_metadata?: components["schemas"]["AdapterCompiledSkillMetadata"] | null;
        source_kind: components["schemas"]["AdapterSourceKind"];
        source_provenance?: components["schemas"]["AdapterSourceProvenance"] | null;
        status: components["schemas"]["AdapterBuildStatus"];
        target_key: string;
        target_name: string;
        tools: components["schemas"]["AdapterToolSpec"][];
        updated_at: string;
        upstream_base_url: string;
        verification: components["schemas"]["AdapterVerificationReport"];
        version: number;
    }>;
    readonly getAdapter: Endpoint<{
        adapter_id: string;
        auth: components["schemas"]["AdapterAuthBinding"];
        bundle_sha256: string;
        canonical_url: string;
        compilation_tier: components["schemas"]["AdapterCompilationTier"];
        connector_id: string;
        created_at: string;
        domain: string;
        goal: string;
        kind: components["schemas"]["AdapterKind"];
        organization_id: string;
        plugin_metadata?: components["schemas"]["AdapterCompiledPluginMetadata"] | null;
        registered_plugin_name?: string | null;
        registered_plugin_version?: number | null;
        registered_skill_name?: string | null;
        registered_skill_version?: number | null;
        semantic_policy: components["schemas"]["AdapterSemanticPolicy"];
        skill_metadata?: components["schemas"]["AdapterCompiledSkillMetadata"] | null;
        source_kind: components["schemas"]["AdapterSourceKind"];
        source_provenance?: components["schemas"]["AdapterSourceProvenance"] | null;
        status: components["schemas"]["AdapterBuildStatus"];
        target_key: string;
        target_name: string;
        tools: components["schemas"]["AdapterToolSpec"][];
        updated_at: string;
        upstream_base_url: string;
        verification: components["schemas"]["AdapterVerificationReport"];
        version: number;
    }>;
    readonly getAdapterVerification: Endpoint<{
        adapter_id: string;
        bundle_sha256: string;
        canonical_url: string;
        compilation_tier: components["schemas"]["AdapterCompilationTier"];
        connector_id: string;
        semantic_policy: components["schemas"]["AdapterSemanticPolicy"];
        source_kind: components["schemas"]["AdapterSourceKind"];
        source_provenance?: components["schemas"]["AdapterSourceProvenance"] | null;
        status: components["schemas"]["AdapterBuildStatus"];
        verification: components["schemas"]["AdapterVerificationReport"];
        version: number;
    }>;
    readonly bindAdapter: Endpoint<{
        adapter_id: string;
        canonical_url: string;
        connector_id: string;
        registered_plugin_name?: string | null;
        registered_skill_name?: string | null;
        updated_agents: components["schemas"]["AdapterBoundAgentOut"][];
    }>;
    readonly deleteAdapter: Endpoint<{
        adapter_id: string;
        connector_id: string;
        deleted: boolean;
        deleted_plugin_name?: string | null;
        deleted_skill_name?: string | null;
    }>;
    readonly listKpiSchemas: Endpoint<{
        schemas: components["schemas"]["KpiSchemaOut"][];
    }>;
    readonly createKpiSchema: Endpoint<{
        archived: boolean;
        created_at?: string | null;
        current_version: components["schemas"]["KpiSchemaVersionOut"];
        id: string;
        name: string;
    }>;
    readonly getKpiSchema: Endpoint<{
        archived: boolean;
        created_at?: string | null;
        current_version: components["schemas"]["KpiSchemaVersionOut"];
        id: string;
        name: string;
    }>;
    readonly reviseKpiSchema: Endpoint<{
        archived: boolean;
        created_at?: string | null;
        current_version: components["schemas"]["KpiSchemaVersionOut"];
        id: string;
        name: string;
    }>;
    readonly archiveKpiSchema: Endpoint<void>;
    readonly listKpiAdapters: Endpoint<{
        adapters: components["schemas"]["KpiAdapterOut"][];
        labels_required: number;
    }>;
    readonly fitKpiAdapter: Endpoint<{
        created_at?: string | null;
        error?: string | null;
        feature_names?: string[];
        fit_at?: string | null;
        id: string;
        label_count: number;
        labels_required: number;
        schema_id: string;
        schema_version: number;
        schema_version_id: string;
        status: components["schemas"]["KpiAdapterStatus"];
    }>;
    readonly getSessionKpiLabels: Endpoint<{
        labels: components["schemas"]["KpiLabelOut"][];
        session_id: string;
    }>;
    readonly writeSessionKpiLabel: Endpoint<{
        adapter_id?: string | null;
        created_at?: string | null;
        schema_id: string;
        schema_version: number;
        schema_version_id: string;
        session_id: string;
        source: components["schemas"]["KpiLabelSource"];
        values: {
            [key: string]: boolean | number | string;
        };
    }>;
    readonly predictSessionKpi: Endpoint<{
        detail: string;
        scheduled: boolean;
        session_id: string;
    }>;
    readonly listSessions: Endpoint<{
        sessions?: components["schemas"]["SessionSummary"][];
    }>;
    readonly createSession: Endpoint<{
        session_id: string;
    }>;
    readonly getSessionAnalysis: Endpoint<{
        analysis?: {
            [key: string]: unknown;
        } | null;
        audio?: components["schemas"]["SessionAudioInfo"];
        created_at?: number | null;
        session_id: string;
        source?: string | null;
        stored_at?: string | null;
    }>;
    readonly registerSessionAudio: Endpoint<void>;
    readonly addSessionTranscript: Endpoint<void>;
    readonly health: Endpoint<{
        status: string;
    }>;
    readonly modelHealth: Endpoint<Record<string, unknown>>;
    readonly putDirective: ControlRoute<"/v1/accounts/{account}/directives/{directive}", "put">;
    readonly listDirectives: ControlRoute<"/v1/accounts/{account}/directives", "get">;
    readonly putLexicon: ControlRoute<"/v1/accounts/{account}/lexicon", "put">;
    readonly createBundle: ControlRoute<"/v1/accounts/{account}/bundles", "post">;
    readonly getBundle: ControlRoute<"/v1/accounts/{account}/bundles/{bundle}", "get">;
    readonly putPolicy: ControlRoute<"/v1/accounts/{account}/policies/{policy}", "put">;
    readonly getPolicy: ControlRoute<"/v1/accounts/{account}/policies/{policy}", "get">;
    readonly getCallState: ControlRoute<"/v1/calls/{call}/state", "get">;
    readonly listTransitions: ControlRoute<"/v1/calls/{call}/transitions", "get">;
    readonly createAgent: ControlRoute<"/v1/accounts/{account}/agents", "post">;
    readonly updateAgent: ControlRoute<"/v1/accounts/{account}/agents/{agent}", "patch">;
    readonly getAgent: ControlRoute<"/v1/accounts/{account}/agents/{agent}", "get">;
    readonly listAgents: ControlRoute<"/v1/accounts/{account}/agents", "get">;
    readonly getSimulationDeck: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/deck", "get">;
    readonly putSimulationDeck: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/deck", "put">;
    readonly listSimulationRuns: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs", "get">;
    readonly createSimulationRun: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs", "post">;
    readonly getSimulationRun: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}", "get">;
    readonly putSimulationRun: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}", "put">;
    readonly postSimulationSample: ControlRoute<"/v1/accounts/{account_id}/agents/{agent_id}/simulations/runs/{run_id}/samples", "post">;
    readonly listAccounts: ControlRoute<"/v1/accounts", "get">;
    readonly upsertAccount: ControlRoute<"/v1/accounts/{account}", "put">;
    readonly getAccount: ControlRoute<"/v1/accounts/{account}", "get">;
    readonly setAccountLimits: ControlRoute<"/v1/accounts/{account}/limits", "put">;
    readonly assignPhoneNumber: ControlRoute<"/v1/accounts/{account}/phone-numbers", "post">;
    readonly listPhoneNumbers: ControlRoute<"/v1/accounts/{account}/phone-numbers", "get">;
    readonly getPhoneNumber: ControlRoute<"/v1/accounts/{account}/phone-numbers/{number}", "get">;
    readonly unassignPhoneNumber: ControlRoute<"/v1/accounts/{account}/phone-numbers/{number}", "delete">;
    readonly listKnowledgeBases: ControlRoute<"/v1/knowledge-bases", "get">;
    readonly getKnowledgeBase: ControlRoute<"/v1/knowledge-bases/{name}", "get">;
    readonly putKnowledgeBase: ControlRoute<"/v1/knowledge-bases/{name}", "put">;
    readonly deleteKnowledgeBase: ControlRoute<"/v1/knowledge-bases/{name}", "delete">;
    readonly listKnowledgeDocuments: ControlRoute<"/v1/knowledge-bases/{name}/documents", "get">;
    readonly addKnowledgeDocument: ControlRoute<"/v1/knowledge-bases/{name}/documents", "post">;
    readonly deleteKnowledgeDocument: ControlRoute<"/v1/knowledge-bases/{name}/documents/{document_id}", "delete">;
    readonly searchKnowledgeBase: ControlRoute<"/v1/knowledge-bases/{name}/search", "post">;
    readonly listSkills: ControlRoute<"/v1/skills", "get">;
    readonly getSkill: ControlRoute<"/v1/skills/{name}", "get">;
    readonly putSkill: ControlRoute<"/v1/skills/{name}", "put">;
    readonly deleteSkill: ControlRoute<"/v1/skills/{name}", "delete">;
    readonly listPlugins: ControlRoute<"/v1/plugins", "get">;
    readonly getPlugin: ControlRoute<"/v1/plugins/{name}", "get">;
    readonly putPlugin: ControlRoute<"/v1/plugins/{name}", "put">;
    readonly deletePlugin: ControlRoute<"/v1/plugins/{name}", "delete">;
};
export declare function callControl<R extends ControlRoute>(route: R, opts: RequestOptions, call: ControlCall<R>, signal?: AbortSignal): Promise<ControlResult<ControlResponse<R>>>;
export declare function callJSON<Response>(target: Endpoint<Response>, opts: RequestOptions, payload: unknown, signal?: AbortSignal, params?: Record<string, string>): Promise<Response>;
export declare function callPostVoid(target: Endpoint<void>, opts: RequestOptions, params: Record<string, string>, payload: unknown, signal?: AbortSignal): Promise<void>;
export declare function callPut<Response>(target: Endpoint<Response>, opts: RequestOptions, params: Record<string, string>, payload: unknown, signal?: AbortSignal): Promise<Response>;
export declare function callPatch<Response>(target: Endpoint<Response>, opts: RequestOptions, params: Record<string, string>, payload: unknown, signal?: AbortSignal): Promise<Response>;
export declare function callDelete<Response>(target: Endpoint<Response>, opts: RequestOptions, params: Record<string, string>, signal?: AbortSignal): Promise<Response>;
export declare function callDeleteVoid(target: Endpoint<void>, opts: RequestOptions, params: Record<string, string>, signal?: AbortSignal): Promise<void>;
export declare function callForm<Response>(target: Endpoint<Response>, opts: RequestOptions, formData: FormData, signal?: AbortSignal): Promise<Response>;
export declare function callQuery<Response>(target: Endpoint<Response>, opts: RequestOptions, query?: Record<string, string | number | readonly string[] | undefined | null>, signal?: AbortSignal, params?: Record<string, string>): Promise<Response>;
export {};
