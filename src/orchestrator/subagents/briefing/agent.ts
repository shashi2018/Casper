import * as fs from 'fs';
import * as path from 'path';
import { Firestore } from '@google-cloud/firestore';
import { callLLM, callLLMStream } from '../../llm/client';
import { loadMemorySlice } from '../../../memory/loader';
import {
  getNewsToolDefinitions,
  getHealthToolDefinitions,
  callNewsTool,
  callHealthTool,
} from '../../mcp-registry';
import { SubagentRequest, OrchestratorResponse } from '../../types';

const SYSTEM_PROMPT = fs.readFileSync(
  path.join(__dirname, 'workspace', 'SYSTEM.md'),
  'utf-8'
);

const NEWS_TOOL_NAMES = new Set(getNewsToolDefinitions().map(t => t.name));

export async function runBriefingAgent(
  request: SubagentRequest,
  db?: Firestore
): Promise<OrchestratorResponse> {
  const memory = db ? await loadMemorySlice(request.userId, db) : null;

  const suffixParts = [memory?.compiled, request._turnsContext].filter(Boolean) as string[];
  const systemSuffix = suffixParts.length > 0 ? suffixParts.join('\n\n') : undefined;

  const tools = [...getNewsToolDefinitions(), ...getHealthToolDefinitions()].map(def => ({
    name: def.name,
    description: def.description,
    input_schema: def.input_schema,
  }));

  const result = await callLLM({
    systemPrompt: SYSTEM_PROMPT,
    systemSuffix,
    userMessage: request.inputText,
    taskType: 'brief',
    cacheSystemPrompt: true,
    tools,
    toolExecutor: async (toolName, toolInput) => {
      if (NEWS_TOOL_NAMES.has(toolName)) {
        return callNewsTool(toolName, toolInput, db);
      }
      return callHealthTool(toolName, toolInput, db);
    },
  });

  return { text: result.text, usage: result.usage, toolCalls: result.toolCalls };
}

export async function* runBriefingStream(
  request: SubagentRequest,
  db?: Firestore
): AsyncIterable<string> {
  const memory = db ? await loadMemorySlice(request.userId, db) : null;
  const suffixParts = [memory?.compiled, request._turnsContext].filter(Boolean) as string[];
  const systemSuffix = suffixParts.length > 0 ? suffixParts.join('\n\n') : undefined;

  yield* callLLMStream({
    systemPrompt: SYSTEM_PROMPT,
    systemSuffix,
    userMessage: request.inputText,
    taskType: 'brief',
    cacheSystemPrompt: true,
  });
}
