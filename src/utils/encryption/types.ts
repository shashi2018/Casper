/**
 * Casper Encryption Utility - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for enterprise-grade
 * encryption operations using Google Cloud KMS and Secret Manager.
 * 
 * @module @casper/encryption/types
 */

/**
 * Data classification levels for compliance requirements
 */
export enum DataClassification {
  /** User personal information - GDPR/CCPA compliance */
  USER_DATA = 'user-data',
  /** Financial and payment data - PCI-DSS compliance */
  FINANCIAL_DATA = 'financial-data',
  /** API keys and service credentials - SOC2 compliance */
  API_KEYS = 'api-keys',
  /** General data with standard encryption */
  GENERAL = 'general'
}

/**
 * Compliance frameworks supported
 */
export enum ComplianceFramework {
  /** General Data Protection Regulation */
  GDPR = 'gdpr',
  /** California Consumer Privacy Act */
  CCPA = 'ccpa',
  /** Payment Card Industry Data Security Standard */
  PCI_DSS = 'pci-dss',
  /** Sarbanes-Oxley Act */
  SOX = 'sox',
  /** Service Organization Control 2 */
  SOC2 = 'soc2'
}

/**
 * KMS key purpose types
 */
export enum KeyPurpose {
  /** Symmetric encryption/decryption */
  ENCRYPT_DECRYPT = 'ENCRYPT_DECRYPT',
  /** Asymmetric signing */
  ASYMMETRIC_SIGN = 'ASYMMETRIC_SIGN',
  /** Asymmetric decryption */
  ASYMMETRIC_DECRYPT = 'ASYMMETRIC_DECRYPT'
}

/**
 * Protection level for KMS keys
 */
export enum ProtectionLevel {
  /** Software-based key protection */
  SOFTWARE = 'SOFTWARE',
  /** Hardware Security Module (HSM) protection */
  HSM = 'HSM',
  /** External key management */
  EXTERNAL = 'EXTERNAL',
  /** External VPC key management */
  EXTERNAL_VPC = 'EXTERNAL_VPC'
}

/**
 * Encryption algorithm types supported
 */
export enum EncryptionAlgorithm {
  /** Google symmetric encryption (AES-256-GCM) */
  GOOGLE_SYMMETRIC_ENCRYPTION = 'GOOGLE_SYMMETRIC_ENCRYPTION',
  /** AES-256-GCM for envelope encryption DEKs */
  AES_256_GCM = 'AES_256_GCM',
  /** AES-128-GCM for lighter encryption needs */
  AES_128_GCM = 'AES_128_GCM'
}

/**
 * KMS configuration for a specific key ring
 */
export interface KmsKeyRingConfig {
  /** Key ring name */
  name: string;
  /** Key ring resource ID */
  resourceId: string;
  /** GCP location */
  location: string;
  /** Data classification this key ring serves */
  dataClassification: DataClassification;
  /** Associated compliance frameworks */
  complianceFrameworks: ComplianceFramework[];
  /** Default crypto key name for this ring */
  defaultCryptoKey: string;
}

/**
 * Complete KMS configuration
 */
export interface KmsConfig {
  /** GCP project ID */
  projectId: string;
  /** KMS location/region */
  location: string;
  /** Key ring configurations */
  keyRings: Record<DataClassification, KmsKeyRingConfig>;
  /** Enable envelope encryption */
  envelopeEncryptionEnabled: boolean;
  /** DEK KEK resource ID (for envelope encryption) */
  dekKekResourceId?: string;
  /** Request timeout in milliseconds */
  requestTimeout: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Retry delay in milliseconds */
  retryDelay: number;
}

/**
 * Secret Manager configuration
 */
export interface SecretManagerConfig {
  /** GCP project ID */
  projectId: string;
  /** Secret prefix for naming */
  secretPrefix: string;
  /** Enable secret caching */
  enableCaching: boolean;
  /** Cache TTL in milliseconds */
  cacheTtl: number;
  /** Maximum cache size */
  maxCacheSize: number;
  /** Enable automatic secret rotation handling */
  enableRotationHandling: boolean;
  /** Rotation check interval in milliseconds */
  rotationCheckInterval: number;
  /** Request timeout in milliseconds */
  requestTimeout: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Retry delay in milliseconds */
  retryDelay: number;
}

/**
 * Complete encryption service configuration
 */
export interface EncryptionServiceConfig {
  /** KMS configuration */
  kms: KmsConfig;
  /** Secret Manager configuration */
  secrets: SecretManagerConfig;
  /** Environment name */
  environment: string;
  /** Enable debug logging */
  debugLogging: boolean;
  /** Enable audit logging */
  auditLogging: boolean;
}

/**
 * Result of an encryption operation
 */
export interface EncryptionResult {
  /** Encrypted data (base64 encoded) */
  ciphertext: string;
  /** Encrypted DEK (for envelope encryption, base64 encoded) */
  encryptedDek?: string;
  /** Key version used for encryption */
  keyVersion?: string;
  /** Key resource ID used */
  keyResourceId: string;
  /** Initialization vector (base64 encoded) */
  iv?: string;
  /** Authentication tag (base64 encoded) */
  authTag?: string;
  /** Timestamp of encryption */
  timestamp: Date;
  /** Data classification used */
  dataClassification: DataClassification;
}

/**
 * Result of a decryption operation
 */
export interface DecryptionResult {
  /** Decrypted plaintext */
  plaintext: Buffer;
  /** Key version used for decryption */
  keyVersion?: string;
  /** Timestamp of decryption */
  timestamp: Date;
}

/**
 * Envelope encryption result
 */
export interface EnvelopeEncryptionResult {
  /** Encrypted data (base64 encoded) */
  encryptedData: string;
  /** Encrypted DEK (base64 encoded) */
  encryptedDek: string;
  /** DEK public key or identifier */
  dekIdentifier: string;
  /** KEK resource ID used to encrypt DEK */
  kekResourceId: string;
  /** Initialization vector (base64 encoded) */
  iv: string;
  /** Authentication tag (base64 encoded) */
  authTag: string;
  /** Timestamp of encryption */
  timestamp: Date;
  /** Data classification */
  dataClassification: DataClassification;
}

/**
 * Envelope decryption result
 */
export interface EnvelopeDecryptionResult {
  /** Decrypted plaintext */
  plaintext: Buffer;
  /** KEK resource ID used */
  kekResourceId: string;
  /** Timestamp of decryption */
  timestamp: Date;
}

/**
 * Secret version information
 */
export interface SecretVersion {
  /** Secret version ID */
  versionId: string;
  /** Secret name */
  secretName: string;
  /** Version payload */
  payload: string;
  /** Version creation timestamp */
  createdAt: Date;
  /** Version enabled status */
  enabled: boolean;
}

/**
 * Cached secret with metadata
 */
export interface CachedSecret {
  /** Secret value */
  value: string;
  /** Cache timestamp */
  cachedAt: Date;
  /** Secret version ID */
  versionId: string;
  /** Expiration timestamp */
  expiresAt: Date;
}

/**
 * Secret rotation event
 */
export interface SecretRotationEvent {
  /** Secret name */
  secretName: string;
  /** Old version ID */
  oldVersionId: string;
  /** New version ID */
  newVersionId: string;
  /** Rotation timestamp */
  rotatedAt: Date;
  /** Rotation status */
  status: 'success' | 'failed' | 'pending';
}

/**
 * Error types for encryption operations
 */
export enum EncryptionErrorType {
  /** KMS service error */
  KMS_ERROR = 'KMS_ERROR',
  /** Secret Manager service error */
  SECRET_MANAGER_ERROR = 'SECRET_MANAGER_ERROR',
  /** Encryption operation failed */
  ENCRYPTION_FAILED = 'ENCRYPTION_FAILED',
  /** Decryption operation failed */
  DECRYPTION_FAILED = 'DECRYPTION_FAILED',
  /** Invalid key configuration */
  INVALID_KEY_CONFIG = 'INVALID_KEY_CONFIG',
  /** Invalid input data */
  INVALID_INPUT = 'INVALID_INPUT',
  /** Key not found */
  KEY_NOT_FOUND = 'KEY_NOT_FOUND',
  /** Secret not found */
  SECRET_NOT_FOUND = 'SECRET_NOT_FOUND',
  /** Cache error */
  CACHE_ERROR = 'CACHE_ERROR',
  /** Timeout error */
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  /** Permission denied */
  PERMISSION_DENIED = 'PERMISSION_DENIED'
}

/**
 * Custom error class for encryption operations
 */
export class EncryptionError extends Error {
  /** Error type */
  public readonly type: EncryptionErrorType;
  /** Original error (if wrapped) */
  public readonly cause?: Error;
  /** Additional error context */
  public readonly context?: Record<string, unknown>;
  /** Retryable flag */
  public readonly retryable: boolean;

  constructor(
    message: string,
    type: EncryptionErrorType,
    cause?: Error,
    context?: Record<string, unknown>,
    retryable: boolean = false
  ) {
    super(message);
    this.name = 'EncryptionError';
    this.type = type;
    this.cause = cause;
    this.context = context;
    this.retryable = retryable;
    
    // Maintains proper stack trace for where error was created
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, EncryptionError);
    }
  }
}

/**
 * Data classification handler interface
 */
export interface IDataClassificationHandler {
  /** Data classification this handler serves */
  readonly classification: DataClassification;
  /** Associated compliance frameworks */
  readonly complianceFrameworks: ComplianceFramework[];
  
  /**
   * Encrypt data using the appropriate key ring
   */
  encrypt(data: Buffer | string, context?: Record<string, string>): Promise<EncryptionResult>;
  
  /**
   * Decrypt data using the appropriate key ring
   */
  decrypt(encryptedData: string, context?: Record<string, string>): Promise<DecryptionResult>;
  
  /**
   * Encrypt data using envelope encryption pattern
   */
  encryptWithEnvelope(data: Buffer | string, context?: Record<string, string>): Promise<EnvelopeEncryptionResult>;
  
  /**
   * Decrypt data using envelope encryption pattern
   */
  decryptWithEnvelope(envelopeResult: EnvelopeEncryptionResult): Promise<EnvelopeDecryptionResult>;
}

/**
 * Secret Manager client interface
 */
export interface ISecretManagerClient {
  /**
   * Access a secret by name
   */
  accessSecret(secretName: string, version?: string): Promise<SecretVersion>;
  
  /**
   * Add a new secret version
   */
  addSecretVersion(secretName: string, payload: string): Promise<SecretVersion>;
  
  /**
   * List all versions of a secret
   */
  listSecretVersions(secretName: string): Promise<SecretVersion[]>;
  
  /**
   * Enable a secret version
   */
  enableSecretVersion(secretName: string, versionId: string): Promise<void>;
  
  /**
   * Disable a secret version
   */
  disableSecretVersion(secretName: string, versionId: string): Promise<void>;
  
  /**
   * Destroy a secret version
   */
  destroySecretVersion(secretName: string, versionId: string): Promise<void>;
  
  /**
   * Get cached secret value
   */
  getCachedSecret(secretName: string): Promise<string | null>;
  
  /**
   * Invalidate cache for a secret
   */
  invalidateCache(secretName: string): void;
  
  /**
   * Clear all cached secrets
   */
  clearCache(): void;
  
  /**
   * Register a listener for secret rotation events
   */
  onRotation(secretName: string, listener: (event: SecretRotationEvent) => void): void;
  
  /**
   * Close the client and release resources
   */
  close(): Promise<void>;
}

/**
 * KMS client interface
 */
export interface IKmsClient {
  /**
   * Encrypt data using a symmetric key
   */
  encrypt(keyId: string, plaintext: Buffer, additionalAuthenticatedData?: Buffer): Promise<Buffer>;
  
  /**
   * Decrypt data using a symmetric key
   */
  decrypt(keyId: string, ciphertext: Buffer, additionalAuthenticatedData?: Buffer): Promise<Buffer>;
  
  /**
   * Encrypt data using envelope encryption (wrap a DEK)
   */
  wrapKey(keyId: string, plaintext: Buffer): Promise<Buffer>;
  
  /**
   * Decrypt data using envelope encryption (unwrap a DEK)
   */
  unwrapKey(keyId: string, wrappedKey: Buffer): Promise<Buffer>;
  
  /**
   * Generate a random DEK for envelope encryption
   */
  generateDek(keySize: number): Promise<Buffer>;
  
  /**
   * Get key metadata
   */
  getKeyMetadata(keyId: string): Promise<KeyMetadata>;
  
  /**
   * Close the client and release resources
   */
  close(): Promise<void>;
}

/**
 * Key metadata information
 */
export interface KeyMetadata {
  /** Key resource ID */
  resourceId: string;
  /** Key name */
  name: string;
  /** Key ring name */
  keyRing: string;
  /** Key purpose */
  purpose: KeyPurpose;
  /** Protection level */
  protectionLevel: ProtectionLevel;
  /** Primary version ID */
  primaryVersion: string;
  /** Key state */
  state: string;
  /** Creation time */
  createTime: Date;
  /** Next rotation time */
  nextRotationTime?: Date;
}

/**
 * Audit log entry for encryption operations
 */
export interface AuditLogEntry {
  /** Operation type */
  operation: 'encrypt' | 'decrypt' | 'wrap' | 'unwrap' | 'secret_access' | 'secret_rotate';
  /** Data classification */
  dataClassification?: DataClassification;
  /** Key or secret resource ID */
  resourceId: string;
  /** Operation timestamp */
  timestamp: Date;
  /** Operation result */
  success: boolean;
  /** Error message if failed */
  errorMessage?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Additional context */
  context?: Record<string, unknown>;
}

/**
 * Logger interface for encryption operations
 */
export interface EncryptionLogger {
  /** Log debug message */
  debug(message: string, context?: Record<string, unknown>): void;
  /** Log info message */
  info(message: string, context?: Record<string, unknown>): void;
  /** Log warning message */
  warn(message: string, context?: Record<string, unknown>): void;
  /** Log error message */
  error(message: string, error?: Error, context?: Record<string, unknown>): void;
  /** Log audit event */
  audit(entry: AuditLogEntry): void;
}
