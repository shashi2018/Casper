/**
 * Casper Plaid Integration - Webhook Handler
 * 
 * Webhook endpoint handler for receiving Plaid notifications.
 * 
 * @module @casper/integrations/plaid/webhooks/handler
 */

import { PlaidWebhookPayload, PlaidWebhookProcessingResult } from '../types';
import { PlaidWebhookValidator } from './validator';
import { PlaidWebhookProcessor } from './processor';
import { getLogger } from '../../../bot/utils/logger';

// Shim for HTTP types and Buffer
type IncomingMessage = any;
type ServerResponse = any;
type BufferType = any;
declare const Buffer: {
  from(data: string | BufferType, encoding?: string): BufferType;
  concat(buffers: BufferType[], totalLength?: number): BufferType;
  isBuffer(obj: unknown): boolean;
};

/**
 * Webhook handler options
 */
export interface WebhookHandlerOptions {
  /** Webhook secret for signature verification */
  webhookSecret: string;
  /** Webhook processor */
  processor: PlaidWebhookProcessor;
  /** Enable signature validation */
  enableSignatureValidation?: boolean;
  /** Enable request logging */
  enableRequestLogging?: boolean;
}

/**
 * Webhook handler result
 */
export interface WebhookHandlerResult {
  /** HTTP status code */
  statusCode: number;
  /** Response body */
  body: Record<string, unknown>;
  /** Response headers */
  headers?: Record<string, string>;
}

/**
 * Plaid Webhook Handler
 * 
 * HTTP handler for receiving Plaid webhook notifications:
 * - Validates webhook signatures
 * - Parses webhook payloads
 * - Delegates to webhook processor
 * - Returns appropriate HTTP responses
 */
export class PlaidWebhookHandler {
  private readonly validator: PlaidWebhookValidator;
  private readonly processor: PlaidWebhookProcessor;
  private readonly enableSignatureValidation: boolean;
  private readonly enableRequestLogging: boolean;
  private readonly logger: ReturnType<typeof getLogger>;

  /**
   * Create a new webhook handler
   * 
   * @param options - Handler options
   */
  constructor(options: WebhookHandlerOptions) {
    this.validator = new PlaidWebhookValidator(options.webhookSecret);
    this.processor = options.processor;
    this.enableSignatureValidation = options.enableSignatureValidation !== false;
    this.enableRequestLogging = options.enableRequestLogging !== false;
    this.logger = getLogger();
  }

  /**
   * Handle incoming webhook request
   * 
   * @param req - HTTP request
   * @param res - HTTP response
   */
  async handleWebhook(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      // Collect request body
      const body = await this.collectBody(req);
      
      if (this.enableRequestLogging) {
        this.logger.info('Received Plaid webhook', {
          method: req.method,
          url: req.url,
          headers: req.headers,
          bodyLength: body.length
        });
      }

      // Only accept POST requests
      if (req.method !== 'POST') {
        this.sendResponse(res, 405, { error: 'Method not allowed' });
        return;
      }

      // Parse body
      let payload: PlaidWebhookPayload;
      try {
        payload = JSON.parse(body.toString());
      } catch (error) {
        this.logger.error('Failed to parse webhook body', {
          error: (error as Error).message
        });
        this.sendResponse(res, 400, { error: 'Invalid JSON body' });
        return;
      }

      // Validate payload structure
      if (!this.validator.validateWebhookPayload(payload as unknown as Record<string, unknown>)) {
        this.sendResponse(res, 400, { error: 'Invalid webhook payload' });
        return;
      }

      // Validate signature
      if (this.enableSignatureValidation) {
        const signature = req.headers?.['x-plaid-signature'] as string | undefined;
        
        if (!signature) {
          this.logger.warn('Missing Plaid webhook signature');
          this.sendResponse(res, 401, { error: 'Missing webhook signature' });
          return;
        }

        const validationResult = this.validator.validateWebhookSignature(body, signature);
        
        if (!validationResult.isValid) {
          this.logger.error('Plaid webhook signature validation failed', {
            error: validationResult.error
          });
          this.sendResponse(res, 401, { error: 'Invalid webhook signature' });
          return;
        }
      }

      // Process webhook
      const result = await this.processor.processWebhook(payload);

      if (result.success) {
        this.sendResponse(res, 200, {
          status: 'success',
          webhookType: result.webhookType,
          itemId: result.itemId,
          actions: result.actions
        });
      } else {
        this.sendResponse(res, 500, {
          status: 'error',
          error: result.error,
          webhookType: result.webhookType,
          itemId: result.itemId
        });
      }
    } catch (error) {
      this.logger.error('Webhook handler error', {
        error: (error as Error).message,
        stack: (error as Error).stack
      });
      this.sendResponse(res, 500, {
        error: 'Internal server error'
      });
    }
  }

  /**
   * Collect request body
   */
  private collectBody(req: IncomingMessage): Promise<BufferType> {
    return new Promise((resolve, reject) => {
      const chunks: BufferType[] = [];
      
      req.on('data', (chunk: BufferType) => {
        chunks.push(chunk);
      });
      
      req.on('end', () => {
        resolve(Buffer.concat(chunks));
      });
      
      req.on('error', (error: Error) => {
        reject(error);
      });
    });
  }

  /**
   * Send HTTP response
   */
  private sendResponse(
    res: ServerResponse,
    statusCode: number,
    body: Record<string, unknown>
  ): void {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json',
      'X-Request-Id': body.requestId as string || ''
    });
    res.end(JSON.stringify(body));
  }

  /**
   * Create Express.js middleware
   * 
   * @returns Express middleware function
   */
  createExpressMiddleware(): (req: any, res: any, next: any) => Promise<void> {
    return async (req: any, res: any, next: any) => {
      try {
        await this.handleWebhook(req, res);
      } catch (error) {
        next(error);
      }
    };
  }
}

/**
 * Factory function to create a webhook handler
 * 
 * @param options - Handler options
 * @returns Webhook handler instance
 */
export function createWebhookHandler(options: WebhookHandlerOptions): PlaidWebhookHandler {
  return new PlaidWebhookHandler(options);
}
