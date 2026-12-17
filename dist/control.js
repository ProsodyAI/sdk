import { callControl, endpoints } from './endpoints.js';
export class ControlClient {
    opts;
    constructor(opts) {
        this.opts = opts;
    }
    putDirective(account, directive, precondition, signal) {
        return callControl(endpoints.putDirective, this.opts, { path: { account, directive: directive.id }, body: directive, ...precondition }, signal);
    }
    listDirectives(account, query, signal) {
        return callControl(endpoints.listDirectives, this.opts, { path: { account }, query }, signal);
    }
    putLexicon(account, lexicon, precondition = {}, signal) {
        return callControl(endpoints.putLexicon, this.opts, { path: { account }, body: lexicon, ...precondition }, signal);
    }
    createBundle(account, directives, idempotencyKey, signal) {
        const body = { accountId: account, directives, idempotencyKey };
        return callControl(endpoints.createBundle, this.opts, { path: { account }, body, idempotencyKey }, signal);
    }
    getBundle(account, bundle, signal) {
        return callControl(endpoints.getBundle, this.opts, { path: { account, bundle } }, signal);
    }
    putPolicy(account, policy, precondition, signal) {
        return callControl(endpoints.putPolicy, this.opts, { path: { account, policy: policy.id }, body: policy, ...precondition }, signal);
    }
    getPolicy(account, policy, version = 0, signal) {
        return callControl(endpoints.getPolicy, this.opts, { path: { account, policy }, query: { version } }, signal);
    }
    getCallState(call, signal) {
        return callControl(endpoints.getCallState, this.opts, { path: { call } }, signal);
    }
    listTransitions(call, after = 0, limit, signal) {
        return callControl(endpoints.listTransitions, this.opts, { path: { call }, query: { after, limit } }, signal);
    }
    createAgent(account, request, idempotencyKey, signal) {
        return callControl(endpoints.createAgent, this.opts, { path: { account }, body: { ...request, accountId: account }, idempotencyKey }, signal);
    }
    updateAgent(account, request, signal) {
        return callControl(endpoints.updateAgent, this.opts, { path: { account, agent: request.agentId }, body: request }, signal);
    }
    getAgent(account, agent, version = 0, signal) {
        return callControl(endpoints.getAgent, this.opts, { path: { account, agent }, query: { version } }, signal);
    }
    listAgents(account, query, signal) {
        return callControl(endpoints.listAgents, this.opts, { path: { account }, query }, signal);
    }
    getSimulationDeck(accountId, agentId, signal) {
        return callControl(endpoints.getSimulationDeck, this.opts, { path: { account_id: accountId, agent_id: agentId } }, signal);
    }
    putSimulationDeck(accountId, agentId, deck, signal) {
        return callControl(endpoints.putSimulationDeck, this.opts, { path: { account_id: accountId, agent_id: agentId }, body: deck }, signal);
    }
    listSimulationRuns(accountId, agentId, query, signal) {
        return callControl(endpoints.listSimulationRuns, this.opts, { path: { account_id: accountId, agent_id: agentId }, query }, signal);
    }
    createSimulationRun(accountId, agentId, request, signal) {
        return callControl(endpoints.createSimulationRun, this.opts, { path: { account_id: accountId, agent_id: agentId }, body: request }, signal);
    }
    getSimulationRun(accountId, agentId, runId, signal) {
        return callControl(endpoints.getSimulationRun, this.opts, { path: { account_id: accountId, agent_id: agentId, run_id: runId } }, signal);
    }
    putSimulationRun(accountId, agentId, runId, body, signal) {
        return callControl(endpoints.putSimulationRun, this.opts, { path: { account_id: accountId, agent_id: agentId, run_id: runId }, body }, signal);
    }
    postSimulationSample(accountId, agentId, runId, body, signal) {
        return callControl(endpoints.postSimulationSample, this.opts, { path: { account_id: accountId, agent_id: agentId, run_id: runId }, body }, signal);
    }
    listAccounts(query, signal) {
        return callControl(endpoints.listAccounts, this.opts, { query }, signal);
    }
    upsertAccount(account, body, signal) {
        return callControl(endpoints.upsertAccount, this.opts, { path: { account }, body: { ...body, accountId: account } }, signal);
    }
    getAccount(account, signal) {
        return callControl(endpoints.getAccount, this.opts, { path: { account } }, signal);
    }
    setAccountLimits(account, limits, signal) {
        return callControl(endpoints.setAccountLimits, this.opts, { path: { account }, body: { accountId: account, limits } }, signal);
    }
    assignPhoneNumber(account, number, signal) {
        return callControl(endpoints.assignPhoneNumber, this.opts, { path: { account }, body: { number: { ...number, accountId: account } } }, signal);
    }
    listPhoneNumbers(account, signal) {
        return callControl(endpoints.listPhoneNumbers, this.opts, { path: { account } }, signal);
    }
    getPhoneNumber(account, number, signal) {
        return callControl(endpoints.getPhoneNumber, this.opts, { path: { account, number } }, signal);
    }
    unassignPhoneNumber(account, number, signal) {
        return callControl(endpoints.unassignPhoneNumber, this.opts, { path: { account, number } }, signal);
    }
    listKnowledgeBases(signal) {
        return callControl(endpoints.listKnowledgeBases, this.opts, {}, signal);
    }
    getKnowledgeBase(name, signal) {
        return callControl(endpoints.getKnowledgeBase, this.opts, { path: { name } }, signal);
    }
    putKnowledgeBase(name, body, signal) {
        return callControl(endpoints.putKnowledgeBase, this.opts, { path: { name }, body: { ...body, name } }, signal);
    }
    deleteKnowledgeBase(name, signal) {
        return callControl(endpoints.deleteKnowledgeBase, this.opts, { path: { name } }, signal);
    }
    listKnowledgeDocuments(name, signal) {
        return callControl(endpoints.listKnowledgeDocuments, this.opts, { path: { name } }, signal);
    }
    addKnowledgeDocument(name, body, signal) {
        return callControl(endpoints.addKnowledgeDocument, this.opts, { path: { name }, body }, signal);
    }
    deleteKnowledgeDocument(name, documentId, signal) {
        return callControl(endpoints.deleteKnowledgeDocument, this.opts, { path: { name, document_id: documentId } }, signal);
    }
    searchKnowledgeBase(name, body, signal) {
        return callControl(endpoints.searchKnowledgeBase, this.opts, { path: { name }, body }, signal);
    }
    listSkills(signal) {
        return callControl(endpoints.listSkills, this.opts, {}, signal);
    }
    getSkill(name, version, signal) {
        return callControl(endpoints.getSkill, this.opts, { path: { name }, query: { version } }, signal);
    }
    putSkill(name, body, signal) {
        return callControl(endpoints.putSkill, this.opts, { path: { name }, body: { ...body, name } }, signal);
    }
    deleteSkill(name, signal) {
        return callControl(endpoints.deleteSkill, this.opts, { path: { name } }, signal);
    }
    listPlugins(signal) {
        return callControl(endpoints.listPlugins, this.opts, {}, signal);
    }
    getPlugin(name, version, signal) {
        return callControl(endpoints.getPlugin, this.opts, { path: { name }, query: { version } }, signal);
    }
    putPlugin(name, body, signal) {
        return callControl(endpoints.putPlugin, this.opts, { path: { name }, body: { ...body, name } }, signal);
    }
    deletePlugin(name, signal) {
        return callControl(endpoints.deletePlugin, this.opts, { path: { name } }, signal);
    }
}
