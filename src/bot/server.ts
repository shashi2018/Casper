/**
 * Casper Telegram Bot - Express Server Setup
 *
 * Configures and starts the Express.js server for webhook handling.
 * Also serves OAuth web flows:
 *   /plaid/link + /plaid/callback
 *   /fitbit/callback
 *   /auth/google/callback  (Google Fit)
 *
 * @module @casper/bot/server
 */

import http from 'http';
import express from 'express';
import type { Express, Request, Response, NextFunction } from 'express';
import { attachVoiceWebSocket } from './voice/websocket';
import { createOrchestratorRouter } from '../orchestrator/route';
import { createJobsRouter } from '../jobs/router';
import { createShortcutRouter } from '../api/routes/shortcut';
import { createAlexaRouter } from '../api/routes/alexa';
import { createDeviceRouter } from '../api/routes/device';
import { createHandoffRouter } from '../api/routes/handoff';
import helmet from 'helmet';
import { Firestore } from '@google-cloud/firestore';
import { WebhookHandler } from './webhook/handler';
import { createWebhookMiddleware, createHealthCheck } from './webhook/middleware';
import { createUserRateLimiter } from './rate-limiting/middleware';
import { createRateLimitConfig } from './rate-limiting/config';
import { getLogger, logInfo, logError } from './utils/logger';
import { loadSecret } from './utils/load-secret';
import { BotConfig } from './types/telegram';
import {
  getLinkSession,
  consumeLinkSession,
  exchangePublicToken,
  storeConnection as storePlaidConnection
} from './services/plaid';
import {
  getOAuthSession as getFitbitSession,
  consumeOAuthSession as consumeFitbitSession,
  exchangeCode as fitbitExchangeCode,
  getUserProfile as fitbitGetProfile,
  storeConnection as storeFitbitConnection
} from './services/fitbit';
import {
  getOAuthSession as getGoogleFitSession,
  consumeOAuthSession as consumeGoogleFitSession,
  exchangeCode as googleFitExchangeCode,
  storeConnection as storeGoogleFitConnection
} from './services/googlefit';
const _logger = getLogger();

// ---------------------------------------------------------------------------
// Plaid Link HTML page (served to the user's browser)
// ---------------------------------------------------------------------------

function buildPlaidLinkPage(linkToken: string, sessionId: string, callbackUrl: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Connect Bank — Casper</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #f0f4f8;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .card {
      background: #fff;
      border-radius: 16px;
      padding: 36px 28px;
      max-width: 420px;
      width: 100%;
      text-align: center;
      box-shadow: 0 4px 24px rgba(0,0,0,0.10);
    }
    .icon { font-size: 48px; margin-bottom: 16px; }
    h1 { font-size: 22px; font-weight: 700; color: #1a1a2e; margin-bottom: 8px; }
    p { font-size: 15px; color: #555; line-height: 1.5; margin-bottom: 24px; }
    .btn {
      display: block;
      width: 100%;
      padding: 14px;
      background: #0088cc;
      color: #fff;
      border: none;
      border-radius: 10px;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    }
    .btn:hover { background: #006fa6; }
    .btn:disabled { background: #aaa; cursor: default; }
    .success-icon { color: #22c55e; }
    .error-icon { color: #ef4444; }
    .note { font-size: 12px; color: #999; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="card" id="card">
    <div class="icon">🏦</div>
    <h1>Connect Your Bank</h1>
    <p>Securely link your bank account to Casper. Your credentials are never stored — Plaid encrypts everything.</p>
    <button class="btn" id="linkBtn">Connect Bank Account</button>
    <p class="note">256-bit encryption &bull; Read-only access &bull; Powered by Plaid</p>
  </div>

  <script src="https://cdn.plaid.com/link/v2/stable/link-initialize.js"></script>
  <script>
    const LINK_TOKEN = ${JSON.stringify(linkToken)};
    const SESSION_ID = ${JSON.stringify(sessionId)};
    const CALLBACK_URL = ${JSON.stringify(callbackUrl)};

    let handler = null;

    function setCard(icon, title, body, iconClass) {
      document.getElementById('card').innerHTML =
        '<div class="icon ' + (iconClass || '') + '">' + icon + '</div>' +
        '<h1>' + title + '</h1>' +
        '<p>' + body + '</p>';
    }

    async function onSuccess(publicToken, metadata) {
      setCard('⏳', 'Connecting…', 'Please wait while we complete the setup.', '');
      try {
        const resp = await fetch(CALLBACK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId: SESSION_ID,
            publicToken: publicToken,
            institutionName: metadata.institution ? metadata.institution.name : 'Your Bank'
          })
        });
        if (resp.ok) {
          setCard('✅', 'Bank Connected!', 'Your bank account has been linked. Return to Telegram — Casper will show your real financial data now.', 'success-icon');
        } else {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || 'Server error');
        }
      } catch (e) {
        setCard('❌', 'Connection Failed', 'Something went wrong: ' + e.message + '. Please try again in Telegram using /connect', 'error-icon');
      }
    }

    function openLink() {
      if (!handler) {
        handler = Plaid.create({
          token: LINK_TOKEN,
          onSuccess: onSuccess,
          onExit: function(err) {
            if (err) console.error('Plaid exit error:', err);
          }
        });
      }
      handler.open();
    }

    document.getElementById('linkBtn').addEventListener('click', openLink);

    // Auto-open on load for a smoother experience
    window.addEventListener('load', function() {
      setTimeout(openLink, 300);
    });
  </script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Server factory
// ---------------------------------------------------------------------------

/**
 * Create and configure Express.js server.
 */
export async function createServer(
  webhookHandler: WebhookHandler,
  config: BotConfig,
  db?: Firestore
): Promise<Express> {
  const app = express();
  const logger = getLogger();

  // Security middleware — relax CSP for the Plaid Link page
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/plaid/link')) {
      // Plaid Link JS loads from cdn.plaid.com and opens an iframe — allow that
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self' 'unsafe-inline' cdn.plaid.com; style-src 'self' 'unsafe-inline'; frame-src *; connect-src 'self' *.plaid.com;"
      );
      next();
    } else {
      helmet()(req, res, next);
    }
  });

  // Body parsing middleware
  app.use(express.json({ limit: '1mb' }));

  // Trust proxy for rate limiting behind Cloud Run
  app.set('trust proxy', 1);

  // Rate limiting
  const rateLimitConfig = createRateLimitConfig();
  app.use(createUserRateLimiter(rateLimitConfig, config.adminUserIds));

  // Health check endpoint
  app.get('/health', createHealthCheck());
  app.get('/ready', createHealthCheck());

  // -------------------------------------------------------------------------
  // Plaid Link web flow (only registered when Firestore is available)
  // -------------------------------------------------------------------------

  if (db) {
    const baseUrl = process.env.PLAID_WEBHOOK_BASE_URL ||
      `https://casper-prod-${process.env.GOOGLE_CLOUD_PROJECT}.us-central1.run.app`;

    /**
     * GET /plaid/link?session=<sessionId>
     * Serves the browser-side Plaid Link page.
     */
    app.get('/plaid/link', async (req: Request, res: Response) => {
      const sessionId = req.query.session as string;
      if (!sessionId) {
        return res.status(400).send('Missing session parameter');
      }

      try {
        const session = await getLinkSession(sessionId, db);
        if (!session) {
          return res.status(400).send(
            '<h2>Link Expired</h2><p>This link has expired or already been used. Use <b>/connect</b> in Telegram to get a new link.</p>'
          );
        }

        const callbackUrl = `${baseUrl}/plaid/callback`;
        const html = buildPlaidLinkPage(session.linkToken, sessionId, callbackUrl);
        res.setHeader('Content-Type', 'text/html');
        return res.send(html);
      } catch (err) {
        logger.error('Error serving Plaid link page', { error: (err as Error).message });
        return res.status(500).send('Internal server error');
      }
    });

    /**
     * POST /plaid/callback
     * Receives public_token from Plaid Link, exchanges it for an access token,
     * and stores the connection in Firestore.
     */
    app.post('/plaid/callback', async (req: Request, res: Response) => {
      const { sessionId, publicToken, institutionName } = req.body as {
        sessionId?: string;
        publicToken?: string;
        institutionName?: string;
      };

      if (!sessionId || !publicToken) {
        return res.status(400).json({ error: 'Missing sessionId or publicToken' });
      }

      try {
        const session = await getLinkSession(sessionId, db);
        if (!session) {
          return res.status(400).json({ error: 'Session expired or already used' });
        }

        const { accessToken, itemId } = await exchangePublicToken(publicToken);
        await storePlaidConnection(session.userId, accessToken, itemId, institutionName || 'Your Bank', db);
        await consumeLinkSession(sessionId, db);

        // Notify the user in Telegram
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN').catch(() => '');
        if (botToken) {
          const chatId = session.userId; // Telegram user ID == chat ID for DMs
          const bank = institutionName || 'your bank';
          const msgText = `✅ *Bank Connected!*\n\n*${bank}* has been linked to Casper.\n\nYou can now use:\n• /dashboard — full financial overview\n• /spending — transaction breakdown\n• /balance — live account balances\n\nData syncs automatically.`;
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: msgText, parse_mode: 'Markdown' })
          }).catch(() => {}); // fire-and-forget
        }

        logger.info('Plaid bank linked', { userId: session.userId, institutionName });
        return res.json({ ok: true });
      } catch (err) {
        logger.error('Plaid callback failed', { error: (err as Error).message });
        return res.status(500).json({ error: (err as Error).message });
      }
    });
  }

  // -------------------------------------------------------------------------
  // Fitbit OAuth callback
  // -------------------------------------------------------------------------

  if (db) {
    const baseUrl = process.env.PLAID_WEBHOOK_BASE_URL || 'https://casper-bot-54afjmwjhq-uc.a.run.app';
    const fitbitRedirectUri = `${baseUrl}/fitbit/callback`;

    /**
     * GET /fitbit/callback?code=xxx&state=sessionId
     * Exchanges the authorization code and stores the Fitbit connection.
     */
    app.get('/fitbit/callback', async (req: Request, res: Response) => {
      const { code, state: sessionId, error } = req.query as Record<string, string>;

      if (error) {
        return res.send('<h2>Fitbit Authorization Denied</h2><p>You declined access. Return to Telegram and use /fitbit to try again.</p>');
      }

      if (!code || !sessionId) {
        return res.status(400).send('<h2>Invalid Request</h2><p>Missing code or state parameter.</p>');
      }

      try {
        const session = await getFitbitSession(sessionId, db);
        if (!session) {
          return res.status(400).send('<h2>Session Expired</h2><p>This link has expired. Use /fitbit in Telegram to get a new link.</p>');
        }

        const tokens = await fitbitExchangeCode(code, fitbitRedirectUri);
        const profile = await fitbitGetProfile(tokens.accessToken);

        await storeFitbitConnection(
          session.telegramUserId,
          tokens.accessToken,
          tokens.refreshToken,
          tokens.expiresIn,
          tokens.fitbitUserId,
          profile.displayName,
          db
        );
        await consumeFitbitSession(sessionId, db);

        // Telegram notification
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN').catch(() => '');
        if (botToken) {
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: session.telegramUserId,
              text: `✅ *Fitbit Connected!*\n\nWelcome, *${profile.displayName}*! Your Fitbit is now linked.\n\nUse /health to see your activity, sleep, and heart rate data.`,
              parse_mode: 'Markdown'
            })
          }).catch(() => {});
        }

        logger.info('Fitbit OAuth completed', { userId: session.telegramUserId });
        return res.send('<html><body style="font-family:sans-serif;text-align:center;padding:40px"><h2 style="color:#22c55e">✅ Fitbit Connected!</h2><p>Your Fitbit has been linked to Casper.<br>Return to Telegram to see your health data.</p></body></html>');
      } catch (err) {
        logger.error('Fitbit OAuth callback failed', { error: (err as Error).message });
        return res.status(500).send(`<h2>Connection Failed</h2><p>${(err as Error).message}</p><p>Return to Telegram and use /fitbit to try again.</p>`);
      }
    });

    // -------------------------------------------------------------------------
    // Google Fit OAuth callback
    // -------------------------------------------------------------------------

    const googleRedirectUri = `${baseUrl}/auth/google/callback`;

    /**
     * GET /auth/google/callback?code=xxx&state=sessionId
     * Exchanges the authorization code for Google Fit tokens.
     */
    app.get('/auth/google/callback', async (req: Request, res: Response) => {
      const { code, state: sessionId, error } = req.query as Record<string, string>;

      if (error) {
        return res.send('<h2>Google Authorization Denied</h2><p>You declined access. Return to Telegram and use /googlefit to try again.</p>');
      }

      if (!code || !sessionId) {
        return res.status(400).send('<h2>Invalid Request</h2><p>Missing code or state parameter.</p>');
      }

      try {
        const session = await getGoogleFitSession(sessionId, db);
        if (!session) {
          return res.status(400).send('<h2>Session Expired</h2><p>This link has expired. Use /googlefit in Telegram to get a new link.</p>');
        }

        const tokens = await googleFitExchangeCode(code, googleRedirectUri);

        await storeGoogleFitConnection(
          session.telegramUserId,
          tokens.accessToken,
          tokens.refreshToken,
          tokens.expiresIn,
          tokens.email,
          db
        );
        await consumeGoogleFitSession(sessionId, db);

        // Telegram notification
        const botToken = await loadSecret('TELEGRAM_BOT_TOKEN').catch(() => '');
        if (botToken) {
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: session.telegramUserId,
              text: `✅ *Google Fit Connected!*\n\n*${tokens.email}* is now linked.\n\nUse /health to see your activity data from Google Fit.`,
              parse_mode: 'Markdown'
            })
          }).catch(() => {});
        }

        logger.info('Google Fit OAuth completed', { userId: session.telegramUserId });
        return res.send('<html><body style="font-family:sans-serif;text-align:center;padding:40px"><h2 style="color:#22c55e">✅ Google Fit Connected!</h2><p>Your Google Fit is now linked to Casper.<br>Return to Telegram to see your health data.</p></body></html>');
      } catch (err) {
        logger.error('Google Fit OAuth callback failed', { error: (err as Error).message });
        return res.status(500).send(`<h2>Connection Failed</h2><p>${(err as Error).message}</p><p>Return to Telegram and use /googlefit to try again.</p>`);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Telegram webhook
  // -------------------------------------------------------------------------

  // Load webhook secret — required in production, optional in dev/test.
  const isProduction = process.env.NODE_ENV === 'production';
  let webhookSecret: string | undefined;
  try {
    webhookSecret = await loadSecret('TELEGRAM_WEBHOOK_SECRET');
  } catch {
    if (isProduction) {
      throw new Error(
        'TELEGRAM_WEBHOOK_SECRET is required in production — add it to GCP Secret Manager.'
      );
    }
    // Dev/test: proceed without a secret token (IP validation is also off).
  }

  const webhookMiddleware = createWebhookMiddleware(webhookHandler, {
    path: config.webhookPath,
    secretToken: webhookSecret,
    validateIP: isProduction
  });
  app.post(config.webhookPath, webhookMiddleware);

  // Orchestrator route — JWT-gated, 30s timeout
  app.use('/orchestrator', createOrchestratorRouter(db));

  // Multi-device handoff state — JWT-gated
  if (db) app.use('/handoff', createHandoffRouter(db));

  // Scheduled job endpoints — Cloud Scheduler auth
  if (db) app.use('/jobs', createJobsRouter(db));

  // iOS Shortcut endpoint — shared-secret auth, no JWT required
  app.use('/shortcut', createShortcutRouter(db));

  // Alexa Custom Skill endpoint — Amazon signature verification + account linking
  app.use('/alexa', createAlexaRouter(db));

  // Raspberry Pi device pairing endpoint
  app.use('/device', createDeviceRouter(db));

  // 404 handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Global error handler
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    logError('Unhandled error in Express middleware', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

/**
 * Start the Express server.
 */
export async function startServer(app: Express, config: BotConfig, db?: Firestore): Promise<void> {
  const port = config.port || parseInt(process.env.PORT || '8080', 10);
  const host = config.host || '0.0.0.0';

  return new Promise((resolve, reject) => {
    const server = http.createServer(app);

    server.listen(port, host, () => {
      logInfo(`Bot server started on ${host}:${port}`, {
        environment: config.environment,
        webhookPath: config.webhookPath
      });
      attachVoiceWebSocket(server, db);
      resolve();
    });

    server.on('error', (error: Error) => {
      logError('Failed to start bot server', error);
      reject(error);
    });
  });
}

export default {
  createServer,
  startServer
};
