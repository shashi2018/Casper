/**
 * Casper User Management System - Subscription Service
 * 
 * Manages subscription tiers, upgrades, downgrades, usage tracking,
 * and feature access control.
 * 
 * @module @casper/users/services/subscription
 */

import { UserRepository } from '../database/repository';
import { 
  UserDocument,
  SubscriptionTier,
  SubscriptionStatus,
  SubscriptionChangeRequest,
  SubscriptionDetails,
  UsageLimits,
  UsageCounts,
  UserError,
  UserErrorType,
  AuditEventType,
  AuditSeverity,
  UserRole
} from '../types';
import { getUserManagementConfig, UserManagementConfig, TierLimits } from '../config';
import { AuditService } from './audit';
import { getLogger, logInfo, logDebug } from '../../bot/utils/logger';

/**
 * Subscription Service
 */
export class SubscriptionService {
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
   * Get user subscription details
   */
  async getSubscription(userId: string): Promise<SubscriptionDetails> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    return this.buildSubscriptionDetails(user);
  }

  /**
   * Upgrade subscription
   */
  async upgradeSubscription(userId: string, request: SubscriptionChangeRequest): Promise<SubscriptionDetails> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const currentTier = user.subscriptionTier;
    const targetTier = request.targetTier;

    // Validate upgrade
    if (!this.isUpgrade(currentTier, targetTier)) {
      throw new UserError('Target tier is not an upgrade', UserErrorType.SUBSCRIPTION_ERROR);
    }

    // Process upgrade
    const now = new Date();
    const tierConfig = this.config.subscriptionTiers[targetTier];

    await this.userRepository.updateUser(userId, {
      subscriptionTier: targetTier,
      role: this.getRoleForTier(targetTier),
      updatedAt: now
    });

    // Log upgrade
    await this.auditService.log({
      userId,
      eventType: AuditEventType.SUBSCRIPTION_UPGRADED,
      severity: AuditSeverity.INFO,
      description: `Subscription upgraded from ${currentTier} to ${targetTier}`,
      action: 'subscription_upgrade',
      result: 'success',
      metadata: {
        fromTier: currentTier,
        toTier: targetTier,
        paymentMethodId: request.paymentMethodId
      }
    });

    return this.buildSubscriptionDetails({ ...user, subscriptionTier: targetTier });
  }

  /**
   * Downgrade subscription
   */
  async downgradeSubscription(userId: string, request: SubscriptionChangeRequest): Promise<SubscriptionDetails> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const currentTier = user.subscriptionTier;
    const targetTier = request.targetTier;

    // Validate downgrade
    if (!this.isDowngrade(currentTier, targetTier)) {
      throw new UserError('Target tier is not a downgrade', UserErrorType.SUBSCRIPTION_ERROR);
    }

    // If cancel at period end, schedule cancellation
    if (request.cancelAtPeriodEnd) {
      await this.auditService.log({
        userId,
        eventType: AuditEventType.SUBSCRIPTION_DOWNGRADED,
        severity: AuditSeverity.INFO,
        description: `Subscription downgrade scheduled at period end from ${currentTier} to ${targetTier}`,
        action: 'subscription_downgrade_scheduled',
        result: 'success',
        metadata: {
          fromTier: currentTier,
          toTier: targetTier
        }
      });

      return this.buildSubscriptionDetails(user);
    }

    // Process immediate downgrade
    await this.userRepository.updateUser(userId, {
      subscriptionTier: targetTier,
      role: this.getRoleForTier(targetTier),
      updatedAt: new Date()
    });

    // Log downgrade
    await this.auditService.log({
      userId,
      eventType: AuditEventType.SUBSCRIPTION_DOWNGRADED,
      severity: AuditSeverity.INFO,
      description: `Subscription downgraded from ${currentTier} to ${targetTier}`,
      action: 'subscription_downgrade',
      result: 'success',
      metadata: {
        fromTier: currentTier,
        toTier: targetTier
      }
    });

    return this.buildSubscriptionDetails({ ...user, subscriptionTier: targetTier });
  }

  /**
   * Cancel subscription
   */
  async cancelSubscription(userId: string, reason?: string): Promise<SubscriptionDetails> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    if (user.subscriptionTier === SubscriptionTier.FREE) {
      throw new UserError('Cannot cancel free tier', UserErrorType.SUBSCRIPTION_ERROR);
    }

    // Log cancellation
    await this.auditService.log({
      userId,
      eventType: AuditEventType.SUBSCRIPTION_CANCELLED,
      severity: AuditSeverity.WARNING,
      description: `Subscription cancelled for tier ${user.subscriptionTier}`,
      action: 'subscription_cancel',
      result: 'success',
      metadata: { reason }
    });

    // Downgrade to free
    await this.userRepository.updateUser(userId, {
      subscriptionTier: SubscriptionTier.FREE,
      role: UserRole.USER,
      updatedAt: new Date()
    });

    return this.buildSubscriptionDetails({ ...user, subscriptionTier: SubscriptionTier.FREE, role: UserRole.USER });
  }

  /**
   * Check if user has access to a feature
   */
  async hasFeatureAccess(userId: string, feature: string): Promise<boolean> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      return false;
    }

    const tierConfig = this.config.subscriptionTiers[user.subscriptionTier];
    return tierConfig.features.includes(feature) || tierConfig.features.includes('*');
  }

  /**
   * Check usage limits
   */
  async checkUsageLimits(userId: string): Promise<{ withinLimits: boolean; limits: UsageLimits; usage: UsageCounts }> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const tierConfig = this.config.subscriptionTiers[user.subscriptionTier];
    const limits = this.buildUsageLimits(tierConfig);
    const usage = this.buildUsageCounts(user);

    // Check each limit
    const withinLimits = this.checkAllLimits(limits, usage);

    return { withinLimits, limits, usage };
  }

  /**
   * Increment API call count
   */
  async incrementApiUsage(userId: string): Promise<void> {
    // In production, this would update usage counts in Firestore
    // For now, just log
    logDebug('API usage incremented', { userId });
  }

  /**
   * Get available tiers
   */
  getAvailableTiers(): Array<{ tier: SubscriptionTier; name: string; description: string; price: number; features: string[] }> {
    return [
      {
        tier: SubscriptionTier.FREE,
        name: 'Free',
        description: 'Basic features for getting started',
        price: this.config.subscriptionTiers.free.priceCents / 100,
        features: this.config.subscriptionTiers.free.features
      },
      {
        tier: SubscriptionTier.PREMIUM,
        name: 'Premium',
        description: 'Enhanced features for power users',
        price: this.config.subscriptionTiers.premium.priceCents / 100,
        features: this.config.subscriptionTiers.premium.features
      },
      {
        tier: SubscriptionTier.ENTERPRISE,
        name: 'Enterprise',
        description: 'Full features for organizations',
        price: this.config.subscriptionTiers.enterprise.priceCents / 100,
        features: this.config.subscriptionTiers.enterprise.features
      }
    ];
  }

  // ==================== Helper Methods ====================

  /**
   * Build subscription details from user
   */
  private buildSubscriptionDetails(user: UserDocument): SubscriptionDetails {
    const tierConfig = this.config.subscriptionTiers[user.subscriptionTier];
    const now = new Date();
    
    // Calculate period dates (simplified - in production use actual subscription data)
    const periodStart = new Date(now);
    periodStart.setDate(1);
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);
    periodEnd.setDate(0);

    return {
      tier: user.subscriptionTier,
      status: user.subscriptionTier === SubscriptionTier.FREE ? SubscriptionStatus.ACTIVE : SubscriptionStatus.ACTIVE,
      startedAt: user.createdAt,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: false,
      features: tierConfig.features,
      usageLimits: this.buildUsageLimits(tierConfig),
      currentUsage: this.buildUsageCounts(user)
    };
  }

  /**
   * Build usage limits from tier config
   */
  private buildUsageLimits(tierConfig: TierLimits): UsageLimits {
    return {
      maxApiCallsPerMonth: tierConfig.maxApiCallsPerMonth,
      maxStorageBytes: tierConfig.maxStorageBytes,
      maxIntegrations: tierConfig.maxIntegrations,
      maxTeamMembers: tierConfig.maxTeamMembers,
      maxDataExportsPerMonth: tierConfig.maxDataExportsPerMonth,
      auditLogRetentionDays: tierConfig.auditLogRetentionDays
    };
  }

  /**
   * Build usage counts from user
   */
  private buildUsageCounts(user: UserDocument): UsageCounts {
    return {
      apiCallsThisMonth: 0, // Would be tracked separately
      storageBytesUsed: 0, // Would be calculated from storage
      activeIntegrations: this.countActiveIntegrations(user),
      teamMembers: 1,
      dataExportsThisMonth: 0 // Would be tracked separately
    };
  }

  /**
   * Count active integrations
   */
  private countActiveIntegrations(user: UserDocument): number {
    let count = 0;
    for (const [, config] of Object.entries(user.integrations)) {
      if (config && config.status === 'connected') {
        count++;
      }
    }
    return count;
  }

  /**
   * Check all usage limits
   */
  private checkAllLimits(limits: UsageLimits, usage: UsageCounts): boolean {
    if (limits.maxApiCallsPerMonth > 0 && usage.apiCallsThisMonth >= limits.maxApiCallsPerMonth) {
      return false;
    }
    if (limits.maxStorageBytes > 0 && usage.storageBytesUsed >= limits.maxStorageBytes) {
      return false;
    }
    if (limits.maxIntegrations > 0 && usage.activeIntegrations >= limits.maxIntegrations) {
      return false;
    }
    if (limits.maxDataExportsPerMonth > 0 && usage.dataExportsThisMonth >= limits.maxDataExportsPerMonth) {
      return false;
    }
    return true;
  }

  /**
   * Check if target tier is an upgrade
   */
  private isUpgrade(current: SubscriptionTier, target: SubscriptionTier): boolean {
    const tierOrder = [SubscriptionTier.FREE, SubscriptionTier.PREMIUM, SubscriptionTier.ENTERPRISE];
    return tierOrder.indexOf(target) > tierOrder.indexOf(current);
  }

  /**
   * Check if target tier is a downgrade
   */
  private isDowngrade(current: SubscriptionTier, target: SubscriptionTier): boolean {
    return this.isUpgrade(target, current);
  }

  /**
   * Get role for tier
   */
  private getRoleForTier(tier: SubscriptionTier): UserRole {
    switch (tier) {
      case SubscriptionTier.PREMIUM:
        return UserRole.PREMIUM_USER;
      case SubscriptionTier.ENTERPRISE:
        return UserRole.ENTERPRISE_USER;
      default:
        return UserRole.USER;
    }
  }
}

/**
 * Create subscription service instance
 */
export function createSubscriptionService(userRepository: UserRepository, auditService: AuditService): SubscriptionService {
  return new SubscriptionService(userRepository, auditService);
}

export default {
  SubscriptionService,
  createSubscriptionService
};
