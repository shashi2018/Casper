import { Firestore } from '@google-cloud/firestore';
import { callLLM } from '../../orchestrator/llm/client';
import { getLogger } from '../../bot/utils/logger';

export interface NewsBriefContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
  sendMessage: (chatId: string, text: string) => Promise<void>;
}

interface StoredArticle {
  headline: string;
  source: string;
  url: string;
  summary?: string;
  published_at: { toDate?: () => Date } | Date;
}

/**
 * Compose and send the morning news brief (07:30 ET).
 *
 * Reads recent articles from Firestore (written by the news ingestion pipeline).
 * LLM produces 2-sentence paraphrased summaries per article — never direct quotes.
 */
export async function sendNewsBrief(ctx: NewsBriefContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db, sendMessage } = ctx;

  logger.info('News brief started', { user_id: userId.slice(0, 8) });

  // Fetch articles from the past 12 hours
  const since = new Date(Date.now() - 12 * 60 * 60 * 1000);

  const snap = await db
    .collection('news_articles')
    .where('published_at', '>=', since)
    .orderBy('published_at', 'desc')
    .limit(10)
    .get();

  if (snap.empty) {
    await sendMessage(telegramChatId, '📰 No new articles in the past 12 hours.');
    return;
  }

  const articles = snap.docs.map((d) => d.data() as StoredArticle);
  const articleList = articles
    .map((a, i) => `${i + 1}. [${a.source}] ${a.headline} — ${a.url}`)
    .join('\n');

  const userMessage = [
    'Summarise these news articles for Shashi in a brief Telegram message.',
    'Rules:',
    '- Group by topic if possible (AI, Finance, World)',
    '- 1-2 sentences per article in your OWN words (no direct quotes >10 words)',
    '- Include the source link after each summary',
    '- Keep total under 400 words',
    '- Use Telegram Markdown',
    '',
    articleList,
  ].join('\n');

  try {
    const result = await callLLM({
      systemPrompt:
        'You are Casper. Paraphrase news faithfully; never fabricate. Always link to the source.',
      userMessage,
      taskType: 'brief',
    });

    await sendMessage(telegramChatId, result.text);
    logger.info('News brief sent', {
      user_id: userId.slice(0, 8),
      article_count: articles.length,
      tokens: result.usage.outputTokens,
    });
  } catch (err) {
    logger.error('News brief LLM failed', err as Error);
    await sendMessage(telegramChatId, '📰 News brief unavailable — check logs.');
  }
}
