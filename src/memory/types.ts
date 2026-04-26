import { Timestamp } from '@google-cloud/firestore';

export interface MemoryFact {
  fact_id: string;
  user_id: string;
  content: string;
  /** e.g. 'preference', 'goal', 'commitment', 'context' */
  category: string;
  /** keywords for relevance matching */
  tags: string[];
  confidence: number; // 0-1
  source: 'user_stated' | 'llm_inferred';
  ts_created: Timestamp;
  ts_updated: Timestamp;
  expires_at?: Timestamp;
}

export interface MemoryPerson {
  person_id: string;
  user_id: string;
  name: string;
  relationship?: string;
  context: string;
  last_interaction?: Timestamp;
  ts_created: Timestamp;
  ts_updated: Timestamp;
}

export interface MemoryDecision {
  decision_id: string;
  user_id: string;
  summary: string;
  reasoning?: string;
  outcome?: string;
  ts_decided: Timestamp;
  ts_created: Timestamp;
}

export interface MemorySlice {
  facts: MemoryFact[];
  people: MemoryPerson[];
  decisions: MemoryDecision[];
  /** Pre-assembled markdown block, appended after USER.md in workspace */
  compiled: string;
}

export type MemorySalience = 1 | 2 | 3 | 4 | 5;

export interface MemoryEntry {
  entry_id: string;
  user_id: string;
  topic: string;
  salience: MemorySalience;
  references: string[];
  ts: Timestamp;
}
