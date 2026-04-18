/**
 * Casper Financial Analytics Dashboard - Goal Tracker Service
 * 
 * Service for managing financial goals, tracking progress,
 * calculating milestones, and generating motivational updates.
 * 
 * @module @casper/financial/dashboard/services/goal-tracker
 */

import {
  FinancialGoal,
  GoalMilestone,
  GoalProgressUpdate,
  FinancialGoalType,
  DashboardConfig
} from '../types';
import {
  DEFAULT_MILESTONES,
  MILESTONE_MESSAGES,
  getMotivationalMessage,
  getGoalTypeEmoji
} from '../config';
import {
  getDaysRemaining,
  calculateSimpleGrowthRate
} from '../utils/period-calculator';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Goal Tracker Service
 * 
 * Manages financial goals:
 * - Goal CRUD operations
 * - Progress tracking
 * - Milestone management
 * - Timeline projections
 * - Motivational messages
 */
export class GoalTracker {
  private config: DashboardConfig;
  private logger: ReturnType<typeof getLogger>;
  private goals: Map<string, FinancialGoal>;

  constructor(config?: Partial<DashboardConfig>) {
    this.config = {
      currency: 'USD',
      locale: 'en-US',
      ...config
    } as DashboardConfig;
    this.logger = getLogger();
    this.goals = new Map();
  }

  /**
   * Create a new financial goal
   */
  createGoal(goal: Omit<FinancialGoal, 'id' | 'createdAt' | 'updatedAt'>): FinancialGoal {
    const newGoal: FinancialGoal = {
      ...goal,
      id: `goal_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      milestones: goal.milestones || this.generateDefaultMilestones(goal.targetAmount)
    };

    this.goals.set(newGoal.id, newGoal);
    this.logger.info('Goal created', { goalId: newGoal.id, type: newGoal.type });

    return newGoal;
  }

  /**
   * Update an existing goal
   */
  updateGoal(goalId: string, updates: Partial<FinancialGoal>): FinancialGoal | null {
    const existing = this.goals.get(goalId);
    if (!existing) {
      this.logger.warn('Goal not found for update', { goalId });
      return null;
    }

    const updated: FinancialGoal = {
      ...existing,
      ...updates,
      updatedAt: new Date()
    };

    this.goals.set(goalId, updated);
    this.logger.info('Goal updated', { goalId });

    return updated;
  }

  /**
   * Update goal progress
   */
  updateGoalProgress(goalId: string, currentAmount: number): FinancialGoal | null {
    const existing = this.goals.get(goalId);
    if (!existing) {
      this.logger.warn('Goal not found for progress update', { goalId });
      return null;
    }

    const updated: FinancialGoal = {
      ...existing,
      currentAmount,
      updatedAt: new Date(),
      milestones: this.updateMilestones(existing.milestones || [], currentAmount, existing.targetAmount)
    };

    this.goals.set(goalId, updated);
    this.logger.info('Goal progress updated', { goalId, currentAmount });

    return updated;
  }

  /**
   * Delete a goal
   */
  deleteGoal(goalId: string): boolean {
    const deleted = this.goals.delete(goalId);
    if (deleted) {
      this.logger.info('Goal deleted', { goalId });
    }
    return deleted;
  }

  /**
   * Get a goal by ID
   */
  getGoal(goalId: string): FinancialGoal | undefined {
    return this.goals.get(goalId);
  }

  /**
   * Get all goals for a user
   */
  getUserGoals(userId: string): FinancialGoal[] {
    return Array.from(this.goals.values()).filter(g => g.userId === userId && g.isActive);
  }

  /**
   * Get goal progress update
   */
  getGoalProgress(goalId: string): GoalProgressUpdate | null {
    const goal = this.goals.get(goalId);
    if (!goal) {
      this.logger.warn('Goal not found', { goalId });
      return null;
    }

    const progressPercent = goal.targetAmount > 0
      ? (goal.currentAmount / goal.targetAmount) * 100
      : 0;

    const recentProgress = goal.currentAmount - goal.startingAmount;
    const isOnTrack = this.isGoalOnTrack(goal);
    const estimatedCompletionDate = this.estimateCompletionDate(goal);
    const daysUntilTarget = estimatedCompletionDate
      ? Math.ceil((estimatedCompletionDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
      : undefined;

    // Check for newly reached milestone
    const milestoneReached = this.getNewlyReachedMilestone(goal);

    return {
      goalId: goal.id,
      goalName: goal.name,
      goalType: goal.type,
      targetAmount: goal.targetAmount,
      currentAmount: goal.currentAmount,
      progressPercent,
      recentProgress,
      milestoneReached,
      estimatedCompletionDate,
      daysUntilTarget,
      message: getMotivationalMessage(progressPercent, isOnTrack)
    };
  }

  /**
   * Get all goal progress updates for a user
   */
  getAllGoalProgress(userId: string): GoalProgressUpdate[] {
    const goals = this.getUserGoals(userId);
    const updates: GoalProgressUpdate[] = [];

    for (const goal of goals) {
      const progress = this.getGoalProgress(goal.id);
      if (progress) {
        updates.push(progress);
      }
    }

    return updates.sort((a, b) => b.progressPercent - a.progressPercent);
  }

  /**
   * Check if a goal is on track
   */
  isGoalOnTrack(goal: FinancialGoal): boolean {
    if (!goal.targetDate) return true;

    const now = new Date();
    const totalDuration = goal.targetDate.getTime() - goal.createdAt.getTime();
    const elapsedDuration = now.getTime() - goal.createdAt.getTime();
    const expectedProgress = goal.startingAmount + (goal.targetAmount - goal.startingAmount) * (elapsedDuration / totalDuration);

    return goal.currentAmount >= expectedProgress * 0.9; // 10% tolerance
  }

  /**
   * Estimate goal completion date
   */
  estimateCompletionDate(goal: FinancialGoal): Date | undefined {
    if (goal.currentAmount >= goal.targetAmount) {
      return new Date();
    }

    if (goal.targetDate) {
      return goal.targetDate;
    }

    // Estimate based on current rate of progress
    const progress = goal.currentAmount - goal.startingAmount;
    const daysElapsed = (new Date().getTime() - goal.createdAt.getTime()) / (1000 * 60 * 60 * 24);

    if (daysElapsed <= 0 || progress <= 0) {
      return undefined;
    }

    const dailyRate = progress / daysElapsed;
    const remaining = goal.targetAmount - goal.currentAmount;
    const daysRemaining = remaining / dailyRate;

    const estimatedDate = new Date();
    estimatedDate.setDate(estimatedDate.getDate() + Math.ceil(daysRemaining));

    return estimatedDate;
  }

  /**
   * Get goals by type
   */
  getGoalsByType(userId: string, type: FinancialGoalType): FinancialGoal[] {
    return this.getUserGoals(userId).filter(g => g.type === type);
  }

  /**
   * Get completed goals
   */
  getCompletedGoals(userId: string): FinancialGoal[] {
    return this.getUserGoals(userId).filter(g => g.currentAmount >= g.targetAmount);
  }

  /**
   * Get goals summary for dashboard
   */
  getGoalsSummary(userId: string): {
    totalGoals: number;
    completedGoals: number;
    activeGoals: number;
    averageProgress: number;
    updates: GoalProgressUpdate[];
  } {
    const goals = this.getUserGoals(userId);
    const updates = this.getAllGoalProgress(userId);
    const completed = goals.filter(g => g.currentAmount >= g.targetAmount);
    const averageProgress = goals.length > 0
      ? goals.reduce((sum, g) => sum + (g.currentAmount / g.targetAmount) * 100, 0) / goals.length
      : 0;

    return {
      totalGoals: goals.length,
      completedGoals: completed.length,
      activeGoals: goals.length - completed.length,
      averageProgress,
      updates
    };
  }

  /**
   * Generate default milestones for a goal
   */
  private generateDefaultMilestones(targetAmount: number): GoalMilestone[] {
    return DEFAULT_MILESTONES.map(percent => ({
      id: `milestone_${percent}`,
      name: `${percent}% Milestone`,
      targetPercent: percent,
      targetAmount: (targetAmount * percent) / 100,
      isReached: false,
      rewardMessage: MILESTONE_MESSAGES[percent]
    }));
  }

  /**
   * Update milestones based on current progress
   */
  private updateMilestones(
    milestones: GoalMilestone[],
    currentAmount: number,
    targetAmount: number
  ): GoalMilestone[] {
    const progressPercent = targetAmount > 0 ? (currentAmount / targetAmount) * 100 : 0;

    return milestones.map(milestone => {
      if (milestone.isReached) return milestone;

      if (progressPercent >= milestone.targetPercent) {
        return {
          ...milestone,
          isReached: true,
          reachedAt: new Date()
        };
      }

      return milestone;
    });
  }

  /**
   * Get newly reached milestone
   */
  private getNewlyReachedMilestone(goal: FinancialGoal): number | undefined {
    if (!goal.milestones) return undefined;

    const newlyReached = goal.milestones.find(
      m => m.isReached && m.reachedAt && 
      (new Date().getTime() - m.reachedAt.getTime()) < (1000 * 60 * 60 * 24) // Within last 24 hours
    );

    return newlyReached?.targetPercent;
  }

  /**
   * Load goals from storage (placeholder)
   */
  async loadGoals(userId: string): Promise<FinancialGoal[]> {
    this.logger.info('Loading goals for user', { userId });
    return this.getUserGoals(userId);
  }

  /**
   * Save goals to storage (placeholder)
   */
  async saveGoals(goals: FinancialGoal[]): Promise<void> {
    for (const goal of goals) {
      this.goals.set(goal.id, goal);
    }
    this.logger.info('Goals saved', { count: goals.length });
  }
}

/**
 * Create a new goal tracker instance
 */
export function createGoalTracker(config?: Partial<DashboardConfig>): GoalTracker {
  return new GoalTracker(config);
}
