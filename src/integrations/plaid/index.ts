/**
 * Casper Plaid Integration - Main Entry Point
 * 
 * Re-exports all Plaid integration utilities for convenient imports.
 * 
 * @module @casper/integrations/plaid
 * 
 * @example
 * ```typescript
 * import { 
 *   PlaidAccountService, 
 *   PlaidTransactionService, 
 *   PlaidBalanceService,
 *   PlaidTokenManager,
 *   PlaidClient,
 *   createPlaidIntegration
 * } from '@casper/integrations/plaid';
 * 
 * // Initialize services
 * const plaidClient = createPlaidClient(config, secret);
 * const tokenManager = await createTokenManager(config, db, encryptionService, plaidClient);
 * const accountService = new PlaidAccountService(plaidClient, tokenManager, encryptionService, db);
 * const transactionService = new PlaidTransactionService(plaidClient, tokenManager, encryptionService, db);
 * const balanceService = new PlaidBalanceService(plaidClient, tokenManager, encryptionService, db);
 * ```
 */

// Types
export {
  PlaidEnvironment,
  PlaidProduct,
  PlaidAccountType,
  PlaidDepositorySubtype,
  PlaidCreditSubtype,
  PlaidLoanSubtype,
  PlaidInvestmentSubtype,
  PlaidTransactionType,
  PlaidPersonalFinanceCategory,
  PlaidCounterparty,
  PlaidTransactionLocation,
  PlaidPaymentMetadata,
  PlaidTransaction,
  PlaidAccountBalance,
  PlaidAccount,
  PlaidInstitution,
  PlaidLinkTokenConfig,
  PlaidLinkTokenResponse,
  PlaidPublicTokenResponse,
  StoredPlaidToken,
  PlaidItemError,
  PlaidWebhookEventType,
  PlaidWebhookCode,
  PlaidWebhookPayload,
  PlaidTransactionSyncResponse,
  PlaidAccountsResponse,
  PlaidBalanceResponse,
  PlaidApiError,
  PlaidErrorType,
  PlaidApiErrorClass,
  PlaidIntegrationConfig,
  PlaidLinkSessionResult,
  PlaidAccountSyncResult,
  PlaidTransactionSyncResult,
  PlaidBalanceSyncResult,
  PlaidWebhookProcessingResult,
  PlaidApiResponse,
  PlaidRateLimiterConfig,
  DEFAULT_PLAID_RATE_LIMITER_CONFIG
} from './types';

// Configuration
export {
  PlaidEnvVars,
  buildPlaidConfig,
  validatePlaidConfig,
  getPlaidBaseUrl,
  getPlaidLinkUrl,
  getWebhookUrl,
  getRateLimiterConfig,
  getPlaidConfig,
  resetPlaidConfig,
  setPlaidConfig
} from './config';

// Client
export {
  PlaidClient,
  createPlaidClient
} from './client/plaid-client';

export {
  PlaidTokenManager,
  TokenStorage,
  TokenEncryptionService,
  TokenManagerConfig,
  createFirestoreTokenStorage,
  createTokenEncryptionAdapter,
  createTokenManager
} from './client/token-manager';

// Services
export {
  PlaidAccountService,
  StoredPlaidAccount
} from './services/account-service';

export {
  PlaidTransactionService,
  StoredPlaidTransaction,
  TransactionQueryOptions
} from './services/transaction-service';

export {
  PlaidBalanceService,
  PlaidBalanceSnapshot,
  BalanceChangeAlert,
  BalanceThresholdConfig
} from './services/balance-service';

// Webhooks
export {
  PlaidWebhookValidator,
  WebhookValidationResult,
  createWebhookValidator
} from './webhooks/validator';

export {
  PlaidWebhookProcessor,
  WebhookEventHandler,
  WebhookEventContext
} from './webhooks/processor';

export {
  PlaidWebhookHandler,
  WebhookHandlerOptions,
  WebhookHandlerResult,
  createWebhookHandler
} from './webhooks/handler';

// Utilities
export {
  generateDeduplicationKey,
  generateFuzzyMatchKey,
  isDuplicateTransaction,
  deduplicateTransactions,
  isPendingTransaction,
  isPostedTransaction,
  mergePendingAndPosted,
  getTransactionHash,
  buildExistingTransactionIds
} from './utils/deduplication';

export {
  PlaidEncryptionContext,
  EncryptedFinancialData,
  encryptAccountData,
  decryptAccountData,
  encryptTransactionData,
  decryptTransactionData,
  encryptBalanceData,
  decryptBalanceData,
  encryptAccessToken,
  decryptAccessToken,
  encryptWithEnvelope,
  createSerializedEnvelope,
  parseAndDecryptEnvelope
} from './utils/encryption';

export {
  PlaidErrorContext,
  isPlaidRetryableError,
  getPlaidRetryDelay,
  getPlaidUserFriendlyMessage,
  handlePlaidError,
  createPlaidError,
  isPlaidAuthError,
  isPlaidRateLimitError,
  isPlaidServerError,
  isPlaidInstitutionError
} from './utils/error-handler';
