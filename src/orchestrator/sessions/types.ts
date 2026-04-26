import { Timestamp } from '@google-cloud/firestore';

export interface SessionTurn {
  ts: Timestamp;
  userMessage: string;
  assistantResponse: string;
  surface: string;
}

export interface Session {
  sessionId: string;
  turns: SessionTurn[];
  lastSurface: string;
  lastTurnTs: Timestamp;
}
