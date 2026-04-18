/**
 * Casper Plaid Integration - API Client Wrapper
 * 
 * Plaid API client wrapper with encryption, retry logic, and error handling.
 * Uses the official Plaid SDK when available, with fallback for type safety.
 * 
 * @module @casper/integrations/plaid/client/plaid-client
 */

import { 
  PlaidIntegrationConfig, 
  PlaidApiErrorClass,
  PlaidRateLimiterConfig,
  DEFAULT_PLAID_RATE_LIMITER_CONFIG
} from '../types';
import { getPlaidBaseUrl } from '../config';
import { getLogger } from '../../../bot/utils/logger';

// Plaid SDK types (imported dynamically when available)
type PlaidConfiguration = any;
type PlaidApiClient = any;
type PlaidApiErrorType = any;

// Shim for require() when @types/node is not available
declare function require(module: string): any;

/**
 * Request retry configuration
 */
interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  jitterFactor: number;
}

/**
 * Default retry configuration
 */
const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 5,
  baseDelayMs: 1000,
  maxDelayMs: 60000,
  jitterFactor: 0.1
};

/**
 * Plaid API client wrapper
 * 
 * Provides a wrapper around the official Plaid SDK with:
 * - Automatic retry with exponential backoff
 * - Rate limiting compliance
 * - Error handling and classification
 * - Request/response logging
 */
export class PlaidClient {
  private readonly config: PlaidIntegrationConfig;
  private readonly client: PlaidApiClient | null;
  private readonly retryConfig: RetryConfig;
  private readonly rateLimiterConfig: PlaidRateLimiterConfig;
  private requestCount: number = 0;
  private lastRequestTime: number = 0;
  private logger: ReturnType<typeof getLogger>;
  private secret: string;

  /**
   * Create a new Plaid API client
   * 
   * @param config - Plaid integration configuration
   * @param secret - Decrypted Plaid secret
   * @param retryConfig - Optional retry configuration
   * @param rateLimiterConfig - Optional rate limiter configuration
   */
  constructor(
    config: PlaidIntegrationConfig,
    secret: string,
    retryConfig?: Partial<RetryConfig>,
    rateLimiterConfig?: Partial<PlaidRateLimiterConfig>
  ) {
    this.config = config;
    this.secret = secret;
    this.logger = getLogger();
    
    this.retryConfig = { ...DEFAULT_RETRY_CONFIG, ...retryConfig };
    this.rateLimiterConfig = { ...DEFAULT_PLAID_RATE_LIMITER_CONFIG, ...rateLimiterConfig };

    // Initialize Plaid client if SDK is available
    this.client = this.initializePlaidClient();
    
    this.logger.info('Plaid API client created', {
      environment: config.environment,
      clientId: config.clientId.substring(0, 8) + '...'
    });
  }

  /**
   * Initialize the Plaid API client
   */
  private initializePlaidClient(): PlaidApiClient | null {
    try {
      // Dynamic import to handle cases where plaid SDK is not installed
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const plaid = require('plaid');
      
      if (!plaid || !plaid.Configuration || !plaid.PlaidApi) {
        this.logger.warn('Plaid SDK not fully available, using mock client');
        return null;
      }

      const plaidConfig = new plaid.Configuration({
        basePath: getPlaidBaseUrl(this.config.environment),
        baseOptions: {
          headers: {
            'PLAID-CLIENT-ID': this.config.clientId,
            'PLAID-SECRET': this.secret,
            'Content-Type': 'application/json'
          }
        }
      });

      return new plaid.PlaidApi(plaidConfig);
    } catch (error) {
      this.logger.warn('Plaid SDK not available, using mock client', {
        error: (error as Error).message
      });
      return null;
    }
  }

  /**
   * Get the underlying Plaid API client for direct access
   */
  getClient(): PlaidApiClient | null {
    return this.client;
  }

  /**
   * Update the secret (for token rotation)
   */
  updateSecret(secret: string): void {
    this.secret = secret;
    // Reinitialize client with new secret
    (this as any).client = this.initializePlaidClient();
  }

  /**
   * Execute a Plaid API request with retry logic
   * 
   * @param operation - Function that executes the API call
   * @param operationName - Name of the operation for logging
   * @param retryConfig - Optional override retry configuration
   * @returns The API response
   */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    operationName: string,
    retryConfig?: Partial<RetryConfig>
  ): Promise<T> {
    const config = { ...this.retryConfig, ...retryConfig };
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
      try {
        // Apply rate limiting
        await this.applyRateLimiting();

        // Execute the operation
        const result = await operation();
        
        if (attempt > 0) {
          this.logger.info(`Plaid API ${operationName} succeeded after ${attempt} retries`);
        }
        
        return result;
      } catch (error) {
        lastError = error as Error;
        
        // Check if error is retryable
        if (!this.isRetryableError(error)) {
          throw this.wrapPlaidError(error, operationName);
        }

        // Check if we have retries left
        if (attempt >= config.maxRetries) {
          this.logger.error(`Plaid API ${operationName} failed after ${config.maxRetries} retries`, {
            error: (error as Error).message
          });
          throw this.wrapPlaidError(error, operationName);
        }

        // Calculate delay with exponential backoff and jitter
        const delay = this.calculateBackoffDelay(attempt, config);
        
        this.logger.warn(`Plaid API ${operationName} failed, retrying in ${delay}ms (attempt ${attempt + 1}/${config.maxRetries})`, {
          error: (error as Error).message,
          attempt: attempt + 1,
          maxRetries: config.maxRetries
        });

        // Wait before retrying
        await this.sleep(delay);
      }
    }

    throw this.wrapPlaidError(lastError, operationName);
  }

  /**
   * Apply rate limiting before making a request
   */
  private async applyRateLimiting(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    // Check requests per second limit
    const minIntervalMs = 1000 / this.rateLimiterConfig.maxRequestsPerSecond;
    if (timeSinceLastRequest < minIntervalMs) {
      const waitTime = minIntervalMs - timeSinceLastRequest;
      await this.sleep(waitTime);
    }
    
    this.lastRequestTime = Date.now();
    this.requestCount++;
  }

  /**
   * Check if an error is retryable
   */
  private isRetryableError(error: unknown): boolean {
    const err = error as Record<string, unknown>;
    
    // Check for Plaid API error with status code
    if (err && typeof err === 'object') {
      const status = err['status'] as number | undefined;
      if (status) {
        const retryableStatus = [429, 500, 502, 503, 504];
        if (retryableStatus.includes(status)) {
          return true;
        }
      }
      
      // Check for error type
      const errorType = err['error_type'] as string | undefined;
      if (errorType) {
        const retryableTypes = ['API_ERROR', 'RATE_LIMIT_EXCEEDED', 'ITEM_ERROR'];
        if (retryableTypes.includes(errorType)) {
          return true;
        }
      }
      
      // Check for retryable error codes
      const errorCode = err['error_code'] as string | undefined;
      if (errorCode) {
        const retryableCodes = [
          'ITEM_LOGIN_REQUIRED',
          'INSTITUTION_DOWN',
          'INSTITUTION_NOT_AVAILABLE',
          'PLAID_ERROR',
          'RATE_LIMIT_EXCEEDED',
          'TRANSACTIONS_SYNC_UNAVAILABLE'
        ];
        if (retryableCodes.includes(errorCode)) {
          return true;
        }
      }
    }
    
    // Network errors are retryable
    if (error instanceof Error) {
      const message = error.message;
      if (message.includes('ECONNREFUSED') || 
          message.includes('ETIMEDOUT') || 
          message.includes('ECONNRESET') ||
          message.includes('ENOTFOUND')) {
        return true;
      }
    }
    
    return false;
  }

  /**
   * Calculate backoff delay with exponential backoff and jitter
   */
  private calculateBackoffDelay(attempt: number, config: RetryConfig): number {
    const exponentialDelay = config.baseDelayMs * Math.pow(2, attempt);
    const jitter = Math.random() * config.jitterFactor * exponentialDelay;
    return Math.min(exponentialDelay + jitter, config.maxDelayMs);
  }

  /**
   * Wrap a Plaid error with our custom error class
   */
  private wrapPlaidError(error: unknown, operationName: string): PlaidApiErrorClass {
    const err = error as Record<string, unknown>;
    
    if (err && typeof err === 'object' && 'error_message' in err) {
      return new PlaidApiErrorClass(
        (err['error_message'] as string) || `Plaid API error during ${operationName}`,
        (err['error_type'] as string) || 'API_ERROR',
        (err['error_code'] as string) || 'PLAID_ERROR',
        (err['request_id'] as string) || 'unknown',
        {
          displayMessage: err['display_message'] as string | undefined,
          suggestedAction: err['suggested_action'] as string | undefined,
          statusCode: err['status'] as number | undefined,
          cause: error instanceof Error ? error : undefined
        }
      );
    }
    
    if (error instanceof PlaidApiErrorClass) {
      return error;
    }
    
    return new PlaidApiErrorClass(
      error instanceof Error ? error.message : 'Unknown Plaid API error',
      'API_ERROR',
      'UNKNOWN_ERROR',
      'unknown',
      {
        cause: error instanceof Error ? error : undefined
      }
    );
  }

  /**
   * Sleep for a specified duration
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get request statistics
   */
  getStats(): { requestCount: number; lastRequestTime: number } {
    return {
      requestCount: this.requestCount,
      lastRequestTime: this.lastRequestTime
    };
  }

  /**
   * Reset request statistics
   */
  resetStats(): void {
    this.requestCount = 0;
    this.lastRequestTime = 0;
  }

  /**
   * Close the client and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing Plaid API client');
    // Release any resources if needed
  }
}

/**
 * Factory function to create a Plaid client
 * 
 * @param config - Plaid integration configuration
 * @param secret - Decrypted Plaid secret
 * @returns Plaid client instance
 */
export function createPlaidClient(
  config: PlaidIntegrationConfig,
  secret: string
): PlaidClient {
  return new PlaidClient(config, secret);
}
