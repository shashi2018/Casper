'use client';

import { useRef, useState, useCallback } from 'react';
import CasperOrb from '@/components/CasperOrb';
import TranscriptDisplay from '@/components/TranscriptDisplay';
import { useCasperSocket } from '@/hooks/useCasperSocket';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

export default function Home() {
  const { enqueue: enqueueAudio, cancel: cancelAudio } = useAudioPlayer();
  const { sendAudioChunk } = useCasperSocket(enqueueAudio);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const startRecording = useCallback(async () => {
    // Cancel any in-progress TTS playback when user starts speaking
    cancelAudio();

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data.size === 0) return;
      e.data.arrayBuffer().then(sendAudioChunk);
    };

    recorder.start(250); // emit chunks every 250ms
    setIsRecording(true);
    // Orb state is set by the server on first audio chunk received (via 'status: listening')
  }, [sendAudioChunk, cancelAudio]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    recorder.stop();
    recorder.stream.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    setIsRecording(false);
    // Orb state transitions (thinking → speaking → idle) are server-driven
  }, []);

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#0f0f0f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2rem',
        padding: '2rem',
      }}
    >
      <CasperOrb />

      <TranscriptDisplay />

      <button
        onMouseDown={startRecording}
        onMouseUp={stopRecording}
        onTouchStart={startRecording}
        onTouchEnd={stopRecording}
        aria-label={isRecording ? 'Stop recording' : 'Hold to speak'}
        style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          border: 'none',
          cursor: 'pointer',
          fontSize: '1.75rem',
          background: isRecording ? '#dc2626' : '#374151',
          transition: 'background 0.2s ease',
        }}
      >
        🎙️
      </button>
    </main>
  );
}
