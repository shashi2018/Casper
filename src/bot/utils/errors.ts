/**
 * Casper Telegram Bot - Error Handling Utilities
 * 
 * Comprehensive error handling classes and utilities for the bot framework.
 * 
 * @module @casper/bot/utils/errors
 */

import { ErrorContext } from '../types/telegram';

/**
 * Bot error types for categorization
 */
export enum BotErrorType {
  /** Webhook validation failed */
  WEBHOOK_VALIDATION = 'WEBHOOK_VALIDATION',
  /** Message processing failed */
  MESSAGE_PROCESSING = 'MESSAGE_PROCESSING',
  /** Command handler failed */
  COMMAND_HANDLER = 'COMMAND_HANDLER',
  /** Session management error */
  SESSION_ERROR = 'SESSION_ERROR',
  /** Database operation failed */
  DATABASE_ERROR = 'DATABASE_ERROR',
  /** Rate limit exceeded */
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  /** External API call failed */
  EXTERNAL_API_ERROR = 'EXTERNAL_API_ERROR',
  /** Configuration error */
  CONFIGURATION_ERROR = 'CONFIGURATION_ERROR',
  /** Unknown error */
  UNKNOWN = 'UNKNOWN'
}

/**
 * Custom error class for bot operations
 */
export class BotError extends Error {
  /** Error type for categorization */
  public readonly type: BotErrorType;
  /** Whether this error is retryable */
  public readonly retryable: boolean;
  /** HTTP status code if applicable */
  public readonly statusCode?: number;
  /** Additional error context */
  public readonly context?: Record<string, unknown>;
  /** Original error if wrapping */
  public readonly cause?: Error;

  constructor(
    message: string,
    type: BotErrorType,
    options: {
      retryable?: boolean;
      statusCode?: number;
      context?: Record<string, unknown>;
      cause?: Error;
    } = {}
  ) {
    super(message);
    this.name = 'BotError';
    this.type = type;
    this.retryable = options.retryable ?? false;
    this.statusCode = options.statusCode;
    this.context = options.context;
    this.cause = options.cause;

    // Maintains proper stack trace
    if (typeof (Error as any).captureStackTrace === 'function') {
      (Error as any).captureStackTrace(this, BotError);
    }
  }

  /**
   * Convert error to context for logging
   */
  toErrorContext(): ErrorContext {
    return {
      type: this.type.toLowerCase() as ErrorContext['type'],
      message: this.message,
      stack: this.stack,
      context: this.context
    };
  }

  /**
   * Create a webhook validation error
   */
  static webhookValidation(message: string, context?: Record<string, unknown>): BotError {
    return new BotError(message, BotErrorType.WEBHOOK_VALIDATION, {
      statusCode: 400,
      context
    });
  }

  /**
   * Create a command handler error
   */
  static commandHandler(message: string, cause?: Error, context?: Record<string, unknown>): BotError {
    return new BotError(message, BotErrorType.COMMAND_HANDLER, {
      retryable: true,
      context,
      cause
    });
  }

  /**
   * Create a session error
   */
  static session(message: string, context?: Record<string, unknown>): BotError {
    return new BotError(message, BotErrorType.SESSION_ERROR, {
      retryable: true,
      context
    });
  }

  /**
   * Create a database error
   */
  static database(message: string, cause?: Error, context?: Record<string, unknown>): BotError {
    return new BotError(message, BotErrorType.DATABASE_ERROR, {
      retryable: true,
      context,
      cause
    });
  }

  /**
   * Create a rate limit error
   */
  static rateLimit(message: string, retryAfter?: number): BotError {
    return new BotError(message, BotErrorType.RATE_LIMIT_EXCEEDED, {
      statusCode: 429,
      context: { retryAfter },
      retryable: true
    });
  }

  /**
   * Create a configuration error
   */
  static configuration(message: string, context?: Record<string, unknown>): BotError {
    return new BotError(message, BotErrorType.CONFIGURATION_ERROR, {
      context
    });
  }
}

/**
 * Error handler middleware function type
 */
export type ErrorHandler = (error: Error, context?: ErrorContext) => Promise<void>;

/**
 * Create a default error handler
 */
export function createErrorHandler(onError?: (error: BotError) => void): ErrorHandler {
  return async (error: Error, context?: ErrorContext): Promise<void> => {
    const botError = error instanceof BotError ? error : new BotError(
      error.message,
      BotErrorType.UNKNOWN,
      { cause: error }
    );

    // Log the error
    process.stderr.write(`[BotError] ${botError.type}: ${botError.message}\n`);

    // Call custom error handler if provided
    if (onError) {
      onError(botError);
    }
  };
}

/**
 * Wrap an async function with error handling
 */
export async function withErrorHandling<T>(
  fn: () => Promise<T>,
  errorHandler: ErrorHandler,
  context?: ErrorContext
): Promise<T | null> {
  try {
    return await fn();
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    await errorHandler(err, context);
    return null;
  }
}

/**
 * Create a safe async function that returns [error, result] tuple
 */
export async function safeAsync<T>(
  fn: () => Promise<T>
): Promise<[Error | null, T | null]> {
  try {
    const result = await fn();
    return [null, result];
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    return [err, null];
  }
}

export default {
  BotError,
  BotErrorType,
  createErrorHandler,
  withErrorHandling,
  safeAsync
};
