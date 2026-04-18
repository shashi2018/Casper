/**
 * Casper Data Sync Pipeline - Sync Status Tracker
 * 
 * Tracks the status of sync operations in real-time, providing
 * visibility into sync progress, history, and current state.
 * 
 * @module @casper/pipelines/monitoring/sync-status-tracker
 */

import { Firestore } from '@google-cloud/firestore';
import { SyncJobState, SyncJobStatus, SyncJobConfig } from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Sync status snapshot for history tracking
 */
export interface SyncStatusSnapshot {
  /** Job ID */
  jobId: string;
  /** Status at time of snapshot */
  status: SyncJobStatus;
  /** Items processed at time of snapshot */
  itemsProcessed: number;
  /** Items synced at time of snapshot */
  itemsSynced: number;
  /** Items failed at time of snapshot */
  itemsFailed: number;
  /** Snapshot timestamp */
  timestamp: Date;
}

/**
 * Sync Status Tracker
 * 
 * Tracks sync job status in real-time:
 * - Current job state
 * - Status history
 * - Progress tracking
 * - User sync status
 */
export class SyncStatusTracker {
  private firestore: Firestore;
  private statusCollectionName: string;
  private historyCollectionName: string;
  
  constructor(
    firestore: Firestore,
    statusCollectionName: string = 'sync_status',
    historyCollectionName: string = 'sync_status_history'
  ) {
    this.firestore = firestore;
    this.statusCollectionName = statusCollectionName;
    this.historyCollectionName = historyCollectionName;
  }
  
  /**
   * Update sync job status
   */
  async updateStatus(jobId: string, state: SyncJobState): Promise<void> {
    const docRef = this.firestore
      .collection(this.statusCollectionName)
      .doc(jobId);
    
    await docRef.set({
      jobId,
      status: state.status,
      itemsProcessed: state.itemsProcessed,
      itemsSynced: state.itemsSynced,
      itemsFailed: state.itemsFailed,
      lastSyncAt: state.lastSyncAt?.toISOString() || null,
      nextSyncAt: state.nextSyncAt?.toISOString() || null,
      startedAt: state.startedAt?.toISOString() || null,
      completedAt: state.completedAt?.toISOString() || null,
      durationMs: state.durationMs,
      errors: state.errors.map(e => ({
        ...e,
        timestamp: e.timestamp.toISOString()
      })),
      updatedAt: new Date().toISOString()
    }, { merge: true });
    
    // Record status snapshot in history
    await this.recordStatusSnapshot({
      jobId,
      status: state.status,
      itemsProcessed: state.itemsProcessed,
      itemsSynced: state.itemsSynced,
      itemsFailed: state.itemsFailed,
      timestamp: new Date()
    });
  }
  
  /**
   * Record a status snapshot in history
   */
  private async recordStatusSnapshot(snapshot: SyncStatusSnapshot): Promise<void> {
    const docRef = this.firestore
      .collection(this.historyCollectionName)
      .doc();
    
    await docRef.set({
      ...snapshot,
      timestamp: snapshot.timestamp.toISOString()
    });
  }
  
  /**
   * Get current status of a sync job
   */
  async getJobStatus(jobId: string): Promise<SyncJobState | null> {
    const docRef = this.firestore
      .collection(this.statusCollectionName)
      .doc(jobId);
    
    const doc = await docRef.get();
    
    if (!doc.exists) {
      return null;
    }
    
    const data = doc.data();
    
    return {
      config: {} as SyncJobConfig, // Would need to fetch from separate location
      status: data?.status as SyncJobStatus,
      itemsProcessed: data?.itemsProcessed || 0,
      itemsSynced: data?.itemsSynced || 0,
      itemsFailed: data?.itemsFailed || 0,
      lastSyncAt: data?.lastSyncAt ? new Date(data.lastSyncAt) : undefined,
      nextSyncAt: data?.nextSyncAt ? new Date(data.nextSyncAt) : undefined,
      startedAt: data?.startedAt ? new Date(data.startedAt) : undefined,
      completedAt: data?.completedAt ? new Date(data.completedAt) : undefined,
      durationMs: data?.durationMs,
      errors: (data?.errors || []).map((e: Record<string, unknown>) => ({
        ...e,
        timestamp: new Date(e.timestamp as string)
      }))
    };
  }
  
  /**
   * Get all active sync jobs
   */
  async getActiveJobs(): Promise<SyncJobState[]> {
    const snapshot = await this.firestore
      .collection(this.statusCollectionName)
      .where('status', 'in', ['running', 'pending', 'retrying'])
      .get();
    
    return snapshot.docs.map((doc: { data: () => Record<string, unknown> }) => {
      const data = doc.data();
      return {
        config: {} as SyncJobConfig,
        status: data?.status as SyncJobStatus,
        itemsProcessed: data?.itemsProcessed || 0,
        itemsSynced: data?.itemsSynced || 0,
        itemsFailed: data?.itemsFailed || 0,
        errors: []
      };
    });
  }
  
  /**
   * Get sync status for a user
   */
  async getUserSyncStatus(userId: string, serviceType: string): Promise<SyncJobState | null> {
    const snapshot = await this.firestore
      .collection(this.statusCollectionName)
      .where('config.userId', '==', userId)
      .where('config.serviceType', '==', serviceType)
      .orderBy('updatedAt', 'desc')
      .limit(1)
      .get();
    
    if (snapshot.empty) {
      return null;
    }
    
    const data = snapshot.docs[0].data();
    
    return {
      config: {} as SyncJobConfig,
      status: data?.status as SyncJobStatus,
      itemsProcessed: data?.itemsProcessed || 0,
      itemsSynced: data?.itemsSynced || 0,
      itemsFailed: data?.itemsFailed || 0,
      lastSyncAt: data?.lastSyncAt ? new Date(data.lastSyncAt) : undefined,
      errors: []
    };
  }
  
  /**
   * Get status history for a job
   */
  async getStatusHistory(jobId: string, limit: number = 100): Promise<SyncStatusSnapshot[]> {
    const snapshot = await this.firestore
      .collection(this.historyCollectionName)
      .where('jobId', '==', jobId)
      .orderBy('timestamp', 'desc')
      .limit(limit)
      .get();
    
    return snapshot.docs.map((doc: { data: () => Record<string, unknown> }) => {
      const data = doc.data() as { jobId: string; status: SyncJobStatus; itemsProcessed: number; itemsSynced: number; itemsFailed: number; timestamp: string };
      return {
        jobId: data.jobId,
        status: data.status as SyncJobStatus,
        itemsProcessed: data.itemsProcessed,
        itemsSynced: data.itemsSynced,
        itemsFailed: data.itemsFailed,
        timestamp: new Date(data.timestamp)
      };
    });
  }
  
  /**
   * Clean up old status history
   */
  async cleanupOlderThan(retentionDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    
    const snapshot = await this.firestore
      .collection(this.historyCollectionName)
      .where('timestamp', '<', cutoffDate.toISOString())
      .get();
    
    const batch = this.firestore.batch();
    snapshot.docs.forEach((doc: { ref: { delete: () => Promise<void> } }) => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    getLogger().info('Cleaned up old status history', { count: snapshot.size, retentionDays });
    
    return snapshot.size;
  }
}

/**
 * Create a sync status tracker instance
 */
export function createSyncStatusTracker(
  firestore: Firestore,
  statusCollectionName?: string,
  historyCollectionName?: string
): SyncStatusTracker {
  return new SyncStatusTracker(firestore, statusCollectionName, historyCollectionName);
}
