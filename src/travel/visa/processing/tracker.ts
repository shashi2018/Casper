/**
 * Casper Travel & Immigration Intelligence System - Visa Processing Tracker
 * 
 * Tracks visa application progress and provides processing time estimates.
 * 
 * @module @casper/travel/visa/processing/tracker
 */

import {
  VisaApplication,
  VisaApplicationStatus,
  TravelLogger
} from '../../types';

/**
 * Processing status update
 */
export interface ProcessingStatusUpdate {
  /** Application ID */
  applicationId: string;
  /** Previous status */
  previousStatus: VisaApplicationStatus;
  /** New status */
  newStatus: VisaApplicationStatus;
  /** Update timestamp */
  updatedAt: Date;
  /** Notes */
  notes?: string;
}

/**
 * Processing time statistics
 */
export interface ProcessingTimeStats {
  /** Average processing days */
  averageDays: number;
  /** Median processing days */
  medianDays: number;
  /** Minimum processing days */
  minDays: number;
  /** Maximum processing days */
  maxDays: number;
  /** Standard deviation */
  stdDev: number;
  /** Sample size */
  sampleSize: number;
}

/**
 * Visa Processing Tracker
 */
export class VisaProcessingTracker {
  private applications: Map<string, VisaApplication> = new Map();
  private statusHistory: Map<string, ProcessingStatusUpdate[]> = new Map();
  private processingTimes: Map<string, number[]> = new Map();
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
  }

  /**
   * Create a new visa application
   */
  async createApplication(application: VisaApplication): Promise<VisaApplication> {
    application.status = VisaApplicationStatus.DRAFT;
    application.createdAt = new Date();
    application.updatedAt = new Date();
    application.documentsSubmitted = application.documentsSubmitted || [];

    this.applications.set(application.id, application);
    this.statusHistory.set(application.id, []);

    this.logger.info(`Created visa application: ${application.id}`, {
      userId: application.userId,
      visaRequirementId: application.visaRequirementId
    });

    return application;
  }

  /**
   * Get application by ID
   */
  async getApplication(id: string): Promise<VisaApplication | undefined> {
    return this.applications.get(id);
  }

  /**
   * Get applications by user
   */
  async getApplicationsByUser(userId: string): Promise<VisaApplication[]> {
    return Array.from(this.applications.values()).filter(
      a => a.userId === userId
    );
  }

  /**
   * Update application status
   */
  async updateStatus(
    applicationId: string,
    newStatus: VisaApplicationStatus,
    notes?: string
  ): Promise<ProcessingStatusUpdate> {
    const application = this.applications.get(applicationId);
    
    if (!application) {
      throw new Error(`Application not found: ${applicationId}`);
    }

    const previousStatus = application.status;
    application.status = newStatus;
    application.updatedAt = new Date();

    if (notes) {
      application.notes = notes;
    }

    // Track status change
    const update: ProcessingStatusUpdate = {
      applicationId,
      previousStatus,
      newStatus,
      updatedAt: new Date(),
      notes
    };

    const history = this.statusHistory.get(applicationId) || [];
    history.push(update);
    this.statusHistory.set(applicationId, history);

    // Track processing time if submitted
    if (newStatus === VisaApplicationStatus.SUBMITTED && !application.submittedAt) {
      application.submittedAt = new Date();
    }

    // Track completion
    if (newStatus === VisaApplicationStatus.APPROVED || newStatus === VisaApplicationStatus.REJECTED) {
      if (application.submittedAt) {
        const days = (application.updatedAt.getTime() - application.submittedAt.getTime()) / (1000 * 60 * 60 * 24);
        this.recordProcessingTime(application.visaRequirementId, days);
        application.decisionDate = new Date();
      }
    }

    this.logger.info(`Application status updated: ${applicationId}`, {
      previousStatus,
      newStatus
    });

    return update;
  }

  /**
   * Add documents to application
   */
  async addDocuments(applicationId: string, documents: string[]): Promise<void> {
    const application = this.applications.get(applicationId);
    
    if (!application) {
      throw new Error(`Application not found: ${applicationId}`);
    }

    application.documentsSubmitted = [
      ...new Set([...application.documentsSubmitted, ...documents])
    ];
    application.updatedAt = new Date();

    this.logger.info(`Documents added to application: ${applicationId}`, {
      documentCount: documents.length
    });
  }

  /**
   * Get status history for application
   */
  async getStatusHistory(applicationId: string): Promise<ProcessingStatusUpdate[]> {
    return this.statusHistory.get(applicationId) || [];
  }

  /**
   * Get estimated decision date
   */
  async getEstimatedDecisionDate(applicationId: string): Promise<Date | undefined> {
    const application = this.applications.get(applicationId);
    
    if (!application || !application.submittedAt) {
      return undefined;
    }

    // Get average processing time for this visa type
    const avgDays = this.getAverageProcessingTime(application.visaRequirementId);
    
    if (!avgDays) {
      return application.expectedDecisionDate;
    }

    const estimatedDate = new Date(application.submittedAt);
    estimatedDate.setDate(estimatedDate.getDate() + Math.round(avgDays));
    
    return estimatedDate;
  }

  /**
   * Get processing time statistics
   */
  async getProcessingTimeStats(visaRequirementId: string): Promise<ProcessingTimeStats | undefined> {
    const times = this.processingTimes.get(visaRequirementId);
    
    if (!times || times.length === 0) {
      return undefined;
    }

    const sorted = [...times].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const avg = sum / sorted.length;
    const median = sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

    const variance = sorted.reduce((acc, val) => acc + Math.pow(val - avg, 2), 0) / sorted.length;
    const stdDev = Math.sqrt(variance);

    return {
      averageDays: avg,
      medianDays: median,
      minDays: sorted[0],
      maxDays: sorted[sorted.length - 1],
      stdDev,
      sampleSize: sorted.length
    };
  }

  /**
   * Record processing time
   */
  private recordProcessingTime(visaRequirementId: string, days: number): void {
    const times = this.processingTimes.get(visaRequirementId) || [];
    times.push(days);
    this.processingTimes.set(visaRequirementId, times);
  }

  /**
   * Get average processing time
   */
  private getAverageProcessingTime(visaRequirementId: string): number | undefined {
    const times = this.processingTimes.get(visaRequirementId);
    
    if (!times || times.length === 0) {
      return undefined;
    }

    return times.reduce((a, b) => a + b, 0) / times.length;
  }

  /**
   * Get applications by status
   */
  async getApplicationsByStatus(status: VisaApplicationStatus): Promise<VisaApplication[]> {
    return Array.from(this.applications.values()).filter(
      a => a.status === status
    );
  }

  /**
   * Get pending applications count
   */
  async getPendingCount(): Promise<number> {
    const pendingStatuses = [
      VisaApplicationStatus.SUBMITTED,
      VisaApplicationStatus.UNDER_REVIEW,
      VisaApplicationStatus.ADDITIONAL_INFO_REQUESTED,
      VisaApplicationStatus.INTERVIEW_SCHEDULED
    ];

    return Array.from(this.applications.values()).filter(
      a => pendingStatuses.includes(a.status)
    ).length;
  }

  /**
   * Delete application
   */
  async deleteApplication(applicationId: string): Promise<boolean> {
    const deleted = this.applications.delete(applicationId);
    this.statusHistory.delete(applicationId);
    
    if (deleted) {
      this.logger.info(`Application deleted: ${applicationId}`);
    }
    
    return deleted;
  }

  /**
   * Get all applications
   */
  async getAllApplications(): Promise<VisaApplication[]> {
    return Array.from(this.applications.values());
  }

  /**
   * Clear all data (for testing)
   */
  clear(): void {
    this.applications.clear();
    this.statusHistory.clear();
    this.processingTimes.clear();
  }
}

/**
 * Create a visa processing tracker
 */
export function createVisaProcessingTracker(logger: TravelLogger): VisaProcessingTracker {
  return new VisaProcessingTracker(logger);
}

export default VisaProcessingTracker;
