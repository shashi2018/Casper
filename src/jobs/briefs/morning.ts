import { Firestore } from '@google-cloud/firestore';
import { callLLM } from '../../orchestrator/llm/client';
import { loadMemorySlice } from '../../memory/loader';
import { getLogger } from '../../bot/utils/logger';

export interface MorningBriefContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
  sendMessage: (chatId: string, text: string) => Promise<void>;
}

/**
 * Compose and send the morning brief (06:00 ET).
 *
 * Gathers: queued supervised+brief proposals, memory slice.
 * LLM composes a concise Telegram message.
 * Flushes pending proposals at the end.
 */
export async function sendMorningBrief(ctx: MorningBriefContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db, sendMessage } = ctx;

  logger.info('Morning brief started', { user_id: userId.slice(0, 8) });

  // Load queued proposals (supervised + urgency=brief, status=proposed)
  const pendingSnap = await db
    .collection(`users/${userId}/action_log`)
    .where('status', '==', 'proposed')
    .where('urgency', '==', 'brief')
    .orderBy('ts_created', 'asc')
    .limit(5)
    .get();

  const pendingItems = pendingSnap.docs.map((d) => {
    const data = d.data();
    return `- [${data.domain}] ${data.description}`;
  });

  const memory = await loadMemorySlice(userId, db);

  const contextBlock = [
    memory.compiled || '',
    pendingItems.length > 0
      ? `## Pending approvals\n${pendingItems.join('\n')}`
      : '',
  ].filter(Boolean).join('\n\n');

  const userMessage = [
    'Compose a concise morning brief for Shashi. Use Telegram Markdown formatting.',
    'Include:',
    '1. A warm, brief greeting based on the time of day.',
    '2. If there are pending approvals, list them for review.',
    '3. A short "ready for the day" close.',
    '',
    contextBlock || '(No pending items or memory context available.)',
  ].join('\n');

  try {
    const result = await callLLM({
      systemPrompt:
        'You are Casper, a personal AI assistant. Keep briefs under 300 words, use Telegram Markdown.',
      userMessage,
      taskType: 'brief',
    });

    await sendMessage(telegramChatId, result.text);
    logger.info('Morning brief sent', {
      user_id: userId.slice(0, 8),
      tokens: result.usage.outputTokens,
    });
  } catch (err) {
    logger.error('Morning brief LLM failed', err as Error);
    await sendMessage(telegramChatId, '☀️ Good morning! (Brief unavailable — check logs.)');
  }
}
