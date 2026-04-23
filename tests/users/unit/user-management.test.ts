/**
 * Casper User Management System - Unit Tests
 * 
 * Comprehensive test suite for the user management system.
 * 
 * @module @casper/users/tests
 */

import {
  hashPassword,
  verifyPassword,
  generateToken,
  generateJwtTokens,
  verifyJwtToken
} from '../../../src/users/services/auth';
import {
  generateAuditHash,
  generateChainHash
} from '../../../src/users/services/audit';
import {
  UserDocument,
  UserStatus,
  UserRole,
  SubscriptionTier,
  AuditEventType,
  AuditSeverity,
  UserError,
  UserErrorType,
  RegistrationRequest,
  ConsentType,
  ConsentStatus,
  IntegrationType,
  IntegrationStatus,
  DataExportFormat,
  DataExportStatus,
  MfaMethod,
  NotificationCategory,
  ThemePreference
} from '../../../src/users/types';
import {
  buildUserManagementConfig,
  getUserManagementConfig,
  resetConfig
} from '../../../src/users/config';
import {
  userToFirestore,
  firestoreToUser,
  createNewUserDocument,
  getDefaultPreferences,
  getDefaultIntegrations
} from '../../../src/users/database/models';

// Mock Timestamp for tests without Firestore
class MockTimestamp {
  private date: Date;
  
  constructor(date: Date) {
    this.date = date;
  }
  
  toDate(): Date {
    return this.date;
  }
  
  static fromDate(date: Date): MockTimestamp {
    return new MockTimestamp(date);
  }
  
  static serverTimestamp(): MockTimestamp {
    return new MockTimestamp(new Date());
  }
}

describe('User Management System', () => {
  beforeEach(() => {
    resetConfig();
  });

  // ==================== Configuration Tests ====================
  describe('Configuration', () => {
    test('should build default configuration', () => {
      const config = buildUserManagementConfig();
      
      expect(config).toBeDefined();
      expect(config.jwt).toBeDefined();
      expect(config.session).toBeDefined();
      expect(config.passwordPolicy).toBeDefined();
      expect(config.mfa).toBeDefined();
      expect(config.gdpr).toBeDefined();
      expect(config.auditLog).toBeDefined();
      expect(config.subscriptionTiers).toBeDefined();
    });

    test('should return same config on subsequent calls', () => {
      const config1 = getUserManagementConfig();
      const config2 = getUserManagementConfig();
      
      expect(config1).toBe(config2);
    });

    test('should reset config when requested', () => {
      const config1 = getUserManagementConfig();
      resetConfig();
      const config2 = getUserManagementConfig();
      
      expect(config1).not.toBe(config2);
    });

    test('should use environment variables when set', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'test';
      
      resetConfig();
      const config = buildUserManagementConfig();
      
      expect(config.environment).toBe('test');
      
      process.env.NODE_ENV = originalEnv;
    });
  });

  // ==================== Password Tests ====================
  describe('Password Hashing', () => {
    test('should hash password with salt', async () => {
      const password = 'SecureP@ssw0rd!';
      const result = await hashPassword(password);
      
      expect(result.hash).toBeDefined();
      expect(result.salt).toBeDefined();
      expect(result.hash).not.toBe(password);
      expect(result.salt.length).toBe(32);
    });

    test('should generate different salts for same password', async () => {
      const password = 'SecureP@ssw0rd!';
      const result1 = await hashPassword(password);
      const result2 = await hashPassword(password);
      
      expect(result1.salt).not.toBe(result2.salt);
    });

    test('should verify correct password', async () => {
      const password = 'SecureP@ssw0rd!';
      const { hash, salt } = await hashPassword(password);
      
      const isValid = await verifyPassword(password, hash, salt);
      expect(isValid).toBe(true);
    });

    test('should reject incorrect password', async () => {
      const password = 'SecureP@ssw0rd!';
      const wrongPassword = 'WrongP@ssw0rd!';
      const { hash, salt } = await hashPassword(password);
      
      const isValid = await verifyPassword(wrongPassword, hash, salt);
      expect(isValid).toBe(false);
    });

    test('should use provided salt', async () => {
      const password = 'SecureP@ssw0rd!';
      const customSalt = 'customsaltsaltsalt';
      const result = await hashPassword(password, customSalt);
      
      expect(result.salt).toBe(customSalt);
    });
  });

  // ==================== Token Tests ====================
  describe('Token Generation', () => {
    test('should generate random token', () => {
      const token1 = generateToken();
      const token2 = generateToken();
      
      expect(token1).toBeDefined();
      expect(token2).toBeDefined();
      expect(token1).not.toBe(token2);
    });

    test('should generate token of correct length', () => {
      const token = generateToken(16);
      expect(token.length).toBe(32); // 16 bytes = 32 hex chars
    });

    test('should generate JWT tokens', async () => {
      const config = buildUserManagementConfig();
      const tokens = await generateJwtTokens('user-123', UserRole.USER, config);

      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(tokens.expiresIn).toBe(config.jwt.accessTokenExpiry);
    });

    test('should verify JWT token', async () => {
      const config = buildUserManagementConfig();
      const tokens = await generateJwtTokens('user-123', UserRole.USER, config);

      const payload = await verifyJwtToken(tokens.accessToken, config);

      expect(payload.sub).toBe('user-123');
      expect(payload.role).toBe(UserRole.USER);
    });

    test('should include MFA flag in token', async () => {
      const config = buildUserManagementConfig();
      const tokens = await generateJwtTokens('user-123', UserRole.USER, config, {
        mfaVerified: true
      });

      const payload = await verifyJwtToken(tokens.accessToken, config) as any;
      expect(payload.mfa_verified).toBe(true);
    });

    test('should include session ID in token', async () => {
      const config = buildUserManagementConfig();
      const sessionId = 'session-456';
      const tokens = await generateJwtTokens('user-123', UserRole.USER, config, {
        sessionId
      });

      const payload = await verifyJwtToken(tokens.accessToken, config) as any;
      expect(payload.sid).toBe(sessionId);
    });
  });

  // ==================== Audit Hash Tests ====================
  describe('Audit Hashing', () => {
    test('should generate consistent hash', () => {
      const entry = {
        userId: 'user-123',
        eventType: AuditEventType.USER_LOGIN,
        severity: AuditSeverity.INFO,
        timestamp: new Date(),
        description: 'User logged in',
        action: 'login',
        result: 'success' as const,
        id: ''
      };

      const hash1 = generateAuditHash(entry);
      const hash2 = generateAuditHash(entry);

      expect(hash1).toBe(hash2);
    });

    test('should generate different hashes for different entries', () => {
      const baseEntry = {
        userId: 'user-123',
        eventType: AuditEventType.USER_LOGIN,
        severity: AuditSeverity.INFO,
        timestamp: new Date(),
        description: 'User logged in',
        action: 'login',
        result: 'success' as const,
        id: ''
      };

      const entry1 = { ...baseEntry, userId: 'user-123' };
      const entry2 = { ...baseEntry, userId: 'user-456' };

      const hash1 = generateAuditHash(entry1);
      const hash2 = generateAuditHash(entry2);

      expect(hash1).not.toBe(hash2);
    });

    test('should generate chain hash linking entries', () => {
      const currentHash = 'current-hash-value';
      const previousHash = 'previous-hash-value';

      const chainHash = generateChainHash(currentHash, previousHash);

      expect(chainHash).toBeDefined();
      expect(chainHash).not.toBe(currentHash);
      expect(chainHash).not.toBe(previousHash);
    });

    test('chain hash should be consistent', () => {
      const currentHash = 'current-hash-value';
      const previousHash = 'previous-hash-value';

      const chainHash1 = generateChainHash(currentHash, previousHash);
      const chainHash2 = generateChainHash(currentHash, previousHash);

      expect(chainHash1).toBe(chainHash2);
    });
  });

  // ==================== Model Tests ====================
  describe('Database Models', () => {
    test('should create new user document with defaults', () => {
      const user = createNewUserDocument('telegram-123', 'John');

      expect(user.telegramId).toBe('telegram-123');
      expect(user.firstName).toBe('John');
      expect(user.status).toBe(UserStatus.PENDING_VERIFICATION);
      expect(user.role).toBe(UserRole.USER);
      expect(user.subscriptionTier).toBe(SubscriptionTier.FREE);
      expect(user.isBlocked).toBe(false);
      expect(user.failedLoginAttempts).toBe(0);
      expect(user.emailVerified).toBe(false);
      expect(user.preferences).toBeDefined();
      expect(user.integrations).toBeDefined();
    });

    test('should create user with optional fields', () => {
      const user = createNewUserDocument('telegram-123', 'John', {
        lastName: 'Doe',
        username: 'johndoe',
        email: 'john@example.com',
        languageCode: 'es',
        timezone: 'America/New_York',
        source: 'email',
        referralCode: 'REF123'
      });

      expect(user.lastName).toBe('Doe');
      expect(user.username).toBe('johndoe');
      expect(user.email).toBe('john@example.com');
      expect(user.languageCode).toBe('es');
      expect(user.timezone).toBe('America/New_York');
      expect(user.metadata.source).toBe('email');
      expect(user.metadata.referralCode).toBe('REF123');
    });

    test('should return default preferences', () => {
      const preferences = getDefaultPreferences();

      expect(preferences.notifications.enabled).toBe(true);
      expect(preferences.currency).toBe('USD');
      expect(preferences.language).toBe('en');
      expect(preferences.theme).toBe(ThemePreference.AUTO);
      expect(preferences.privacy.profileVisibility).toBe('private');
      expect(preferences.privacy.allowThirdPartySharing).toBe(false);
    });

    test('should return empty default integrations', () => {
      const integrations = getDefaultIntegrations();
      expect(Object.keys(integrations)).toHaveLength(0);
    });

    test('should convert user to Firestore format', () => {
      const now = new Date();
      const user: UserDocument = {
        id: 'user-123',
        telegramId: 'telegram-123',
        firstName: 'John',
        lastName: 'Doe',
        languageCode: 'en',
        timezone: 'UTC',
        createdAt: now,
        updatedAt: now,
        lastActivity: now,
        isBlocked: false,
        status: UserStatus.ACTIVE,
        role: UserRole.USER,
        subscriptionTier: SubscriptionTier.FREE,
        preferences: getDefaultPreferences(),
        integrations: getDefaultIntegrations(),
        metadata: { source: 'email', tags: [] },
        emailVerified: true,
        failedLoginAttempts: 0,
        consents: []
      };

      const firestoreData = userToFirestore(user);

      expect(firestoreData.telegramId).toBe('telegram-123');
      expect(firestoreData.firstName).toBe('John');
      expect(firestoreData.isBlocked).toBe(false);
    });
  });

  // ==================== Type Tests ====================
  describe('Type Definitions', () => {
    test('should have correct enum values', () => {
      expect(UserRole.USER).toBe('user');
      expect(UserRole.ADMIN).toBe('admin');
      expect(UserStatus.ACTIVE).toBe('active');
      expect(SubscriptionTier.FREE).toBe('free');
      expect(SubscriptionTier.PREMIUM).toBe('premium');
      expect(IntegrationStatus.CONNECTED).toBe('connected');
      expect(AuditSeverity.INFO).toBe('info');
      expect(AuditSeverity.CRITICAL).toBe('critical');
    });

    test('should create UserError with correct properties', () => {
      const error = new UserError('Test error', UserErrorType.USER_NOT_FOUND);

      expect(error.message).toBe('Test error');
      expect(error.type).toBe(UserErrorType.USER_NOT_FOUND);
      expect(error.name).toBe('UserError');
      expect(error.statusCode).toBe(400);
      expect(error.retryable).toBe(false);
    });

    test('should create UserError with custom status code', () => {
      const error = new UserError('Not found', UserErrorType.USER_NOT_FOUND, undefined, undefined, 404);

      expect(error.statusCode).toBe(404);
    });

    test('should create UserError with cause', () => {
      const cause = new Error('Original error');
      const error = new UserError('Wrapped error', UserErrorType.INTERNAL_ERROR, cause);

      expect(error.cause).toBe(cause);
    });
  });

  // ==================== Registration Request Tests ====================
  describe('Registration Request Validation', () => {
    test('should create valid registration request', () => {
      const request: RegistrationRequest = {
        identifier: 'user-123',
        firstName: 'John',
        email: 'john@example.com',
        password: 'SecureP@ssw0rd!',
        source: 'email',
        consents: [
          { type: ConsentType.DATA_PROCESSING, granted: true, version: '2.0' }
        ]
      };

      expect(request.identifier).toBe('user-123');
      expect(request.firstName).toBe('John');
      expect(request.consents).toHaveLength(1);
      expect(request.consents[0].type).toBe(ConsentType.DATA_PROCESSING);
    });
  });
});
