/**
 * Casper Plaid Integration - Webhook Validator
 * 
 * Webhook signature validation for security.
 * 
 * @module @casper/integrations/plaid/webhooks/validator
 */

// Import crypto module properly for better compatibility
import * as crypto from 'crypto';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Buffer when @types/node is not available
type BufferType = any;
declare const Buffer: {
  from(data: string | BufferType, encoding?: string): BufferType;
  alloc(size: number): BufferType;
  isBuffer(obj: unknown): boolean;
};

/**
 * Webhook signature validation result
 */
export interface WebhookValidationResult {
  /** Whether the signature is valid */
  isValid: boolean;
  /** Validation timestamp */
  validatedAt: Date;
  /** Error message if invalid */
  error?: string;
}

/**
 * Plaid Webhook Validator
 * 
 * Validates webhook signatures using HMAC-SHA256 to ensure
 * webhook authenticity and integrity.
 */
export class PlaidWebhookValidator {
  private readonly webhookSecret: string;
  private readonly logger: ReturnType<typeof getLogger>;

  /**
   * Create a new webhook validator
   * 
   * @param webhookSecret - Plaid webhook secret for signature verification
   */
  constructor(webhookSecret: string) {
    this.webhookSecret = webhookSecret;
    this.logger = getLogger();
  }

  /**
   * Validate a Plaid webhook signature
   * 
   * Plaid sends webhooks with an X-Plaid-Signature header containing
   * an HMAC-SHA256 signature of the request body.
   * 
   * @param body - Raw request body
   * @param signature - X-Plaid-Signature header value
   * @returns Validation result
   */
  validateWebhookSignature(
    body: string | BufferType,
    signature: string
  ): WebhookValidationResult {
    try {
      if (!signature) {
        return {
          isValid: false,
          validatedAt: new Date(),
          error: 'Missing webhook signature'
        };
      }

      if (!this.webhookSecret) {
        return {
          isValid: false,
          validatedAt: new Date(),
          error: 'Webhook secret not configured'
        };
      }

      // Convert body to buffer if it's a string
      const bodyBuffer = typeof body === 'string' ? Buffer.from(body, 'utf-8') : body;

      // Calculate expected signature
      const expectedSignature = this.calculateSignature(bodyBuffer);

      // Compare signatures using timing-safe comparison
      const isValid = this.compareSignatures(signature, expectedSignature);

      if (!isValid) {
        this.logger.warn('Plaid webhook signature validation failed', {
          providedSignature: signature.substring(0, 10) + '...',
          expectedSignature: expectedSignature.substring(0, 10) + '...'
        });
      }

      return {
        isValid,
        validatedAt: new Date()
      };
    } catch (error) {
      this.logger.error('Error validating Plaid webhook signature', {
        error: (error as Error).message
      });

      return {
        isValid: false,
        validatedAt: new Date(),
        error: (error as Error).message
      };
    }
  }

  /**
   * Calculate HMAC-SHA256 signature
   * 
   * @param body - Request body buffer
   * @returns Hex-encoded signature
   */
  private calculateSignature(body: BufferType): string {
    const hmac = crypto.createHmac('sha256', this.webhookSecret);
    hmac.update(body);
    return hmac.digest('hex');
  }

  /**
   * Compare two signatures using timing-safe comparison
   * 
   * @param provided - Provided signature
   * @param expected - Expected signature
   * @returns Whether signatures match
   */
  private compareSignatures(provided: string, expected: string): boolean {
    const providedBuffer = Buffer.from(provided, 'utf-8');
    const expectedBuffer = Buffer.from(expected, 'utf-8');

    // Ensure buffers are the same length before comparison
    if (providedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
  }

  /**
   * Validate webhook payload structure
   * 
   * @param payload - Webhook payload
   * @returns Whether payload is valid
   */
  validateWebhookPayload(payload: Record<string, unknown>): boolean {
    // Required fields
    const requiredFields = ['webhook_type', 'webhook_code', 'item_id'];
    
    for (const field of requiredFields) {
      if (!payload[field]) {
        this.logger.warn('Plaid webhook payload missing required field', {
          field
        });
        return false;
      }
    }

    return true;
  }
}

/**
 * Factory function to create a webhook validator
 * 
 * @param webhookSecret - Plaid webhook secret
 * @returns Webhook validator instance
 */
export function createWebhookValidator(webhookSecret: string): PlaidWebhookValidator {
  return new PlaidWebhookValidator(webhookSecret);
}
