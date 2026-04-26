/**
 * Casper Telegram Bot - Webhook Handler
 * 
 * Processes incoming Telegram webhook updates and routes them.
 * 
 * @module @casper/bot/webhook/handler
 */

import { TelegramUpdate, TelegramMessage, TelegramUser, TelegramChat, UserSession, ReplyOptions, InlineKeyboardMarkup, EditMessageOptions } from '../types/telegram';
import { validateWebhookRequest } from './validator';
import { CommandRouter } from '../commands/router';
import { SessionManager } from '../session/manager';
import { getLogger, logError, logDebug } from '../utils/logger';
import { BotError, withErrorHandling } from '../utils/errors';
import { Firestore } from '@google-cloud/firestore';
import { orchestrate } from '../../orchestrator/orchestrate';
import { isAutonomyCallback, routeAutonomyCallback } from '../../autonomy/callbackHandler';

/**
 * Webhook handler configuration
 */
export interface WebhookHandlerConfig {
  /** Bot token for API calls */
  botToken: string;
  /** Admin user IDs */
  adminUserIds: string[];
}

/**
 * Telegram API response
 */
interface TelegramApiResponse {
  ok: boolean;
  result?: unknown;
  description?: string;
  error_code?: number;
}

/**
 * Webhook Handler
 * 
 * Processes incoming webhook updates from Telegram and routes them to appropriate handlers.
 */
export class WebhookHandler {
  private config: WebhookHandlerConfig;
  private commandRouter: CommandRouter;
  private sessionManager: SessionManager;

  private db?: Firestore;

  constructor(
    config: WebhookHandlerConfig,
    commandRouter: CommandRouter,
    sessionManager: SessionManager,
    db?: Firestore
  ) {
    this.config = config;
    this.commandRouter = commandRouter;
    this.sessionManager = sessionManager;
    this.db = db;
  }

  /**
   * Process incoming webhook update
   */
  async processUpdate(body: unknown): Promise<void> {
    // Validate the webhook payload
    const validation = validateWebhookRequest(body);
    if (!validation.isValid) {
      throw BotError.webhookValidation(validation.error || 'Invalid webhook payload');
    }

    const update = validation.update!;
    logDebug('Processing update', { updateId: update.update_id });

    // Route based on update type
    await this.routeUpdate(update);
  }

  /**
   * Route update to appropriate handler
   */
  private async routeUpdate(update: TelegramUpdate): Promise<void> {
    if (update.message) {
      await this.handleMessage(update.message);
    } else if (update.callback_query) {
      await this.handleCallbackQuery(update.callback_query);
    } else if (update.edited_message) {
      logDebug('Ignoring edited message', { updateId: update.update_id });
    } else if (update.channel_post) {
      logDebug('Ignoring channel post', { updateId: update.update_id });
    }
  }

  /**
   * Handle incoming message
   */
  private async handleMessage(message: TelegramMessage): Promise<void> {
    if (!message.from) {
      logDebug('Ignoring message without sender');
      return;
    }

    const user: TelegramUser = message.from;
    const chat: TelegramChat = message.chat;

    // Get or create user session
    const session = await this.sessionManager.getOrCreateSession(user.id.toString());

    // Create reply functions
    const replyFn = (text: string, options?: ReplyOptions) => this.sendMessage(chat.id, text, options);
    const keyboardFn = (text: string, keyboard: InlineKeyboardMarkup, options?: ReplyOptions) => 
      this.sendMessageWithKeyboard(chat.id, text, keyboard, options);
    const editFn = (text: string, options?: EditMessageOptions) => this.editMessage(chat.id, message.message_id, text, options);
    const deleteFn = () => this.deleteMessage(chat.id, message.message_id);

    // Check if message is a command
    if (message.text && message.text.startsWith('/')) {
      await withErrorHandling(
        async () => {
          await this.commandRouter.handleMessage(
            message,
            user,
            chat,
            session,
            replyFn,
            keyboardFn,
            editFn,
            deleteFn
          );
        },
        async (error) => {
          logError('Command handler failed', error, {
            type: 'command',
            message: error instanceof Error ? error.message : 'Unknown error',
            userId: user.id.toString(),
            chatId: chat.id.toString()
          });
          await this.sendMessage(chat.id, 'An error occurred while processing your command.');
        }
      );
    } else {
      // Handle regular message
      await this.handleRegularMessage(message, user, chat, session);
    }
  }

  /**
   * Handle regular (non-command) message — route to orchestrator
   */
  private async handleRegularMessage(
    message: TelegramMessage,
    user: TelegramUser,
    chat: TelegramChat,
    _session: UserSession
  ): Promise<void> {
    if (!message.text) return;

    const logger = getLogger();
    try {
      // Fire-and-forget typing indicator; don't await (non-blocking UX enhancement).
      void this.sendChatAction(chat.id, 'typing').catch(() => { /* non-fatal */ });

      const response = await orchestrate(
        {
          userId: user.id.toString(),
          inputText: message.text,
          channel: 'telegram',
        },
        this.db
      );

      const parseMode = response.renderingHints?.markdown !== false ? 'Markdown' : undefined;
      await this.sendMessage(chat.id, response.text, parseMode ? { parse_mode: parseMode } : undefined);
    } catch (err) {
      logger.error('Orchestrator failed for Telegram message', {
        error: err instanceof Error ? err.message : String(err),
        userId: user.id.toString(),
      });
      await this.sendMessage(
        chat.id,
        'Sorry, I couldn\'t process that right now. Try /help to see available commands.'
      );
    }
  }

  /**
   * Handle callback query from inline keyboard
   */
  private async handleCallbackQuery(callbackQuery: any): Promise<void> {
    logDebug('Handling callback query', { callbackId: callbackQuery.id });
    
    // Answer callback query to remove loading state
    await this.answerCallbackQuery(callbackQuery.id);

    // Process callback data
    if (callbackQuery.data && this.db) {
      const data: string = callbackQuery.data;
      const fromId: number = callbackQuery.from?.id ?? 0;
      const chatId: number = callbackQuery.message?.chat?.id ?? fromId;

      if (isAutonomyCallback(data)) {
        await routeAutonomyCallback(
          data,
          fromId,
          chatId,
          (id, text) => this.sendMessage(id, text, { parse_mode: 'Markdown' }),
          this.db
        );
      } else {
        logDebug('Callback data received (unhandled)', { data });
      }
    }
  }

  /**
   * Send message to Telegram
   */
  private async sendMessage(
    chatId: number,
    text: string,
    options?: ReplyOptions
  ): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/sendMessage`;
    
    await withErrorHandling(
      async () => {
        const payload = {
          chat_id: chatId,
          text,
          parse_mode: options?.parse_mode,
          disable_web_page_preview: options?.disable_web_page_preview,
          disable_notification: options?.disable_notification,
          reply_to_message_id: options?.reply_to_message_id
        };

        let response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        // If Telegram rejects due to Markdown parse error, retry as plain text
        if (!response.ok && options?.parse_mode) {
          const errBody = await response.json() as TelegramApiResponse;
          if (errBody.description?.includes('parse entities') || errBody.description?.includes('can\'t parse')) {
            response = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: chatId, text })
            });
          }
          if (!response.ok) {
            throw new Error(`Telegram API error: ${errBody.description || response.statusText}`);
          }
        } else if (!response.ok) {
          const error = await response.json() as TelegramApiResponse;
          throw new Error(`Telegram API error: ${error.description || response.statusText}`);
        }
      },
      async (error) => {
        logError('Failed to send message', error, {
          type: 'database',
          message: error instanceof Error ? error.message : 'Unknown error',
          chatId: chatId.toString()
        });
      }
    );
  }

  /**
   * Send message with inline keyboard
   */
  private async sendMessageWithKeyboard(
    chatId: number,
    text: string,
    keyboard: InlineKeyboardMarkup,
    options?: ReplyOptions
  ): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/sendMessage`;
    
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: options?.parse_mode,
        reply_markup: keyboard
      })
    });
  }

  /**
   * Edit message text
   */
  private async editMessage(
    chatId: number,
    messageId: number,
    text: string,
    options?: EditMessageOptions
  ): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/editMessageText`;
    
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: options?.parse_mode,
        reply_markup: options?.reply_markup
      })
    });
  }

  /**
   * Delete message
   */
  private async deleteMessage(chatId: number, messageId: number): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/deleteMessage`;
    
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId
      })
    });
  }

  private async sendChatAction(chatId: number, action: string): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/sendChatAction`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, action }),
    });
  }

  /**
   * Answer callback query
   */
  private async answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void> {
    const url = `https://api.telegram.org/bot${this.config.botToken}/answerCallbackQuery`;
    
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: false
      })
    });
  }
}

export default WebhookHandler;
