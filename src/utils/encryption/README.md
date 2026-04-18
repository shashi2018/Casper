# Casper Encryption Utilities

Enterprise-grade encryption and secret management utilities for the Casper project, implementing envelope encryption patterns with Google Cloud KMS and Secret Manager.

## Overview

This library provides:

- **Envelope Encryption**: DEK/KEK pattern for secure data encryption with key management
- **Data Classification Handlers**: Specialized handlers for different data types with compliance support
- **Secret Manager Integration**: Caching, rotation handling, and CMEK support
- **Audit Logging**: Comprehensive audit trail for all encryption operations
- **Type Safety**: Full TypeScript support with comprehensive type definitions

## Installation

```bash
npm install @google-cloud/kms @google-cloud/secret-manager
```

## Quick Start

```typescript
import { 
  EncryptionService, 
  DataClassification,
  createEncryptionService 
} from './src/utils/encryption';

// Create service with environment-based configuration
const service = createEncryptionService('production');
await service.initialize();

// Encrypt user PII data (GDPR compliant)
const encrypted = await service.encryptUserPii('John Doe');
console.log('Encrypted:', encrypted.ciphertext);

// Decrypt user PII data
const decrypted = await service.decryptUserPii(encrypted.ciphertext);
console.log('Decrypted:', decrypted.plaintext.toString());

// Envelope encryption for enhanced security
const envelopeResult = await service.encryptWithEnvelope(
  'sensitive financial data',
  DataClassification.FINANCIAL_DATA
);

const decryptedEnvelope = await service.decryptWithEnvelope(envelopeResult);
console.log('Decrypted:', decryptedEnvelope.plaintext.toString());

// Clean up
await service.close();
```

## Architecture

### Key Infrastructure (from Terraform)

The encryption utilities are designed to work with the following KMS infrastructure:

| Key Ring | Purpose | Compliance | Default Key |
|----------|---------|------------|-------------|
| `user-data-keyring` | User PII encryption | GDPR, CCPA | `user-pii-key` |
| `financial-data-keyring` | Payment data encryption | PCI-DSS, SOX | `payment-key` |
| `api-keys-keyring` | API credential encryption | SOC2 | `api-credential-key` |

### Envelope Encryption Pattern

```
┌─────────────────────────────────────────────────────────────┐
│                    Envelope Encryption                       │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  1. Generate random DEK (Data Encryption Key)               │
│                                                              │
│  2. Encrypt data with DEK using AES-256-GCM                 │
│     ┌──────────┐    ┌─────────────┐                         │
│     │ Plaintext│───▶│ AES-256-GCM │──▶ Ciphertext           │
│     └──────────┘    │   (with DEK) │                         │
│                     └─────────────┘                         │
│                                                              │
│  3. Wrap DEK with KEK from KMS                              │
│     ┌─────┐    ┌──────────────┐                             │
│     │ DEK  │───▶│ KMS Encrypt  │──▶ Encrypted DEK           │
│     └─────┘    │  (with KEK)  │                             │
│                └──────────────┘                             │
│                                                              │
│  4. Store: [Encrypted DEK] + [Ciphertext] + [IV] + [Tag]   │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## API Reference

### EncryptionService

The main entry point for all encryption operations.

#### Constructor

```typescript
const service = new EncryptionService(
  'production' | 'staging' | 'development' | 'test' | config
);
```

#### Methods

| Method | Description |
|--------|-------------|
| `initialize()` | Initialize the service asynchronously |
| `encrypt(data, classification)` | Direct KMS encryption |
| `decrypt(encryptedData, classification)` | Direct KMS decryption |
| `encryptWithEnvelope(data, classification)` | Envelope encryption |
| `decryptWithEnvelope(envelopeResult)` | Envelope decryption |
| `encryptUserPii(data)` | Encrypt user PII (GDPR) |
| `decryptUserPii(encryptedData)` | Decrypt user PII |
| `encryptPaymentData(data)` | Encrypt payment data (PCI-DSS) |
| `decryptPaymentData(encryptedData)` | Decrypt payment data |
| `encryptApiKey(apiKey)` | Encrypt API key (SOC2) |
| `decryptApiKey(encryptedApiKey)` | Decrypt API key |
| `accessSecret(secretName)` | Access Secret Manager secret |
| `addSecretVersion(secretName, payload)` | Add new secret version |
| `close()` | Close service and release resources |

### Data Classification Handlers

#### UserDataEncryption

Handles user personal information with GDPR/CCPA compliance.

```typescript
import { UserDataEncryption } from './src/utils/encryption/handlers';

const handler = new UserDataEncryption(kmsClient, logger, projectId, environment);

// Encrypt user PII
const result = await handler.encryptUserPii({
  name: 'John Doe',
  email: 'john@example.com',
  ssn: '123-45-6789'
});

// Decrypt user PII
const decrypted = await handler.decryptUserPii(result.ciphertext);
```

#### FinancialDataEncryption

Handles payment and financial data with PCI-DSS/SOX compliance.

```typescript
import { FinancialDataEncryption } from './src/utils/encryption/handlers';

const handler = new FinancialDataEncryption(kmsClient, logger, projectId, environment);

// Encrypt payment card data
const result = await handler.encryptPaymentData({
  cardNumber: '4111111111111111',
  expiry: '12/25',
  cvv: '123'
});

// Encrypt transaction data
const txResult = await handler.encryptTransaction(transactionData);
```

#### ApiKeyEncryption

Handles API keys and service credentials with SOC2 compliance.

```typescript
import { ApiKeyEncryption } from './src/utils/encryption/handlers';

const handler = new ApiKeyEncryption(kmsClient, logger, projectId, environment);

// Encrypt API key
const result = await handler.encryptApiKey('sk-1234567890abcdef');

// Encrypt OAuth signing key
const oauthResult = await handler.encryptOAuthSigningKey(privateKey);
```

### Secret Manager Integration

```typescript
import { SecretManagerClient } from './src/utils/secrets/secret-manager';

const client = new SecretManagerClient(config, logger);

// Access a secret (with automatic caching)
const secret = await client.accessSecret('database-credentials');
console.log('Secret:', secret.payload);

// Add a new secret version
const newVersion = await client.addSecretVersion('api-key', 'new-api-key-value');

// Register rotation listener
client.onRotation('database-credentials', (event) => {
  console.log('Secret rotated:', event);
  // Update connection pools, etc.
});

// Get cached value
const cached = await client.getCachedSecret('database-credentials');

// Invalidate cache
client.invalidateCache('database-credentials');

// Clean up
await client.close();
```

## Configuration

### Environment-Based Configuration

```typescript
import { buildConfig } from './src/utils/encryption/config';

// Auto-configure based on environment
const config = buildConfig(process.env.NODE_ENV || 'production');

// Or provide custom overrides
const customConfig = buildConfig('production', {
  kms: {
    projectId: 'my-gcp-project',
    dekKekResourceId: 'projects/my-gcp-project/locations/global/keyRings/my-keyring/cryptoKeys/my-key'
  },
  secrets: {
    cacheTtl: 10 * 60 * 1000, // 10 minutes
    maxCacheSize: 10000
  }
});
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_CLOUD_PROJECT` | GCP project ID | - |
| `GCP_PROJECT` | Alternative GCP project ID | - |
| `NODE_ENV` | Environment name | `development` |
| `SECRET_PREFIX` | Secret name prefix | `casper` |
| `DEK_KEK_RESOURCE_ID` | DEK KEK resource ID for envelope encryption | - |

### Configuration Options

```typescript
interface EncryptionServiceConfig {
  kms: {
    projectId: string;
    location: string;
    keyRings: Record<DataClassification, KmsKeyRingConfig>;
    envelopeEncryptionEnabled: boolean;
    dekKekResourceId?: string;
    requestTimeout: number;
    maxRetries: number;
    retryDelay: number;
  };
  secrets: {
    projectId: string;
    secretPrefix: string;
    enableCaching: boolean;
    cacheTtl: number;
    maxCacheSize: number;
    enableRotationHandling: boolean;
    rotationCheckInterval: number;
    requestTimeout: number;
    maxRetries: number;
    retryDelay: number;
  };
  environment: string;
  debugLogging: boolean;
  auditLogging: boolean;
}
```

## Error Handling

All encryption operations throw `EncryptionError` with detailed context:

```typescript
import { EncryptionError, EncryptionErrorType } from './src/utils/encryption/types';

try {
  const result = await service.encryptUserPii(data);
} catch (error) {
  if (error instanceof EncryptionError) {
    console.error('Encryption failed:', error.type);
    console.error('Message:', error.message);
    console.error('Retryable:', error.retryable);
    console.error('Context:', error.context);
    
    if (error.cause) {
      console.error('Original error:', error.cause);
    }
  }
}
```

### Error Types

| Error Type | Description | Retryable |
|------------|-------------|-----------|
| `KMS_ERROR` | KMS service error | Sometimes |
| `SECRET_MANAGER_ERROR` | Secret Manager service error | Sometimes |
| `ENCRYPTION_FAILED` | Encryption operation failed | No |
| `DECRYPTION_FAILED` | Decryption operation failed | No |
| `INVALID_KEY_CONFIG` | Invalid key configuration | No |
| `INVALID_INPUT` | Invalid input data | No |
| `KEY_NOT_FOUND` | Key not found | No |
| `SECRET_NOT_FOUND` | Secret not found | No |
| `TIMEOUT_ERROR` | Operation timeout | Yes |
| `PERMISSION_DENIED` | Insufficient permissions | No |

## Security Best Practices

1. **Key Rotation**: Keys are automatically rotated every 90 days (configurable)
2. **Envelope Encryption**: Use envelope encryption for bulk data to reduce KMS API calls
3. **Memory Management**: DEKs are cleared from memory after use
4. **Audit Logging**: All operations are logged for compliance
5. **Caching**: Secrets are cached with configurable TTL to reduce API calls
6. **Access Control**: IAM roles are enforced at the KMS and Secret Manager level

## Compliance

| Data Type | Framework | Handler |
|-----------|-----------|---------|
| User PII | GDPR, CCPA | `UserDataEncryption` |
| Payment Data | PCI-DSS, SOX | `FinancialDataEncryption` |
| API Keys | SOC2 | `ApiKeyEncryption` |

## File Structure

```
src/utils/
├── encryption/
│   ├── types.ts              # TypeScript interfaces and types
│   ├── config.ts             # Configuration management
│   ├── kms-client.ts         # KMS client wrapper
│   ├── envelope.ts           # Envelope encryption implementation
│   ├── service.ts            # Main encryption service
│   ├── index.ts              # Barrel exports
│   └── handlers/
│       └── index.ts          # Data classification handlers
└── secrets/
    ├── secret-manager.ts     # Secret Manager client wrapper
    └── index.ts              # Barrel exports
```

## License

Internal use only - Casper Project
