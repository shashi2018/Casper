/**
 * Casper Financial Data Encryption - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for PCI DSS compliant
 * financial data encryption operations.
 * 
 * @module @casper/financial/encryption/types
 */

import { DataClassification, ComplianceFramework, EncryptionResult, DecryptionResult, AuditLogEntry } from '../../utils/encryption/types';

// Shim for Buffer when @types/node is not available
type BufferType = any;

/**
 * Sensitive financial field types that require encryption
 */
export enum FinancialFieldType {
  /** Bank account number */
  ACCOUNT_NUMBER = 'account_number',
  /** Bank routing number */
  ROUTING_NUMBER = 'routing_number',
  /** Social Security Number */
  SSN = 'ssn',
  /** Tax Identification Number */
  TIN = 'tin',
  /** Credit/Debit card number (PAN) */
  CARD_NUMBER = 'card_number',
  /** Card expiration date */
  CARD_EXPIRY = 'card_expiry',
  /** Card verification code */
  CARD_CVV = 'card_cvv',
  /** IBAN (International Bank Account Number) */
  IBAN = 'iban',
  /** SWIFT/BIC code */
  SWIFT_CODE = 'swift_code',
  /** Account holder name */
  ACCOUNT_HOLDER_NAME = 'account_holder_name',
  /** Account holder address */
  ACCOUNT_HOLDER_ADDRESS = 'account_holder_address',
  /** Date of birth */
  DATE_OF_BIRTH = 'date_of_birth',
  /** Driver's license number */
  DRIVERS_LICENSE = 'drivers_license',
  /** Passport number */
  PASSPORT_NUMBER = 'passport_number',
  /** Plaid access token */
  PLAID_ACCESS_TOKEN = 'plaid_access_token',
  /** Plaid item ID */
  PLAID_ITEM_ID = 'plaid_item_id',
  /** Transaction amount */
  TRANSACTION_AMOUNT = 'transaction_amount',
  /** Transaction description */
  TRANSACTION_DESCRIPTION = 'transaction_description',
  /** Account balance */
  ACCOUNT_BALANCE = 'account_balance'
}

/**
 * Encryption mode for different use cases
 */
export enum EncryptionMode {
  /** Standard probabilistic encryption (default) */
  STANDARD = 'standard',
  /** Deterministic encryption for searchable fields */
  DETERMINISTIC = 'deterministic',
  /** Format-preserving encryption for masked display */
  FORMAT_PRESERVING = 'format_preserving',
  /** Tokenization for card numbers */
  TOKENIZATION = 'tokenization'
}

/**
 * Financial data sensitivity levels
 */
export enum DataSensitivityLevel {
  /** Highly sensitive - requires strongest encryption (PAN, SSN, CVV) */
  CRITICAL = 'critical',
  /** Sensitive - requires strong encryption (account numbers, routing) */
  SENSITIVE = 'sensitive',
  /** Moderately sensitive - requires encryption (balances, transactions) */
  MODERATE = 'moderate',
  /** Low sensitivity - standard encryption (metadata) */
  LOW = 'low'
}

/**
 * Configuration for a specific financial field encryption
 */
export interface FieldEncryptionConfig {
  /** Field type identifier */
  fieldType: FinancialFieldType;
  /** Encryption mode to use */
  encryptionMode: EncryptionMode;
  /** Data sensitivity level */
  sensitivityLevel: DataSensitivityLevel;
  /** KMS key ring name for this field type */
  keyRingName: string;
  /** KMS key name for this field type */
  keyName: string;
  /** Whether field should be searchable (requires deterministic encryption) */
  searchable: boolean;
  /** Masking pattern for display (e.g., "****1234") */
  displayMask?: string;
  /** Maximum length for format-preserving encryption */
  maxLength?: number;
  /** PCI DSS requirement reference */
  pciRequirement?: string;
}

/**
 * Key management configuration
 */
export interface KeyManagementConfig {
  /** GCP project ID */
  projectId: string;
  /** KMS location/region */
  location: string;
  /** Environment name */
  environment: string;
  /** Key ring configurations for financial data */
  financialKeyRings: FinancialKeyRingConfig[];
  /** Key rotation period in days */
  keyRotationPeriodDays: number;
  /** Maximum key versions per key */
  maxKeyVersions: number;
  /** Enable automatic key rotation */
  autoRotationEnabled: boolean;
  /** HSM protection for critical keys */
  hsmProtectionEnabled: boolean;
}

/**
 * Financial key ring configuration
 */
export interface FinancialKeyRingConfig {
  /** Key ring name */
  name: string;
  /** Key ring purpose description */
  purpose: string;
  /** Data sensitivity level this ring serves */
  sensitivityLevel: DataSensitivityLevel;
  /** Associated compliance frameworks */
  complianceFrameworks: ComplianceFramework[];
  /** Key configurations within this ring */
  keys: FinancialKeyConfig[];
  /** Key rotation configuration */
  rotationConfig?: KeyRotationConfig;
}

/**
 * Financial key configuration
 */
export interface FinancialKeyConfig {
  /** Key name */
  name: string;
  /** Key purpose */
  purpose: string;
  /** Protection level */
  protectionLevel: 'SOFTWARE' | 'HSM';
  /** Key algorithm */
  algorithm: string;
  /** Rotation period in days */
  rotationPeriodDays: number;
  /** Field types this key encrypts */
  fieldTypes: FinancialFieldType[];
}

/**
 * Key rotation configuration
 */
export interface KeyRotationConfig {
  /** Enable automatic rotation */
  enabled: boolean;
  /** Rotation period in days */
  periodDays: number;
  /** Notification period before rotation (days) */
  notificationDays: number;
  /** Keep old versions for decryption (days) */
  keepOldVersionsDays: number;
  /** Maximum key versions to retain */
  maxVersions: number;
}

/**
 * Encrypted field result
 */
export interface EncryptedField {
  /** Encrypted value (base64) */
  ciphertext: string;
  /** Initialization vector (base64) */
  iv?: string;
  /** Authentication tag (base64) */
  authTag?: string;
  /** Key version used for encryption */
  keyVersion: string;
  /** Key resource ID */
  keyResourceId: string;
  /** Encryption mode used */
  encryptionMode: EncryptionMode;
  /** Field type */
  fieldType: FinancialFieldType;
  /** Encryption timestamp */
  encryptedAt: Date;
  /** Data classification */
  dataClassification: DataClassification;
  /** Hash for deterministic encryption (searchable) */
  searchHash?: string;
}

/**
 * Decrypted field result
 */
export interface DecryptedField {
  /** Decrypted plaintext value */
  plaintext: string;
  /** Field type */
  fieldType: FinancialFieldType;
  /** Decryption timestamp */
  decryptedAt: Date;
}

/**
 * Masked field for display
 */
export interface MaskedField {
  /** Masked value (e.g., "****1234") */
  maskedValue: string;
  /** Original field type */
  fieldType: FinancialFieldType;
  /** Last 4 digits (if applicable) */
  lastFour?: string;
}

/**
 * Encrypted financial record for Firestore storage
 */
export interface EncryptedFinancialRecord {
  /** Document ID */
  id: string;
  /** User ID */
  userId: string;
  /** Encrypted fields map */
  encryptedFields: Record<string, EncryptedField>;
  /** Search hashes for deterministic encrypted fields */
  searchHashes: Record<string, string>;
  /** Record metadata */
  metadata: RecordMetadata;
  /** Encryption metadata */
  encryptionMetadata: EncryptionMetadata;
}

/**
 * Record metadata
 */
export interface RecordMetadata {
  /** Record type */
  recordType: string;
  /** Creation timestamp */
  createdAt: Date;
  /** Last update timestamp */
  updatedAt: Date;
  /** Created by user ID */
  createdBy: string;
  /** Last updated by user ID */
  updatedBy: string;
  /** Record version for optimistic locking */
  version: number;
}

/**
 * Encryption metadata
 */
export interface EncryptionMetadata {
  /** Encryption schema version */
  schemaVersion: string;
  /** Keys used for encryption */
  keysUsed: string[];
  /** Encryption timestamp */
  encryptedAt: Date;
  /** Compliance frameworks applied */
  complianceFrameworks: ComplianceFramework[];
}

/**
 * Storage encryption configuration
 */
export interface StorageEncryptionConfig {
  /** Firestore collection prefix for encrypted data */
  collectionPrefix: string;
  /** Enable field-level encryption */
  fieldLevelEncryptionEnabled: boolean;
  /** Enable document-level encryption */
  documentLevelEncryptionEnabled: boolean;
  /** Enable search index for deterministic fields */
  searchIndexEnabled: boolean;
  /** Maximum document size (bytes) */
  maxDocumentSize: number;
  /** Encryption batch size */
  encryptionBatchSize: number;
}

/**
 * Transmission security configuration
 */
export interface TransmissionSecurityConfig {
  /** Minimum TLS version */
  minTlsVersion: string;
  /** Enable request encryption */
  requestEncryptionEnabled: boolean;
  /** Enable response encryption */
  responseEncryptionEnabled: boolean;
  /** Request timeout in milliseconds */
  requestTimeout: number;
  /** Enable certificate pinning */
  certificatePinningEnabled: boolean;
  /** Allowed cipher suites */
  allowedCipherSuites: string[];
}

/**
 * Encrypted API request
 */
export interface EncryptedApiRequest {
  /** Encrypted request body */
  encryptedBody: string;
  /** Encrypted DEK for request */
  encryptedDek: string;
  /** Request ID for tracking */
  requestId: string;
  /** Timestamp */
  timestamp: Date;
  /** Key resource ID */
  keyResourceId: string;
}

/**
 * Encrypted API response
 */
export interface EncryptedApiResponse {
  /** Encrypted response body */
  encryptedBody: string;
  /** Encrypted DEK for response */
  encryptedDek: string;
  /** Response ID for tracking */
  responseId: string;
  /** Timestamp */
  timestamp: Date;
  /** Key resource ID */
  keyResourceId: string;
}

/**
 * Audit log entry for financial data operations
 */
export interface FinancialAuditLogEntry extends AuditLogEntry {
  /** User ID performing the operation */
  userId: string;
  /** Financial field type accessed */
  fieldType?: FinancialFieldType;
  /** Data sensitivity level */
  sensitivityLevel?: DataSensitivityLevel;
  /** Operation context */
  operationContext?: Record<string, unknown>;
  /** Source IP address */
  sourceIp?: string;
  /** User agent */
  userAgent?: string;
  /** Compliance framework triggered */
  complianceFramework?: ComplianceFramework;
  /** Data access justification */
  accessJustification?: string;
  /** Hash for chain integrity */
  hash?: string;
  /** Previous hash for chain integrity */
  previousHash?: string;
}

/**
 * PCI DSS compliance check result
 */
export interface PciDssCheckResult {
  /** Requirement ID */
  requirementId: string;
  /** Requirement description */
  description: string;
  /** Check status */
  status: 'pass' | 'fail' | 'warning' | 'not_applicable';
  /** Check details */
  details: string;
  /** Evidence */
  evidence?: Record<string, unknown>;
  /** Last checked timestamp */
  checkedAt: Date;
  /** Remediation steps if failed */
  remediationSteps?: string[];
}

/**
 * PCI DSS compliance report
 */
export interface PciDssComplianceReport {
  /** Report ID */
  reportId: string;
  /** Report generation timestamp */
  generatedAt: Date;
  /** Overall compliance status */
  overallStatus: 'compliant' | 'non_compliant' | 'partial';
  /** Individual check results */
  checks: PciDssCheckResult[];
  /** Summary statistics */
  summary: {
    total: number;
    passed: number;
    failed: number;
    warnings: number;
    notApplicable: number;
  };
  /** Compliance score (0-100) */
  complianceScore: number;
  /** Recommendations */
  recommendations: string[];
}

/**
 * PCI DSS requirement categories
 */
export enum PciDssRequirement {
  /** Requirement 3: Protect stored cardholder data */
  PROTECT_STORED_DATA = '3',
  /** Requirement 3.4: Render PAN unreadable */
  RENDER_PAN_UNREADABLE = '3.4',
  /** Requirement 3.5: Protect encryption keys */
  PROTECT_KEYS = '3.5',
  /** Requirement 3.6: Document key management procedures */
  KEY_MANAGEMENT = '3.6',
  /** Requirement 3.7: Ensure key management is secure */
  SECURE_KEY_MANAGEMENT = '3.7',
  /** Requirement 4: Encrypt transmission of cardholder data */
  ENCRYPT_TRANSMISSION = '4',
  /** Requirement 4.1: Use strong cryptography for transmission */
  STRONG_CRYPTO_TRANSMISSION = '4.1',
  /** Requirement 6: Develop and maintain secure systems */
  SECURE_SYSTEMS = '6',
  /** Requirement 6.5: Address common coding vulnerabilities */
  CODING_VULNERABILITIES = '6.5',
  /** Requirement 8: Identify and authenticate access */
  IDENTIFY_AUTHENTICATE = '8',
  /** Requirement 10: Track and monitor all access */
  TRACK_MONITOR = '10',
  /** Requirement 10.1: Implement audit trails */
  AUDIT_TRAILS = '10.1',
  /** Requirement 10.2: Automated audit trails */
  AUTOMATED_AUDIT_TRAILS = '10.2',
  /** Requirement 10.5: Secure audit trails */
  SECURE_AUDIT_TRAILS = '10.5'
}

/**
 * Financial data encryption options
 */
export interface FinancialEncryptionOptions {
  /** Encryption mode */
  mode?: EncryptionMode;
  /** Additional authenticated data */
  aad?: BufferType;
  /** Encryption context */
  context?: Record<string, string>;
  /** User ID for audit logging */
  userId?: string;
  /** Source IP for audit logging */
  sourceIp?: string;
  /** Access justification */
  accessJustification?: string;
  /** Skip audit logging (for internal operations) */
  skipAudit?: boolean;
}

/**
 * Financial data decryption options
 */
export interface FinancialDecryptionOptions {
  /** Decryption context */
  context?: Record<string, string>;
  /** User ID for audit logging */
  userId?: string;
  /** Source IP for audit logging */
  sourceIp?: string;
  /** Skip audit logging (for internal operations) */
  skipAudit?: boolean;
}

/**
 * Bulk encryption result
 */
export interface BulkEncryptionResult {
  /** Encrypted records */
  records: EncryptedFinancialRecord[];
  /** Encryption statistics */
  stats: {
    total: number;
    successful: number;
    failed: number;
    durationMs: number;
  };
  /** Errors encountered */
  errors: Array<{
    index: number;
    error: string;
  }>;
}

/**
 * Key rotation event
 */
export interface KeyRotationEvent {
  /** Key resource ID */
  keyResourceId: string;
  /** Old key version */
  oldVersion: string;
  /** New key version */
  newVersion: string;
  /** Rotation timestamp */
  rotatedAt: Date;
  /** Rotation status */
  status: 'success' | 'failed' | 'pending';
  /** Error message if failed */
  errorMessage?: string;
  /** Fields encrypted with old key */
  affectedFieldCount: number;
}

/**
 * Financial encryption service interface
 */
export interface IFinancialEncryptionService {
  /**
   * Encrypt a single financial field
   */
  encryptField(
    value: string,
    fieldType: FinancialFieldType,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedField>;

  /**
   * Decrypt a single financial field
   */
  decryptField(
    encryptedField: EncryptedField,
    options?: FinancialDecryptionOptions
  ): Promise<DecryptedField>;

  /**
   * Encrypt multiple fields in a record
   */
  encryptRecord(
    data: Record<string, string>,
    userId: string,
    recordType: string,
    options?: FinancialEncryptionOptions
  ): Promise<EncryptedFinancialRecord>;

  /**
   * Decrypt an entire financial record
   */
  decryptRecord(
    record: EncryptedFinancialRecord,
    options?: FinancialDecryptionOptions
  ): Promise<Record<string, string>>;

  /**
   * Mask a financial field for display
   */
  maskField(
    value: string,
    fieldType: FinancialFieldType
  ): Promise<MaskedField>;

  /**
   * Generate search hash for deterministic encryption
   */
  generateSearchHash(
    value: string,
    fieldType: FinancialFieldType
  ): Promise<string>;

  /**
   * Query encrypted records by search hash
   */
  queryBySearchHash(
    fieldType: FinancialFieldType,
    searchHash: string
  ): Promise<EncryptedFinancialRecord[]>;

  /**
   * Bulk encrypt records
   */
  bulkEncrypt(
    records: Array<Record<string, string>>,
    userId: string,
    recordType: string
  ): Promise<BulkEncryptionResult>;

  /**
   * Get field encryption configuration
   */
  getFieldConfig(fieldType: FinancialFieldType): FieldEncryptionConfig;

  /**
   * Close the service and release resources
   */
  close(): Promise<void>;
}

/**
 * Key management service interface
 */
export interface IKeyManagementService {
  /**
   * Get key resource ID for a field type
   */
  getKeyResourceId(fieldType: FinancialFieldType): string;

  /**
   * Get key metadata
   */
  getKeyMetadata(keyResourceId: string): Promise<KeyMetadata>;

  /**
   * Rotate a key
   */
  rotateKey(keyResourceId: string): Promise<KeyRotationEvent>;

  /**
   * Get all key rings for financial data
   */
  getFinancialKeyRings(): FinancialKeyRingConfig[];

  /**
   * Get key rotation schedule
   */
  getKeyRotationSchedule(): Promise<KeyRotationSchedule[]>;

  /**
   * Validate key configuration
   */
  validateKeyConfig(): Promise<{ valid: boolean; errors: string[] }>;

  /**
   * Close the service and release resources
   */
  close(): Promise<void>;
}

/**
 * Key metadata
 */
export interface KeyMetadata {
  /** Key resource ID */
  resourceId: string;
  /** Key name */
  name: string;
  /** Key ring name */
  keyRing: string;
  /** Primary version */
  primaryVersion: string;
  /** Key state */
  state: string;
  /** Protection level */
  protectionLevel: string;
  /** Purpose */
  purpose: string;
  /** Creation time */
  createTime: Date;
  /** Next rotation time */
  nextRotationTime?: Date;
  /** Field types this key encrypts */
  fieldTypes: FinancialFieldType[];
}

/**
 * Key rotation schedule entry
 */
export interface KeyRotationSchedule {
  /** Key resource ID */
  keyResourceId: string;
  /** Key name */
  keyName: string;
  /** Key ring name */
  keyRingName: string;
  /** Current version */
  currentVersion: string;
  /** Next rotation date */
  nextRotationDate: Date;
  /** Rotation period in days */
  rotationPeriodDays: number;
  /** Last rotation date */
  lastRotationDate?: Date;
  /** Rotation status */
  status: 'on_schedule' | 'overdue' | 'pending';
}
