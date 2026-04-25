/**
 * Casper Travel & Immigration Intelligence System - Visa Requirements Database
 * 
 * Comprehensive database of visa requirements for country pairs.
 * Provides visa type classification, requirements, and processing estimates.
 * 
 * @module @casper/travel/visa/requirements/database
 */

import {
  VisaRequirement,
  VisaType,
  VisaRequirements,
  ProcessingTimeEstimate,
  VisaFees,
  TravelLogger
} from '../../types';

/**
 * Visa Requirements Database
 */
export class VisaRequirementsDatabase {
  private requirements: Map<string, VisaRequirement> = new Map();
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
    this.initializeDefaultData();
  }

  /**
   * Initialize with default visa requirement data
   */
  private initializeDefaultData(): void {
    // Sample data - in production this would come from official sources
    const sampleRequirements: VisaRequirement[] = [
      {
        id: 'visa-us-ca',
        destinationCountry: 'US',
        sourceCountry: 'CA',
        visaRequired: false,
        availableVisaTypes: [VisaType.TOURIST, VisaType.BUSINESS, VisaType.WORK, VisaType.STUDENT],
        visaFreeDays: 180,
        visaOnArrival: false,
        eVisaAvailable: false,
        etaRequired: false,
        requirements: {
          validPassport: true,
          passportValidityMonths: 3,
          blankPagesRequired: 1,
          applicationForm: false,
          photosRequired: 0,
          proofOfAccommodation: false,
          returnTicket: false,
          proofOfFunds: false,
          travelInsurance: false,
          medicalCertificate: false,
          policeClearance: false,
          invitationLetter: false,
          employmentLetter: false,
          bankStatements: false
        },
        processingTime: {
          minDays: 0,
          maxDays: 0,
          averageDays: 0,
          expeditedAvailable: false,
          lastUpdated: new Date()
        },
        fees: {},
        entryType: 'multiple',
        lastUpdated: new Date(),
        sourceUrls: ['https://travel.state.gov'],
        notes: 'Canadian citizens do not require a visa for tourist or business visits up to 180 days.'
      },
      {
        id: 'visa-us-gb',
        destinationCountry: 'US',
        sourceCountry: 'GB',
        visaRequired: false,
        availableVisaTypes: [VisaType.TOURIST, VisaType.BUSINESS, VisaType.WORK, VisaType.STUDENT],
        visaFreeDays: 90,
        visaOnArrival: false,
        eVisaAvailable: false,
        etaRequired: true,
        requirements: {
          validPassport: true,
          passportValidityMonths: 6,
          blankPagesRequired: 1,
          applicationForm: true,
          photosRequired: 1,
          proofOfAccommodation: true,
          returnTicket: true,
          proofOfFunds: true,
          travelInsurance: false,
          medicalCertificate: false,
          policeClearance: false,
          invitationLetter: false,
          employmentLetter: false,
          bankStatements: false
        },
        processingTime: {
          minDays: 1,
          maxDays: 3,
          averageDays: 1,
          expeditedAvailable: true,
          expeditedDays: 1,
          lastUpdated: new Date()
        },
        fees: {
          standard: { amount: 21, currency: 'USD' }
        },
        entryType: 'multiple',
        lastUpdated: new Date(),
        sourceUrls: ['https://travel.state.gov', 'https://esta.cbp.dhs.gov'],
        notes: 'UK citizens can travel under the Visa Waiver Program with ESTA authorization.'
      },
      {
        id: 'visa-us-in',
        destinationCountry: 'US',
        sourceCountry: 'IN',
        visaRequired: true,
        availableVisaTypes: [VisaType.TOURIST, VisaType.BUSINESS, VisaType.WORK, VisaType.STUDENT],
        visaFreeDays: 0,
        visaOnArrival: false,
        eVisaAvailable: false,
        etaRequired: false,
        requirements: {
          validPassport: true,
          passportValidityMonths: 6,
          blankPagesRequired: 2,
          applicationForm: true,
          photosRequired: 2,
          proofOfAccommodation: true,
          returnTicket: true,
          proofOfFunds: true,
          minimumFunds: { amount: 1000, currency: 'USD' },
          travelInsurance: true,
          medicalCertificate: false,
          policeClearance: true,
          invitationLetter: false,
          employmentLetter: true,
          bankStatements: true,
          additionalDocuments: ['DS-160 form', 'Interview appointment']
        },
        processingTime: {
          minDays: 30,
          maxDays: 90,
          averageDays: 45,
          expeditedAvailable: true,
          expeditedDays: 15,
          lastUpdated: new Date()
        },
        fees: {
          standard: { amount: 185, currency: 'USD' },
          expedited: { amount: 265, currency: 'USD' }
        },
        entryType: 'multiple',
        validityPeriod: '10 years (B1/B2)',
        maxStayDuration: '6 months per entry',
        lastUpdated: new Date(),
        sourceUrls: ['https://travel.state.gov', 'https://www.ustraveldocs.com/in/'],
        notes: 'Indian citizens require a visa for all visits to the US. Interview required for most visa types.'
      }
    ];

    for (const req of sampleRequirements) {
      this.requirements.set(req.id, req);
    }

    this.logger.info(`Initialized visa requirements database with ${this.requirements.size} entries`);
  }

  /**
   * Get visa requirement for a country pair
   */
  async getRequirement(sourceCountry: string, destinationCountry: string): Promise<VisaRequirement | undefined> {
    const id = this.buildId(sourceCountry, destinationCountry);
    return this.requirements.get(id);
  }

  /**
   * Get all requirements for a destination country
   */
  async getRequirementsForDestination(destinationCountry: string): Promise<VisaRequirement[]> {
    return Array.from(this.requirements.values()).filter(
      r => r.destinationCountry === destinationCountry
    );
  }

  /**
   * Get all requirements for a source country
   */
  async getRequirementsForSource(sourceCountry: string): Promise<VisaRequirement[]> {
    return Array.from(this.requirements.values()).filter(
      r => r.sourceCountry === sourceCountry
    );
  }

  /**
   * Get visa-free destinations for a passport
   */
  async getVisaFreeDestinations(sourceCountry: string): Promise<VisaRequirement[]> {
    return Array.from(this.requirements.values()).filter(
      r => r.sourceCountry === sourceCountry && !r.visaRequired
    );
  }

  /**
   * Get requirements by visa type
   */
  async getByVisaType(visaType: VisaType): Promise<VisaRequirement[]> {
    return Array.from(this.requirements.values()).filter(
      r => r.availableVisaTypes.includes(visaType)
    );
  }

  /**
   * Add or update a visa requirement
   */
  async upsertRequirement(requirement: VisaRequirement): Promise<void> {
    const id = this.buildId(requirement.sourceCountry, requirement.destinationCountry);
    requirement.lastUpdated = new Date();
    this.requirements.set(id, { ...requirement, id });
    this.logger.info(`Upserted visa requirement: ${id}`);
  }

  /**
   * Delete a visa requirement
   */
  async deleteRequirement(id: string): Promise<boolean> {
    return this.requirements.delete(id);
  }

  /**
   * Get requirement checklist for a country pair
   */
  async getChecklist(sourceCountry: string, destinationCountry: string, visaType?: VisaType): Promise<VisaRequirements | undefined> {
    const requirement = await this.getRequirement(sourceCountry, destinationCountry);
    
    if (!requirement) {
      return undefined;
    }

    // If visa type specified, filter requirements accordingly
    if (visaType && requirement.visaRequired) {
      return this.getVisaTypeSpecificRequirements(requirement, visaType);
    }

    return requirement.requirements;
  }

  /**
   * Get visa type specific requirements
   */
  private getVisaTypeSpecificRequirements(
    requirement: VisaRequirement,
    visaType: VisaType
  ): VisaRequirements {
    const baseRequirements = { ...requirement.requirements };

    // Add visa-type specific requirements
    switch (visaType) {
      case VisaType.WORK:
        baseRequirements.employmentLetter = true;
        baseRequirements.policeClearance = true;
        baseRequirements.medicalCertificate = true;
        baseRequirements.additionalDocuments = [
          ...(baseRequirements.additionalDocuments || []),
          'Employment contract',
          'Labor certification',
          'Educational credentials'
        ];
        break;

      case VisaType.STUDENT:
        baseRequirements.proofOfFunds = true;
        baseRequirements.medicalCertificate = true;
        baseRequirements.additionalDocuments = [
          ...(baseRequirements.additionalDocuments || []),
          'I-20 form',
          'SEVIS fee receipt',
          'Academic transcripts'
        ];
        break;

      case VisaType.INVESTOR:
        baseRequirements.proofOfFunds = true;
        baseRequirements.bankStatements = true;
        baseRequirements.additionalDocuments = [
          ...(baseRequirements.additionalDocuments || []),
          'Investment documentation',
          'Business plan',
          'Source of funds evidence'
        ];
        break;

      case VisaType.FAMILY:
        baseRequirements.invitationLetter = true;
        baseRequirements.additionalDocuments = [
          ...(baseRequirements.additionalDocuments || []),
          'Proof of relationship',
          'Sponsor affidavit of support'
        ];
        break;

      case VisaType.DIGITAL_NOMAD:
        baseRequirements.proofOfFunds = true;
        baseRequirements.employmentLetter = true;
        baseRequirements.travelInsurance = true;
        baseRequirements.additionalDocuments = [
          ...(baseRequirements.additionalDocuments || []),
          'Remote work verification',
          'Health insurance coverage'
        ];
        break;

      default:
        break;
    }

    return baseRequirements;
  }

  /**
   * Get processing time estimate
   */
  async getProcessingTime(sourceCountry: string, destinationCountry: string): Promise<ProcessingTimeEstimate | undefined> {
    const requirement = await this.getRequirement(sourceCountry, destinationCountry);
    return requirement?.processingTime;
  }

  /**
   * Get visa fees
   */
  async getVisaFees(sourceCountry: string, destinationCountry: string): Promise<VisaFees | undefined> {
    const requirement = await this.getRequirement(sourceCountry, destinationCountry);
    return requirement?.fees;
  }

  /**
   * Check if visa is required
   */
  async isVisaRequired(sourceCountry: string, destinationCountry: string, stayDays?: number): Promise<boolean> {
    const requirement = await this.getRequirement(sourceCountry, destinationCountry);
    
    if (!requirement) {
      return true; // Assume visa required if no data
    }

    if (requirement.visaRequired) {
      return true;
    }

    // Check if stay exceeds visa-free duration
    if (stayDays && requirement.visaFreeDays && stayDays > requirement.visaFreeDays) {
      return true;
    }

    return false;
  }

  /**
   * Get all requirements count
   */
  getCount(): number {
    return this.requirements.size;
  }

  /**
   * Build requirement ID
   */
  private buildId(sourceCountry: string, destinationCountry: string): string {
    return `visa-${destinationCountry.toLowerCase()}-${sourceCountry.toLowerCase()}`;
  }

  /**
   * Clear all data (for testing)
   */
  clear(): void {
    this.requirements.clear();
  }
}

/**
 * Create a visa requirements database
 */
export function createVisaRequirementsDatabase(logger: TravelLogger): VisaRequirementsDatabase {
  return new VisaRequirementsDatabase(logger);
}

export default VisaRequirementsDatabase;
