# Casper AI Personal Assistant - Testing Guide

## Overview

The Casper project has a comprehensive test suite covering all implemented components. This guide explains how to run tests for each module and what each test suite validates.

## Prerequisites

Before running tests, ensure you have:
- Node.js 18+ installed
- npm or yarn package manager
- TypeScript installed globally
- Access to the project's `tests/` directory

## Running All Tests

### Full Test Suite
```bash
cd tests
npm install
npm test
```

### Test with Coverage Report
```bash
npm run test:coverage
```

### CI/CD Mode (with JUnit output)
```bash
npm run test:ci
```

## Module-Specific Tests

### 1. Bot Tests (`tests/bot/`)
Tests the Telegram bot framework including command parsing and webhook validation.

```bash
# Run all bot tests
cd tests
npm test -- --testPathPattern=bot

# Run specific bot unit tests
npm test -- --testPathPattern=bot/unit/command-parser
npm test -- --testPathPattern=bot/unit/webhook-validator
```

**What's Tested:**
- Command parsing and routing
- Webhook signature validation
- Error handling and logging
- Rate limiting middleware

### 2. Financial Tests (`tests/financial/`)
Tests financial integration including categorization, dashboard, and encryption.

```bash
# Run all financial tests
npm test -- --testPathPattern=financial

# Run specific financial tests
npm test -- --testPathPattern=financial/categorization
npm test -- --testPathPattern=financial/dashboard
npm test -- --testPathPattern=financial/encryption
```

**What's Tested:**
- Transaction categorization engine accuracy
- Dashboard data aggregation and formatting
- Financial data encryption/decryption
- PCI DSS compliance validation

### 3. Integration Tests (`tests/integration/`)
Tests integration flows between components.

```bash
# Run all integration tests
npm test -- --testPathPattern=integration

# Run specific integration tests
npm test -- --testPathPattern=integration/encryption-flow
npm test -- --testPathPattern=integration/secret-manager
npm test -- --testPathPattern=integration/google
```

**What's Tested:**
- Encryption flow end-to-end
- Secret Manager integration
- Google OAuth client flow
- Cross-component data flow

### 4. ML Tests (`tests/ml/`)
Tests machine learning models including investment analysis and NLP pipeline.

```bash
# Run all ML tests
npm test -- --testPathPattern=ml

# Run specific ML tests
npm test -- --testPathPattern=ml/investment
npm test -- --testPathPattern=ml/nlp
```

**What's Tested:**
- Investment portfolio analysis algorithms
- Risk assessment calculations (VaR, CVaR)
- Rebalancing recommendations
- NLP pipeline (intent classification, sentiment analysis)
- Content summarization accuracy

### 5. Security Tests (`tests/security/`)
Tests security validation and compliance.

```bash
# Run security tests
npm test -- --testPathPattern=security
```

**What's Tested:**
- Encryption key management
- Access control validation
- Security policy compliance
- Vulnerability validation

### 6. Terraform Tests (`tests/terraform/`)
Tests Terraform infrastructure configuration.

```bash
# Run Terraform validation tests
npm test -- --testPathPattern=terraform
```

**What's Tested:**
- Terraform configuration syntax
- Module dependency validation
- Resource naming conventions
- Security policy compliance

### 7. Unit Tests (`tests/unit/`)
Tests core utility functions and services.

```bash
# Run all unit tests
npm test -- --testPathPattern=unit

# Run specific unit tests
npm test -- --testPathPattern=unit/config
npm test -- --testPathPattern=unit/envelope
npm test -- --testPathPattern=unit/kms-client
npm test -- --testPathPattern=unit/secret-manager
```

**What's Tested:**
- Configuration management
- Envelope encryption utilities
- KMS client operations
- Secret Manager operations
- Service handlers

### 8. User Management Tests (`tests/users/`)
Tests user management system functionality.

```bash
# Run user management tests
npm test -- --testPathPattern=users
```

**What's Tested:**
- User registration and authentication
- Profile management
- GDPR compliance features
- Audit logging

## Test Configuration

### Jest Configuration
The project uses Jest with TypeScript support via `ts-jest`. Configuration is in:
- `tests/jest.config.js` - Main configuration
- `tests/tsconfig.test.json` - TypeScript test configuration
- `tests/setup.ts` - Test setup and mocks

### Environment Variables
Some tests require environment variables:
```bash
# Set required environment variables
export CASPER_ENVIRONMENT=test
export GCP_PROJECT_ID=test-project
export KMS_KEY_RING=test-keyring
export KMS_CRYPTO_KEY=test-key
```

## Running Tests in Development

### Watch Mode
For continuous testing during development:
```bash
npm run test:watch
```

### Single Test File
To run a specific test file:
```bash
npm test -- tests/financial/categorization/categorization-engine.test.ts
```

### Test with Verbose Output
```bash
npm test -- --verbose
```

### Test with Specific Pattern
```bash
npm test -- --testNamePattern="should encrypt financial data"
```

## Continuous Integration

The test suite is designed to run in CI/CD pipelines:
- All tests run on every pull request
- Coverage reports are generated automatically
- JUnit XML output for integration with CI systems
- Performance tests run separately to avoid slowing down CI

## Troubleshooting

### Common Issues

1. **TypeScript Compilation Errors**
   ```bash
   npm run type-check
   ```

2. **Missing Dependencies**
   ```bash
   cd tests && npm install
   ```

3. **Environment Variable Issues**
   - Check `tests/setup.ts` for required variables
   - Use `.env.test` file for local testing

4. **Test Timeout Issues**
   ```bash
   npm test -- --testTimeout=30000
   ```

### Test Coverage Requirements
- Minimum 80% code coverage for all new code
- 100% coverage for security-critical components
- All tests must pass before merging

## Next Steps

After running tests successfully:
1. Review coverage reports in `tests/coverage/`
2. Check JUnit results in `test-results/junit.xml`
3. Address any failing tests before deployment
4. Run security tests specifically for compliance validation

For questions about specific tests, refer to the test file comments or the module's README.md.