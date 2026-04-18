/**
 * Casper Financial Data Encryption - Test Suite
 *
 * Comprehensive tests for the PCI DSS compliant financial data encryption system.
 *
 * @module tests/financial/encryption
 */

// Jest globals declaration
declare const describe: (name: string, fn: () => void) => void;
declare const beforeEach: (fn: () => void | Promise<void>) => void;
declare const afterEach: (fn: () => void | Promise<void>) => void;
declare const it: (name: string, fn: () => void | Promise<void>) => void;
declare const expect: (value: any) => any;

import {
  FinancialFieldType,
  EncryptionMode,
  DataSensitivityLevel,
  PciDssRequirement
} from '../../../src/financial/encryption/types';
import {
  getFieldConfig,
  getKeyResourceId,
  buildKeyManagementConfig,
  buildStorageConfig,
  buildTransmissionConfig,
  getFieldTypesBySensitivity,
  getSearchableFieldTypes,
  getHsmProtectedFieldTypes,
  getPciRequirements,
  validateConfig,
  DEFAULT_FINANCIAL_KEY_RINGS,
  DEFAULT_FIELD_CONFIGS
} from '../../../src/financial/encryption/config';
import { KeyManagementService, createKeyManagementService } from '../../../src/financial/encryption/key-management';
import { FieldEncryptionService, createFieldEncryptionService } from '../../../src/financial/encryption/field-encryption';
import { StorageEncryptionService, createStorageEncryptionService } from '../../../src/financial/encryption/storage-encryption';
import { TransmissionSecurityService, createTransmissionSecurityService } from '../../../src/financial/encryption/transmission-security';
import { FinancialAuditLogger, createFinancialAuditLogger, AuditLogQuery } from '../../../src/financial/encryption/audit-logger';
import { PciDssComplianceValidator, createPciDssComplianceValidator } from '../../../src/financial/encryption/compliance-validator';

// Test configuration
const TEST_CONFIG = {
  projectId: 'test-project',
  location: 'global',
  environment: 'test'
};

describe('Financial Encryption - Configuration', () => {
  describe('buildKeyManagementConfig', () => {
    it('should build default configuration', () => {
      const config = buildKeyManagementConfig();
      expect(config.projectId).toBeDefined();
      expect(config.location).toBe('global');
      expect(config.financialKeyRings).toBeDefined();
      expect(config.financialKeyRings.length).toBeGreaterThan(0);
    });

    it('should apply overrides', () => {
      const config = buildKeyManagementConfig({
        projectId: 'custom-project',
        location: 'us-east1'
      });
      expect(config.projectId).toBe('custom-project');
      expect(config.location).toBe('us-east1');
    });
  });

  describe('getFieldConfig', () => {
    it('should return config for valid field type', () => {
      const config = getFieldConfig(FinancialFieldType.CARD_NUMBER);
      expect(config).toBeDefined();
      expect(config.fieldType).toBe(FinancialFieldType.CARD_NUMBER);
      expect(config.encryptionMode).toBe(EncryptionMode.FORMAT_PRESERVING);
    });

    it('should throw error for invalid field type', () => {
      expect(() => getFieldConfig('invalid' as FinancialFieldType)).toThrow();
    });
  });

  describe('getKeyResourceId', () => {
    it('should return valid key resource ID', () => {
      const config = buildKeyManagementConfig(TEST_CONFIG);
      const keyId = getKeyResourceId(FinancialFieldType.CARD_NUMBER, config);
      expect(keyId).toContain('projects/test-project');
      expect(keyId).toContain('cryptoKeys/pan-encryption-key');
    });
  });

  describe('getFieldTypesBySensitivity', () => {
    it('should return field types for CRITICAL sensitivity', () => {
      const fields = getFieldTypesBySensitivity(DataSensitivityLevel.CRITICAL);
      expect(fields).toContain(FinancialFieldType.CARD_NUMBER);
      expect(fields).toContain(FinancialFieldType.SSN);
      expect(fields).toContain(FinancialFieldType.CARD_CVV);
    });

    it('should return field types for SENSITIVE sensitivity', () => {
      const fields = getFieldTypesBySensitivity(DataSensitivityLevel.SENSITIVE);
      expect(fields).toContain(FinancialFieldType.ACCOUNT_NUMBER);
      expect(fields).toContain(FinancialFieldType.ROUTING_NUMBER);
    });
  });

  describe('getSearchableFieldTypes', () => {
    it('should return fields configured for search', () => {
      const fields = getSearchableFieldTypes();
      expect(fields).toContain(FinancialFieldType.SSN);
      expect(fields).toContain(FinancialFieldType.ACCOUNT_NUMBER);
    });
  });

  describe('getHsmProtectedFieldTypes', () => {
    it('should return fields requiring HSM protection', () => {
      const fields = getHsmProtectedFieldTypes();
      expect(fields.length).toBeGreaterThan(0);
    });
  });

  describe('getPciRequirements', () => {
    it('should return PCI requirements for card number', () => {
      const requirements = getPciRequirements(FinancialFieldType.CARD_NUMBER);
      expect(requirements).toContain('3.4');
      expect(requirements).toContain('3.5');
    });
  });

  describe('validateConfig', () => {
    it('should return no errors for valid config', () => {
      const config = buildKeyManagementConfig(TEST_CONFIG);
      const errors = validateConfig(config);
      expect(errors).toHaveLength(0);
    });

    it('should return errors for invalid config', () => {
      const config = buildKeyManagementConfig({
        projectId: '',
        keyRotationPeriodDays: 10
      });
      const errors = validateConfig(config);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});

describe('Financial Encryption - Key Management Service', () => {
  let keyManagementService: KeyManagementService;

  beforeEach(() => {
    keyManagementService = createKeyManagementService(TEST_CONFIG);
  });

  afterEach(async () => {
    await keyManagementService.close();
  });

  describe('getKeyResourceId', () => {
    it('should return correct resource ID for field type', () => {
      const keyId = keyManagementService.getKeyResourceId(FinancialFieldType.CARD_NUMBER);
      expect(keyId).toContain('pan-encryption-key');
    });
  });

  describe('getFinancialKeyRings', () => {
    it('should return all key rings', () => {
      const rings = keyManagementService.getFinancialKeyRings();
      expect(rings.length).toBeGreaterThan(0);
      expect(rings[0].name).toBeDefined();
    });
  });

  describe('validateKeyConfig', () => {
    it('should validate configuration', async () => {
      const result = await keyManagementService.validateKeyConfig();
      expect(result).toHaveProperty('valid');
      expect(result).toHaveProperty('errors');
    });
  });
});

describe('Financial Encryption - Field Encryption Service', () => {
  let fieldEncryptionService: FieldEncryptionService;

  beforeEach(() => {
    fieldEncryptionService = createFieldEncryptionService(TEST_CONFIG);
  });

  afterEach(async () => {
    await fieldEncryptionService.close();
  });

  describe('getFieldConfig', () => {
    it('should return configuration for field type', () => {
      const config = fieldEncryptionService.getFieldConfig(FinancialFieldType.CARD_NUMBER);
      expect(config.fieldType).toBe(FinancialFieldType.CARD_NUMBER);
    });
  });

  describe('maskField', () => {
    it('should mask card number showing last 4 digits', async () => {
      const result = await fieldEncryptionService.maskField('4111111111111111', FinancialFieldType.CARD_NUMBER);
      expect(result.maskedValue).toContain('1111');
      expect(result.lastFour).toBe('1111');
    });

    it('should mask SSN showing last 4 digits', async () => {
      const result = await fieldEncryptionService.maskField('123-45-6789', FinancialFieldType.SSN);
      expect(result.maskedValue).toContain('6789');
    });

    it('should return generic mask for fields without display mask', async () => {
      const result = await fieldEncryptionService.maskField('some-value', FinancialFieldType.TRANSACTION_AMOUNT);
      expect(result.maskedValue).toBe('***');
    });
  });

  describe('encryptField', () => {
    it('should encrypt a financial field', async () => {
      const encrypted = await fieldEncryptionService.encryptField(
        '4111111111111111',
        FinancialFieldType.CARD_NUMBER
      );
      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.fieldType).toBe(FinancialFieldType.CARD_NUMBER);
      expect(encrypted.keyResourceId).toBeDefined();
    });

    it('should generate search hash for deterministic fields', async () => {
      const encrypted = await fieldEncryptionService.encryptField(
        '123-45-6789',
        FinancialFieldType.SSN
      );
      expect(encrypted.searchHash).toBeDefined();
    });
  });

  describe('generateSearchHash', () => {
    it('should generate consistent search hash', async () => {
      const hash1 = await fieldEncryptionService.generateSearchHash('test-value', FinancialFieldType.SSN);
      const hash2 = await fieldEncryptionService.generateSearchHash('test-value', FinancialFieldType.SSN);
      expect(hash1).toBe(hash2);
    });

    it('should generate different hashes for different values', async () => {
      const hash1 = await fieldEncryptionService.generateSearchHash('value1', FinancialFieldType.SSN);
      const hash2 = await fieldEncryptionService.generateSearchHash('value2', FinancialFieldType.SSN);
      expect(hash1).not.toBe(hash2);
    });
  });
});

describe('Financial Encryption - Storage Encryption Service', () => {
  let storageEncryptionService: StorageEncryptionService;

  beforeEach(() => {
    storageEncryptionService = createStorageEncryptionService(TEST_CONFIG);
  });

  afterEach(async () => {
    await storageEncryptionService.close();
  });

  describe('getCollectionName', () => {
    it('should return prefixed collection name', () => {
      const name = storageEncryptionService.getCollectionName('accounts');
      expect(name).toContain('accounts');
    });
  });

  describe('toFirestoreData', () => {
    it('should convert encrypted record to Firestore data', async () => {
      const fieldService = createFieldEncryptionService(TEST_CONFIG);
      const record = await fieldService.encryptRecord(
        { account_number: '1234567890' },
        'user-123',
        'account'
      );
      
      const firestoreData = storageEncryptionService.toFirestoreData(record);
      expect(firestoreData).toHaveProperty('id');
      expect(firestoreData).toHaveProperty('userId');
      expect(firestoreData).toHaveProperty('encryptedFields');
      expect(firestoreData).toHaveProperty('metadata');
      
      await fieldService.close();
    });
  });

  describe('fromFirestoreData', () => {
    it('should parse Firestore data back to encrypted record', () => {
      const firestoreData = {
        id: 'test-id',
        userId: 'user-123',
        encryptedFields: {},
        searchHashes: {},
        metadata: {
          recordType: 'account',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          createdBy: 'user-123',
          updatedBy: 'user-123',
          version: 1
        },
        encryptionMetadata: {
          schemaVersion: '1.0.0',
          keysUsed: [],
          encryptedAt: new Date().toISOString(),
          complianceFrameworks: []
        }
      };

      const record = storageEncryptionService.fromFirestoreData(firestoreData);
      expect(record.id).toBe('test-id');
      expect(record.userId).toBe('user-123');
    });
  });

  describe('validateDocumentSize', () => {
    it('should pass for small documents', () => {
      expect(() => storageEncryptionService.validateDocumentSize({ small: 'data' })).not.toThrow();
    });

    it('should throw for large documents', () => {
      const largeData = { data: 'x'.repeat(2000000) };
      expect(() => storageEncryptionService.validateDocumentSize(largeData)).toThrow();
    });
  });

  describe('maskRecordForDisplay', () => {
    it('should mask sensitive fields in record', async () => {
      const masked = await storageEncryptionService.maskRecordForDisplay({
        account_number: '1234567890',
        name: 'John Doe'
      });
      expect(masked.account_number).toBeDefined();
    });
  });
});

describe('Financial Encryption - Transmission Security Service', () => {
  let transmissionService: TransmissionSecurityService;

  beforeEach(() => {
    transmissionService = createTransmissionSecurityService(TEST_CONFIG);
  });

  afterEach(async () => {
    await transmissionService.close();
  });

  describe('validateTlsVersion', () => {
    it('should accept TLS 1.2', () => {
      expect(transmissionService.validateTlsVersion('1.2')).toBe(true);
    });

    it('should accept TLS 1.3', () => {
      expect(transmissionService.validateTlsVersion('1.3')).toBe(true);
    });

    it('should reject TLS 1.1', () => {
      expect(transmissionService.validateTlsVersion('1.1')).toBe(false);
    });

    it('should reject TLS 1.0', () => {
      expect(transmissionService.validateTlsVersion('1.0')).toBe(false);
    });
  });

  describe('validateCipherSuite', () => {
    it('should accept allowed cipher suites', () => {
      expect(transmissionService.validateCipherSuite('TLS_AES_256_GCM_SHA384')).toBe(true);
    });

    it('should reject disallowed cipher suites', () => {
      expect(transmissionService.validateCipherSuite('TLS_RSA_WITH_RC4_128_SHA')).toBe(false);
    });
  });

  describe('getSecurityHeaders', () => {
    it('should return security headers', () => {
      const headers = transmissionService.getSecurityHeaders();
      expect(headers).toHaveProperty('Strict-Transport-Security');
      expect(headers).toHaveProperty('X-Content-Type-Options');
      expect(headers).toHaveProperty('X-Frame-Options');
    });
  });
});

describe('Financial Encryption - Audit Logger', () => {
  let auditLogger: FinancialAuditLogger;

  beforeEach(() => {
    auditLogger = createFinancialAuditLogger();
  });

  describe('logEncryption', () => {
    it('should log encryption events', async () => {
      await auditLogger.logEncryption(
        'user-123',
        FinancialFieldType.CARD_NUMBER,
        'key-resource-id',
        true
      );
      
      const logs = await auditLogger.getLogsByUser('user-123');
      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0].operation).toBe('encrypt');
    });
  });

  describe('logDecryption', () => {
    it('should log decryption events', async () => {
      await auditLogger.logDecryption(
        'user-123',
        FinancialFieldType.SSN,
        'key-resource-id',
        true
      );
      
      const logs = await auditLogger.getLogsByUser('user-123');
      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0].operation).toBe('decrypt');
    });
  });

  describe('logKeyRotation', () => {
    it('should log key rotation events', async () => {
      await auditLogger.logKeyRotation({
        keyResourceId: 'key-resource-id',
        oldVersion: '1',
        newVersion: '2',
        rotatedAt: new Date(),
        status: 'success',
        affectedFieldCount: 5
      });
      
      const logs = await auditLogger.getLogsByOperation('key_rotation');
      expect(logs.length).toBeGreaterThan(0);
    });
  });

  describe('logDataAccess', () => {
    it('should log data access events', async () => {
      await auditLogger.logDataAccess(
        'user-123',
        FinancialFieldType.ACCOUNT_NUMBER,
        'record-123',
        true
      );
      
      const logs = await auditLogger.getLogsByUser('user-123');
      expect(logs.length).toBeGreaterThan(0);
    });
  });

  describe('queryLogs', () => {
    it('should query logs by field type', async () => {
      await auditLogger.logEncryption('user-1', FinancialFieldType.CARD_NUMBER, 'key-1', true);
      await auditLogger.logEncryption('user-2', FinancialFieldType.SSN, 'key-2', true);
      
      const logs = await auditLogger.getLogsByFieldType(FinancialFieldType.CARD_NUMBER);
      expect(logs.length).toBe(1);
    });
  });

  describe('getAccessPatterns', () => {
    it('should return access patterns for user', async () => {
      await auditLogger.logEncryption('user-123', FinancialFieldType.CARD_NUMBER, 'key-1', true);
      await auditLogger.logDecryption('user-123', FinancialFieldType.SSN, 'key-2', true);
      
      const patterns = await auditLogger.getAccessPatterns('user-123');
      expect(patterns.totalAccesses).toBe(2);
      expect(patterns.operationsPerformed).toHaveProperty('encrypt');
      expect(patterns.operationsPerformed).toHaveProperty('decrypt');
    });
  });

  describe('verifyChainIntegrity', () => {
    it('should verify valid chain', async () => {
      await auditLogger.logEncryption('user-1', FinancialFieldType.CARD_NUMBER, 'key-1', true);
      await auditLogger.logEncryption('user-2', FinancialFieldType.SSN, 'key-2', true);
      
      const logs = await auditLogger.queryLogs({});
      expect(auditLogger.verifyChainIntegrity(logs)).toBe(true);
    });
  });
});

describe('Financial Encryption - PCI DSS Compliance Validator', () => {
  let validator: PciDssComplianceValidator;

  beforeEach(() => {
    validator = createPciDssComplianceValidator(TEST_CONFIG);
  });

  afterEach(async () => {
    await validator.close();
  });

  describe('runComplianceCheck', () => {
    it('should generate compliance report', async () => {
      const report = await validator.runComplianceCheck();
      expect(report).toHaveProperty('reportId');
      expect(report).toHaveProperty('generatedAt');
      expect(report).toHaveProperty('overallStatus');
      expect(report).toHaveProperty('checks');
      expect(report).toHaveProperty('summary');
      expect(report).toHaveProperty('complianceScore');
      expect(report.checks.length).toBeGreaterThan(0);
    });

    it('should include all major PCI DSS requirements', async () => {
      const report = await validator.runComplianceCheck();
      const requirementIds = report.checks.map(c => c.requirementId);
      
      expect(requirementIds).toContain(PciDssRequirement.PROTECT_STORED_DATA);
      expect(requirementIds).toContain(PciDssRequirement.RENDER_PAN_UNREADABLE);
      expect(requirementIds).toContain(PciDssRequirement.PROTECT_KEYS);
      expect(requirementIds).toContain(PciDssRequirement.ENCRYPT_TRANSMISSION);
    });
  });
});

describe('Financial Encryption - Integration', () => {
  describe('Full encryption workflow', () => {
    it('should encrypt and decrypt financial data', async () => {
      const fieldService = createFieldEncryptionService(TEST_CONFIG);
      
      // Encrypt
      const encrypted = await fieldService.encryptField(
        '4111111111111111',
        FinancialFieldType.CARD_NUMBER
      );
      expect(encrypted.ciphertext).toBeDefined();
      
      // Decrypt
      const decrypted = await fieldService.decryptField(encrypted);
      expect(decrypted.plaintext).toBe('4111111111111111');
      
      await fieldService.close();
    });

    it('should encrypt and decrypt records', async () => {
      const fieldService = createFieldEncryptionService(TEST_CONFIG);
      
      const record = await fieldService.encryptRecord(
        {
          account_number: '1234567890',
          routing_number: '021000021'
        },
        'user-123',
        'bank_account'
      );
      
      expect(record.encryptedFields).toHaveProperty('account_number');
      expect(record.encryptedFields).toHaveProperty('routing_number');
      
      const decrypted = await fieldService.decryptRecord(record);
      expect(decrypted.account_number).toBe('1234567890');
      expect(decrypted.routing_number).toBe('021000021');
      
      await fieldService.close();
    });
  });

  describe('Bulk operations', () => {
    it('should bulk encrypt records', async () => {
      const fieldService = createFieldEncryptionService(TEST_CONFIG);
      
      const records = [
        { account_number: '1111111111' },
        { account_number: '2222222222' },
        { account_number: '3333333333' }
      ];
      
      const result = await fieldService.bulkEncrypt(records, 'user-123', 'account');
      expect(result.stats.total).toBe(3);
      expect(result.stats.successful).toBe(3);
      expect(result.records.length).toBe(3);
      
      await fieldService.close();
    });
  });
});
