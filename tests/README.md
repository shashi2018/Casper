# Casper Encryption & Secret Manager Test Suite

Comprehensive testing and validation infrastructure for the Cloud KMS and Secret Manager implementation in the Casper project.

## 📋 Table of Contents

- [Overview](#overview)
- [Test Structure](#test-structure)
- [Getting Started](#getting-started)
- [Running Tests](#running-tests)
- [Test Coverage](#test-coverage)
- [Test Categories](#test-categories)
  - [Unit Tests](#unit-tests)
  - [Integration Tests](#integration-tests)
  - [Terraform Validation](#terraform-validation)
  - [Security Validation](#security-validation)
- [Mock Infrastructure](#mock-infrastructure)
- [CI/CD Integration](#cicd-integration)
- [Adding New Tests](#adding-new-tests)

## Overview

This test suite provides comprehensive coverage for the Casper encryption and secret management implementation, including:

- **Unit Tests**: Test individual components in isolation with proper mocking
- **Integration Tests**: Test end-to-end encryption flows and service interactions
- **Terraform Validation**: Validate infrastructure-as-code configurations
- **Security Tests**: Verify security controls, compliance, and access controls

### Coverage Targets

| Metric | Target |
|--------|--------|
| Branch Coverage | ≥ 80% |
| Function Coverage | ≥ 85% |
| Line Coverage | ≥ 85% |
| Statement Coverage | ≥ 85% |

## Test Structure

```
tests/
├── mocks/                    # Mock implementations
│   └── index.ts              # Mock KMS, Secret Manager, Logger
├── unit/                     # Unit tests
│   ├── config.test.ts        # Configuration tests
│   ├── kms-client.test.ts    # KMS client tests
│   ├── secret-manager.test.ts # Secret Manager tests
│   ├── envelope.test.ts      # Envelope encryption tests
│   ├── handlers.test.ts      # Data classification handler tests
│   └── service.test.ts       # Encryption service tests
├── integration/              # Integration tests
│   ├── encryption-flow.test.ts # End-to-end encryption
│   └── secret-manager.test.ts # Secret Manager integration
├── terraform/                # Terraform validation
│   └── terraform-validation.test.ts
├── security/                 # Security validation
│   └── security-validation.test.ts
├── setup.ts                  # Jest setup file
├── jest.config.js            # Jest configuration
├── tsconfig.test.json        # TypeScript configuration
└── package.json              # Test dependencies
```

## Getting Started

### Prerequisites

- Node.js 18.x or higher
- npm 9.x or higher

### Installation

```bash
cd tests
npm install
```

## Running Tests

### Run All Tests

```bash
npm test
```

### Run Specific Test Categories

```bash
# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration

# Security tests only
npm run test:security

# Terraform validation only
npm run test:terraform

# Performance tests only
npm run test:performance
```

### Run with Coverage

```bash
npm run test:coverage
```

Coverage reports are generated in:
- `coverage/lcov-report/index.html` - HTML report
- `coverage/coverage-summary.json` - JSON summary
- `coverage/cobertura-coverage.xml` - Cobertura format for CI

### Watch Mode

```bash
npm run test:watch
```

### CI Mode

```bash
npm run test:ci
```

## Test Categories

### Unit Tests

Unit tests verify individual components in isolation using mock implementations.

#### Configuration Tests (`unit/config.test.ts`)

- Environment-specific configurations (dev, staging, prod, test)
- Configuration validation and error handling
- Key resource ID generation
- Secret resource ID generation
- Compliance framework mappings

#### KMS Client Tests (`unit/kms-client.test.ts`)

- encrypt() / decrypt() operations
- wrapKey() / unwrapKey() operations
- generateDek() with various key sizes
- getKeyMetadata() retrieval
- Retry logic and error handling
- Client lifecycle (open/close)

#### Secret Manager Tests (`unit/secret-manager.test.ts`)

- Secret access and version management
- Caching behavior and TTL
- Secret rotation handling
- Cache invalidation
- Error handling and recovery

#### Envelope Encryption Tests (`unit/envelope.test.ts`)

- DEK generation and wrapping
- AES-256-GCM encryption
- Serialized envelope creation/parsing
- Buffer clearing verification

#### Data Classification Handler Tests (`unit/handlers.test.ts`)

- User data encryption (GDPR/CCPA)
- Financial data encryption (PCI-DSS/SOX)
- API key encryption (SOC2)
- Handler factory function

#### Encryption Service Tests (`unit/service.test.ts`)

- Unified encryption service
- All data classification methods
- Secret Manager integration
- Utility methods

### Integration Tests

Integration tests verify end-to-end flows across multiple components.

#### Encryption Flow Tests (`integration/encryption-flow.test.ts`)

- Full encryption/decryption cycles
- Cross-service communication patterns
- Database integration patterns
- Performance benchmarks

#### Secret Manager Integration Tests (`integration/secret-manager.test.ts`)

- Secret storage and retrieval
- Secret rotation handling
- Cache behavior verification
- Secret lifecycle management

### Terraform Validation

Tests validate Terraform module configurations:

- Module structure verification
- KMS module configuration
- Secret Manager module configuration
- IAM bindings validation
- Provider configuration
- File structure completeness

### Security Validation

Security-focused tests verify:

- Key rotation behavior
- Access control enforcement
- Compliance framework associations
- Encryption algorithm validation
- Error handling security
- Secret Manager security

## Mock Infrastructure

The test suite includes comprehensive mock implementations:

### MockKmsClient

- Simulates KMS encrypt/decrypt operations
- Simulates key wrap/unwrap operations
- DEK generation with deterministic output
- Configurable failure modes
- Call counting for verification

### MockSecretManagerClient

- Simulates secret storage and retrieval
- Version management
- Caching behavior
- Secret rotation simulation
- Listener notification

### MockLogger

- Captures all log calls
- Audit entry tracking
- Call counting and inspection

### TestDataGenerator

- Generates test data for various scenarios
- Creates valid test configurations
- Generates synthetic PII, financial data, API keys

## CI/CD Integration

Tests are automatically run via GitHub Actions on:

- Push to `main` or `develop` branches
- Pull requests to `main`

### Workflow Jobs

1. **Unit Tests** - Run on Node.js 18.x and 20.x
2. **Integration Tests** - End-to-end validation
3. **Security Tests** - Security validation
4. **Terraform Validation** - Infrastructure validation + `terraform validate`
5. **Coverage Report** - Generate and upload coverage
6. **All Tests Pass** - Gate for PR merges

### Coverage Upload

Coverage reports are uploaded to Codecov for tracking trends.

## Adding New Tests

### Unit Test Template

```typescript
import { ComponentToTest } from '../../src/utils/encryption/component';
import { MockKmsClient, MockLogger } from '../mocks';

describe('ComponentName', () => {
  let component: ComponentToTest;
  let kmsClient: MockKmsClient;
  let logger: MockLogger;

  beforeEach(() => {
    kmsClient = new MockKmsClient();
    logger = new MockLogger();
    component = new ComponentToTest(kmsClient, logger);
  });

  afterEach(async () => {
    await kmsClient.close();
    logger.reset();
  });

  describe('methodName()', () => {
    it('should perform expected behavior', async () => {
      const result = await component.methodName('input');
      expect(result).toBeDefined();
    });

    it('should handle error conditions', async () => {
      kmsClient.shouldFail = true;
      await expect(component.methodName('input'))
        .rejects.toThrow(EncryptionError);
    });
  });
});
```

### Integration Test Template

```typescript
import { EncryptionService } from '../../src/utils/encryption/service';
import { TestDataGenerator } from '../mocks';

describe('Integration: Feature Name', () => {
  let service: EncryptionService;

  beforeEach(() => {
    const config = TestDataGenerator.generateConfig();
    service = new EncryptionService(config);
  });

  afterEach(async () => {
    await service.close();
  });

  it('should complete end-to-end flow', async () => {
    // Test complete flow
  });
});
```

## Troubleshooting

### TypeScript Errors

If you see TypeScript errors for Jest globals, ensure dependencies are installed:

```bash
npm install
```

### Test Timeouts

For long-running tests, increase the timeout:

```typescript
jest.setTimeout(60000);
```

### Verbose Output

Run tests with verbose logging:

```bash
VERBOSE_TESTS=true npm test
```

## Contributing

1. Write tests for new features
2. Maintain or improve coverage thresholds
3. Use descriptive test names
4. Include both positive and negative test cases
5. Use mocks for external dependencies in unit tests
