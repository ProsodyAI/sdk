import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdapterJobId,
  AdapterUuid,
  ProsodyClient,
  type AdapterProvisionRequest,
} from '../src/index.js';

describe('AdaptersClient & value objects', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('validates AdapterUuid and AdapterJobId at construction', () => {
    const id = AdapterUuid.parse('6F8A2A71-8C9D-4D62-9B44-4D045E31C5A1');
    expect(id.value).toBe('6f8a2a71-8c9d-4d62-9b44-4d045e31c5a1');
    expect(id.connectorId).toBe('adp_6f8a2a71-8c9d-4d62-9b44-4d045e31c5a1');
    expect(() => AdapterUuid.parse('not-a-uuid')).toThrow(/Invalid canonical adapter UUID/);

    const jobId = AdapterJobId.parse('adpjob_01TESTJOB0000000000000000');
    expect(jobId.value).toBe('adpjob_01TESTJOB0000000000000000');
    expect(() => AdapterJobId.parse('bad_job')).toThrow(/Invalid adapter job ID/);
  });

  it('provisions all four source kinds via typed AdapterProvisionRequest', async () => {
    const seen: { url: string; body: unknown }[] = [];
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      seen.push({ url, body });
      return new Response(
        JSON.stringify({
          job_id: 'adpjob_01TESTJOB0000000000000000',
          organization_id: 'org_test',
          source_kind: (body as { source_kind?: string })?.source_kind ?? 'connector',
          adapter_id: '6f8a2a71-8c9d-4d62-9b44-4d045e31c5a1',
          connector_id: 'adp_6f8a2a71-8c9d-4d62-9b44-4d045e31c5a1',
          canonical_url: 'https://api.prosodyai.app/v1/adapters/6f8a2a71-8c9d-4d62-9b44-4d045e31c5a1/mcp',
          target_key: 'test-target',
          target_name: 'Test Target',
          kind: 'mcp_bridge',
          domain: '',
          status: 'pending',
          created_at: '2026-12-18T00:00:00Z',
          updated_at: '2026-12-18T00:00:00Z',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      );
    };

    vi.stubGlobal('fetch', fakeFetch);
    const client = new ProsodyClient({
      apiKey: 'psk_test_1234567890123456',
      baseUrl: 'https://api.prosodyai.app',
      timeout: 5000,
    }).adapters;

    const requests: AdapterProvisionRequest[] = [
      { source_kind: 'connector', target_name: 'Billing', domain: 'api.billing.example', goal: 'Invoices' },
      {
        source_kind: 'plugin',
        target_name: 'CRM MCP',
        goal: 'CRM',
        plugin_source: { plugin_ref: '@acme/crm', upstream_mcp_url: 'https://mcp.crm.example/mcp' },
      },
      {
        source_kind: 'skill',
        target_name: 'Refund Skill',
        goal: 'Verify callers',
        skill_source: { skill_name: 'refund-skill', instructions: 'Verify caller identity.' },
      },
      {
        source_kind: 'repository',
        target_name: 'Orders Repo',
        goal: 'Synthesize from repo',
        repository_source: { repo_owner: 'acme', repo_name: 'orders-sdk', ref: 'main' },
      },
    ];

    for (const req of requests) {
      const out = await client.provision(req);
      expect(out.source_kind).toBe(req.source_kind);
    }
    expect(seen).toHaveLength(4);
  });
});
