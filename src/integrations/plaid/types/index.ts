/**
 * Casper Plaid Integration - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for Plaid API integration
 * including account linking, transactions, balances, webhooks, and error handling.
 * 
 * @module @casper/integrations/plaid/types
 */

/**
 * Plaid API environments
 */
export enum PlaidEnvironment {
  /** Sandbox environment for testing */
  SANDBOX = 'sandbox',
  /** Development environment */
  DEVELOPMENT = 'development',
  /** Production environment */
  PRODUCTION = 'production'
}

/**
 * Plaid product types
 */
export enum PlaidProduct {
  /** Auth product for account and routing numbers */
  AUTH = 'auth',
  /** Transactions product for transaction history */
  TRANSACTIONS = 'transactions',
  /** Balance product for account balances */
  BALANCE = 'balance',
  /** Identity product for account holder info */
  IDENTITY = 'identity',
  /** Investments product for investment holdings */
  INVESTMENTS = 'investments',
  /** Liabilities product for loan/credit info */
  LIABILITIES = 'liabilities',
  /** Assets product for asset verification */
  ASSETS = 'assets',
  /** Income product for income verification */
  INCOME = 'income',
  /** Transfer product for ACH transfers */
  TRANSFER = 'transfer'
}

/**
 * Plaid account types
 */
export enum PlaidAccountType {
  /** Depository account (checking, savings) */
  DEPOSITORY = 'depository',
  /** Credit account (credit cards) */
  CREDIT = 'credit',
  /** Loan account */
  LOAN = 'loan',
  /** Investment account */
  INVESTMENT = 'investment',
  /** Other account type */
  OTHER = 'other'
}

/**
 * Plaid account subtypes for depository accounts
 */
export enum PlaidDepositorySubtype {
  CHECKING = 'checking',
  SAVINGS = 'savings',
  MONEY_MARKET = 'money market',
  CD = 'cd',
  OTHER = 'other depository'
}

/**
 * Plaid account subtypes for credit accounts
 */
export enum PlaidCreditSubtype {
  CREDIT_CARD = 'credit card',
  PAYPAL = 'paypal',
  OTHER = 'other credit'
}

/**
 * Plaid account subtypes for loan accounts
 */
export enum PlaidLoanSubtype {
  AUTO = 'auto',
  BUSINESS = 'business',
  COMMERCIAL = 'commercial',
  CONSTRUCTION = 'construction',
  CONSUMER = 'consumer',
  HOME_EQUITY = 'home equity',
  LOAN = 'loan',
  MORTGAGE = 'mortgage',
  OVERDRAFT = 'overdraft',
  LINE_OF_CREDIT = 'line of credit',
  STUDENT = 'student',
  STUDENT_REPAYMENT = 'student repayment',
  OTHER = 'other loan'
}

/**
 * Plaid account subtypes for investment accounts
 */
export enum PlaidInvestmentSubtype {
  BROKERAGE = 'brokerage',
  CASH_MANAGEMENT = 'cash management',
  EAP = 'eap',
  HSA = 'hsa',
  INVESTMENT_401K = '401k',
  INVESTMENT_401A = '401a',
  INVESTMENT_403B = '403b',
  INVESTMENT_457B = '457b',
  INVESTMENT_529 = '529',
  INVESTMENT_ROTH = 'roth',
  INVESTMENT_ROTH_401K = 'roth 401k',
  LISA = 'lisa',
  PENSION = 'pension',
  PROFIT_SHARING = 'profit sharing',
  REPAYMENT = 'repayment',
  RETIREMENT = 'retirement',
  OTHER = 'other investment'
}

/**
 * Plaid transaction type
 */
export enum PlaidTransactionType {
  /** Special transaction type */
  SPECIAL = 'special',
  /** Unresolved transaction */
  UNRESOLVED = 'unresolved',
  /** Place transaction */
  PLACE = 'place',
  /** Digital transaction */
  DIGITAL = 'digital',
  /** Payment or refund */
  PAYMENT = 'payment',
  /** Cash withdrawal or deposit */
  CASH = 'cash',
  /** Transfer between accounts */
  TRANSFER = 'transfer',
  /** Check transaction */
  CHECK = 'check',
  /** Fee charged by institution */
  FEE = 'fee',
  /** Interest earned or charged */
  INTEREST = 'interest',
  /** Direct deposit or payment */
  DIRECT_DEPOSIT = 'direct deposit',
  /** Dividend payment */
  DIVIDEND = 'dividend',
  /** Purchase transaction */
  PURCHASE = 'purchase',
  /** Merchant refund */
  REFUND = 'refund',
  /** Bank fee */
  BANK_FEE = 'bank fee'
}

/**
 * Plaid personal finance category
 */
export interface PlaidPersonalFinanceCategory {
  /** Primary category (e.g., 'INCOME', 'TRANSFER_IN') */
  primary: string;
  /** Detailed category (e.g., 'INCOME_DIVIDENDS', 'TRANSFER_IN_ACCOUNT_TRANSFER') */
  detailed: string;
  /** Confidence score (0-1) */
  confidence_level?: number;
}

/**
 * Plaid counterparty information
 */
export interface PlaidCounterparty {
  /** Counterparty name */
  name?: string;
  /** Counterparty type */
  type?: 'merchant' | 'financial_institution' | 'payment_app' | 'marketplace' | 'other';
  /** Counterparty logo URL */
  logo_url?: string;
  /** Counterparty website */
  website?: string;
  /** Counterparty ID */
  entity_id?: string;
  /** Confidence level */
  confidence_level?: number;
}

/**
 * Plaid location data for transaction
 */
export interface PlaidTransactionLocation {
  /** Street address */
  address?: string;
  /** City */
  city?: string;
  /** Region/state */
  region?: string;
  /** Postal code */
  postal_code?: string;
  /** Country code (ISO 3166-1 alpha-2) */
  country?: string;
  /** Latitude */
  lat?: number;
  /** Longitude */
  lon?: number;
  /** Store number */
  store_number?: string;
}

/**
 * Plaid payment metadata
 */
export interface PlaidPaymentMetadata {
  /** Payment processor */
  payment_processor?: string;
  /** Payment processor ID */
  payment_processor_id?: string;
  /** Payer name */
  payer_name?: string;
  /** By order of */
  by_order_of?: string;
  /** Reference number */
  reference_number?: string;
  /** Reason (for refunds) */
  reason?: string;
}

/**
 * Plaid transaction data
 */
export interface PlaidTransaction {
  /** Unique transaction ID from Plaid */
  transaction_id: string;
  /** Account ID */
  account_id: string;
  /** Item ID */
  item_id: string;
  /** Transaction amount (positive for debits, negative for credits) */
  amount: number;
  /** ISO 4217 currency code */
  iso_currency_code: string;
  /** Unofficial currency code */
  unofficial_currency_code?: string;
  /** Transaction type */
  transaction_type: PlaidTransactionType;
  /** Pending transaction flag */
  pending: boolean;
  /** Pending transaction ID (if applicable) */
  pending_transaction_id?: string;
  /** Personal finance category */
  personal_finance_category?: PlaidPersonalFinanceCategory;
  /** Personal finance category icon URL */
  personal_finance_category_icon_url?: string;
  /** Merchant name (legacy) */
  merchant_name?: string;
  /** Counterparty information */
  counterparties?: PlaidCounterparty[];
  /** Transaction name/description */
  name: string;
  /** Original description from institution */
  original_description?: string;
  /** Transaction date (ISO 8601) */
  date: string;
  /** Authorized date (ISO 8601) */
  authorized_date?: string;
  /** Location data */
  location?: PlaidTransactionLocation;
  /** Payment metadata */
  payment_metadata?: PlaidPaymentMetadata;
  /** Categories (legacy) */
  category: string[];
  /** Category ID (legacy) */
  category_id?: string;
  /** Account owner */
  account_owner?: string;
  /** Logo URL */
  logo_url?: string;
  /** Website */
  website?: string;
  /** Transaction ID from institution */
  transaction_code?: string;
  /** Reference number */
  reference_number?: string;
  /** Check number */
  check_number?: string;
  /** Plaid row ID for pagination */
  _id?: string;
  /** Plaid cursor for pagination */
  _cursor?: string;
}

/**
 * Plaid account balance data
 */
export interface PlaidAccountBalance {
  /** Current balance (includes pending) */
  current: number | null;
  /** Available balance (excludes pending) */
  available: number | null;
  /** Limit (for credit accounts) */
  limit: number | null;
  /** ISO 4217 currency code */
  iso_currency_code: string;
  /** Unofficial currency code */
  unofficial_currency_code?: string;
}

/**
 * Plaid account data
 */
export interface PlaidAccount {
  /** Account ID from Plaid */
  account_id: string;
  /** Item ID */
  item_id: string;
  /** Account name */
  name: string;
  /** Account type */
  type: PlaidAccountType;
  /** Account subtype */
  subtype?: string;
  /** Account balance */
  balances: PlaidAccountBalance;
  /** Mask (last 4 digits) */
  mask?: string;
  /** Official account name */
  official_name?: string;
  /** Account verification status */
  verification_status?: string;
  /** Account holder names */
  owners?: string[];
}

/**
 * Plaid institution data
 */
export interface PlaidInstitution {
  /** Institution ID */
  institution_id: string;
  /** Institution name */
  name: string;
  /** Institution URL */
  url?: string;
  /** Institution logo URL */
  logo?: string;
  /** Primary brand color */
  primary_color?: string;
  /** Country codes supported */
  country_codes?: string[];
  /** Products supported */
  products?: PlaidProduct[];
}

/**
 * Plaid link token configuration
 */
export interface PlaidLinkTokenConfig {
  /** Client name (your app name) */
  client_name: string;
  /** Language */
  language: string;
  /** Country codes */
  country_codes: string[];
  /** Products to request */
  products: PlaidProduct[];
  /** User unique ID */
  user: {
    client_user_id: string;
  };
  /** Access token for update mode */
  access_token?: string;
  /** Webhook URL */
  webhook?: string;
  /** Account filter */
  account_filters?: Record<string, unknown>;
  /** Redirect URI */
  redirect_uri?: string;
  /** Android package name */
  android_package_name?: string;
  /** Optional parameters */
  optional?: {
    /** Link customization */
    link_customization_name?: string;
    /** Institution ID to pre-select */
    institution_id?: string;
    /** OAuth redirect URI */
    oauth_redirect_uri?: string;
    /** Payment initiation ID */
    payment_initiation_id?: string;
    /** Wallet ID */
    wallet_id?: string;
    /** Loan filter */
    loan_filter?: Record<string, unknown>;
    /** Client ID for payment initiation */
    client_payment_id?: string;
  };
}

/**
 * Plaid link token response
 */
export interface PlaidLinkTokenResponse {
  /** Link token string */
  link_token: string;
  /** Token expiration timestamp */
  expiration: string;
  /** Request ID */
  request_id: string;
}

/**
 * Plaid public token exchange response
 */
export interface PlaidPublicTokenResponse {
  /** Access token */
  access_token: string;
  /** Item ID */
  item_id: string;
  /** Request ID */
  request_id: string;
}

/**
 * Stored Plaid access token (encrypted)
 */
export interface StoredPlaidToken {
  /** User ID associated with this token */
  userId: string;
  /** Plaid item ID */
  itemId: string;
  /** Encrypted access token */
  encryptedAccessToken: string;
  /** Institution ID */
  institutionId: string;
  /** Institution name */
  institutionName: string;
  /** Products enabled for this item */
  products: PlaidProduct[];
  /** Available products */
  available_products?: PlaidProduct[];
  /** Billing start date */
  billingStartDate?: Date;
  /** Consent expiration timestamp */
  consentExpirationTime?: Date;
  /** Error status (if any) */
  error?: PlaidItemError;
  /** Token creation timestamp */
  createdAt: Date;
  /** Last update timestamp */
  updatedAt: Date;
  /** Last successful sync timestamp */
  lastSyncedAt?: Date;
  /** Token version for rotation tracking */
  version: number;
  /** Webhook URL for this item */
  webhookUrl?: string;
}

/**
 * Plaid item error
 */
export interface PlaidItemError {
  /** Error type */
  error_type: string;
  /** Error code */
  error_code: string;
  /** Error message */
  error_message: string;
  /** Display message for user */
  display_message?: string;
  /** Timestamp when error occurred */
  timestamp: Date;
}

/**
 * Plaid webhook event types
 */
export enum PlaidWebhookEventType {
  /** Default update event */
  DEFAULT_UPDATE = 'DEFAULT_UPDATE',
  /** Historical update event */
  HISTORICAL_UPDATE = 'HISTORICAL_UPDATE',
  /** Initial update event */
  INITIAL_UPDATE = 'INITORIAL_UPDATE',
  /** Transactions removed event */
  TRANSACTIONS_REMOVED = 'TRANSACTIONS_REMOVED',
  /** User permission revoked event */
  USER_PERMISSION_REVOKED = 'USER_PERMISSION_REVOKED',
  /** Error event */
  ERROR = 'ERROR',
  /** New account available event */
  NEW_ACCOUNTS_AVAILABLE = 'NEW_ACCOUNTS_AVAILABLE',
  /** Webhook update acknowledged event */
  WEBHOOK_UPDATE_ACKNOWLEDGED = 'WEBHOOK_UPDATE_ACKNOWLEDGED',
  /** Pending expiration warning event */
  PENDING_EXPIRATION_WARNING = 'PENDING_EXPIRATION_WARNING',
  /** Consent expiration warning event */
  CONSENT_EXPIRATION_WARNING = 'CONSENT_EXPIRATION_WARNING',
  /** Account identity updated */
  IDENTITY = 'IDENTITY',
  /** Account number verified */
  AUTH = 'AUTH',
  /** Asset report generated */
  ASSET = 'ASSET',
  /** Income report generated */
  INCOME = 'INCOME',
  /** Transfer event */
  TRANSFER = 'TRANSFER',
  /** Payment initiation status updated */
  PAYMENT = 'PAYMENT',
  /** Holdings updated */
  HOLDINGS = 'HOLDINGS',
  /** Investment transactions updated */
  INVESTMENT_TRANSACTIONS = 'INVESTMENT_TRANSACTIONS',
  /** Liabilities updated */
  LIABILITIES = 'LIABILITIES',
  /** Balance updated */
  BALANCE = 'BALANCE'
}

/**
 * Plaid webhook code types
 */
export enum PlaidWebhookCode {
  /** Initial sync completed */
  INITIAL_UPDATE = 'INITIAL_UPDATE',
  /** Historical sync completed */
  HISTORICAL_UPDATE = 'HISTORICAL_UPDATE',
  /** Default sync completed */
  DEFAULT_UPDATE = 'DEFAULT_UPDATE',
  /** Transactions removed */
  TRANSACTIONS_REMOVED = 'TRANSACTIONS_REMOVED',
  /** User permission revoked */
  USER_PERMISSION_REVOKED = 'USER_PERMISSION_REVOKED',
  /** Item error occurred */
  ERROR = 'ERROR',
  /** New accounts available */
  NEW_ACCOUNTS_AVAILABLE = 'NEW_ACCOUNTS_AVAILABLE',
  /** Webhook update acknowledged */
  WEBHOOK_UPDATE_ACKNOWLEDGED = 'WEBHOOK_UPDATE_ACKNOWLEDGED',
  /** Pending expiration warning */
  PENDING_EXPIRATION_WARNING = 'PENDING_EXPIRATION_WARNING',
  /** Consent expiration warning */
  CONSENT_EXPIRATION_WARNING = 'CONSENT_EXPIRATION_WARNING'
}

/**
 * Plaid webhook payload
 */
export interface PlaidWebhookPayload {
  /** Webhook type */
  webhook_type: string;
  /** Webhook code */
  webhook_code: string;
  /** Item ID */
  item_id: string;
  /** Error (if applicable) */
  error?: PlaidItemError;
  /** New accounts (for NEW_ACCOUNTS_AVAILABLE) */
  new_accounts?: Array<{
    account_id: string;
    name: string;
    mask: string;
    type: string;
    subtype: string;
  }>;
  /** Removed accounts (for NEW_ACCOUNTS_AVAILABLE) */
  removed_accounts?: string[];
  /** Removed transactions (for TRANSACTIONS_REMOVED) */
  removed_transactions?: string[];
  /** Added transactions (for DEFAULT_UPDATE) */
  added_transactions?: number;
  /** Modified transactions (for DEFAULT_UPDATE) */
  modified_transactions?: number;
  /** Personal finance category update */
  personal_finance_category_update?: {
    last_update: string;
  };
  /** Timestamp */
  timestamp?: string;
}

/**
 * Plaid transaction sync response
 */
export interface PlaidTransactionSyncResponse {
  /** Added transactions */
  added: PlaidTransaction[];
  /** Modified transactions */
  modified: PlaidTransaction[];
  /** Removed transaction IDs */
  removed: string[];
  /** Has more transactions */
  has_more: boolean;
  /** Next cursor for pagination */
  next_cursor: string;
  /** Request ID */
  request_id: string;
}

/**
 * Plaid accounts response
 */
export interface PlaidAccountsResponse {
  /** List of accounts */
  accounts: PlaidAccount[];
  /** Item information */
  item: {
    /** Item ID */
    item_id: string;
    /** Available products */
    available_products?: PlaidProduct[];
    /** Billed products */
    billed_products?: PlaidProduct[];
    /** Consent expiration time */
    consent_expiration_time?: string;
    /** Error */
    error?: PlaidItemError;
    /** Institution ID */
    institution_id: string;
    /** Update type */
    update_type: 'background' | 'user';
    /** Webhook URL */
    webhook: string;
  };
  /** Request ID */
  request_id: string;
}

/**
 * Plaid balance response
 */
export interface PlaidBalanceResponse {
  /** List of accounts with balances */
  accounts: PlaidAccount[];
  /** Request ID */
  request_id: string;
}

/**
 * Plaid API error response
 */
export interface PlaidApiError {
  /** Error type */
  error_type: string;
  /** Error code */
  error_code: string;
  /** Error message */
  error_message: string;
  /** Display message for user */
  display_message?: string;
  /** Request ID */
  request_id: string;
  /** Suggested action */
  suggested_action?: string;
}

/**
 * Plaid API error types
 */
export enum PlaidErrorType {
  /** Error during authentication or item linking */
  ITEM_ERROR = 'ITEM_ERROR',
  /** Invalid request parameters */
  INVALID_REQUEST = 'INVALID_REQUEST',
  /** Invalid API key or access token */
  INVALID_INPUT = 'INVALID_INPUT',
  /** Plaid API internal error */
  API_ERROR = 'API_ERROR',
  /** Rate limit exceeded */
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  /** Recaptcha required */
  RECAPTCHA_ERROR = 'RECAPTCHA_ERROR',
  /** OAuth error */
  OAUTH_ERROR = 'OAUTH_ERROR',
  /** Asset report error */
  ASSET_REPORT_ERROR = 'ASSET_REPORT_ERROR',
  /** Bank transfer error */
  BANK_TRANSFER_ERROR = 'BANK_TRANSFER_ERROR',
  /** Payment initiation error */
  PAYMENT_INITIATION_ERROR = 'PAYMENT_INITIATION_ERROR',
  /** Processor error */
  PROCESSOR_ERROR = 'PROCESSOR_ERROR',
  /** Sandbox error */
  SANDBOX_ERROR = 'SANDBOX_ERROR',
  /** Transfer error */
  TRANSFER_ERROR = 'TRANSFER_ERROR',
  /** Account selection error */
  ACCOUNT_SELECTION_ERROR = 'ACCOUNT_SELECTION_ERROR',
  /** No account selected */
  NO_ACCOUNT_SELECTED = 'NO_ACCOUNT_SELECTED',
  /** No linked account matched filters */
  NO_ACCOUNT_MATCHED_FILTER = 'NO_ACCOUNT_MATCHED_FILTER',
  /** No linked accounts */
  NO_LINKED_ACCOUNTS = 'NO_LINKED_ACCOUNTS',
  /** User in exit flow */
  USER_IN_EXIT_FLOW = 'USER_IN_EXIT_FLOW',
  /** User exited Link */
  USER_EXITED = 'USER_EXITED',
  /** Institution not available */
  INSTITUTION_NOT_AVAILABLE = 'INSTITUTION_NOT_AVAILABLE',
  /** Institution not responding */
  INSTITUTION_NOT_RESPONDING = 'INSTITUTION_NOT_RESPONDING',
  /** Institution credentials changed */
  INSTITUTION_CREDENTIALS_CHANGED = 'INSTITUTION_CREDENTIALS_CHANGED',
  /** Institution not supported */
  INSTITUTION_NOT_SUPPORTED = 'INSTITUTION_NOT_SUPPORTED',
  /** Institution services unavailable */
  INSTITUTION_SERVICES_UNAVAILABLE = 'INSTITUTION_SERVICES_UNAVAILABLE',
  /** Institution under maintenance */
  INSTITUTION_UNDER_MAINTENANCE = 'INSTITUTION_UNDER_MAINTENANCE',
  /** Account locked */
  ACCOUNT_LOCKED = 'ACCOUNT_LOCKED',
  /** Account not supported */
  ACCOUNT_NOT_SUPPORTED = 'ACCOUNT_NOT_SUPPORTED',
  /** MFA required */
  MFA_NOT_SUPPORTED = 'MFA_NOT_SUPPORTED',
  /** Product not ready */
  PRODUCT_NOT_READY = 'PRODUCT_NOT_READY',
  /** Product not supported */
  PRODUCT_NOT_SUPPORTED = 'PRODUCT_NOT_SUPPORTED',
  /** Recaptcha required */
  RECAPTCHA_REQUIRED = 'RECAPTCHA_REQUIRED',
  /** Unexpected error */
  UNEXPECTED_ERROR = 'UNEXPECTED_ERROR',
  /** No error */
  NO_ERROR = 'NO_ERROR'
}

/**
 * Plaid API error class
 */
export class PlaidApiErrorClass extends Error {
  /** Error type */
  public readonly errorType: string;
  /** Error code */
  public readonly errorCode: string;
  /** Display message for user */
  public readonly displayMessage?: string;
  /** Request ID */
  public readonly requestId: string;
  /** Suggested action */
  public readonly suggestedAction?: string;
  /** HTTP status code */
  public readonly statusCode?: number;
  /** Retryable flag */
  public readonly retryable: boolean;

  constructor(
    message: string,
    errorType: string,
    errorCode: string,
    requestId: string,
    options?: {
      displayMessage?: string;
      suggestedAction?: string;
      statusCode?: number;
      cause?: Error;
    }
  ) {
    super(message);
    this.name = 'PlaidApiError';
    this.errorType = errorType;
    this.errorCode = errorCode;
    this.requestId = requestId;
    this.displayMessage = options?.displayMessage;
    this.suggestedAction = options?.suggestedAction;
    this.statusCode = options?.statusCode;
    this.cause = options?.cause;
    this.retryable = this.isRetryable();
  }

  /**
   * Determine if error is retryable
   */
  private isRetryable(): boolean {
    const retryableErrorTypes = [
      'API_ERROR',
      'RATE_LIMIT_EXCEEDED',
      'INSTITUTION_NOT_RESPONDING',
      'INSTITUTION_SERVICES_UNAVAILABLE',
      'INSTITUTION_UNDER_MAINTENANCE',
      'UNEXPECTED_ERROR'
    ];

    const retryableErrorCodes = [
      'ITEM_LOGIN_REQUIRED',
      'INSTITUTION_DOWN',
      'INSTITUTION_NOT_AVAILABLE',
      'PLAID_ERROR',
      'RATE_LIMIT_EXCEEDED',
      'TRANSACTIONS_SYNC_UNAVAILABLE'
    ];

    return retryableErrorTypes.includes(this.errorType) || 
           retryableErrorCodes.includes(this.errorCode);
  }
}

/**
 * Plaid integration configuration
 */
export interface PlaidIntegrationConfig {
  /** Plaid client ID */
  clientId: string;
  /** Plaid secret (encrypted) */
  encryptedSecret: string;
  /** Plaid environment */
  environment: PlaidEnvironment;
  /** Default products to request */
  defaultProducts: PlaidProduct[];
  /** Default country codes */
  defaultCountryCodes: string[];
  /** Default language */
  defaultLanguage: string;
  /** Client name for Link */
  clientName: string;
  /** Webhook base URL */
  webhookBaseUrl?: string;
  /** Webhook path */
  webhookPath?: string;
  /** Webhook secret for signature verification */
  webhookSecret?: string;
  /** Token refresh threshold seconds */
  tokenRefreshThresholdSeconds: number;
  /** Transaction sync batch size */
  transactionSyncBatchSize: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Base retry delay ms */
  retryBaseDelayMs: number;
  /** Maximum retry delay ms */
  retryMaxDelayMs: number;
}

/**
 * Plaid link session result
 */
export interface PlaidLinkSessionResult {
  /** Whether linking was successful */
  success: boolean;
  /** Public token (to be exchanged) */
  publicToken?: string;
  /** Metadata about the linked item */
  metadata?: {
    /** Institution ID */
    institution_id: string;
    /** Institution name */
    institution_name: string;
    /** Institution type */
    institution_type?: string;
    /** Selected account IDs */
    account_ids: string[];
    /** Link session ID */
    link_session_id: string;
    /** Request ID */
    request_id?: string;
    /** Status */
    status: string;
  };
  /** Error if linking failed */
  error?: {
    /** Error type */
    error_type: string;
    /** Error code */
    error_code: string;
    /** Error message */
    error_message: string;
    /** Display message */
    display_message?: string;
  };
}

/**
 * Plaid account sync result
 */
export interface PlaidAccountSyncResult {
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Synced accounts */
  accounts: PlaidAccount[];
  /** Sync timestamp */
  syncedAt: Date;
  /** Errors (if any) */
  errors?: PlaidItemError[];
}

/**
 * Plaid transaction sync result
 */
export interface PlaidTransactionSyncResult {
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Added transactions */
  added: PlaidTransaction[];
  /** Modified transactions */
  modified: PlaidTransaction[];
  /** Removed transaction IDs */
  removed: string[];
  /** Duplicate transactions filtered out */
  duplicatesFiltered: number;
  /** Has more transactions */
  hasMore: boolean;
  /** Next cursor */
  nextCursor: string;
  /** Sync timestamp */
  syncedAt: Date;
}

/**
 * Plaid balance sync result
 */
export interface PlaidBalanceSyncResult {
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Account balances */
  balances: Array<{
    accountId: string;
    current: number | null;
    available: number | null;
    limit: number | null;
    currency: string;
  }>;
  /** Balance changes detected */
  changes: Array<{
    accountId: string;
    previousBalance: number | null;
    newBalance: number | null;
    change: number;
    changePercent: number;
  }>;
  /** Sync timestamp */
  syncedAt: Date;
}

/**
 * Plaid webhook processing result
 */
export interface PlaidWebhookProcessingResult {
  /** Whether processing was successful */
  success: boolean;
  /** Webhook type */
  webhookType: string;
  /** Webhook code */
  webhookCode: string;
  /** Item ID */
  itemId: string;
  /** User ID (resolved from item) */
  userId?: string;
  /** Actions taken */
  actions: string[];
  /** Error message if failed */
  error?: string;
  /** Processing timestamp */
  processedAt: Date;
}

/**
 * Plaid API response wrapper
 */
export interface PlaidApiResponse<T> {
  /** Response data */
  data: T;
  /** Request ID */
  requestId: string;
  /** Response headers */
  headers?: Record<string, string>;
}

/**
 * Plaid rate limiter configuration
 */
export interface PlaidRateLimiterConfig {
  /** Maximum requests per second */
  maxRequestsPerSecond: number;
  /** Maximum requests per minute */
  maxRequestsPerMinute: number;
  /** Burst allowance */
  burstSize: number;
  /** Backoff base delay ms */
  backoffBaseMs: number;
  /** Backoff max delay ms */
  backoffMaxMs: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Jitter factor (0-1) */
  jitterFactor?: number;
}

/**
 * Default Plaid rate limiter configuration
 */
export const DEFAULT_PLAID_RATE_LIMITER_CONFIG: PlaidRateLimiterConfig = {
  maxRequestsPerSecond: 10,
  maxRequestsPerMinute: 100,
  burstSize: 20,
  backoffBaseMs: 1000,
  backoffMaxMs: 60000,
  maxRetries: 5,
  jitterFactor: 0.1
};
