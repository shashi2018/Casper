import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Firestore } from '@google-cloud/firestore';
import * as jwt from 'jsonwebtoken';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';
import { generatePairingCode } from '../services/devicePairing';

const DEVICE_JWT_EXPIRY_SECS = 30 * 24 * 60 * 60; // 30 days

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

    // HMAC both values to a fixed 32-byte digest before comparing, so
    // timingSafeEqual is truly constant-time regardless of input length.
    const hmacKey = Buffer.from('casper-auth');
    const clientHash = crypto.createHmac('sha256', hmacKey).update(clientSecret).digest();
    const serverHash = crypto.createHmac('sha256', hmacKey).update(serverSecret).digest();
    if (!crypto.timingSafeEqual(clientHash, serverHash)) {
      res.status(401).json({ error: 'Invalid secret' });
      return;
    }

    const parsed = GenerateCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
      return;
    }

    const { userId } = parsed.data;

    if (!db) {
      res.status(503).json({ error: 'Database unavailable' });
      return;
    }

    const { code, expiresAt } = await generatePairingCode(userId, db);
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

    // Load JWT secret before any Firestore writes — fail fast so the pairing
    // code is not consumed without a token being issued.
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

    await codeRef.delete();
    await db.collection('pi_devices').doc(deviceId).set({
      userId,
      pairedAt: new Date(),
    });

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
