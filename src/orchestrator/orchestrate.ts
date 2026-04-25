import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';
import { loadWorkspace } from './workspace/loader';
import { loadMemorySlice } from '../memory/loader';
import { extractAndStoreMemory } from '../memory/extractor';
import { callLLM } from './llm/client';
import { OrchestratorRequest, OrchestratorResponse } from './types';
import { getLogger } from '../bot/utils/logger';

const DEFAULT_TIMEOUT_MS = 30_000;

export async function orchestrate(
  request: OrchestratorRequest,
  db?: Firestore,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<OrchestratorResponse> {
  const logger = getLogger();
  const requestId = `orch-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const userIdHash = crypto.createHash('sha256').update(request.userId).digest('hex').slice(0, 12);
  const startMs = Date.now();

  logger.info('Orchestrating request', {
    requestId,
    userIdHash,
    channel: request.channel,
    inputLength: request.inputText.length,
    sessionId: request.sessionId,
  });

  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('TIMEOUT')), timeoutMs)
  );

  const { llmResult } = await Promise.race([
    (async () => {
      const [workspace, memory] = await Promise.all([
        loadWorkspace(request.userId, db),
        db ? loadMemorySlice(request.userId, db) : Promise.resolve(null),
      ]);

      // systemPrompt = stable workspace (cached); systemSuffix = dynamic memory (uncached)
      // Splitting keeps the cached prefix identical across turns even as memory evolves.
      const llmResult = await callLLM({
        systemPrompt: workspace.concatenated,
        systemSuffix: memory?.compiled || undefined,
        userMessage: request.inputText,
        taskType: 'default',
      });

      // Fire-and-forget: extract memory from this turn. Never blocks the response.
      if (db) {
        const chatId = request.sessionId ?? request.userId;
        void extractAndStoreMemory(
          request.userId,
          chatId,
          { userMessage: request.inputText, assistantResponse: llmResult.text },
          db
        ).catch((err: Error) =>
          logger.warn('Memory extraction failed silently', { error: err.message })
        );
      }

      return { llmResult };
    })(),
    timeout,
  ]);

  logger.info('Orchestration complete', {
    requestId,
    userIdHash,
    model: llmResult.model,
    inputTokens: llmResult.usage.inputTokens,
    outputTokens: llmResult.usage.outputTokens,
    latencyMs: Date.now() - startMs,
  });

  return { text: llmResult.text };
}
