import {
  getFinancialToolDefinitions,
  callFinancialTool,
  setFinancialToolHandler,
  clearFinancialToolHandler,
} from '../../../src/orchestrator/mcp-registry';

const originalFetch = global.fetch;

afterEach(() => {
  clearFinancialToolHandler();
  global.fetch = originalFetch;
  delete process.env.MCP_FINANCIAL_URL;
});

describe('getFinancialToolDefinitions', () => {
  it('returns exactly 4 tool definitions', () => {
    const defs = getFinancialToolDefinitions();
    expect(defs).toHaveLength(4);
  });

  it('includes getAccounts with correct shape', () => {
    const defs = getFinancialToolDefinitions();
    const tool = defs.find(d => d.name === 'getAccounts');
    expect(tool).toBeDefined();
    expect(tool?.input_schema.required).toContain('userId');
  });

  it('includes getTransactions', () => {
    const defs = getFinancialToolDefinitions();
    expect(defs.find(d => d.name === 'getTransactions')).toBeDefined();
  });

  it('includes getAnomalies', () => {
    const defs = getFinancialToolDefinitions();
    expect(defs.find(d => d.name === 'getAnomalies')).toBeDefined();
  });

  it('includes categorizeTransaction with description + amount required', () => {
    const defs = getFinancialToolDefinitions();
    const tool = defs.find(d => d.name === 'categorizeTransaction');
    expect(tool).toBeDefined();
    expect(tool?.input_schema.required).toContain('description');
    expect(tool?.input_schema.required).toContain('amount');
  });

  it('all tools have input_schema.type === object', () => {
    const defs = getFinancialToolDefinitions();
    for (const def of defs) {
      expect(def.input_schema.type).toBe('object');
    }
  });
});

describe('callFinancialTool — dev handler', () => {
  it('calls the registered dev handler instead of fetch', async () => {
    const handler = jest.fn().mockResolvedValue({ accounts: [] });
    setFinancialToolHandler(handler);

    const result = await callFinancialTool('getAccounts', { userId: 'u1' });

    expect(handler).toHaveBeenCalledWith('getAccounts', { userId: 'u1' }, undefined);
    expect(result).toEqual({ accounts: [] });
  });

  it('passes db argument through to the handler', async () => {
    const handler = jest.fn().mockResolvedValue([]);
    setFinancialToolHandler(handler);

    const fakeDb = {} as never;
    await callFinancialTool('getTransactions', { userId: 'u1', days: 7 }, fakeDb);

    expect(handler).toHaveBeenCalledWith('getTransactions', { userId: 'u1', days: 7 }, fakeDb);
  });
});

describe('callFinancialTool — no handler, no URL', () => {
  it('throws when neither handler nor MCP_FINANCIAL_URL is set', async () => {
    await expect(callFinancialTool('getAccounts', { userId: 'u1' })).rejects.toThrow(
      'MCP_FINANCIAL_URL not set and no dev handler registered'
    );
  });
});

describe('callFinancialTool — HTTP path', () => {
  it('POSTs to MCP_FINANCIAL_URL/tools/call and returns result', async () => {
    process.env.MCP_FINANCIAL_URL = 'http://localhost:8090';

    const mockFetch = jest.fn().mockResolvedValue({
      json: () => Promise.resolve({ ok: true, result: [{ accountId: 'acct_1' }] }),
    });
    global.fetch = mockFetch as typeof fetch;

    const result = await callFinancialTool('getAccounts', { userId: 'u1' });

    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:8090/tools/call',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'getAccounts', arguments: { userId: 'u1' } }),
      })
    );
    expect(result).toEqual([{ accountId: 'acct_1' }]);
  });

  it('throws when the MCP server returns ok: false', async () => {
    process.env.MCP_FINANCIAL_URL = 'http://localhost:8090';

    global.fetch = jest.fn().mockResolvedValue({
      json: () => Promise.resolve({ ok: false, error: 'Firestore unavailable' }),
    }) as typeof fetch;

    await expect(callFinancialTool('getAccounts', { userId: 'u1' })).rejects.toThrow(
      'MCP tool getAccounts failed: Firestore unavailable'
    );
  });
});
