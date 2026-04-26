import crypto from 'crypto';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { callLLM } from '../orchestrator/llm/client';
import { MemoryEntry, MemorySalience } from './types';
import { getLogger } from '../bot/utils/logger';

export interface ConversationTurn {
  userMessage: string;
  assistantResponse: string;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a memory extraction assistant. Given one turn of a conversation between a user and their AI assistant, identify any information worth remembering long-term.

Rules:
- Only extract high-value, durable information — not ephemeral requests or one-off queries
- If nothing is worth remembering, return an empty JSON array
- Be conservative: prefer fewer high-quality extractions over many weak ones
- Keep each topic and reference concise (one sentence max)
- Salience: 5=critical life context, 4=strong preference/goal, 3=useful context, 2=mild preference, 1=trivia

Return ONLY a JSON array. No other text. Each item must be:
{"topic":"short topic label","salience":3,"references":["one sentence summary"]}`;

export async function extractAndStoreMemory(
  userId: string,
  _chatId: string,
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

  const now = Timestamp.now();
  const writes: Promise<void>[] = [];

  for (const proposal of proposals) {
    if (!proposal || typeof proposal !== 'object') continue;
    const p = proposal as Record<string, unknown>;

    if (typeof p['topic'] !== 'string' || !p['topic']) continue;

    const rawSalience = typeof p['salience'] === 'number' ? p['salience'] : 3;
    const salience = (Math.min(5, Math.max(1, Math.round(rawSalience))) as MemorySalience);

    const references: string[] = Array.isArray(p['references'])
      ? (p['references'] as unknown[]).filter((r): r is string => typeof r === 'string')
      : [];

    const entry_id = `mem-${crypto.randomBytes(6).toString('hex')}`;
    const entry: MemoryEntry = {
      entry_id,
      user_id: userId,
      topic: p['topic'],
      salience,
      references,
      ts: now,
    };

    writes.push(
      db.doc(`users/${userId}/memory/${entry_id}`).set(entry).then(() => undefined)
    );
  }

  await Promise.all(writes);

  logger.info('Memory extraction complete', {
    proposals: proposals.length,
    user_id: userId.slice(0, 8),
  });
}
