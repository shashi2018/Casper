'use client';

import { useCasperStore } from '@/store/useCasperStore';

export default function TranscriptDisplay() {
  const transcript = useCasperStore((s) => s.transcript);

  if (!transcript) return null;

  return (
    <p
      style={{
        color: '#e5e7eb',
        fontSize: '1rem',
        textAlign: 'center',
        maxWidth: '480px',
        lineHeight: 1.6,
        margin: '0 auto',
      }}
    >
      {transcript}
    </p>
  );
}
