/**
 * Casper Health-Aware Time Management Model - Schedule Optimizer
 * 
 * Optimizes daily schedules by matching tasks to energy levels and circadian phases,
 * ensuring health-aware task allocation with proper breaks and recovery time.
 * 
 * @module @casper/ml/models/health-aware-time/schedule-optimizer
 */

import {
  HealthAwareTask,
  HealthAwareTimeSlot,
  OptimizedSchedule,
  ScheduledTimeSlot,
  SlotHealthMetrics,
  UnscheduledTask,
  ScheduleRecommendation,
  HealthWarning,
  OptimizationObjective,
  TaskComplexity,
  TaskType,
  EnergyLevel,
  CircadianPhase,
  FixedScheduleEvent,
  ScheduleOptimizationRequest,
  CircadianProfile
} from './types';

import {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG
} from './config';

import { EnergyPredictor, createEnergyPredictor } from './energy-predictor';
import { CircadianOptimizer, createCircadianOptimizer } from './circadian-optimizer';
import { getLogger } from '../../../bot/utils/logger';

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
 * Task-Energy match score
 */
interface TaskEnergyMatch {
  taskId: string;
  slotStartHour: number;
  score: number;
  energyScore: number;
  taskComplexityScore: number;
}

/**
 * Schedule Optimizer
 * 
 * Creates optimized schedules by matching tasks to optimal energy windows,
 * respecting health constraints and user preferences.
 */
export class ScheduleOptimizer {
  private readonly config: HealthAwareTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly energyPredictor: EnergyPredictor;
  private readonly circadianOptimizer: CircadianOptimizer;

  /**
   * Create a new schedule optimizer
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<HealthAwareTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_HEALTH_AWARE_TIME_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.energyPredictor = createEnergyPredictor(config, logger);
    this.circadianOptimizer = createCircadianOptimizer(config, logger);
  }

  /**
   * Optimize a schedule for a given set of tasks
   * 
   * @param request - Schedule optimization request
   * @param profile - User's circadian profile
   * @returns Optimized schedule
   */
  optimizeSchedule(
    request: ScheduleOptimizationRequest,
    profile: CircadianProfile
  ): OptimizedSchedule {
    this.logger.info('Optimizing schedule', {
      userId: request.userId,
      taskCount: request.tasks.length,
      objective: request.objective
    });

    const objective = request.objective || this.config.scheduleOptimization.defaultObjective;

    // Parse work day times
    const workStartHour = this.parseTimeToHour(request.workDayStart);
    const workEndHour = this.parseTimeToHour(request.workDayEnd);

    // Generate available time slots
    const availableSlots = this.generateAvailableSlots(
      request.date,
      workStartHour,
      workEndHour,
      request.fixedEvents,
      request.minBreakMinutes
    );

    // Score tasks by priority and urgency
    const sortedTasks = this.sortTasksByPriority(request.tasks, objective);

    // Match tasks to slots
    const { scheduledSlots, unscheduledTasks } = this.matchTasksToSlots(
      sortedTasks,
      availableSlots,
      profile,
      request
    );

    // Generate health-aware time slots with metrics
    const timeSlots = this.enrichSlotsWithHealthMetrics(scheduledSlots, profile, request.date);

    // Generate recommendations
    const recommendations = this.generateScheduleRecommendations(timeSlots, unscheduledTasks, objective);

    // Generate health warnings
    const healthWarnings = this.generateHealthWarnings(timeSlots, profile, request);

    // Calculate overall scores
    const healthScore = this.calculateHealthScore(timeSlots);
    const productivityScore = this.calculateProductivityScore(timeSlots);
    const stressScore = this.calculateStressScore(timeSlots);

    const schedule: OptimizedSchedule = {
      id: `schedule-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId: request.userId,
      date: request.date,
      objective,
      healthScore,
      productivityScore,
      stressScore,
      timeSlots,
      unscheduledTasks,
      recommendations,
      healthWarnings,
      generatedAt: new Date(),
      modelVersion: '1.0.0'
    };

    this.logger.info('Schedule optimization completed', {
      scheduledTasks: timeSlots.filter(s => s.task).length,
      unscheduledTasks: unscheduledTasks.length,
      healthScore,
      productivityScore
    });

    return schedule;
  }

  /**
   * Get energy predictor instance
   */
  getEnergyPredictor(): EnergyPredictor {
    return this.energyPredictor;
  }

  /**
   * Get circadian optimizer instance
   */
  getCircadianOptimizer(): CircadianOptimizer {
    return this.circadianOptimizer;
  }

  /**
   * Parse time string (HH:MM) to hour
   */
  private parseTimeToHour(timeStr: string): number {
    const [hours] = timeStr.split(':').map(Number);
    return hours;
  }

  /**
   * Generate available time slots excluding fixed events
   */
  private generateAvailableSlots(
    date: Date,
    workStartHour: number,
    workEndHour: number,
    fixedEvents: FixedScheduleEvent[],
    minBreakMinutes: number
  ): HealthAwareTimeSlot[] {
    const slots: HealthAwareTimeSlot[] = [];
    const currentDate = new Date(date);
    currentDate.setHours(workStartHour, 0, 0, 0);

    const endTime = new Date(date);
    endTime.setHours(workEndHour, 0, 0, 0);

    while (currentDate < endTime) {
      // Check if this time conflicts with a fixed event
      const conflictingEvent = fixedEvents.find(event => {
        const eventStart = new Date(event.startTime);
        const eventEnd = new Date(event.endTime);
        return currentDate >= eventStart && currentDate < eventEnd;
      });

      if (conflictingEvent) {
        // Skip to end of fixed event
        currentDate.setTime(new Date(conflictingEvent.endTime).getTime());
        continue;
      }

      // Create a 30-minute slot
      const slotEnd = new Date(currentDate.getTime() + 30 * 60 * 1000);
      if (slotEnd > endTime) break;

      slots.push({
        id: `slot-${currentDate.getTime()}`,
        startTime: new Date(currentDate),
        endTime: slotEnd,
        durationMinutes: 30,
        predictedEnergy: EnergyLevel.MODERATE,
        energyScore: 50,
        circadianPhase: CircadianPhase.AFTERNOON_RECOVERY,
        focusQuality: 50,
        stressImpact: 50,
        recommendedTaskTypes: [],
        notRecommendedTaskTypes: [],
        confidence: 0.5
      });

      currentDate.setTime(slotEnd.getTime());
    }

    return slots;
  }

  /**
   * Sort tasks by priority based on optimization objective
   */
  private sortTasksByPriority(
    tasks: HealthAwareTask[],
    objective: OptimizationObjective
  ): HealthAwareTask[] {
    return [...tasks].sort((a, b) => {
      // Deadline urgency
      const aUrgency = this.getTaskUrgency(a, objective);
      const bUrgency = this.getTaskUrgency(b, objective);
      return bUrgency - aUrgency;
    });
  }

  /**
   * Get task urgency score based on objective
   */
  private getTaskUrgency(task: HealthAwareTask, objective: OptimizationObjective): number {
    let score = task.priority;

    // Deadline proximity bonus
    if (task.deadline) {
      const hoursUntilDeadline = (task.deadline.getTime() - Date.now()) / (60 * 60 * 1000);
      if (hoursUntilDeadline < 24) {
        score += 20;
      } else if (hoursUntilDeadline < 48) {
        score += 10;
      }
    }

    // Complexity bonus for productivity objective
    if (objective === OptimizationObjective.MAXIMIZE_PRODUCTIVITY) {
      score += this.getComplexityScore(task.complexity) * 0.5;
    }

    return score;
  }

  /**
   * Get numeric complexity score
   */
  private getComplexityScore(complexity: TaskComplexity): number {
    const scores: Record<TaskComplexity, number> = {
      [TaskComplexity.MINIMAL]: 10,
      [TaskComplexity.LOW]: 30,
      [TaskComplexity.MODERATE]: 50,
      [TaskComplexity.HIGH]: 70,
      [TaskComplexity.VERY_HIGH]: 90
    };
    return scores[complexity] ?? 50;
  }

  /**
   * Match tasks to available time slots
   */
  private matchTasksToSlots(
    tasks: HealthAwareTask[],
    slots: HealthAwareTimeSlot[],
    profile: CircadianProfile,
    request: ScheduleOptimizationRequest
  ): { scheduledSlots: ScheduledTimeSlot[]; unscheduledTasks: UnscheduledTask[] } {
    const scheduledSlots: ScheduledTimeSlot[] = [];
    const unscheduledTasks: UnscheduledTask[] = [];
    const usedSlots = new Set<string>();

    // First, add fixed events as scheduled slots
    for (const event of request.fixedEvents) {
      scheduledSlots.push({
        id: event.id,
        startTime: new Date(event.startTime),
        endTime: new Date(event.endTime),
        slotType: event.type === 'meeting' ? 'meeting' : 'work',
        healthMetrics: {
          expectedEnergy: 50,
          expectedFocus: 50,
          expectedStress: 30,
          recoveryPotential: 0,
          circadianAlignment: 50
        },
        optimizationScore: 50
      });
    }

    // Match tasks to slots
    for (const task of tasks) {
      const bestSlot = this.findBestSlotForTask(task, slots, profile, usedSlots);

      if (bestSlot) {
        usedSlots.add(bestSlot.slotStartHour.toString());

        const slotDate = new Date(request.date);
        slotDate.setHours(bestSlot.slotStartHour, 0, 0, 0);
        const slotEnd = new Date(slotDate.getTime() + task.estimatedDurationMinutes * 60 * 1000);

        scheduledSlots.push({
          id: `scheduled-${task.id}`,
          startTime: slotDate,
          endTime: slotEnd,
          task,
          slotType: this.determineSlotType(task.taskType),
          healthMetrics: {
            expectedEnergy: bestSlot.energyScore,
            expectedFocus: this.calculateFocusScore(bestSlot.energyScore, task.complexity),
            expectedStress: this.calculateTaskStressScore(bestSlot.energyScore, task.complexity),
            recoveryPotential: 0,
            circadianAlignment: this.calculateCircadianAlignment(bestSlot.energyScore)
          },
          optimizationScore: bestSlot.score
        });

        // Add break slot after task if needed
        if (task.estimatedDurationMinutes >= 60 && request.minBreakMinutes > 0) {
          const breakStart = new Date(slotEnd);
          const breakEnd = new Date(breakStart.getTime() + request.minBreakMinutes * 60 * 1000);
          scheduledSlots.push({
            id: `break-${task.id}`,
            startTime: breakStart,
            endTime: breakEnd,
            slotType: 'break',
            healthMetrics: {
              expectedEnergy: bestSlot.energyScore + 10,
              expectedFocus: 30,
              expectedStress: 10,
              recoveryPotential: 70,
              circadianAlignment: 60
            },
            optimizationScore: 70
          });
        }
      } else {
        unscheduledTasks.push({
          task,
          reason: 'No suitable time slot available matching energy requirements',
          suggestion: 'Consider rescheduling to another day or splitting into smaller tasks'
        });
      }
    }

    // Sort by start time
    scheduledSlots.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

    return { scheduledSlots, unscheduledTasks };
  }

  /**
   * Find best slot for a task based on energy match
   */
  private findBestSlotForTask(
    task: HealthAwareTask,
    slots: HealthAwareTimeSlot[],
    profile: CircadianProfile,
    usedSlots: Set<string>
  ): TaskEnergyMatch | null {
    let bestMatch: TaskEnergyMatch | null = null;

    for (const slot of slots) {
      const slotHour = slot.startTime.getHours();
      const slotKey = slotHour.toString();

      if (usedSlots.has(slotKey)) continue;

      // Check if slot duration is sufficient
      if (slot.durationMinutes < task.estimatedDurationMinutes && !task.isSplittable) {
        continue;
      }

      // Get energy score for this time
      const energyScore = this.circadianOptimizer.getEnergyScore(profile, slot.startTime);

      // Check if energy meets task requirements
      const minEnergyForTask = this.getMinEnergyForTask(task.minEnergyLevel);
      if (energyScore < minEnergyForTask) continue;

      // Calculate match score
      const complexityScore = this.getComplexityScore(task.complexity);
      const energyMatch = 100 - Math.abs(energyScore - complexityScore);
      const priorityBonus = task.priority * 2;
      const deadlineBonus = task.deadline ? 15 : 0;

      const score = energyMatch * 0.6 + priorityBonus + deadlineBonus;

      if (!bestMatch || score > bestMatch.score) {
        bestMatch = {
          taskId: task.id,
          slotStartHour: slotHour,
          score,
          energyScore,
          taskComplexityScore: complexityScore
        };
      }
    }

    return bestMatch;
  }

  /**
   * Get minimum energy score for task energy level requirement
   */
  private getMinEnergyForTask(minEnergyLevel: EnergyLevel): number {
    const thresholds: Record<EnergyLevel, number> = {
      [EnergyLevel.VERY_LOW]: 10,
      [EnergyLevel.LOW]: 30,
      [EnergyLevel.MODERATE]: 50,
      [EnergyLevel.HIGH]: 70,
      [EnergyLevel.PEAK]: 85
    };
    return thresholds[minEnergyLevel] ?? 50;
  }

  /**
   * Calculate focus score based on energy and complexity
   */
  private calculateFocusScore(energyScore: number, complexity: TaskComplexity): number {
    const complexityScore = this.getComplexityScore(complexity);
    // Focus is optimal when energy matches complexity
    const match = 100 - Math.abs(energyScore - complexityScore);
    return Math.max(0, Math.min(100, match));
  }

  /**
   * Calculate stress score based on energy and complexity mismatch
   */
  private calculateTaskStressScore(energyScore: number, complexity: TaskComplexity): number {
    const complexityScore = this.getComplexityScore(complexity);
    // Stress is high when complexity exceeds energy
    if (complexityScore > energyScore) {
      return Math.min(100, (complexityScore - energyScore) * 1.5);
    }
    return Math.max(0, 20 - (energyScore - complexityScore) * 0.2);
  }

  /**
   * Calculate circadian alignment score
   */
  private calculateCircadianAlignment(energyScore: number): number {
    // Higher energy = better circadian alignment
    return Math.max(0, Math.min(100, energyScore));
  }

  /**
   * Determine slot type based on task type
   */
  private determineSlotType(taskType: TaskType): 'work' | 'break' | 'meeting' | 'rest' | 'buffer' {
    switch (taskType) {
      case TaskType.MEETINGS:
        return 'meeting';
      case TaskType.REST:
        return 'rest';
      case TaskType.ADMINISTRATIVE:
      case TaskType.COMMUNICATION:
        return 'buffer';
      default:
        return 'work';
    }
  }

  /**
   * Enrich slots with detailed health metrics
   */
  private enrichSlotsWithHealthMetrics(
    slots: ScheduledTimeSlot[],
    profile: CircadianProfile,
    date: Date
  ): ScheduledTimeSlot[] {
    return slots.map(slot => {
      const hour = slot.startTime.getHours();
      const timeForHour = new Date(date);
      timeForHour.setHours(hour, 0, 0, 0);

      const energyScore = this.circadianOptimizer.getEnergyScore(profile, timeForHour);
      const circadianPhase = this.circadianOptimizer.getCircadianPhase(profile, timeForHour);

      return {
        ...slot,
        healthMetrics: {
          ...slot.healthMetrics,
          expectedEnergy: energyScore,
          circadianAlignment: this.calculateCircadianAlignment(energyScore)
        }
      };
    });
  }

  /**
   * Generate schedule recommendations
   */
  private generateScheduleRecommendations(
    slots: ScheduledTimeSlot[],
    unscheduledTasks: UnscheduledTask[],
    objective: OptimizationObjective
  ): ScheduleRecommendation[] {
    const recommendations: ScheduleRecommendation[] = [];

    // Check for long work periods without breaks
    let consecutiveWorkMinutes = 0;
    for (const slot of slots) {
      if (slot.slotType === 'work') {
        consecutiveWorkMinutes += (slot.endTime.getTime() - slot.startTime.getTime()) / (60 * 1000);
      } else {
        if (consecutiveWorkMinutes > this.config.healthThresholds.maxContinuousWorkHours * 60) {
          recommendations.push({
            id: `rec-break-${slot.id}`,
            type: 'break',
            title: 'Extended work period detected',
            description: `You have ${Math.round(consecutiveWorkMinutes / 60)} hours of continuous work. Consider adding a break.`,
            expectedImpact: 70,
            affectedSlotIds: [slot.id],
            action: 'Add a 15-minute break to maintain productivity and health'
          });
        }
        consecutiveWorkMinutes = 0;
      }
    }

    // Recommend task splitting for unscheduled high-priority tasks
    for (const unscheduled of unscheduledTasks) {
      if (unscheduled.task.priority >= 7 && unscheduled.task.isSplittable) {
        recommendations.push({
          id: `rec-split-${unscheduled.task.id}`,
          type: 'task_split',
          title: `Consider splitting: ${unscheduled.task.title}`,
          description: 'This high-priority task could not be scheduled. Try splitting it into smaller chunks.',
          expectedImpact: 60,
          affectedSlotIds: [],
          action: 'Split task into 30-60 minute segments'
        });
      }
    }

    return recommendations;
  }

  /**
   * Generate health warnings
   */
  private generateHealthWarnings(
    slots: ScheduledTimeSlot[],
    profile: CircadianProfile,
    request: ScheduleOptimizationRequest
  ): HealthWarning[] {
    const warnings: HealthWarning[] = [];

    // Calculate total work time
    const totalWorkMinutes = slots
      .filter(s => s.slotType === 'work')
      .reduce((sum, s) => sum + (s.endTime.getTime() - s.startTime.getTime()) / (60 * 1000), 0);

    const totalWorkHours = totalWorkMinutes / 60;

    // Check for overwork
    if (totalWorkHours > this.config.healthThresholds.maxContinuousWorkHours) {
      warnings.push({
        id: 'warning-overwork',
        severity: 'warning',
        type: 'overwork',
        message: `Scheduled work time (${totalWorkHours.toFixed(1)}h) exceeds recommended maximum (${this.config.healthThresholds.maxContinuousWorkHours}h)`,
        recommendation: 'Reduce work hours or ensure adequate breaks between tasks'
      });
    }

    // Check for high-stress periods
    const highStressSlots = slots.filter(s => s.healthMetrics.expectedStress > this.config.healthThresholds.maxStressLevel);
    if (highStressSlots.length > 0) {
      warnings.push({
        id: 'warning-high-stress',
        severity: 'warning',
        type: 'high_stress',
        message: `${highStressSlots.length} time slots have predicted high stress levels`,
        recommendation: 'Consider rescheduling complex tasks to higher energy periods',
        affectedTimeRange: {
          start: highStressSlots[0].startTime,
          end: highStressSlots[highStressSlots.length - 1].endTime
        }
      });
    }

    return warnings;
  }

  /**
   * Calculate overall health score
   */
  private calculateHealthScore(slots: ScheduledTimeSlot[]): number {
    if (slots.length === 0) return 50;

    const workSlots = slots.filter(s => s.slotType === 'work');
    if (workSlots.length === 0) return 80;

    const avgStress = workSlots.reduce((sum, s) => sum + s.healthMetrics.expectedStress, 0) / workSlots.length;
    const avgAlignment = workSlots.reduce((sum, s) => sum + s.healthMetrics.circadianAlignment, 0) / workSlots.length;

    return Math.round((100 - avgStress) * 0.5 + avgAlignment * 0.5);
  }

  /**
   * Calculate productivity score
   */
  private calculateProductivityScore(slots: ScheduledTimeSlot[]): number {
    const workSlots = slots.filter(s => s.slotType === 'work');
    if (workSlots.length === 0) return 50;

    const avgOptimization = workSlots.reduce((sum, s) => sum + s.optimizationScore, 0) / workSlots.length;
    return Math.round(Math.min(100, avgOptimization));
  }

  /**
   * Calculate stress score
   */
  private calculateStressScore(slots: ScheduledTimeSlot[]): number {
    const workSlots = slots.filter(s => s.slotType === 'work');
    if (workSlots.length === 0) return 20;

    const avgStress = workSlots.reduce((sum, s) => sum + s.healthMetrics.expectedStress, 0) / workSlots.length;
    return Math.round(Math.min(100, avgStress));
  }
}

/**
 * Factory function to create schedule optimizer
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns ScheduleOptimizer instance
 */
export function createScheduleOptimizer(
  config?: Partial<HealthAwareTimeModelConfig>,
  logger?: ServiceLogger
): ScheduleOptimizer {
  return new ScheduleOptimizer(config, logger);
}
