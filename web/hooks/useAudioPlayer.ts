'use client';

import { useRef, useCallback, useEffect } from 'react';
import { useCasperStore } from '@/store/useCasperStore';

export interface AudioPlayerHandle {
  enqueue: (chunk: ArrayBuffer) => void;
  cancel: () => void;
}

/**
 * Streams audio chunks into an AudioContext for low-latency playback.
 * Sets orbState to 'speaking' when playback begins, 'idle' when done.
 * Cancels in-flight playback if cancel() is called (e.g. user starts speaking again).
 */
export function useAudioPlayer(): AudioPlayerHandle {
  const setOrbState = useCasperStore((s) => s.setOrbState);

  const contextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const playingRef = useRef(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      contextRef.current?.close();
    };
  }, []);

  function getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!contextRef.current || contextRef.current.state === 'closed') {
      contextRef.current = new AudioContext();
      nextStartTimeRef.current = 0;
    }
    return contextRef.current;
  }

  const enqueue = useCallback(
    async (chunk: ArrayBuffer) => {
      const ctx = getContext();
      if (!ctx) return;

      cancelledRef.current = false;

      let audioBuffer: AudioBuffer;
      try {
        audioBuffer = await ctx.decodeAudioData(chunk.slice(0));
      } catch {
        return;
      }

      if (cancelledRef.current) return;

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now, nextStartTimeRef.current);
      nextStartTimeRef.current = startAt + audioBuffer.duration;

      if (!playingRef.current) {
        playingRef.current = true;
        setOrbState('speaking');
      }

      source.onended = () => {
        if (ctx.currentTime >= nextStartTimeRef.current - 0.05) {
          playingRef.current = false;
          if (!cancelledRef.current) {
            setOrbState('idle');
          }
        }
      };

      source.start(startAt);
    },
    [setOrbState]
  );

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    playingRef.current = false;

    // Close and recreate the context to stop all in-flight playback immediately
    contextRef.current?.close();
    contextRef.current = null;
    nextStartTimeRef.current = 0;
  }, []);

  return { enqueue, cancel };
}
