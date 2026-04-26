import express, { Request, Response, NextFunction } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { getHealthGoals, getUpcomingEvents } from './tools';

const PORT = process.env.PORT ?? '8092';
const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT ?? '';

const db = new Firestore({ projectId: PROJECT_ID || undefined });

const TOOL_DEFINITIONS = [
  {
    name: 'getHealthGoals',
    description: "Get the user's active health goals and progress",
    input_schema: {
      type: 'object' as const,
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
      type: 'object' as const,
      properties: {
        userId: { type: 'string', description: 'Casper user ID' },
        hoursAhead: { type: 'number', description: 'Hours to look ahead (default 24)' },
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
      case 'getHealthGoals': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        result = await getHealthGoals(userId, db);
        break;
      }
      case 'getUpcomingEvents': {
        const userId = String(args['userId'] ?? '');
        if (!userId) { res.status(400).json({ ok: false, error: 'userId required' }); return; }
        const hoursAhead = args['hoursAhead'] != null ? Number(args['hoursAhead']) : 24;
        result = await getUpcomingEvents(userId, db, hoursAhead);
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
    console.log(`mcp-health listening on :${PORT}`);
  });
}
