/**
 * Casper Data Sync Pipeline - Scheduler
 * 
 * Manages sync job scheduling using Cloud Scheduler and Pub/Sub.
 * Handles cron-based scheduling, job triggering, and schedule management.
 * 
 * @module @casper/pipelines/sync/scheduler
 */

import { Firestore } from '@google-cloud/firestore';
import { SyncScheduleConfig, SyncJobConfig, SyncJobType, SyncJobStatus } from '../types';
import { GoogleServiceType } from '../../../integrations/google/types';
import { getPipelineConfig } from '../config/sync-config';
import { getLogger } from '../../../bot/utils/logger';

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Schedule entry stored in Firestore
 */
export interface ScheduleEntry {
  /** Schedule ID */
  scheduleId: string;
  /** Service type */
  serviceType: GoogleServiceType;
  /** Cron expression */
  cronExpression: string;
  /** Timezone */
  timezone: string;
  /** Job type */
  jobType: SyncJobType;
  /** Whether schedule is enabled */
  enabled: boolean;
  /** Last execution timestamp */
  lastExecutedAt?: Date;
  /** Next scheduled execution */
  nextScheduledAt?: Date;
  /** Number of successful executions */
  successCount: number;
  /** Number of failed executions */
  failureCount: number;
  /** Last error message */
  lastError?: string;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Sync Job Scheduler
 * 
 * Manages scheduling of sync jobs using:
 * - Cloud Scheduler integration
 * - Pub/Sub topic publishing for job triggers
 * - Schedule state management in Firestore
 */
export class SyncScheduler {
  private firestore: Firestore;
  private scheduleCollectionName: string;
  private schedules: Map<string, ScheduleEntry>;
  private scheduleTimers: Map<string, ReturnType<typeof setTimeout>>;
  
  constructor(firestore: Firestore, scheduleCollectionName: string = 'sync_schedules') {
    this.firestore = firestore;
    this.scheduleCollectionName = scheduleCollectionName;
    this.schedules = new Map();
    this.scheduleTimers = new Map();
  }
  
  /**
   * Initialize the scheduler
   */
  async initialize(): Promise<void> {
    getLogger().info('Initializing sync scheduler');
    
    // Load schedules from Firestore
    await this.loadSchedules();
    
    // Start schedule timers
    for (const [scheduleId, schedule] of this.schedules) {
      if (schedule.enabled) {
        this.startScheduleTimer(scheduleId, schedule);
      }
    }
    
    getLogger().info('Sync scheduler initialized', {
      scheduleCount: this.schedules.size
    });
  }
  
  /**
   * Load schedules from Firestore
   */
  private async loadSchedules(): Promise<void> {
    const snapshot = await this.firestore
      .collection(this.scheduleCollectionName)
      .get();
    
    for (const doc of snapshot.docs) {
      const data = doc.data();
      const schedule: ScheduleEntry = {
        scheduleId: data.scheduleId,
        serviceType: data.serviceType as GoogleServiceType,
        cronExpression: data.cronExpression,
        timezone: data.timezone,
        jobType: data.jobType as SyncJobType,
        enabled: data.enabled,
        lastExecutedAt: data.lastExecutedAt ? new Date(data.lastExecutedAt) : undefined,
        nextScheduledAt: data.nextScheduledAt ? new Date(data.nextScheduledAt) : undefined,
        successCount: data.successCount || 0,
        failureCount: data.failureCount || 0,
        lastError: data.lastError,
        createdAt: new Date(data.createdAt),
        updatedAt: new Date(data.updatedAt)
      };
      
      this.schedules.set(schedule.scheduleId, schedule);
    }
    
    // If no schedules exist, create default schedules
    if (this.schedules.size === 0) {
      await this.createDefaultSchedules();
    }
  }
  
  /**
   * Create default schedules from pipeline config
   */
  private async createDefaultSchedules(): Promise<void> {
    const config = getPipelineConfig();
    const now = new Date();
    
    for (const defaultSchedule of config.defaultSchedules) {
      const schedule: ScheduleEntry = {
        ...defaultSchedule,
        lastExecutedAt: undefined,
        nextScheduledAt: undefined,
        successCount: 0,
        failureCount: 0,
        createdAt: now,
        updatedAt: now
      };
      
      // Save to Firestore
      await this.saveSchedule(schedule);
      this.schedules.set(schedule.scheduleId, schedule);
    }
    
    getLogger().info('Created default schedules', {
      count: config.defaultSchedules.length
    });
  }
  
  /**
   * Save schedule to Firestore
   */
  private async saveSchedule(schedule: ScheduleEntry): Promise<void> {
    const docRef = this.firestore
      .collection(this.scheduleCollectionName)
      .doc(schedule.scheduleId);
    
    await docRef.set({
      ...schedule,
      lastExecutedAt: schedule.lastExecutedAt?.toISOString() || null,
      nextScheduledAt: schedule.nextScheduledAt?.toISOString() || null,
      createdAt: schedule.createdAt.toISOString(),
      updatedAt: schedule.updatedAt.toISOString()
    });
  }
  
  /**
   * Start a schedule timer for a schedule
   */
  private startScheduleTimer(scheduleId: string, schedule: ScheduleEntry): void {
    // Clear existing timer
    const existingTimer = this.scheduleTimers.get(scheduleId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    
    // Calculate next execution time from cron expression
    const nextExecution = this.getNextExecutionTime(schedule.cronExpression, schedule.timezone);
    schedule.nextScheduledAt = nextExecution;
    
    // Update Firestore
    this.saveSchedule(schedule);
    
    // Set timer
    const delay = nextExecution.getTime() - Date.now();
    
    if (delay > 0) {
      const timer = setTimeout(async () => {
        await this.executeSchedule(scheduleId);
      }, delay);
      
      this.scheduleTimers.set(scheduleId, timer);
      
      getLogger().info('Schedule timer started', {
        scheduleId,
        nextExecution: nextExecution.toISOString(),
        delayMs: delay
      });
    }
  }
  
  /**
   * Execute a scheduled sync job
   */
  async executeSchedule(scheduleId: string): Promise<void> {
    const schedule = this.schedules.get(scheduleId);
    
    if (!schedule) {
      getLogger().error('Schedule not found', { scheduleId });
      return;
    }
    
    if (!schedule.enabled) {
      getLogger().info('Schedule is disabled, skipping', { scheduleId });
      return;
    }
    
    getLogger().info('Executing scheduled sync', {
      scheduleId,
      serviceType: schedule.serviceType,
      jobType: schedule.jobType
    });
    
    const now = new Date();
    schedule.lastExecutedAt = now;
    schedule.updatedAt = now;
    
    try {
      // Publish Pub/Sub message to trigger sync job
      await this.publishSyncTrigger(schedule);
      schedule.successCount++;
      
      getLogger().info('Scheduled sync triggered', { scheduleId });
    } catch (error) {
      schedule.failureCount++;
      schedule.lastError = error instanceof Error ? error.message : String(error);
      
      getLogger().error('Failed to trigger scheduled sync', error instanceof Error ? error : new Error(String(error)), {
        scheduleId
      });
    }
    
    // Save updated schedule
    await this.saveSchedule(schedule);
    
    // Restart timer for next execution
    this.startScheduleTimer(scheduleId, schedule);
  }
  
  /**
   * Publish a sync trigger message to Pub/Sub
   */
  private async publishSyncTrigger(schedule: ScheduleEntry): Promise<void> {
    // In production, this would publish to Cloud Pub/Sub
    // For now, we log the trigger
    getLogger().info('Publishing sync trigger to Pub/Sub', {
      topic: `casper-sync-${schedule.serviceType}-${schedule.jobType}`,
      scheduleId: schedule.scheduleId,
      serviceType: schedule.serviceType,
      jobType: schedule.jobType
    });
    
    // Actual Pub/Sub publishing would be:
    // const { PubSub } = require('@google-cloud/pubsub');
    // const pubsub = new PubSub();
    // const topic = pubsub.topic(topicName);
    // await topic.publishJSON(message);
  }
  
  /**
   * Calculate next execution time from cron expression
   * 
   * This is a simplified implementation. In production, use a proper
   * cron parser library like 'cron-parser'.
   */
  private getNextExecutionTime(cronExpression: string, timezone: string): Date {
    // Simplified cron parsing for common patterns
    const parts = cronExpression.split(' ');
    const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
    
    const now = new Date();
    const next = new Date(now);
    
    // Parse minute and hour
    const minuteVal = minute === '*' ? 0 : parseInt(minute, 10);
    const hourVal = hour === '*' ? now.getHours() : parseInt(hour, 10);
    
    // If the time has already passed today, schedule for tomorrow
    if (hourVal < now.getHours() || (hourVal === now.getHours() && minuteVal <= now.getMinutes())) {
      next.setDate(next.getDate() + 1);
    }
    
    next.setHours(hourVal, minuteVal, 0, 0);
    
    return next;
  }
  
  /**
   * Enable a schedule
   */
  async enableSchedule(scheduleId: string): Promise<void> {
    const schedule = this.schedules.get(scheduleId);
    
    if (!schedule) {
      throw new Error(`Schedule not found: ${scheduleId}`);
    }
    
    schedule.enabled = true;
    schedule.updatedAt = new Date();
    
    await this.saveSchedule(schedule);
    this.startScheduleTimer(scheduleId, schedule);
    
    getLogger().info('Schedule enabled', { scheduleId });
  }
  
  /**
   * Disable a schedule
   */
  async disableSchedule(scheduleId: string): Promise<void> {
    const schedule = this.schedules.get(scheduleId);
    
    if (!schedule) {
      throw new Error(`Schedule not found: ${scheduleId}`);
    }
    
    schedule.enabled = false;
    schedule.updatedAt = new Date();
    
    await this.saveSchedule(schedule);
    
    // Clear timer
    const timer = this.scheduleTimers.get(scheduleId);
    if (timer) {
      clearTimeout(timer);
      this.scheduleTimers.delete(scheduleId);
    }
    
    getLogger().info('Schedule disabled', { scheduleId });
  }
  
  /**
   * Get all schedules
   */
  getSchedules(): ScheduleEntry[] {
    return Array.from(this.schedules.values());
  }
  
  /**
   * Get a specific schedule
   */
  getSchedule(scheduleId: string): ScheduleEntry | undefined {
    return this.schedules.get(scheduleId);
  }
  
  /**
   * Shutdown the scheduler
   */
  async shutdown(): Promise<void> {
    getLogger().info('Shutting down sync scheduler');
    
    // Clear all timers
    for (const [scheduleId, timer] of this.scheduleTimers) {
      clearTimeout(timer);
    }
    
    this.scheduleTimers.clear();
    this.schedules.clear();
    
    getLogger().info('Sync scheduler shut down');
  }
}

/**
 * Create a sync scheduler instance
 */
export function createSyncScheduler(firestore: Firestore, collectionName?: string): SyncScheduler {
  return new SyncScheduler(firestore, collectionName);
}
