export type OrchestratorChannel = 'telegram' | 'voice' | 'ios' | 'alexa';

export interface OrchestratorRequest {
  userId: string;
  inputText: string;
  channel: OrchestratorChannel;
  sessionId?: string;
  /** Internal: session turns context injected by orchestrate() before subagent dispatch. */
  _turnsContext?: string;
}

// Placeholder — filled in during Phase 6.3 (autonomy framework)
export interface ActionProposal {
  id: string;
  domain: string;
  actionType: string;
  description: string;
}

export interface OrchestratorResponse {
  text: string;
  proposals?: ActionProposal[];
  renderingHints?: {
    ssml?: boolean;
    markdown?: boolean;
  };
}
