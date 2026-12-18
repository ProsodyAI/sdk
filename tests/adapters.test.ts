import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ProsodyClient,
  type AdapterProvisionJobOut,
  type AdapterProvisionRequest,
  type AdapterSourceKind,
} from '../src/index.js';

function makeFetchMock(handler: (url: string, init?: RequestInit) => Response): typeof fetch {
  return (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(handler(url, init));
  };
}

describe('AdaptersClient across all four customer extension sources', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('provisions connector, plugin, skill, and repository sources via /v1/adapters/provision', async () => {
    const requests: AdapterProvisionRequest[] = [];
    const mockFetch = makeFetchMock((url, init) => {
      expect(url).toBe('https://api.prosodyai.app/v1/adapters/provision');
      expect(init?.method).toBe('POST');
      const body = JSON.parse(String(init?.body ?? '{}')) as AdapterProvisionRequest;
      requests.push(body);
      const sourceKind: AdapterSourceKind = body.source_kind ?? 'connector';
      const job: AdapterProvisionJobOut = {
        job_id: `adpjob_${sourceKind}_01`,
        organization_id: 'org_test',
        source_kind: sourceKind,
        adapter_id: '11111111-2222-5333-8444-555555555555',
        connector_id: 'adp_11111111-2222-5333-8444-555555555555',
        canonical_url: 'https://api.prosodyai.app/v1/adapters/11111111-2222-5333-8444-555555555555/mcp',
        target_key: body.target_name.toLowerCase().replace(/\s+/g, '-'),
        target_name: body.target_name,
        kind: body.kind ?? 'mcp_bridge',
        domain: body.domain ?? '',
        status: 'pending',
        created_at: '2026-12-18T00:00:00Z',
        updated_at: '2026-12-18T00:00:00Z',
      };
      return new Response(JSON.stringify(job), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    });

    vi.stubGlobal('fetch', mockFetch);
    const client = new ProsodyClient({
      apiKey: 'psk_test_key',
      baseUrl: 'https://api.prosodyai.app',
    });

    const payloads: AdapterProvisionRequest[] = [
      {
        source_kind: 'connector',
        target_name: 'Acme Billing',
        domain: 'api.acme-billing.example',
        goal: 'Look up invoices',
      },
      {
        source_kind: 'plugin',
        target_name: 'Acme CRM Plugin',
        goal: 'Bridge MCP tools',
        plugin_source: {
          plugin_ref: '@acme/crm-mcp',
          upstream_mcp_url: 'https://mcp.acme-crm.example/mcp',
        },
      },
      {
        source_kind: 'skill',
        target_name: 'Refund Verification Desk',
        goal: 'Verify identity before refunds',
        skill_source: {
          skill_markdown: '---\nname: refund-desk\ndescription: Refund gate\n---\nVerify caller identity.',
        },
      },
      {
        source_kind: 'repository',
        target_name: 'Acme Orders Repo',
        goal: 'Synthesize adapter from GitHub repository',
        repository_source: {
          repo_owner: 'acme-corp',
          repo_name: 'orders-sdk',
          ref: 'main',
        },
      },
    ];

    for (const payload of payloads) {
      const job = await client.adapters.provision(payload);
      expect(job.source_kind).toBe(payload.source_kind);
      expect(job.canonical_url).toContain('/v1/adapters/');
    }
    expect(requests.map((r) => r.source_kind)).toEqual(['connector', 'plugin', 'skill', 'repository']);
  });
});
