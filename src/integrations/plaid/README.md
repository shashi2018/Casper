# Casper Plaid Integration

Secure financial data management service for the Casper application using Plaid API.

## Overview

This module provides a complete Plaid integration for:
- **Bank Account Linking** - Secure OAuth-style flow for connecting bank accounts
- **Transaction Synchronization** - Fetch and store transactions with deduplication
- **Balance Monitoring** - Real-time balance tracking with change alerts
- **Webhook Processing** - Real-time event handling with signature validation
- **Comprehensive Encryption** - All financial data encrypted using Cloud KMS

## Directory Structure

```
src/integrations/plaid/
├── index.ts                 # Main exports
├── config.ts               # Plaid configuration
├── package.json            # Dependencies
├── README.md               # This file
├── tsconfig.json           # TypeScript config
├── client/
│   ├── plaid-client.ts     # Plaid API client wrapper
│   └── token-manager.ts    # Access token management
├── services/
│   ├── account-service.ts  # Account linking and management
│   ├── transaction-service.ts # Transaction sync and deduplication
│   └── balance-service.ts  # Balance monitoring
├── types/
│   └── index.ts           # TypeScript interfaces
├── utils/
│   ├── encryption.ts      # Financial data encryption helpers
│   ├── deduplication.ts   # Transaction deduplication logic
│   └── error-handler.ts   # Plaid-specific error handling
└── webhooks/
    ├── handler.ts         # Webhook endpoint handler
    ├── processor.ts       # Event processing logic
    └── validator.ts       # Signature validation
```

## Installation

```bash
npm install @casper/integrations/plaid
```

### Dependencies

- `plaid` - Official Plaid Node.js SDK
- `@google-cloud/kms` - Cloud KMS for encryption (from `@casper/encryption`)

## Configuration

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PLAID_CLIENT_ID` | Plaid API client ID | Yes |
| `PLAID_SECRET` | Plaid API secret | Yes |
| `PLAID_ENVIRONMENT` | Environment: `sandbox`, `development`, `production` | No (default: `sandbox`) |
| `PLAID_WEBHOOK_SECRET` | Webhook signature verification secret | Yes (for webhooks) |
| `PLAID_WEBHOOK_BASE_URL` | Base URL for webhook callbacks | No |
| `PLAID_CLIENT_NAME` | App name shown in Plaid Link | No (default: `Casper`) |
| `PLAID_DEFAULT_COUNTRY_CODES` | Comma-separated country codes | No (default: `US`) |
| `PLAID_DEFAULT_LANGUAGE` | Default language for Plaid Link | No (default: `en`) |
| `PLAID_TRANSACTION_SYNC_BATCH_SIZE` | Batch size for transaction sync | No (default: `100`) |
| `PLAID_MAX_RETRIES` | Maximum retry attempts | No (default: `5`) |

## Quick Start

### 1. Initialize Services

```typescript
import { 
  PlaidClient,
  PlaidAccountService,
  PlaidTransactionService,
  PlaidBalanceService,
  PlaidTokenManager,
  createPlaidConfig,
  createPlaidClient,
  createTokenManager
} from '@casper/integrations/plaid';
import { createEncryptionService } from '@casper/encryption';

// Initialize encryption service
const encryptionService = createEncryptionService('production');
await encryptionService.initialize();

// Get Plaid configuration from environment
const config = createPlaidConfig();

// Create Plaid client (secret will be decrypted)
const plaidClient = createPlaidClient(config, decryptedSecret);

// Create token manager
const tokenManager = await createTokenManager(
  config,
  firestoreDb,
  encryptionService,
  plaidClient
);

// Create services
const accountService = new PlaidAccountService(
  plaidClient,
  tokenManager,
  encryptionService,
  firestoreDb
);

const transactionService = new PlaidTransactionService(
  plaidClient,
  tokenManager,
  encryptionService,
  firestoreDb
);

const balanceService = new PlaidBalanceService(
  plaidClient,
  tokenManager,
  encryptionService,
  firestoreDb
);
```

### 2. Create Link Token

```typescript
const { linkToken, expiration } = await accountService.createLinkToken(
  userId,
  [PlaidProduct.TRANSACTIONS, PlaidProduct.AUTH, PlaidProduct.BALANCE]
);

// Return linkToken to frontend for Plaid Link initialization
```

### 3. Complete Account Linking

```typescript
const result = await accountService.completeAccountLinking(
  publicToken,  // From Plaid Link onSuccess
  userId,
  {
    institutionId: metadata.institution_id,
    institutionName: metadata.institution_name,
    accountIds: metadata.accounts.map(a => a.id)
  }
);

if (result.success) {
  console.log('Account linked successfully');
}
```

### 4. Sync Transactions

```typescript
const token = await tokenManager.getToken(itemId);
if (token) {
  const result = await transactionService.syncAllTransactions(token);
  console.log(`Synced ${result.totalAdded} transactions`);
}
```

### 5. Get User Transactions

```typescript
const transactions = await transactionService.getUserTransactions(userId, {
  startDate: new Date('2024-01-01'),
  endDate: new Date(),
  includePending: true,
  limit: 100
});
```

### 6. Sync Balances

```typescript
const token = await tokenManager.getToken(itemId);
if (token) {
  const result = await balanceService.syncBalances(token);
  console.log(`Synced balances for ${result.balances.length} accounts`);
}
```

## Webhook Setup

### 1. Create Webhook Handler

```typescript
import { 
  PlaidWebhookProcessor,
  PlaidWebhookHandler,
  createWebhookHandler
} from '@casper/integrations/plaid';

const processor = new PlaidWebhookProcessor(tokenManager, firestoreDb, {
  accountService,
  transactionService,
  balanceService
});

const handler = createWebhookHandler({
  webhookSecret: process.env.PLAID_WEBHOOK_SECRET!,
  processor
});

// Express.js
app.post('/webhooks/plaid', handler.createExpressMiddleware());
```

### 2. Configure Webhook URL

Set `PLAID_WEBHOOK_BASE_URL` environment variable or pass webhook URL when creating link tokens.

## Security

### Encryption

All financial data is encrypted using Google Cloud KMS before storage:
- **Access tokens** - Encrypted using payment data encryption
- **Account data** - Encrypted using financial data encryption
- **Transaction data** - Encrypted with envelope encryption pattern
- **Balance data** - Encrypted using financial data encryption

### Webhook Validation

All webhooks are validated using HMAC-SHA256 signature verification to ensure authenticity.

### Error Handling

Comprehensive error handling with:
- Exponential backoff retry logic
- Rate limiting compliance
- Graceful degradation for service outages
- User-friendly error messages

## API Reference

### PlaidClient

| Method | Description |
|--------|-------------|
| `executeWithRetry(operation, name)` | Execute API call with automatic retry |
| `getClient()` | Get underlying Plaid SDK client |
| `getStats()` | Get request statistics |

### PlaidTokenManager

| Method | Description |
|--------|-------------|
| `createLinkToken(userId, products, options)` | Create Plaid Link token |
| `exchangePublicToken(publicToken, userId, metadata)` | Exchange public token |
| `getDecryptedAccessToken(itemId)` | Get decrypted access token |
| `getUserTokens(userId)` | Get all tokens for user |
| `removeToken(itemId)` | Remove token |

### PlaidAccountService

| Method | Description |
|--------|-------------|
| `createLinkToken(userId, products, options)` | Create link token |
| `completeAccountLinking(publicToken, userId, metadata)` | Complete linking |
| `syncAccounts(token)` | Sync accounts |
| `getUserAccounts(userId)` | Get user accounts |
| `getDecryptedAccountData(accountId)` | Get decrypted data |

### PlaidTransactionService

| Method | Description |
|--------|-------------|
| `syncTransactions(token, cursor, options)` | Sync transactions |
| `syncAllTransactions(token)` | Sync all with pagination |
| `getUserTransactions(userId, options)` | Query transactions |
| `getTransactionStats(userId)` | Get statistics |

### PlaidBalanceService

| Method | Description |
|--------|-------------|
| `syncBalances(token)` | Sync balances |
| `getCurrentBalance(accountId)` | Get current balance |
| `getBalanceHistory(accountId, limit)` | Get balance history |
| `getPendingAlerts(userId)` | Get pending alerts |
| `updateThresholdConfig(userId, config)` | Update thresholds |

## Error Types

| Error Type | Description |
|------------|-------------|
| `ITEM_ERROR` | Bank connection issue |
| `INVALID_REQUEST` | Invalid API request |
| `API_ERROR` | Plaid internal error |
| `RATE_LIMIT_EXCEEDED` | Too many requests |
| `INSTITUTION_NOT_AVAILABLE` | Bank unavailable |
| `USER_PERMISSION_REVOKED` | User revoked access |

## Testing

```bash
npm test
```

## License

MIT