/**
 * Casper Encryption Utility - Main Entry Point
 * 
 * Re-exports all encryption utilities for convenient imports.
 * 
 * @module @casper/encryption
 * 
 * @example
 * ```typescript
 * import { 
 *   EncryptionService, 
 *   DataClassification, 
 *   createEncryptionService 
 * } from '@casper/encryption';
 * 
 * const service = createEncryptionService('production');
 * await service.initialize();
 * 
 * const result = await service.encryptUserPii('sensitive data');
 * ```
 */

// Types and interfaces
export {
  DataClassification,
  ComplianceFramework,
  KeyPurpose,
  ProtectionLevel,
  EncryptionAlgorithm,
  KmsKeyRingConfig,
  KmsConfig,
  SecretManagerConfig,
  EncryptionServiceConfig,
  EncryptionResult,
  DecryptionResult,
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult,
  SecretVersion,
  CachedSecret,
  SecretRotationEvent,
  EncryptionErrorType,
  EncryptionError,
  IDataClassificationHandler,
  ISecretManagerClient,
  IKmsClient,
  KeyMetadata,
  AuditLogEntry,
  EncryptionLogger
} from './types';

// Configuration
export {
  buildConfig,
  getKeyResourceId,
  getSecretResourceId,
  getComplianceFrameworks,
  validateConfig,
  default as config
} from './config';

// KMS Client
export {
  KmsClient,
  createKmsClient
} from './kms-client';

// Envelope Encryption
export {
  EnvelopeEncryption,
  createEnvelopeEncryption
} from './envelope';

// Data Classification Handlers
export {
  UserDataEncryption,
  FinancialDataEncryption,
  ApiKeyEncryption,
  BaseDataClassificationHandler,
  createDataClassificationHandlers
} from './handlers';

// Main Service
export {
  EncryptionService,
  createEncryptionService,
  default as service
} from './service';
