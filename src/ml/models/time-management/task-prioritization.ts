/**
 * Casper Time Management Optimization Model - Task Prioritization
 * 
 * Implements algorithms to prioritize tasks based on deadlines, importance,
 * and dependencies. Considers user productivity patterns and energy levels,
 * calendar availability, and provides dynamic re-prioritization.
 * 
 * @module @casper/ml/models/time-management/task-prioritization
 */

import {
  Task,
  TaskPriority,
  TaskUrgency,
  TaskPrioritizationResult,
  TaskPrioritizationConfig,
  EnergyLevel,
  CalendarEvent,
  ScheduleConflict,
  ConflictType,
  ConflictSeverity
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Default task prioritization configuration
 */
const DEFAULT_CONFIG: TaskPrioritizationConfig = {
  enabled: true,
  priorityWeights: {
    priorityWeight: 0.25,
    urgencyWeight: 0.25,
    deadlineWeight: 0.2,
    dependencyWeight: 0.15,
    effortWeight: 0.15
  },
  considerEnergyPatterns: true,
  considerCalendarAvailability: true,
  maxTasksPerDay: 5,
  minTaskDuration: 15,
  defaultTaskDuration: 30,
  enableDynamicReprioritization: true,
  reprioritizationInterval: 60
};

/**
 * Priority score calculation result
 */
interface PriorityScoreResult {
  taskId: string;
  priorityScore: number;
  priorityComponent: number;
  urgencyComponent: number;
  deadlineComponent: number;
  dependencyComponent: number;
  effortComponent: number;
}

/**
 * Task scheduling result
 */
interface TaskScheduleResult {
  task: Task;
  priorityScore: number;
  recommendedTimeSlot?: {
    start: Date;
    end: Date;
  };
  reasoning: string[];
  urgencyFactors: {
    daysUntilDeadline?: number;
    hasBlockingDependencies: boolean;
    isBlockingOthers: boolean;
  };
}

/**
 * Task Prioritization Service
 * 
 * Provides methods for prioritizing tasks and scheduling them optimally
 * based on multiple factors including deadlines, dependencies, and
 * user energy patterns.
 */
export class TaskPrioritizationService {
  private config: TaskPrioritizationConfig;
  private logger: ServiceLogger;
  private taskMap: Map<string, Task> = new Map();

  constructor(config?: Partial<TaskPrioritizationConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Prioritize tasks
   * 
   * @param tasks - Tasks to prioritize
   * @param events - Calendar events for availability checking
   * @param energyLevels - User energy levels by hour (optional)
   * @returns Prioritization result
   */
  prioritizeTasks(
    tasks: Task[],
    events: CalendarEvent[] = [],
    energyLevels?: Record<number, EnergyLevel>
  ): TaskPrioritizationResult {
    this.logger.info('Starting task prioritization', {
      taskCount: tasks.length,
      eventCount: events.length
    });

    // Filter to pending tasks
    const pendingTasks = tasks.filter(t => t.status === 'pending');

    // Update task map
    this.taskMap.clear();
    for (const task of tasks) {
      this.taskMap.set(task.id, task);
    }

    // Calculate priority scores
    const scoredTasks = pendingTasks.map(task => this.calculatePriorityScore(task, pendingTasks));

    // Sort by priority score
    scoredTasks.sort((a, b) => b.priorityScore - a.priorityScore);

    // Schedule tasks
    const scheduledTasks = this.scheduleTasks(scoredTasks, events, energyLevels);

    // Detect conflicts
    const conflicts = this.detectSchedulingConflicts(scheduledTasks, events);

    // Generate suggestions
    const suggestions = this.generateSuggestions(scheduledTasks, conflicts);

    const result: TaskPrioritizationResult = {
      userId: '',
      prioritizedTasks: scheduledTasks,
      conflicts,
      suggestions,
      generatedAt: new Date()
    };

    this.logger.info('Task prioritization completed', {
      tasksPrioritized: scheduledTasks.length,
      conflictsDetected: conflicts.length,
      suggestionsGenerated: suggestions.length
    });

    return result;
  }

  /**
   * Calculate priority score for a task
   */
  private calculatePriorityScore(task: Task, allTasks: Task[]): PriorityScoreResult {
    const weights = this.config.priorityWeights;

    // Priority component (0-100)
    const priorityComponent = this.getPriorityScore(task.priority);

    // Urgency component (0-100)
    const urgencyComponent = this.getUrgencyScore(task.urgency);

    // Deadline component (0-100)
    const deadlineComponent = this.getDeadlineScore(task.deadline);

    // Dependency component (0-100)
    const dependencyComponent = this.getDependencyScore(task, allTasks);

    // Effort component (0-100) - shorter tasks get slightly higher scores
    const effortComponent = this.getEffortScore(task.estimatedDuration);

    // Weighted sum
    const priorityScore = Math.round(
      priorityComponent * weights.priorityWeight +
      urgencyComponent * weights.urgencyWeight +
      deadlineComponent * weights.deadlineWeight +
      dependencyComponent * weights.dependencyWeight +
      effortComponent * weights.effortWeight
    );

    return {
      taskId: task.id,
      priorityScore: Math.min(100, Math.max(0, priorityScore)),
      priorityComponent,
      urgencyComponent,
      deadlineComponent,
      dependencyComponent,
      effortComponent
    };
  }

  /**
   * Get priority score (0-100)
   */
  private getPriorityScore(priority: TaskPriority): number {
    switch (priority) {
      case TaskPriority.CRITICAL: return 100;
      case TaskPriority.HIGH: return 75;
      case TaskPriority.MEDIUM: return 50;
      case TaskPriority.LOW: return 25;
      default: return 50;
    }
  }

  /**
   * Get urgency score (0-100)
   */
  private getUrgencyScore(urgency: TaskUrgency): number {
    switch (urgency) {
      case TaskUrgency.IMMEDIATE: return 100;
      case TaskUrgency.URGENT: return 80;
      case TaskUrgency.SOON: return 60;
      case TaskUrgency.NORMAL: return 40;
      case TaskUrgency.FLEXIBLE: return 20;
      default: return 40;
    }
  }

  /**
   * Get deadline score (0-100)
   */
  private getDeadlineScore(deadline?: Date): number {
    if (!deadline) return 40; // No deadline = moderate score

    const now = new Date();
    const hoursUntilDeadline = (deadline.getTime() - now.getTime()) / (1000 * 60 * 60);
    const daysUntilDeadline = hoursUntilDeadline / 24;

    if (daysUntilDeadline <= 0) return 100; // Overdue
    if (daysUntilDeadline <= 1) return 95; // Due today/tomorrow
    if (daysUntilDeadline <= 2) return 85;
    if (daysUntilDeadline <= 3) return 75;
    if (daysUntilDeadline <= 5) return 65;
    if (daysUntilDeadline <= 7) return 55;
    if (daysUntilDeadline <= 14) return 45;
    if (daysUntilDeadline <= 30) return 35;
    return 25; // Far future
  }

  /**
   * Get dependency score (0-100)
   */
  private getDependencyScore(task: Task, allTasks: Task[]): number {
    let score = 50;

    // Check if task has dependencies (is blocked by others)
    const hasDependencies = task.dependencies.length > 0;
    if (hasDependencies) {
      // Check if dependencies are completed
      const unmetDependencies = task.dependencies.filter(depId => {
        const depTask = allTasks.find(t => t.id === depId);
        return depTask && depTask.status !== 'completed';
      });
      
      if (unmetDependencies.length > 0) {
        score += 20; // Higher priority to unblock
      }
    }

    // Check if task is blocking others
    const blockingOthers = allTasks.some(t => 
      t.dependencies.includes(task.id) && t.status === 'pending'
    );
    
    if (blockingOthers) {
      score += 15; // Higher priority to unblock others
    }

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Get effort score (0-100)
   */
  private getEffortScore(estimatedDuration: number): number {
    // Shorter tasks get slightly higher scores (quick wins)
    if (estimatedDuration <= 15) return 70;
    if (estimatedDuration <= 30) return 65;
    if (estimatedDuration <= 60) return 55;
    if (estimatedDuration <= 120) return 45;
    if (estimatedDuration <= 240) return 35;
    return 25; // Very long tasks
  }

  /**
   * Schedule tasks optimally
   */
  private scheduleTasks(
    scoredTasks: PriorityScoreResult[],
    events: CalendarEvent[],
    energyLevels?: Record<number, EnergyLevel>
  ): TaskScheduleResult[] {
    const results: TaskScheduleResult[] = [];

    for (const scored of scoredTasks) {
      const task = this.findTaskById(scored.taskId);
      if (!task) continue;

      const reasoning: string[] = [];
      const urgencyFactors = {
        hasBlockingDependencies: task.dependencies.length > 0,
        isBlockingOthers: false,
        daysUntilDeadline: task.deadline ? 
          (task.deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24) : undefined
      };

      // Build reasoning
      if (task.priority === TaskPriority.CRITICAL) {
        reasoning.push('Critical priority task');
      } else if (task.priority === TaskPriority.HIGH) {
        reasoning.push('High priority task');
      }

      if (task.deadline) {
        const daysLeft = urgencyFactors.daysUntilDeadline;
        if (daysLeft !== undefined && daysLeft <= 1) {
          reasoning.push(`Due within ${Math.round(daysLeft * 24)} hours`);
        } else if (daysLeft !== undefined && daysLeft <= 3) {
          reasoning.push(`Due in ${Math.round(daysLeft)} days`);
        }
      }

      if (urgencyFactors.hasBlockingDependencies) {
        reasoning.push('Has unmet dependencies');
      }

      // Find optimal time slot
      let recommendedTimeSlot: TaskScheduleResult['recommendedTimeSlot'];
      
      if (this.config.considerCalendarAvailability && this.config.considerEnergyPatterns && energyLevels) {
        recommendedTimeSlot = this.findOptimalTimeSlot(task, events, energyLevels);
        if (recommendedTimeSlot) {
          const startHour = recommendedTimeSlot.start.getHours();
          const energyLevel = energyLevels[startHour];
          if (energyLevel === EnergyLevel.PEAK || energyLevel === EnergyLevel.HIGH) {
            reasoning.push(`Scheduled during ${energyLevel.toLowerCase()} energy period`);
          }
        }
      } else if (this.config.considerCalendarAvailability) {
        recommendedTimeSlot = this.findAvailableTimeSlot(task, events);
      }

      results.push({
        task,
        priorityScore: scored.priorityScore,
        recommendedTimeSlot,
        reasoning,
        urgencyFactors
      });
    }

    return results;
  }

  /**
   * Find task by ID (needs task list)
   */
  private findTaskById(taskId: string): Task | null {
    // This is a placeholder - in real implementation, tasks would be passed
    return null;
  }

  /**
   * Find optimal time slot considering energy levels
   */
  private findOptimalTimeSlot(
    task: Task,
    events: CalendarEvent[],
    energyLevels: Record<number, EnergyLevel>
  ): { start: Date; end: Date } | undefined {
    const duration = Math.max(task.estimatedDuration, this.config.minTaskDuration);
    const requiredEnergy = task.requiredEnergy || EnergyLevel.HIGH;

    // Find hours matching required energy level
    const suitableHours = Object.entries(energyLevels)
      .filter(([_, level]) => this.energyLevelMatches(level, requiredEnergy))
      .map(([hour]) => parseInt(hour, 10))
      .sort((a, b) => this.energyLevelRank(energyLevels[b]) - this.energyLevelRank(energyLevels[a]));

    if (suitableHours.length === 0) {
      return this.findAvailableTimeSlot(task, events);
    }

    // Try to find a slot in the best energy hours
    const now = new Date();
    const searchEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // Search next 7 days

    for (let day = 0; day < 7; day++) {
      const currentDate = new Date(now);
      currentDate.setDate(currentDate.getDate() + day);
      currentDate.setHours(0, 0, 0, 0);

      // Skip weekends
      if (currentDate.getDay() === 0 || currentDate.getDay() === 6) continue;

      for (const hour of suitableHours) {
        const slotStart = new Date(currentDate);
        slotStart.setHours(hour, 0, 0, 0);
        const slotEnd = new Date(slotStart.getTime() + duration * 60 * 1000);

        if (slotStart < now) continue;
        if (slotStart > searchEnd) continue;

        // Check for conflicts
        const hasConflict = this.hasTimeConflict(slotStart, slotEnd, events);
        if (!hasConflict) {
          return { start: slotStart, end: slotEnd };
        }
      }
    }

    return this.findAvailableTimeSlot(task, events);
  }

  /**
   * Check if energy level matches requirement
   */
  private energyLevelMatches(available: EnergyLevel, required: EnergyLevel): boolean {
    return this.energyLevelRank(available) >= this.energyLevelRank(required);
  }

  /**
   * Rank energy levels
   */
  private energyLevelRank(level: EnergyLevel): number {
    switch (level) {
      case EnergyLevel.PEAK: return 4;
      case EnergyLevel.HIGH: return 3;
      case EnergyLevel.MEDIUM: return 2;
      case EnergyLevel.LOW: return 1;
      default: return 2;
    }
  }

  /**
   * Find available time slot (without energy consideration)
   */
  private findAvailableTimeSlot(
    task: Task,
    events: CalendarEvent[]
  ): { start: Date; end: Date } | undefined {
    const duration = Math.max(task.estimatedDuration, this.config.minTaskDuration);
    const now = new Date();
    const searchEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    // Search in 30-minute increments during business hours
    for (let day = 0; day < 7; day++) {
      const currentDate = new Date(now);
      currentDate.setDate(currentDate.getDate() + day);
      currentDate.setHours(8, 0, 0, 0); // Start at 8 AM

      // Skip weekends
      if (currentDate.getDay() === 0 || currentDate.getDay() === 6) continue;

      while (currentDate.getHours() < 18) { // End at 6 PM
        const slotEnd = new Date(currentDate.getTime() + duration * 60 * 1000);

        if (currentDate > searchEnd) return undefined;

        const hasConflict = this.hasTimeConflict(currentDate, slotEnd, events);
        if (!hasConflict) {
          return { start: new Date(currentDate), end: slotEnd };
        }

        currentDate.setMinutes(currentDate.getMinutes() + 30);
      }
    }

    return undefined;
  }

  /**
   * Check if time slot conflicts with events
   */
  private hasTimeConflict(
    slotStart: Date,
    slotEnd: Date,
    events: CalendarEvent[]
  ): boolean {
    return events.some(event => {
      if (event.status === 'cancelled') return false;
      
      const eventStart = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
      const eventEnd = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);
      
      return slotStart < eventEnd && slotEnd > eventStart;
    });
  }

  /**
   * Detect scheduling conflicts
   */
  private detectSchedulingConflicts(
    scheduledTasks: TaskScheduleResult[],
    events: CalendarEvent[]
  ): ScheduleConflict[] {
    const conflicts: ScheduleConflict[] = [];

    // Check for conflicts between scheduled tasks
    for (let i = 0; i < scheduledTasks.length; i++) {
      for (let j = i + 1; j < scheduledTasks.length; j++) {
        const taskA = scheduledTasks[i];
        const taskB = scheduledTasks[j];

        if (!taskA.recommendedTimeSlot || !taskB.recommendedTimeSlot) continue;

        const hasConflict = taskA.recommendedTimeSlot.start < taskB.recommendedTimeSlot.end &&
                           taskA.recommendedTimeSlot.end > taskB.recommendedTimeSlot.start;

        if (hasConflict) {
          const overlapMinutes = (
            Math.min(taskA.recommendedTimeSlot.end.getTime(), taskB.recommendedTimeSlot.end.getTime()) -
            Math.max(taskA.recommendedTimeSlot.start.getTime(), taskB.recommendedTimeSlot.start.getTime())
          ) / (1000 * 60);

          conflicts.push({
            id: `conflict-${taskA.task.id}-${taskB.task.id}`,
            type: ConflictType.TIME_OVERLAP,
            severity: overlapMinutes > 30 ? ConflictSeverity.SEVERE : ConflictSeverity.MODERATE,
            eventIds: [taskA.task.id, taskB.task.id],
            description: `Tasks "${taskA.task.title}" and "${taskB.task.title}" overlap by ${Math.round(overlapMinutes)} minutes`,
            overlapMinutes,
            affectedTimeRange: {
              start: new Date(Math.max(taskA.recommendedTimeSlot.start.getTime(), taskB.recommendedTimeSlot.start.getTime())),
              end: new Date(Math.min(taskA.recommendedTimeSlot.end.getTime(), taskB.recommendedTimeSlot.end.getTime()))
            },
            suggestedResolutions: [],
            detectedAt: new Date()
          });
        }
      }
    }

    // Check for conflicts with existing events
    for (const scheduled of scheduledTasks) {
      if (!scheduled.recommendedTimeSlot) continue;

      for (const event of events) {
        if (event.status === 'cancelled') continue;

        const eventStart = event.start.dateTime ? new Date(event.start.dateTime) : new Date(event.start.date!);
        const eventEnd = event.end.dateTime ? new Date(event.end.dateTime) : new Date(event.end.date!);

        const hasConflict = scheduled.recommendedTimeSlot.start < eventEnd &&
                           scheduled.recommendedTimeSlot.end > eventStart;

        if (hasConflict) {
          const overlapMinutes = (
            Math.min(scheduled.recommendedTimeSlot.end.getTime(), eventEnd.getTime()) -
            Math.max(scheduled.recommendedTimeSlot.start.getTime(), eventStart.getTime())
          ) / (1000 * 60);

          conflicts.push({
            id: `conflict-${scheduled.task.id}-${event.id}`,
            type: ConflictType.TIME_OVERLAP,
            severity: overlapMinutes > 30 ? ConflictSeverity.SEVERE : ConflictSeverity.MODERATE,
            eventIds: [scheduled.task.id, event.id],
            description: `Task "${scheduled.task.title}" conflicts with event "${event.summary}"`,
            overlapMinutes,
            affectedTimeRange: {
              start: new Date(Math.max(scheduled.recommendedTimeSlot.start.getTime(), eventStart.getTime())),
              end: new Date(Math.min(scheduled.recommendedTimeSlot.end.getTime(), eventEnd.getTime()))
            },
            suggestedResolutions: [],
            detectedAt: new Date()
          });
        }
      }
    }

    return conflicts;
  }

  /**
   * Generate suggestions based on prioritization
   */
  private generateSuggestions(
    scheduledTasks: TaskScheduleResult[],
    conflicts: ScheduleConflict[]
  ): string[] {
    const suggestions: string[] = [];

    // Check for overloaded days
    const tasksByDay = new Map<string, number>();
    for (const scheduled of scheduledTasks) {
      if (scheduled.recommendedTimeSlot) {
        const dayStr = scheduled.recommendedTimeSlot.start.toISOString().split('T')[0];
        tasksByDay.set(dayStr, (tasksByDay.get(dayStr) || 0) + 1);
      }
    }

    for (const [day, count] of tasksByDay.entries()) {
      if (count > this.config.maxTasksPerDay) {
        suggestions.push(`${day} has ${count} tasks scheduled, exceeding the recommended maximum of ${this.config.maxTasksPerDay}`);
      }
    }

    // Check for overdue tasks
    const now = new Date();
    for (const scheduled of scheduledTasks) {
      if (scheduled.task.deadline && scheduled.task.deadline < now) {
        suggestions.push(`Task "${scheduled.task.title}" is overdue and should be addressed immediately`);
      }
    }

    // Check for dependency chains
    for (const scheduled of scheduledTasks) {
      if (scheduled.urgencyFactors.hasBlockingDependencies) {
        suggestions.push(`Task "${scheduled.task.title}" is blocked by dependencies - ensure dependencies are completed first`);
      }
    }

    // Conflict suggestions
    if (conflicts.length > 0) {
      suggestions.push(`${conflicts.length} scheduling conflict(s) detected - review and resolve before finalizing schedule`);
    }

    return suggestions;
  }

  /**
   * Dynamic re-prioritization based on changing conditions
   * 
   * @param tasks - Current tasks
   * @param completedTaskIds - IDs of recently completed tasks
   * @param newTasks - New tasks to add
   * @param events - Current calendar events
   * @returns Updated prioritization result
   */
  reprioritizeTasks(
    tasks: Task[],
    completedTaskIds: string[],
    newTasks: Task[],
    events: CalendarEvent[]
  ): TaskPrioritizationResult {
    this.logger.info('Starting dynamic re-prioritization', {
      currentTaskCount: tasks.length,
      completedCount: completedTaskIds.length,
      newTaskCount: newTasks.length
    });

    // Update task statuses
    const updatedTasks = tasks.map(task => {
      if (completedTaskIds.includes(task.id)) {
        return { ...task, status: 'completed' as const };
      }
      return task;
    });

    // Add new tasks
    const allTasks = [...updatedTasks, ...newTasks];

    // Re-prioritize
    return this.prioritizeTasks(allTasks, events);
  }

  /**
   * Get tasks for a specific day
   * 
   * @param tasks - All tasks
   * @param date - Target date
   * @param events - Calendar events
   * @returns Tasks scheduled for the day
   */
  getTasksForDay(
    tasks: Task[],
    date: Date,
    events: CalendarEvent[]
  ): TaskScheduleResult[] {
    const dayStr = date.toISOString().split('T')[0];
    const result = this.prioritizeTasks(tasks, events);

    return result.prioritizedTasks.filter(t => {
      if (!t.recommendedTimeSlot) return false;
      return t.recommendedTimeSlot.start.toISOString().split('T')[0] === dayStr;
    });
  }

  /**
   * Get priority breakdown for a task
   * 
   * @param task - Task to analyze
   * @param allTasks - All tasks for dependency analysis
   * @returns Priority score breakdown
   */
  getPriorityBreakdown(task: Task, allTasks: Task[]): PriorityScoreResult {
    return this.calculatePriorityScore(task, allTasks);
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<TaskPrioritizationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): TaskPrioritizationConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create TaskPrioritizationService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns TaskPrioritizationService instance
 */
export function createTaskPrioritizationService(
  config?: Partial<TaskPrioritizationConfig>,
  logger?: ServiceLogger
): TaskPrioritizationService {
  return new TaskPrioritizationService(config, logger);
}
