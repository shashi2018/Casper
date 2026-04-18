/**
 * Casper User Management System - GDPR Compliance Service
 * 
 * Handles data export, right to deletion, data portability,
 * and consent management for GDPR compliance.
 * 
 * @module @casper/users/services/gdpr
 */

import * as crypto from 'crypto';
import { UserRepository } from '../database/repository';
import { 
  UserDocument,
  UserDataExportRequest,
  DataExportRequest,
  DataExportFormat,
  DataExportStatus,
  AccountDeletionRequest,
  UserError,
  UserErrorType,
  AuditEventType,
  AuditSeverity,
  UserConsent,
  ConsentType,
  ConsentStatus,
  ConsentRequest,
  PaginationParams,
  PaginatedResponse
} from '../types';
import { getUserManagementConfig, UserManagementConfig } from '../config';
import { AuditService } from './audit';
import { getLogger, logInfo, logError, logDebug } from '../../bot/utils/logger';

/**
 * Exported data package
 */
export interface ExportedDataPackage {
  /** Export request ID */
  exportId: string;
  /** Download URL (signed) */
  downloadUrl: string;
  /** File size in bytes */
  fileSizeBytes: number;
  /** Expiry timestamp */
  expiresAt: Date;
  /** Format */
  format: DataExportFormat;
}

/**
 * GDPR Service
 */
export class GdprService {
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
   * Request data export
   */
  async requestDataExport(userId: string, request: UserDataExportRequest): Promise<DataExportRequest> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Check export limits
    const userExports = await this.userRepository.getUserDataExports(userId, {
      page: 1,
      limit: 100,
      sortBy: 'requestedAt',
      sortOrder: 'desc'
    });

    const recentExports = userExports.items.filter(
      e => e.status === DataExportStatus.PENDING || e.status === DataExportStatus.IN_PROGRESS
    );

    if (recentExports.length >= 3) {
      throw new UserError('Too many pending exports', UserErrorType.EXPORT_ERROR);
    }

    // Create export request
    const exportRequest: Omit<DataExportRequest, 'id' | 'userId'> = {
      format: request.format,
      status: DataExportStatus.PENDING,
      requestedAt: new Date(),
      dataCategories: request.dataCategories
    };

    const createdExport = await this.userRepository.createDataExport(userId, exportRequest);

    // Log export request
    await this.auditService.log({
      userId,
      eventType: AuditEventType.DATA_EXPORT_REQUESTED,
      severity: AuditSeverity.INFO,
      description: `Data export requested in ${request.format} format`,
      action: 'data_export_request',
      result: 'success',
      metadata: { format: request.format, categories: request.dataCategories }
    });

    // Process export asynchronously
    this.processDataExport(userId, createdExport.id).catch(error => {
      logError('Data export processing failed', error, { type: 'unknown', message: 'Data export processing failed', context: { userId, exportId: createdExport.id } });
    });

    return createdExport;
  }

  /**
   * Process data export
   */
  private async processDataExport(userId: string, exportId: string): Promise<void> {
    try {
      // Update status to in progress
      await this.userRepository.updateDataExport(userId, exportId, {
        status: DataExportStatus.IN_PROGRESS
      });

      // Collect user data
      const userData = await this.collectUserData(userId);

      // Generate export file
      const exportData = this.generateExportData(userData);

      // In production, upload to Cloud Storage and generate signed URL
      const downloadUrl = `https://storage.googleapis.com/casper-exports/${userId}/${exportId}.json`;
      const fileSizeBytes = (Buffer as any).byteLength(JSON.stringify(exportData));
      const expiresAt = new Date(Date.now() + this.config.gdpr.exportUrlExpiryHours * 60 * 60 * 1000);

      // Update export request
      await this.userRepository.updateDataExport(userId, exportId, {
        status: DataExportStatus.COMPLETED,
        completedAt: new Date(),
        expiresAt,
        downloadUrl,
        fileSizeBytes
      });

      // Log export completion
      await this.auditService.log({
        userId,
        eventType: AuditEventType.DATA_EXPORT_COMPLETED,
        severity: AuditSeverity.INFO,
        description: 'Data export completed',
        action: 'data_export_complete',
        result: 'success',
        metadata: { exportId, fileSizeBytes }
      });
    } catch (error) {
      await this.userRepository.updateDataExport(userId, exportId, {
        status: DataExportStatus.FAILED,
        errorMessage: error instanceof Error ? error.message : 'Export failed'
      });

      logError('Data export failed', error, { type: 'unknown', message: 'Data export failed', context: { userId, exportId } });
    }
  }

  /**
   * Collect all user data for export
   */
  private async collectUserData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Get audit logs
    const auditLogs = await this.userRepository.getUserAuditLogs(userId, {
      page: 1,
      limit: 1000,
      sortBy: 'timestamp',
      sortOrder: 'desc'
    });

    // Get data exports
    const dataExports = await this.userRepository.getUserDataExports(userId, {
      page: 1,
      limit: 100,
      sortBy: 'requestedAt',
      sortOrder: 'desc'
    });

    return {
      user: this.sanitizeUserForExport(user),
      auditLogs: auditLogs.items,
      dataExports: dataExports.items,
      exportMetadata: {
        exportedAt: new Date().toISOString(),
        exportVersion: '1.0',
        gdprCompliant: true
      }
    };
  }

  /**
   * Sanitize user data for export (remove sensitive fields)
   */
  private sanitizeUserForExport(user: UserDocument): Record<string, unknown> {
    const { passwordHash, passwordSalt, emailVerificationToken, passwordResetToken, ...safeUser } = user;
    return safeUser;
  }

  /**
   * Generate export data in requested format
   */
  private generateExportData(userData: Record<string, unknown>): Record<string, unknown> | string {
    // For JSON format, return as-is
    // For CSV format, would convert to CSV
    // For PDF format, would generate PDF
    return userData;
  }

  /**
   * Get export status
   */
  async getExportStatus(userId: string, exportId: string): Promise<DataExportRequest | null> {
    return this.userRepository.getDataExport(userId, exportId);
  }

  /**
   * Get all exports for user
   */
  async getUserExports(userId: string, params: PaginationParams): Promise<PaginatedResponse<DataExportRequest>> {
    return this.userRepository.getUserDataExports(userId, params);
  }

  /**
   * Request account deletion
   */
  async requestAccountDeletion(userId: string, request: AccountDeletionRequest): Promise<void> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    // Log deletion request
    await this.auditService.log({
      userId,
      eventType: AuditEventType.ACCOUNT_DELETION_REQUESTED,
      severity: AuditSeverity.CRITICAL,
      description: 'Account deletion requested',
      action: 'account_deletion_request',
      result: 'success',
      metadata: { reason: request.reason, immediate: request.immediate }
    });

    if (request.immediate) {
      // Schedule immediate deletion (after grace period)
      const deletionDate = new Date(Date.now() + this.config.gdpr.deletionGracePeriodDays * 24 * 60 * 60 * 1000);
      
      await this.userRepository.updateUser(userId, {
        deletionRequestedAt: new Date(),
        deletionScheduledAt: deletionDate
      });
    } else {
      // Standard deletion request
      await this.userRepository.updateUser(userId, {
        deletionRequestedAt: new Date()
      });
    }
  }

  /**
   * Execute account deletion (hard delete)
   */
  async executeAccountDeletion(userId: string): Promise<void> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      return; // User already deleted
    }

    // Log deletion
    await this.auditService.log({
      userId,
      eventType: AuditEventType.ACCOUNT_DELETED,
      severity: AuditSeverity.CRITICAL,
      description: 'Account permanently deleted',
      action: 'account_deletion',
      result: 'success'
    });

    // Hard delete user and all associated data
    await this.userRepository.hardDeleteUser(userId);
  }

  /**
   * Process pending deletions
   */
  async processPendingDeletions(): Promise<number> {
    // In production, query for users with deletionScheduledAt in the past
    // and execute deletion for each
    logDebug('Processing pending deletions');
    return 0;
  }

  // ==================== Consent Management ====================

  /**
   * Update user consents
   */
  async updateConsents(userId: string, consents: ConsentRequest[]): Promise<UserConsent[]> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const updatedConsents = [...user.consents];
    const now = new Date();

    for (const consentRequest of consents) {
      const existingIndex = updatedConsents.findIndex(c => c.type === consentRequest.type);
      
      const consentRecord: UserConsent = {
        type: consentRequest.type,
        status: consentRequest.granted ? ConsentStatus.GRANTED : ConsentStatus.WITHDRAWN,
        grantedAt: consentRequest.granted ? now : undefined,
        withdrawnAt: !consentRequest.granted ? now : undefined,
        version: consentRequest.version
      };

      if (existingIndex >= 0) {
        updatedConsents[existingIndex] = consentRecord;
      } else {
        updatedConsents.push(consentRecord);
      }

      // Log consent change
      await this.auditService.log({
        userId,
        eventType: consentRequest.granted ? AuditEventType.CONSENT_GIVEN : AuditEventType.CONSENT_WITHDRAWN,
        severity: consentRequest.granted ? AuditSeverity.INFO : AuditSeverity.WARNING,
        description: `Consent ${consentRequest.type} ${consentRequest.granted ? 'given' : 'withdrawn'}`,
        action: consentRequest.granted ? 'consent_given' : 'consent_withdrawn',
        result: 'success',
        metadata: { type: consentRequest.type, version: consentRequest.version }
      });
    }

    await this.userRepository.updateUser(userId, { consents: updatedConsents });

    return updatedConsents;
  }

  /**
   * Get user consents
   */
  async getConsents(userId: string): Promise<UserConsent[]> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    return user.consents;
  }

  /**
   * Check if user has given consent
   */
  async hasConsent(userId: string, consentType: ConsentType): Promise<boolean> {
    const consents = await this.getConsents(userId);
    const consent = consents.find(c => c.type === consentType);
    
    return consent?.status === ConsentStatus.GRANTED;
  }

  /**
   * Withdraw all consents
   */
  async withdrawAllConsents(userId: string): Promise<void> {
    const user = await this.userRepository.getUserById(userId);
    if (!user) {
      throw new UserError('User not found', UserErrorType.USER_NOT_FOUND);
    }

    const updatedConsents = user.consents.map(c => ({
      ...c,
      status: ConsentStatus.WITHDRAWN,
      withdrawnAt: new Date()
    }));

    await this.userRepository.updateUser(userId, { consents: updatedConsents });

    // Log consent withdrawal
    await this.auditService.log({
      userId,
      eventType: AuditEventType.CONSENT_WITHDRAWN,
      severity: AuditSeverity.WARNING,
      description: 'All consents withdrawn',
      action: 'consent_withdraw_all',
      result: 'success'
    });
  }

  /**
   * Get consent version
   */
  getCurrentConsentVersion(): string {
    return this.config.gdpr.consentVersion;
  }
}

/**
 * Create GDPR service instance
 */
export function createGdprService(userRepository: UserRepository, auditService: AuditService): GdprService {
  return new GdprService(userRepository, auditService);
}

export default {
  GdprService,
  createGdprService
};
