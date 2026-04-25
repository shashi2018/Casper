/**
 * Encryption Service Unit Tests
 * 
 * Tests for src/utils/encryption/service.ts
 * 
 * Coverage:
 * - EncryptionService class
 * - encrypt() / decrypt() methods
 * - encryptWithEnvelope() / decryptWithEnvelope() methods
 * - User data encryption methods
 * - Financial data encryption methods
 * - API key encryption methods
 * - Secret Manager integration methods
 * - Utility methods
 * - Error handling
 */

import { EncryptionService, createEncryptionService } from '../../src/utils/encryption/service';
import {
  DataClassification,
  ComplianceFramework,
  EncryptionError,
  EncryptionErrorType
} from '../../src/utils/encryption/types';
import { MockKmsClient, MockSecretManagerClient, MockLogger, TestDataGenerator } from '../mocks';

// Mock the modules
jest.mock('../../src/utils/encryption/kms-client', () => {
  const { MockKmsClient } = jest.requireActual('../mocks');
  return {
    KmsClient: MockKmsClient,
    createKmsClient: jest.fn().mockImplementation(() => new MockKmsClient())
  };
});

jest.mock('../../src/utils/secrets/secret-manager', () => {
  const { MockSecretManagerClient } = jest.requireActual('../mocks');
  return {
    SecretManagerClient: MockSecretManagerClient,
    createSecretManagerClient: jest.fn().mockImplementation(() => new MockSecretManagerClient())
  };
});

describe('EncryptionService', () => {
  let encryptionService: EncryptionService;
  let mockKmsClient: MockKmsClient;
  let mockSecretClient: MockSecretManagerClient;
  let mockLogger: MockLogger;
  let config: any;

  beforeEach(() => {
    mockKmsClient = new MockKmsClient();
    mockSecretClient = new MockSecretManagerClient();
    mockLogger = new MockLogger();
    config = TestDataGenerator.generateConfig();

    // Create service with mocked dependencies
    encryptionService = new EncryptionService(config, mockLogger);
  });

  afterEach(async () => {
    if (encryptionService) {
      await encryptionService.close();
    }
    mockLogger.reset();
  });

  describe('constructor()', () => {
    it('should create encryption service with valid config', () => {
      expect(encryptionService).toBeDefined();
    });

    it('should throw error for invalid config', () => {
      const invalidConfig = {
        ...config,
        kms: { ...config.kms, projectId: '' }
      };

      expect(() => new EncryptionService(invalidConfig, mockLogger))
        .toThrow(EncryptionError);
    });

    it('should create service from environment string', () => {
      const service = new EncryptionService('test', mockLogger);
      expect(service).toBeDefined();
    });
  });

  describe('initialize()', () => {
    it('should initialize the service', async () => {
      await expect(encryptionService.initialize()).resolves.not.toThrow();
    });

    it('should be idempotent', async () => {
      await encryptionService.initialize();
      await encryptionService.initialize();
      // Should not throw
    });
  });

  describe('encrypt() / decrypt()', () => {
    it('should encrypt and decrypt user data', async () => {
      const plaintext = 'user-data-to-encrypt';
      const encrypted = await encryptionService.encrypt(plaintext, DataClassification.USER_DATA);
      const decrypted = await encryptionService.decrypt(encrypted.ciphertext, DataClassification.USER_DATA);
      
      expect(decrypted.plaintext.toString()).toBe(plaintext);
    });

    it('should encrypt and decrypt financial data', async () => {
      const plaintext = 'financial-data-to-encrypt';
      const encrypted = await encryptionService.encrypt(plaintext, DataClassification.FINANCIAL_DATA);
      const decrypted = await encryptionService.decrypt(encrypted.ciphertext, DataClassification.FINANCIAL_DATA);
      
      expect(decrypted.plaintext.toString()).toBe(plaintext);
    });

    it('should encrypt and decrypt API keys', async () => {
      const plaintext = 'api-key-to-encrypt';
      const encrypted = await encryptionService.encrypt(plaintext, DataClassification.API_KEYS);
      const decrypted = await encryptionService.decrypt(encrypted.ciphertext, DataClassification.API_KEYS);
      
      expect(decrypted.plaintext.toString()).toBe(plaintext);
    });

    it('should throw error for unsupported classification', async () => {
      await expect(encryptionService.encrypt('data', DataClassification.GENERAL))
        .rejects.toThrow(EncryptionError);
    });
  });

  describe('encryptWithEnvelope() / decryptWithEnvelope()', () => {
    it('should encrypt and decrypt with envelope encryption', async () => {
      const plaintext = 'sensitive-data';
      const encrypted = await encryptionService.encryptWithEnvelope(plaintext, DataClassification.USER_DATA);
      const decrypted = await encryptionService.decryptWithEnvelope(encrypted);
      
      expect(decrypted.plaintext.toString()).toBe(plaintext);
    });
  });

  describe('createSerializedEnvelope() / parseAndDecryptEnvelope()', () => {
    it('should create and parse serialized envelope', async () => {
      const plaintext = 'data-for-envelope';
      const envelope = await encryptionService.createSerializedEnvelope(plaintext, DataClassification.USER_DATA);
      const decrypted = await encryptionService.parseAndDecryptEnvelope(envelope, DataClassification.USER_DATA);
      
      expect(decrypted.toString()).toBe(plaintext);
    });
  });

  describe('User Data Methods', () => {
    it('should encrypt and decrypt user PII', async () => {
      const pii = TestDataGenerator.generateUserPii();
      const encrypted = await encryptionService.encryptUserPii(pii);
      const decrypted = await encryptionService.decryptUserPii(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(pii);
    });

    it('should encrypt user session data', async () => {
      const sessionData = JSON.stringify({ sessionId: 'abc123' });
      const encrypted = await encryptionService.encryptUserSession(sessionData);
      
      expect(encrypted.ciphertext).toBeDefined();
    });
  });

  describe('Financial Data Methods', () => {
    it('should encrypt and decrypt payment data', async () => {
      const paymentData = TestDataGenerator.generateFinancialData();
      const encrypted = await encryptionService.encryptPaymentData(paymentData);
      const decrypted = await encryptionService.decryptPaymentData(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(paymentData);
    });

    it('should encrypt transaction data', async () => {
      const transactionData = JSON.stringify({ amount: 100 });
      const encrypted = await encryptionService.encryptTransaction(transactionData);
      
      expect(encrypted.ciphertext).toBeDefined();
    });
  });

  describe('API Key Methods', () => {
    it('should encrypt and decrypt API key', async () => {
      const apiKey = TestDataGenerator.generateApiKey();
      const encrypted = await encryptionService.encryptApiKey(apiKey);
      const decrypted = await encryptionService.decryptApiKey(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(apiKey);
    });

    it('should encrypt OAuth signing key', async () => {
      const oauthKey = TestDataGenerator.generateOAuthSigningKey();
      const encrypted = await encryptionService.encryptOAuthSigningKey(oauthKey);
      
      expect(encrypted.ciphertext).toBeDefined();
    });
  });

  describe('Secret Manager Methods', () => {
    it('should access secret', async () => {
      const secret = await encryptionService.accessSecret('db-password');
      
      expect(secret).toBeDefined();
      expect(secret.secretName).toBe('db-password');
    });

    it('should add secret version', async () => {
      const version = await encryptionService.addSecretVersion('db-password', 'new-password');
      
      expect(version).toBeDefined();
      expect(version.payload).toBe('new-password');
    });

    it('should get cached secret', async () => {
      const cached = await encryptionService.getCachedSecret('db-password');
      
      expect(cached).toBeNull(); // Caching disabled in test config
    });

    it('should invalidate secret cache', async () => {
      expect(() => encryptionService.invalidateSecretCache('db-password')).not.toThrow();
    });

    it('should register rotation listener', async () => {
      const listener = jest.fn();
      expect(() => encryptionService.onSecretRotation('db-password', listener)).not.toThrow();
    });
  });

  describe('Utility Methods', () => {
    it('should get compliance frameworks', () => {
      const frameworks = encryptionService.getComplianceFrameworks(DataClassification.USER_DATA);
      
      expect(frameworks).toContain(ComplianceFramework.GDPR);
      expect(frameworks).toContain(ComplianceFramework.CCPA);
    });

    it('should get key resource ID', () => {
      const resourceId = encryptionService.getKeyResourceId(DataClassification.USER_DATA);
      
      expect(resourceId).toContain('user-data-keyring');
    });

    it('should get configuration', () => {
      const retrievedConfig = encryptionService.getConfig();
      
      expect(retrievedConfig).toBeDefined();
      expect(retrievedConfig.environment).toBe('test');
    });
  });

  describe('close()', () => {
    it('should close the service', async () => {
      await expect(encryptionService.close()).resolves.not.toThrow();
    });
  });

  describe('createEncryptionService()', () => {
    it('should create service using factory function', () => {
      const service = createEncryptionService(config, mockLogger);
      
      expect(service).toBeInstanceOf(EncryptionService);
    });
  });
});
