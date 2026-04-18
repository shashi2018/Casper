# Casper - Application Integration Examples

Comprehensive application integration examples demonstrating how to use the Cloud KMS and Secret Manager utilities in the Casper project.

## Overview

These examples demonstrate real-world usage patterns for the Casper encryption utilities, covering:

- **Data Encryption**: User data, financial data, and API key management
- **Integration Patterns**: Express.js middleware, database ORM integration
- **Common Use Cases**: User registration, payment processing, session management
- **Error Handling**: Circuit breakers, caching, monitoring, and key rotation

## Directory Structure

```
examples/
├── encryption/              # Core encryption examples
│   ├── user-data-example.ts       # User profile & PII encryption
│   ├── financial-data-example.ts  # Payment & financial data encryption
│   ├── api-key-example.ts         # API key & credential management
│   ├── database-example.ts        # Database field encryption patterns
│   └── microservice-example.ts    # Inter-service communication
├── patterns/                # Integration patterns
│   ├── express-middleware.ts      # Express.js encryption middleware
│   └── error-handling-recovery.ts # Error handling & resilience
├── use-cases/             # End-to-end scenarios
│   └── common-scenarios.ts        # Complete use case demonstrations
└── README.md              # This file
```

## Quick Start

### Prerequisites

- Node.js 18+
- TypeScript 5+
- Google Cloud project with KMS and Secret Manager APIs enabled

### Installation

```bash
# Install dependencies
npm install

# Set environment variables
export GOOGLE_CLOUD_PROJECT=your-project-id
export NODE_ENV=development
```

### Running Examples

Each example file can be run independently:

```bash
# User data encryption
npx ts-node examples/encryption/user-data-example.ts

# Financial data encryption
npx ts-node examples/encryption/financial-data-example.ts

# API key management
npx ts-node examples/encryption/api-key-example.ts

# Database integration
npx ts-node examples/encryption/database-example.ts

# Microservice communication
npx ts-node examples/encryption/microservice-example.ts

# Express.js middleware
npx ts-node examples/patterns/express-middleware.ts

# Error handling and recovery
npx ts-node examples/patterns/error-handling-recovery.ts

# Common use cases
npx ts-node examples/use-cases/common-scenarios.ts
```

## Examples Guide

### 1. User Data Encryption (`encryption/user-data-example.ts`)

Demonstrates encrypting/decrypting user profiles, preferences, and personal information.

**Key Features:**
- Complete user profile encryption with GDPR/CCPA compliance
- Selective field encryption (encrypt only sensitive fields)
- Envelope encryption for highly sensitive data (SSN)
- Parallel encryption/decryption for performance

**Security Decisions:**
- SSN uses envelope encryption for maximum security
- Other PII uses direct KMS encryption for performance
- User ID remains unencrypted for database indexing
- Email is encrypted but can be tokenized for lookups

```typescript
import { UserDataEncryptionService } from './encryption/user-data-example';

const userDataService = new UserDataEncryptionService(encryptionService);

// Encrypt user profile
const encryptedProfile = await userDataService.encryptUserProfile(userProfile);

// Decrypt user profile
const decryptedProfile = await userDataService.decryptUserProfile(encryptedProfile);
```

### 2. Financial Data Encryption (`encryption/financial-data-example.ts`)

Shows secure handling of payment information, transaction data, and financial records.

**Key Features:**
- Payment card tokenization (PCI-DSS compliant)
- Transaction record encryption
- Bank account information encryption
- Financial report encryption

**Security Decisions:**
- CVV is NEVER stored after authorization
- Card numbers use envelope encryption
- Last four digits stored in plaintext for display
- Amounts encrypted for financial confidentiality

```typescript
import { FinancialDataEncryptionService } from './encryption/financial-data-example';

const financialService = new FinancialDataEncryptionService(encryptionService);

// Tokenize payment card
const tokenizedCard = await financialService.tokenizePaymentCard(card);

// Process encrypted transaction
const encryptedTx = await financialService.encryptTransaction(transaction);
```

### 3. API Key Management (`encryption/api-key-example.ts`)

Illustrates secure storage and retrieval of third-party API credentials.

**Key Features:**
- API key encryption and secure storage
- OAuth token management with Secret Manager
- Service account credential handling
- API key rotation patterns

**Security Decisions:**
- API keys encrypted with SOC2-compliant encryption
- OAuth tokens stored in Secret Manager with versioning
- Service account private keys use envelope encryption
- Credentials cleared from memory after use

```typescript
import { ApiKeyManagementService } from './encryption/api-key-example';

const apiKeyService = new ApiKeyManagementService(encryptionService, secretManagerClient);

// Store API credential
const encrypted = await apiKeyService.storeApiCredential(credential);

// Store OAuth token in Secret Manager
const storedToken = await apiKeyService.storeOAuthToken(oauthToken);
```

### 4. Database Integration (`encryption/database-example.ts`)

Shows how to encrypt sensitive database fields with ORM patterns.

**Key Features:**
- Field-level encryption for database columns
- ORM decorator pattern for automatic encryption/decryption
- Hash-based indexing for encrypted fields
- Repository pattern for encrypted entities

**Security Decisions:**
- Sensitive fields encrypted, non-sensitive fields stored as-is
- Searchable hashes allow lookups without decryption
- Envelope encryption for highly sensitive fields

```typescript
import { EntityTransformer, EncryptedRepository } from './encryption/database-example';

// Register encrypted fields
transformer.registerField('email', {
  classification: DataClassification.USER_DATA,
  indexable: true
});

// Use repository pattern
const userRepository = new EncryptedRepository('users', transformer);
await userRepository.insert({ email: 'user@example.com', ssn: '123-45-6789' });
```

### 5. Microservice Communication (`encryption/microservice-example.ts`)

Demonstrates secure inter-service data exchange.

**Key Features:**
- Service-to-service encrypted message passing
- Event-driven encryption for message queues
- Request/response encryption patterns
- Message TTL and expiration handling

**Security Decisions:**
- Messages encrypted with envelope encryption for efficiency
- Context includes source/target for audit trail
- TTL prevents stale message processing
- Service identity verification

```typescript
import { MessageEncryptionService } from './encryption/microservice-example';

const messageService = new MessageEncryptionService(encryptionService, serviceIdentity);

// Create encrypted message
const message = await messageService.createEncryptedMessage(
  'payment-service',
  'order.created',
  { orderId, amount }
);

await serviceBus.publish(message);
```

### 6. Express.js Middleware (`patterns/express-middleware.ts`)

Automatic encryption/decryption for API endpoints.

**Key Features:**
- Request body encryption middleware
- Response body encryption middleware
- Selective field encryption based on routes
- Error handling for encryption failures

```typescript
import { EncryptionMiddlewareFactory } from './patterns/express-middleware';

const factory = new EncryptionMiddlewareFactory(encryptionService, {
  routes: [
    {
      path: '/api/users',
      methods: ['POST', 'PUT'],
      requestFields: ['email', 'ssn', 'phone'],
      classification: DataClassification.USER_DATA
    }
  ]
});

app.use(factory.createRequestEncryptionMiddleware());
app.use(factory.createResponseEncryptionMiddleware());
```

### 7. Error Handling & Recovery (`patterns/error-handling-recovery.ts`)

Robust error handling, key rotation, and performance optimization.

**Key Features:**
- Circuit breaker pattern for KMS calls
- Exponential backoff retry logic
- Encryption result caching
- Monitoring and alerting integration
- Key rotation handler with fallback

```typescript
import { ResilientEncryptionService, CircuitBreaker, EncryptionCache } from './patterns/error-handling-recovery';

const circuitBreaker = new CircuitBreaker({
  failureThreshold: 3,
  recoveryTimeout: 5000
});

const cache = new EncryptionCache({
  enabled: true,
  ttl: 60 * 1000,
  maxSize: 100
});

const resilientService = new ResilientEncryptionService(
  encryptionService,
  circuitBreaker,
  cache,
  monitor
);
```

### 8. Common Use Cases (`use-cases/common-scenarios.ts`)

End-to-end encryption scenarios for real-world applications.

**Scenarios Covered:**
1. **User Registration Flow**: End-to-end encryption of signup data
2. **Payment Processing**: PCI-DSS compliant payment handling
3. **Session Management**: Secure session token encryption
4. **File Upload Security**: Encrypting files before storage
5. **Audit Logging**: Secure logging with encrypted sensitive data

```typescript
import { UserRegistrationService, PaymentProcessingService } from './use-cases/common-scenarios';

// User registration
const registrationService = new UserRegistrationService(encryptionService);
const registeredUser = await registrationService.registerUser(registrationData);

// Payment processing
const paymentService = new PaymentProcessingService(encryptionService);
const payment = await paymentService.processPayment(paymentData);
```

## Security Best Practices

### Key Management
- Use envelope encryption for highly sensitive data
- Rotate keys regularly (configure via Secret Manager)
- Use different key rings for different data classifications
- Monitor key usage and set up alerts

### Data Handling
- Never log sensitive data in plaintext
- Clear credentials from memory after use
- Use constant-time comparison for password verification
- Encrypt data before storage, decrypt only when needed

### Error Handling
- Implement circuit breakers for KMS calls
- Use exponential backoff for retries
- Cache encryption results for repeated data
- Monitor error rates and set up alerts

### Compliance
- **GDPR/CCPA**: Use `DataClassification.USER_DATA` for PII
- **PCI-DSS**: Use `DataClassification.FINANCIAL_DATA` for payment data
- **SOC2**: Use `DataClassification.API_KEYS` for credentials

## Performance Considerations

### Caching
- Enable caching for frequently accessed secrets
- Set appropriate TTL based on rotation frequency
- Monitor cache hit rates

### Parallel Operations
- Encrypt independent fields in parallel
- Use `Promise.all()` for batch operations
- Consider envelope encryption for large data

### Circuit Breaker
- Configure appropriate failure thresholds
- Set recovery timeout based on expected KMS availability
- Monitor circuit breaker state changes

## Troubleshooting

### Common Issues

1. **KMS Connection Failed**
   - Verify `GOOGLE_CLOUD_PROJECT` environment variable
   - Check service account permissions
   - Ensure KMS API is enabled

2. **Decryption Failed After Key Rotation**
   - Use `KeyRotationHandler` for graceful fallback
   - Re-encrypt data with new key during migration

3. **High Latency**
   - Enable caching for repeated operations
   - Use envelope encryption to reduce KMS calls
   - Check circuit breaker configuration

## License

This project is part of the Casper enterprise infrastructure. See the main project license for details.
