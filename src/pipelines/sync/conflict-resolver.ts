/**
 * Casper Data Sync Pipeline - Conflict Resolver
 * 
 * Implements timestamp-based conflict resolution for concurrent updates.
 * Handles distributed locking mechanisms and uses Firestore transactions
 * for atomic operations.
 * 
 * @module @casper/pipelines/sync/conflict-resolver
 */

import { Firestore, Transaction, DocumentReference } from '@google-cloud/firestore';
import {
  ConflictResolutionStrategy,
  ConflictResolutionResult,
  LockEntry,
  SyncError,
  SyncErrorType
} from '../types';
import { getLogger } from '../../../bot/utils/logger';

// Shim for crypto when @types/node is not available
declare const require: (name: string) => any;
declare const process: { env: Record<string, string | undefined> };

/**
 * Generate a unique identifier
 */
function generateId(): string {
  try {
    const crypto = require('crypto');
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).substring(2)}`;
  }
}

/**
 * Lock configuration
 */
export interface LockConfig {
  /** Lock timeout in milliseconds */
  lockTimeoutMs: number;
  /** Lock acquisition retry attempts */
  maxLockRetries: number;
  /** Lock acquisition retry delay in milliseconds */
  lockRetryDelayMs: number;
}

/**
 * Default lock configuration
 */
const DEFAULT_LOCK_CONFIG: LockConfig = {
  lockTimeoutMs: 30000, // 30 seconds
  maxLockRetries: 3,
  lockRetryDelayMs: 1000
};

/**
 * Conflict Resolver
 * 
 * Handles conflict resolution for concurrent sync operations using
 * various strategies and distributed locking.
 */
export class ConflictResolver {
  private firestore: Firestore;
  private lockCollectionName: string;
  private lockConfig: LockConfig;
  
  constructor(
    firestore: Firestore,
    lockCollectionName: string = 'sync_locks',
    lockConfig?: Partial<LockConfig>
  ) {
    this.firestore = firestore;
    this.lockCollectionName = lockCollectionName;
    this.lockConfig = { ...DEFAULT_LOCK_CONFIG, ...lockConfig };
  }
  
  /**
   * Resolve a conflict between local and remote data
   * 
   * @param localData - Local data with metadata
   * @param remoteData - Remote data with metadata
   * @param strategy - Resolution strategy to use
   * @returns Resolution result
   */
  resolveConflict(
    localData: Record<string, unknown> & { updatedAt?: Date | string },
    remoteData: Record<string, unknown> & { updatedAt?: Date | string },
    strategy: ConflictResolutionStrategy = ConflictResolutionStrategy.LAST_WRITE_WINS
  ): ConflictResolutionResult {
    const resolvedAt = new Date();
    
    switch (strategy) {
      case ConflictResolutionStrategy.LAST_WRITE_WINS:
        return this.resolveLastWriteWins(localData, remoteData, resolvedAt);
      
      case ConflictResolutionStrategy.SERVER_WINS:
        return this.resolveServerWins(remoteData, resolvedAt);
      
      case ConflictResolutionStrategy.CLIENT_WINS:
        return this.resolveClientWins(localData, resolvedAt);
      
      case ConflictResolutionStrategy.MERGE:
        return this.resolveMerge(localData, remoteData, resolvedAt);
      
      case ConflictResolutionStrategy.MANUAL:
        return this.resolveManual(localData, remoteData, resolvedAt);
      
      default:
        return this.resolveLastWriteWins(localData, remoteData, resolvedAt);
    }
  }
  
  /**
   * Last write wins resolution based on updatedAt timestamp
   */
  private resolveLastWriteWins(
    localData: Record<string, unknown> & { updatedAt?: Date | string },
    remoteData: Record<string, unknown> & { updatedAt?: Date | string },
    resolvedAt: Date
  ): ConflictResolutionResult {
    const localTime = this.getTimestamp(localData.updatedAt);
    const remoteTime = this.getTimestamp(remoteData.updatedAt);
    
    if (!localTime && !remoteTime) {
      // No timestamps, default to remote
      return {
        resolved: true,
        strategy: ConflictResolutionStrategy.LAST_WRITE_WINS,
        winner: 'remote',
        resolvedData: remoteData,
        resolvedAt,
        notes: 'No timestamps available, defaulting to remote data'
      };
    }
    
    if (remoteTime >= localTime) {
      return {
        resolved: true,
        strategy: ConflictResolutionStrategy.LAST_WRITE_WINS,
        winner: 'remote',
        resolvedData: remoteData,
        resolvedAt
      };
    }
    
    return {
      resolved: true,
      strategy: ConflictResolutionStrategy.LAST_WRITE_WINS,
      winner: 'local',
      resolvedData: localData,
      resolvedAt
    };
  }
  
  /**
   * Server wins resolution - always prefer remote data
   */
  private resolveServerWins(
    remoteData: Record<string, unknown>,
    resolvedAt: Date
  ): ConflictResolutionResult {
    return {
      resolved: true,
      strategy: ConflictResolutionStrategy.SERVER_WINS,
      winner: 'remote',
      resolvedData: remoteData,
      resolvedAt
    };
  }
  
  /**
   * Client wins resolution - always prefer local data
   */
  private resolveClientWins(
    localData: Record<string, unknown>,
    resolvedAt: Date
  ): ConflictResolutionResult {
    return {
      resolved: true,
      strategy: ConflictResolutionStrategy.CLIENT_WINS,
      winner: 'local',
      resolvedData: localData,
      resolvedAt
    };
  }
  
  /**
   * Merge resolution - combine data from both sources
   */
  private resolveMerge(
    localData: Record<string, unknown> & { updatedAt?: Date | string },
    remoteData: Record<string, unknown> & { updatedAt?: Date | string },
    resolvedAt: Date
  ): ConflictResolutionResult {
    const mergedData: Record<string, unknown> = { ...remoteData };
    
    // Merge local data, preferring newer values for conflicts
    for (const [key, localValue] of Object.entries(localData)) {
      if (key === 'updatedAt') continue;
      
      const remoteValue = remoteData[key];
      
      if (remoteValue === undefined || remoteValue === null) {
        // Remote doesn't have this key, use local
        mergedData[key] = localValue;
      } else if (localValue !== remoteValue) {
        // Conflict - use timestamp to decide
        const localTime = this.getTimestamp(localData.updatedAt);
        const remoteTime = this.getTimestamp(remoteData.updatedAt);
        
        if (localTime && remoteTime && localTime > remoteTime) {
          mergedData[key] = localValue;
        }
        // Otherwise keep remote value
      }
    }
    
    mergedData.updatedAt = resolvedAt.toISOString();
    
    return {
      resolved: true,
      strategy: ConflictResolutionStrategy.MERGE,
      winner: 'merged',
      resolvedData: mergedData,
      resolvedAt
    };
  }
  
  /**
   * Manual resolution - return both datasets for manual handling
   */
  private resolveManual(
    localData: Record<string, unknown>,
    remoteData: Record<string, unknown>,
    resolvedAt: Date
  ): ConflictResolutionResult {
    return {
      resolved: false,
      strategy: ConflictResolutionStrategy.MANUAL,
      winner: 'remote',
      resolvedData: {
        _conflict: true,
        localData,
        remoteData,
        conflictDetectedAt: resolvedAt.toISOString()
      },
      resolvedAt,
      notes: 'Manual resolution required - both datasets included'
    };
  }
  
  /**
   * Get timestamp from various formats
   */
  private getTimestamp(value: Date | string | undefined): number {
    if (!value) return 0;
    if (value instanceof Date) return value.getTime();
    return new Date(value).getTime();
  }
  
  /**
   * Acquire a distributed lock for a resource
   * 
   * @param resource - Resource identifier to lock
   * @param userId - User ID
   * @param owner - Lock owner (job ID or process ID)
   * @returns Lock entry if acquired, null otherwise
   */
  async acquireLock(
    resource: string,
    userId: string,
    owner: string
  ): Promise<LockEntry | null> {
    const lockId = generateId();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.lockConfig.lockTimeoutMs);
    
    const lockEntry: LockEntry = {
      lockId,
      resource,
      userId,
      owner,
      acquiredAt: now,
      expiresAt,
      isValid: true
    };
    
    // Try to acquire lock with retries
    for (let attempt = 0; attempt < this.lockConfig.maxLockRetries; attempt++) {
      try {
        const acquired = await this.tryAcquireLock(lockEntry);
        if (acquired) {
          getLogger().info('Lock acquired', {
            lockId,
            resource,
            owner,
            attempt: attempt + 1
          });
          return lockEntry;
        }
        
        // Wait before retry
        await new Promise(resolve => setTimeout(resolve, this.lockConfig.lockRetryDelayMs));
      } catch (error) {
        getLogger().warn('Failed to acquire lock', {
          lockId,
          resource,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
    
    return null;
  }
  
  /**
   * Try to acquire a lock using Firestore transaction
   */
  private async tryAcquireLock(lockEntry: LockEntry): Promise<boolean> {
    const lockRef = this.firestore
      .collection(this.lockCollectionName)
      .doc(lockEntry.resource);
    
    try {
      const result = await this.firestore.runTransaction<boolean>(async (transaction: Transaction) => {
        const lockDoc = await transaction.get(lockRef);
        
        if (!lockDoc.exists) {
          // No existing lock, create new one
          transaction.set(lockRef, this.serializeLockEntry(lockEntry));
          return true;
        }
        
        const existingLock = this.deserializeLockEntry(lockDoc.data() as Record<string, unknown>);
        
        // Check if existing lock is expired
        if (existingLock.expiresAt < new Date()) {
          // Lock is expired, overwrite it
          transaction.set(lockRef, this.serializeLockEntry(lockEntry));
          return true;
        }
        
        // Lock is still valid
        return false;
      });
      
      return result;
    } catch (error) {
      getLogger().error('Transaction failed during lock acquisition', error as Error);
      return false;
    }
  }
  
  /**
   * Release a distributed lock
   */
  async releaseLock(lockId: string, resource: string): Promise<void> {
    const lockRef = this.firestore
      .collection(this.lockCollectionName)
      .doc(resource);
    
    await this.firestore.runTransaction(async (transaction: Transaction) => {
      const lockDoc = await transaction.get(lockRef);
      
      if (lockDoc.exists) {
        const existingLock = this.deserializeLockEntry(lockDoc.data() as Record<string, unknown>);
        
        if (existingLock.lockId === lockId) {
          transaction.delete(lockRef);
        }
      }
    });
    
    getLogger().debug('Lock released', { lockId, resource });
  }
  
  /**
   * Extend a lock's expiration time
   */
  async extendLock(lockId: string, resource: string, additionalMs: number): Promise<boolean> {
    const lockRef = this.firestore
      .collection(this.lockCollectionName)
      .doc(resource);
    
    try {
      const result = await this.firestore.runTransaction<boolean>(async (transaction: Transaction) => {
        const lockDoc = await transaction.get(lockRef);
        
        if (!lockDoc.exists) {
          return false;
        }
        
        const existingLock = this.deserializeLockEntry(lockDoc.data() as Record<string, unknown>);
        
        if (existingLock.lockId !== lockId) {
          return false;
        }
        
        const newExpiresAt = new Date(Date.now() + additionalMs);
        transaction.update(lockRef, {
          expiresAt: newExpiresAt.toISOString(),
          isValid: true
        });
        
        return true;
      });
      
      return result;
    } catch (error) {
      getLogger().error('Failed to extend lock', error as Error);
      return false;
    }
  }
  
  /**
   * Clean up expired locks
   */
  async cleanupExpiredLocks(): Promise<number> {
    const now = new Date().toISOString();
    
    const snapshot = await this.firestore
      .collection(this.lockCollectionName)
      .where('expiresAt', '<', now)
      .get();
    
    const batch = this.firestore.batch();
    snapshot.docs.forEach((doc: { ref: { delete: () => Promise<void> } }) => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    getLogger().info('Cleaned up expired locks', { count: snapshot.size });
    
    return snapshot.size;
  }
  
  /**
   * Serialize lock entry for Firestore storage
   */
  private serializeLockEntry(entry: LockEntry): Record<string, unknown> {
    return {
      lockId: entry.lockId,
      resource: entry.resource,
      userId: entry.userId,
      owner: entry.owner,
      acquiredAt: entry.acquiredAt.toISOString(),
      expiresAt: entry.expiresAt.toISOString(),
      isValid: entry.isValid
    };
  }
  
  /**
   * Deserialize lock entry from Firestore data
   */
  private deserializeLockEntry(data: Record<string, unknown>): LockEntry {
    return {
      ...data,
      acquiredAt: new Date(data.acquiredAt as string),
      expiresAt: new Date(data.expiresAt as string)
    } as LockEntry;
  }
}

/**
 * Create a conflict resolver instance
 */
export function createConflictResolver(
  firestore: Firestore,
  lockCollectionName?: string,
  lockConfig?: Partial<LockConfig>
): ConflictResolver {
  return new ConflictResolver(firestore, lockCollectionName, lockConfig);
}
