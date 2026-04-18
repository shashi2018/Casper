/**
 * Casper Encryption Utility - Data Classification Handlers
 * 
 * Handlers for different data classifications with compliance-specific
 * encryption using the appropriate KMS key rings.
 * 
 * @module @casper/encryption/handlers
 */

import {
  DataClassification,
  ComplianceFramework,
  IDataClassificationHandler,
  EncryptionResult,
  DecryptionResult,
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult,
  EncryptionError,
  EncryptionErrorType,
  EncryptionLogger,
  IKmsClient,
  AuditLogEntry,
  KmsKeyRingConfig
} from '../types';

// Shim for Buffer when @types/node is not available
declare const Buffer: {
  from(data: string | Buffer, encoding?: string): Buffer;
  alloc(size: number): Buffer;
  concat(buffers: Buffer[], totalLength?: number): Buffer;
};

/**
 * Base class for data classification handlers
 * 
 * Provides common functionality for encryption/decryption operations
 * with data classification-specific key ring selection.
 */
abstract class BaseDataClassificationHandler implements IDataClassificationHandler {
  abstract readonly classification: DataClassification;
  abstract readonly complianceFrameworks: ComplianceFramework[];
  
  protected readonly kmsClient: IKmsClient;
  protected readonly logger: EncryptionLogger;
  protected readonly keyRingConfig: KmsKeyRingConfig;
  protected readonly projectId: string;
  protected readonly environment: string;

  /**
   * Create a new handler instance
   */
  constructor(
    kmsClient: IKmsClient,
    logger: EncryptionLogger,
    keyRingConfig: KmsKeyRingConfig,
    projectId: string,
    environment: string
  ) {
    this.kmsClient = kmsClient;
    this.logger = logger;
    this.keyRingConfig = keyRingConfig;
    this.projectId = projectId;
    this.environment = environment;
  }

  /**
   * Get the full KMS key resource ID for this handler
   * 
   * @param keyName - Optional key name (uses default if not specified)
   * @returns Full KMS key resource ID
   */
  protected getKeyResourceId(keyName?: string): string {
    const name = keyName || this.keyRingConfig.defaultCryptoKey;
    const keyRingName = `casper-${this.environment}-${this.keyRingConfig.name}`;
    
    return `projects/${this.projectId}/locations/${this.keyRingConfig.location}/keyRings/${keyRingName}/cryptoKeys/${name}`;
  }

  /**
   * Encrypt data using the appropriate key ring
   */
  async encrypt(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'encrypt',
      dataClassification: this.classification,
      resourceId: this.getKeyResourceId(),
      timestamp: new Date(),
      success: false,
      durationMs: 0,
      context
    };

    try {
      const dataBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
      const keyId = this.getKeyResourceId();

      this.logger.debug(`Encrypting ${this.classification} data`, {
        keyId,
        dataLength: dataBuffer.length,
        complianceFrameworks: this.complianceFrameworks
      });

      const ciphertext = await this.kmsClient.encrypt(keyId, dataBuffer);

      const result: EncryptionResult = {
        ciphertext: ciphertext.toString('base64'),
        keyResourceId: keyId,
        timestamp: new Date(),
        dataClassification: this.classification
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug(`${this.classification} data encrypted successfully`, {
        keyId,
        durationMs: auditEntry.durationMs
      });

      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error(`${this.classification} encryption failed`, error as Error, {
        classification: this.classification
      });

      throw new EncryptionError(
        `${this.classification} encryption failed: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.ENCRYPTION_FAILED,
        error instanceof Error ? error : undefined,
        { classification: this.classification, complianceFrameworks: this.complianceFrameworks }
      );
    }
  }

  /**
   * Decrypt data using the appropriate key ring
   */
  async decrypt(
    encryptedData: string,
    context?: Record<string, string>
  ): Promise<DecryptionResult> {
    const startTime = Date.now();
    const auditEntry: AuditLogEntry = {
      operation: 'decrypt',
      dataClassification: this.classification,
      resourceId: this.getKeyResourceId(),
      timestamp: new Date(),
      success: false,
      durationMs: 0,
      context
    };

    try {
      const ciphertext = Buffer.from(encryptedData, 'base64');
      const keyId = this.getKeyResourceId();

      this.logger.debug(`Decrypting ${this.classification} data`, {
        keyId,
        dataLength: ciphertext.length
      });

      const plaintext = await this.kmsClient.decrypt(keyId, ciphertext);

      const result: DecryptionResult = {
        plaintext,
        timestamp: new Date()
      };

      auditEntry.success = true;
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.debug(`${this.classification} data decrypted successfully`, {
        keyId,
        durationMs: auditEntry.durationMs
      });

      return result;
    } catch (error) {
      auditEntry.success = false;
      auditEntry.errorMessage = error instanceof Error ? error.message : String(error);
      auditEntry.durationMs = Date.now() - startTime;
      this.logger.audit(auditEntry);

      this.logger.error(`${this.classification} decryption failed`, error as Error, {
        classification: this.classification
      });

      throw new EncryptionError(
        `${this.classification} decryption failed: ${error instanceof Error ? error.message : String(error)}`,
        EncryptionErrorType.DECRYPTION_FAILED,
        error instanceof Error ? error : undefined,
        { classification: this.classification, complianceFrameworks: this.complianceFrameworks }
      );
    }
  }

  /**
   * Encrypt data using envelope encryption pattern
   * 
   * Note: This is a placeholder - actual implementation requires
   * the EnvelopeEncryption class which handles DEK generation and wrapping.
   */
  async encryptWithEnvelope(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EnvelopeEncryptionResult> {
    throw new EncryptionError(
      'Envelope encryption requires EnvelopeEncryption class. Use the encryption service instead.',
      EncryptionErrorType.ENCRYPTION_FAILED,
      undefined,
      { classification: this.classification }
    );
  }

  /**
   * Decrypt data using envelope encryption pattern
   * 
   * Note: This is a placeholder - actual implementation requires
   * the EnvelopeEncryption class which handles DEK unwrapping.
   */
  async decryptWithEnvelope(
    envelopeResult: EnvelopeEncryptionResult
  ): Promise<EnvelopeDecryptionResult> {
    throw new EncryptionError(
      'Envelope decryption requires EnvelopeEncryption class. Use the encryption service instead.',
      EncryptionErrorType.DECRYPTION_FAILED,
      undefined,
      { classification: this.classification }
    );
  }
}

/**
 * User Data Encryption Handler
 * 
 * Handles encryption/decryption of user personal information
 * with GDPR and CCPA compliance requirements.
 * 
 * Uses the user-data-keyring with user-pii-key crypto key.
 */
export class UserDataEncryption extends BaseDataClassificationHandler {
  readonly classification = DataClassification.USER_DATA;
  readonly complianceFrameworks = [ComplianceFramework.GDPR, ComplianceFramework.CCPA];

  /**
   * Create a new user data encryption handler
   */
  constructor(
    kmsClient: IKmsClient,
    logger: EncryptionLogger,
    projectId: string,
    environment: string
  ) {
    super(
      kmsClient,
      logger,
      {
        name: 'user-data-keyring',
        resourceId: '',
        location: 'global',
        dataClassification: DataClassification.USER_DATA,
        complianceFrameworks: [ComplianceFramework.GDPR, ComplianceFramework.CCPA],
        defaultCryptoKey: 'user-pii-key'
      },
      projectId,
      environment
    );
  }

  /**
   * Encrypt user PII data
   * 
   * @param data - User personal information to encrypt
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptUserPii(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    return this.encrypt(data, { purpose: 'user-pii', ...context });
  }

  /**
   * Decrypt user PII data
   * 
   * @param encryptedData - Encrypted user personal information
   * @param context - Additional context for audit logging
   * @returns Decryption result
   */
  async decryptUserPii(
    encryptedData: string,
    context?: Record<string, string>
  ): Promise<DecryptionResult> {
    return this.decrypt(encryptedData, { purpose: 'user-pii', ...context });
  }

  /**
   * Encrypt user session data
   * 
   * @param data - User session data to encrypt
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptUserSession(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    const keyId = this.getKeyResourceId('user-session-key');
    const dataBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    
    const ciphertext = await this.kmsClient.encrypt(keyId, dataBuffer);
    
    return {
      ciphertext: ciphertext.toString('base64'),
      keyResourceId: keyId,
      timestamp: new Date(),
      dataClassification: this.classification
    };
  }
}

/**
 * Financial Data Encryption Handler
 * 
 * Handles encryption/decryption of payment and financial data
 * with PCI-DSS and SOX compliance requirements.
 * 
 * Uses the financial-data-keyring with payment-key crypto key.
 */
export class FinancialDataEncryption extends BaseDataClassificationHandler {
  readonly classification = DataClassification.FINANCIAL_DATA;
  readonly complianceFrameworks = [ComplianceFramework.PCI_DSS, ComplianceFramework.SOX];

  /**
   * Create a new financial data encryption handler
   */
  constructor(
    kmsClient: IKmsClient,
    logger: EncryptionLogger,
    projectId: string,
    environment: string
  ) {
    super(
      kmsClient,
      logger,
      {
        name: 'financial-data-keyring',
        resourceId: '',
        location: 'global',
        dataClassification: DataClassification.FINANCIAL_DATA,
        complianceFrameworks: [ComplianceFramework.PCI_DSS, ComplianceFramework.SOX],
        defaultCryptoKey: 'payment-key'
      },
      projectId,
      environment
    );
  }

  /**
   * Encrypt payment data
   * 
   * @param data - Payment data to encrypt (card numbers, etc.)
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptPaymentData(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    return this.encrypt(data, { purpose: 'payment-data', ...context });
  }

  /**
   * Decrypt payment data
   * 
   * @param encryptedData - Encrypted payment data
   * @param context - Additional context for audit logging
   * @returns Decryption result
   */
  async decryptPaymentData(
    encryptedData: string,
    context?: Record<string, string>
  ): Promise<DecryptionResult> {
    return this.decrypt(encryptedData, { purpose: 'payment-data', ...context });
  }

  /**
   * Encrypt transaction data
   * 
   * @param data - Transaction data to encrypt
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptTransaction(
    data: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    const keyId = this.getKeyResourceId('transaction-key');
    const dataBuffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data;
    
    const ciphertext = await this.kmsClient.encrypt(keyId, dataBuffer);
    
    return {
      ciphertext: ciphertext.toString('base64'),
      keyResourceId: keyId,
      timestamp: new Date(),
      dataClassification: this.classification
    };
  }
}

/**
 * API Key Encryption Handler
 * 
 * Handles encryption/decryption of API keys and service credentials
 * with SOC2 compliance requirements.
 * 
 * Uses the api-keys-keyring with api-credential-key crypto key.
 */
export class ApiKeyEncryption extends BaseDataClassificationHandler {
  readonly classification = DataClassification.API_KEYS;
  readonly complianceFrameworks = [ComplianceFramework.SOC2];

  /**
   * Create a new API key encryption handler
   */
  constructor(
    kmsClient: IKmsClient,
    logger: EncryptionLogger,
    projectId: string,
    environment: string
  ) {
    super(
      kmsClient,
      logger,
      {
        name: 'api-keys-keyring',
        resourceId: '',
        location: 'global',
        dataClassification: DataClassification.API_KEYS,
        complianceFrameworks: [ComplianceFramework.SOC2],
        defaultCryptoKey: 'api-credential-key'
      },
      projectId,
      environment
    );
  }

  /**
   * Encrypt API key
   * 
   * @param apiKey - API key to encrypt
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptApiKey(
    apiKey: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    return this.encrypt(apiKey, { purpose: 'api-key', ...context });
  }

  /**
   * Decrypt API key
   * 
   * @param encryptedApiKey - Encrypted API key
   * @param context - Additional context for audit logging
   * @returns Decryption result
   */
  async decryptApiKey(
    encryptedApiKey: string,
    context?: Record<string, string>
  ): Promise<DecryptionResult> {
    return this.decrypt(encryptedApiKey, { purpose: 'api-key', ...context });
  }

  /**
   * Encrypt OAuth signing key
   * 
   * @param key - OAuth signing key to encrypt
   * @param context - Additional context for audit logging
   * @returns Encryption result
   */
  async encryptOAuthSigningKey(
    key: Buffer | string,
    context?: Record<string, string>
  ): Promise<EncryptionResult> {
    const keyId = this.getKeyResourceId('oauth-signing-key');
    const dataBuffer = typeof key === 'string' ? Buffer.from(key, 'utf8') : key;
    
    const ciphertext = await this.kmsClient.encrypt(keyId, dataBuffer);
    
    return {
      ciphertext: ciphertext.toString('base64'),
      keyResourceId: keyId,
      timestamp: new Date(),
      dataClassification: this.classification
    };
  }
}

/**
 * Factory function to create data classification handlers
 * 
 * @param kmsClient - KMS client instance
 * @param logger - Logger instance
 * @param projectId - GCP project ID
 * @param environment - Deployment environment
 * @returns Object containing all data classification handlers
 */
export function createDataClassificationHandlers(
  kmsClient: IKmsClient,
  logger: EncryptionLogger,
  projectId: string,
  environment: string
): {
  userData: UserDataEncryption;
  financialData: FinancialDataEncryption;
  apiKey: ApiKeyEncryption;
} {
  return {
    userData: new UserDataEncryption(kmsClient, logger, projectId, environment),
    financialData: new FinancialDataEncryption(kmsClient, logger, projectId, environment),
    apiKey: new ApiKeyEncryption(kmsClient, logger, projectId, environment)
  };
}

export { BaseDataClassificationHandler };
