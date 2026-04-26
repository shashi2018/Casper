import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';
import { extractAndStoreMemory } from '../memory/extractor';
import { logAction } from '../autonomy/logAction';
import { classifyIntent, SubagentName } from './subagents/router';
import { runBriefingAgent } from './subagents/briefing/agent';
import { runFinanceAgent } from './subagents/finance/agent';
import { runLifeAgent } from './subagents/life/agent';
import { runBriefingStream } from './subagents/briefing/agent';
import { runFinanceStream } from './subagents/finance/agent';
import { runLifeStream } from './subagents/life/agent';
import { loadSession, saveSessionTurn, buildTurnsContext } from './sessions/service';
import { OrchestratorRequest, OrchestratorResponse, SubagentRequest } from './types';
import { getLogger } from '../bot/utils/logger';

const DEFAULT_TIMEOUT_MS = 30_000;

async function dispatchToSubagent(
  subagent: SubagentName,
  request: SubagentRequest,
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

  const { llmResponse, subagent, sessionId } = await Promise.race([
    (async () => {
      // Load session + classify intent in parallel (independent operations).
      const [session, subagent] = await Promise.all([
        db ? loadSession(request.userId, db) : Promise.resolve(null),
        classifyIntent(request.inputText),
      ]);

      logger.info('Intent classified', { requestId, userIdHash, subagent });

      // Inject session turns into the request so subagents can see recent context.
      const turnsContext = buildTurnsContext(session);
      const enrichedRequest: SubagentRequest = turnsContext
        ? { ...request, _turnsContext: turnsContext }
        : request;

      const llmResponse = await dispatchToSubagent(subagent, enrichedRequest, db);
      const sessionId = session?.sessionId ?? null;

      // Fire-and-forget: save session turn, extract memory, log action.
      if (db) {
        const chatId = request.sessionId ?? request.userId;

        void saveSessionTurn(
          request.userId,
          { userMessage: request.inputText, assistantResponse: llmResponse.text, surface: request.channel },
          db
        ).catch((err: Error) =>
          logger.warn('Session save failed silently', { error: err.message })
        );

        void extractAndStoreMemory(
          request.userId,
          chatId,
          { userMessage: request.inputText, assistantResponse: llmResponse.text },
          db
        ).catch((err: Error) =>
          logger.warn('Memory extraction failed silently', { error: err.message })
        );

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
            payload: {
              ...(sessionId ? { session_id: sessionId } : {}),
              ...(llmResponse.usage ? {
                cached_tokens: llmResponse.usage.cachedTokens,
                cache_write_tokens: llmResponse.usage.cacheWriteTokens,
                input_tokens: llmResponse.usage.inputTokens,
                output_tokens: llmResponse.usage.outputTokens,
              } : {}),
              ...(llmResponse.toolCalls?.length ? { tool_calls: llmResponse.toolCalls } : {}),
            },
          },
          db
        ).catch((err: Error) =>
          logger.warn('Turn log write failed silently', { error: err.message })
        );
      }

      return { llmResponse, subagent, sessionId };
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

function dispatchToSubagentStream(
  subagent: SubagentName,
  request: SubagentRequest,
  db?: Firestore
): AsyncIterable<string> {
  switch (subagent) {
    case 'briefing': return runBriefingStream(request, db);
    case 'finance':  return runFinanceStream(request, db);
    case 'life':     return runLifeStream(request, db);
    default: throw new Error(`Unknown subagent: ${subagent as string}`);
  }
}

export async function* orchestrateStream(
  request: OrchestratorRequest,
  db?: Firestore
): AsyncIterable<string> {
  const logger = getLogger();

  const [session, subagent] = await Promise.all([
    db ? loadSession(request.userId, db) : Promise.resolve(null),
    classifyIntent(request.inputText),
  ]);

  const turnsContext = buildTurnsContext(session);
  const enrichedRequest: SubagentRequest = turnsContext
    ? { ...request, _turnsContext: turnsContext }
    : request;
  const sessionId = session?.sessionId ?? null;

  let fullText = '';
  for await (const chunk of dispatchToSubagentStream(subagent, enrichedRequest, db)) {
    fullText += chunk;
    yield chunk;
  }

  if (db && fullText) {
    const chatId = request.sessionId ?? request.userId;

    void saveSessionTurn(
      request.userId,
      { userMessage: request.inputText, assistantResponse: fullText, surface: request.channel },
      db
    ).catch((err: Error) =>
      logger.warn('Session save failed silently (stream)', { error: err.message })
    );

    void extractAndStoreMemory(
      request.userId,
      chatId,
      { userMessage: request.inputText, assistantResponse: fullText },
      db
    ).catch((err: Error) =>
      logger.warn('Memory extraction failed silently (stream)', { error: err.message })
    );

    void logAction(
      {
        user_id: request.userId,
        domain: 'orchestrator',
        action_type: 'turn',
        description: `Stream turn handled by ${subagent} subagent`,
        status: 'executed',
        autonomy_level: 'observe',
        urgency: 'brief',
        subagent,
        interface: request.channel !== 'telegram' ? request.channel : undefined,
        payload: {
          ...(sessionId ? { session_id: sessionId } : {}),
          stream: true,
        },
      },
      db
    ).catch((err: Error) =>
      logger.warn('Turn log write failed silently (stream)', { error: err.message })
    );
  }
}
