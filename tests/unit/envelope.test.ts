/**
 * Envelope Encryption Unit Tests
 * 
 * Tests for src/utils/encryption/envelope.ts
 * 
 * Coverage:
 * - encrypt() method
 * - decrypt() method
 * - createSerializedEnvelope() method
 * - parseAndDecryptEnvelope() method
 * - AES-256-GCM encryption
 * - DEK generation and wrapping
 * - Buffer clearing
 * - Error handling
 */

import { EnvelopeEncryption, createEnvelopeEncryption } from '../../src/utils/encryption/envelope';
import { EncryptionError, EncryptionErrorType, DataClassification } from '../../src/utils/encryption/types';
import { MockKmsClient, MockLogger } from '../mocks';

describe('EnvelopeEncryption', () => {
  let envelopeEncryption: EnvelopeEncryption;
  let kmsClient: MockKmsClient;
  let logger: MockLogger;
  const kekResourceId = 'projects/test-project/locations/global/keyRings/test-keyring/cryptoKeys/kek';
  const plaintext = Buffer.from('Sensitive data to encrypt');

  beforeEach(() => {
    kmsClient = new MockKmsClient();
    logger = new MockLogger();
    envelopeEncryption = new EnvelopeEncryption(kmsClient, logger, 32);
  });

  afterEach(async () => {
    await kmsClient.close();
    logger.reset();
  });

  describe('constructor()', () => {
    it('should initialize with default DEK key size', () => {
      const env = new EnvelopeEncryption(kmsClient, logger);
      expect(env).toBeDefined();
    });

    it('should initialize with custom DEK key size', () => {
      const env = new EnvelopeEncryption(kmsClient, logger, 16);
      expect(env).toBeDefined();
    });
  });

  describe('encrypt()', () => {
    it('should encrypt data using envelope encryption', async () => {
      const result = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA);
      
      expect(result).toBeDefined();
      expect(result.encryptedData).toBeDefined();
      expect(result.encryptedDek).toBeDefined();
      expect(result.dekIdentifier).toBeDefined();
      expect(result.kekResourceId).toBe(kekResourceId);
      expect(result.iv).toBeDefined();
      expect(result.authTag).toBeDefined();
      expect(result.dataClassification).toBe(DataClassification.USER_DATA);
    });

    it('should encrypt string data', async () => {
      const result = await envelopeEncryption.encrypt(kekResourceId, 'string data', DataClassification.GENERAL);
      
      expect(result.encryptedData).toBeDefined();
      expect(result.encryptedDek).toBeDefined();
    });

    it('should generate unique DEK identifiers', async () => {
      const result1 = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA);
      const result2 = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA);
      
      expect(result1.dekIdentifier).not.toBe(result2.dekIdentifier);
    });

    it('should log audit entry on success', async () => {
      await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.FINANCIAL_DATA);
      
      const auditEntry = logger.getLastAuditEntry();
      expect(auditEntry?.operation).toBe('encrypt');
      expect(auditEntry?.success).toBe(true);
      expect(auditEntry?.dataClassification).toBe(DataClassification.FINANCIAL_DATA);
    });

    it('should throw EncryptionError on failure', async () => {
      kmsClient.shouldFail = true;
      
      await expect(envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA))
        .rejects.toThrow(EncryptionError);
    });
  });

  describe('decrypt()', () => {
    it('should decrypt data using envelope decryption', async () => {
      const encrypted = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA);
      const result = await envelopeEncryption.decrypt(kekResourceId, encrypted);
      
      expect(result).toBeDefined();
      expect(result.plaintext).toBeDefined();
      expect(result.plaintext.equals(plaintext)).toBe(true);
      expect(result.kekResourceId).toBe(kekResourceId);
    });

    it('should decrypt data encrypted as string', async () => {
      const stringData = 'Hello, World!';
      const encrypted = await envelopeEncryption.encrypt(kekResourceId, stringData, DataClassification.GENERAL);
      const result = await envelopeEncryption.decrypt(kekResourceId, encrypted);
      
      expect(result.plaintext.toString()).toBe(stringData);
    });

    it('should log audit entry on success', async () => {
      const encrypted = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.API_KEYS);
      await envelopeEncryption.decrypt(kekResourceId, encrypted);
      
      const auditEntry = logger.getLastAuditEntry();
      expect(auditEntry?.operation).toBe('decrypt');
      expect(auditEntry?.success).toBe(true);
    });

    it('should throw EncryptionError on failure', async () => {
      kmsClient.shouldFail = true;
      
      const encrypted = await envelopeEncryption.encrypt(kekResourceId, plaintext, DataClassification.USER_DATA);
      kmsClient.shouldFail = true; // Fail during unwrap
      
      await expect(envelopeEncryption.decrypt(kekResourceId, encrypted))
        .rejects.toThrow(EncryptionError);
    });
  });

  describe('createSerializedEnvelope()', () => {
    it('should create serialized envelope', async () => {
      const envelope = await envelopeEncryption.createSerializedEnvelope(
        kekResourceId,
        plaintext,
        DataClassification.USER_DATA
      );
      
      expect(envelope).toBeDefined();
      expect(Buffer.isBuffer(envelope)).toBe(true);
      expect(envelope.length).toBeGreaterThan(0);
    });

    it('should include version header', async () => {
      const envelope = await envelopeEncryption.createSerializedEnvelope(
        kekResourceId,
        plaintext,
        DataClassification.USER_DATA
      );
      
      expect(envelope.readUInt8(0)).toBe(0x01);
    });

    it('should be parseable by parseAndDecryptEnvelope', async () => {
      const envelope = await envelopeEncryption.createSerializedEnvelope(
        kekResourceId,
        plaintext,
        DataClassification.USER_DATA
      );
      
      const decrypted = await envelopeEncryption.parseAndDecryptEnvelope(
        kekResourceId,
        envelope,
        DataClassification.USER_DATA
      );
      
      expect(decrypted.equals(plaintext)).toBe(true);
    });
  });

  describe('parseAndDecryptEnvelope()', () => {
    it('should parse and decrypt serialized envelope', async () => {
      const envelope = await envelopeEncryption.createSerializedEnvelope(
        kekResourceId,
        plaintext,
        DataClassification.FINANCIAL_DATA
      );
      
      const decrypted = await envelopeEncryption.parseAndDecryptEnvelope(
        kekResourceId,
        envelope,
        DataClassification.FINANCIAL_DATA
      );
      
      expect(decrypted.equals(plaintext)).toBe(true);
    });

    it('should throw error for unsupported version', async () => {
      const envelope = await envelopeEncryption.createSerializedEnvelope(
        kekResourceId,
        plaintext,
        DataClassification.USER_DATA
      );
      
      // Corrupt the version byte
      envelope.writeUInt8(0xFF, 0);
      
      await expect(envelopeEncryption.parseAndDecryptEnvelope(
        kekResourceId,
        envelope,
        DataClassification.USER_DATA
      )).rejects.toThrow(EncryptionError);
    });
  });

  describe('createEnvelopeEncryption()', () => {
    it('should create envelope encryption using factory function', () => {
      const env = createEnvelopeEncryption(kmsClient, logger);
      
      expect(env).toBeInstanceOf(EnvelopeEncryption);
    });
  });
});
