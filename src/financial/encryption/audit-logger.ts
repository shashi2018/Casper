/**
 * Casper Financial Data Encryption - Audit Logger
 * 
 * Comprehensive audit logging for all financial data operations including
 * encryption/decryption events, key usage, and data access patterns.
 * 
 * @module @casper/financial/encryption/audit-logger
 */

import {
  FinancialAuditLogEntry,
  FinancialFieldType,
  DataSensitivityLevel,
  KeyRotationEvent,
  PciDssRequirement
} from './types';
import { ComplianceFramework, AuditLogEntry } from '../../utils/encryption/types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Audit log storage interface
 */
export interface AuditLogStorage {
  /**
   * Store an audit log entry
   */
  storeLog(entry: FinancialAuditLogEntry): Promise<void>;
  
  /**
   * Query audit logs
   */
  queryLogs(filter: AuditLogQuery): Promise<FinancialAuditLogEntry[]>;
  
  /**
   * Get audit logs by user
   */
  getLogsByUser(userId: string, limit?: number): Promise<FinancialAuditLogEntry[]>;
  
  /**
   * Get audit logs by field type
   */
  getLogsByFieldType(fieldType: FinancialFieldType, limit?: number): Promise<FinancialAuditLogEntry[]>;
  
  /**
   * Get audit logs by operation
   */
  getLogsByOperation(operation: string, limit?: number): Promise<FinancialAuditLogEntry[]>;
}

/**
 * Audit log query parameters
 */
export interface AuditLogQuery {
  /** User ID filter */
  userId?: string;
  /** Field type filter */
  fieldType?: FinancialFieldType;
  /** Operation filter */
  operation?: string;
  /** Date range start */
  startDate?: Date;
  /** Date range end */
  endDate?: Date;
  /** Success filter */
  success?: boolean;
  /** Sensitivity level filter */
  sensitivityLevel?: DataSensitivityLevel;
  /** Compliance framework filter */
  complianceFramework?: ComplianceFramework;
  /** Limit results */
  limit?: number;
  /** Offset for pagination */
  offset?: number;
}

/**
 * In-memory audit log storage (for development/testing)
 */
class InMemoryAuditLogStorage implements AuditLogStorage {
  private logs: FinancialAuditLogEntry[] = [];
  private maxSize: number;

  constructor(maxSize: number = 10000) {
    this.maxSize = maxSize;
  }

  async storeLog(entry: FinancialAuditLogEntry): Promise<void> {
    if (this.logs.length >= this.maxSize) {
      this.logs.shift(); // Remove oldest entry
    }
    this.logs.push(entry);
  }

  async queryLogs(filter: AuditLogQuery): Promise<FinancialAuditLogEntry[]> {
    let results = [...this.logs];

    if (filter.userId) {
      results = results.filter(l => l.userId === filter.userId);
    }

    if (filter.fieldType) {
      results = results.filter(l => l.fieldType === filter.fieldType);
    }

    if (filter.operation) {
      results = results.filter(l => l.operation === filter.operation);
    }

    if (filter.startDate) {
      results = results.filter(l => new Date(l.timestamp) >= filter.startDate!);
    }

    if (filter.endDate) {
      results = results.filter(l => new Date(l.timestamp) <= filter.endDate!);
    }

    if (filter.success !== undefined) {
      results = results.filter(l => l.success === filter.success);
    }

    if (filter.sensitivityLevel) {
      results = results.filter(l => l.sensitivityLevel === filter.sensitivityLevel);
    }

    if (filter.complianceFramework) {
      results = results.filter(l => l.complianceFramework === filter.complianceFramework);
    }

    // Sort by timestamp descending
    results.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    // Apply pagination
    const offset = filter.offset || 0;
    const limit = filter.limit || 100;
    return results.slice(offset, offset + limit);
  }

  async getLogsByUser(userId: string, limit: number = 100): Promise<FinancialAuditLogEntry[]> {
    return this.queryLogs({ userId, limit });
  }

  async getLogsByFieldType(fieldType: FinancialFieldType, limit: number = 100): Promise<FinancialAuditLogEntry[]> {
    return this.queryLogs({ fieldType, limit });
  }

  async getLogsByOperation(operation: string, limit: number = 100): Promise<FinancialAuditLogEntry[]> {
    return this.queryLogs({ operation, limit });
  }
}

/**
 * Financial Audit Logger
 * 
 * Provides comprehensive audit logging for financial data operations with:
 * - Encryption/decryption event logging
 * - Key usage tracking
 * - Data access pattern analysis
 * - Tamper-evident log chain
 * - Compliance reporting support
 */
export class FinancialAuditLogger {
  private readonly storage: AuditLogStorage;
  private readonly logger = getLogger();
  private previousHash: string = '';

  /**
   * Create a new financial audit logger
   * 
   * @param storage - Audit log storage implementation (uses in-memory by default)
   */
  constructor(storage?: AuditLogStorage) {
    this.storage = storage || new InMemoryAuditLogStorage();
    this.logger.info('Financial audit logger created');
  }

  /**
   * Log an encryption operation
   * 
   * @param userId - User ID performing the operation
   * @param fieldType - Type of financial field
   * @param keyResourceId - KMS key resource ID used
   * @param success - Whether the operation succeeded
   * @param context - Additional context
   */
  async logEncryption(
    userId: string,
    fieldType: FinancialFieldType,
    keyResourceId: string,
    success: boolean,
    context?: Record<string, unknown>
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      fieldType,
      operation: 'encrypt',
      resourceId: keyResourceId,
      success,
      context
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a decryption operation
   * 
   * @param userId - User ID performing the operation
   * @param fieldType - Type of financial field
   * @param keyResourceId - KMS key resource ID used
   * @param success - Whether the operation succeeded
   * @param context - Additional context
   */
  async logDecryption(
    userId: string,
    fieldType: FinancialFieldType,
    keyResourceId: string,
    success: boolean,
    context?: Record<string, unknown>
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      fieldType,
      operation: 'decrypt',
      resourceId: keyResourceId,
      success,
      context
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a key rotation event
   * 
   * @param rotationEvent - Key rotation event
   * @param userId - User ID who initiated the rotation
   */
  async logKeyRotation(
    rotationEvent: KeyRotationEvent,
    userId: string = 'system'
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      operation: 'key_rotation',
      resourceId: rotationEvent.keyResourceId,
      success: rotationEvent.status === 'success',
      context: {
        oldVersion: rotationEvent.oldVersion,
        newVersion: rotationEvent.newVersion,
        affectedFieldCount: rotationEvent.affectedFieldCount,
        errorMessage: rotationEvent.errorMessage
      }
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a key access event
   * 
   * @param userId - User ID accessing the key
   * @param keyResourceId - KMS key resource ID accessed
   * @param purpose - Purpose of key access
   * @param success - Whether the access succeeded
   */
  async logKeyAccess(
    userId: string,
    keyResourceId: string,
    purpose: string,
    success: boolean
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      operation: 'key_access',
      resourceId: keyResourceId,
      success,
      context: { purpose }
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a data access event
   * 
   * @param userId - User ID accessing the data
   * @param fieldType - Type of financial field accessed
   * @param recordId - ID of the record accessed
   * @param success - Whether the access succeeded
   * @param context - Additional context
   */
  async logDataAccess(
    userId: string,
    fieldType: FinancialFieldType,
    recordId: string,
    success: boolean,
    context?: Record<string, unknown>
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      fieldType,
      operation: 'data_access',
      resourceId: recordId,
      success,
      context
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a compliance event
   * 
   * @param userId - User ID triggering compliance
   * @param requirement - PCI DSS requirement
   * @param success - Whether the compliance check passed
   * @param context - Additional context
   */
  async logComplianceEvent(
    userId: string,
    requirement: PciDssRequirement,
    success: boolean,
    context?: Record<string, unknown>
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      operation: 'compliance_check',
      resourceId: requirement,
      success,
      complianceFramework: ComplianceFramework.PCI_DSS,
      context: { requirement, ...context }
    });

    await this.storeAndLog(entry);
  }

  /**
   * Log a security event
   * 
   * @param userId - User ID involved in the security event
   * @param eventType - Type of security event
   * @param severity - Severity level
   * @param context - Additional context
   */
  async logSecurityEvent(
    userId: string,
    eventType: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    context?: Record<string, unknown>
  ): Promise<void> {
    const entry = await this.createAuditEntry({
      userId,
      operation: 'security_event',
      resourceId: eventType,
      success: severity !== 'critical',
      context: { eventType, severity, ...context }
    });

    await this.storeAndLog(entry);
  }

  /**
   * Query audit logs
   * 
   * @param query - Query parameters
   * @returns Array of matching audit log entries
   */
  async queryLogs(query: AuditLogQuery): Promise<FinancialAuditLogEntry[]> {
    return this.storage.queryLogs(query);
  }

  /**
   * Get audit logs by user
   * 
   * @param userId - User ID
   * @param limit - Maximum number of logs to return
   * @returns Array of audit log entries
   */
  async getLogsByUser(userId: string, limit?: number): Promise<FinancialAuditLogEntry[]> {
    return this.storage.getLogsByUser(userId, limit);
  }

  /**
   * Get audit logs by field type
   * 
   * @param fieldType - Financial field type
   * @param limit - Maximum number of logs to return
   * @returns Array of audit log entries
   */
  async getLogsByFieldType(fieldType: FinancialFieldType, limit?: number): Promise<FinancialAuditLogEntry[]> {
    return this.storage.getLogsByFieldType(fieldType, limit);
  }

  /**
   * Get audit logs by operation
   * 
   * @param operation - Operation type
   * @param limit - Maximum number of logs to return
   * @returns Array of audit log entries
   */
  async getLogsByOperation(operation: string, limit?: number): Promise<FinancialAuditLogEntry[]> {
    return this.storage.getLogsByOperation(operation, limit);
  }

  /**
   * Get access patterns for a user
   * 
   * @param userId - User ID
   * @returns Access pattern summary
   */
  async getAccessPatterns(userId: string): Promise<{
    totalAccesses: number;
    fieldTypesAccessed: Record<string, number>;
    operationsPerformed: Record<string, number>;
    lastAccessDate: Date | null;
  }> {
    const logs = await this.storage.getLogsByUser(userId, 1000);
    
    const fieldTypesAccessed: Record<string, number> = {};
    const operationsPerformed: Record<string, number> = {};
    let lastAccessDate: Date | null = null;

    for (const log of logs) {
      if (log.fieldType) {
        fieldTypesAccessed[log.fieldType] = (fieldTypesAccessed[log.fieldType] || 0) + 1;
      }
      operationsPerformed[log.operation] = (operationsPerformed[log.operation] || 0) + 1;
      
      const logDate = new Date(log.timestamp);
      if (!lastAccessDate || logDate > lastAccessDate) {
        lastAccessDate = logDate;
      }
    }

    return {
      totalAccesses: logs.length,
      fieldTypesAccessed,
      operationsPerformed,
      lastAccessDate
    };
  }

  /**
   * Verify audit log chain integrity
   * 
   * @param logs - Array of audit log entries to verify
   * @returns True if chain integrity is valid
   */
  verifyChainIntegrity(logs: FinancialAuditLogEntry[]): boolean {
    const sorted = [...logs].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].previousHash !== sorted[i - 1].hash) {
        this.logger.error('Audit log chain integrity check failed', {
          index: i,
          expected: sorted[i - 1].hash,
          actual: sorted[i].previousHash
        });
        return false;
      }
    }
    return true;
  }

  /**
   * Create an audit entry
   */
  private async createAuditEntry(params: {
    userId: string;
    fieldType?: FinancialFieldType;
    operation: string;
    resourceId: string;
    success: boolean;
    sensitivityLevel?: DataSensitivityLevel;
    complianceFramework?: ComplianceFramework;
    context?: Record<string, unknown>;
    sourceIp?: string;
    userAgent?: string;
    accessJustification?: string;
  }): Promise<FinancialAuditLogEntry> {
    const timestamp = new Date();
    const content = JSON.stringify({
      userId: params.userId,
      fieldType: params.fieldType,
      operation: params.operation,
      resourceId: params.resourceId,
      timestamp: timestamp.toISOString(),
      success: params.success
    });

    // Generate hash for chain integrity
    const cryptoModule = await import('crypto');
    const currentHash = cryptoModule.createHash('sha256').update(content).digest('hex');
    const chainHash = cryptoModule.createHash('sha256').update(`${this.previousHash}:${currentHash}`).digest('hex');

    const prevHash = this.previousHash;
    this.previousHash = chainHash;

    return {
      operation: params.operation as any,
      userId: params.userId,
      fieldType: params.fieldType,
      sensitivityLevel: params.sensitivityLevel,
      resourceId: params.resourceId,
      timestamp,
      success: params.success,
      durationMs: 0,
      hash: chainHash,
      previousHash: prevHash,
      operationContext: params.context,
      sourceIp: params.sourceIp,
      userAgent: params.userAgent,
      complianceFramework: params.complianceFramework,
      accessJustification: params.accessJustification
    };
  }

  /**
   * Store and log an audit entry
   */
  private async storeAndLog(entry: FinancialAuditLogEntry): Promise<void> {
    await this.storage.storeLog(entry);
    
    this.logger.info(`[AUDIT] ${entry.operation}`, {
      userId: entry.userId,
      fieldType: entry.fieldType,
      resourceId: entry.resourceId,
      success: entry.success,
      hash: entry.hash
    });
  }
}

/**
 * Factory function to create a financial audit logger
 * 
 * @param storage - Audit log storage implementation
 * @returns Financial audit logger instance
 */
export function createFinancialAuditLogger(storage?: AuditLogStorage): FinancialAuditLogger {
  return new FinancialAuditLogger(storage);
}

export default FinancialAuditLogger;
