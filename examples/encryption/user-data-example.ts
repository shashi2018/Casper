/**
 * Casper - User Data Encryption Example
 * 
 * Demonstrates encrypting/decrypting user profiles, preferences,
 * and personal information using the Casper encryption utilities.
 * 
 * This example shows:
 * - User profile encryption with GDPR/CCPA compliance
 * - Selective field encryption (encrypt only sensitive fields)
 * - User preferences encryption
 * - Email and phone number encryption
 * - Address data encryption
 * 
 * @module examples/encryption/user-data-example
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult,
  EncryptionError
} from '../../src/utils/encryption';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * User profile with sensitive personal information
 */
interface UserProfile {
  id: string;
  email: string;
  phone: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  ssn: string; // Social Security Number (highly sensitive)
  address: Address;
  preferences: UserPreferences;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * User address information
 */
interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

/**
 * User preferences (may contain sensitive data)
 */
interface UserPreferences {
  language: string;
  timezone: string;
  marketingConsent: boolean;
  dataSharingConsent: boolean;
  notificationPreferences: {
    email: boolean;
    sms: boolean;
    push: boolean;
  };
}

/**
 * Encrypted user profile for storage
 */
interface EncryptedUserProfile {
  id: string; // Keep ID unencrypted for database indexing
  email: string; // Encrypted
  phone: string; // Encrypted
  firstName: string; // Encrypted
  lastName: string; // Encrypted
  dateOfBirth: string; // Encrypted
  ssn: string; // Encrypted with envelope encryption (highest security)
  ssnEnvelope: EnvelopeEncryptionResult; // Envelope encryption result for SSN
  address: EncryptedAddress;
  preferences: string; // Encrypted as JSON string
  encryptionMetadata: EncryptionMetadata;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Encrypted address fields
 */
interface EncryptedAddress {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

/**
 * Metadata about encryption for audit purposes
 */
interface EncryptionMetadata {
  encryptedAt: Date;
  keyResourceId: string;
  dataClassification: DataClassification;
  envelopeEncryptionUsed: boolean;
}

// ============================================================================
// User Data Encryption Service
// ============================================================================

/**
 * Service for handling user data encryption operations
 */
class UserDataEncryptionService {
  private readonly encryptionService: EncryptionService;

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Encrypt a complete user profile
   * 
   * Security decisions:
   * - SSN uses envelope encryption for maximum security (PCI-DSS level)
   * - Other PII uses direct KMS encryption for performance
   * - User ID remains unencrypted for database indexing
   * - Email is encrypted but can be tokenized for lookups
   * 
   * @param profile - User profile to encrypt
   * @returns Encrypted user profile ready for storage
   */
  async encryptUserProfile(profile: UserProfile): Promise<EncryptedUserProfile> {
    try {
      console.log('[UserDataEncryption] Encrypting user profile:', profile.id);

      // Encrypt individual PII fields using direct KMS encryption
      // This provides good performance for frequently accessed fields
      const [emailResult, phoneResult, firstNameResult, lastNameResult, dobResult] = await Promise.all([
        this.encryptionService.encrypt(profile.email, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.phone, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.firstName, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.lastName, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.dateOfBirth, DataClassification.USER_DATA)
      ]);

      // SSN requires highest security - use envelope encryption
      // Envelope encryption allows local decryption without KMS calls
      // after the initial DEK retrieval, reducing latency for repeated access
      const ssnEnvelope = await this.encryptionService.encryptWithEnvelope(
        profile.ssn,
        DataClassification.USER_DATA,
        { userId: profile.id, field: 'ssn' }
      );

      // Encrypt address fields
      const [streetResult, cityResult, stateResult, zipResult, countryResult] = await Promise.all([
        this.encryptionService.encrypt(profile.address.street, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.address.city, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.address.state, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.address.zipCode, DataClassification.USER_DATA),
        this.encryptionService.encrypt(profile.address.country, DataClassification.USER_DATA)
      ]);

      // Encrypt preferences as a single JSON blob
      const preferencesJson = JSON.stringify(profile.preferences);
      const preferencesResult = await this.encryptionService.encrypt(
        preferencesJson,
        DataClassification.USER_DATA
      );

      // Build encrypted profile
      const encryptedProfile: EncryptedUserProfile = {
        id: profile.id, // Keep unencrypted for database operations
        email: emailResult.ciphertext,
        phone: phoneResult.ciphertext,
        firstName: firstNameResult.ciphertext,
        lastName: lastNameResult.ciphertext,
        dateOfBirth: dobResult.ciphertext,
        ssn: '', // SSN stored in envelope format
        ssnEnvelope,
        address: {
          street: streetResult.ciphertext,
          city: cityResult.ciphertext,
          state: stateResult.ciphertext,
          zipCode: zipResult.ciphertext,
          country: countryResult.ciphertext
        },
        preferences: preferencesResult.ciphertext,
        encryptionMetadata: {
          encryptedAt: new Date(),
          keyResourceId: emailResult.keyResourceId,
          dataClassification: DataClassification.USER_DATA,
          envelopeEncryptionUsed: true
        },
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt
      };

      console.log('[UserDataEncryption] User profile encrypted successfully:', profile.id);
      return encryptedProfile;
    } catch (error) {
      console.error('[UserDataEncryption] Failed to encrypt user profile:', error);
      throw new Error(`User profile encryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Decrypt an encrypted user profile
   * 
   * @param encryptedProfile - Encrypted user profile from storage
   * @returns Decrypted user profile
   */
  async decryptUserProfile(encryptedProfile: EncryptedUserProfile): Promise<UserProfile> {
    try {
      console.log('[UserDataEncryption] Decrypting user profile:', encryptedProfile.id);

      // Decrypt individual PII fields in parallel
      const [emailResult, phoneResult, firstNameResult, lastNameResult, dobResult] = await Promise.all([
        this.encryptionService.decrypt(encryptedProfile.email, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.phone, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.firstName, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.lastName, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.dateOfBirth, DataClassification.USER_DATA)
      ]);

      // Decrypt SSN using envelope decryption (no KMS call needed)
      const ssnResult = await this.encryptionService.decryptWithEnvelope(
        encryptedProfile.ssnEnvelope
      );

      // Decrypt address fields in parallel
      const [streetResult, cityResult, stateResult, zipResult, countryResult] = await Promise.all([
        this.encryptionService.decrypt(encryptedProfile.address.street, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.address.city, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.address.state, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.address.zipCode, DataClassification.USER_DATA),
        this.encryptionService.decrypt(encryptedProfile.address.country, DataClassification.USER_DATA)
      ]);

      // Decrypt preferences
      const preferencesResult = await this.encryptionService.decrypt(
        encryptedProfile.preferences,
        DataClassification.USER_DATA
      );

      // Build decrypted profile
      const profile: UserProfile = {
        id: encryptedProfile.id,
        email: emailResult.plaintext.toString('utf8'),
        phone: phoneResult.plaintext.toString('utf8'),
        firstName: firstNameResult.plaintext.toString('utf8'),
        lastName: lastNameResult.plaintext.toString('utf8'),
        dateOfBirth: dobResult.plaintext.toString('utf8'),
        ssn: ssnResult.plaintext.toString('utf8'),
        address: {
          street: streetResult.plaintext.toString('utf8'),
          city: cityResult.plaintext.toString('utf8'),
          state: stateResult.plaintext.toString('utf8'),
          zipCode: zipResult.plaintext.toString('utf8'),
          country: countryResult.plaintext.toString('utf8')
        },
        preferences: JSON.parse(preferencesResult.plaintext.toString('utf8')),
        createdAt: encryptedProfile.createdAt,
        updatedAt: encryptedProfile.updatedAt
      };

      console.log('[UserDataEncryption] User profile decrypted successfully:', profile.id);
      return profile;
    } catch (error) {
      console.error('[UserDataEncryption] Failed to decrypt user profile:', error);
      throw new Error(`User profile decryption failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Encrypt only specific sensitive fields (selective encryption)
   * 
   * Use case: When you need to store some fields in plaintext for
   * search/indexing purposes while encrypting sensitive fields.
   * 
   * @param data - Object with fields to encrypt
   * @param fieldsToEncrypt - Array of field names to encrypt
   * @returns Object with specified fields encrypted
   */
  async encryptSelectiveFields(
    data: Record<string, unknown>,
    fieldsToEncrypt: string[]
  ): Promise<Record<string, string>> {
    const encryptedData: Record<string, string> = {};

    // Encrypt specified fields in parallel
    const encryptionPromises = fieldsToEncrypt.map(async (field) => {
      const value = data[field];
      if (value === undefined) {
        return { field, encrypted: '' };
      }
      const result = await this.encryptionService.encrypt(
        JSON.stringify(value),
        DataClassification.USER_DATA
      );
      return { field, encrypted: result.ciphertext };
    });

    const results = await Promise.all(encryptionPromises);
    results.forEach(({ field, encrypted }) => {
      encryptedData[field] = encrypted;
    });

    return encryptedData;
  }

  /**
   * Decrypt selective fields
   * 
   * @param encryptedData - Object with encrypted fields
   * @param fieldsToDecrypt - Array of field names to decrypt
   * @returns Object with specified fields decrypted
   */
  async decryptSelectiveFields(
    encryptedData: Record<string, string>,
    fieldsToDecrypt: string[]
  ): Promise<Record<string, unknown>> {
    const decryptedData: Record<string, unknown> = {};

    const decryptionPromises = fieldsToDecrypt.map(async (field) => {
      const encrypted = encryptedData[field];
      if (!encrypted) {
        return { field, decrypted: null };
      }
      const result = await this.encryptionService.decrypt(
        encrypted,
        DataClassification.USER_DATA
      );
      try {
        return { field, decrypted: JSON.parse(result.plaintext.toString('utf8')) };
      } catch {
        return { field, decrypted: result.plaintext.toString('utf8') };
      }
    });

    const results = await Promise.all(decryptionPromises);
    results.forEach(({ field, decrypted }) => {
      decryptedData[field] = decrypted;
    });

    return decryptedData;
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating user data encryption
 */
async function runUserDataEncryptionExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - User Data Encryption Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  // In production, use environment-based configuration
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  const userDataService = new UserDataEncryptionService(encryptionService);

  // Sample user profile (synthetic data for demonstration)
  const sampleUserProfile: UserProfile = {
    id: 'usr_001',
    email: 'john.doe@example.com',
    phone: '+1-555-0123',
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: '1990-05-15',
    ssn: '123-45-6789', // Highly sensitive - will use envelope encryption
    address: {
      street: '123 Main Street, Apt 4B',
      city: 'San Francisco',
      state: 'CA',
      zipCode: '94102',
      country: 'US'
    },
    preferences: {
      language: 'en',
      timezone: 'America/Los_Angeles',
      marketingConsent: true,
      dataSharingConsent: false,
      notificationPreferences: {
        email: true,
        sms: false,
        push: true
      }
    },
    createdAt: new Date('2024-01-15T10:30:00Z'),
    updatedAt: new Date('2024-01-15T10:30:00Z')
  };

  console.log('\n--- Original User Profile ---');
  console.log('ID:', sampleUserProfile.id);
  console.log('Email:', sampleUserProfile.email);
  console.log('Name:', `${sampleUserProfile.firstName} ${sampleUserProfile.lastName}`);
  console.log('SSN:', sampleUserProfile.ssn);

  // Encrypt the user profile
  console.log('\n--- Encrypting User Profile ---');
  const encryptedProfile = await userDataService.encryptUserProfile(sampleUserProfile);

  console.log('Encrypted Email (base64):', encryptedProfile.email.substring(0, 50) + '...');
  console.log('Encrypted SSN uses envelope encryption:', !!encryptedProfile.ssnEnvelope);
  console.log('DEK Identifier:', encryptedProfile.ssnEnvelope.dekIdentifier);
  console.log('KEK Resource ID:', encryptedProfile.ssnEnvelope.kekResourceId);

  // Decrypt the user profile
  console.log('\n--- Decrypting User Profile ---');
  const decryptedProfile = await userDataService.decryptUserProfile(encryptedProfile);

  console.log('Decrypted Email:', decryptedProfile.email);
  console.log('Decrypted SSN:', decryptedProfile.ssn);
  console.log('Data matches original:', 
    decryptedProfile.email === sampleUserProfile.email &&
    decryptedProfile.ssn === sampleUserProfile.ssn
  );

  // Demonstrate selective field encryption
  console.log('\n--- Selective Field Encryption ---');
  const partialData = {
    userId: 'usr_001',
    email: 'jane@example.com',
    displayName: 'Jane Smith',
    lastLoginIp: '192.168.1.100'
  };

  const encryptedFields = await userDataService.encryptSelectiveFields(
    partialData,
    ['email', 'lastLoginIp']
  );

  console.log('Original email:', partialData.email);
  console.log('Encrypted email:', encryptedFields.email.substring(0, 50) + '...');
  console.log('displayName not encrypted (for search):', partialData.displayName);

  // Decrypt selective fields
  const decryptedFields = await userDataService.decryptSelectiveFields(
    encryptedFields,
    ['email', 'lastLoginIp']
  );

  console.log('Decrypted email:', decryptedFields.email);
  console.log('Decrypted lastLoginIp:', decryptedFields.lastLoginIp);

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
// Note: In production, use proper module exports and test frameworks
void runUserDataEncryptionExample().catch(console.error);

export {
  UserDataEncryptionService,
  UserProfile,
  EncryptedUserProfile,
  Address,
  UserPreferences,
  EncryptionMetadata,
  runUserDataEncryptionExample
};
