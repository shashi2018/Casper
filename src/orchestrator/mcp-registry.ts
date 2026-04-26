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

type DevHandler = (name: string, args: Record<string, unknown>, db?: Firestore) => Promise<unknown>;

// -----------------------------------------------------------------------
// Financial MCP
// -----------------------------------------------------------------------

let _financialDevHandler: DevHandler | null = null;

export function setFinancialToolHandler(fn: DevHandler): void {
  _financialDevHandler = fn;
}

export function clearFinancialToolHandler(): void {
  _financialDevHandler = null;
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
  return _callMcpTool('MCP_FINANCIAL_URL', toolName, args, db, _financialDevHandler);
}

// -----------------------------------------------------------------------
// News MCP
// -----------------------------------------------------------------------

let _newsDevHandler: DevHandler | null = null;

export function setNewsToolHandler(fn: DevHandler): void {
  _newsDevHandler = fn;
}

export function clearNewsToolHandler(): void {
  _newsDevHandler = null;
}

export function getNewsToolDefinitions(): McpToolDefinition[] {
  return [
    {
      name: 'getNewsArticles',
      description: 'Get recent news articles from the ingestion pipeline (global, not user-specific)',
      input_schema: {
        type: 'object',
        properties: {
          hours: { type: 'number', description: 'Look-back window in hours (default 12)' },
        },
        required: [],
      },
    },
  ];
}

export async function callNewsTool(
  toolName: string,
  args: Record<string, unknown>,
  db?: Firestore
): Promise<unknown> {
  return _callMcpTool('MCP_NEWS_URL', toolName, args, db, _newsDevHandler);
}

// -----------------------------------------------------------------------
// Health MCP
// -----------------------------------------------------------------------

let _healthDevHandler: DevHandler | null = null;

export function setHealthToolHandler(fn: DevHandler): void {
  _healthDevHandler = fn;
}

export function clearHealthToolHandler(): void {
  _healthDevHandler = null;
}

export function getHealthToolDefinitions(): McpToolDefinition[] {
  return [
    {
      name: 'getHealthGoals',
      description: "Get the user's active health goals and progress",
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string', description: 'Casper user ID' },
        },
        required: ['userId'],
      },
    },
    {
      name: 'getUpcomingEvents',
      description: "Get the user's upcoming calendar events within a time window",
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string', description: 'Casper user ID' },
          hoursAhead: { type: 'number', description: 'Hours to look ahead (default 24)' },
        },
        required: ['userId'],
      },
    },
  ];
}

export async function callHealthTool(
  toolName: string,
  args: Record<string, unknown>,
  db?: Firestore
): Promise<unknown> {
  return _callMcpTool('MCP_HEALTH_URL', toolName, args, db, _healthDevHandler);
}

// -----------------------------------------------------------------------
// Travel MCP
// -----------------------------------------------------------------------

let _travelDevHandler: DevHandler | null = null;

export function setTravelToolHandler(fn: DevHandler): void {
  _travelDevHandler = fn;
}

export function clearTravelToolHandler(): void {
  _travelDevHandler = null;
}

export function getTravelToolDefinitions(): McpToolDefinition[] {
  return [
    {
      name: 'getTravelAlerts',
      description: 'Get recent travel disruption alerts detected from Gmail (flight/hotel cancellations, delays)',
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string', description: 'Casper user ID' },
          days: { type: 'number', description: 'Days to look back (default 7)' },
        },
        required: ['userId'],
      },
    },
    {
      name: 'getPendingProposals',
      description: 'Get pending supervised actions awaiting approval (all domains — useful for morning brief context)',
      input_schema: {
        type: 'object',
        properties: {
          userId: { type: 'string', description: 'Casper user ID' },
        },
        required: ['userId'],
      },
    },
  ];
}

export async function callTravelTool(
  toolName: string,
  args: Record<string, unknown>,
  db?: Firestore
): Promise<unknown> {
  return _callMcpTool('MCP_TRAVEL_URL', toolName, args, db, _travelDevHandler);
}

// -----------------------------------------------------------------------
// Convenience: all tool definitions for the orchestrator's system prompt
// -----------------------------------------------------------------------

export function getAllMcpToolDefinitions(): McpToolDefinition[] {
  return [
    ...getFinancialToolDefinitions(),
    ...getNewsToolDefinitions(),
    ...getHealthToolDefinitions(),
    ...getTravelToolDefinitions(),
  ];
}

// -----------------------------------------------------------------------
// Internal HTTP transport (shared by all four servers)
// -----------------------------------------------------------------------

async function _callMcpTool(
  envVar: string,
  toolName: string,
  args: Record<string, unknown>,
  db: Firestore | undefined,
  devHandler: DevHandler | null
): Promise<unknown> {
  const logger = getLogger();

  if (devHandler) {
    return devHandler(toolName, args, db);
  }

  const mcpUrl = process.env[envVar];
  if (!mcpUrl) {
    throw new Error(`${envVar} not set and no dev handler registered`);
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
