import { Router, Request, Response } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { cloudSchedulerAuth } from './middleware';
import { sendMorningBrief } from './briefs/morning';
import { sendNewsBrief } from './briefs/news';
import { sendMeetingBrief } from './briefs/meeting';
import { runAnomalyScan } from './alerts/anomalyScan';
import { runTravelAlert } from './alerts/travelAlert';
import { runHealthGoalAlert } from './alerts/healthGoalAlert';
import { runMeetingPrepCheck, checkMeetingPrep } from '../calendar/meetingPrepCheck';
import { surfaceFinancialAnomalies } from '../financial/anomalySurfacing';
import { watchTravelDisruptions } from '../travel/disruptionWatcher';
import { runMemorySummary } from '../memory/summarizer';
import { getLogger } from '../bot/utils/logger';
import { loadSecret } from '../utils/secrets/load-secret';

async function getTelegramSendFn(
  botToken: string
): Promise<(chatId: string, text: string) => Promise<void>> {
  return async (chatId: string, text: string) => {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
    });
  };
}

export function createJobsRouter(db: Firestore): Router {
  const router = Router();
  const logger = getLogger();

  router.use(cloudSchedulerAuth);

  router.post('/morning-brief', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    if (!userId || !chatId) {
      res.status(500).json({ error: 'CASPER_USER_ID or CASPER_TELEGRAM_CHAT_ID not set' });
      return;
    }

    void (async () => {
      try {
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN');
        const sendMessage = await getTelegramSendFn(botToken);
        await sendMorningBrief({ userId, telegramChatId: chatId, db, sendMessage });
        logger.info('Morning brief job complete');
        res.json({ ok: true });
      } catch (err) {
        logger.error('Morning brief job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/news-brief', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN');
        const sendMessage = await getTelegramSendFn(botToken);
        await sendNewsBrief({ userId, telegramChatId: chatId, db, sendMessage });
        res.json({ ok: true });
      } catch (err) {
        logger.error('News brief job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/meeting-brief', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN');
        const sendMessage = await getTelegramSendFn(botToken);
        await sendMeetingBrief({ userId, telegramChatId: chatId, db, sendMessage });
        res.json({ ok: true });
      } catch (err) {
        logger.error('Meeting brief job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/anomaly-scan', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        await runAnomalyScan({
          userId,
          telegramChatId: chatId,
          db,
        });
        res.json({ ok: true });
      } catch (err) {
        logger.error('Anomaly scan job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/travel-alert', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        await runTravelAlert({ userId, telegramChatId: chatId, db });
        res.json({ ok: true });
      } catch (err) {
        logger.error('Travel alert job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/health-goal-alert', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        await runHealthGoalAlert({ userId, telegramChatId: chatId, db });
        res.json({ ok: true });
      } catch (err) {
        logger.error('Health goal alert job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/meeting-prep-check', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    void (async () => {
      try {
        await runMeetingPrepCheck({ userId, telegramChatId: chatId, db });
        res.json({ ok: true });
      } catch (err) {
        logger.error('Meeting prep check job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/alerts/financial', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    if (!userId || !chatId) {
      res.status(500).json({ error: 'CASPER_USER_ID or CASPER_TELEGRAM_CHAT_ID not set' });
      return;
    }

    void (async () => {
      try {
        await surfaceFinancialAnomalies(userId, chatId, db);
        res.json({ ok: true });
      } catch (err) {
        logger.error('Financial anomaly alert job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/alerts/calendar', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    if (!userId || !chatId) {
      res.status(500).json({ error: 'CASPER_USER_ID or CASPER_TELEGRAM_CHAT_ID not set' });
      return;
    }

    void (async () => {
      try {
        await checkMeetingPrep(userId, chatId, db);
        res.json({ ok: true });
      } catch (err) {
        logger.error('Calendar meeting prep alert job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/alerts/travel', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';
    const chatId: string = process.env.CASPER_TELEGRAM_CHAT_ID ?? '';

    if (!userId || !chatId) {
      res.status(500).json({ error: 'CASPER_USER_ID or CASPER_TELEGRAM_CHAT_ID not set' });
      return;
    }

    void (async () => {
      try {
        await watchTravelDisruptions(userId, chatId, db);
        res.json({ ok: true });
      } catch (err) {
        logger.error('Travel disruption alert job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  router.post('/memory-summary', (req: Request, res: Response): void => {
    const userId: string = process.env.CASPER_USER_ID ?? '';

    if (!userId) {
      res.status(500).json({ error: 'CASPER_USER_ID not set' });
      return;
    }

    void (async () => {
      try {
        await runMemorySummary(userId, db);
        res.json({ ok: true });
      } catch (err) {
        logger.error('Memory summary job failed', err as Error);
        res.status(500).json({ error: 'Job failed' });
      }
    })();
  });

  return router;
}
