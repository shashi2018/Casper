/**
 * Casper Travel & Immigration Intelligence System - Visa Application Guide
 * 
 * Generates detailed visa application guides with document checklists
 * and step-by-step instructions.
 * 
 * @module @casper/travel/visa/applications/guide
 */

import {
  VisaRequirement,
  VisaType,
  VisaRequirements,
  VisaApplication,
  VisaApplicationStatus,
  TravelLogger
} from '../../types';

/**
 * Application step
 */
export interface ApplicationStep {
  /** Step number */
  step: number;
  /** Step title */
  title: string;
  /** Step description */
  description: string;
  /** Estimated time to complete */
  estimatedTime?: string;
  /** Required documents for this step */
  requiredDocuments?: string[];
  /** Links or resources */
  resources?: string[];
}

/**
 * Visa application guide
 */
export interface VisaApplicationGuide {
  /** Visa requirement ID */
  requirementId: string;
  /** Source country */
  sourceCountry: string;
  /** Destination country */
  destinationCountry: string;
  /** Visa type */
  visaType: VisaType;
  /** Overview */
  overview: string;
  /** Application steps */
  steps: ApplicationStep[];
  /** Document checklist */
  checklist: string[];
  /** Fees breakdown */
  fees: Record<string, { amount: number; currency: string }>;
  /** Processing time */
  processingTime: string;
  /** Important notes */
  notes: string[];
  /** Embassy/consulate info */
  embassyInfo?: {
    name: string;
    address: string;
    phone: string;
    website: string;
  };
}

/**
 * Visa Application Guide Generator
 */
export class VisaApplicationGuideGenerator {
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
  }

  /**
   * Generate a visa application guide
   */
  async generateGuide(
    requirement: VisaRequirement,
    visaType: VisaType
  ): Promise<VisaApplicationGuide> {
    this.logger.info(`Generating visa application guide`, {
      source: requirement.sourceCountry,
      destination: requirement.destinationCountry,
      visaType
    });

    if (!requirement.availableVisaTypes.includes(visaType)) {
      throw new Error(`Visa type ${visaType} not available for this country pair`);
    }

    const steps = this.generateApplicationSteps(requirement, visaType);
    const checklist = this.generateChecklist(requirement, visaType);
    const fees = this.generateFeesBreakdown(requirement);

    return {
      requirementId: requirement.id,
      sourceCountry: requirement.sourceCountry,
      destinationCountry: requirement.destinationCountry,
      visaType,
      overview: this.generateOverview(requirement, visaType),
      steps,
      checklist,
      fees,
      processingTime: this.formatProcessingTime(requirement.processingTime),
      notes: this.generateNotes(requirement, visaType),
      embassyInfo: this.getEmbassyInfo(requirement.destinationCountry)
    };
  }

  /**
   * Generate application steps
   */
  private generateApplicationSteps(requirement: VisaRequirement, visaType: VisaType): ApplicationStep[] {
    const steps: ApplicationStep[] = [];
    let stepNumber = 1;

    // Step 1: Determine visa type
    steps.push({
      step: stepNumber++,
      title: 'Determine Visa Type',
      description: `Confirm that you need a ${visaType} visa for ${requirement.destinationCountry}.`,
      resources: [requirement.sourceUrls[0]]
    });

    // Step 2: Complete application form
    if (requirement.requirements.applicationForm) {
      steps.push({
        step: stepNumber++,
        title: 'Complete Application Form',
        description: 'Fill out the visa application form accurately. All information must match your passport exactly.',
        estimatedTime: '30-60 minutes',
        requiredDocuments: ['Valid passport', 'Personal information']
      });
    }

    // Step 3: Gather documents
    steps.push({
      step: stepNumber++,
      title: 'Gather Required Documents',
      description: 'Collect all required documents as per the checklist below.',
      estimatedTime: '1-2 weeks',
      requiredDocuments: this.getDocumentList(requirement, visaType)
    });

    // Step 4: Photos
    if (requirement.requirements.photosRequired && requirement.requirements.photosRequired > 0) {
      steps.push({
        step: stepNumber++,
        title: 'Obtain Passport Photos',
        description: `Get ${requirement.requirements.photosRequired} recent passport-sized photos meeting the requirements.`,
        estimatedTime: '1-2 days'
      });
    }

    // Step 5: Pay fees
    if (requirement.fees.standard) {
      steps.push({
        step: stepNumber++,
        title: 'Pay Application Fee',
        description: `Pay the visa application fee of ${requirement.fees.standard.amount} ${requirement.fees.standard.currency}.`,
        estimatedTime: '1 day'
      });
    }

    // Step 6: Schedule interview
    if (visaType === VisaType.WORK || visaType === VisaType.STUDENT) {
      steps.push({
        step: stepNumber++,
        title: 'Schedule Interview',
        description: 'Book an appointment at the embassy or consulate for your visa interview.',
        estimatedTime: '1-4 weeks wait time'
      });
    }

    // Step 7: Submit application
    steps.push({
      step: stepNumber++,
      title: 'Submit Application',
      description: 'Submit your completed application and all documents.',
      estimatedTime: '1 day'
    });

    // Step 8: Wait for processing
    steps.push({
      step: stepNumber++,
      title: 'Wait for Processing',
      description: `Your application will be processed. Expected time: ${this.formatProcessingTime(requirement.processingTime)}.`,
      estimatedTime: requirement.processingTime.averageDays > 0 
        ? `${requirement.processingTime.averageDays} days` 
        : 'Varies'
    });

    // Step 9: Collect visa
    steps.push({
      step: stepNumber++,
      title: 'Collect Your Visa',
      description: 'Once approved, collect your passport with the visa or receive it by mail.',
      estimatedTime: '1-3 days'
    });

    return steps;
  }

  /**
   * Generate document checklist
   */
  private generateChecklist(requirement: VisaRequirement, visaType: VisaType): string[] {
    const checklist: string[] = [];
    const reqs = requirement.requirements;

    // Always required
    checklist.push('Valid passport');
    
    if (reqs.passportValidityMonths) {
      checklist.push(`Passport valid for at least ${reqs.passportValidityMonths} months`);
    }

    if (reqs.blankPagesRequired) {
      checklist.push(`Passport with at least ${reqs.blankPagesRequired} blank page(s)`);
    }

    if (reqs.applicationForm) {
      checklist.push('Completed application form');
    }

    if (reqs.photosRequired) {
      checklist.push(`${reqs.photosRequired} passport-sized photo(s)`);
    }

    if (reqs.proofOfAccommodation) {
      checklist.push('Proof of accommodation (hotel booking, invitation letter)');
    }

    if (reqs.returnTicket) {
      checklist.push('Return or onward ticket');
    }

    if (reqs.proofOfFunds) {
      checklist.push('Proof of sufficient funds');
    }

    if (reqs.travelInsurance) {
      checklist.push('Travel insurance certificate');
    }

    if (reqs.medicalCertificate) {
      checklist.push('Medical certificate');
    }

    if (reqs.policeClearance) {
      checklist.push('Police clearance certificate');
    }

    if (reqs.invitationLetter) {
      checklist.push('Invitation letter');
    }

    if (reqs.employmentLetter) {
      checklist.push('Employment letter');
    }

    if (reqs.bankStatements) {
      checklist.push('Recent bank statements (last 3-6 months)');
    }

    // Visa type specific
    const typeSpecific = this.getVisaTypeSpecificDocuments(visaType);
    checklist.push(...typeSpecific);

    // Additional documents
    if (reqs.additionalDocuments) {
      checklist.push(...reqs.additionalDocuments);
    }

    return checklist;
  }

  /**
   * Get visa type specific documents
   */
  private getVisaTypeSpecificDocuments(visaType: VisaType): string[] {
    switch (visaType) {
      case VisaType.WORK:
        return ['Employment contract', 'Labor certification', 'Educational credentials'];
      case VisaType.STUDENT:
        return ['Acceptance letter from educational institution', 'Proof of tuition payment', 'Academic transcripts'];
      case VisaType.INVESTOR:
        return ['Investment documentation', 'Business plan', 'Source of funds evidence'];
      case VisaType.FAMILY:
        return ['Proof of relationship', 'Sponsor affidavit of support'];
      case VisaType.DIGITAL_NOMAD:
        return ['Remote work verification', 'Health insurance coverage', 'Income proof'];
      default:
        return [];
    }
  }

  /**
   * Get document list for a step
   */
  private getDocumentList(requirement: VisaRequirement, visaType: VisaType): string[] {
    return this.generateChecklist(requirement, visaType);
  }

  /**
   * Generate fees breakdown
   */
  private generateFeesBreakdown(requirement: VisaRequirement): Record<string, { amount: number; currency: string }> {
    const fees: Record<string, { amount: number; currency: string }> = {};

    if (requirement.fees.standard) {
      fees['Application Fee'] = requirement.fees.standard;
    }

    if (requirement.fees.expedited) {
      fees['Expedited Processing Fee'] = requirement.fees.expedited;
    }

    if (requirement.fees.service) {
      fees['Service Fee'] = requirement.fees.service;
    }

    return fees;
  }

  /**
   * Generate overview
   */
  private generateOverview(requirement: VisaRequirement, visaType: VisaType): string {
    const visaRequired = requirement.visaRequired;
    const country = requirement.destinationCountry;
    
    return `This guide provides step-by-step instructions for applying for a ${visaType} visa to ${country} ` +
           `as a citizen of ${requirement.sourceCountry}. ` +
           (visaRequired 
             ? `A visa is required for this travel purpose. ` 
             : `While visa-free travel may be available, a ${visaType} visa provides additional benefits. `) +
           `Processing time is approximately ${this.formatProcessingTime(requirement.processingTime)}.`;
  }

  /**
   * Generate notes
   */
  private generateNotes(requirement: VisaRequirement, visaType: VisaType): string[] {
    const notes: string[] = [];

    if (requirement.notes) {
      notes.push(requirement.notes);
    }

    if (requirement.entryType === 'single') {
      notes.push('This visa allows single entry only. You will need a new visa if you leave and want to re-enter.');
    } else if (requirement.entryType === 'multiple') {
      notes.push('This visa allows multiple entries during its validity period.');
    }

    if (requirement.maxStayDuration) {
      notes.push(`Maximum stay duration: ${requirement.maxStayDuration}.`);
    }

    if (requirement.validityPeriod) {
      notes.push(`Visa validity period: ${requirement.validityPeriod}.`);
    }

    return notes;
  }

  /**
   * Format processing time
   */
  private formatProcessingTime(processingTime: { minDays: number; maxDays: number; averageDays: number }): string {
    if (processingTime.minDays === 0 && processingTime.maxDays === 0) {
      return 'Not applicable (visa-free)';
    }
    
    if (processingTime.minDays === processingTime.maxDays) {
      return `${processingTime.minDays} days`;
    }
    
    return `${processingTime.minDays}-${processingTime.maxDays} days (average: ${processingTime.averageDays} days)`;
  }

  /**
   * Get embassy info (placeholder)
   */
  private getEmbassyInfo(countryCode: string): VisaApplicationGuide['embassyInfo'] {
    // In production, this would fetch from a database
    return undefined;
  }
}

/**
 * Create a visa application guide generator
 */
export function createVisaApplicationGuideGenerator(logger: TravelLogger): VisaApplicationGuideGenerator {
  return new VisaApplicationGuideGenerator(logger);
}

export default VisaApplicationGuideGenerator;
