/**
 * Casper User Management System - Authentication Service
 * 
 * Handles user registration, login, JWT token management, password reset,
 * email verification, and MFA authentication.
 * 
 * @module @casper/users/services/auth
 */

import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { UserRepository } from '../database/repository';
import { 
  UserDocument,
  UserStatus,
  UserRole,
  SubscriptionTier,
  RegistrationRequest,
  LoginRequest,
  LoginResponse,
  TokenPair,
  JwtPayload,
  AccessTokenPayload,
  RefreshTokenPayload,
  PasswordResetRequest,
  PasswordResetCompletion,
  MfaMethod,
  UserError,
  UserErrorType,
  UserConsent,
  ConsentStatus,
  ConsentType,
  AuditEventType,
  AuditSeverity
} from '../types';
import { getUserManagementConfig, UserManagementConfig } from '../config';
import { createNewUserDocument } from '../database/models';
import { AuditService } from './audit';
import { getLogger, logInfo, logError, logDebug } from '../../bot/utils/logger';

/**
 * Hash a password with salt
 */
export async function hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }> {
  const finalSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, finalSalt, 100000, 64, 'sha512').toString('hex');
  return { hash, salt: finalSalt };
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string, salt: string): Promise<boolean> {
  const testHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(testHash, 'hex'));
}

/**
 * Generate a secure random token
 */
export function generateToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate JWT tokens
 */
export function generateJwtTokens(
  userId: string,
  role: UserRole,
  config: UserManagementConfig,
  options?: { sessionId?: string; mfaVerified?: boolean }
): TokenPair {
  const now = Math.floor(Date.now() / 1000);
  const jti = generateToken(16);
  
  const basePayload = {
    sub: userId,
    iss: config.jwt.issuer,
    aud: config.jwt.audience,
    iat: now,
    jti,
    role,
    sid: options?.sessionId
  };

  // Access token
  const accessTokenPayload: AccessTokenPayload = {
    ...basePayload,
    type: 'access',
    exp: now + config.jwt.accessTokenExpiry,
    mfa_verified: options?.mfaVerified || false,
    permissions: getPermissionsForRole(role)
  };

  // Refresh token
  const refreshTokenPayload: RefreshTokenPayload = {
    ...basePayload,
    type: 'refresh',
    exp: now + config.jwt.refreshTokenExpiry
  };

  // For development, use a simple secret
  // In production, this should come from Secret Manager
  const secret = process.env.JWT_SECRET || 'casper-dev-secret-change-in-production';

  const accessToken = jwt.sign(accessTokenPayload, secret, { algorithm: config.jwt.algorithm });
  const refreshToken = jwt.sign(refreshTokenPayload, secret, { algorithm: config.jwt.algorithm });

  return {
    accessToken,
    refreshToken,
    expiresIn: config.jwt.accessTokenExpiry
  };
}

/**
 * Verify a JWT token
 */
export function verifyJwtToken(token: string, config: UserManagementConfig): JwtPayload {
  const secret = process.env.JWT_SECRET || 'casper-dev-secret-change-in-production';
  
  try {
    const payload = jwt.verify(token, secret, {
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
      algorithms: [config.jwt.algorithm]
    }) as JwtPayload;
    
    return payload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new UserError('Token expired', UserErrorType.TOKEN_EXPIRED, error);
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new UserError('Invalid token', UserErrorType.INVALID_TOKEN, error);
    }
    throw new UserError('Token verification failed', UserErrorType.INVALID_TOKEN, error as Error);
  }
}

/**
 * Get permissions for a role
 */
function getPermissionsForRole(role: UserRole): string[] {
  const permissions: Record<UserRole, string[]> = {
    [UserRole.USER]: ['read:profile', 'update:profile', 'read:preferences', 'update:preferences'],
    [UserRole.PREMIUM_USER]: ['read:profile', 'update:profile', 'read:preferences', 'update:preferences', 'read:analytics', 'export:data'],
    [UserRole.ENTERPRISE_USER]: ['read:profile', 'update:profile', 'read:preferences', 'update:preferences', 'read:analytics', 'export:data', 'manage:team', 'read:audit_logs'],
    [UserRole.ADMIN]: ['*'],
    [UserRole.SERVICE]: ['service:access']
  };
  
  return permissions[role] || [];
}

/**
 * Authentication Service
 */
export class AuthService {
  private userRepository: UserRepository;
  private auditService: AuditService;
  private config: UserManagementConfig;
  private logger = getLogger();

  constructor(userRepository: UserRepository, auditService: AuditService) {
    this.userRepository = userRepository;
    this.auditService = auditService;
    this.config = getUserManagementConfig();
  }

  /**
   * Register a new user
   */
  async register(request: RegistrationRequest): Promise<{ user: UserDocument; tokens?: TokenPair }> {
    // Check if user already exists
    const existingUser = await this.userRepository.getUserByTelegramId(request.identifier);
    if (existingUser) {
      throw new UserError('User already exists', UserErrorType.USER_ALREADY_EXISTS);
    }

    // Hash password if provided
    let passwordHash: string | undefined;
    let passwordSalt: string | undefined;
    if (request.password) {
      this.validatePassword(request.password);
      const hashed = await hashPassword(request.password);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    // Create user document
    const newUser = createNewUserDocument(request.identifier, request.firstName, {
      lastName: request.lastName,
      username: request.username,
      email: request.email,
      phone: request.phone,
      languageCode: request.languageCode,
      timezone: request.timezone,
      source: request.source,
      referralCode: request.referralCode
    });

    if (passwordHash) {
      newUser.passwordHash = passwordHash;
      newUser.passwordSalt = passwordSalt;
    }

    // Process consents
    newUser.consents = request.consents.map(c => ({
      type: c.type,
      status: c.granted ? ConsentStatus.GRANTED : ConsentStatus.WITHDRAWN,
      grantedAt: c.granted ? new Date() : undefined,
      version: c.version
    }));

    // If email is provided, generate verification token
    if (request.email) {
      newUser.emailVerificationToken = generateToken(32);
      newUser.emailVerificationTokenExpiry = new Date(
        Date.now() + this.config.emailVerification.tokenExpirySeconds * 1000
      );
    } else {
      // For Telegram users, mark email as verified (no email)
      newUser.emailVerified = true;
      newUser.status = UserStatus.ACTIVE;
    }

    // Create user
    const user = await this.userRepository.createUser(newUser);

    // Log registration
    await this.auditService.log({
      userId: user.id,
      eventType: AuditEventType.USER_REGISTERED,
      severity: AuditSeverity.INFO,
      description: `User registered via ${request.source}`,
      action: 'register',
      result: 'success',
      metadata: { source: request.source }
    });

    // Generate tokens if no email verification needed
    let tokens: TokenPair | undefined;
    if (user.status === UserStatus.ACTIVE) {
      tokens = generateJwtTokens(user.id, user.role, this.config);
    }

    return { user, tokens };
  }

  /**
   * Login a user
   */
  async login(request: LoginRequest, ipAddress?: string, userAgent?: string): Promise<LoginResponse> {
    // Find user by email
    const user = await this.userRepository.getUserByEmail(request.identifier);
    if (!user) {
      throw new UserError('Invalid credentials', UserErrorType.INVALID_CREDENTIALS);
    }

    // Check if account is locked
    if (user.lockoutExpiry && user.lockoutExpiry > new Date()) {
      throw new UserError('Account is locked. Please try again later.', UserErrorType.ACCOUNT_LOCKED);
    }

    // Check if account is suspended
    if (user.status === UserStatus.SUSPENDED) {
      throw new UserError('Account is suspended', UserErrorType.ACCOUNT_SUSPENDED);
    }

    // Check if account is active
    if (user.status !== UserStatus.ACTIVE) {
      throw new UserError('Account is not active', UserErrorType.INVALID_CREDENTIALS);
    }

    // Verify password
    if (!user.passwordHash || !user.passwordSalt) {
      throw new UserError('Invalid credentials', UserErrorType.INVALID_CREDENTIALS);
    }

    const isValid = await verifyPassword(request.password, user.passwordHash, user.passwordSalt);
    if (!isValid) {
      // Increment failed attempts
      const attempts = await this.userRepository.incrementFailedLoginAttempts(user.id);
      
      // Check if should lock account
      if (attempts >= this.config.passwordPolicy.maxFailedAttempts) {
        await this.userRepository.updateUser(user.id, {
          lockoutExpiry: new Date(Date.now() + this.config.passwordPolicy.lockoutDurationMs)
        });
        
        await this.auditService.log({
          userId: user.id,
          eventType: AuditEventType.SECURITY_EVENT,
          severity: AuditSeverity.WARNING,
          description: `Account locked after ${attempts} failed attempts`,
          action: 'login',
          result: 'failure',
          ipAddress,
          userAgent
        });
        
        throw new UserError('Account is locked. Please try again later.', UserErrorType.ACCOUNT_LOCKED);
      }

      await this.auditService.log({
        userId: user.id,
        eventType: AuditEventType.USER_LOGIN,
        severity: AuditSeverity.WARNING,
        description: `Failed login attempt (${attempts}/${this.config.passwordPolicy.maxFailedAttempts})`,
        action: 'login',
        result: 'failure',
        ipAddress,
        userAgent
      });

      throw new UserError('Invalid credentials', UserErrorType.INVALID_CREDENTIALS);
    }

    // Check if MFA is required
    if (user.mfa?.enabled) {
      if (!request.mfaCode) {
        await this.auditService.log({
          userId: user.id,
          eventType: AuditEventType.USER_LOGIN,
          severity: AuditSeverity.INFO,
          description: 'MFA code required',
          action: 'login',
          result: 'pending',
          ipAddress,
          userAgent
        });

        return {
          accessToken: '',
          refreshToken: '',
          tokenType: 'Bearer',
          expiresIn: 0,
          userId: user.id,
          mfaRequired: true,
          mfaMethods: user.mfa.availableMethods,
          role: user.role
        };
      }

      // Verify MFA code (simplified - in production use proper TOTP verification)
      const mfaValid = await this.verifyMfaCode(user, request.mfaCode, request.mfaMethod);
      if (!mfaValid) {
        await this.auditService.log({
          userId: user.id,
          eventType: AuditEventType.MFA_VERIFICATION_FAILED,
          severity: AuditSeverity.WARNING,
          description: 'MFA verification failed',
          action: 'login',
          result: 'failure',
          ipAddress,
          userAgent
        });

        throw new UserError('Invalid MFA code', UserErrorType.MFA_VERIFICATION_FAILED);
      }
    }

    // Reset failed attempts
    await this.userRepository.resetFailedLoginAttempts(user.id);

    // Update last login
    await this.userRepository.updateUser(user.id, {
      lastLoginAt: new Date(),
      lastLoginIp: ipAddress
    });

    // Generate tokens
    const tokens = generateJwtTokens(user.id, user.role, this.config, {
      mfaVerified: user.mfa?.enabled ? true : undefined
    });

    // Log successful login
    await this.auditService.log({
      userId: user.id,
      eventType: AuditEventType.USER_LOGIN,
      severity: AuditSeverity.INFO,
      description: 'User logged in successfully',
      action: 'login',
      result: 'success',
      ipAddress,
      userAgent
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      tokenType: 'Bearer',
      expiresIn: tokens.expiresIn,
      userId: user.id,
      mfaRequired: false,
      role: user.role
    };
  }

  /**
   * Verify MFA code
   */
  private async verifyMfaCode(user: UserDocument, code: string, method?: MfaMethod): Promise<boolean> {
    if (!user.mfa) return false;

    // Simplified MFA verification
    // In production, use proper TOTP library like 'otplib'
    if (method === MfaMethod.TOTP || user.mfa.primaryMethod === MfaMethod.TOTP) {
      // TOTP verification would go here
      return this.verifyTotpCode(user.mfa.totpSecret, code);
    }

    if (method === MfaMethod.BACKUP_CODE || user.mfa.primaryMethod === MfaMethod.BACKUP_CODE) {
      // Check backup codes
      if (user.mfa.backupCodes?.includes(code)) {
        // Remove used backup code
        const remainingCodes = user.mfa.backupCodes.filter(c => c !== code);
        await this.userRepository.updateUser(user.id, {
          mfa: { ...user.mfa, backupCodes: remainingCodes }
        });
        return true;
      }
      return false;
    }

    return false;
  }

  /**
   * Verify TOTP code (simplified)
   */
  private async verifyTotpCode(secret?: string, code?: string): Promise<boolean> {
    if (!secret || !code) return false;
    
    // In production, use 'otplib' library for proper TOTP verification
    // This is a placeholder
    return code.length === 6 || code.length === 8;
  }

  /**
   * Request password reset
   */
  async requestPasswordReset(request: PasswordResetRequest): Promise<void> {
    const user = await this.userRepository.getUserByEmail(request.email);
    if (!user) {
      // Don't reveal if email exists
      return;
    }

    // Generate reset token
    const resetToken = generateToken(32);
    const resetExpiry = new Date(Date.now() + this.config.passwordReset.tokenExpirySeconds * 1000);

    await this.userRepository.updateUser(user.id, {
      passwordResetToken: resetToken,
      passwordResetTokenExpiry: resetExpiry
    });

    // Log password reset request
    await this.auditService.log({
      userId: user.id,
      eventType: AuditEventType.PASSWORD_RESET_REQUESTED,
      severity: AuditSeverity.INFO,
      description: 'Password reset requested',
      action: 'password_reset_request',
      result: 'success'
    });

    // In production, send email with reset link
    logInfo('Password reset token generated', { userId: user.id });
  }

  /**
   * Complete password reset
   */
  async completePasswordReset(request: PasswordResetCompletion): Promise<void> {
    // Find user by reset token
    const user = await this.userRepository.getUserByPasswordResetToken(request.token);
    if (!user) {
      throw new UserError('Invalid reset token', UserErrorType.INVALID_TOKEN);
    }

    // Check token expiry
    if (user.passwordResetTokenExpiry && user.passwordResetTokenExpiry < new Date()) {
      throw new UserError('Reset token expired', UserErrorType.TOKEN_EXPIRED);
    }

    // Validate new password
    this.validatePassword(request.newPassword);

    // Hash new password
    const hashed = await hashPassword(request.newPassword);

    // Update password
    await this.userRepository.updateUser(user.id, {
      passwordHash: hashed.hash,
      passwordSalt: hashed.salt,
      passwordResetToken: undefined,
      passwordResetTokenExpiry: undefined
    });

    // Log password reset
    await this.auditService.log({
      userId: user.id,
      eventType: AuditEventType.PASSWORD_RESET_COMPLETED,
      severity: AuditSeverity.INFO,
      description: 'Password reset completed',
      action: 'password_reset',
      result: 'success'
    });
  }

  /**
   * Verify email address
   */
  async verifyEmail(token: string): Promise<UserDocument> {
    const user = await this.userRepository.getUserByEmailVerificationToken(token);
    if (!user) {
      throw new UserError('Invalid verification token', UserErrorType.INVALID_TOKEN);
    }

    // Check token expiry
    if (user.emailVerificationTokenExpiry && user.emailVerificationTokenExpiry < new Date()) {
      throw new UserError('Verification token expired', UserErrorType.TOKEN_EXPIRED);
    }

    // Update user
    const updatedUser = await this.userRepository.updateUser(user.id, {
      emailVerified: true,
      emailVerificationToken: undefined,
      emailVerificationTokenExpiry: undefined,
      status: UserStatus.ACTIVE
    });

    // Log email verification
    await this.auditService.log({
      userId: user.id,
      eventType: AuditEventType.EMAIL_VERIFIED,
      severity: AuditSeverity.INFO,
      description: 'Email verified',
      action: 'email_verify',
      result: 'success'
    });

    return updatedUser;
  }

  /**
   * Refresh access token
   */
  refreshToken(refreshToken: string): TokenPair {
    const payload = verifyJwtToken(refreshToken, this.config) as RefreshTokenPayload;
    
    if (payload.type !== 'refresh') {
      throw new UserError('Invalid token type', UserErrorType.INVALID_TOKEN);
    }

    return generateJwtTokens(payload.sub, payload.role, this.config, {
      sessionId: payload.sid
    });
  }

  /**
   * Validate password against policy
   */
  private validatePassword(password: string): void {
    const policy = this.config.passwordPolicy;

    if (password.length < policy.minLength) {
      throw new UserError(
        `Password must be at least ${policy.minLength} characters`,
        UserErrorType.INVALID_INPUT
      );
    }

    if (password.length > policy.maxLength) {
      throw new UserError(
        `Password must be at most ${policy.maxLength} characters`,
        UserErrorType.INVALID_INPUT
      );
    }

    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
      throw new UserError('Password must contain uppercase letters', UserErrorType.INVALID_INPUT);
    }

    if (policy.requireLowercase && !/[a-z]/.test(password)) {
      throw new UserError('Password must contain lowercase letters', UserErrorType.INVALID_INPUT);
    }

    if (policy.requireNumbers && !/[0-9]/.test(password)) {
      throw new UserError('Password must contain numbers', UserErrorType.INVALID_INPUT);
    }

    if (policy.requireSpecialChars && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      throw new UserError('Password must contain special characters', UserErrorType.INVALID_INPUT);
    }
  }
}

/**
 * Create auth service instance
 */
export function createAuthService(userRepository: UserRepository, auditService: AuditService): AuthService {
  return new AuthService(userRepository, auditService);
}

export default {
  AuthService,
  createAuthService,
  hashPassword,
  verifyPassword,
  generateToken,
  generateJwtTokens,
  verifyJwtToken
};
