/**
 * Casper - Database Integration Example
 * 
 * Demonstrates how to encrypt sensitive database fields using
 * the Casper encryption utilities with ORM patterns.
 * 
 * This example shows:
 * - Field-level encryption for database columns
 * - ORM decorator pattern for automatic encryption/decryption
 * - Query patterns for encrypted data
 * - Index strategies for encrypted fields
 * - Migration patterns for encrypted data
 * 
 * @module examples/encryption/database-example
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult
} from '../../src/utils/encryption';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * User entity for database storage
 */
interface UserEntity {
  id: string;
  email: string;
  encryptedEmail: string;
  name: string;
  encryptedName: string;
  ssn: string; // Encrypted with envelope encryption
  ssnEnvelope: string; // JSON string of envelope
  encryptedSsnLast4: string; // Hash for partial matching
  phone: string;
  encryptedPhone: string;
  address: string;
  encryptedAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Payment entity for database storage
 */
interface PaymentEntity {
  id: string;
  userId: string;
  encryptedCardNumber: string;
  cardLastFour: string; // For display only
  encryptedCardHolder: string;
  cardExpiry: string; // Not encrypted (not sensitive)
  encryptedBillingAddress: string;
  amount: number;
  encryptedAmount: string; // For financial confidentiality
  currency: string;
  status: string;
  createdAt: Date;
}

/**
 * Encrypted field metadata stored alongside data
 */
interface FieldEncryptionMetadata {
  keyResourceId: string;
  encryptedAt: Date;
  classification: DataClassification;
}

/**
 * Database row with encrypted fields
 */
interface EncryptedRow {
  [key: string]: string | number | Date | null | FieldEncryptionMetadata;
  _encryptionMetadata: FieldEncryptionMetadata;
}

// ============================================================================
// Database Encryption Helper
// ============================================================================

/**
 * Helper class for database field encryption operations
 */
class DatabaseEncryptionHelper {
  private readonly encryptionService: EncryptionService;

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Encrypt a single field value
   * 
   * @param value - Value to encrypt
   * @param classification - Data classification
   * @param useEnvelope - Whether to use envelope encryption
   * @returns Encrypted value as base64 string
   */
  async encryptField(
    value: string,
    classification: DataClassification,
    useEnvelope: boolean = false
  ): Promise<string> {
    if (useEnvelope) {
      const envelopeResult = await this.encryptionService.encryptWithEnvelope(
        value,
        classification
      );
      return JSON.stringify(envelopeResult);
    }

    const result = await this.encryptionService.encrypt(value, classification);
    return result.ciphertext;
  }

  /**
   * Decrypt a single field value
   * 
   * @param encryptedValue - Encrypted value
   * @param classification - Data classification
   * @param isEnvelope - Whether value uses envelope encryption
   * @returns Decrypted value
   */
  async decryptField(
    encryptedValue: string,
    classification: DataClassification,
    isEnvelope: boolean = false
  ): Promise<string> {
    if (isEnvelope) {
      const envelopeResult: EnvelopeEncryptionResult = JSON.parse(encryptedValue);
      const result = await this.encryptionService.decryptWithEnvelope(envelopeResult);
      return result.plaintext.toString('utf8');
    }

    const result = await this.encryptionService.decrypt(encryptedValue, classification);
    return result.plaintext.toString('utf8');
  }

  /**
   * Create a deterministic hash for indexed lookups
   * 
   * Security: This allows searching encrypted data without decrypting.
   * Use a keyed hash (HMAC) in production with a separate indexing key.
   * 
   * @param value - Value to hash
   * @param key - Optional key for HMAC
   * @returns Hash string for database indexing
   */
  createSearchableHash(value: string, key: string = 'default-index-key'): string {
    // Simple hash for demonstration - use HMAC-SHA256 in production
    let hash = 0;
    const combined = key + value + key;
    for (let i = 0; i < combined.length; i++) {
      const char = combined.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return `hash_${Math.abs(hash).toString(36)}`;
  }
}

// ============================================================================
// ORM-Style Decorator Pattern
// ============================================================================

/**
 * Field encryption options for decorators
 */
interface EncryptedFieldOptions {
  classification: DataClassification;
  useEnvelope?: boolean;
  indexable?: boolean;
  nullable?: boolean;
}

/**
 * Entity transformer for automatic encryption/decryption
 * 
 * This pattern mimics ORM decorators like TypeORM/Sequelize
 */
class EntityTransformer {
  private readonly encryptionHelper: DatabaseEncryptionHelper;
  private readonly fieldConfigs: Map<string, EncryptedFieldOptions>;

  constructor(encryptionHelper: DatabaseEncryptionHelper) {
    this.encryptionHelper = encryptionHelper;
    this.fieldConfigs = new Map();
  }

  /**
   * Register a field for encryption
   * 
   * @param fieldName - Field name
   * @param options - Encryption options
   */
  registerField(fieldName: string, options: EncryptedFieldOptions): void {
    this.fieldConfigs.set(fieldName, {
      useEnvelope: false,
      indexable: false,
      nullable: true,
      ...options
    });
  }

  /**
   * Transform a plain object to encrypted database entity
   * 
   * @param data - Plain object with field values
   * @returns Object with encrypted fields for database storage
   */
  async toDatabase(data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {};

    for (const [fieldName, value] of Object.entries(data)) {
      const config = this.fieldConfigs.get(fieldName);

      if (!config) {
        // Field not registered for encryption - pass through
        result[fieldName] = value;
        continue;
      }

      if (value === null || value === undefined) {
        if (config.nullable) {
          result[fieldName] = null;
          result[`encrypted_${fieldName}`] = null;
        }
        continue;
      }

      // Encrypt the field
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      const encrypted = await this.encryptionHelper.encryptField(
        stringValue,
        config.classification,
        config.useEnvelope
      );

      // Store original value only if indexable (for hash-based lookups)
      if (config.indexable) {
        result[`encrypted_${fieldName}`] = encrypted;
        result[`${fieldName}_hash`] = this.encryptionHelper.createSearchableHash(stringValue);
      } else {
        result[`encrypted_${fieldName}`] = encrypted;
        // Don't store original value in database
        result[fieldName] = null;
      }
    }

    return result;
  }

  /**
   * Transform a database entity to decrypted plain object
   * 
   * @param dbEntity - Database entity with encrypted fields
   * @returns Plain object with decrypted values
   */
  async fromDatabase(dbEntity: Record<string, unknown>): Promise<Record<string, unknown>> {
    const result: Record<string, unknown> = {};

    for (const [fieldName, config] of this.fieldConfigs.entries()) {
      const encryptedField = `encrypted_${fieldName}`;
      const encryptedValue = dbEntity[encryptedField];

      if (encryptedValue === null || encryptedValue === undefined) {
        result[fieldName] = config.nullable ? null : undefined;
        continue;
      }

      // Decrypt the field
      const decrypted = await this.encryptionHelper.decryptField(
        encryptedValue as string,
        config.classification,
        config.useEnvelope
      );

      // Try to parse as JSON, fall back to string
      try {
        result[fieldName] = JSON.parse(decrypted);
      } catch {
        result[fieldName] = decrypted;
      }
    }

    // Copy non-encrypted fields
    for (const [key, value] of Object.entries(dbEntity)) {
      if (!key.startsWith('encrypted_') && !key.endsWith('_hash') && key !== '_encryptionMetadata') {
        if (!(key in result)) {
          result[key] = value;
        }
      }
    }

    return result;
  }
}

// ============================================================================
// Repository Pattern
// ============================================================================

/**
 * Generic repository for encrypted entities
 */
class EncryptedRepository<T = Record<string, unknown>> {
  private readonly transformer: EntityTransformer;
  private readonly tableName: string;
  // Simulated database storage
  private readonly storage: Map<string, Record<string, unknown>> = new Map();

  constructor(tableName: string, transformer: EntityTransformer) {
    this.tableName = tableName;
    this.transformer = transformer;
  }

  /**
   * Insert a new record
   * 
   * @param data - Plain object to insert
   * @returns ID of inserted record
   */
  async insert(data: T): Promise<string> {
    const id = `${this.tableName}_${Date.now()}`;
    const encryptedData = await this.transformer.toDatabase({ id, ...data });
    this.storage.set(id, encryptedData);
    console.log(`[Repository] Inserted record ${id} into ${this.tableName}`);
    return id;
  }

  /**
   * Find a record by ID
   * 
   * @param id - Record ID
   * @returns Decrypted record or null
   */
  async findById(id: string): Promise<T | null> {
    const encryptedData = this.storage.get(id);
    if (!encryptedData) return null;
    return this.transformer.fromDatabase(encryptedData) as Promise<T>;
  }

  /**
   * Find records by hashed field value
   * 
   * @param fieldName - Field to search
   * @param value - Value to search for
   * @returns Matching decrypted records
   */
  async findByHash(fieldName: string, value: string): Promise<T[]> {
    const helper = (this.transformer as any).encryptionHelper as DatabaseEncryptionHelper;
    const searchHash = helper.createSearchableHash(value);
    const results: T[] = [];

    for (const [, encryptedData] of this.storage.entries()) {
      if (encryptedData[`${fieldName}_hash`] === searchHash) {
        const decrypted = await this.transformer.fromDatabase(encryptedData);
        results.push(decrypted as T);
      }
    }

    return results;
  }

  /**
   * Get all records (decrypted)
   * 
   * @returns All decrypted records
   */
  async findAll(): Promise<T[]> {
    const results: T[] = [];
    for (const [, encryptedData] of this.storage.entries()) {
      const decrypted = await this.transformer.fromDatabase(encryptedData);
      results.push(decrypted as T);
    }
    return results;
  }

  /**
   * Delete a record
   * 
   * @param id - Record ID
   * @returns True if deleted
   */
  async delete(id: string): Promise<boolean> {
    return this.storage.delete(id);
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating database encryption patterns
 */
async function runDatabaseEncryptionExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Database Integration Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  const encryptionHelper = new DatabaseEncryptionHelper(encryptionService);

  // ========================================================================
  // Example 1: Manual Field Encryption
  // ========================================================================
  console.log('\n--- Example 1: Manual Field Encryption ---');

  // Simulate encrypting user data for database storage
  const userData = {
    email: 'john.doe@example.com',
    ssn: '123-45-6789',
    phone: '+1-555-0123',
    address: '123 Main St, San Francisco, CA 94102'
  };

  console.log('Original Data:', userData);

  // Encrypt fields with different strategies
  const [encryptedEmail, encryptedSsn, encryptedPhone, encryptedAddress] = await Promise.all([
    encryptionHelper.encryptField(userData.email, DataClassification.USER_DATA),
    encryptionHelper.encryptField(userData.ssn, DataClassification.USER_DATA, true), // Envelope for SSN
    encryptionHelper.encryptField(userData.phone, DataClassification.USER_DATA),
    encryptionHelper.encryptField(userData.address, DataClassification.USER_DATA)
  ]);

  // Create searchable hash for email (allows lookup without decryption)
  const emailHash = encryptionHelper.createSearchableHash(userData.email);

  const dbRecord: UserEntity = {
    id: 'usr_001',
    email: '', // Clear text email not stored
    encryptedEmail,
    name: 'John Doe', // Non-sensitive, stored as-is
    encryptedName: '',
    ssn: '', // Clear text SSN never stored
    ssnEnvelope: encryptedSsn,
    encryptedSsnLast4: encryptionHelper.createSearchableHash(userData.ssn.slice(-4)),
    phone: '',
    encryptedPhone: encryptedPhone,
    address: '',
    encryptedAddress: encryptedAddress,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  console.log('\nDatabase Record (encrypted):');
  console.log('  ID:', dbRecord.id);
  console.log('  Email Hash:', emailHash);
  console.log('  Encrypted Email (first 50 chars):', dbRecord.encryptedEmail.substring(0, 50) + '...');
  console.log('  SSN uses envelope encryption');
  console.log('  Name (unencrypted):', dbRecord.name);

  // Decrypt the record
  console.log('\nDecrypting Record:');
  const [decryptedEmail, decryptedSsn, decryptedPhone, decryptedAddress] = await Promise.all([
    encryptionHelper.decryptField(dbRecord.encryptedEmail, DataClassification.USER_DATA),
    encryptionHelper.decryptField(dbRecord.ssnEnvelope, DataClassification.USER_DATA, true),
    encryptionHelper.decryptField(dbRecord.encryptedPhone, DataClassification.USER_DATA),
    encryptionHelper.decryptField(dbRecord.encryptedAddress, DataClassification.USER_DATA)
  ]);

  console.log('  Decrypted Email:', decryptedEmail);
  console.log('  Decrypted SSN:', decryptedSsn);
  console.log('  Decrypted Phone:', decryptedPhone);
  console.log('  Decrypted Address:', decryptedAddress);

  // ========================================================================
  // Example 2: ORM-Style Transformer
  // ========================================================================
  console.log('\n--- Example 2: ORM-Style Transformer ---');

  const transformer = new EntityTransformer(encryptionHelper);

  // Register encrypted fields
  transformer.registerField('email', {
    classification: DataClassification.USER_DATA,
    indexable: true,
    nullable: false
  });
  transformer.registerField('ssn', {
    classification: DataClassification.USER_DATA,
    useEnvelope: true,
    nullable: false
  });
  transformer.registerField('phone', {
    classification: DataClassification.USER_DATA,
    nullable: true
  });
  transformer.registerField('preferences', {
    classification: DataClassification.USER_DATA,
    nullable: true
  });

  // Transform to database format
  const plainUser = {
    email: 'jane@example.com',
    ssn: '987-65-4321',
    phone: '+1-555-0456',
    preferences: { theme: 'dark', notifications: true },
    name: 'Jane Smith' // Not registered, passes through
  };

  console.log('Plain Object:', plainUser);

  const dbEntity = await transformer.toDatabase(plainUser);
  console.log('\nDatabase Entity:');
  console.log('  encrypted_email:', dbEntity.encrypted_email ? 'present' : 'missing');
  console.log('  email_hash:', dbEntity.email_hash);
  console.log('  encrypted_ssn:', dbEntity.encrypted_ssn ? 'present (envelope)' : 'missing');
  console.log('  name (passthrough):', dbEntity.name);

  // Transform back from database
  const decryptedUser = await transformer.fromDatabase(dbEntity);
  console.log('\nDecrypted User:');
  console.log('  email:', decryptedUser.email);
  console.log('  ssn:', decryptedUser.ssn);
  console.log('  preferences:', JSON.stringify(decryptedUser.preferences));

  // ========================================================================
  // Example 3: Repository Pattern
  // ========================================================================
  console.log('\n--- Example 3: Repository Pattern ---');

  // Create repository with registered fields
  const userTransformer = new EntityTransformer(encryptionHelper);
  userTransformer.registerField('email', {
    classification: DataClassification.USER_DATA,
    indexable: true
  });
  userTransformer.registerField('ssn', {
    classification: DataClassification.USER_DATA,
    useEnvelope: true
  });

  const userRepository = new EncryptedRepository<UserEntity>('users', userTransformer);

  // Insert users
  const userId1 = await userRepository.insert({
    email: 'alice@example.com',
    ssn: '111-22-3333',
    name: 'Alice Johnson'
  } as unknown as UserEntity);

  const userId2 = await userRepository.insert({
    email: 'bob@example.com',
    ssn: '444-55-6666',
    name: 'Bob Williams'
  } as unknown as UserEntity);

  console.log('Inserted users:', userId1, userId2);

  // Find by ID
  const alice = await userRepository.findById(userId1);
  console.log('\nFound Alice:', alice?.email, alice?.name);

  // Find by email hash
  const bobByEmail = await userRepository.findByHash('email', 'bob@example.com');
  console.log('Found Bob by email hash:', bobByEmail[0]?.email, bobByEmail[0]?.name);

  // Get all users
  const allUsers = await userRepository.findAll();
  console.log('All users:', allUsers.map(u => u.email).join(', '));

  // ========================================================================
  // Example 4: Payment Entity Encryption
  // ========================================================================
  console.log('\n--- Example 4: Payment Entity Encryption ---');

  const paymentTransformer = new EntityTransformer(encryptionHelper);
  paymentTransformer.registerField('cardNumber', {
    classification: DataClassification.FINANCIAL_DATA,
    useEnvelope: true,
    indexable: false
  });
  paymentTransformer.registerField('cardHolder', {
    classification: DataClassification.FINANCIAL_DATA
  });
  paymentTransformer.registerField('billingAddress', {
    classification: DataClassification.FINANCIAL_DATA
  });
  paymentTransformer.registerField('amount', {
    classification: DataClassification.FINANCIAL_DATA
  });

  const paymentData = {
    cardNumber: '4111111111111111',
    cardHolder: 'John Doe',
    cardExpiry: '12/25', // Not encrypted - not sensitive
    billingAddress: '123 Main St, SF, CA 94102',
    amount: 99.99,
    currency: 'USD',
    status: 'completed'
  };

  console.log('Original Payment:', paymentData);

  const encryptedPayment = await paymentTransformer.toDatabase(paymentData);
  console.log('\nEncrypted Payment:');
  console.log('  cardExpiry (unencrypted):', encryptedPayment.cardExpiry);
  console.log('  currency (unencrypted):', encryptedPayment.currency);
  console.log('  encrypted_cardNumber:', encryptedPayment.encrypted_cardNumber ? 'present' : 'missing');
  console.log('  encrypted_amount:', encryptedPayment.encrypted_amount ? 'present' : 'missing');

  const decryptedPayment = await paymentTransformer.fromDatabase(encryptedPayment);
  console.log('\nDecrypted Payment:');
  console.log('  cardNumber:', decryptedPayment.cardNumber);
  console.log('  amount:', decryptedPayment.amount);
  console.log('  cardHolder:', decryptedPayment.cardHolder);

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
void runDatabaseEncryptionExample().catch(console.error);

export {
  DatabaseEncryptionHelper,
  EntityTransformer,
  EncryptedRepository,
  UserEntity,
  PaymentEntity,
  FieldEncryptionMetadata,
  EncryptedFieldOptions,
  runDatabaseEncryptionExample
};
