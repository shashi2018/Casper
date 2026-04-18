/**
 * Casper Plaid Integration - Webhook Processor
 * 
 * Event processing logic for Plaid webhooks.
 * 
 * @module @casper/integrations/plaid/webhooks/processor
 */

import { 
  PlaidWebhookPayload, 
  PlaidWebhookEventType,
  PlaidWebhookProcessingResult,
  PlaidWebhookCode
} from '../types';
import { PlaidTokenManager } from '../client/token-manager';
import { PlaidAccountService } from '../services/account-service';
import { PlaidTransactionService } from '../services/transaction-service';
import { PlaidBalanceService } from '../services/balance-service';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Firestore types
type FirestoreDb = any;

/**
 * Webhook event handler interface
 */
export interface WebhookEventHandler {
  (payload: PlaidWebhookPayload, context: WebhookEventContext): Promise<void>;
}

/**
 * Webhook event context
 */
export interface WebhookEventContext {
  userId?: string;
  itemId: string;
  webhookType: string;
  webhookCode: string;
}

/**
 * Plaid Webhook Processor
 * 
 * Processes Plaid webhook events and triggers appropriate actions:
 * - Transaction sync on DEFAULT_UPDATE
 * - Account sync on NEW_ACCOUNTS_AVAILABLE
 * - Balance sync on BALANCE events
 * - Error handling on ERROR events
 */
export class PlaidWebhookProcessor {
  private readonly tokenManager: PlaidTokenManager;
  private readonly accountService?: PlaidAccountService;
  private readonly transactionService?: PlaidTransactionService;
  private readonly balanceService?: PlaidBalanceService;
  private readonly db: FirestoreDb;
  private readonly logger: ReturnType<typeof getLogger>;
  private readonly eventHandlers: Map<string, WebhookEventHandler>;
  private readonly retryQueue: Map<string, { payload: PlaidWebhookPayload; attempts: number; lastAttempt: Date }>;

  /**
   * Create a new webhook processor
   * 
   * @param tokenManager - Token manager
   * @param db - Firestore database
   * @param services - Optional services for processing
   */
  constructor(
    tokenManager: PlaidTokenManager,
    db: FirestoreDb,
    services?: {
      accountService?: PlaidAccountService;
      transactionService?: PlaidTransactionService;
      balanceService?: PlaidBalanceService;
    }
  ) {
    this.tokenManager = tokenManager;
    this.db = db;
    this.accountService = services?.accountService;
    this.transactionService = services?.transactionService;
    this.balanceService = services?.balanceService;
    this.logger = getLogger();
    this.eventHandlers = new Map();
    this.retryQueue = new Map();

    // Register default event handlers
    this.registerDefaultHandlers();
  }

  /**
   * Register default event handlers
   */
  private registerDefaultHandlers(): void {
    // Transaction update handler
    this.registerHandler(
      PlaidWebhookEventType.DEFAULT_UPDATE,
      async (payload, context) => {
        this.logger.info('Processing DEFAULT_UPDATE webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        if (this.transactionService) {
          const token = await this.tokenManager.getToken(context.itemId);
          if (token) {
            await this.transactionService.syncTransactions(token);
          }
        }
      }
    );

    // Historical update handler
    this.registerHandler(
      PlaidWebhookEventType.HISTORICAL_UPDATE,
      async (payload, context) => {
        this.logger.info('Processing HISTORICAL_UPDATE webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        if (this.transactionService) {
          const token = await this.tokenManager.getToken(context.itemId);
          if (token) {
            await this.transactionService.syncAllTransactions(token);
          }
        }
      }
    );

    // Initial update handler
    this.registerHandler(
      PlaidWebhookEventType.INITIAL_UPDATE,
      async (payload, context) => {
        this.logger.info('Processing INITIAL_UPDATE webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        if (this.accountService) {
          const token = await this.tokenManager.getToken(context.itemId);
          if (token) {
            await this.accountService.syncAccounts(token);
          }
        }
      }
    );

    // New accounts available handler
    this.registerHandler(
      PlaidWebhookEventType.NEW_ACCOUNTS_AVAILABLE,
      async (payload, context) => {
        this.logger.info('Processing NEW_ACCOUNTS_AVAILABLE webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        if (this.accountService) {
          const token = await this.tokenManager.getToken(context.itemId);
          if (token) {
            await this.accountService.syncAccounts(token);
          }
        }
      }
    );

    // Balance update handler
    this.registerHandler(
      PlaidWebhookEventType.BALANCE,
      async (payload, context) => {
        this.logger.info('Processing BALANCE webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        if (this.balanceService) {
          const token = await this.tokenManager.getToken(context.itemId);
          if (token) {
            await this.balanceService.syncBalances(token);
          }
        }
      }
    );

    // Error handler
    this.registerHandler(
      PlaidWebhookEventType.ERROR,
      async (payload, context) => {
        this.logger.error('Processing ERROR webhook', {
          itemId: context.itemId,
          userId: context.userId,
          error: payload.error
        });

        if (payload.error) {
          await this.tokenManager.recordError(context.itemId, {
            error_type: payload.error.error_type,
            error_code: payload.error.error_code,
            error_message: payload.error.error_message,
            display_message: payload.error.display_message,
            timestamp: new Date()
          });
        }
      }
    );

    // User permission revoked handler
    this.registerHandler(
      PlaidWebhookEventType.USER_PERMISSION_REVOKED,
      async (payload, context) => {
        this.logger.warn('Processing USER_PERMISSION_REVOKED webhook', {
          itemId: context.itemId,
          userId: context.userId
        });

        // Remove token and associated data
        await this.tokenManager.removeToken(context.itemId);
        
        if (this.accountService) {
          await this.accountService.removeItemAccounts(context.itemId);
        }
      }
    );

    // Transactions removed handler
    this.registerHandler(
      PlaidWebhookEventType.TRANSACTIONS_REMOVED,
      async (payload, context) => {
        this.logger.info('Processing TRANSACTIONS_REMOVED webhook', {
          itemId: context.itemId,
          userId: context.userId,
          removedCount: payload.removed_transactions?.length
        });

        if (this.transactionService && payload.removed_transactions) {
          for (const txId of payload.removed_transactions) {
            await this.transactionService.removeTransaction(txId);
          }
        }
      }
    );
  }

  /**
   * Register a custom event handler
   * 
   * @param eventType - Webhook event type
   * @param handler - Event handler function
   */
  registerHandler(eventType: string, handler: WebhookEventHandler): void {
    this.eventHandlers.set(eventType, handler);
    this.logger.debug('Registered webhook handler', { eventType });
  }

  /**
   * Process a webhook payload
   * 
   * @param payload - Webhook payload
   * @returns Processing result
   */
  async processWebhook(payload: PlaidWebhookPayload): Promise<PlaidWebhookProcessingResult> {
    const startTime = Date.now();
    const actions: string[] = [];

    try {
      this.logger.info('Processing Plaid webhook', {
        webhookType: payload.webhook_type,
        webhookCode: payload.webhook_code,
        itemId: payload.item_id
      });

      // Resolve user ID from item
      const token = await this.tokenManager.getToken(payload.item_id);
      const userId = token?.userId;

      const context: WebhookEventContext = {
        userId,
        itemId: payload.item_id,
        webhookType: payload.webhook_type,
        webhookCode: payload.webhook_code
      };

      // Find and execute handler
      const handler = this.eventHandlers.get(payload.webhook_type);
      
      if (handler) {
        await handler(payload, context);
        actions.push(`handled_${payload.webhook_type}`);
      } else {
        this.logger.warn('No handler registered for webhook type', {
          webhookType: payload.webhook_type
        });
        actions.push('no_handler_registered');
      }

      const processingTime = Date.now() - startTime;
      this.logger.info('Webhook processed successfully', {
        webhookType: payload.webhook_type,
        itemId: payload.item_id,
        processingTimeMs: processingTime,
        actions
      });

      return {
        success: true,
        webhookType: payload.webhook_type,
        webhookCode: payload.webhook_code,
        itemId: payload.item_id,
        userId,
        actions,
        processedAt: new Date()
      };
    } catch (error) {
      const processingTime = Date.now() - startTime;
      
      this.logger.error('Webhook processing failed', {
        webhookType: payload.webhook_type,
        itemId: payload.item_id,
        error: (error as Error).message,
        processingTimeMs: processingTime
      });

      // Add to retry queue
      await this.addToRetryQueue(payload);

      return {
        success: false,
        webhookType: payload.webhook_type,
        webhookCode: payload.webhook_code,
        itemId: payload.item_id,
        actions,
        error: (error as Error).message,
        processedAt: new Date()
      };
    }
  }

  /**
   * Add failed webhook to retry queue
   */
  private async addToRetryQueue(payload: PlaidWebhookPayload): Promise<void> {
    const key = `${payload.item_id}_${payload.webhook_type}_${Date.now()}`;
    
    this.retryQueue.set(key, {
      payload,
      attempts: 0,
      lastAttempt: new Date()
    });

    this.logger.info('Webhook added to retry queue', {
      key,
      queueSize: this.retryQueue.size
    });
  }

  /**
   * Process retry queue
   * 
   * @param maxRetries - Maximum retry attempts
   * @returns Number of successful retries
   */
  async processRetryQueue(maxRetries: number = 3): Promise<number> {
    let successCount = 0;
    const toRemove: string[] = [];

    for (const [key, item] of this.retryQueue.entries()) {
      if (item.attempts >= maxRetries) {
        toRemove.push(key);
        this.logger.error('Webhook retry limit exceeded, removing from queue', {
          key,
          attempts: item.attempts
        });
        continue;
      }

      try {
        await this.processWebhook(item.payload);
        toRemove.push(key);
        successCount++;
      } catch (error) {
        item.attempts++;
        item.lastAttempt = new Date();
        
        this.logger.warn('Webhook retry failed', {
          key,
          attempt: item.attempts,
          maxRetries,
          error: (error as Error).message
        });
      }
    }

    // Remove processed items
    for (const key of toRemove) {
      this.retryQueue.delete(key);
    }

    return successCount;
  }

  /**
   * Get retry queue size
   */
  getRetryQueueSize(): number {
    return this.retryQueue.size;
  }

  /**
   * Clear retry queue
   */
  clearRetryQueue(): void {
    this.retryQueue.clear();
  }
}
