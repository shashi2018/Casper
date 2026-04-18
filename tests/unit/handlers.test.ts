/**
 * Data Classification Handlers Unit Tests
 * 
 * Tests for src/utils/encryption/handlers/index.ts
 * 
 * Coverage:
 * - UserDataEncryption class
 * - FinancialDataEncryption class
 * - ApiKeyEncryption class
 * - BaseDataClassificationHandler class
 * - createDataClassificationHandlers() factory
 * - Compliance framework validation
 * - Error handling
 */

import {
  UserDataEncryption,
  FinancialDataEncryption,
  ApiKeyEncryption,
  createDataClassificationHandlers
} from '../../src/utils/encryption/handlers';
import {
  DataClassification,
  ComplianceFramework,
  EncryptionError,
  EncryptionErrorType
} from '../../src/utils/encryption/types';
import { MockKmsClient, MockLogger } from '../mocks';

describe('Data Classification Handlers', () => {
  let kmsClient: MockKmsClient;
  let logger: MockLogger;
  const projectId = 'test-project';
  const environment = 'test';

  beforeEach(() => {
    kmsClient = new MockKmsClient();
    logger = new MockLogger();
  });

  afterEach(async () => {
    await kmsClient.close();
    logger.reset();
  });

  describe('UserDataEncryption', () => {
    let handler: UserDataEncryption;

    beforeEach(() => {
      handler = new UserDataEncryption(kmsClient, logger, projectId, environment);
    });

    it('should have correct classification', () => {
      expect(handler.classification).toBe(DataClassification.USER_DATA);
    });

    it('should have correct compliance frameworks', () => {
      expect(handler.complianceFrameworks).toContain(ComplianceFramework.GDPR);
      expect(handler.complianceFrameworks).toContain(ComplianceFramework.CCPA);
    });

    describe('encryptUserPii()', () => {
      it('should encrypt user PII data', async () => {
        const pii = JSON.stringify({ name: 'John Doe', ssn: '123-45-6789' });
        const result = await handler.encryptUserPii(pii);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
        expect(result.dataClassification).toBe(DataClassification.USER_DATA);
      });

      it('should encrypt user PII with context', async () => {
        const pii = 'sensitive-user-data';
        const context = { userId: 'user-123', purpose: 'registration' };
        const result = await handler.encryptUserPii(pii, context);
        
        expect(result).toBeDefined();
        expect(logger.auditCalls.length).toBeGreaterThan(0);
      });
    });

    describe('decryptUserPii()', () => {
      it('should decrypt user PII data', async () => {
        const pii = JSON.stringify({ name: 'John Doe', ssn: '123-45-6789' });
        const encrypted = await handler.encryptUserPii(pii);
        const decrypted = await handler.decryptUserPii(encrypted.ciphertext);
        
        expect(decrypted.plaintext.toString()).toBe(pii);
      });
    });

    describe('encryptUserSession()', () => {
      it('should encrypt user session data', async () => {
        const sessionData = JSON.stringify({ sessionId: 'abc123', expiresAt: '2024-01-01' });
        const result = await handler.encryptUserSession(sessionData);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
        expect(result.dataClassification).toBe(DataClassification.USER_DATA);
      });
    });
  });

  describe('FinancialDataEncryption', () => {
    let handler: FinancialDataEncryption;

    beforeEach(() => {
      handler = new FinancialDataEncryption(kmsClient, logger, projectId, environment);
    });

    it('should have correct classification', () => {
      expect(handler.classification).toBe(DataClassification.FINANCIAL_DATA);
    });

    it('should have correct compliance frameworks', () => {
      expect(handler.complianceFrameworks).toContain(ComplianceFramework.PCI_DSS);
      expect(handler.complianceFrameworks).toContain(ComplianceFramework.SOX);
    });

    describe('encryptPaymentData()', () => {
      it('should encrypt payment data', async () => {
        const paymentData = JSON.stringify({
          cardNumber: '4111111111111111',
          expiryDate: '12/25',
          cvv: '123'
        });
        const result = await handler.encryptPaymentData(paymentData);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
        expect(result.dataClassification).toBe(DataClassification.FINANCIAL_DATA);
      });

      it('should encrypt payment data with context', async () => {
        const paymentData = 'payment-data';
        const context = { transactionId: 'txn-123', amount: 100.00 };
        const result = await handler.encryptPaymentData(paymentData, context as any);
        
        expect(result).toBeDefined();
      });
    });

    describe('decryptPaymentData()', () => {
      it('should decrypt payment data', async () => {
        const paymentData = JSON.stringify({ cardNumber: '4111111111111111' });
        const encrypted = await handler.encryptPaymentData(paymentData);
        const decrypted = await handler.decryptPaymentData(encrypted.ciphertext);
        
        expect(decrypted.plaintext.toString()).toBe(paymentData);
      });
    });

    describe('encryptTransaction()', () => {
      it('should encrypt transaction data', async () => {
        const transactionData = JSON.stringify({
          from: 'account-1',
          to: 'account-2',
          amount: 500.00
        });
        const result = await handler.encryptTransaction(transactionData);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
      });
    });
  });

  describe('ApiKeyEncryption', () => {
    let handler: ApiKeyEncryption;

    beforeEach(() => {
      handler = new ApiKeyEncryption(kmsClient, logger, projectId, environment);
    });

    it('should have correct classification', () => {
      expect(handler.classification).toBe(DataClassification.API_KEYS);
    });

    it('should have correct compliance frameworks', () => {
      expect(handler.complianceFrameworks).toContain(ComplianceFramework.SOC2);
    });

    describe('encryptApiKey()', () => {
      it('should encrypt API key', async () => {
        const apiKey = 'sk-test-1234567890abcdef';
        const result = await handler.encryptApiKey(apiKey);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
        expect(result.dataClassification).toBe(DataClassification.API_KEYS);
      });
    });

    describe('decryptApiKey()', () => {
      it('should decrypt API key', async () => {
        const apiKey = 'sk-test-1234567890abcdef';
        const encrypted = await handler.encryptApiKey(apiKey);
        const decrypted = await handler.decryptApiKey(encrypted.ciphertext);
        
        expect(decrypted.plaintext.toString()).toBe(apiKey);
      });
    });

    describe('encryptOAuthSigningKey()', () => {
      it('should encrypt OAuth signing key', async () => {
        const oauthKey = 'oauth-signing-key-abcdef123456';
        const result = await handler.encryptOAuthSigningKey(oauthKey);
        
        expect(result).toBeDefined();
        expect(result.ciphertext).toBeDefined();
        expect(result.dataClassification).toBe(DataClassification.API_KEYS);
      });
    });
  });

  describe('createDataClassificationHandlers()', () => {
    it('should create all handlers', () => {
      const handlers = createDataClassificationHandlers(kmsClient, logger, projectId, environment);
      
      expect(handlers.userData).toBeInstanceOf(UserDataEncryption);
      expect(handlers.financialData).toBeInstanceOf(FinancialDataEncryption);
      expect(handlers.apiKey).toBeInstanceOf(ApiKeyEncryption);
    });

    it('should create handlers with correct classifications', () => {
      const handlers = createDataClassificationHandlers(kmsClient, logger, projectId, environment);
      
      expect(handlers.userData.classification).toBe(DataClassification.USER_DATA);
      expect(handlers.financialData.classification).toBe(DataClassification.FINANCIAL_DATA);
      expect(handlers.apiKey.classification).toBe(DataClassification.API_KEYS);
    });
  });

  describe('Error Handling', () => {
    it('should throw EncryptionError on encryption failure', async () => {
      kmsClient.shouldFail = true;
      const handler = new UserDataEncryption(kmsClient, logger, projectId, environment);
      
      await expect(handler.encryptUserPii('test-data'))
        .rejects.toThrow(EncryptionError);
    });

    it('should throw EncryptionError on decryption failure', async () => {
      kmsClient.shouldFail = true;
      const handler = new UserDataEncryption(kmsClient, logger, projectId, environment);
      
      await expect(handler.decryptUserPii('invalid-base64'))
        .rejects.toThrow(EncryptionError);
    });
  });
});
