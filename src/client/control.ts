import type { RequestOptions } from './http.js';
import { callControl, endpoints, type ControlBody, type ControlQuery, type ControlResult, type ControlResponse } from './endpoints.js';
import type { components } from '../types/control.js';

type Schemas = components['schemas'];

export type Directive = Schemas['Directive-Input'];
export type DirectiveRef = Schemas['DirectiveRef'];
export type Lexicon = Schemas['Lexicon'];
export type Bundle = Schemas['Bundle'];
export type DialoguePolicy = Schemas['DialoguePolicy-Input'];
export type CallState = Schemas['State'];
export type Transition = Schemas['Transition'];
export type StateDelta = Schemas['DialogueStateDelta'];
export type Agent = Schemas['Agent'];
export type AgentConfig = Schemas['AgentConfig'];
export type CreateAgentRequest = Schemas['CreateAgentRequest'];
export type UpdateAgentRequest = Schemas['UpdateAgentRequest'];
export type Listening = Schemas['Listening'];
export type AgentTool = Schemas['Tool'];
export type KnowledgeEntry = Schemas['KnowledgeEntry'];
export type ConnectorSelection = Schemas['ConnectorSelection'];
export type ArgumentLimit = Schemas['ArgumentLimit'];
export type AgentRole = Schemas['Role'];
export type ConversationFlow = Schemas['Policy'];
export type FlowStage = Schemas['PolicyState'];
export type Limits = Schemas['Limits-Input'];
export type Account = Schemas['Account'];
export type UpsertAccountRequest = Schemas['UpsertAccountRequest'];
export type UpsertAccountResponse = Schemas['UpsertAccountResponse'];
export type ListAccountsResponse = Schemas['ListAccountsResponse'];
export type PhoneNumber = Schemas['PhoneNumber'];
export type AssignNumberRequest = Schemas['AssignNumberRequest'];
export type AssignNumberResponse = Schemas['AssignNumberResponse'];
export type ListNumbersResponse = Schemas['ListNumbersResponse'];
export type ErrorEnvelope = Schemas['ErrorEnvelope'];
export type SimulationDeck = Schemas['SimulationDeck'];
export type SimulationScenario = Schemas['SimulationScenario'];
export type CreateSimulationRunRequest = Schemas['CreateSimulationRunRequest'];
export type RecordSimulationRunBody = Schemas['RecordSimulationRunBody'];
export type RecordSimulationSampleBody = Schemas['RecordSimulationSampleBody'];
export type SimulationRun = Schemas['SimulationRun'];
export type SimulationRunList = Schemas['SimulationRunList'];
export type SimulationSample = Schemas['SimulationSample'];
export type SimulationRunStatus = Schemas['SimulationRunStatus'];
export type SimulationProsodyReadouts = Schemas['SimulationProsodyReadouts'];
export type SimulationTimbreReadouts = Schemas['SimulationTimbreReadouts'];
export type SimulationAcousticReadouts = Schemas['SimulationAcousticReadouts'];
export type SimulationTurn = Schemas['SimulationTurn'];
export type SimulationVerdict = Schemas['SimulationVerdict'];
export type KnowledgeBase = Schemas['KnowledgeBase'];
export type ListKnowledgeBasesResponse = Schemas['ListKnowledgeBasesResponse'];
export type KnowledgeDocument = Schemas['KnowledgeDocument'];
export type ListDocumentsResponse = Schemas['ListDocumentsResponse'];
export type AddDocumentRequest = Schemas['AddDocumentRequest'];
export type KnowledgePassage = Schemas['KnowledgePassage'];
export type KnowledgeSelection = Schemas['KnowledgeSelection'];
export type SearchKnowledgeRequest = Schemas['SearchKnowledgeRequest'];
export type SearchKnowledgeResponse = Schemas['SearchKnowledgeResponse'];
export type Skill = Schemas['Skill'];
export type SkillSelection = Schemas['SkillSelection'];
export type ListSkillsResponse = Schemas['ListSkillsResponse'];
export type Plugin = Schemas['Plugin'];
export type PluginSelection = Schemas['PluginSelection'];
export type ListPluginsResponse = Schemas['ListPluginsResponse'];

export interface Precondition {
  ifMatch?: number;
  ifNoneMatch?: boolean;
}

type Named =
  | 'putDirective'
  | 'listDirectives'
  | 'putLexicon'
  | 'createBundle'
  | 'getBundle'
  | 'putPolicy'
  | 'getPolicy'
  | 'getCallState'
  | 'listTransitions'
  | 'createAgent'
  | 'updateAgent'
  | 'getAgent'
  | 'listAgents'
  | 'getSimulationDeck'
  | 'putSimulationDeck'
  | 'listSimulationRuns'
  | 'createSimulationRun'
  | 'getSimulationRun'
  | 'putSimulationRun'
  | 'postSimulationSample'
  | 'listAccounts'
  | 'upsertAccount'
  | 'getAccount'
  | 'setAccountLimits'
  | 'assignPhoneNumber'
  | 'listPhoneNumbers'
  | 'getPhoneNumber'
  | 'unassignPhoneNumber'
  | 'listKnowledgeBases'
  | 'getKnowledgeBase'
  | 'putKnowledgeBase'
  | 'deleteKnowledgeBase'
  | 'listKnowledgeDocuments'
  | 'addKnowledgeDocument'
  | 'deleteKnowledgeDocument'
  | 'searchKnowledgeBase'
  | 'listSkills'
  | 'getSkill'
  | 'putSkill'
  | 'deleteSkill'
  | 'listPlugins'
  | 'getPlugin'
  | 'putPlugin'
  | 'deletePlugin';

type Result<Name extends Named> = Promise<ControlResult<ControlResponse<(typeof endpoints)[Name]>>>;

export class ControlClient {
  constructor(private readonly opts: RequestOptions) {}

  putDirective(account: string, directive: Directive, precondition: Precondition, signal?: AbortSignal): Result<'putDirective'> {
    return callControl(endpoints.putDirective, this.opts, { path: { account, directive: directive.id }, body: directive, ...precondition }, signal);
  }

  listDirectives(account: string, query?: ControlQuery<typeof endpoints.listDirectives>, signal?: AbortSignal): Result<'listDirectives'> {
    return callControl(endpoints.listDirectives, this.opts, { path: { account }, query }, signal);
  }

  putLexicon(account: string, lexicon: Lexicon, precondition: Precondition = {}, signal?: AbortSignal): Result<'putLexicon'> {
    return callControl(endpoints.putLexicon, this.opts, { path: { account }, body: lexicon, ...precondition }, signal);
  }

  createBundle(account: string, directives: DirectiveRef[], idempotencyKey: string, signal?: AbortSignal): Result<'createBundle'> {
    const body: ControlBody<typeof endpoints.createBundle> = { accountId: account, directives, idempotencyKey };
    return callControl(endpoints.createBundle, this.opts, { path: { account }, body, idempotencyKey }, signal);
  }

  getBundle(account: string, bundle: string, signal?: AbortSignal): Result<'getBundle'> {
    return callControl(endpoints.getBundle, this.opts, { path: { account, bundle } }, signal);
  }

  putPolicy(account: string, policy: DialoguePolicy, precondition: Precondition, signal?: AbortSignal): Result<'putPolicy'> {
    return callControl(endpoints.putPolicy, this.opts, { path: { account, policy: policy.id }, body: policy, ...precondition }, signal);
  }

  getPolicy(account: string, policy: string, version = 0, signal?: AbortSignal): Result<'getPolicy'> {
    return callControl(endpoints.getPolicy, this.opts, { path: { account, policy }, query: { version } }, signal);
  }

  getCallState(call: string, signal?: AbortSignal): Result<'getCallState'> {
    return callControl(endpoints.getCallState, this.opts, { path: { call } }, signal);
  }

  listTransitions(call: string, after = 0, limit?: number, signal?: AbortSignal): Result<'listTransitions'> {
    return callControl(endpoints.listTransitions, this.opts, { path: { call }, query: { after, limit } }, signal);
  }

  createAgent(account: string, request: CreateAgentRequest, idempotencyKey: string, signal?: AbortSignal): Result<'createAgent'> {
    return callControl(endpoints.createAgent, this.opts, { path: { account }, body: { ...request, accountId: account }, idempotencyKey }, signal);
  }

  updateAgent(account: string, request: UpdateAgentRequest, signal?: AbortSignal): Result<'updateAgent'> {
    return callControl(endpoints.updateAgent, this.opts, { path: { account, agent: request.agentId }, body: request }, signal);
  }

  getAgent(account: string, agent: string, version = 0, signal?: AbortSignal): Result<'getAgent'> {
    return callControl(endpoints.getAgent, this.opts, { path: { account, agent }, query: { version } }, signal);
  }

  listAgents(account: string, query?: ControlQuery<typeof endpoints.listAgents>, signal?: AbortSignal): Result<'listAgents'> {
    return callControl(endpoints.listAgents, this.opts, { path: { account }, query }, signal);
  }

  getSimulationDeck(accountId: string, agentId: string, signal?: AbortSignal): Result<'getSimulationDeck'> {
    return callControl(endpoints.getSimulationDeck, this.opts, { path: { account_id: accountId, agent_id: agentId } }, signal);
  }

  putSimulationDeck(accountId: string, agentId: string, deck: SimulationDeck, signal?: AbortSignal): Result<'putSimulationDeck'> {
    return callControl(endpoints.putSimulationDeck, this.opts, { path: { account_id: accountId, agent_id: agentId }, body: deck }, signal);
  }

  listSimulationRuns(
    accountId: string,
    agentId: string,
    query?: ControlQuery<typeof endpoints.listSimulationRuns>,
    signal?: AbortSignal,
  ): Result<'listSimulationRuns'> {
    return callControl(endpoints.listSimulationRuns, this.opts, { path: { account_id: accountId, agent_id: agentId }, query }, signal);
  }

  createSimulationRun(
    accountId: string,
    agentId: string,
    request?: CreateSimulationRunRequest,
    signal?: AbortSignal,
  ): Result<'createSimulationRun'> {
    return callControl(endpoints.createSimulationRun, this.opts, { path: { account_id: accountId, agent_id: agentId }, body: request }, signal);
  }

  getSimulationRun(accountId: string, agentId: string, runId: string, signal?: AbortSignal): Result<'getSimulationRun'> {
    return callControl(endpoints.getSimulationRun, this.opts, { path: { account_id: accountId, agent_id: agentId, run_id: runId } }, signal);
  }

  putSimulationRun(
    accountId: string,
    agentId: string,
    runId: string,
    body: RecordSimulationRunBody,
    signal?: AbortSignal,
  ): Result<'putSimulationRun'> {
    return callControl(
      endpoints.putSimulationRun,
      this.opts,
      { path: { account_id: accountId, agent_id: agentId, run_id: runId }, body },
      signal,
    );
  }

  postSimulationSample(
    accountId: string,
    agentId: string,
    runId: string,
    body: RecordSimulationSampleBody,
    signal?: AbortSignal,
  ): Result<'postSimulationSample'> {
    return callControl(
      endpoints.postSimulationSample,
      this.opts,
      { path: { account_id: accountId, agent_id: agentId, run_id: runId }, body },
      signal,
    );
  }

  listAccounts(query?: ControlQuery<typeof endpoints.listAccounts>, signal?: AbortSignal): Result<'listAccounts'> {
    return callControl(endpoints.listAccounts, this.opts, { query }, signal);
  }

  upsertAccount(account: string, body: UpsertAccountRequest, signal?: AbortSignal): Result<'upsertAccount'> {
    return callControl(endpoints.upsertAccount, this.opts, { path: { account }, body: { ...body, accountId: account } }, signal);
  }

  getAccount(account: string, signal?: AbortSignal): Result<'getAccount'> {
    return callControl(endpoints.getAccount, this.opts, { path: { account } }, signal);
  }

  setAccountLimits(account: string, limits: Limits, signal?: AbortSignal): Result<'setAccountLimits'> {
    return callControl(endpoints.setAccountLimits, this.opts, { path: { account }, body: { accountId: account, limits } }, signal);
  }

  assignPhoneNumber(account: string, number: PhoneNumber, signal?: AbortSignal): Result<'assignPhoneNumber'> {
    return callControl(
      endpoints.assignPhoneNumber,
      this.opts,
      { path: { account }, body: { number: { ...number, accountId: account } } },
      signal,
    );
  }

  listPhoneNumbers(account: string, signal?: AbortSignal): Result<'listPhoneNumbers'> {
    return callControl(endpoints.listPhoneNumbers, this.opts, { path: { account } }, signal);
  }

  getPhoneNumber(account: string, number: string, signal?: AbortSignal): Result<'getPhoneNumber'> {
    return callControl(endpoints.getPhoneNumber, this.opts, { path: { account, number } }, signal);
  }

  unassignPhoneNumber(account: string, number: string, signal?: AbortSignal): Result<'unassignPhoneNumber'> {
    return callControl(endpoints.unassignPhoneNumber, this.opts, { path: { account, number } }, signal);
  }

  listKnowledgeBases(signal?: AbortSignal): Result<'listKnowledgeBases'> {
    return callControl(endpoints.listKnowledgeBases, this.opts, {}, signal);
  }

  getKnowledgeBase(name: string, signal?: AbortSignal): Result<'getKnowledgeBase'> {
    return callControl(endpoints.getKnowledgeBase, this.opts, { path: { name } }, signal);
  }

  putKnowledgeBase(name: string, body: KnowledgeBase, signal?: AbortSignal): Result<'putKnowledgeBase'> {
    return callControl(endpoints.putKnowledgeBase, this.opts, { path: { name }, body: { ...body, name } }, signal);
  }

  deleteKnowledgeBase(name: string, signal?: AbortSignal): Result<'deleteKnowledgeBase'> {
    return callControl(endpoints.deleteKnowledgeBase, this.opts, { path: { name } }, signal);
  }

  listKnowledgeDocuments(name: string, signal?: AbortSignal): Result<'listKnowledgeDocuments'> {
    return callControl(endpoints.listKnowledgeDocuments, this.opts, { path: { name } }, signal);
  }

  addKnowledgeDocument(name: string, body: AddDocumentRequest, signal?: AbortSignal): Result<'addKnowledgeDocument'> {
    return callControl(endpoints.addKnowledgeDocument, this.opts, { path: { name }, body }, signal);
  }

  deleteKnowledgeDocument(name: string, documentId: string, signal?: AbortSignal): Result<'deleteKnowledgeDocument'> {
    return callControl(endpoints.deleteKnowledgeDocument, this.opts, { path: { name, document_id: documentId } }, signal);
  }

  searchKnowledgeBase(name: string, body: SearchKnowledgeRequest, signal?: AbortSignal): Result<'searchKnowledgeBase'> {
    return callControl(endpoints.searchKnowledgeBase, this.opts, { path: { name }, body }, signal);
  }

  listSkills(signal?: AbortSignal): Result<'listSkills'> {
    return callControl(endpoints.listSkills, this.opts, {}, signal);
  }

  getSkill(name: string, version?: number, signal?: AbortSignal): Result<'getSkill'> {
    return callControl(endpoints.getSkill, this.opts, { path: { name }, query: { version } }, signal);
  }

  putSkill(name: string, body: Skill, signal?: AbortSignal): Result<'putSkill'> {
    return callControl(endpoints.putSkill, this.opts, { path: { name }, body: { ...body, name } }, signal);
  }

  deleteSkill(name: string, signal?: AbortSignal): Result<'deleteSkill'> {
    return callControl(endpoints.deleteSkill, this.opts, { path: { name } }, signal);
  }

  listPlugins(signal?: AbortSignal): Result<'listPlugins'> {
    return callControl(endpoints.listPlugins, this.opts, {}, signal);
  }

  getPlugin(name: string, version?: number, signal?: AbortSignal): Result<'getPlugin'> {
    return callControl(endpoints.getPlugin, this.opts, { path: { name }, query: { version } }, signal);
  }

  putPlugin(name: string, body: Plugin, signal?: AbortSignal): Result<'putPlugin'> {
    return callControl(endpoints.putPlugin, this.opts, { path: { name }, body: { ...body, name } }, signal);
  }

  deletePlugin(name: string, signal?: AbortSignal): Result<'deletePlugin'> {
    return callControl(endpoints.deletePlugin, this.opts, { path: { name } }, signal);
  }
}
