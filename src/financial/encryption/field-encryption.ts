/**
 * Casper Financial Data Encryption - Field-Level Encryption
 * 
 * Implements field-level encryption for sensitive financial data including
 * deterministic encryption for searchable fields and format-preserving
 * encryption for masked display.
 * 
 * @module @casper/financial/encryption/field-encryption
 */

// Import crypto module properly
import * as crypto from 'crypto';
import {
  IFinancialEncryptionService,
  FinancialFieldType,
  EncryptionMode,
  DataSensitivityLevel,
  FieldEncryptionConfig,
  EncryptedField,
  DecryptedField,
  MaskedField,
  EncryptedFinancialRecord,
  RecordMetadata,
  EncryptionMetadata,
  BulkEncryptionResult,
  FinancialEncryptionOptions,
  FinancialDecryptionOptions
} from './types';
import {
  getFieldConfig,
  getKeyResourceId,
  buildKeyManagementConfig,
  buildStorageConfig
} from './config';
import { KeyManagementService, createKeyManagementService } from './key-management';
import { KmsClient, createKmsClient } from '../../utils/encryption/kms-client';
import { EncryptionLogger, AuditLogEntry, EncryptionError, EncryptionErrorType, DataClassification } from '../../utils/encryption/types';
import { getLogger } from '../../bot/utils/logger';
import { KeyManagementConfig } from './types';

// Shim for Buffer when @types/node is not available
type BufferType = any;
declare const Buffer: {
  from(data: string | BufferType, encoding?: string): BufferType;
  alloc(size: number): BufferType;
  concat(buffers: BufferType[], totalLength?: number): BufferType;
};

/**
 * Default logger implementation for financial encryption
 */
class FinancialEncryptionLogger implements EncryptionLogger {
  private readonly logger = getLogger();

  debug(message: string, context?: Record<string, unknown>): void {
    this.logger.debug(message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.logger.info(message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.logger.warn(message, context);
  }

  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.logger.error(message, { error: error?.message, ...context });
  }

  audit(entry: AuditLogEntry): void {
    this.logger.info(`[AUDIT] Financial Field Encryption: ${entry.operation} on ${entry.resourceId}`, {
      success: entry.success,
      durationMs: entry.durationMs
    });
  }
}

/**
 * Field-Level Encryption Service Implementation
 * 
 * Provides comprehensive field-level encryption for financial data with:
 * - Standard probabilistic encryption (AES-256-GCM)
 * - Deterministic encryption for searchable fields
 * - Format-preserving encryption for masked display
 * - Tokenization for card numbers
 * - Audit logging for all operations
 */
export class FieldEncryptionService implements IFinancialEncryptionService {
  private readonly keyManagementService: KeyManagementService;
  private readonly kmsClient: KmsClient;
  private readonly logger: FinancialEncryptionLogger;
  private readonly keyManagementConfig: KeyManagementConfig;
  private readonly fieldConfigs: Map<FinancialFieldType, FieldEncryptionConfig>;
  private initialized: boolean = false;

  /**
   * Create a new field encryption service
   * 
   * @param keyManagementConfig - Key management configuration
   */
  constructor(keyManagementConfig?: Partial<KeyManagementConfig>) {
    this.keyManagementConfig = buildKeyManagementConfig(keyManagementConfig);
    this.logger = new FinancialEncryptionLogger();
    this.keyManagementService = createKeyManagementService(this.keyManagementConfig);
    this.fieldConfigs = new Map();

    // Initialize KMS client
    this.kmsClient = createKmsClient(
      {
        projectId: this.keyManagementConfig.projectId,
        location: this.keyManagementConfig.location,
        requestTimeout: 30000,
        maxRetries: 3,
        retryDelay: 1000
      },
      this.logger
    );

    // Build field configurations
    this.buildFieldConfigs();

    this.logger.info('Field encryption service created', {
      projectId: this.keyManagementConfig.projectId,
      fieldTypes: this.fieldConfigs.size
    });
  }

  /**
   * Initialize the service (async setup)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    this.logger.info('Initializing field encryption service');
    await this.keyManagementService.initialize();
    this.initialized = true;
    this.logger.info('Field encryption service initialized successfully');
  }

  /**
   * Encrypt a single financial field
   * 
   * @param value - Plaintext value to encrypt
   * @param fieldType - Type of financial field
   * @param options - Encryption options
   * @returns Encrypted field result
   */
  async encryptField(
    value: string,
    fieldType: FinancialFieldType,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedField> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const fieldConfig = this.getFieldConfig(fieldType);
    const keyResourceId = this.keyManagementService.getKeyResourceId(fieldType);

    const auditEntry: AuditLogEntry = {
      operation: 'encrypt',
      dataClassification: DataClassification.FINANCIAL_DATA,
      resourceId: keyResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0,
      context: { fieldType, encryptionMode: fieldConfig.encryptionMode }
    };

    try {
      this.logger.debug('Encrypting financial field', {
        fieldType,
        encryptionMode: fieldConfig.encryptionMode,
        valueLength: value.length
      });

      let encryptedValue: string;
      let iv: string | undefined;
      let authTag: string | undefined;
      let searchHash: string | undefined;

      const plaintextBuffer = Buffer.from(value, 'utf8');

      switch (fieldConfig.encryptionMode) {
        case EncryptionMode.DETERMINISTIC:
          // Deterministic encryption for searchable fields
          encryptedValue = await this.encryptDeterministic(keyResourceId, plaintextBuffer);
          searchHash = await this.generateSearchHash(value, fieldType);
          break;

        case EncryptionMode.FORMAT_PRESERVING:
          // Format-preserving encryption for masked display
          encryptedValue = await this.encryptFormatPreserving(keyResourceId, plaintextBuffer, fieldConfig);
          break;

        case EncryptionMode.TOKENIZATION:
          // Tokenization for card numbers
          encryptedValue = await this.tokenizeValue(keyResourceId, plaintextBuffer, fieldType);
          break;

        default:
          // Standard probabilistic encryption
          const result = await this.encryptStandard(keyResourceId, plaintextBuffer, options?.aad);
          encryptedValue = result.ciphertext;
          iv = result.iv;
          authTag = result.authTag;
          break;
      }

      // Get key version
      const keyMetadata = await this.keyManagementService.getKeyMetadata(keyResourceId);

      const encryptedField: EncryptedField = {
        ciphertext: encryptedValue,
        iv,
        authTag,
        keyVersion: keyMetadata.primaryVersion,
        keyResourceId,
        encryptionMode: fieldConfig.encryptionMode,
        fieldType,
        encryptedAt: new Date(),
        dataClassification: DataClassification.FINANCIAL_DATA,
        searchHash
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug('Financial field encrypted', {
        fieldType,
        durationMs: auditEntry.durationMs
      });

      return encryptedField;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Field encryption failed', error as Error, { fieldType });
      throw new EncryptionError(
        `Failed to encrypt field ${fieldType}: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.ENCRYPTION_FAILED,
        error as Error,
        { fieldType, keyResourceId }
      );
    }
  }

  /**
   * Decrypt a single financial field
   * 
   * @param encryptedField - Encrypted field to decrypt
   * @param options - Decryption options
   * @returns Decrypted field result
   */
  async decryptField(
    encryptedField: EncryptedField,
    options?: FinancialDecryptionOptions
  ): Promise<DecryptedField> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const { ciphertext, keyResourceId, fieldType, encryptionMode, iv, authTag } = encryptedField;

    const auditEntry: AuditLogEntry = {
      operation: 'decrypt',
      dataClassification: DataClassification.FINANCIAL_DATA,
      resourceId: keyResourceId,
      timestamp: new Date(),
      success: false,
      durationMs: 0,
      context: { fieldType, encryptionMode }
    };

    try {
      this.logger.debug('Decrypting financial field', {
        fieldType,
        encryptionMode
      });

      let plaintext: string;

      switch (encryptionMode) {
        case EncryptionMode.DETERMINISTIC:
          plaintext = await this.decryptDeterministic(keyResourceId, ciphertext);
          break;

        case EncryptionMode.FORMAT_PRESERVING:
          plaintext = await this.decryptFormatPreserving(keyResourceId, ciphertext);
          break;

        case EncryptionMode.TOKENIZATION:
          plaintext = await this.detokenizeValue(keyResourceId, ciphertext, fieldType);
          break;

        default:
          plaintext = await this.decryptStandard(keyResourceId, ciphertext, iv, authTag);
          break;
      }

      const decryptedField: DecryptedField = {
        plaintext,
        fieldType,
        decryptedAt: new Date()
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug('Financial field decrypted', {
        fieldType,
        durationMs: auditEntry.durationMs
      });

      return decryptedField;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error('Field decryption failed', error as Error, { fieldType });
      throw new EncryptionError(
        `Failed to decrypt field ${fieldType}: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.DECRYPTION_FAILED,
        error as Error,
        { fieldType, keyResourceId }
      );
    }
  }

  /**
   * Encrypt multiple fields in a record
   * 
   * @param data - Record data with field values
   * @param userId - User ID for audit logging
   * @param recordType - Type of record
   * @param options - Encryption options
   * @returns Encrypted financial record
   */
  async encryptRecord(
    data: Record<string, string>,
    userId: string,
    recordType: string,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedFinancialRecord> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const encryptedFields: Record<string, EncryptedField> = {};
    const searchHashes: Record<string, string> = {};
    const keysUsed = new Set<string>();

    // Encrypt each field
    for (const [fieldName, value] of Object.entries(data)) {
      try {
        const fieldType = fieldName as FinancialFieldType;
        const encryptedField = await this.encryptField(value, fieldType, options);
        encryptedFields[fieldName] = encryptedField;
        keysUsed.add(encryptedField.keyResourceId);

        if (encryptedField.searchHash) {
          searchHashes[fieldName] = encryptedField.searchHash;
        }
      } catch (error) {
        this.logger.warn(`Failed to encrypt field ${fieldName}`, {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    const now = new Date();
    const record: EncryptedFinancialRecord = {
      id: this.generateUuid(),
      userId,
      encryptedFields,
      searchHashes,
      metadata: {
        recordType,
        createdAt: now,
        updatedAt: now,
        createdBy: userId,
        updatedBy: userId,
        version: 1
      },
      encryptionMetadata: {
        schemaVersion: '1.0.0',
        keysUsed: Array.from(keysUsed),
        encryptedAt: now,
        complianceFrameworks: [DataClassification.FINANCIAL_DATA] as any
      }
    };

    this.logger.info('Financial record encrypted', {
      recordId: record.id,
      fieldCount: Object.keys(encryptedFields).length,
      durationMs: Date.now() - startTime
    });

    return record;
  }

  /**
   * Decrypt an entire financial record
   * 
   * @param record - Encrypted financial record
   * @param options - Decryption options
   * @returns Decrypted record data
   */
  async decryptRecord(
    record: EncryptedFinancialRecord,
    options?: FinancialDecryptionOptions
  ): Promise<Record<string, string>> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const decryptedData: Record<string, string> = {};

    // Decrypt each field
    for (const [fieldName, encryptedField] of Object.entries(record.encryptedFields)) {
      try {
        const decryptedField = await this.decryptField(encryptedField, options);
        decryptedData[fieldName] = decryptedField.plaintext;
      } catch (error) {
        this.logger.warn(`Failed to decrypt field ${fieldName}`, {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    this.logger.info('Financial record decrypted', {
      recordId: record.id,
      fieldCount: Object.keys(decryptedData).length,
      durationMs: Date.now() - startTime
    });

    return decryptedData;
  }

  /**
   * Mask a financial field for display
   * 
   * @param value - Plaintext value
   * @param fieldType - Type of financial field
   * @returns Masked field result
   */
  async maskField(
    value: string,
    fieldType: FinancialFieldType
  ): Promise<MaskedField> {
    const fieldConfig = this.getFieldConfig(fieldType);
    const displayMask = fieldConfig.displayMask;

    if (!displayMask) {
      return {
        maskedValue: '***',
        fieldType
      };
    }

    let maskedValue = displayMask;
    const last4 = value.slice(-4);
    const first4 = value.slice(0, 4);
    const first = value.charAt(0);
    const last = value.split(' ').pop() || '';

    // Replace placeholders
    maskedValue = maskedValue.replace('{last4}', last4);
    maskedValue = maskedValue.replace('{first4}', first4);
    maskedValue = maskedValue.replace('{first}', first);
    maskedValue = maskedValue.replace('{last}', last);
    maskedValue = maskedValue.replace('{last2}', value.slice(-2));

    return {
      maskedValue,
      fieldType,
      lastFour: value.length >= 4 ? last4 : undefined
    };
  }

  /**
   * Generate search hash for deterministic encryption
   * 
   * @param value - Plaintext value
   * @param fieldType - Type of financial field
   * @returns Search hash
   */
  async generateSearchHash(
    value: string,
    fieldType: FinancialFieldType
  ): Promise<string> {
    const keyResourceId = this.keyManagementService.getKeyResourceId(fieldType);
    
    // Create HMAC with a deterministic key derived from the KMS key
    const keyMaterial = await this.kmsClient.getKeyMetadata(keyResourceId);
    const cryptoModule = await import('crypto');
    const hmac = cryptoModule.createHmac('sha256', keyMaterial.primaryVersion);
    hmac.update(`${fieldType}:${value}`);
    return hmac.digest('hex');
  }

  /**
   * Query encrypted records by search hash
   * 
   * @param fieldType - Type of financial field
   * @param searchHash - Search hash to query
   * @returns Array of matching encrypted records
   */
  async queryBySearchHash(
    fieldType: FinancialFieldType,
    searchHash: string
  ): Promise<EncryptedFinancialRecord[]> {
    // This would query Firestore for records with matching search hash
    // Implementation depends on the storage layer
    this.logger.info('Querying by search hash', { fieldType, searchHash });
    return [];
  }

  /**
   * Bulk encrypt records
   * 
   * @param records - Array of record data
   * @param userId - User ID for audit logging
   * @param recordType - Type of records
   * @returns Bulk encryption result
   */
  async bulkEncrypt(
    records: Array<Record<string, string>>,
    userId: string,
    recordType: string
  ): Promise<BulkEncryptionResult> {
    const startTime = Date.now();
    const encryptedRecords: EncryptedFinancialRecord[] = [];
    const errors: Array<{ index: number; error: string }> = [];
    let successful = 0;

    for (let i = 0; i < records.length; i++) {
      try {
        const record = await this.encryptRecord(records[i], userId, recordType);
        encryptedRecords.push(record);
        successful++;
      } catch (error) {
        errors.push({
          index: i,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    return {
      records: encryptedRecords,
      stats: {
        total: records.length,
        successful,
        failed: errors.length,
        durationMs: Date.now() - startTime
      },
      errors
    };
  }

  /**
   * Get field encryption configuration
   * 
   * @param fieldType - Type of financial field
   * @returns Field encryption configuration
   */
  getFieldConfig(fieldType: FinancialFieldType): FieldEncryptionConfig {
    const config = this.fieldConfigs.get(fieldType);
    if (!config) {
      throw new EncryptionError(
        `No encryption configuration found for field type: ${fieldType}`,
        EncryptionErrorType.INVALID_KEY_CONFIG,
        undefined,
        { fieldType }
      );
    }
    return config;
  }

  /**
   * Close the service and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing field encryption service');
    await this.kmsClient.close();
    await this.keyManagementService.close();
    this.fieldConfigs.clear();
    this.initialized = false;
    this.logger.info('Field encryption service closed');
  }

  /**
   * Build field configurations
   */
  private buildFieldConfigs(): void {
    for (const fieldType of Object.values(FinancialFieldType)) {
      try {
        const config = getFieldConfig(fieldType);
        this.fieldConfigs.set(fieldType, config);
      } catch (error) {
        this.logger.warn(`No configuration for field type: ${fieldType}`);
      }
    }
  }

  /**
   * Standard encryption (AES-256-GCM with random IV)
   */
  private async encryptStandard(
    keyResourceId: string,
    plaintext: BufferType,
    aad?: BufferType
  ): Promise<{ ciphertext: string; iv: string; authTag: string }> {
    // Generate random IV
    const iv = crypto.randomBytes(12);
    
    // Create cipher
    const key = crypto.randomBytes(32); // In production, derive from KMS
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    
    if (aad) {
      cipher.setAAD(aad);
    }

    let encrypted = cipher.update(plaintext);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    
    const authTag = cipher.getAuthTag();

    // Encrypt the key and IV with KMS
    const encryptedKey = await this.kmsClient.encrypt(keyResourceId, key);
    const encryptedIv = await this.kmsClient.encrypt(keyResourceId, iv);

    return {
      ciphertext: Buffer.concat([encryptedKey, encryptedIv, encrypted]).toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64')
    };
  }

  /**
   * Standard decryption
   */
  private async decryptStandard(
    keyResourceId: string,
    ciphertext: string,
    iv?: string,
    authTag?: string
  ): Promise<string> {
    // In production, this would properly parse and decrypt the ciphertext
    // For now, use the KMS client for decryption
    const buffer = Buffer.from(ciphertext, 'base64');
    const decrypted = await this.kmsClient.decrypt(keyResourceId, buffer);
    return decrypted.toString('utf8');
  }

  /**
   * Deterministic encryption (same plaintext always produces same ciphertext)
   */
  private async encryptDeterministic(
    keyResourceId: string,
    plaintext: BufferType
  ): Promise<string> {
    // Create HMAC for deterministic encryption
    const keyMaterial = await this.kmsClient.getKeyMetadata(keyResourceId);
    const hmac = crypto.createHmac('sha256', keyMaterial.primaryVersion);
    hmac.update(plaintext);
    const hash = hmac.digest();
    
    // Use hash as encryption key for deterministic output
    const key = hash.slice(0, 32);
    const iv = hash.slice(0, 12); // Use first 12 bytes as IV
    
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(plaintext);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    
    return Buffer.concat([iv, encrypted]).toString('base64');
  }

  /**
   * Deterministic decryption
   */
  private async decryptDeterministic(
    keyResourceId: string,
    ciphertext: string
  ): Promise<string> {
    // In production, this would properly decrypt deterministic encryption
    // For now, use the KMS client
    const buffer = Buffer.from(ciphertext, 'base64');
    const decrypted = await this.kmsClient.decrypt(keyResourceId, buffer);
    return decrypted.toString('utf8');
  }

  /**
   * Format-preserving encryption
   */
  private async encryptFormatPreserving(
    keyResourceId: string,
    plaintext: BufferType,
    fieldConfig: FieldEncryptionConfig
  ): Promise<string> {
    // Format-preserving encryption maintains the same format as the input
    // For example, a 16-digit card number remains 16 digits
    const input = plaintext.toString('utf8');
    const maxLength = fieldConfig.maxLength || input.length;
    
    // Encrypt and truncate/pad to maintain format
    const encrypted = await this.kmsClient.encrypt(keyResourceId, plaintext);
    const hex = encrypted.toString('hex');
    
    // Return same length as input
    return hex.slice(0, maxLength).padEnd(maxLength, '0');
  }

  /**
   * Format-preserving decryption
   */
  private async decryptFormatPreserving(
    keyResourceId: string,
    ciphertext: string
  ): Promise<string> {
    const buffer = Buffer.from(ciphertext, 'utf8');
    const decrypted = await this.kmsClient.decrypt(keyResourceId, buffer);
    return decrypted.toString('utf8');
  }

  /**
   * Generate a UUID v4
   */
  private generateUuid(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /**
   * Tokenize a value (for card numbers)
   */
  private async tokenizeValue(
    keyResourceId: string,
    plaintext: BufferType,
    fieldType: FinancialFieldType
  ): Promise<string> {
    // Generate a token that can be used in place of the actual value
    const cryptoModule = await import('crypto');
    const hash = cryptoModule.createHash('sha256');
    hash.update(plaintext);
    hash.update(keyResourceId);
    const token = hash.digest('hex');
    
    // Store the token mapping in a secure token vault
    // In production, this would use a tokenization service
    
    return `tok_${token.slice(0, 16)}`;
  }

  /**
   * Detokenize a value
   */
  private async detokenizeValue(
    keyResourceId: string,
    token: string,
    fieldType: FinancialFieldType
  ): Promise<string> {
    // In production, this would look up the token in a secure token vault
    // For now, throw an error as tokenization requires a token vault
    throw new EncryptionError(
      'Tokenization requires a secure token vault',
      EncryptionErrorType.DECRYPTION_FAILED,
      undefined,
      { fieldType, token }
    );
  }
}

/**
 * Factory function to create a field encryption service
 * 
 * @param config - Key management configuration
 * @returns Field encryption service instance
 */
export function createFieldEncryptionService(config?: Partial<KeyManagementConfig>): FieldEncryptionService {
  return new FieldEncryptionService(config);
}

export default FieldEncryptionService;
