# Casper Financial Data Encryption System

PCI DSS compliant financial data encryption system for the Casper project.

## Overview

This module provides comprehensive financial data encryption capabilities including:

- **Field-level encryption** for sensitive financial data (account numbers, SSNs, card numbers, etc.)
- **Deterministic encryption** for searchable fields
- **Format-preserving encryption** for masked display
- **Secure key management** with Google Cloud KMS integration
- **Encrypted data storage patterns** for Firestore
- **Secure data transmission** protocols (TLS enforcement, request/response encryption)
- **Comprehensive audit logging** for all financial data operations
- **PCI DSS compliance validation** and monitoring

## Directory Structure

```
src/financial/encryption/
├── index.ts                 # Main entry point and exports
├── config.ts                # Configuration management
├── field-encryption.ts      # Field-level encryption service
├── key-management.ts        # Key management with Cloud KMS
├── storage-encryption.ts    # Firestore storage encryption patterns
├── transmission-security.ts # Secure data transmission protocols
├── audit-logger.ts          # Comprehensive audit logging
├── compliance-validator.ts  # PCI DSS compliance validation
└── types.ts                 # TypeScript type definitions
```

## Quick Start

```typescript
import { createFinancialEncryptionSystem } from '@casper/financial/encryption';

// Create the encryption system
const encryption = await createFinancialEncryptionSystem({
  projectId: 'your-gcp-project',
  location: 'global',
  environment: 'production'
});

// Initialize all services
await encryption.keyManagement.initialize();
await encryption.fieldEncryption.initialize();
await encryption.storageEncryption.initialize();
await encryption.transmissionSecurity.initialize();

// Encrypt a financial field
const encrypted = await encryption.fieldEncryption.encryptField(
  '4111111111111111',
  FinancialFieldType.CARD_NUMBER
);

// Decrypt a financial field
const decrypted = await encryption.fieldEncryption.decryptField(encrypted);

// Clean up
await encryption.keyManagement.close();
await encryption.fieldEncryption.close();
```

## Field-Level Encryption

### Supported Field Types

| Field Type | Encryption Mode | Sensitivity | Searchable |
|------------|-----------------|-------------|------------|
| `CARD_NUMBER` | Format-Preserving | Critical | No |
| `SSN` | Deterministic | Critical | Yes |
| `CARD_CVV` | Standard | Critical | No |
| `ACCOUNT_NUMBER` | Deterministic | Sensitive | Yes |
| `ROUTING_NUMBER` | Standard | Sensitive | No |
| `PLAID_ACCESS_TOKEN` | Standard | Sensitive | No |
| `TRANSACTION_AMOUNT` | Standard | Moderate | No |

### Encryption Modes

- **Standard**: Probabilistic encryption with random IV (AES-256-GCM)
- **Deterministic**: Same plaintext always produces same ciphertext (for searchable fields)
- **Format-Preserving**: Maintains original format (e.g., 16-digit card number stays 16 digits)
- **Tokenization**: Replaces sensitive data with non-sensitive tokens

### Example Usage

```typescript
import { 
  FieldEncryptionService, 
  FinancialFieldType,
  createFieldEncryptionService 
} from '@casper/financial/encryption';

const service = createFieldEncryptionService({
  projectId: 'my-project',
  location: 'global'
});

// Encrypt a card number
const encrypted = await service.encryptField(
  '4111111111111111',
  FinancialFieldType.CARD_NUMBER
);

// Mask for display
const masked = await service.maskField('4111111111111111', FinancialFieldType.CARD_NUMBER);
console.log(masked.maskedValue); // "****1111"

// Generate search hash for deterministic fields
const searchHash = await service.generateSearchHash('123-45-6789', FinancialFieldType.SSN);

// Encrypt a full record
const record = await service.encryptRecord(
  {
    account_number: '1234567890',
    routing_number: '021000021'
  },
  'user-123',
  'bank_account'
);

// Decrypt a record
const decrypted = await service.decryptRecord(record);
```

## Key Management

### Key Ring Structure

The system uses separate key rings for different sensitivity levels:

| Key Ring | Purpose | Protection | Rotation |
|----------|---------|------------|----------|
| `critical-financial-data` | PAN, SSN, CVV | HSM | 90 days |
| `sensitive-financial-data` | Account numbers, routing | HSM/Software | 180 days |
| `moderate-financial-data` | Balances, transactions | Software | 365 days |
| `plaid-integration-data` | Plaid tokens | HSM | 90 days |
| `pii-financial-data` | Names, addresses, DOB | HSM/Software | 180 days |

### Key Rotation

```typescript
import { createKeyManagementService } from '@casper/financial/encryption';

const keyManagement = createKeyManagementService({
  projectId: 'my-project',
  location: 'global',
  keyRotationPeriodDays: 90,
  autoRotationEnabled: true
});

// Get rotation schedule
const schedule = await keyManagement.getKeyRotationSchedule();

// Manually rotate a key
const keyId = keyManagement.getKeyResourceId(FinancialFieldType.CARD_NUMBER);
const rotationEvent = await keyManagement.rotateKey(keyId);

// Log the rotation
await auditLogger.logKeyRotation(rotationEvent, 'admin-user');
```

## Storage Encryption

### Firestore Integration

```typescript
import { createStorageEncryptionService } from '@casper/financial/encryption';

const storage = createStorageEncryptionService({
  projectId: 'my-project'
});

// Prepare record for storage
const encryptedRecord = await storage.prepareForStorage(
  { account_number: '1234567890' },
  'user-123',
  'bank_account'
);

// Convert to Firestore format
const firestoreData = storage.toFirestoreData(encryptedRecord);

// Validate document size
storage.validateDocumentSize(firestoreData);

// Store in Firestore
const collectionName = storage.getCollectionName('bank_account');
// await db.collection(collectionName).add(firestoreData);

// Retrieve and decrypt
const doc = await db.collection(collectionName).doc(docId).get();
const record = storage.fromFirestoreData(doc.data());
const decrypted = await storage.decryptRecord(record);
```

### Search Queries

```typescript
// Generate search hash for querying
const searchHash = await storage.generateSearchHashForQuery(
  '123-45-6789',
  FinancialFieldType.SSN
);

// Build query
const query = storage.buildSearchQuery(FinancialFieldType.SSN, searchHash);
// Use query with Firestore: db.collection('...').where(query.field, query.operator, query.value)
```

## Transmission Security

### TLS Validation

```typescript
import { createTransmissionSecurityService } from '@casper/financial/encryption';

const transmission = createTransmissionSecurityService();

// Validate TLS version
const isValid = transmission.validateTlsVersion('1.2'); // true

// Validate cipher suite
const isCipherValid = transmission.validateCipherSuite('TLS_AES_256_GCM_SHA384'); // true

// Get security headers for API responses
const headers = transmission.getSecurityHeaders();
// { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', ... }

// Express middleware
app.use(transmission.createTlsValidationMiddleware());
app.use(transmission.createCipherValidationMiddleware());
```

### Request/Response Encryption

```typescript
// Encrypt API request
const encryptedRequest = await transmission.encryptRequest(
  { account_number: '1234567890' },
  'request-uuid-123'
);

// Decrypt API request
const decryptedRequest = await transmission.decryptRequest(encryptedRequest);

// Encrypt API response
const encryptedResponse = await transmission.encryptResponse(
  { balance: 1000.00 },
  'response-uuid-456'
);
```

## Audit Logging

```typescript
import { createFinancialAuditLogger } from '@casper/financial/encryption';

const auditLogger = createFinancialAuditLogger();

// Log encryption event
await auditLogger.logEncryption(
  'user-123',
  FinancialFieldType.CARD_NUMBER,
  'projects/my-project/locations/global/keyRings/critical-financial-data/cryptoKeys/pan-encryption-key',
  true,
  { purpose: 'payment_processing' }
);

// Log decryption event
await auditLogger.logDecryption(
  'user-123',
  FinancialFieldType.SSN,
  'key-resource-id',
  true
);

// Log key rotation
await auditLogger.logKeyRotation(rotationEvent, 'admin-user');

// Log data access
await auditLogger.logDataAccess(
  'user-123',
  FinancialFieldType.ACCOUNT_NUMBER,
  'record-123',
  true,
  { sourceIp: '192.168.1.1', accessJustification: 'account_verification' }
);

// Query audit logs
const userLogs = await auditLogger.getLogsByUser('user-123');
const fieldLogs = await auditLogger.getLogsByFieldType(FinancialFieldType.CARD_NUMBER);

// Get access patterns
const patterns = await auditLogger.getAccessPatterns('user-123');

// Verify chain integrity
const isValid = auditLogger.verifyChainIntegrity(logs);
```

## PCI DSS Compliance

### Running Compliance Checks

```typescript
import { createPciDssComplianceValidator } from '@casper/financial/encryption';

const validator = createPciDssComplianceValidator({
  projectId: 'my-project'
});

// Run full compliance check
const report = await validator.runComplianceCheck();

console.log(`Overall Status: ${report.overallStatus}`);
console.log(`Compliance Score: ${report.complianceScore}%`);
console.log(`Passed: ${report.summary.passed}/${report.summary.total}`);

// Check individual requirements
for (const check of report.checks) {
  console.log(`${check.requirementId}: ${check.status} - ${check.details}`);
}

// Get recommendations
for (const rec of report.recommendations) {
  console.log(`Recommendation: ${rec}`);
}
```

### PCI DSS Requirements Covered

| Requirement | Description | Status |
|-------------|-------------|--------|
| 3 | Protect stored cardholder data | ✅ |
| 3.4 | Render PAN unreadable | ✅ |
| 3.5 | Protect encryption keys | ✅ |
| 3.6 | Document key management procedures | ✅ |
| 3.7 | Ensure key management is secure | ✅ |
| 4 | Encrypt transmission of cardholder data | ✅ |
| 6 | Develop and maintain secure systems | ✅ |
| 10 | Track and monitor all access | ✅ |
| 10.1 | Implement audit trails | ✅ |
| 10.2 | Automated audit trails | ✅ |
| 10.5 | Secure audit trails | ✅ |

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_CLOUD_PROJECT` | GCP project ID | `casper-project` |
| `KMS_LOCATION` | KMS region | `global` |
| `NODE_ENV` | Environment | `development` |

### Configuration Options

```typescript
const config = {
  projectId: 'my-project',
  location: 'global',
  environment: 'production',
  keyRotationPeriodDays: 90,
  maxKeyVersions: 10,
  autoRotationEnabled: true,
  hsmProtectionEnabled: true
};
```

## Integration with Plaid Service

The financial encryption system integrates seamlessly with the existing Plaid integration:

```typescript
import { encryptAccountData, decryptAccountData } from '@casper/integrations/plaid/utils/encryption';
import { createFieldEncryptionService } from '@casper/financial/encryption';

const encryption = createFieldEncryptionService();

// Encrypt Plaid account data
const encrypted = await encryptAccountData(
  { account_id: 'acc_123', balances: { current: 1000 } },
  encryption,
  { userId: 'user-123', itemId: 'item-456' }
);

// Decrypt Plaid account data
const decrypted = await decryptAccountData(encrypted, encryption);
```

## Testing

Run the financial encryption tests:

```bash
# Run all financial encryption tests
npm test -- --config tests/financial/jest.config.js

# Run with coverage
npm test -- --config tests/financial/jest.config.js --coverage
```

## Security Best Practices

1. **Never log plaintext financial data** - Always use the audit logger for encryption/decryption events
2. **Rotate keys regularly** - Use the automatic key rotation feature
3. **Use HSM protection** - Enable HSM for critical keys (PAN, SSN, CVV)
4. **Enforce TLS 1.2+** - Use the transmission security middleware
5. **Monitor audit logs** - Regularly review access patterns and anomalies
6. **Run compliance checks** - Schedule regular PCI DSS compliance validation

## License

Internal use only - Casper Project
