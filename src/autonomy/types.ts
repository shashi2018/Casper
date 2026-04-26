import { Timestamp } from '@google-cloud/firestore';

export type AutonomyLevel = 'observe' | 'supervised' | 'auto';
export type Urgency = 'push' | 'brief';
export type ActionStatus = 'proposed' | 'confirmed' | 'rejected' | 'executed' | 'failed' | 'observed';

export interface Policy {
  level: AutonomyLevel;
  default_urgency: Urgency;
  updated_at: Timestamp;
  notes?: string;
}

export interface ActionProposalDetail {
  domain: string;
  actionType: string;
  description: string;
  /** Serialisable payload passed back to the executor on confirmation */
  payload?: Record<string, unknown>;
}

export interface ActionLogEntry {
  action_id: string;
  user_id: string;
  domain: string;
  action_type: string;
  description: string;
  status: ActionStatus;
  autonomy_level: AutonomyLevel;
  urgency: Urgency;
  payload?: Record<string, unknown>;
  /** Result from the executor, populated on executed/failed */
  outcome?: Record<string, unknown>;
  /** Origin interface — set for non-Telegram entry points (e.g. 'pi', 'ios', 'alexa') */
  interface?: string;
  /** Subagent that triggered this action (e.g. 'briefing', 'finance', 'life') */
  subagent?: string;
  ts_created: Timestamp;
  ts_updated: Timestamp;
}
