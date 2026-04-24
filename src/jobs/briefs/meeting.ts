import { Firestore } from '@google-cloud/firestore';
import { callLLM } from '../../orchestrator/llm/client';
import { getLogger } from '../../bot/utils/logger';

export interface MeetingBriefContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
  sendMessage: (chatId: string, text: string) => Promise<void>;
}

interface CalendarEvent {
  summary: string;
  start: { toDate?: () => Date } | Date;
  end: { toDate?: () => Date } | Date;
  attendees?: string[];
  description?: string;
  location?: string;
}

function toDate(val: { toDate?: () => Date } | Date): Date {
  return typeof (val as { toDate?: () => Date }).toDate === 'function'
    ? (val as { toDate: () => Date }).toDate()
    : (val as Date);
}

/**
 * Meeting brief — runs every 15 min via Cloud Scheduler.
 * Only fires the LLM if there is a meeting starting in the next 30 min.
 * This keeps cost flat when the calendar is empty.
 */
export async function sendMeetingBrief(ctx: MeetingBriefContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db, sendMessage } = ctx;

  const now = new Date();
  const windowEnd = new Date(now.getTime() + 30 * 60 * 1000);

  // Look for events starting within the next 30 minutes
  const snap = await db
    .collection(`users/${userId}/calendar_events`)
    .where('start', '>=', now)
    .where('start', '<=', windowEnd)
    .limit(3)
    .get();

  if (snap.empty) {
    logger.debug('Meeting brief: no upcoming meetings', { user_id: userId.slice(0, 8) });
    return;
  }

  const events = snap.docs.map((d) => d.data() as CalendarEvent);

  const eventList = events.map((e) => {
    const start = toDate(e.start);
    const attendees = e.attendees?.join(', ') ?? 'no attendees listed';
    return [
      `**${e.summary}** at ${start.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`,
      `Attendees: ${attendees}`,
      e.description ? `Notes: ${e.description}` : '',
      e.location ? `Location: ${e.location}` : '',
    ].filter(Boolean).join('\n');
  }).join('\n\n');

  const userMessage = [
    'Shashi has a meeting starting soon. Write a short prep brief in Telegram Markdown.',
    'Include: who is attending, a 1-sentence context note per attendee if you know them,',
    'and a suggested opening or talking point. Under 200 words.',
    '',
    eventList,
  ].join('\n');

  try {
    const result = await callLLM({
      systemPrompt: 'You are Casper. Be helpful and concise for meeting prep.',
      userMessage,
      taskType: 'brief',
    });

    await sendMessage(telegramChatId, `📅 *Meeting starting soon*\n\n${result.text}`);
    logger.info('Meeting brief sent', {
      user_id: userId.slice(0, 8),
      event_count: events.length,
    });
  } catch (err) {
    logger.error('Meeting brief LLM failed', err as Error);
  }
}
