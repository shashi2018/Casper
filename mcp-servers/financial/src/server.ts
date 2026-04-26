import express, { Request, Response, NextFunction } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { getAccounts, getTransactions, getAnomalies, categorizeTransaction } from './tools';

const PORT = process.env.PORT ?? '8090';
const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT ?? '';

const db = new Firestore({ projectId: PROJECT_ID || undefined });

const TOOL_DEFINITIONS = [
  {
    name: 'getAccounts',
    description: "Get the user's bank accounts from Plaid (type, subtype, last-4, institution; balances are encrypted and not returned by this tool)",
    input_schema: {
      type: 'object' as const,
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
      type: 'object' as const,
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
      type: 'object' as const,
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
      type: 'object' as const,
      properties: {
        description: { type: 'string', description: 'Transaction merchant name or description' },
        amount: { type: 'number', description: 'Transaction amount in USD' },
      },
      required: ['description', 'amount'],
    },
  },
];

export const app = express();
app.use(express.json());

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/tools', (_req: Request, res: Response) => {
  res.json(TOOL_DEFINITIONS);
});

app.post('/tools/call', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, arguments: args } = req.body as { name: string; arguments?: Record<string, unknown> };

    if (!name || typeof name !== 'string') {
      res.status(400).json({ ok: false, error: 'missing tool name' });
      return;
    }

    if (!args || typeof args !== 'object') {
      res.status(400).json({ ok: false, error: 'arguments required' });
      return;
    }

    let result: unknown;

    switch (name) {
      case 'getAccounts': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        result = await getAccounts(userId, db);
        break;
      }
      case 'getTransactions': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        const days = args['days'] != null ? Number(args['days']) : 30;
        result = await getTransactions(userId, db, days);
        break;
      }
      case 'getAnomalies': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        const days = args['days'] != null ? Number(args['days']) : 30;
        result = await getAnomalies(userId, db, days);
        break;
      }
      case 'categorizeTransaction': {
        const description = String(args['description'] ?? '');
        const amount = Number(args['amount'] ?? 0);
        if (!description) { res.status(400).json({ ok: false, error: 'description required' }); return; }
        result = await categorizeTransaction(description, amount);
        break;
      }
      default:
        res.status(404).json({ ok: false, error: `unknown tool: ${name}` });
        return;
    }

    res.json({ ok: true, result });
  } catch (err) {
    next(err);
  }
});

// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ ok: false, error: err.message });
});

export function startServer(): void {
  app.listen(Number(PORT), () => {
    console.log(`mcp-financial listening on :${PORT}`);
  });
}
