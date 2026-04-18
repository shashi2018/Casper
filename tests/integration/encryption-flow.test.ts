/**
 * Integration Tests - End-to-End Encryption Flow
 * 
 * Tests complete encryption/decryption cycles using the full service stack.
 * These tests verify the integration between all components.
 * 
 * Coverage:
 * - Full encryption/decryption cycles
 * - Cross-service communication patterns
 * - Database integration patterns
 * - Performance benchmarks
 */

import { EncryptionService } from '../../src/utils/encryption/service';
import {
  DataClassification,
  ComplianceFramework,
  EncryptionError
} from '../../src/utils/encryption/types';
import { MockKmsClient, MockSecretManagerClient, MockLogger, TestDataGenerator } from '../mocks';

describe('Integration: End-to-End Encryption Flow', () => {
  let encryptionService: EncryptionService;
  let mockLogger: MockLogger;
  let config: any;

  beforeEach(() => {
    mockLogger = new MockLogger();
    config = TestDataGenerator.generateConfig();
    encryptionService = new EncryptionService(config, mockLogger);
  });

  afterEach(async () => {
    await encryptionService.close();
    mockLogger.reset();
  });

  describe('Full Encryption/Decryption Cycles', () => {
    it('should complete full cycle for user PII data', async () => {
      const originalData = TestDataGenerator.generateUserPii();
      
      // Encrypt
      const encrypted = await encryptionService.encryptUserPii(originalData, {
        userId: 'user-123',
        purpose: 'storage'
      });
      
      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.dataClassification).toBe(DataClassification.USER_DATA);
      
      // Decrypt
      const decrypted = await encryptionService.decryptUserPii(encrypted.ciphertext, {
        userId: 'user-123',
        purpose: 'retrieval'
      });
      
      expect(decrypted.plaintext.toString()).toBe(originalData);
    });

    it('should complete full cycle for payment data', async () => {
      const originalData = TestDataGenerator.generateFinancialData();
      
      const encrypted = await encryptionService.encryptPaymentData(originalData, {
        transactionId: 'txn-456'
      });
      
      const decrypted = await encryptionService.decryptPaymentData(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(originalData);
    });

    it('should complete full cycle for API keys', async () => {
      const originalData = TestDataGenerator.generateApiKey();
      
      const encrypted = await encryptionService.encryptApiKey(originalData);
      const decrypted = await encryptionService.decryptApiKey(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(originalData);
    });

    it('should complete full cycle with envelope encryption', async () => {
      const originalData = 'sensitive-data-for-envelope';
      
      const encrypted = await encryptionService.encryptWithEnvelope(
        originalData,
        DataClassification.FINANCIAL_DATA
      );
      
      expect(encrypted.encryptedData).toBeDefined();
      expect(encrypted.encryptedDek).toBeDefined();
      expect(encrypted.kekResourceId).toBeDefined();
      
      const decrypted = await encryptionService.decryptWithEnvelope(encrypted);
      
      expect(decrypted.plaintext.toString()).toBe(originalData);
    });

    it('should complete full cycle with serialized envelope', async () => {
      const originalData = Buffer.from('binary-data-for-envelope');
      
      const envelope = await encryptionService.createSerializedEnvelope(
        originalData,
        DataClassification.USER_DATA
      );
      
      expect(Buffer.isBuffer(envelope)).toBe(true);
      expect(envelope.length).toBeGreaterThan(0);
      
      const decrypted = await encryptionService.parseAndDecryptEnvelope(
        envelope,
        DataClassification.USER_DATA
      );
      
      expect(decrypted.equals(originalData)).toBe(true);
    });
  });

  describe('Cross-Service Communication Patterns', () => {
    it('should encrypt data in one service and decrypt in another', async () => {
      // Simulate Service A encrypting data
      const serviceAConfig = TestDataGenerator.generateConfig({ environment: 'service-a' } as any);
      const serviceA = new EncryptionService(serviceAConfig, new MockLogger());
      
      const data = 'cross-service-message';
      const encrypted = await serviceA.encryptUserPii(data);
      
      await serviceA.close();
      
      // Simulate Service B decrypting data
      const serviceBConfig = TestDataGenerator.generateConfig({ environment: 'service-b' } as any);
      const serviceB = new EncryptionService(serviceBConfig, new MockLogger());
      
      const decrypted = await serviceB.decryptUserPii(encrypted.ciphertext);
      
      expect(decrypted.plaintext.toString()).toBe(data);
      
      await serviceB.close();
    });

    it('should handle concurrent encryption operations', async () => {
      const dataItems = Array.from({ length: 10 }, (_, i) => `data-${i}`);
      
      const encryptPromises = dataItems.map(data =>
        encryptionService.encryptUserPii(data)
      );
      
      const encryptedResults = await Promise.all(encryptPromises);
      
      expect(encryptedResults).toHaveLength(10);
      
      // Decrypt all
      const decryptPromises = encryptedResults.map(result =>
        encryptionService.decryptUserPii(result.ciphertext)
      );
      
      const decryptedResults = await Promise.all(decryptPromises);
      
      decryptedResults.forEach((result, index) => {
        expect(result.plaintext.toString()).toBe(dataItems[index]);
      });
    });
  });

  describe('Database Integration Patterns', () => {
    interface EncryptedRecord {
      id: string;
      encryptedField: string;
      keyResourceId: string;
      timestamp: string;
      classification: string;
    }

    it('should encrypt and store database record', async () => {
      const record = {
        id: 'record-1',
        sensitiveField: 'sensitive-value',
        createdAt: new Date().toISOString()
      };

      // Encrypt sensitive field
      const encrypted = await encryptionService.encryptUserPii(record.sensitiveField);
      
      const storedRecord: EncryptedRecord = {
        id: record.id,
        encryptedField: encrypted.ciphertext,
        keyResourceId: encrypted.keyResourceId,
        timestamp: encrypted.timestamp.toISOString(),
        classification: encrypted.dataClassification
      };

      expect(storedRecord.encryptedField).toBeDefined();
      expect(storedRecord.keyResourceId).toBeDefined();
      expect(storedRecord.classification).toBe(DataClassification.USER_DATA);

      // Retrieve and decrypt
      const retrievedRecord = storedRecord;
      const decrypted = await encryptionService.decryptUserPii(retrievedRecord.encryptedField);

      expect(decrypted.plaintext.toString()).toBe(record.sensitiveField);
    });

    it('should handle multiple encrypted fields in a record', async () => {
      const record = {
        id: 'record-2',
        ssn: '123-45-6789',
        creditCard: '4111111111111111'
      };

      const encryptedSsn = await encryptionService.encryptUserPii(record.ssn);
      const encryptedCard = await encryptionService.encryptPaymentData(record.creditCard);

      const storedRecord = {
        id: record.id,
        encryptedSsn: encryptedSsn.ciphertext,
        encryptedCard: encryptedCard.ciphertext
      };

      // Decrypt both fields
      const decryptedSsn = await encryptionService.decryptUserPii(storedRecord.encryptedSsn);
      const decryptedCard = await encryptionService.decryptPaymentData(storedRecord.encryptedCard);

      expect(decryptedSsn.plaintext.toString()).toBe(record.ssn);
      expect(decryptedCard.plaintext.toString()).toBe(record.creditCard);
    });
  });
});

describe('Integration: Performance Benchmarks', () => {
  let encryptionService: EncryptionService;
  let mockLogger: MockLogger;
  let config: any;

  beforeEach(() => {
    mockLogger = new MockLogger();
    config = TestDataGenerator.generateConfig();
    encryptionService = new EncryptionService(config, mockLogger);
  });

  afterEach(async () => {
    await encryptionService.close();
  });

  describe('Encryption Performance', () => {
    it('should encrypt small data within acceptable time', async () => {
      const data = 'small-data';
      const startTime = Date.now();
      
      await encryptionService.encryptUserPii(data);
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });

    it('should encrypt large data within acceptable time', async () => {
      const data = TestDataGenerator.generateString(10000); // 10KB
      const startTime = Date.now();
      
      await encryptionService.encryptUserPii(data);
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
    });

    it('should handle 100 encryption operations within acceptable time', async () => {
      const data = 'performance-test-data';
      const startTime = Date.now();
      
      for (let i = 0; i < 100; i++) {
        await encryptionService.encryptUserPii(data);
      }
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(30000); // Should complete within 30 seconds
    });
  });

  describe('Decryption Performance', () => {
    it('should decrypt data within acceptable time', async () => {
      const data = 'data-to-decrypt';
      const encrypted = await encryptionService.encryptUserPii(data);
      
      const startTime = Date.now();
      await encryptionService.decryptUserPii(encrypted.ciphertext);
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(1000);
    });
  });

  describe('Envelope Encryption Performance', () => {
    it('should complete envelope encryption within acceptable time', async () => {
      const data = 'envelope-test-data';
      const startTime = Date.now();
      
      await encryptionService.encryptWithEnvelope(data, DataClassification.USER_DATA);
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(2000);
    });
  });
});
