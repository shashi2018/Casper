import * as fs from 'fs';
import * as path from 'path';
import { Firestore } from '@google-cloud/firestore';
import { callLLM } from '../../llm/client';
import { loadMemorySlice } from '../../../memory/loader';
import { SubagentRequest, OrchestratorResponse } from '../../types';

const SYSTEM_PROMPT = fs.readFileSync(
  path.join(__dirname, 'workspace', 'SYSTEM.md'),
  'utf-8'
);

export async function runFinanceAgent(
  request: SubagentRequest,
  db?: Firestore
): Promise<OrchestratorResponse> {
  const memory = db ? await loadMemorySlice(request.userId, db) : null;

  const suffixParts = [memory?.compiled, request._turnsContext].filter(Boolean) as string[];
  const systemSuffix = suffixParts.length > 0 ? suffixParts.join('\n\n') : undefined;

  const result = await callLLM({
    systemPrompt: SYSTEM_PROMPT,
    systemSuffix,
    userMessage: request.inputText,
    taskType: 'default', // Sonnet
    cacheSystemPrompt: true,
  });

  return { text: result.text, usage: result.usage };
}
