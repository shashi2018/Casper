/**
 * Casper User Management System - Profile Service
 * 
 * Handles user profile CRUD operations, preferences management,
 * and profile picture management.
 * 
 * @module @casper/users/services/profile
 */

import { UserRepository } from '../database/repository';
import { 
  UserDocument,
  ProfileUpdateRequest,
  PreferencesUpdateRequest,
  UserPreferences,
  NotificationPreferences,
  PrivacySettings,
  ThemePreference,
  UserError,
  UserErrorType,
  AuditEventType,
  AuditSeverity,
  UserStatus
} from '../types';
import { AuditService } from './audit';
import { getLogger, logInfo, logDebug } from '../../bot/utils/logger';

/**
 * Profile Service
 */
export class ProfileService {
  private userRepository: UserRepository;
  private auditService: AuditService;
  private logger = getLogger();

  constructor(userRepository: UserRepository, auditService: AuditService) {
    this.userRepository = userRepository;
    this.auditService = auditService;
  }

  /**
   * Get user profile
   */
  async getProfile(userId: string): Promise<UserDocument> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Update last activity
    await this.userRepository.updateLastActivity(userId);

    return user;
  }

  /**
   * Update user profile
   */
  async updateProfile(userId: string, updates: ProfileUpdateRequest): Promise<UserDocument> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Check if user is active
    if (user.status !== UserStatus.ACTIVE && user.status !== UserStatus.PENDING_VERIFICATION) {
      throw new UserError('User account is not active', UserErrorType.INVALID_INPUT);
    }

    // Build update object
    const updateData: Partial<UserDocument> = {};

    if (updates.firstName !== undefined) {
      this.validateName(updates.firstName, 'First name');
      updateData.firstName = updates.firstName;
    }

    if (updates.lastName !== undefined) {
      if (updates.lastName) {
        this.validateName(updates.lastName, 'Last name');
      }
      updateData.lastName = updates.lastName || undefined;
    }

    if (updates.username !== undefined) {
      if (updates.username) {
        this.validateUsername(updates.username);
      }
      updateData.username = updates.username || undefined;
    }

    if (updates.email !== undefined) {
      // Check if email is already in use
      if (updates.email) {
        const existingUser = await this.userRepository.getUserByEmail(updates.email);
        if (existingUser && existingUser.id !== userId) {
          throw new UserError('Email already in use', UserErrorType.EMAIL_ALREADY_IN_USE);
        }
      }
      updateData.email = updates.email || undefined;
      updateData.emailVerified = false; // Require re-verification
    }

    if (updates.phone !== undefined) {
      updateData.phone = updates.phone || undefined;
    }

    if (updates.languageCode !== undefined) {
      this.validateLanguageCode(updates.languageCode);
      updateData.languageCode = updates.languageCode;
    }

    if (updates.timezone !== undefined) {
      this.validateTimezone(updates.timezone);
      updateData.timezone = updates.timezone;
    }

    if (updates.profilePictureUrl !== undefined) {
      this.validateUrl(updates.profilePictureUrl);
      // Store in metadata custom field
      updateData.metadata = {
        ...user.metadata,
        custom: {
          ...(user.metadata.custom || {}),
          profilePictureUrl: updates.profilePictureUrl
        }
      };
    }

    // Update user
    const updatedUser = await this.userRepository.updateUser(userId, updateData);

    // Log profile update
    await this.auditService.log({
      userId,
      eventType: AuditEventType.PROFILE_UPDATED,
      severity: AuditSeverity.INFO,
      description: 'User profile updated',
      action: 'update_profile',
      result: 'success',
      metadata: { updatedFields: Object.keys(updateData) }
    });

    return updatedUser;
  }

  /**
   * Get user preferences
   */
  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = await this.getProfile(userId);
    return user.preferences;
  }

  /**
   * Update user preferences
   */
  async updatePreferences(userId: string, updates: PreferencesUpdateRequest): Promise<UserPreferences> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const currentPreferences = user.preferences;
    const updatedPreferences: UserPreferences = { ...currentPreferences };

    // Update notifications
    if (updates.notifications) {
      updatedPreferences.notifications = {
        ...currentPreferences.notifications,
        ...updates.notifications
      };
    }

    // Update currency
    if (updates.currency) {
      this.validateCurrency(updates.currency);
      updatedPreferences.currency = updates.currency;
    }

    // Update language
    if (updates.language) {
      updatedPreferences.language = updates.language;
    }

    // Update theme
    if (updates.theme) {
      updatedPreferences.theme = updates.theme;
    }

    // Update privacy settings
    if (updates.privacy) {
      updatedPreferences.privacy = {
        ...currentPreferences.privacy,
        ...updates.privacy
      };
    }

    // Update custom preferences
    if (updates.custom) {
      updatedPreferences.custom = {
        ...currentPreferences.custom,
        ...updates.custom
      };
    }

    // Update user
    await this.userRepository.updateUser(userId, { preferences: updatedPreferences });

    // Log preferences update
    await this.auditService.log({
      userId,
      eventType: AuditEventType.PREFERENCES_UPDATED,
      severity: AuditSeverity.INFO,
      description: 'User preferences updated',
      action: 'update_preferences',
      result: 'success',
      metadata: { updatedFields: Object.keys(updates) }
    });

    return updatedPreferences;
  }

  /**
   * Update notification preferences
   */
  async updateNotificationPreferences(
    userId: string,
    notifications: Partial<NotificationPreferences>
  ): Promise<UserPreferences> {
    return this.updatePreferences(userId, { notifications });
  }

  /**
   * Update privacy settings
   */
  async updatePrivacySettings(
    userId: string,
    privacy: Partial<PrivacySettings>
  ): Promise<UserPreferences> {
    return this.updatePreferences(userId, { privacy });
  }

  /**
   * Update theme
   */
  async updateTheme(userId: string, theme: ThemePreference): Promise<UserPreferences> {
    return this.updatePreferences(userId, { theme });
  }

  /**
   * Delete user profile (soft delete)
   */
  async softDeleteProfile(userId: string): Promise<void> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    await this.userRepository.softDeleteUser(userId);

    await this.auditService.log({
      userId,
      eventType: AuditEventType.ACCOUNT_DELETED,
      severity: AuditSeverity.CRITICAL,
      description: 'User account soft deleted',
      action: 'soft_delete',
      result: 'success'
    });
  }

  // ==================== Validation Methods ====================

  /**
   * Validate name
   */
  private validateName(name: string, fieldName: string): void {
    if (!name || name.trim().length === 0) {
      throw new UserError(`${fieldName} is required`, UserErrorType.INVALID_INPUT);
    }

    if (name.length > 100) {
      throw new UserError(`${fieldName} must be at most 100 characters`, UserErrorType.INVALID_INPUT);
    }

    // Check for invalid characters
    if (!/^[a-zA-Z\s\-'.]+$/.test(name)) {
      throw new UserError(`${fieldName} contains invalid characters`, UserErrorType.INVALID_INPUT);
    }
  }

  /**
   * Validate username
   */
  private validateUsername(username: string): void {
    if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) {
      throw new UserError(
        'Username must be 5-32 characters and contain only letters, numbers, and underscores',
        UserErrorType.INVALID_INPUT
      );
    }
  }

  /**
   * Validate language code
   */
  private validateLanguageCode(code: string): void {
    if (!/^[a-z]{2}(-[A-Z]{2})?$/.test(code)) {
      throw new UserError('Invalid language code format', UserErrorType.INVALID_INPUT);
    }
  }

  /**
   * Validate timezone
   */
  private validateTimezone(timezone: string): void {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });
    } catch {
      throw new UserError('Invalid timezone', UserErrorType.INVALID_INPUT);
    }
  }

  /**
   * Validate currency code
   */
  private validateCurrency(currency: string): void {
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new UserError('Invalid currency code (must be 3 uppercase letters)', UserErrorType.INVALID_INPUT);
    }
  }

  /**
   * Validate URL
   */
  private validateUrl(url: string): void {
    try {
      new URL(url);
    } catch {
      throw new UserError('Invalid URL format', UserErrorType.INVALID_INPUT);
    }
  }
}

/**
 * Create profile service instance
 */
export function createProfileService(userRepository: UserRepository, auditService: AuditService): ProfileService {
  return new ProfileService(userRepository, auditService);
}

export default {
  ProfileService,
  createProfileService
};
