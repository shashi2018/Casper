/**
 * Casper Encryption Utility - Main Encryption Service
 * 
 * Unified encryption service that integrates KMS, Secret Manager,
 * envelope encryption, and data classification handlers.
 * 
 * @module @casper/encryption/service
 */

import {
  EncryptionServiceConfig,
  DataClassification,
  ComplianceFramework,
  EncryptionResult,
  DecryptionResult,
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult,
  EncryptionError,
  EncryptionErrorType,
  EncryptionLogger,
  AuditLogEntry,
  IKmsClient,
  ISecretManagerClient,
  IDataClassificationHandler,
  SecretVersion,
  SecretRotationEvent
} from './types';
import { buildConfig, validateConfig, getKeyResourceId } from './config';
import { KmsClient, createKmsClient } from './kms-client';
import { EnvelopeEncryption, createEnvelopeEncryption } from './envelope';
import {
  UserDataEncryption,
  FinancialDataEncryption,
  ApiKeyEncryption,
  createDataClassificationHandlers
} from './handlers';
import { SecretManagerClient, createSecretManagerClient } from '../secrets/secret-manager';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

// Shim for Buffer when @types/node is not available
declare const Buffer: {
  from(data: string | Buffer, encoding?: string): Buffer;
  alloc(size: number): Buffer;
  concat(buffers: Buffer[], totalLength?: number): Buffer;
};

/**
 * Default logger implementation
 */
class DefaultLogger implements EncryptionLogger {
  debug(message: string, context?: Record<string, unknown>): void {
    _logger.debug(`[DEBUG] ${message}`, context || '');
  }
  
  info(message: string, context?: Record<string, unknown>): void {
    _logger.info(`[INFO] ${message}`, context || '');
  }
  
  warn(message: string, context?: Record<string, unknown>): void {
    _logger.warn(`[WARN] ${message}`, context || '');
  }
  
  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    _logger.error(`[ERROR] ${message}`, error?.message || '', context || '');
  }
  
  audit(entry: AuditLogEntry): void {
    _logger.info(`[AUDIT] ${entry.operation} ${entry.resourceId} ${entry.success ? 'SUCCESS' : 'FAILED'} ${entry.durationMs}ms`);
  }
}

/**
 * Main encryption service class
 * 
 * Provides a unified interface for all encryption operations including:
 * - Direct KMS encryption/decryption
 * - Envelope encryption with DEK/KEK pattern
 * - Data classification-specific handlers
 * - Secret Manager integration
 * - Caching and rotation handling
 */
export class EncryptionService {
  private readonly config: EncryptionServiceConfig;
  private readonly logger: EncryptionLogger;
  private readonly kmsClient: IKmsClient;
  private readonly secretManagerClient: ISecretManagerClient;
  private readonly envelopeEncryption: EnvelopeEncryption;
  private readonly handlers: {
    userData: UserDataEncryption;
    financialData: FinancialDataEncryption;
    apiKey: ApiKeyEncryption;
  };
  private initialized: boolean = false;

  /**
   * Create a new encryption service
   * 
   * @param config - Service configuration (or environment string for auto-config)
   * @param logger - Optional custom logger (uses default console logger if not provided)
   */
  constructor(
    config: EncryptionServiceConfig | string,
    logger?: EncryptionLogger
  ) {
    this.config = typeof config === 'string' ? buildConfig(config) : config;
    this.logger = logger || new DefaultLogger();
    
    // Validate configuration
    const errors = validateConfig(this.config);
    if (errors.length > 0) {
      throw new EncryptionError(
        `Invalid configuration: ${errors.join(', ')}`,
        EncryptionErrorType.INVALID_KEY_CONFIG
      );
    }

    // Initialize KMS client
    this.kmsClient = createKmsClient(
      {
        projectId: this.config.kms.projectId,
        location: this.config.kms.location,
        requestTimeout: this.config.kms.requestTimeout,
        maxRetries: this.config.kms.maxRetries,
        retryDelay: this.config.kms.retryDelay
      },
      this.logger
    );

    // Initialize Secret Manager client
    this.secretManagerClient = createSecretManagerClient(
      this.config.secrets,
      this.logger
    );

    // Initialize envelope encryption
    this.envelopeEncryption = createEnvelopeEncryption(
      this.kmsClient,
      this.logger
    );

    // Initialize data classification handlers
    this.handlers = createDataClassificationHandlers(
      this.kmsClient,
      this.logger,
      this.config.kms.projectId,
      this.config.environment
    );

    this.logger.info('Encryption service created', {
      environment: this.config.environment,
      envelopeEncryptionEnabled: this.config.kms.envelopeEncryptionEnabled
    });
  }

  /**
   * Initialize the service (async setup if needed)
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    this.logger.info('Initializing encryption service');
    
    // Perform any async initialization here
    // For example, verify KMS connectivity, preload cache, etc.
    
    this.initialized = true;
    this.logger.info('Encryption service initialized successfully');
  }

  /**
   * Encrypt data using direct KMS encryption
   * 
   * @param data - Data to encrypt
   * @param classification - Data classification
   * @param keyName - Optional specific key name
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encrypt(
    data: Buffer | string,
    classification: DataClassification,
    keyName?: string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    const handler = this.getHandlerForClassification(classification);
    return handler.encrypt(data, context);
  }

  /**
   * Decrypt data using direct KMS decryption
   * 
   * @param encryptedData - Base64 encoded encrypted data
   * @param classification - Data classification
   * @param keyName - Optional specific key name
   * @param context - Additional context for audit logging
   * @returns Decryption result
   */
  async decrypt(
    encryptedData: string,
    classification: DataClassification,
    keyName?: string,
    context?: Record<string, string>
  ): Promise<DecryptionResult> {
    const handler = this.getHandlerForClassification(classification);
    return handler.decrypt(encryptedData, context);
  }

  /**
   * Encrypt data using envelope encryption pattern
   * 
   * This generates a random DEK, encrypts the data with it,
   * then wraps the DEK with the KEK from KMS.
   * 
   * @param data - Data to encrypt
   * @param classification - Data classification
   * @param context - Additional context for audit logging
   * @returns Envelope encryption result
   */
  async encryptWithEnvelope(
    data: Buffer | string,
    classification: DataClassification,
    context?: Record<string, string>
  ): Promise<EnvelopeEncryptionResult> {
    const kekResourceId = this.getKekResourceId(classification);
    
    return this.envelopeEncryption.encrypt(
      kekResourceId,
      data,
      classification,
      context
    );
  }

  /**
   * Decrypt data using envelope encryption pattern
   * 
   * This unwraps the DEK with the KEK from KMS,
   * then decrypts the data with the DEK.
   * 
   * @param envelopeResult - Envelope encryption result
   * @returns Envelope decryption result
   */
  async decryptWithEnvelope(
    envelopeResult: EnvelopeEncryptionResult
  ): Promise<EnvelopeDecryptionResult> {
    const kekResourceId = envelopeResult.kekResourceId;
    
    return this.envelopeEncryption.decrypt(kekResourceId, envelopeResult);
  }

  /**
   * Create a serialized envelope for storage
   * 
   * @param data - Data to encrypt
   * @param classification - Data classification
   * @returns Serialized envelope buffer
   */
  async createSerializedEnvelope(
    data: Buffer | string,
    classification: DataClassification
  ): Promise<Buffer> {
    const kekResourceId = this.getKekResourceId(classification);
    
    return this.envelopeEncryption.createSerializedEnvelope(
      kekResourceId,
      data,
      classification
    );
  }

  /**
   * Parse and decrypt a serialized envelope
   * 
   * @param envelope - Serialized envelope buffer
   * @param classification - Data classification
   * @returns Decrypted plaintext
   */
  async parseAndDecryptEnvelope(
    envelope: Buffer,
    classification: DataClassification
  ): Promise<Buffer> {
    const kekResourceId = this.getKekResourceId(classification);
    
    return this.envelopeEncryption.parseAndDecryptEnvelope(
      kekResourceId,
      envelope,
      classification
    );
  }

  // ===== User Data Encryption Methods =====

  /**
   * Encrypt user PII data (GDPR/CCPA compliant)
   */
  async encryptUserPii(data: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.userData.encryptUserPii(data, context);
  }

  /**
   * Decrypt user PII data
   */
  async decryptUserPii(encryptedData: string, context?: Record<string, string>): Promise<DecryptionResult> {
    return this.handlers.userData.decryptUserPii(encryptedData, context);
  }

  /**
   * Encrypt user session data
   */
  async encryptUserSession(data: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.userData.encryptUserSession(data, context);
  }

  // ===== Financial Data Encryption Methods =====

  /**
   * Encrypt payment data (PCI-DSS compliant)
   */
  async encryptPaymentData(data: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.financialData.encryptPaymentData(data, context);
  }

  /**
   * Decrypt payment data
   */
  async decryptPaymentData(encryptedData: string, context?: Record<string, string>): Promise<DecryptionResult> {
    return this.handlers.financialData.decryptPaymentData(encryptedData, context);
  }

  /**
   * Encrypt transaction data
   */
  async encryptTransaction(data: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.financialData.encryptTransaction(data, context);
  }

  // ===== API Key Encryption Methods =====

  /**
   * Encrypt API key (SOC2 compliant)
   */
  async encryptApiKey(apiKey: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.apiKey.encryptApiKey(apiKey, context);
  }

  /**
   * Decrypt API key
   */
  async decryptApiKey(encryptedApiKey: string, context?: Record<string, string>): Promise<DecryptionResult> {
    return this.handlers.apiKey.decryptApiKey(encryptedApiKey, context);
  }

  /**
   * Encrypt OAuth signing key
   */
  async encryptOAuthSigningKey(key: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult> {
    return this.handlers.apiKey.encryptOAuthSigningKey(key, context);
  }

  // ===== Secret Manager Methods =====

  /**
   * Access a secret from Secret Manager
   */
  async accessSecret(secretName: string, version?: string): Promise<SecretVersion> {
    return this.secretManagerClient.accessSecret(secretName, version);
  }

  /**
   * Add a new secret version
   */
  async addSecretVersion(secretName: string, payload: string): Promise<SecretVersion> {
    return this.secretManagerClient.addSecretVersion(secretName, payload);
  }

  /**
   * Get cached secret value
   */
  async getCachedSecret(secretName: string): Promise<string | null> {
    return this.secretManagerClient.getCachedSecret(secretName);
  }

  /**
   * Register a listener for secret rotation events
   */
  onSecretRotation(secretName: string, listener: (event: SecretRotationEvent) => void): void {
    this.secretManagerClient.onRotation(secretName, listener);
  }

  /**
   * Invalidate cache for a secret
   */
  invalidateSecretCache(secretName: string): void {
    this.secretManagerClient.invalidateCache(secretName);
  }

  // ===== Utility Methods =====

  /**
   * Get compliance frameworks for a data classification
   */
  getComplianceFrameworks(classification: DataClassification): ComplianceFramework[] {
    return this.config.kms.keyRings[classification]?.complianceFrameworks || [];
  }

  /**
   * Get the KMS key resource ID for a classification
   */
  getKeyResourceId(classification: DataClassification, keyName?: string): string {
    return getKeyResourceId(
      this.config.kms.projectId,
      this.config.environment,
      classification,
      keyName
    );
  }

  /**
   * Get the configuration
   */
  getConfig(): EncryptionServiceConfig {
    return { ...this.config };
  }

  /**
   * Close the service and release resources
   */
  async close(): Promise<void> {
    this.logger.info('Closing encryption service');
    
    await this.kmsClient.close();
    await this.secretManagerClient.close();
    
    this.initialized = false;
    this.logger.info('Encryption service closed');
  }

  /**
   * Get the handler for a data classification
   */
  private getHandlerForClassification(classification: DataClassification): IDataClassificationHandler {
    switch (classification) {
      case DataClassification.USER_DATA:
        return this.handlers.userData;
      case DataClassification.FINANCIAL_DATA:
        return this.handlers.financialData;
      case DataClassification.API_KEYS:
        return this.handlers.apiKey;
      default:
        throw new EncryptionError(
          `No handler for data classification: ${classification}`,
          EncryptionErrorType.INVALID_KEY_CONFIG,
          undefined,
          { classification }
        );
    }
  }

  /**
   * Get the KEK resource ID for envelope encryption
   */
  private getKekResourceId(classification: DataClassification): string {
    if (this.config.kms.dekKekResourceId) {
      return this.config.kms.dekKekResourceId;
    }
    
    // Fall back to the classification-specific key
    return this.getKeyResourceId(classification);
  }
}

/**
 * Factory function to create an encryption service
 * 
 * @param config - Service configuration or environment string
 * @param logger - Optional custom logger
 * @returns Encryption service instance
 */
export function createEncryptionService(
  config: EncryptionServiceConfig | string,
  logger?: EncryptionLogger
): EncryptionService {
  return new EncryptionService(config, logger);
}

export default EncryptionService;
