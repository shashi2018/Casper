import express, { Request, Response, NextFunction } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { getTravelAlerts, getPendingProposals } from './tools';

const PORT = process.env.PORT ?? '8093';
const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT ?? '';

const db = new Firestore({ projectId: PROJECT_ID || undefined });

const TOOL_DEFINITIONS = [
  {
    name: 'getTravelAlerts',
    description: 'Get recent travel disruption alerts detected from Gmail (flight/hotel cancellations, delays)',
    input_schema: {
      type: 'object' as const,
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
      type: 'object' as const,
      properties: {
        userId: { type: 'string', description: 'Casper user ID' },
      },
      required: ['userId'],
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
      case 'getTravelAlerts': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        const days = args['days'] != null ? Number(args['days']) : 7;
        result = await getTravelAlerts(userId, db, days);
        break;
      }
      case 'getPendingProposals': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        result = await getPendingProposals(userId, db);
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
    console.log(`mcp-travel listening on :${PORT}`);
  });
}
