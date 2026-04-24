'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useCasperStore } from '@/store/useCasperStore';
import { OrbState } from '@/store/useCasperStore';

const WS_URL = process.env.NEXT_PUBLIC_CASPER_WS_URL ?? 'ws://localhost:3001';

const BACKOFF_BASE_MS = 1000;
const BACKOFF_MAX_MS = 30_000;

function backoffDelay(attempt: number): number {
  return Math.min(BACKOFF_BASE_MS * 2 ** attempt, BACKOFF_MAX_MS);
}

// TODO (task 6.2.4): Replace with real Firebase auth:
//   import { getAuth } from 'firebase/auth';
//   return getAuth().currentUser?.getIdToken() ?? null;
async function getIdToken(): Promise<string | null> {
  return 'mock-firebase-id-token';
}

type ServerMessage =
  | { type: 'status'; status: OrbState }
  | { type: 'transcript'; text: string; isFinal: boolean }
  | { type: 'response'; text: string }
  | { type: 'error'; message: string };

export interface CasperSocketHandle {
  sendAudioChunk: (buffer: ArrayBuffer) => void;
  isConnected: boolean;
}

export function useCasperSocket(
  onAudioChunk?: (data: ArrayBuffer) => void
): CasperSocketHandle {
  const setOrbState = useCasperStore((s) => s.setOrbState);
  const setTranscript = useCasperStore((s) => s.setTranscript);

  const wsRef = useRef<WebSocket | null>(null);
  const attemptRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);

  const [isConnected, setIsConnected] = useState(false);

  const connect = useCallback(async () => {
    if (unmountedRef.current) return;

    const token = await getIdToken();
    if (!token) return;

    const url = `${WS_URL}/voice?auth_token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current) { ws.close(); return; }
      attemptRef.current = 0;
      setIsConnected(true);
    };

    ws.onmessage = (event: MessageEvent) => {
      // Binary frame → TTS audio chunk
      if (event.data instanceof ArrayBuffer) {
        onAudioChunk?.(event.data);
        return;
      }

      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data as string) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'status':
          setOrbState(msg.status);
          break;
        case 'transcript':
          setTranscript(msg.text);
          break;
        case 'response':
          setTranscript(msg.text);
          break;
        case 'error':
          setOrbState('error');
          break;
      }
    };

    ws.onclose = () => {
      if (unmountedRef.current) return;
      setIsConnected(false);
      setOrbState('disconnected');

      const delay = backoffDelay(attemptRef.current);
      attemptRef.current += 1;

      timerRef.current = setTimeout(() => {
        connect();
      }, delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [setOrbState, setTranscript, onAudioChunk]);

  useEffect(() => {
    unmountedRef.current = false;
    connect();

    return () => {
      unmountedRef.current = true;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const sendAudioChunk = useCallback((buffer: ArrayBuffer) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(buffer);
    }
  }, []);

  return { sendAudioChunk, isConnected };
}
