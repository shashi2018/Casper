/**
 * Casper Plaid Integration - Error Handler
 * 
 * Comprehensive error handling for Plaid API errors including
 * error classification, retry logic, and user-friendly messages.
 * 
 * @module @casper/integrations/plaid/utils/error-handler
 */

import { PlaidApiErrorClass, PlaidErrorType } from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Error context for handling
 */
export interface PlaidErrorContext {
  /** HTTP status code */
  statusCode?: number;
  /** Retry-After header value */
  retryAfter?: number;
  /** Request ID for tracing */
  requestId?: string;
  /** Original error */
  cause?: Error;
  /** Item ID */
  itemId?: string;
  /** User ID */
  userId?: string;
}

/**
 * Map Plaid error types to our error types
 */
const PLAID_ERROR_TYPE_MAP: Record<string, PlaidErrorType> = {
  // Authentication errors
  'ITEM_ERROR': PlaidErrorType.ITEM_ERROR,
  'INVALID_REQUEST': PlaidErrorType.INVALID_REQUEST,
  'INVALID_INPUT': PlaidErrorType.INVALID_INPUT,
  'API_ERROR': PlaidErrorType.API_ERROR,
  'RATE_LIMIT_EXCEEDED': PlaidErrorType.RATE_LIMIT_EXCEEDED,
  'RECAPTCHA_ERROR': PlaidErrorType.RECAPTCHA_ERROR,
  'OAUTH_ERROR': PlaidErrorType.OAUTH_ERROR,
  'ASSET_REPORT_ERROR': PlaidErrorType.ASSET_REPORT_ERROR,
  'BANK_TRANSFER_ERROR': PlaidErrorType.BANK_TRANSFER_ERROR,
  'PAYMENT_INITIATION_ERROR': PlaidErrorType.PAYMENT_INITIATION_ERROR,
  'PROCESSOR_ERROR': PlaidErrorType.PROCESSOR_ERROR,
  'SANDBOX_ERROR': PlaidErrorType.SANDBOX_ERROR,
  'TRANSFER_ERROR': PlaidErrorType.TRANSFER_ERROR,
  'ACCOUNT_SELECTION_ERROR': PlaidErrorType.ACCOUNT_SELECTION_ERROR,
  'NO_ACCOUNT_SELECTED': PlaidErrorType.NO_ACCOUNT_SELECTED,
  'NO_ACCOUNT_MATCHED_FILTER': PlaidErrorType.NO_ACCOUNT_MATCHED_FILTER,
  'NO_LINKED_ACCOUNTS': PlaidErrorType.NO_LINKED_ACCOUNTS,
  'USER_IN_EXIT_FLOW': PlaidErrorType.USER_IN_EXIT_FLOW,
  'USER_EXITED': PlaidErrorType.USER_EXITED,
  'INSTITUTION_NOT_AVAILABLE': PlaidErrorType.INSTITUTION_NOT_AVAILABLE,
  'INSTITUTION_NOT_RESPONDING': PlaidErrorType.INSTITUTION_NOT_RESPONDING,
  'INSTITUTION_CREDENTIALS_CHANGED': PlaidErrorType.INSTITUTION_CREDENTIALS_CHANGED,
  'INSTITUTION_NOT_SUPPORTED': PlaidErrorType.INSTITUTION_NOT_SUPPORTED,
  'INSTITUTION_SERVICES_UNAVAILABLE': PlaidErrorType.INSTITUTION_SERVICES_UNAVAILABLE,
  'INSTITUTION_UNDER_MAINTENANCE': PlaidErrorType.INSTITUTION_UNDER_MAINTENANCE,
  'ACCOUNT_LOCKED': PlaidErrorType.ACCOUNT_LOCKED,
  'ACCOUNT_NOT_SUPPORTED': PlaidErrorType.ACCOUNT_NOT_SUPPORTED,
  'MFA_NOT_SUPPORTED': PlaidErrorType.MFA_NOT_SUPPORTED,
  'PRODUCT_NOT_READY': PlaidErrorType.PRODUCT_NOT_READY,
  'PRODUCT_NOT_SUPPORTED': PlaidErrorType.PRODUCT_NOT_SUPPORTED,
  'RECAPTCHA_REQUIRED': PlaidErrorType.RECAPTCHA_REQUIRED,
  'UNEXPECTED_ERROR': PlaidErrorType.UNEXPECTED_ERROR,
  'NO_ERROR': PlaidErrorType.NO_ERROR
};

/**
 * Map HTTP status codes to error types
 */
const PLAID_STATUS_CODE_MAP: Record<number, PlaidErrorType> = {
  400: PlaidErrorType.INVALID_REQUEST,
  401: PlaidErrorType.INVALID_INPUT,
  403: PlaidErrorType.INVALID_INPUT,
  404: PlaidErrorType.INVALID_REQUEST,
  422: PlaidErrorType.INVALID_INPUT,
  429: PlaidErrorType.RATE_LIMIT_EXCEEDED,
  500: PlaidErrorType.API_ERROR,
  502: PlaidErrorType.API_ERROR,
  503: PlaidErrorType.API_ERROR,
  504: PlaidErrorType.API_ERROR
};

/**
 * User-friendly error messages
 */
const PLAID_USER_FRIENDLY_MESSAGES: Record<PlaidErrorType, string> = {
  [PlaidErrorType.ITEM_ERROR]: 'There was an issue with your bank connection. Please reconnect your account.',
  [PlaidErrorType.INVALID_REQUEST]: 'Invalid request. Please check your input and try again.',
  [PlaidErrorType.INVALID_INPUT]: 'Invalid credentials or input. Please check and try again.',
  [PlaidErrorType.API_ERROR]: 'Bank service error. Please try again later.',
  [PlaidErrorType.RATE_LIMIT_EXCEEDED]: 'Too many requests. Please wait a moment and try again.',
  [PlaidErrorType.RECAPTCHA_ERROR]: 'Verification required. Please try again.',
  [PlaidErrorType.OAUTH_ERROR]: 'Authentication error. Please reconnect your bank account.',
  [PlaidErrorType.ASSET_REPORT_ERROR]: 'Asset report generation failed. Please try again.',
  [PlaidErrorType.BANK_TRANSFER_ERROR]: 'Bank transfer failed. Please try again.',
  [PlaidErrorType.PAYMENT_INITIATION_ERROR]: 'Payment initiation failed. Please try again.',
  [PlaidErrorType.PROCESSOR_ERROR]: 'Payment processor error. Please try again later.',
  [PlaidErrorType.SANDBOX_ERROR]: 'Sandbox error. Please try again.',
  [PlaidErrorType.TRANSFER_ERROR]: 'Transfer error. Please try again.',
  [PlaidErrorType.ACCOUNT_SELECTION_ERROR]: 'Account selection error. Please select a valid account.',
  [PlaidErrorType.NO_ACCOUNT_SELECTED]: 'No account selected. Please select an account.',
  [PlaidErrorType.NO_ACCOUNT_MATCHED_FILTER]: 'No accounts match your filter criteria.',
  [PlaidErrorType.NO_LINKED_ACCOUNTS]: 'No bank accounts linked. Please link a bank account.',
  [PlaidErrorType.USER_IN_EXIT_FLOW]: 'Bank connection cancelled.',
  [PlaidErrorType.USER_EXITED]: 'Bank connection cancelled.',
  [PlaidErrorType.INSTITUTION_NOT_AVAILABLE]: 'Your bank is temporarily unavailable. Please try again later.',
  [PlaidErrorType.INSTITUTION_NOT_RESPONDING]: 'Your bank is not responding. Please try again later.',
  [PlaidErrorType.INSTITUTION_CREDENTIALS_CHANGED]: 'Your bank credentials have changed. Please update them.',
  [PlaidErrorType.INSTITUTION_NOT_SUPPORTED]: 'Your bank is not currently supported.',
  [PlaidErrorType.INSTITUTION_SERVICES_UNAVAILABLE]: 'Bank services are temporarily unavailable.',
  [PlaidErrorType.INSTITUTION_UNDER_MAINTENANCE]: 'Your bank is under maintenance. Please try again later.',
  [PlaidErrorType.ACCOUNT_LOCKED]: 'Your bank account is locked. Please contact your bank.',
  [PlaidErrorType.ACCOUNT_NOT_SUPPORTED]: 'This account type is not supported.',
  [PlaidErrorType.MFA_NOT_SUPPORTED]: 'Multi-factor authentication is not supported for this bank.',
  [PlaidErrorType.PRODUCT_NOT_READY]: 'The requested service is not ready yet. Please try again later.',
  [PlaidErrorType.PRODUCT_NOT_SUPPORTED]: 'The requested service is not supported for this account.',
  [PlaidErrorType.RECAPTCHA_REQUIRED]: 'Verification required. Please try again.',
  [PlaidErrorType.UNEXPECTED_ERROR]: 'An unexpected error occurred. Please try again.',
  [PlaidErrorType.NO_ERROR]: 'No error'
};

/**
 * Determine if an error is retryable
 */
export function isPlaidRetryableError(error: PlaidApiErrorClass): boolean {
  return error.retryable;
}

/**
 * Get recommended retry delay in milliseconds
 */
export function getPlaidRetryDelay(
  error: PlaidApiErrorClass, 
  attempt: number, 
  baseDelay: number = 1000, 
  maxDelay: number = 60000
): number {
  // Use Retry-After header if available
  if (error.statusCode === 429) {
    // For rate limiting, use longer base delay
    baseDelay = 5000;
  }
  
  // Exponential backoff with jitter
  const exponentialDelay = baseDelay * Math.pow(2, attempt);
  const jitter = Math.random() * 0.1 * exponentialDelay; // 10% jitter
  const delay = Math.min(exponentialDelay + jitter, maxDelay);
  
  return Math.round(delay);
}

/**
 * Get user-friendly error message
 */
export function getPlaidUserFriendlyMessage(errorType: PlaidErrorType): string {
  return PLAID_USER_FRIENDLY_MESSAGES[errorType] || 'An unexpected error occurred. Please try again.';
}

/**
 * Handle Plaid API error response
 */
export function handlePlaidError(
  errorResponse: Record<string, unknown> | unknown,
  context: PlaidErrorContext = {}
): PlaidApiErrorClass {
  const logger = getLogger();
  
  // Extract error details
  const error = errorResponse as Record<string, unknown>;
  const statusCode = context.statusCode || (error?.['status'] as number) || 500;
  const message = (error?.['error_message'] as string) || 'Unknown Plaid API error';
  const errorType = (error?.['error_type'] as string) || 'API_ERROR';
  const errorCode = (error?.['error_code'] as string) || 'PLAID_ERROR';
  const requestId = (error?.['request_id'] as string) || context.requestId || 'unknown';
  const displayMessage = error?.['display_message'] as string | undefined;
  const suggestedAction = error?.['suggested_action'] as string | undefined;
  
  // Create error class
  const apiError = new PlaidApiErrorClass(message, errorType, errorCode, requestId, {
    displayMessage,
    suggestedAction,
    statusCode,
    cause: context.cause
  });
  
  // Log error
  if (errorType === 'API_ERROR' || statusCode >= 500) {
    logger.error('Plaid API server error', {
      errorType,
      errorCode,
      statusCode,
      message,
      requestId,
      itemId: context.itemId
    });
  }
  
  return apiError;
}

/**
 * Create a Plaid API error from scratch
 */
export function createPlaidError(
  type: PlaidErrorType,
  message: string,
  options?: {
    statusCode?: number;
    retryAfter?: number;
    requestId?: string;
    cause?: Error;
  }
): PlaidApiErrorClass {
  return new PlaidApiErrorClass(
    message,
    type,
    type,
    options?.requestId || 'unknown',
    {
      statusCode: options?.statusCode,
      cause: options?.cause
    }
  );
}

/**
 * Check if error is authentication related
 */
export function isPlaidAuthError(error: unknown): boolean {
  if (error instanceof PlaidApiErrorClass) {
    return error.errorType === 'ITEM_ERROR' || 
           error.errorCode === 'ITEM_LOGIN_REQUIRED' ||
           error.errorType === 'INVALID_INPUT';
  }
  return false;
}

/**
 * Check if error is rate limit related
 */
export function isPlaidRateLimitError(error: unknown): boolean {
  if (error instanceof PlaidApiErrorClass) {
    return error.errorType === 'RATE_LIMIT_EXCEEDED' || 
           error.statusCode === 429;
  }
  return false;
}

/**
 * Check if error is a server error
 */
export function isPlaidServerError(error: unknown): boolean {
  if (error instanceof PlaidApiErrorClass) {
    return error.errorType === 'API_ERROR' ||
           (error.statusCode !== undefined && error.statusCode >= 500);
  }
  return false;
}

/**
 * Check if error is institution related
 */
export function isPlaidInstitutionError(error: unknown): boolean {
  if (error instanceof PlaidApiErrorClass) {
    return error.errorCode?.startsWith('INSTITUTION_') || false;
  }
  return false;
}
