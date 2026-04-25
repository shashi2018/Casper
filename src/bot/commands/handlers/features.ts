/**
 * Casper Telegram Bot - Feature Command Handlers
 *
 * Handlers for: /connect, /disconnect, /fitbit, /googlefit,
 *               /finance, /health, /activity, /meals,
 *               /travel, /weather, /insights, /ask
 *
 * @module @casper/bot/commands/handlers/features
 */

import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';
import { CommandRouter } from '../router';
import { CommandContext } from '../../types/telegram';
import { askGemini } from '../../services/gemini';
import {
  createLinkToken,
  createLinkSession,
  getConnection as getPlaidConnection,
  removeConnection as removePlaidConnection
} from '../../services/plaid';
import {
  buildAuthorizationUrl as fitbitAuthUrl,
  createOAuthSession as createFitbitSession,
  getConnection as getFitbitConnection,
  getDailySummary as getFitbitSummary,
  formatDuration,
  removeConnection as removeFitbitConnection
} from '../../services/fitbit';
import {
  buildAuthorizationUrl as googleFitAuthUrl,
  createOAuthSession as createGoogleFitSession,
  getConnection as getGoogleFitConnection,
  getDailySummary as getGoogleFitSummary,
  removeConnection as removeGoogleFitConnection
} from '../../services/googlefit';
import { getLogger } from '../../utils/logger';

const logger = getLogger();

/**
 * Register all feature commands.
 *
 * @param router - Command router
 * @param db     - Firestore client (enables Plaid and persistent health tracking)
 */
export function registerFeatureCommands(router: CommandRouter, db?: Firestore): void {
  registerConnectCommand(router, db);
  registerDisconnectCommand(router, db);
  registerFitbitCommand(router, db);
  registerGoogleFitCommand(router, db);
  registerFinanceCommand(router);
  registerHealthCommand(router, db);
  registerActivityCommand(router, db);
  registerMealsCommand(router, db);
  registerTravelCommand(router);
  registerWeatherCommand(router);
  registerInsightsCommand(router);
  registerAskCommand(router);
  registerPairCommand(router, db);
}

// ---------------------------------------------------------------------------
// /connect — Plaid bank linking
// ---------------------------------------------------------------------------

function registerConnectCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'connect',
    description: 'Link your bank account via Plaid',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available. Please contact support.');
        return;
      }

      // Check if already connected
      try {
        const existing = await getPlaidConnection(userId, db);
        if (existing) {
          await context.reply(
            `🏦 *Bank Already Connected*\n\nYou have *${existing.institutionName}* linked to Casper.\n\n` +
            `Use /balance to see your accounts, or /disconnect to unlink your bank.`,
            { parse_mode: 'Markdown' }
          );
          return;
        }
      } catch (_) {
        // Ignore — proceed to connect
      }

      await context.reply('🔗 Generating a secure bank connection link…');

      try {
        const baseUrl = process.env.PLAID_WEBHOOK_BASE_URL ||
          `https://casper-prod-${process.env.GOOGLE_CLOUD_PROJECT}.us-central1.run.app`;

        const webhookUrl = `${baseUrl}/plaid/webhooks`;
        const { linkToken } = await createLinkToken(userId, webhookUrl);

        // Create a session so the web page can identify which user is linking
        const sessionId = crypto.randomUUID();
        await createLinkSession(sessionId, userId, linkToken, db);

        const linkUrl = `${baseUrl}/plaid/link?session=${sessionId}`;

        await context.reply(
          `🏦 *Connect Your Bank*\n\n` +
          `Tap the link below to securely connect your bank account.\n` +
          `The link expires in *15 minutes*.\n\n` +
          `🔗 ${linkUrl}\n\n` +
          `_Your credentials are never shared with Casper — all banking data goes through Plaid's encrypted connection._`,
          { parse_mode: 'Markdown' }
        );
      } catch (err) {
        logger.error('Connect command failed', { error: (err as Error).message, userId });
        await context.reply(
          '❌ Failed to generate bank connection link.\n\n' +
          '_Possible reasons: Plaid credentials not configured, or service is temporarily unavailable._'
        );
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /disconnect — Remove Plaid connection
// ---------------------------------------------------------------------------

function registerDisconnectCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'disconnect',
    description: 'Unlink your bank account',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available.');
        return;
      }

      try {
        const existing = await getPlaidConnection(userId, db);
        if (!existing) {
          await context.reply('ℹ️ No bank account is connected. Use /connect to link one.');
          return;
        }

        await removePlaidConnection(userId, db);
        await context.reply(
          `✅ *${existing.institutionName}* has been disconnected from Casper.\n\n` +
          `Your financial data has been removed. Use /connect to link a new bank account.`,
          { parse_mode: 'Markdown' }
        );
      } catch (err) {
        logger.error('Disconnect failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to disconnect bank. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /fitbit — Connect Fitbit or show today's Fitbit stats
// ---------------------------------------------------------------------------

function registerFitbitCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'fitbit',
    description: 'Connect Fitbit or view today\'s stats',
    requiresSession: true,
    adminOnly: false,
    category: 'health',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available.');
        return;
      }

      try {
        const baseUrl = process.env.PLAID_WEBHOOK_BASE_URL || 'https://casper-bot-54afjmwjhq-uc.a.run.app';
        const redirectUri = `${baseUrl}/fitbit/callback`;

        // Check if already connected
        const connection = await getFitbitConnection(userId, db);
        if (!connection) {
          // Not connected — generate auth URL
          const sessionId = crypto.randomUUID();
          await createFitbitSession(sessionId, userId, db);
          const authUrl = await fitbitAuthUrl(redirectUri, sessionId);

          await context.reply(
            '🏃 *Connect Fitbit*\n\n' +
            'Tap the link below to authorize Casper to read your Fitbit data.\n\n' +
            '_Steps, heart rate, sleep, and active minutes will appear in /health._',
            { parse_mode: 'Markdown' }
          );
          await context.reply('🔗 Connect your Fitbit (link expires in 15 min):\n\n' + authUrl);
          return;
        }

        // Connected — show today's stats
        await context.reply('🏃 Fetching your Fitbit data…');
        const summary = await getFitbitSummary(connection.accessToken);

        const lines = [
          `🏃 *Fitbit — Today* (${connection.displayName})`,
          '',
          `👟 *Steps:* ${summary.steps.toLocaleString()}`,
          `🔥 *Calories:* ${summary.caloriesOut.toLocaleString()} kcal`,
          `⚡ *Active Time:* ${formatDuration(summary.activeMinutes)}`,
          `📏 *Distance:* ${summary.distance.toFixed(2)} km`
        ];

        if (summary.restingHeartRate) {
          lines.push(`❤️ *Resting HR:* ${summary.restingHeartRate} bpm`);
        }

        if (summary.sleep) {
          lines.push('', `😴 *Sleep Last Night:* ${formatDuration(summary.sleep.duration)}`);
          lines.push(`   Efficiency: ${summary.sleep.efficiency}%`);
          if (summary.sleep.deepSleep > 0) lines.push(`   Deep: ${formatDuration(summary.sleep.deepSleep)}, REM: ${formatDuration(summary.sleep.remSleep)}`);
        }

        lines.push('', '_Synced from Fitbit_');
        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Fitbit command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to fetch Fitbit data. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /googlefit — Connect Google Fit or show today's stats
// ---------------------------------------------------------------------------

function registerGoogleFitCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'googlefit',
    description: 'Connect Google Fit or view today\'s activity',
    requiresSession: true,
    adminOnly: false,
    category: 'health',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available.');
        return;
      }

      try {
        const baseUrl = process.env.PLAID_WEBHOOK_BASE_URL || 'https://casper-bot-54afjmwjhq-uc.a.run.app';
        const redirectUri = `${baseUrl}/auth/google/callback`;

        // Check if already connected
        const connection = await getGoogleFitConnection(userId, db);
        if (!connection) {
          const sessionId = crypto.randomUUID();
          await createGoogleFitSession(sessionId, userId, db);
          const authUrl = await googleFitAuthUrl(redirectUri, sessionId);

          await context.reply('🏃 Connect Google Fit\n\nAuthorize Casper to read your activity, steps, and heart rate (link expires in 15 min):');
          // Send URL as plain text so underscores in query params are preserved
          await context.reply(authUrl);
          return;
        }

        // Connected — show today's stats
        await context.reply('🏃 Fetching your Google Fit data…');
        const summary = await getGoogleFitSummary(connection.accessToken);

        const lines = [
          `🏃 *Google Fit — Today* (${connection.email})`,
          '',
          `👟 *Steps:* ${summary.steps.toLocaleString()}`,
          `🔥 *Calories:* ${summary.calories.toLocaleString()} kcal`,
          `⚡ *Active Time:* ${summary.activeMinutes} min`,
          `📏 *Distance:* ${(summary.distance / 1000).toFixed(2)} km`
        ];

        if (summary.heartRate) {
          lines.push(`❤️ *Avg Heart Rate:* ${summary.heartRate} bpm`);
        }

        lines.push('', '_Synced from Google Fit_');
        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Google Fit command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to fetch Google Fit data. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /finance — alias for /dashboard
// ---------------------------------------------------------------------------

function registerFinanceCommand(router: CommandRouter): void {
  router.register({
    command: 'finance',
    description: 'View your financial dashboard',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const message =
        '📊 *Financial Dashboard*\n\n' +
        '*Available Commands:*\n' +
        '• /connect — Link your bank account\n' +
        '• /dashboard — Full dashboard with balances\n' +
        '• /balance — Live account balances\n' +
        '• /spending — Spending analysis (daily/weekly/monthly/yearly)\n' +
        '• /analyze — AI-powered spending insights\n' +
        '• /budget — Budget status\n' +
        '• /portfolio — Investment portfolio\n' +
        '• /goals — Financial goals';
      await context.reply(message, { parse_mode: 'Markdown' });
    }
  });
}

// ---------------------------------------------------------------------------
// /health — Show health activity history
// ---------------------------------------------------------------------------

function registerHealthCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'health',
    description: 'View your unified health dashboard',
    requiresSession: true,
    adminOnly: false,
    category: 'health',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('🏥 *Health Dashboard*\n\n_Database not available._', { parse_mode: 'Markdown' });
        return;
      }

      const lines = ['🏥 *Health Dashboard*', ''];
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      // ---- Fitbit data ----
      try {
        const fitbit = await getFitbitConnection(userId, db);
        if (fitbit) {
          const s = await getFitbitSummary(fitbit.accessToken);
          lines.push('*🏃 Fitbit — Today*');
          lines.push(`👟 Steps: *${s.steps.toLocaleString()}* | 🔥 Calories: *${s.caloriesOut.toLocaleString()}*`);
          lines.push(`⚡ Active: *${formatDuration(s.activeMinutes)}* | 📏 Distance: *${s.distance.toFixed(2)} km*`);
          if (s.restingHeartRate) lines.push(`❤️ Resting HR: *${s.restingHeartRate} bpm*`);
          if (s.sleep) lines.push(`😴 Sleep: *${formatDuration(s.sleep.duration)}* (${s.sleep.efficiency}% efficiency)`);
          lines.push('');
        }
      } catch (_) { /* Fitbit not connected or failed silently */ }

      // ---- Google Fit data ----
      try {
        const gfit = await getGoogleFitConnection(userId, db);
        if (gfit) {
          const s = await getGoogleFitSummary(gfit.accessToken);
          lines.push('*🤸 Google Fit — Today*');
          lines.push(`👟 Steps: *${s.steps.toLocaleString()}* | 🔥 Calories: *${s.calories.toLocaleString()}*`);
          lines.push(`⚡ Active: *${s.activeMinutes} min* | 📏 Distance: *${(s.distance / 1000).toFixed(2)} km*`);
          if (s.heartRate) lines.push(`❤️ Avg HR: *${s.heartRate} bpm*`);
          lines.push('');
        }
      } catch (_) { /* Google Fit not connected or failed silently */ }

      // ---- Manual activity log ----
      try {
        const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const snap = await db
          .collection('health_activities')
          .where('userId', '==', userId)
          .where('loggedAt', '>=', since)
          .orderBy('loggedAt', 'desc')
          .limit(7)
          .get();

        if (snap.size > 0) {
          lines.push(`*📝 Activity Log — Last 7 Days:*`);
          for (const d of snap.docs) {
            const a = d.data() as { activity: string; loggedAt: { toDate: () => Date } };
            const date = a.loggedAt.toDate().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            lines.push(`• ${date}: ${a.activity}`);
          }
          lines.push('');
        }
      } catch (_) {}

      // ---- Meals today ----
      try {
        const mealSnap = await db
          .collection('health_meals')
          .where('userId', '==', userId)
          .where('loggedAt', '>=', todayStart)
          .get();
        if (mealSnap.size > 0) {
          lines.push(`*🥗 Meals Today:* ${mealSnap.size} logged`);
          lines.push('');
        }
      } catch (_) {}

      // If nothing is connected/logged, show onboarding
      if (lines.length <= 2) {
        lines.push(
          '*Connect your health apps:*\n' +
          '• /fitbit — Connect Fitbit\n' +
          '• /googlefit — Connect Google Fit\n\n' +
          '*Manual tracking:*\n' +
          '• /activity 30 min run\n' +
          '• /meals chicken salad for lunch'
        );
      } else {
        lines.push(
          '_Commands: /fitbit • /googlefit • /activity • /meals_'
        );
      }

      await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
    }
  });
}

// ---------------------------------------------------------------------------
// /activity [description] — Log an activity to Firestore
// ---------------------------------------------------------------------------

function registerActivityCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'activity',
    description: 'Log a physical activity',
    requiresSession: true,
    adminOnly: false,
    category: 'health',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();
      const args = context.command.args || [];
      const activityText = args.join(' ').trim();

      if (!activityText) {
        await context.reply(
          '🏃 *Log Activity*\n\n' +
          'Usage: `/activity [description]`\n\n' +
          'Examples:\n' +
          '• /activity 30 min run\n' +
          '• /activity 1 hour gym — chest day\n' +
          '• /activity 45 min yoga\n' +
          '• /activity 20 min cycling',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      if (db) {
        try {
          await db.collection('health_activities').add({
            userId,
            activity: activityText,
            loggedAt: new Date()
          });
          logger.info('Activity logged', { userId, activity: activityText });
        } catch (err) {
          logger.error('Failed to persist activity', { error: (err as Error).message, userId });
        }
      }

      await context.reply(
        `✅ *Activity Logged*\n\n${activityText}\n\n_Saved to your health dashboard. Use /health to see your week._`,
        { parse_mode: 'Markdown' }
      );
    }
  });
}

// ---------------------------------------------------------------------------
// /meals [log|view] — Meal tracking
// ---------------------------------------------------------------------------

function registerMealsCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'meals',
    description: 'Log or view meals and nutrition',
    requiresSession: true,
    adminOnly: false,
    category: 'health',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();
      const args = context.command.args || [];
      const subCmd = args[0]?.toLowerCase();
      const rest = args.slice(1).join(' ').trim();

      // If user provides text after /meals, treat it as logging a meal
      if (subCmd && subCmd !== 'view' && subCmd !== 'log') {
        const mealText = args.join(' ').trim();

        if (db) {
          try {
            await db.collection('health_meals').add({
              userId,
              meal: mealText,
              loggedAt: new Date()
            });
          } catch (err) {
            logger.error('Meal log failed', { error: (err as Error).message });
          }
        }

        await context.reply(
          `✅ *Meal Logged*\n\n${mealText}\n\n_Use /meals view to see today's meals._`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      if (subCmd === 'log' && rest) {
        if (db) {
          try {
            await db.collection('health_meals').add({
              userId,
              meal: rest,
              loggedAt: new Date()
            });
          } catch (err) {
            logger.error('Meal log failed', { error: (err as Error).message });
          }
        }
        await context.reply(
          `✅ *Meal Logged*\n\n${rest}\n\n_Use /meals view to see today's meals._`,
          { parse_mode: 'Markdown' }
        );
        return;
      }

      // Show today's meals (default)
      if (!db) {
        await context.reply(
          '🥗 *Meal Plan & Nutrition*\n\n' +
          'Log meals with: `/meals [what you ate]`\n' +
          'Example: `/meals chicken salad for lunch`',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      try {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const snap = await db
          .collection('health_meals')
          .where('userId', '==', userId)
          .where('loggedAt', '>=', todayStart)
          .orderBy('loggedAt', 'asc')
          .get();

        const meals = snap.docs.map(d => d.data() as { meal: string; loggedAt: { toDate: () => Date } });

        const lines = ['🥗 *Meals — Today*', ''];
        if (meals.length === 0) {
          lines.push(
            '_No meals logged today._\n\n' +
            'Log a meal:\n' +
            '• /meals oatmeal with berries for breakfast\n' +
            '• /meals chicken salad for lunch\n' +
            '• /meals pasta for dinner'
          );
        } else {
          for (const m of meals) {
            const time = m.loggedAt.toDate().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
            lines.push(`• ${time}: ${m.meal}`);
          }
          lines.push('', `_${meals.length} meal(s) today. Log more with /meals [description]_`);
        }

        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Meals command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to load meals. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /travel [destination]
// ---------------------------------------------------------------------------

function registerTravelCommand(router: CommandRouter): void {
  router.register({
    command: 'travel',
    description: 'Travel research and planning',
    requiresSession: true,
    adminOnly: false,
    category: 'travel',
    handler: async (context: CommandContext) => {
      const args = context.command.args || [];
      const destination = args.join(' ').trim();

      if (!destination) {
        await context.reply(
          '✈️ *Travel Research*\n\n' +
          'I can research any destination — visa requirements, cost of living, best time to visit, and local tips.\n\n' +
          'Usage: `/travel [destination]`\n\n' +
          'Examples:\n' +
          '• /travel Tokyo\n' +
          '• /travel Portugal\n' +
          '• /travel Buenos Aires',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      await context.reply(`✈️ Researching *${destination}*…`, { parse_mode: 'Markdown' });

      try {
        const prompt =
          `Give me a concise travel guide for ${destination}. Include: ` +
          `visa requirements for US citizens, estimated daily budget, best time to visit, ` +
          `top 3 must-see attractions, and one local insider tip. ` +
          `Format nicely for Telegram using bold and bullet points.`;
        const response = await askGemini(prompt);
        await context.reply(response, { parse_mode: 'Markdown' });
      } catch (err) {
        await context.reply(
          `✈️ *Travel: ${destination}*\n\n` +
          `Couldn't fetch AI response right now. Try: /ask travel guide for ${destination}`,
          { parse_mode: 'Markdown' }
        );
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /weather [city]
// ---------------------------------------------------------------------------

function registerWeatherCommand(router: CommandRouter): void {
  router.register({
    command: 'weather',
    description: 'Weather and climate information',
    requiresSession: true,
    adminOnly: false,
    category: 'travel',
    handler: async (context: CommandContext) => {
      const args = context.command.args || [];
      const location = args.join(' ').trim();

      if (!location) {
        await context.reply(
          '🌤 Which city? Usage: `/weather [city]`\n\nExample: /weather Tokyo',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      try {
        const prompt =
          `What is the typical weather and climate like in ${location} right now? ` +
          `Include current season, typical temperature range, rainfall, and what to pack. ` +
          `Keep it brief and formatted for Telegram.`;
        const response = await askGemini(prompt);
        await context.reply(`🌤 *${location}*\n\n${response}`, { parse_mode: 'Markdown' });
      } catch (err) {
        await context.reply(
          `🌤 Couldn't fetch weather info for *${location}* right now.`,
          { parse_mode: 'Markdown' }
        );
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /insights
// ---------------------------------------------------------------------------

function registerInsightsCommand(router: CommandRouter): void {
  router.register({
    command: 'insights',
    description: 'AI-powered personalized insights',
    requiresSession: true,
    adminOnly: false,
    category: 'ai',
    handler: async (context: CommandContext) => {
      try {
        const prompt =
          `Give me 3 actionable personal finance and life optimization insights for someone ` +
          `who wants to build wealth and improve their health. Make them specific, practical, ` +
          `and motivating. Format nicely for Telegram with emoji and bold headings.`;
        const response = await askGemini(prompt);
        await context.reply(`🧠 *AI Insights*\n\n${response}`, { parse_mode: 'Markdown' });
      } catch (err) {
        await context.reply(
          '🧠 *AI Insights*\n\nCouldn\'t generate insights right now. Try again in a moment.'
        );
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /ask [question]
// ---------------------------------------------------------------------------

function registerAskCommand(router: CommandRouter): void {
  router.register({
    command: 'ask',
    description: 'Ask Casper anything in natural language',
    requiresSession: true,
    adminOnly: false,
    category: 'ai',
    handler: async (context: CommandContext) => {
      const args = context.command.args || [];
      const question = args.join(' ').trim();

      if (!question) {
        await context.reply(
          '🤔 What would you like to know?\n\n' +
          'Usage: `/ask [your question]`\n\n' +
          'Examples:\n' +
          '• /ask What are visa requirements for Portugal?\n' +
          '• /ask Give me a 3-month budget plan\n' +
          '• /ask Best investment strategy for a 30-year-old\n' +
          '• /ask Tips for eating healthier on a budget',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      try {
        const history = (context.session.data?.conversationHistory as Array<{ role: 'user' | 'model'; text: string }> || []);
        const response = await askGemini(question, history);

        const updatedHistory = [
          ...history,
          { role: 'user' as const, text: question },
          { role: 'model' as const, text: response }
        ].slice(-20);

        if (!context.session.data) context.session.data = {};
        context.session.data.conversationHistory = updatedHistory;

        await context.reply(response, { parse_mode: 'Markdown' });
      } catch (err) {
        await context.reply('❌ Couldn\'t reach the AI right now. Please try again in a moment.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /pair — issue a one-time Pi pairing code
// ---------------------------------------------------------------------------

function registerPairCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'pair',
    description: 'Issue a one-time pairing code for the Raspberry Pi device',
    requiresSession: false,
    handler: async (context: CommandContext) => {
      if (!db) {
        await context.reply('Pairing is not available in this environment.');
        return;
      }

      const userId = context.user.id.toString();
      const code = crypto.randomBytes(3).toString('hex');
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await db.collection('pairing_codes').doc(code).set({
        userId,
        expiresAt,
        createdAt: new Date(),
      });

      await context.reply(
        `*Casper Pi Pairing Code*\n\n\`${code}\`\n\nExpires in 10 minutes. On your Pi, run:\n\`\`\`\npython3 pair.py ${code}\n\`\`\``,
        { parse_mode: 'Markdown' }
      );
    },
  });
}
