import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';
import { extractAndStoreMemory } from '../memory/extractor';
import { logAction } from '../autonomy/logAction';
import { classifyIntent, SubagentName } from './subagents/router';
import { runBriefingAgent } from './subagents/briefing/agent';
import { runFinanceAgent } from './subagents/finance/agent';
import { runLifeAgent } from './subagents/life/agent';
import { OrchestratorRequest, OrchestratorResponse } from './types';
import { getLogger } from '../bot/utils/logger';

const DEFAULT_TIMEOUT_MS = 30_000;

async function dispatchToSubagent(
  subagent: SubagentName,
  request: OrchestratorRequest,
  db?: Firestore
): Promise<OrchestratorResponse> {
  switch (subagent) {
    case 'briefing': return runBriefingAgent(request, db);
    case 'finance':  return runFinanceAgent(request, db);
    case 'life':     return runLifeAgent(request, db);
    default: throw new Error(`Unknown subagent: ${subagent as string}`);
  }
}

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

  const { llmResponse, subagent } = await Promise.race([
    (async () => {
      // Classify intent with Haiku, then dispatch to the appropriate subagent.
      // Classification and dispatch are sequential (dispatch needs the label).
      const subagent = await classifyIntent(request.inputText);

      logger.info('Intent classified', { requestId, userIdHash, subagent });

      const llmResponse = await dispatchToSubagent(subagent, request, db);

      // Fire-and-forget: extract memory from this turn. Never blocks the response.
      if (db) {
        const chatId = request.sessionId ?? request.userId;
        void extractAndStoreMemory(
          request.userId,
          chatId,
          { userMessage: request.inputText, assistantResponse: llmResponse.text },
          db
        ).catch((err: Error) =>
          logger.warn('Memory extraction failed silently', { error: err.message })
        );

        // Log turn to action_log for subagent analytics — non-fatal, fire-and-forget.
        void logAction(
          {
            user_id: request.userId,
            domain: 'orchestrator',
            action_type: 'turn',
            description: `Turn handled by ${subagent} subagent`,
            status: 'executed',
            autonomy_level: 'observe',
            urgency: 'brief',
            subagent,
            interface: request.channel !== 'telegram' ? request.channel : undefined,
          },
          db
        ).catch((err: Error) =>
          logger.warn('Turn log write failed silently', { error: err.message })
        );
      }

      return { llmResponse, subagent };
    })(),
    timeout,
  ]);

  logger.info('Orchestration complete', {
    requestId,
    userIdHash,
    subagent,
    latencyMs: Date.now() - startMs,
  });

  return llmResponse;
}
