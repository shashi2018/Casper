'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';
import CasperOrb from '@/components/CasperOrb';
import TranscriptDisplay from '@/components/TranscriptDisplay';
import LoginScreen from '@/components/LoginScreen';
import { useCasperSocket } from '@/hooks/useCasperSocket';
import { useAudioPlayer } from '@/hooks/useAudioPlayer';

function VoiceInterface() {
  const { enqueue: enqueueAudio, cancel: cancelAudio } = useAudioPlayer();
  const { sendAudioChunk } = useCasperSocket(enqueueAudio);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const startRecording = useCallback(async () => {
    cancelAudio();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    mediaRecorderRef.current = recorder;

    recorder.ondataavailable = (e: BlobEvent) => {
      if (e.data.size === 0) return;
      e.data.arrayBuffer().then(sendAudioChunk);
    };

    recorder.start(250);
    setIsRecording(true);
  }, [sendAudioChunk, cancelAudio]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    recorder.stop();
    recorder.stream.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    setIsRecording(false);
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

export default function Home() {
  const [user, setUser] = useState<User | null | 'loading'>('loading');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getFirebaseAuth(), (u) => setUser(u));
    return unsubscribe;
  }, []);

  if (user === 'loading') return null;
  if (!user) return <LoginScreen />;
  return <VoiceInterface />;
}
