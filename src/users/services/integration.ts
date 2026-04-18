/**
 * Casper User Management System - Integration Service
 * 
 * Manages third-party service integrations including connection,
 * disconnection, sync operations, and health monitoring.
 * 
 * @module @casper/users/services/integration
 */

import { UserRepository } from '../database/repository';
import { 
  UserDocument,
  IntegrationConfig,
  BankingIntegrationConfig,
  IntegrationType,
  IntegrationStatus,
  IntegrationConnectionRequest,
  IntegrationSyncRequest,
  UserError,
  UserErrorType,
  AuditEventType,
  AuditSeverity,
  SubscriptionTier
} from '../types';
import { getUserManagementConfig, UserManagementConfig, IntegrationRetryConfig } from '../config';
import { AuditService } from './audit';
import { getLogger, logInfo, logError, logDebug } from '../../bot/utils/logger';

/**
 * Integration health check result
 */
export interface IntegrationHealthCheck {
  /** Integration type */
  type: IntegrationType;
  /** Current status */
  status: IntegrationStatus;
  /** Last sync timestamp */
  lastSync?: Date;
  /** Error message if any */
  errorMessage?: string;
  /** Response time in ms */
  responseTimeMs?: number;
  /** Health check timestamp */
  checkedAt: Date;
}

/**
 * Integration Service
 */
export class IntegrationService {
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
   * Connect a new integration
   */
  async connectIntegration(
    userId: string,
    request: IntegrationConnectionRequest
  ): Promise<IntegrationConfig> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Check subscription limits
    const activeIntegrations = this.countActiveIntegrations(user);
    const maxIntegrations = this.getMaxIntegrationsForTier(user.subscriptionTier);
    
    if (activeIntegrations >= maxIntegrations && maxIntegrations > 0) {
      throw new UserError(
        `Maximum integrations (${maxIntegrations}) reached for your subscription tier`,
        UserErrorType.SUBSCRIPTION_ERROR
      );
    }

    // Create integration config
    const integrationConfig: IntegrationConfig = {
      status: IntegrationStatus.PENDING,
      failureCount: 0,
      configData: JSON.stringify(request.config || {}),
      tokens: JSON.stringify(request.credentials),
      scopes: request.config?.scopes as string[] || [],
      email: request.config?.email as string,
      metadata: {
        connectedAt: new Date().toISOString(),
        requestedBy: userId
      }
    };

    // For banking integrations, create specific config
    if (request.type === IntegrationType.BANKING) {
      const bankingConfig: BankingIntegrationConfig = {
        ...integrationConfig,
        provider: (request.config?.provider as 'plaid' | 'yodlee' | 'teller') || 'plaid',
        itemIds: [],
        accountTypes: []
      };
      
      user.integrations.banking = bankingConfig;
    } else {
      (user.integrations as Record<string, IntegrationConfig>)[request.type] = integrationConfig;
    }

    // Update user
    await this.userRepository.updateUser(userId, { integrations: user.integrations });

    // Log integration connection
    await this.auditService.log({
      userId,
      eventType: AuditEventType.INTEGRATION_CONNECTED,
      severity: AuditSeverity.INFO,
      description: `Integration ${request.type} connected`,
      action: 'integration_connect',
      result: 'success',
      metadata: { type: request.type }
    });

    return (user.integrations as Record<string, IntegrationConfig>)[request.type]!;
  }

  /**
   * Disconnect an integration
   */
  async disconnectIntegration(userId: string, type: IntegrationType): Promise<void> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const integration = (user.integrations as Record<string, IntegrationConfig>)[type];
    if (!integration) {
      throw new UserError('Integration not found', UserErrorType.INTEGRATION_ERROR);
    }

    // Update status to disconnected
    (integration as IntegrationConfig).status = IntegrationStatus.DISCONNECTED;
    integration.tokens = undefined;
    integration.configData = undefined;

    await this.userRepository.updateUser(userId, { integrations: user.integrations });

    // Log disconnection
    await this.auditService.log({
      userId,
      eventType: AuditEventType.INTEGRATION_DISCONNECTED,
      severity: AuditSeverity.INFO,
      description: `Integration ${type} disconnected`,
      action: 'integration_disconnect',
      result: 'success',
      metadata: { type }
    });
  }

  /**
   * Sync integration data
   */
  async syncIntegration(userId: string, request: IntegrationSyncRequest): Promise<IntegrationConfig> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const integration = (user.integrations as Record<string, IntegrationConfig>)[request.type];
    if (!integration) {
      throw new UserError('Integration not found', UserErrorType.INTEGRATION_ERROR);
    }

    if (integration.status === IntegrationStatus.DISCONNECTED) {
      throw new UserError('Integration is disconnected', UserErrorType.INTEGRATION_ERROR);
    }

    // Set status to syncing
    integration.status = IntegrationStatus.SYNCING;
    await this.userRepository.updateUser(userId, { integrations: user.integrations });

    try {
      // Perform sync with retry logic
      await this.syncWithRetry(userId, request.type, integration, this.config.integrationRetry);

      // Update sync status
      integration.status = IntegrationStatus.CONNECTED;
      integration.lastSync = new Date();
      integration.lastSuccessfulSync = new Date();
      integration.failureCount = 0;

      await this.userRepository.updateUser(userId, { integrations: user.integrations });

      // Log sync completion
      await this.auditService.log({
        userId,
        eventType: AuditEventType.INTEGRATION_SYNC_COMPLETED,
        severity: AuditSeverity.INFO,
        description: `Integration ${request.type} sync completed`,
        action: 'integration_sync',
        result: 'success',
        metadata: { type: request.type, forceFullSync: request.forceFullSync }
      });

      return integration;
    } catch (error) {
      // Update failure status
      integration.failureCount = (integration.failureCount || 0) + 1;
      integration.status = integration.failureCount >= this.config.integrationRetry.maxRetries 
        ? IntegrationStatus.ERROR 
        : IntegrationStatus.CONNECTED;
      integration.errorMessage = error instanceof Error ? error.message : 'Sync failed';

      await this.userRepository.updateUser(userId, { integrations: user.integrations });

      // Log sync failure
      await this.auditService.log({
        userId,
        eventType: AuditEventType.INTEGRATION_SYNC_FAILED,
        severity: AuditSeverity.ERROR,
        description: `Integration ${request.type} sync failed`,
        action: 'integration_sync',
        result: 'failure',
        errorMessage: integration.errorMessage,
        metadata: { type: request.type, failureCount: integration.failureCount }
      });

      throw new UserError(
        `Integration sync failed: ${integration.errorMessage}`,
        UserErrorType.INTEGRATION_ERROR,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * Sync with retry logic
   */
  private async syncWithRetry(
    userId: string,
    type: IntegrationType,
    config: IntegrationConfig,
    retryConfig: IntegrationRetryConfig
  ): Promise<void> {
    let lastError: Error | undefined;
    
    for (let attempt = 0; attempt < retryConfig.maxRetries; attempt++) {
      try {
        await this.performSync(type, config);
        return;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < retryConfig.maxRetries - 1) {
          const delay = Math.min(
            retryConfig.initialDelayMs * Math.pow(retryConfig.backoffMultiplier, attempt),
            retryConfig.maxDelayMs
          );
          
          logDebug(`Integration sync retry`, { type, attempt, delay });
          await this.sleep(delay);
        }
      }
    }
    
    throw lastError || new Error('Sync failed after retries');
  }

  /**
   * Perform actual sync (placeholder - would call actual API)
   */
  private async performSync(type: IntegrationType, config: IntegrationConfig): Promise<void> {
    // In production, this would call the actual third-party API
    // For now, simulate sync
    logDebug(`Performing sync for integration`, { type });
    
    // Simulate API call
    await this.sleep(100);
    
    // In production, parse response and update data
  }

  /**
   * Get integration status
   */
  async getIntegrationStatus(userId: string, type: IntegrationType): Promise<IntegrationConfig | null> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    return (user.integrations as Record<string, IntegrationConfig>)[type] || null;
  }

  /**
   * Get all integration statuses
   */
  async getAllIntegrationStatuses(userId: string): Promise<Record<string, IntegrationConfig>> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    return user.integrations as Record<string, IntegrationConfig>;
  }

  /**
   * Check integration health
   */
  async checkIntegrationHealth(userId: string, type: IntegrationType): Promise<IntegrationHealthCheck> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const integration = (user.integrations as Record<string, IntegrationConfig>)[type];
    const startTime = Date.now();

    if (!integration) {
      return {
        type,
        status: IntegrationStatus.DISCONNECTED,
        checkedAt: new Date()
      };
    }

    try {
      // Perform health check
      await this.performHealthCheck(type, integration);
      
      return {
        type,
        status: integration.status,
        lastSync: integration.lastSync,
        responseTimeMs: Date.now() - startTime,
        checkedAt: new Date()
      };
    } catch (error) {
      return {
        type,
        status: IntegrationStatus.ERROR,
        lastSync: integration.lastSync,
        errorMessage: error instanceof Error ? error.message : 'Health check failed',
        responseTimeMs: Date.now() - startTime,
        checkedAt: new Date()
      };
    }
  }

  /**
   * Perform health check (placeholder)
   */
  private async performHealthCheck(type: IntegrationType, config: IntegrationConfig): Promise<void> {
    // In production, call the actual API health endpoint
    await this.sleep(50);
  }

  /**
   * Retry failed integration
   */
  async retryIntegration(userId: string, type: IntegrationType): Promise<IntegrationConfig> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const integration = (user.integrations as Record<string, IntegrationConfig>)[type];
    if (!integration) {
      throw new UserError('Integration not found', UserErrorType.INTEGRATION_ERROR);
    }

    // Reset failure count and retry
    integration.failureCount = 0;
    integration.errorMessage = undefined;
    integration.errorCode = undefined;

    return this.syncIntegration(userId, { type, forceFullSync: true });
  }

  // ==================== Helper Methods ====================

  /**
   * Count active integrations
   */
  private countActiveIntegrations(user: UserDocument): number {
    let count = 0;
    for (const [, config] of Object.entries(user.integrations)) {
      if (config && config.status === IntegrationStatus.CONNECTED) {
        count++;
      }
    }
    return count;
  }

  /**
   * Get max integrations for subscription tier
   */
  private getMaxIntegrationsForTier(tier: SubscriptionTier): number {
    const tierConfig = this.config.subscriptionTiers[tier];
    return tierConfig?.maxIntegrations || 0;
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Create integration service instance
 */
export function createIntegrationService(userRepository: UserRepository, auditService: AuditService): IntegrationService {
  return new IntegrationService(userRepository, auditService);
}

export default {
  IntegrationService,
  createIntegrationService
};
