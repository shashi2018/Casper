import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';

const CODE_BYTES = 3;
const CODE_EXPIRY_MS = 10 * 60 * 1000;

export interface PairingCode {
  code: string;
  expiresAt: Date;
}

export async function generatePairingCode(userId: string, db: Firestore): Promise<PairingCode> {
  const code = crypto.randomBytes(CODE_BYTES).toString('hex');
  const expiresAt = new Date(Date.now() + CODE_EXPIRY_MS);

  await db.collection('pairing_codes').doc(code).set({
    userId,
    expiresAt,
    createdAt: new Date(),
  });

  return { code, expiresAt };
}
