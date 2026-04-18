/**
 * Casper Financial Data Encryption - Storage Encryption
 * 
 * Encrypted data storage patterns for Firestore with field-level encryption,
 * encrypted document models, and query support for deterministic fields.
 * 
 * @module @casper/financial/encryption/storage-encryption
 */

import {
  EncryptedFinancialRecord,
  EncryptedField,
  FinancialFieldType,
  StorageEncryptionConfig,
  FinancialEncryptionOptions,
  FinancialDecryptionOptions
} from './types';
import { buildStorageConfig } from './config';
import { FieldEncryptionService, createFieldEncryptionService } from './field-encryption';
import { KeyManagementConfig } from './types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Firestore document reference interface (abstracted)
 */
export interface FirestoreDocumentRef {
  id: string;
  path: string;
  collection: string;
}

/**
 * Firestore query result interface
 */
export interface FirestoreQueryResult {
  docs: Array<{
    id: string;
    data: () => Record<string, unknown>;
  }>;
  empty: boolean;
  size: number;
}

/**
 * Storage encryption service for Firestore
 * 
 * Provides encrypted storage patterns for financial data in Firestore with:
 * - Field-level encryption before storage
 * - Automatic decryption on retrieval
 * - Query support for deterministically encrypted fields
 * - Document versioning and optimistic locking
 */
export class StorageEncryptionService {
  private readonly fieldEncryptionService: FieldEncryptionService;
  private readonly storageConfig: StorageEncryptionConfig;
  private readonly logger = getLogger();

  /**
   * Create a new storage encryption service
   * 
   * @param keyManagementConfig - Key management configuration
   * @param storageConfig - Storage configuration overrides
   */
  constructor(
    keyManagementConfig?: Partial<KeyManagementConfig>,
    storageConfig?: Partial<StorageEncryptionConfig>
  ) {
    this.fieldEncryptionService = createFieldEncryptionService(keyManagementConfig);
    this.storageConfig = buildStorageConfig(storageConfig);

    this.logger.info('Storage encryption service created', {
      collectionPrefix: this.storageConfig.collectionPrefix,
      fieldLevelEncryptionEnabled: this.storageConfig.fieldLevelEncryptionEnabled
    });
  }

  /**
   * Initialize the service
   */
  async initialize(): Promise<void> {
    await this.fieldEncryptionService.initialize();
    this.logger.info('Storage encryption service initialized');
  }

  /**
   * Get collection name for a record type
   * 
   * @param recordType - Type of financial record
   * @returns Full collection name with prefix
   */
  getCollectionName(recordType: string): string {
    return `${this.storageConfig.collectionPrefix}_${recordType}`;
  }

  /**
   * Prepare a record for storage by encrypting all sensitive fields
   * 
   * @param data - Record data with field values
   * @param userId - User ID for audit logging
   * @param recordType - Type of record
   * @param options - Encryption options
   * @returns Encrypted financial record ready for storage
   */
  async prepareForStorage(
    data: Record<string, string>,
    userId: string,
    recordType: string,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedFinancialRecord> {
    return this.fieldEncryptionService.encryptRecord(data, userId, recordType, options);
  }

  /**
   * Convert encrypted record to Firestore document data
   * 
   * @param record - Encrypted financial record
   * @returns Firestore-compatible document data
   */
  toFirestoreData(record: EncryptedFinancialRecord): Record<string, unknown> {
    const data: Record<string, unknown> = {
      id: record.id,
      userId: record.userId,
      metadata: {
        recordType: record.metadata.recordType,
        createdAt: record.metadata.createdAt.toISOString(),
        updatedAt: record.metadata.updatedAt.toISOString(),
        createdBy: record.metadata.createdBy,
        updatedBy: record.metadata.updatedBy,
        version: record.metadata.version
      },
      encryptionMetadata: {
        schemaVersion: record.encryptionMetadata.schemaVersion,
        keysUsed: record.encryptionMetadata.keysUsed,
        encryptedAt: record.encryptionMetadata.encryptedAt.toISOString(),
        complianceFrameworks: record.encryptionMetadata.complianceFrameworks
      }
    };

    // Serialize encrypted fields
    const encryptedFieldsData: Record<string, unknown> = {};
    for (const [fieldName, field] of Object.entries(record.encryptedFields)) {
      encryptedFieldsData[fieldName] = {
        ciphertext: field.ciphertext,
        iv: field.iv,
        authTag: field.authTag,
        keyVersion: field.keyVersion,
        keyResourceId: field.keyResourceId,
        encryptionMode: field.encryptionMode,
        fieldType: field.fieldType,
        encryptedAt: field.encryptedAt.toISOString(),
        dataClassification: field.dataClassification,
        searchHash: field.searchHash
      };
    }
    data.encryptedFields = encryptedFieldsData;

    // Store search hashes separately for querying
    data.searchHashes = record.searchHashes;

    return data;
  }

  /**
   * Parse Firestore document data back to encrypted record
   * 
   * @param data - Firestore document data
   * @returns Encrypted financial record
   */
  fromFirestoreData(data: Record<string, unknown>): EncryptedFinancialRecord {
    const encryptedFields: Record<string, EncryptedField> = {};
    const encryptedFieldsData = data.encryptedFields as Record<string, Record<string, unknown>>;

    if (encryptedFieldsData) {
      for (const [fieldName, fieldData] of Object.entries(encryptedFieldsData)) {
        encryptedFields[fieldName] = {
          ciphertext: fieldData.ciphertext as string,
          iv: fieldData.iv as string | undefined,
          authTag: fieldData.authTag as string | undefined,
          keyVersion: fieldData.keyVersion as string,
          keyResourceId: fieldData.keyResourceId as string,
          encryptionMode: fieldData.encryptionMode as any,
          fieldType: fieldData.fieldType as FinancialFieldType,
          encryptedAt: new Date(fieldData.encryptedAt as string),
          dataClassification: fieldData.dataClassification as any,
          searchHash: fieldData.searchHash as string | undefined
        };
      }
    }

    const metadata = data.metadata as Record<string, unknown>;
    const encryptionMetadata = data.encryptionMetadata as Record<string, unknown>;

    return {
      id: data.id as string,
      userId: data.userId as string,
      encryptedFields,
      searchHashes: (data.searchHashes as Record<string, string>) || {},
      metadata: {
        recordType: metadata?.recordType as string,
        createdAt: new Date(metadata?.createdAt as string),
        updatedAt: new Date(metadata?.updatedAt as string),
        createdBy: metadata?.createdBy as string,
        updatedBy: metadata?.updatedBy as string,
        version: metadata?.version as number
      },
      encryptionMetadata: {
        schemaVersion: encryptionMetadata?.schemaVersion as string,
        keysUsed: encryptionMetadata?.keysUsed as string[],
        encryptedAt: new Date(encryptionMetadata?.encryptedAt as string),
        complianceFrameworks: encryptionMetadata?.complianceFrameworks as any[]
      }
    };
  }

  /**
   * Decrypt a record retrieved from Firestore
   * 
   * @param record - Encrypted financial record
   * @param options - Decryption options
   * @returns Decrypted record data
   */
  async decryptRecord(
    record: EncryptedFinancialRecord,
    options?: FinancialDecryptionOptions
  ): Promise<Record<string, string>> {
    return this.fieldEncryptionService.decryptRecord(record, options);
  }

  /**
   * Generate search hash for querying
   * 
   * @param value - Plaintext value to search for
   * @param fieldType - Type of financial field
   * @returns Search hash for querying
   */
  async generateSearchHashForQuery(
    value: string,
    fieldType: FinancialFieldType
  ): Promise<string> {
    return this.fieldEncryptionService.generateSearchHash(value, fieldType);
  }

  /**
   * Build Firestore query for searching encrypted fields
   * 
   * @param fieldType - Type of financial field
   * @param searchHash - Search hash to match
   * @returns Query filter object
   */
  buildSearchQuery(
    fieldType: FinancialFieldType,
    searchHash: string
  ): { field: string; operator: string; value: string } {
    return {
      field: `searchHashes.${fieldType}`,
      operator: '==',
      value: searchHash
    };
  }

  /**
   * Validate document size before storage
   * 
   * @param data - Firestore document data
   * @throws Error if document exceeds maximum size
   */
  validateDocumentSize(data: Record<string, unknown>): void {
    const size = JSON.stringify(data).length;
    if (size > this.storageConfig.maxDocumentSize) {
      throw new Error(
        `Document size (${size} bytes) exceeds maximum allowed size (${this.storageConfig.maxDocumentSize} bytes)`
      );
    }
  }

  /**
   * Create a batch encryption operation
   * 
   * @param records - Array of record data to encrypt
   * @param userId - User ID for audit logging
   * @param recordType - Type of records
   * @returns Array of encrypted records ready for batch storage
   */
  async batchEncrypt(
    records: Array<Record<string, string>>,
    userId: string,
    recordType: string
  ): Promise<EncryptedFinancialRecord[]> {
    const results: EncryptedFinancialRecord[] = [];

    for (let i = 0; i < records.length; i += this.storageConfig.encryptionBatchSize) {
      const batch = records.slice(i, i + this.storageConfig.encryptionBatchSize);
      
      for (const data of batch) {
        const record = await this.fieldEncryptionService.encryptRecord(
          data,
          userId,
          recordType
        );
        results.push(record);
      }
    }

    this.logger.info('Batch encryption completed', {
      totalRecords: records.length,
      batchSize: this.storageConfig.encryptionBatchSize
    });

    return results;
  }

  /**
   * Mask sensitive fields in a record for display
   * 
   * @param data - Record data with field values
   * @returns Record with masked field values
   */
  async maskRecordForDisplay(
    data: Record<string, string>
  ): Promise<Record<string, string>> {
    const masked: Record<string, string> = {};

    for (const [fieldName, value] of Object.entries(data)) {
      try {
        const fieldType = fieldName as FinancialFieldType;
        const maskedField = await this.fieldEncryptionService.maskField(value, fieldType);
        masked[fieldName] = maskedField.maskedValue;
      } catch {
        // If masking fails, return original value masked
        masked[fieldName] = '***';
      }
    }

    return masked;
  }

  /**
   * Update an encrypted record with new data
   * 
   * @param existingRecord - Existing encrypted record
   * @param updates - Field updates to apply
   * @param userId - User ID performing the update
   * @returns Updated encrypted record
   */
  async updateRecord(
    existingRecord: EncryptedFinancialRecord,
    updates: Record<string, string>,
    userId: string
  ): Promise<EncryptedFinancialRecord> {
    // Decrypt existing record
    const decryptedData = await this.fieldEncryptionService.decryptRecord(existingRecord);

    // Apply updates
    const updatedData = { ...decryptedData, ...updates };

    // Re-encrypt with updated data
    const updatedRecord = await this.fieldEncryptionService.encryptRecord(
      updatedData,
      userId,
      existingRecord.metadata.recordType
    );

    // Preserve original creation metadata
    updatedRecord.metadata.createdAt = existingRecord.metadata.createdAt;
    updatedRecord.metadata.createdBy = existingRecord.metadata.createdBy;
    updatedRecord.metadata.version = existingRecord.metadata.version + 1;

    return updatedRecord;
  }

  /**
   * Close the service and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing storage encryption service');
    await this.fieldEncryptionService.close();
    this.logger.info('Storage encryption service closed');
  }

  /**
   * Get storage configuration
   */
  getConfig(): StorageEncryptionConfig {
    return { ...this.storageConfig };
  }
}

/**
 * Factory function to create a storage encryption service
 * 
 * @param keyManagementConfig - Key management configuration
 * @param storageConfig - Storage configuration overrides
 * @returns Storage encryption service instance
 */
export function createStorageEncryptionService(
  keyManagementConfig?: Partial<KeyManagementConfig>,
  storageConfig?: Partial<StorageEncryptionConfig>
): StorageEncryptionService {
  return new StorageEncryptionService(keyManagementConfig, storageConfig);
}

export default StorageEncryptionService;
