/**
 * Casper Data Sync Pipeline - Metrics Collector
 * 
 * Collects and aggregates performance metrics for sync pipeline operations.
 * Tracks sync durations, success rates, error rates, and resource utilization.
 * 
 * @module @casper/pipelines/monitoring/metrics-collector
 */

import { Firestore } from '@google-cloud/firestore';
import { SyncMetrics, SyncJobStatus, SyncError } from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Metrics sample for tracking
 */
interface MetricsSample {
  /** Sample timestamp */
  timestamp: Date;
  /** Sync duration in milliseconds */
  durationMs: number;
  /** Whether sync was successful */
  success: boolean;
  /** Number of items synced */
  itemsSynced: number;
  /** Number of items failed */
  itemsFailed: number;
  /** Service type */
  serviceType: string;
  /** Job type */
  jobType: string;
}

/**
 * Metrics Collector
 * 
 * Collects and aggregates metrics for:
 * - Sync operation durations
 * - Success/failure rates
 * - Item processing statistics
 * - Error tracking
 */
export class MetricsCollector {
  private firestore: Firestore;
  private metricsCollectionName: string;
  private samples: MetricsSample[];
  private maxSamplesInMemory: number;
  
  constructor(
    firestore: Firestore,
    metricsCollectionName: string = 'sync_metrics',
    maxSamplesInMemory: number = 1000
  ) {
    this.firestore = firestore;
    this.metricsCollectionName = metricsCollectionName;
    this.samples = [];
    this.maxSamplesInMemory = maxSamplesInMemory;
  }
  
  /**
   * Record a sync operation completion
   */
  async recordSyncCompletion(
    serviceType: string,
    jobType: string,
    durationMs: number,
    itemsSynced: number,
    itemsFailed: number,
    errors: SyncError[]
  ): Promise<void> {
    const sample: MetricsSample = {
      timestamp: new Date(),
      durationMs,
      success: itemsFailed === 0,
      itemsSynced,
      itemsFailed,
      serviceType,
      jobType
    };
    
    this.samples.push(sample);
    
    // Flush if buffer is full
    if (this.samples.length >= this.maxSamplesInMemory) {
      await this.flushSamples();
    }
    
    // Record errors
    for (const error of errors) {
      await this.recordError(error);
    }
  }
  
  /**
   * Record an error occurrence
   */
  async recordError(error: SyncError): Promise<void> {
    const docRef = this.firestore
      .collection('sync_errors')
      .doc(error.errorId);
    
    await docRef.set({
      ...error,
      timestamp: error.timestamp.toISOString()
    });
  }
  
  /**
   * Flush samples to Firestore
   */
  async flushSamples(): Promise<void> {
    if (this.samples.length === 0) return;
    
    const batch = this.firestore.batch();
    
    for (const sample of this.samples) {
      const docRef = this.firestore
        .collection(this.metricsCollectionName)
        .doc();
      
      batch.set(docRef, {
        ...sample,
        timestamp: sample.timestamp.toISOString()
      });
    }
    
    await batch.commit();
    
    getLogger().info('Flushed metrics samples to Firestore', {
      count: this.samples.length
    });
    
    this.samples = [];
  }
  
  /**
   * Get current metrics summary
   */
  async getMetrics(): Promise<SyncMetrics> {
    // Calculate from in-memory samples
    const successfulSyncs = this.samples.filter(s => s.success).length;
    const failedSyncs = this.samples.filter(s => !s.success).length;
    const totalSyncs = this.samples.length;
    
    const durations = this.samples.map(s => s.durationMs).sort((a, b) => a - b);
    const avgDuration = durations.length > 0 
      ? durations.reduce((a, b) => a + b, 0) / durations.length 
      : 0;
    
    const p95Index = Math.floor(durations.length * 0.95);
    const p99Index = Math.floor(durations.length * 0.99);
    
    return {
      totalSyncs,
      successfulSyncs,
      failedSyncs,
      totalItemsSynced: this.samples.reduce((sum, s) => sum + s.itemsSynced, 0),
      totalItemsFailed: this.samples.reduce((sum, s) => sum + s.itemsFailed, 0),
      avgSyncDurationMs: avgDuration,
      p95SyncDurationMs: durations[p95Index] || 0,
      p99SyncDurationMs: durations[p99Index] || 0,
      activeJobs: 0, // Would query Firestore for running jobs
      deadLetterQueueSize: 0, // Would query DLQ collection
      webhooksProcessed: 0, // Would query webhook collection
      webhooksFailed: 0,
      conflictsResolved: 0,
      collectedAt: new Date()
    };
  }
  
  /**
   * Get metrics for a specific service type
   */
  async getServiceMetrics(serviceType: string): Promise<Partial<SyncMetrics>> {
    const serviceSamples = this.samples.filter(s => s.serviceType === serviceType);
    
    const durations = serviceSamples.map(s => s.durationMs).sort((a, b) => a - b);
    const avgDuration = durations.length > 0 
      ? durations.reduce((a, b) => a + b, 0) / durations.length 
      : 0;
    
    return {
      totalSyncs: serviceSamples.length,
      successfulSyncs: serviceSamples.filter(s => s.success).length,
      failedSyncs: serviceSamples.filter(s => !s.success).length,
      totalItemsSynced: serviceSamples.reduce((sum, s) => sum + s.itemsSynced, 0),
      totalItemsFailed: serviceSamples.reduce((sum, s) => sum + s.itemsFailed, 0),
      avgSyncDurationMs: avgDuration,
      collectedAt: new Date()
    };
  }
  
  /**
   * Clean up old metrics
   */
  async cleanupOlderThan(retentionDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    
    const snapshot = await this.firestore
      .collection(this.metricsCollectionName)
      .where('timestamp', '<', cutoffDate.toISOString())
      .get();
    
    const batch = this.firestore.batch();
    snapshot.docs.forEach((doc: { ref: { delete: () => Promise<void> } }) => {
      batch.delete(doc.ref);
    });
    
    await batch.commit();
    
    getLogger().info('Cleaned up old metrics', { count: snapshot.size, retentionDays });
    
    return snapshot.size;
  }
}

/**
 * Create a metrics collector instance
 */
export function createMetricsCollector(
  firestore: Firestore,
  collectionName?: string
): MetricsCollector {
  return new MetricsCollector(firestore, collectionName);
}
