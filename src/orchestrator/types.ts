export type OrchestratorChannel = 'telegram' | 'voice' | 'ios' | 'alexa';

export interface OrchestratorRequest {
  userId: string;
  inputText: string;
  channel: OrchestratorChannel;
  sessionId?: string;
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
