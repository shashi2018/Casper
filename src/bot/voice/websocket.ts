import http from 'http';
import { URL } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import * as admin from 'firebase-admin';
import * as jwt from 'jsonwebtoken';
import { Firestore } from '@google-cloud/firestore';
import { logInfo, logError } from '../utils/logger';
import { createSttStream, SttStream, TranscriptEvent } from './stt-service';
import { createTtsStream } from './tts-service';
import { orchestrate, orchestrateStream } from '../../orchestrator/orchestrate';
import { loadSecret } from '../../utils/secrets/load-secret';
import { logAction } from '../../autonomy/logAction';

interface AuthenticatedSocket extends WebSocket {
  uid: string;
  isPiDevice?: boolean;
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

interface DeviceTokenPayload {
  sub: string;
  userId: string;
}

async function verifyDeviceToken(token: string): Promise<{ userId: string; deviceId: string }> {
  const secret = await loadSecret('CASPER_DEVICE_JWT_SECRET');
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] }) as DeviceTokenPayload;
  return { userId: payload.userId, deviceId: payload.sub };
}

function send(socket: WebSocket, payload: object): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

interface VoiceSession {
  stt: SttStream | null;
  processingTurn: boolean;
}

function bindSttEvents(
  stt: SttStream,
  socket: WebSocket,
  uid: string,
  session: VoiceSession,
  db?: Firestore,
  isPiDevice?: boolean
): void {
  stt.on('transcript', (event: TranscriptEvent) => {
    if (!event.isFinal) {
      send(socket, { type: 'transcript', text: event.text, isFinal: false });
      return;
    }

    session.processingTurn = true;
    session.stt = null;
    stt.destroy();

    send(socket, { type: 'status', status: 'thinking' });

    (async () => {
      try {
        let sentenceBuffer = '';
        let firstChunkSent = false;

        for await (const chunk of orchestrateStream(
          { userId: uid, inputText: event.text, channel: 'voice' },
          db
        )) {
          sentenceBuffer += chunk;

          // Flush complete sentences to TTS as they arrive.
          const sentenceEnd = sentenceBuffer.search(/[.!?][\s\n]|[.!?]$/);
          if (sentenceEnd !== -1) {
            const sentence = sentenceBuffer.slice(0, sentenceEnd + 1).trim();
            sentenceBuffer = sentenceBuffer.slice(sentenceEnd + 1);

            if (sentence) {
              if (!firstChunkSent) {
                send(socket, { type: 'status', status: 'speaking' });
                firstChunkSent = true;
              }
              const tts = createTtsStream(sentence);
              tts.on('data', (ttsChunk: { mimeType: string; data: Buffer }) => {
                if (socket.readyState === WebSocket.OPEN) {
                  socket.send(ttsChunk.data);
                }
              });
              tts.on('error', (err: Error) => {
                logError('TTS chunk failed', err);
              });
            }
          }
        }

        // Flush any remaining text after the stream ends.
        const remainder = sentenceBuffer.trim();
        if (remainder) {
          if (!firstChunkSent) {
            send(socket, { type: 'status', status: 'speaking' });
          }
          const tts = createTtsStream(remainder);
          tts.on('data', (ttsChunk: { mimeType: string; data: Buffer }) => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(ttsChunk.data);
            }
          });
          tts.on('error', (err: Error) => {
            logError('TTS remainder failed', err);
          });
        }

        if (isPiDevice && db) {
          logAction({
            user_id: uid,
            domain: 'voice',
            action_type: 'voice_turn',
            description: event.text.slice(0, 200),
            status: 'executed',
            autonomy_level: 'supervised',
            urgency: 'brief',
            interface: 'pi',
          }, db).catch(() => { /* non-fatal */ });
        }
      } catch (err: unknown) {
        logError('Orchestrator stream failed during voice turn', err instanceof Error ? err : new Error(String(err)));
        send(socket, { type: 'error', message: 'Something went wrong. Please try again.' });
        send(socket, { type: 'status', status: 'idle' });
      } finally {
        session.processingTurn = false;
      }
    })();
  });

  stt.on('error', (err: Error) => {
    logError('STT stream error', err);
    session.stt = null;
    session.processingTurn = false;
    send(socket, { type: 'error', message: 'Speech recognition failed.' });
    send(socket, { type: 'status', status: 'idle' });
  });
}

export function attachVoiceWebSocket(server: http.Server, db?: Firestore): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (req: http.IncomingMessage, socket, head) => {
    const rawUrl = req.url ?? '/';
    const requestUrl = new URL(rawUrl, 'ws://localhost');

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

    let uid: string;
    let isPiDevice = false;
    try {
      const decoded = await getAdminApp().auth().verifyIdToken(token);
      uid = decoded.uid;
    } catch {
      // Not a Firebase token — try device JWT
      try {
        const { userId } = await verifyDeviceToken(token);
        uid = userId;
        isPiDevice = true;
      } catch {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      const authedSocket = ws as AuthenticatedSocket;
      authedSocket.uid = uid;
      authedSocket.isPiDevice = isPiDevice;
      wss.emit('connection', authedSocket, req);
    });
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage) => {
    const authedSocket = ws as AuthenticatedSocket;
    logInfo('Voice WebSocket connected', { uid: authedSocket.uid });

    const session: VoiceSession = { stt: null, processingTurn: false };

    ws.on('message', (data: Buffer | ArrayBuffer | Buffer[]) => {
      if (!Buffer.isBuffer(data) && !(data instanceof ArrayBuffer)) return;
      if (session.processingTurn) return;

      const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);

      if (!session.stt) {
        const stt = createSttStream();
        session.stt = stt;
        bindSttEvents(stt, ws, authedSocket.uid, session, db, authedSocket.isPiDevice);
        send(ws, { type: 'status', status: 'listening' });
      }

      session.stt.write(chunk);
    });

    ws.on('close', () => {
      logInfo('Voice WebSocket disconnected', { uid: authedSocket.uid });
      session.stt?.destroy();
      session.stt = null;
    });

    ws.on('error', (err: Error) => {
      logError('Voice WebSocket error', err);
      session.stt?.destroy();
      session.stt = null;
    });
  });

  logInfo('Voice WebSocket server attached at /voice', {});
}
