import { Firestore, Timestamp } from '@google-cloud/firestore';
import { callLLM } from '../orchestrator/llm/client';
import { writeFact, writePerson, writeDecision } from './writer';
import { getLogger } from '../bot/utils/logger';

export interface ConversationTurn {
  userMessage: string;
  assistantResponse: string;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a memory extraction assistant. Given one turn of a conversation between a user and their AI assistant, identify any information worth remembering long-term.

Extract the following types of memory if present:
- FACT: Preferences, goals, habits, commitments, context about the user ("I prefer X", "I'm training for Y", "I usually Z", "I don't like A")
- PERSON: Named people mentioned with relationship or context ("my manager Sarah", "my friend Tom who works at Google")
- DECISION: Significant choices the user made with reasoning ("I decided to go with X because Y")

Rules:
- Only extract high-value, durable information — not ephemeral requests or one-off queries
- If nothing is worth remembering, return an empty JSON array
- Be conservative: prefer fewer high-quality extractions over many weak ones
- Keep content concise (one sentence per item)

Return ONLY a JSON array. No other text. Each item must be one of:
{"type":"fact","content":"...","category":"preference|goal|commitment|context","tags":["tag1","tag2"]}
{"type":"person","name":"...","relationship":"...","context":"..."}
{"type":"decision","summary":"...","reasoning":"..."}`;

/**
 * Extract memory-worthy content from a conversation turn and persist it
 * via the autonomy framework. This is best-effort: errors are logged but
 * never propagated to the caller.
 */
export async function extractAndStoreMemory(
  userId: string,
  chatId: string,
  turn: ConversationTurn,
  db: Firestore
): Promise<void> {
  const logger = getLogger();

  const userMessage = `User said: ${turn.userMessage}\n\nAssistant replied: ${turn.assistantResponse}`;

  let raw: string;
  try {
    const result = await callLLM({
      systemPrompt: EXTRACTION_SYSTEM_PROMPT,
      userMessage,
      taskType: 'extract',
    });
    raw = result.text.trim();
  } catch (err) {
    logger.warn('Memory extraction: LLM call failed', {
      error: err instanceof Error ? err.message : String(err),
      user_id: userId.slice(0, 8),
    });
    return;
  }

  let proposals: unknown[];
  try {
    // Strip markdown code fences if the model wrapped the JSON
    const jsonText = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    proposals = JSON.parse(jsonText);
    if (!Array.isArray(proposals)) return;
  } catch {
    logger.warn('Memory extraction: failed to parse LLM output', {
      raw: raw.slice(0, 200),
      user_id: userId.slice(0, 8),
    });
    return;
  }

  for (const proposal of proposals) {
    if (!proposal || typeof proposal !== 'object') continue;
    const p = proposal as Record<string, unknown>;

    try {
      if (p['type'] === 'fact' && typeof p['content'] === 'string') {
        await writeFact(userId, chatId, {
          content: p['content'],
          category: typeof p['category'] === 'string' ? p['category'] : 'context',
          tags: Array.isArray(p['tags']) ? (p['tags'] as string[]) : [],
          confidence: 0.8,
          source: 'llm_inferred',
        }, db);
      } else if (p['type'] === 'person' && typeof p['name'] === 'string') {
        await writePerson(userId, chatId, {
          name: p['name'],
          relationship: typeof p['relationship'] === 'string' ? p['relationship'] : undefined,
          context: typeof p['context'] === 'string' ? p['context'] : '',
        }, db);
      } else if (p['type'] === 'decision' && typeof p['summary'] === 'string') {
        await writeDecision(userId, {
          summary: p['summary'],
          reasoning: typeof p['reasoning'] === 'string' ? p['reasoning'] : undefined,
          ts_decided: Timestamp.now(),
        }, db);
      }
    } catch (err) {
      logger.warn('Memory extraction: failed to store proposal', {
        type: p['type'],
        error: err instanceof Error ? err.message : String(err),
        user_id: userId.slice(0, 8),
      });
    }
  }

  logger.info('Memory extraction complete', {
    proposals: proposals.length,
    user_id: userId.slice(0, 8),
  });
}
