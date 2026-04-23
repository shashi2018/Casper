/**
 * Casper Notification System - Scheduler
 * 
 * Notification scheduling system for recurring and one-time
 * scheduled notifications.
 * 
 * @module @casper/notifications/scheduler
 */

import {
  NotificationSchedule,
  NotificationMessage,
  NotificationRecipient,
  NotificationChannel,
  SchedulerConfig,
  DEFAULT_SCHEDULER_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Send notification callback
 */
export type SendNotificationFn = (
  message: NotificationMessage,
  recipients: NotificationRecipient[],
  channel: NotificationChannel
) => Promise<void>;

/**
 * Notification Scheduler
 */
export class NotificationScheduler {
  private readonly config: SchedulerConfig;
  private readonly logger: ServiceLogger;
  private readonly schedules: Map<string, NotificationSchedule> = new Map();
  private isRunning: boolean = false;
  private checkInterval: NodeJS.Timeout | null = null;
  private totalScheduled: number = 0;
  private totalSent: number = 0;

  /**
   * Send notification function
   */
  private sendNotificationFn?: SendNotificationFn;

  constructor(config?: Partial<SchedulerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_SCHEDULER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the scheduler
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing notification scheduler');
    this.isRunning = true;
  }

  /**
   * Start the scheduler
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting notification scheduler');
    this.startCheckInterval();
  }

  /**
   * Stop the scheduler
   */
  async stop(): Promise<void> {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Notification scheduler stopped');
  }

  /**
   * Add a schedule
   * 
   * @param schedule - Notification schedule
   */
  addSchedule(schedule: NotificationSchedule): void {
    this.schedules.set(schedule.id, schedule);
    this.updateNextRun(schedule);
    this.logger.info('Schedule added', { scheduleId: schedule.id, name: schedule.name });
  }

  /**
   * Remove a schedule
   * 
   * @param scheduleId - Schedule ID
   */
  removeSchedule(scheduleId: string): boolean {
    const removed = this.schedules.delete(scheduleId);
    if (removed) {
      this.logger.info('Schedule removed', { scheduleId });
    }
    return removed;
  }

  /**
   * Get a schedule
   * 
   * @param scheduleId - Schedule ID
   */
  getSchedule(scheduleId: string): NotificationSchedule | undefined {
    return this.schedules.get(scheduleId);
  }

  /**
   * Get all schedules
   */
  getAllSchedules(): NotificationSchedule[] {
    return Array.from(this.schedules.values());
  }

  /**
   * Enable/disable a schedule
   * 
   * @param scheduleId - Schedule ID
   * @param enabled - Enable state
   */
  setScheduleEnabled(scheduleId: string, enabled: boolean): void {
    const schedule = this.schedules.get(scheduleId);
    if (schedule) {
      schedule.enabled = enabled;
      this.logger.info(`Schedule ${scheduleId} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * Set send notification function
   */
  setSendNotificationFn(fn: SendNotificationFn): void {
    this.sendNotificationFn = fn;
  }

  /**
   * Start check interval
   */
  private startCheckInterval(): void {
    this.checkInterval = setInterval(async () => {
      await this.checkSchedules();
    }, this.config.checkIntervalMs);
  }

  /**
   * Check schedules for due notifications
   */
  private async checkSchedules(): Promise<void> {
    const now = new Date();

    for (const schedule of this.schedules.values()) {
      if (!schedule.enabled) continue;
      if (!schedule.nextRunAt) continue;
      if (now < schedule.nextRunAt) continue;

      // Check end date
      if (schedule.endDate && now > schedule.endDate) {
        this.logger.info('Schedule has ended', { scheduleId: schedule.id });
        schedule.enabled = false;
        continue;
      }

      await this.executeSchedule(schedule);
    }
  }

  /**
   * Execute a schedule
   */
  private async executeSchedule(schedule: NotificationSchedule): Promise<void> {
    if (!this.sendNotificationFn) {
      this.logger.error('No send notification function configured');
      return;
    }

    try {
      await this.sendNotificationFn(schedule.messageTemplate, schedule.recipients, schedule.channel);
      
      schedule.lastRunAt = new Date();
      this.totalSent++;

      // Update next run
      this.updateNextRun(schedule);

      this.logger.info('Schedule executed', { scheduleId: schedule.id });
    } catch (error) {
      this.logger.error('Schedule execution failed', {
        scheduleId: schedule.id,
        error: (error as Error).message
      });
    }
  }

  /**
   * Update next run time for a schedule
   */
  private updateNextRun(schedule: NotificationSchedule): void {
    const now = new Date();

    switch (schedule.type) {
      case 'once':
        schedule.nextRunAt = schedule.startDate > now ? schedule.startDate : undefined;
        break;

      case 'daily':
        if (schedule.timeOfDay) {
          const next = new Date(now);
          next.setHours(schedule.timeOfDay.hour, schedule.timeOfDay.minute, 0, 0);
          if (next <= now) next.setDate(next.getDate() + 1);
          schedule.nextRunAt = next;
        }
        break;

      case 'weekly':
        if (schedule.timeOfDay && schedule.dayOfWeek !== undefined) {
          const next = new Date(now);
          const daysUntilTarget = (schedule.dayOfWeek - next.getDay() + 7) % 7;
          next.setDate(next.getDate() + daysUntilTarget);
          next.setHours(schedule.timeOfDay.hour, schedule.timeOfDay.minute, 0, 0);
          if (next <= now) next.setDate(next.getDate() + 7);
          schedule.nextRunAt = next;
        }
        break;

      case 'monthly':
        if (schedule.timeOfDay && schedule.dayOfMonth) {
          const next = new Date(now.getFullYear(), now.getMonth(), schedule.dayOfMonth);
          next.setHours(schedule.timeOfDay.hour, schedule.timeOfDay.minute, 0, 0);
          if (next <= now) next.setMonth(next.getMonth() + 1);
          schedule.nextRunAt = next;
        }
        break;

      case 'cron':
        // Simplified cron parsing - in production, use a cron library
        if (schedule.cronExpression) {
          schedule.nextRunAt = this.parseCronNext(schedule.cronExpression, now) ?? undefined;
        }
        break;
    }
  }

  /**
   * Parse cron expression for next run (simplified)
   */
  private parseCronNext(_expression: string, now: Date): Date | null {
    // In production, use a proper cron parser library
    // For now, return 1 hour from now
    return new Date(now.getTime() + 3600000);
  }

  /**
   * Get scheduler statistics
   */
  getStats(): {
    totalSchedules: number;
    totalSent: number;
    isRunning: boolean;
  } {
    return {
      totalSchedules: this.schedules.size,
      totalSent: this.totalSent,
      isRunning: this.isRunning
    };
  }
}

/**
 * Factory function to create a notification scheduler
 * 
 * @param config - Scheduler configuration
 * @param logger - Optional logger
 * @returns Notification scheduler instance
 */
export function createNotificationScheduler(config?: Partial<SchedulerConfig>, logger?: ServiceLogger): NotificationScheduler {
  return new NotificationScheduler(config, logger);
}

export default NotificationScheduler;
