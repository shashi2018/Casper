/**
 * Casper User Management System - Audit Logging Service
 * 
 * Provides tamper-proof audit logging for all user operations.
 * Implements hash chaining for tamper detection.
 * 
 * @module @casper/users/services/audit
 */

import * as crypto from 'crypto';
import { UserRepository } from '../database/repository';
import { 
  AuditLogEntry,
  AuditEventType,
  AuditSeverity,
  PaginationParams,
  PaginatedResponse,
  UserError,
  UserErrorType
} from '../types';
import { getUserManagementConfig, UserManagementConfig } from '../config';
import { getLogger } from '../../bot/utils/logger';

/**
 * Generate hash for an audit log entry
 */
export function generateAuditHash(entry: Omit<AuditLogEntry, 'hash' | 'previousHash'>): string {
  const content = JSON.stringify({
    userId: entry.userId,
    eventType: entry.eventType,
    severity: entry.severity,
    timestamp: entry.timestamp.toISOString(),
    description: entry.description,
    action: entry.action,
    result: entry.result
  });
  
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Generate chain hash linking to previous entry
 */
export function generateChainHash(currentHash: string, previousHash: string): string {
  const content = `${previousHash}:${currentHash}`;
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * Audit Service
 */
export class AuditService {
  private userRepository: UserRepository;
  private config: UserManagementConfig;
  private logger = getLogger();
  private lastHash: string | null = null;

  constructor(userRepository: UserRepository) {
    this.userRepository = userRepository;
    this.config = getUserManagementConfig();
  }

  /**
   * Log an audit event
   */
  async log(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'hash' | 'previousHash'>): Promise<AuditLogEntry> {
    if (!this.config.auditLog.enabled) {
      return {
        ...entry,
        id: '',
        timestamp: new Date(),
        hash: '',
        previousHash: ''
      } as AuditLogEntry;
    }

    const timestamp = new Date();
    const currentHash = generateAuditHash({ ...entry, timestamp, id: '' } as Omit<AuditLogEntry, 'hash' | 'previousHash'>);
    
    // Get previous hash for chain integrity
    let previousHash = this.lastHash || '';
    if (!previousHash && this.config.auditLog.tamperProtection) {
      previousHash = await this.getLatestHash();
    }
    
    const chainHash = this.config.auditLog.tamperProtection 
      ? generateChainHash(currentHash, previousHash)
      : currentHash;

    const auditEntry: Omit<AuditLogEntry, 'id'> = {
      ...entry,
      timestamp,
      hash: chainHash,
      previousHash
    };

    const savedEntry = await this.userRepository.createAuditLog(auditEntry);
    this.lastHash = savedEntry.hash;

    return savedEntry;
  }

  /**
   * Get the latest audit log hash for chain integrity
   */
  private async getLatestHash(): Promise<string> {
    try {
      const logs = await this.userRepository.getUserAuditLogs('system', {
        page: 1,
        limit: 1,
        sortBy: 'timestamp',
        sortOrder: 'desc'
      });

      if (logs.items.length > 0) {
        return logs.items[0].hash;
      }
    } catch (error) {
      // If no logs exist yet, return empty string
    }
    return '';
  }

  /**
   * Get audit logs for a user
   */
  async getUserLogs(userId: string, params: PaginationParams): Promise<PaginatedResponse<AuditLogEntry>> {
    return this.userRepository.getUserAuditLogs(userId, params);
  }

  /**
   * Verify audit log chain integrity
   */
  async verifyChainIntegrity(logs: AuditLogEntry[]): Promise<{ valid: boolean; brokenAtIndex?: number }> {
    if (!this.config.auditLog.tamperProtection) {
      return { valid: true };
    }

    for (let i = 1; i < logs.length; i++) {
      const currentHash = generateAuditHash({
        ...logs[i],
        id: ''
      } as Omit<AuditLogEntry, 'hash' | 'previousHash'>);
      
      const expectedChainHash = generateChainHash(currentHash, logs[i - 1].hash);
      
      if (logs[i].hash !== expectedChainHash) {
        return { valid: false, brokenAtIndex: i };
      }
    }

    return { valid: true };
  }

  /**
   * Get audit logs by event type
   */
  async getLogsByEventType(
    eventType: AuditEventType,
    params: PaginationParams
  ): Promise<PaginatedResponse<AuditLogEntry>> {
    // Implementation would query by eventType
    // For now, return empty
    return {
      items: [],
      total: 0,
      hasNext: false,
      hasPrev: false
    };
  }

  /**
   * Get security events
   */
  async getSecurityEvents(params: PaginationParams): Promise<PaginatedResponse<AuditLogEntry>> {
    // Implementation would filter for security-related events
    return {
      items: [],
      total: 0,
      hasNext: false,
      hasPrev: false
    };
  }
}

/**
 * Create audit service instance
 */
export function createAuditService(userRepository: UserRepository): AuditService {
  return new AuditService(userRepository);
}

export default {
  AuditService,
  createAuditService,
  generateAuditHash,
  generateChainHash
};
