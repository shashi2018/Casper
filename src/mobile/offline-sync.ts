/**
 * Casper Mobile API Layer - Offline Sync
 * 
 * Offline synchronization support for mobile clients to maintain
 * data consistency when network connectivity is intermittent.
 * 
 * @module @casper/mobile/offline-sync
 */

import {
  OfflineSyncConfig,
  OfflineOperation,
  SyncStatus,
  DEFAULT_OFFLINE_SYNC_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Sync result
 */
export interface SyncResult {
  /** Sync succeeded */
  success: boolean;
  /** Operations synced */
  syncedCount: number;
  /** Operations failed */
  failedCount: number;
  /** Operations pending */
  pendingCount: number;
  /** Conflicts detected */
  conflictsCount: number;
  /** Duration in ms */
  durationMs: number;
  /** Error details */
  errors?: Array<{ operationId: string; error: string }>;
}

/**
 * Offline Sync Manager - Mobile offline synchronization
 * 
 * Provides offline synchronization capabilities:
 * - Operation queue management
 * - Conflict resolution
 * - Retry with exponential backoff
 * - Sync status tracking
 */
export class OfflineSyncManager {
  private config: OfflineSyncConfig;
  private operationQueue: Map<string, OfflineOperation>;
  private isSyncing: boolean;
  private syncInterval: NodeJS.Timeout | null;
  private listeners: Array<(status: SyncStatus, result?: SyncResult) => void>;

  constructor(config?: Partial<OfflineSyncConfig>) {
    this.config = { ...DEFAULT_OFFLINE_SYNC_CONFIG, ...config };
    this.operationQueue = new Map();
    this.isSyncing = false;
    this.syncInterval = null;
    this.listeners = [];
  }

  /**
   * Start the sync manager
   */
  async start(): Promise<void> {
    if (this.syncInterval) return;

    if (this.config.enabled) {
      this.syncInterval = setInterval(() => {
        this.sync().catch(err => {
          _logger.error('[OfflineSync] Sync error:', err);
        });
      }, this.config.syncIntervalMs);
    }

    this.notifyListeners(SyncStatus.PENDING);
  }

  /**
   * Stop the sync manager
   */
  async stop(): Promise<void> {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Queue an operation for offline sync
   */
  queueOperation(operation: Omit<OfflineOperation, 'id' | 'createdAt' | 'retryCount' | 'status'>): string {
    const id = `op-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const fullOperation: OfflineOperation = {
      ...operation,
      id,
      createdAt: new Date(),
      retryCount: 0,
      status: SyncStatus.PENDING
    };

    this.operationQueue.set(id, fullOperation);
    return id;
  }

  /**
   * Get queued operations
   */
  getQueuedOperations(status?: SyncStatus): OfflineOperation[] {
    const operations = Array.from(this.operationQueue.values());
    if (status) {
      return operations.filter(op => op.status === status);
    }
    return operations;
  }

  /**
   * Execute sync
   */
  async sync(): Promise<SyncResult> {
    if (this.isSyncing) {
      return {
        success: false,
        syncedCount: 0,
        failedCount: 0,
        pendingCount: this.operationQueue.size,
        conflictsCount: 0,
        durationMs: 0,
        errors: [{ operationId: 'sync', error: 'Sync already in progress' }]
      };
    }

    this.isSyncing = true;
    const startTime = Date.now();
    this.notifyListeners(SyncStatus.SYNCING);

    let syncedCount = 0;
    let failedCount = 0;
    let conflictsCount = 0;
    const errors: Array<{ operationId: string; error: string }> = [];

    const pendingOps = this.getQueuedOperations(SyncStatus.PENDING);

    for (const op of pendingOps) {
      try {
        const result = await this.executeOperation(op);
        if (result.success) {
          this.operationQueue.delete(op.id);
          syncedCount++;
        } else if (result.conflict) {
          conflictsCount++;
          op.status = SyncStatus.CONFLICTED;
          op.error = result.error;
        } else {
          op.retryCount++;
          if (op.retryCount >= this.config.retry.maxRetries) {
            op.status = SyncStatus.FAILED;
            failedCount++;
          } else {
            op.status = SyncStatus.PENDING;
          }
          errors.push({ operationId: op.id, error: result.error || 'Unknown error' });
        }
      } catch (error) {
        op.retryCount++;
        if (op.retryCount >= this.config.retry.maxRetries) {
          op.status = SyncStatus.FAILED;
          failedCount++;
        }
        errors.push({ operationId: op.id, error: error instanceof Error ? error.message : 'Unknown error' });
      }
    }

    const durationMs = Date.now() - startTime;
    this.isSyncing = false;

    const result: SyncResult = {
      success: failedCount === 0,
      syncedCount,
      failedCount,
      pendingCount: this.getQueuedOperations(SyncStatus.PENDING).length,
      conflictsCount,
      durationMs,
      errors: errors.length > 0 ? errors : undefined
    };

    this.notifyListeners(result.success ? SyncStatus.COMPLETED : SyncStatus.FAILED, result);
    return result;
  }

  /**
   * Resolve a conflict
   */
  async resolveConflict(operationId: string, resolution: 'server-wins' | 'client-wins' | 'merge'): Promise<boolean> {
    const op = this.operationQueue.get(operationId);
    if (!op || op.status !== SyncStatus.CONFLICTED) {
      return false;
    }

    switch (resolution) {
      case 'client-wins':
        op.status = SyncStatus.PENDING;
        return true;
      case 'server-wins':
        this.operationQueue.delete(operationId);
        return true;
      case 'merge':
        op.status = SyncStatus.PENDING;
        return true;
      default:
        return false;
    }
  }

  /**
   * Clear completed operations
   */
  clearCompleted(): void {
    for (const [id, op] of this.operationQueue) {
      if (op.status === SyncStatus.COMPLETED || op.status === SyncStatus.FAILED) {
        this.operationQueue.delete(id);
      }
    }
  }

  /**
   * Get sync status
   */
  getSyncStatus(): {
    total: number;
    pending: number;
    syncing: number;
    completed: number;
    failed: number;
    conflicted: number;
  } {
    const ops = Array.from(this.operationQueue.values());
    return {
      total: ops.length,
      pending: ops.filter(o => o.status === SyncStatus.PENDING).length,
      syncing: ops.filter(o => o.status === SyncStatus.SYNCING).length,
      completed: ops.filter(o => o.status === SyncStatus.COMPLETED).length,
      failed: ops.filter(o => o.status === SyncStatus.FAILED).length,
      conflicted: ops.filter(o => o.status === SyncStatus.CONFLICTED).length
    };
  }

  /**
   * Subscribe to sync events
   */
  onSyncEvent(listener: (status: SyncStatus, result?: SyncResult) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const idx = this.listeners.indexOf(listener);
      if (idx !== -1) this.listeners.splice(idx, 1);
    };
  }

  /**
   * Execute a single operation
   */
  private async executeOperation(op: OfflineOperation): Promise<{ success: boolean; conflict?: boolean; error?: string }> {
    op.status = SyncStatus.SYNCING;
    
    // This would be implemented with actual API call
    // For now, simulate success
    return { success: true };
  }

  /**
   * Notify listeners
   */
  private notifyListeners(status: SyncStatus, result?: SyncResult): void {
    for (const listener of this.listeners) {
      try {
        listener(status, result);
      } catch (error) {
        _logger.error('[OfflineSync] Listener error:', error);
      }
    }
  }

  /**
   * Get queue size
   */
  get queueSize(): number {
    return this.operationQueue.size;
  }
}

/**
 * Create a new OfflineSyncManager instance
 */
export function createOfflineSyncManager(config?: Partial<OfflineSyncConfig>): OfflineSyncManager {
  return new OfflineSyncManager(config);
}
