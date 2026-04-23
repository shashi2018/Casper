/**
 * Voice WebSocket Server
 *
 * Attaches a WebSocket server to the existing HTTP server for real-time audio
 * streaming. Authenticates connections via Firebase ID tokens before upgrading.
 *
 * @module @casper/bot/voice/websocket
 */

import http from 'http';
import { URL } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import * as admin from 'firebase-admin';
import { logInfo, logError } from '../utils/logger';

/** WebSocket extended with the authenticated Firebase uid. */
interface AuthenticatedSocket extends WebSocket {
  uid: string;
}

let adminApp: admin.app.App | null = null;

function getAdminApp(): admin.app.App {
  if (!adminApp) {
    adminApp = admin.apps.length
      ? admin.apps[0]!
      : admin.initializeApp({ projectId: process.env.GOOGLE_CLOUD_PROJECT || 'casper-2369' });
  }
  return adminApp;
}

/**
 * Send a JSON message to a WebSocket client safely.
 */
function send(socket: WebSocket, payload: object): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

/**
 * Simulate a Google Cloud Speech-to-Text V2 streaming session.
 * Returns mock transcript text after accumulating audio bytes.
 *
 * TODO: Replace with real @google-cloud/speech V2 StreamingRecognize call once
 * Task 2 (stt-service.ts) is wired in.
 */
function mockSttProcess(socket: WebSocket): void {
  send(socket, { type: 'status', status: 'thinking' });

  // Simulate async STT latency
  setTimeout(() => {
    send(socket, { type: 'transcript', text: 'mock text' });
  }, 300);
}

/**
 * Attach a WebSocket server to an existing HTTP server.
 * The WebSocket server handles `/voice` upgrade requests.
 *
 * @param server - The Node.js HTTP server created by Express.
 */
export function attachVoiceWebSocket(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (req: http.IncomingMessage, socket, head) => {
    const rawUrl = req.url ?? '/';
    const requestUrl = new URL(rawUrl, 'ws://localhost');

    // Only handle /voice upgrades; let other paths fall through
    if (requestUrl.pathname !== '/voice') {
      socket.destroy();
      return;
    }

    const token = requestUrl.searchParams.get('auth_token');
    if (!token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const decoded = await getAdminApp().auth().verifyIdToken(token);
      const uid = decoded.uid;

      wss.handleUpgrade(req, socket, head, (ws) => {
        const authedSocket = ws as AuthenticatedSocket;
        authedSocket.uid = uid;
        wss.emit('connection', authedSocket, req);
      });
    } catch (err) {
      logError('WebSocket auth failed', err as Error);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage) => {
    const authedSocket = ws as AuthenticatedSocket;
    logInfo('Voice WebSocket connected', { uid: authedSocket.uid });

    ws.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
      // Accept binary audio chunks only
      if (!Buffer.isBuffer(data) && !(data instanceof ArrayBuffer)) return;

      // Pipe to mock STT session
      mockSttProcess(ws);
    });

    ws.on('close', () => {
      logInfo('Voice WebSocket disconnected', { uid: authedSocket.uid });
    });

    ws.on('error', (err: Error) => {
      logError('Voice WebSocket error', err);
    });
  });

  logInfo('Voice WebSocket server attached at /voice', {});
}
