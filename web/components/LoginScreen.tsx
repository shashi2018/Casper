'use client';

import { useState } from 'react';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase';

export default function LoginScreen() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    setLoading(true);
    setError(null);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(getFirebaseAuth(), provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#0f0f0f',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem',
        color: '#f9fafb',
        fontFamily: 'sans-serif',
      }}
    >
      <h1 style={{ fontSize: '2rem', fontWeight: 700, margin: 0 }}>Casper</h1>
      <p style={{ color: '#9ca3af', margin: 0 }}>Sign in to continue</p>

      <button
        onClick={handleSignIn}
        disabled={loading}
        style={{
          padding: '0.75rem 2rem',
          borderRadius: '0.5rem',
          border: 'none',
          background: loading ? '#374151' : '#4f46e5',
          color: '#fff',
          fontSize: '1rem',
          cursor: loading ? 'default' : 'pointer',
          transition: 'background 0.2s ease',
        }}
      >
        {loading ? 'Signing in…' : 'Sign in with Google'}
      </button>

      {error && (
        <p style={{ color: '#ef4444', fontSize: '0.875rem', maxWidth: 320, textAlign: 'center' }}>
          {error}
        </p>
      )}
    </main>
  );
}
