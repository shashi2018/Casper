import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Firestore } from '@google-cloud/firestore';
import * as jwt from 'jsonwebtoken';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';

const DEVICE_JWT_EXPIRY_SECS = 30 * 24 * 60 * 60; // 30 days
const CODE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const CODE_BYTES = 3;

const PairSchema = z.object({
  deviceId: z.string().min(1),
  code: z.string().length(6),
});

const GenerateCodeSchema = z.object({
  userId: z.string().min(1),
});

export function createDeviceRouter(db?: Firestore): Router {
  const router = Router();
  const logger = getLogger();

  router.post('/generate-code', async (req: Request, res: Response): Promise<void> => {
    const clientSecret = req.headers['x-casper-secret'];
    if (!clientSecret || typeof clientSecret !== 'string') {
      res.status(401).json({ error: 'Missing X-Casper-Secret header' });
      return;
    }

    let serverSecret: string;
    try {
      serverSecret = await loadSecret('CASPER_SHORTCUT_SECRET');
    } catch (err) {
      logger.error('Failed to load CASPER_SHORTCUT_SECRET', {
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Server configuration error' });
      return;
    }

    const clientBuf = Buffer.from(clientSecret);
    const serverBuf = Buffer.from(serverSecret);
    if (clientBuf.length !== serverBuf.length ||
        !crypto.timingSafeEqual(clientBuf, serverBuf)) {
      res.status(401).json({ error: 'Invalid secret' });
      return;
    }

    const parsed = GenerateCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
      return;
    }

    const { userId } = parsed.data;
    const code = crypto.randomBytes(CODE_BYTES).toString('hex');
    const now = Date.now();
    const expiresAt = new Date(now + CODE_EXPIRY_MS);

    if (db) {
      await db.collection('pairing_codes').doc(code).set({
        userId,
        expiresAt,
        createdAt: new Date(now),
      });
    }

    res.json({ code, expiresAt: expiresAt.toISOString() });
  });

  router.post('/pair', async (req: Request, res: Response): Promise<void> => {
    const parsed = PairSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
      return;
    }

    const { deviceId, code } = parsed.data;

    if (!db) {
      res.status(503).json({ error: 'Database unavailable' });
      return;
    }

    const codeRef = db.collection('pairing_codes').doc(code);
    const codeDoc = await codeRef.get();

    if (!codeDoc.exists) {
      res.status(400).json({ error: 'Unknown pairing code' });
      return;
    }

    const codeData = codeDoc.data() as { userId: string; expiresAt: FirebaseFirestore.Timestamp | Date };
    const expiresAt = codeData.expiresAt instanceof Date
      ? codeData.expiresAt
      : (codeData.expiresAt as FirebaseFirestore.Timestamp).toDate();

    if (expiresAt < new Date()) {
      res.status(400).json({ error: 'Pairing code expired' });
      return;
    }

    const { userId } = codeData;

    await codeRef.delete();
    await db.collection('pi_devices').doc(deviceId).set({
      userId,
      pairedAt: new Date(),
    });

    let jwtSecret: string;
    try {
      jwtSecret = await loadSecret('CASPER_DEVICE_JWT_SECRET');
    } catch (err) {
      logger.error('Failed to load CASPER_DEVICE_JWT_SECRET', {
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Server configuration error' });
      return;
    }

    const token = jwt.sign(
      { sub: deviceId, userId },
      jwtSecret,
      { algorithm: 'HS256', expiresIn: DEVICE_JWT_EXPIRY_SECS }
    );

    const endpoint = process.env.CASPER_WS_ENDPOINT || 'wss://casper-bot.run.app/voice';

    res.json({ token, endpoint });
  });

  return router;
}
