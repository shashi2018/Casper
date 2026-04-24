'use client';

import { useCasperStore, OrbState } from '@/store/useCasperStore';
import styles from './Orb.module.css';

const STATE_LABELS: Record<OrbState, string> = {
  idle:         'Casper is idle',
  listening:    'Casper is listening',
  thinking:     'Casper is thinking',
  speaking:     'Casper is speaking',
  error:        'Casper encountered an error',
  disconnected: 'Casper is disconnected',
};

export default function CasperOrb() {
  const orbState = useCasperStore((s) => s.orbState);

  return (
    <div
      className={`${styles.orb} ${styles[orbState]}`}
      role="img"
      aria-label={STATE_LABELS[orbState]}
    />
  );
}
