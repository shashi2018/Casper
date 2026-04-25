import { Firestore } from '@google-cloud/firestore';
import { getLogger } from '../bot/utils/logger';

export interface McpToolDefinition {
  name: string;
  description: string;
  input_schema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

let _devHandler: ((name: string, args: Record<string, unknown>, db?: Firestore) => Promise<unknown>) | null = null;

export function setFinancialToolHandler(
  fn: (name: string, args: Record<string, unknown>, db?: Firestore) => Promise<unknown>
): void {
  _devHandler = fn;
}

export function clearFinancialToolHandler(): void {
  _devHandler = null;
}

export function getFinancialToolDefinitions(): McpToolDefinition[] {
  return [
    {
      name: 'getAccounts',
      description: "Get the user's bank accounts from Plaid (type, subtype, last-4, institution; balances are encrypted and not returned by this tool)",
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string', description: 'Casper user ID' },
        },
        required: ['userId'],
      },
    },
    {
      name: 'getTransactions',
      description: 'Get recent bank transactions for the user',
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string' },
          days: { type: 'number', description: 'Number of days to look back (default 30)' },
        },
        required: ['userId'],
      },
    },
    {
      name: 'getAnomalies',
      description: 'Get detected financial anomalies for the user',
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string' },
          days: { type: 'number', description: 'Days to look back (default 30)' },
        },
        required: ['userId'],
      },
    },
    {
      name: 'categorizeTransaction',
      description: 'Categorize a transaction by its description and amount',
      input_schema: {
        type: 'object',
        properties: {
          description: { type: 'string', description: 'Transaction merchant name or description' },
          amount: { type: 'number', description: 'Transaction amount in USD' },
        },
        required: ['description', 'amount'],
      },
    },
  ];
}

export async function callFinancialTool(
  toolName: string,
  args: Record<string, unknown>,
  db?: Firestore
): Promise<unknown> {
  const logger = getLogger();

  if (_devHandler) {
    return _devHandler(toolName, args, db);
  }

  const mcpUrl = process.env.MCP_FINANCIAL_URL;
  if (!mcpUrl) {
    throw new Error('MCP_FINANCIAL_URL not set and no dev handler registered');
  }

  const resp = await fetch(`${mcpUrl}/tools/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: toolName, arguments: args }),
  });

  const body = await resp.json() as { ok: boolean; result?: unknown; error?: string };
  if (!body.ok) {
    throw new Error(`MCP tool ${toolName} failed: ${body.error}`);
  }

  logger.debug('MCP tool called', { tool: toolName, ok: body.ok });
  return body.result;
}
