/**
 * Casper Google Integration - Error Handler
 * 
 * Comprehensive error handling for Google API errors including
 * error classification, retry logic, and user-friendly messages.
 * 
 * @module @casper/integrations/google/utils/error-handler
 */

import { GoogleApiError, GoogleApiErrorClass, GoogleApiErrorType } from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Error response from Google API
 */
interface GoogleErrorResponse {
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<Record<string, unknown>>;
    errors?: Array<{
      domain?: string;
      reason?: string;
      message?: string;
      location?: string;
      locationType?: string;
    }>;
  };
}

/**
 * Error context for handling
 */
export interface ErrorContext {
  /** HTTP status code */
  statusCode?: number;
  /** Retry-After header value */
  retryAfter?: number;
  /** Request ID for tracing */
  requestId?: string;
  /** Original error */
  cause?: Error;
}

/**
 * Map Google API error reasons to our error types
 */
const ERROR_REASON_MAP: Record<string, GoogleApiErrorType> = {
  // Authentication errors
  'authError': GoogleApiErrorType.AUTH_ERROR,
  'unauthenticated': GoogleApiErrorType.AUTH_ERROR,
  'invalidCredentials': GoogleApiErrorType.AUTH_ERROR,
  
  // Authorization errors
  'forbidden': GoogleApiErrorType.PERMISSION_ERROR,
  'insufficientPermissions': GoogleApiErrorType.PERMISSION_ERROR,
  'authorizationRequired': GoogleApiErrorType.PERMISSION_ERROR,
  
  // Rate limiting
  'rateLimitExceeded': GoogleApiErrorType.RATE_LIMIT_EXCEEDED,
  'userRateLimitExceeded': GoogleApiErrorType.RATE_LIMIT_EXCEEDED,
  
  // Quota
  'quotaExceeded': GoogleApiErrorType.QUOTA_EXCEEDED,
  'dailyLimitExceeded': GoogleApiErrorType.QUOTA_EXCEEDED,
  
  // Not found
  'notFound': GoogleApiErrorType.NOT_FOUND,
  
  // Invalid request
  'invalidArgument': GoogleApiErrorType.INVALID_REQUEST,
  'failedPrecondition': GoogleApiErrorType.INVALID_REQUEST,
  'badRequest': GoogleApiErrorType.INVALID_REQUEST,
  
  // Server errors
  'internalError': GoogleApiErrorType.SERVER_ERROR,
  'internal': GoogleApiErrorType.SERVER_ERROR,
  'backendError': GoogleApiErrorType.SERVER_ERROR,
  
  // Service unavailable
  'unavailable': GoogleApiErrorType.SERVICE_UNAVAILABLE,
  'serviceUnavailable': GoogleApiErrorType.SERVICE_UNAVAILABLE,
  
  // Token errors
  'invalidGrant': GoogleApiErrorType.TOKEN_EXPIRED,
  'invalidToken': GoogleApiErrorType.TOKEN_EXPIRED,
  'tokenExpired': GoogleApiErrorType.TOKEN_EXPIRED
};

/**
 * Map HTTP status codes to error types
 */
const STATUS_CODE_MAP: Record<number, GoogleApiErrorType> = {
  400: GoogleApiErrorType.INVALID_REQUEST,
  401: GoogleApiErrorType.AUTH_ERROR,
  403: GoogleApiErrorType.PERMISSION_ERROR,
  404: GoogleApiErrorType.NOT_FOUND,
  429: GoogleApiErrorType.RATE_LIMIT_EXCEEDED,
  500: GoogleApiErrorType.SERVER_ERROR,
  502: GoogleApiErrorType.SERVER_ERROR,
  503: GoogleApiErrorType.SERVICE_UNAVAILABLE,
  504: GoogleApiErrorType.SERVICE_UNAVAILABLE
};

/**
 * User-friendly error messages
 */
const USER_FRIENDLY_MESSAGES: Record<GoogleApiErrorType, string> = {
  [GoogleApiErrorType.AUTH_ERROR]: 'Authentication failed. Please reconnect your Google account.',
  [GoogleApiErrorType.PERMISSION_ERROR]: 'Permission denied. Please check your account settings.',
  [GoogleApiErrorType.RATE_LIMIT_EXCEEDED]: 'Too many requests. Please try again in a moment.',
  [GoogleApiErrorType.QUOTA_EXCEEDED]: 'Service quota exceeded. Please try again later.',
  [GoogleApiErrorType.NOT_FOUND]: 'The requested resource was not found.',
  [GoogleApiErrorType.INVALID_REQUEST]: 'Invalid request. Please check your input and try again.',
  [GoogleApiErrorType.SERVER_ERROR]: 'Google service error. Please try again later.',
  [GoogleApiErrorType.NETWORK_ERROR]: 'Network error. Please check your connection and try again.',
  [GoogleApiErrorType.TOKEN_EXPIRED]: 'Session expired. Please reconnect your Google account.',
  [GoogleApiErrorType.INVALID_STATE]: 'Invalid request state. Please start the process again.',
  [GoogleApiErrorType.AUTHORIZATION_DENIED]: 'Authorization was denied. You can grant permissions later.',
  [GoogleApiErrorType.SERVICE_UNAVAILABLE]: 'Google service is temporarily unavailable. Please try again later.'
};

/**
 * Determine if an error is retryable
 */
export function isRetryableError(error: GoogleApiErrorClass): boolean {
  const retryableTypes = [
    GoogleApiErrorType.RATE_LIMIT_EXCEEDED,
    GoogleApiErrorType.QUOTA_EXCEEDED,
    GoogleApiErrorType.SERVER_ERROR,
    GoogleApiErrorType.SERVICE_UNAVAILABLE,
    GoogleApiErrorType.NETWORK_ERROR
  ];
  
  return retryableTypes.includes(error.type);
}

/**
 * Get recommended retry delay in milliseconds
 */
export function getRetryDelay(error: GoogleApiErrorClass, attempt: number, baseDelay: number = 1000, maxDelay: number = 60000): number {
  // Use Retry-After header if available
  if (error.retryAfter) {
    return error.retryAfter * 1000;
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
export function getUserFriendlyMessage(errorType: GoogleApiErrorType): string {
  return USER_FRIENDLY_MESSAGES[errorType] || 'An unexpected error occurred. Please try again.';
}

/**
 * Handle Google API error response
 */
export function handleGoogleError(
  errorResponse: GoogleErrorResponse | unknown,
  context: ErrorContext = {}
): GoogleApiErrorClass {
  const logger = getLogger();
  
  // Extract error details
  const error = (errorResponse as GoogleErrorResponse)?.error;
  const statusCode = context.statusCode || error?.code || 500;
  const message = error?.message || 'Unknown Google API error';
  const status = error?.status;
  
  // Determine error type
  let errorType = STATUS_CODE_MAP[statusCode] || GoogleApiErrorType.SERVER_ERROR;
  
  // Check for specific error reasons
  if (error?.errors?.[0]?.reason) {
    const reason = error.errors[0].reason;
    if (ERROR_REASON_MAP[reason]) {
      errorType = ERROR_REASON_MAP[reason];
    }
  }
  
  // Check status string
  if (status && ERROR_REASON_MAP[status]) {
    errorType = ERROR_REASON_MAP[status];
  }
  
  // Special handling for token expiry
  if (statusCode === 401 || message?.includes('invalid_grant') || message?.includes('Token has been expired')) {
    errorType = GoogleApiErrorType.TOKEN_EXPIRED;
  }
  
  // Build Google API error details
  const googleApiError: GoogleApiError = {
    code: statusCode,
    message,
    status: status || 'UNKNOWN',
    details: error?.details,
    reason: error?.errors?.[0]?.reason,
    domain: error?.errors?.[0]?.domain
  };
  
  // Create error class
  const apiError = new GoogleApiErrorClass(message, errorType, {
    statusCode,
    details: googleApiError,
    retryAfter: context.retryAfter,
    requestId: context.requestId,
    cause: context.cause
  });
  
  // Log error
  if (errorType === GoogleApiErrorType.SERVER_ERROR || errorType === GoogleApiErrorType.SERVICE_UNAVAILABLE) {
    logger.error('Google API server error', {
      errorType,
      statusCode,
      message,
      requestId: context.requestId
    });
  }
  
  return apiError;
}

/**
 * Create a Google API error from scratch
 */
export function createGoogleError(
  type: GoogleApiErrorType,
  message: string,
  options?: {
    statusCode?: number;
    retryAfter?: number;
    requestId?: string;
    cause?: Error;
  }
): GoogleApiErrorClass {
  return new GoogleApiErrorClass(message, type, options);
}

/**
 * Check if error is authentication related
 */
export function isAuthError(error: unknown): boolean {
  if (error instanceof GoogleApiErrorClass) {
    return error.type === GoogleApiErrorType.AUTH_ERROR || 
           error.type === GoogleApiErrorType.TOKEN_EXPIRED ||
           error.type === GoogleApiErrorType.AUTHORIZATION_DENIED;
  }
  return false;
}

/**
 * Check if error is rate limit related
 */
export function isRateLimitError(error: unknown): boolean {
  if (error instanceof GoogleApiErrorClass) {
    return error.type === GoogleApiErrorType.RATE_LIMIT_EXCEEDED || 
           error.type === GoogleApiErrorType.QUOTA_EXCEEDED;
  }
  return false;
}

/**
 * Check if error is a server error
 */
export function isServerError(error: unknown): boolean {
  if (error instanceof GoogleApiErrorClass) {
    return error.type === GoogleApiErrorType.SERVER_ERROR || 
           error.type === GoogleApiErrorType.SERVICE_UNAVAILABLE;
  }
  return false;
}
