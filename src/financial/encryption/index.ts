/**
 * Casper Financial Data Encryption - Main Entry Point
 * 
 * PCI DSS compliant financial data encryption system providing:
 * - Field-level encryption for sensitive financial data
 * - Secure key management with Cloud KMS
 * - Encrypted data storage patterns for Firestore
 * - Secure data transmission protocols
 * - Comprehensive audit logging
 * - PCI DSS compliance validation
 * 
 * @module @casper/financial/encryption
 */

// Types
export {
  FinancialFieldType,
  EncryptionMode,
  DataSensitivityLevel,
  FieldEncryptionConfig,
  KeyManagementConfig,
  FinancialKeyRingConfig,
  FinancialKeyConfig,
  KeyRotationConfig,
  EncryptedField,
  DecryptedField,
  MaskedField,
  EncryptedFinancialRecord,
  RecordMetadata,
  EncryptionMetadata,
  StorageEncryptionConfig,
  TransmissionSecurityConfig,
  EncryptedApiRequest,
  EncryptedApiResponse,
  FinancialAuditLogEntry,
  PciDssCheckResult,
  PciDssComplianceReport,
  PciDssRequirement,
  FinancialEncryptionOptions,
  FinancialDecryptionOptions,
  BulkEncryptionResult,
  KeyRotationEvent,
  IFinancialEncryptionService,
  IKeyManagementService,
  KeyMetadata,
  KeyRotationSchedule
} from './types';

// Configuration
export {
  buildKeyManagementConfig,
  buildFieldConfigs,
  getFieldConfig,
  getKeyRingConfig,
  getKeyResourceId,
  getFullKeyResourceId,
  buildStorageConfig,
  buildTransmissionConfig,
  getFieldTypesBySensitivity,
  getSearchableFieldTypes,
  getHsmProtectedFieldTypes,
  getPciRequirements,
  validateConfig,
  DEFAULT_FINANCIAL_KEY_RINGS,
  DEFAULT_FIELD_CONFIGS,
  DEFAULT_STORAGE_CONFIG,
  DEFAULT_TRANSMISSION_CONFIG,
  DEFAULT_KEY_ROTATION_CONFIG
} from './config';

// Key Management
export {
  KeyManagementService,
  createKeyManagementService
} from './key-management';

// Field Encryption
export {
  FieldEncryptionService,
  createFieldEncryptionService
} from './field-encryption';

// Storage Encryption
export {
  StorageEncryptionService,
  createStorageEncryptionService,
  FirestoreDocumentRef,
  FirestoreQueryResult
} from './storage-encryption';

// Transmission Security
export {
  TransmissionSecurityService,
  createTransmissionSecurityService
} from './transmission-security';

// Audit Logging
export {
  FinancialAuditLogger,
  createFinancialAuditLogger,
  AuditLogStorage,
  AuditLogQuery
} from './audit-logger';

// Compliance Validation
export {
  PciDssComplianceValidator,
  createPciDssComplianceValidator
} from './compliance-validator';

/**
 * Create a complete financial encryption system
 * 
 * @param config - Key management configuration
 * @returns Object containing all encryption services
 */
export async function createFinancialEncryptionSystem(config?: Record<string, unknown>) {
  const keyManagementConfig = config as any;
  
  const { createKeyManagementService } = await import('./key-management');
  const { createFieldEncryptionService } = await import('./field-encryption');
  const { createStorageEncryptionService } = await import('./storage-encryption');
  const { createTransmissionSecurityService } = await import('./transmission-security');
  const { createFinancialAuditLogger } = await import('./audit-logger');
  const { createPciDssComplianceValidator } = await import('./compliance-validator');
  
  return {
    keyManagement: createKeyManagementService(keyManagementConfig),
    fieldEncryption: createFieldEncryptionService(keyManagementConfig),
    storageEncryption: createStorageEncryptionService(keyManagementConfig),
    transmissionSecurity: createTransmissionSecurityService(keyManagementConfig),
    auditLogger: createFinancialAuditLogger(),
    complianceValidator: createPciDssComplianceValidator(keyManagementConfig)
  };
}

export default createFinancialEncryptionSystem;
