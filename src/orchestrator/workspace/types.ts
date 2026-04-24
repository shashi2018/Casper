export interface WorkspaceFile {
  content: string;
  version: string;
  source: 'fs' | 'firestore';
}

export interface WorkspaceBundle {
  identity: WorkspaceFile;
  soul: WorkspaceFile;
  tools: WorkspaceFile;
  agents: WorkspaceFile;
  user: WorkspaceFile;
  /** Assembled system prompt: IDENTITY → SOUL → TOOLS → AGENTS → USER */
  concatenated: string;
}
