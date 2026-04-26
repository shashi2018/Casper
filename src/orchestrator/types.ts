export type OrchestratorChannel = 'telegram' | 'voice' | 'ios' | 'alexa';

export interface OrchestratorRequest {
  userId: string;
  inputText: string;
  channel: OrchestratorChannel;
  sessionId?: string;
}

// Used internally by orchestrate() after injecting session turns context before subagent dispatch.
export interface SubagentRequest extends OrchestratorRequest {
  _turnsContext?: string;
}

// Placeholder — filled in during Phase 6.3 (autonomy framework)
export interface ActionProposal {
  id: string;
  domain: string;
  actionType: string;
  description: string;
}

export interface LlmTurnUsage {
  cachedTokens?: number;
  cacheWriteTokens?: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface OrchestratorResponse {
  text: string;
  usage?: LlmTurnUsage;
  proposals?: ActionProposal[];
  renderingHints?: {
    ssml?: boolean;
    markdown?: boolean;
  };
  /** Tool names called during subagent processing (empty if no tools were used). */
  toolCalls?: string[];
}
