/**
 * Casper Travel & Immigration Intelligence System - Unit Tests
 * 
 * Comprehensive test suite for the travel and immigration intelligence system.
 * 
 * @module @casper/travel/tests
 */

import { RateLimiter, createRateLimiter } from '../../src/travel/utils/rate-limiter';
import { PolicyRepository, createPolicyRepository } from '../../src/travel/immigration/policies/repository';
import { VisaRequirementsDatabase, createVisaRequirementsDatabase } from '../../src/travel/visa/requirements/database';
import { VisaProcessingTracker, createVisaProcessingTracker } from '../../src/travel/visa/processing/tracker';
import { QualityOfLifeMetricsAggregator, createQualityOfLifeMetricsAggregator } from '../../src/travel/quality-of-life/metrics/aggregator';
import { PersonalizedQoLScoring, createPersonalizedQoLScoring } from '../../src/travel/quality-of-life/scoring/personalized';
import { RecommendationEngine, createRecommendationEngine } from '../../src/travel/recommendations/engine/recommender';
import {
  ImmigrationPolicy,
  PolicyCategory,
  PolicyChangeType,
  PolicyChangeSeverity,
  VisaType,
  VisaApplicationStatus,
  UserCountryPreferences,
  ClimatePreference,
  TravelLogger,
  RateLimitConfig,
  QualityOfLifeMetrics
} from '../../src/travel/types';

// Mock logger
const mockLogger: TravelLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn()
};

// ============================================================================
// Rate Limiter Tests
// ============================================================================

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;
  const config: RateLimitConfig = {
    requestsPerMinute: 5,
    requestsPerHour: 100,
    requestsPerDay: 1000,
    backoffMultiplier: 2,
    maxBackoffMs: 5000,
    initialDelayMs: 100
  };

  beforeEach(() => {
    rateLimiter = createRateLimiter(config);
  });

  test('should allow requests within limits', async () => {
    expect(await rateLimiter.canMakeRequest()).toBe(true);
  });

  test('should block requests after limit exceeded', async () => {
    for (let i = 0; i < config.requestsPerMinute; i++) {
      rateLimiter.recordRequest();
    }
    expect(await rateLimiter.canMakeRequest()).toBe(false);
  });

  test('should track request counts correctly', () => {
    rateLimiter.recordRequest();
    rateLimiter.recordRequest();
    const status = rateLimiter.getStatus();
    expect(status.requestsLastMinute).toBe(2);
    expect(status.requestsLastHour).toBe(2);
    expect(status.requestsLastDay).toBe(2);
  });

  test('should handle backoff mode', () => {
    rateLimiter.enterBackoff();
    expect(rateLimiter.getStatus().isBackoff).toBe(true);
    rateLimiter.exitBackoff();
    expect(rateLimiter.getStatus().isBackoff).toBe(false);
  });

  test('should reset correctly', () => {
    rateLimiter.recordRequest();
    rateLimiter.recordRequest();
    rateLimiter.reset();
    const status = rateLimiter.getStatus();
    expect(status.requestsLastMinute).toBe(0);
    expect(status.isBackoff).toBe(false);
  });

  test('should update config', () => {
    rateLimiter.updateConfig({ requestsPerMinute: 10 });
    const status = rateLimiter.getStatus();
    expect(status).toBeDefined();
  });
});

// ============================================================================
// Policy Repository Tests
// ============================================================================

describe('PolicyRepository', () => {
  let repository: PolicyRepository;

  beforeEach(() => {
    repository = createPolicyRepository(mockLogger);
  });

  const createTestPolicy = (id: string, content: string): ImmigrationPolicy => ({
    id,
    countryCode: 'US',
    title: 'Test Policy',
    description: 'Test Description',
    category: PolicyCategory.WORK_PERMIT,
    effectiveDate: new Date(),
    sourceUrl: 'https://example.com',
    content,
    language: 'en',
    version: 1,
    metadata: {
      tags: ['test'],
      confidenceScore: 0.9,
      verified: false
    },
    createdAt: new Date(),
    updatedAt: new Date()
  });

  test('should save and retrieve policy', async () => {
    const policy = createTestPolicy('test-1', 'Test content');
    await repository.savePolicy(policy);
    const retrieved = await repository.getPolicy('test-1');
    expect(retrieved).toBeDefined();
    expect(retrieved?.id).toBe('test-1');
  });

  test('should get policies by country', async () => {
    await repository.savePolicy(createTestPolicy('us-1', 'US Policy 1'));
    await repository.savePolicy(createTestPolicy('us-2', 'US Policy 2'));
    const policies = await repository.getPoliciesByCountry('US');
    expect(policies.length).toBe(2);
  });

  test('should get policies by category', async () => {
    const policy = createTestPolicy('work-1', 'Work Policy');
    policy.category = PolicyCategory.WORK_PERMIT;
    await repository.savePolicy(policy);
    const policies = await repository.getPoliciesByCategory(PolicyCategory.WORK_PERMIT);
    expect(policies.length).toBe(1);
  });

  test('should detect new policies', async () => {
    const newPolicies = [createTestPolicy('new-1', 'New Policy')];
    const result = await repository.detectChanges(newPolicies);
    expect(result.newPolicies.length).toBe(1);
    expect(result.changes.length).toBe(1);
    expect(result.changes[0].changeType).toBe(PolicyChangeType.NEW);
  });

  test('should detect updated policies', async () => {
    const existing = createTestPolicy('existing-1', 'Original content');
    await repository.savePolicy(existing);

    const updated = createTestPolicy('existing-1', 'Updated content');
    const result = await repository.detectChanges([updated]);
    expect(result.updatedPolicies.length).toBe(1);
    expect(result.changes.length).toBe(1);
    expect(result.changes[0].changeType).toBe(PolicyChangeType.AMENDED);
  });

  test('should detect revoked policies', async () => {
    const existing = createTestPolicy('revoked-1', 'To be revoked');
    await repository.savePolicy(existing);

    const result = await repository.detectChanges([]);
    expect(result.changes.length).toBe(1);
    expect(result.changes[0].changeType).toBe(PolicyChangeType.REVOKED);
  });

  test('should track policy history', async () => {
    const policy = createTestPolicy('history-1', 'Version 1');
    await repository.savePolicy(policy);

    policy.content = 'Version 2';
    await repository.savePolicy(policy);

    const history = await repository.getPolicyHistory('history-1');
    expect(history.length).toBe(1);
    expect(history[0].content).toBe('Version 1');
  });

  test('should save and retrieve changes', async () => {
    const policy = createTestPolicy('changes-1', 'Test');
    // Do not pre-save: detectChanges should detect this as a new policy
    const result = await repository.detectChanges([policy]);
    await repository.saveChanges(result.changes);

    const changes = await repository.getPolicyChanges('changes-1');
    expect(changes.length).toBe(1);
  });

  test('should delete policy', async () => {
    const policy = createTestPolicy('delete-1', 'To delete');
    await repository.savePolicy(policy);
    const deleted = await repository.deletePolicy('delete-1');
    expect(deleted).toBe(true);
    const retrieved = await repository.getPolicy('delete-1');
    expect(retrieved).toBeUndefined();
  });

  test('should return policy count', () => {
    expect(repository.getPolicyCount()).toBe(0);
  });

  test('should clear all data', () => {
    repository.savePolicy(createTestPolicy('clear-1', 'Test'));
    repository.clear();
    expect(repository.getPolicyCount()).toBe(0);
  });
});

// ============================================================================
// Visa Requirements Database Tests
// ============================================================================

describe('VisaRequirementsDatabase', () => {
  let database: VisaRequirementsDatabase;

  beforeEach(() => {
    database = createVisaRequirementsDatabase(mockLogger);
  });

  test('should initialize with sample data', () => {
    expect(database.getCount()).toBeGreaterThan(0);
  });

  test('should get requirement for country pair', async () => {
    const req = await database.getRequirement('CA', 'US');
    expect(req).toBeDefined();
  });

  test('should get requirements for destination', async () => {
    const reqs = await database.getRequirementsForDestination('US');
    expect(reqs.length).toBeGreaterThan(0);
  });

  test('should get requirements for source', async () => {
    const reqs = await database.getRequirementsForSource('CA');
    expect(reqs.length).toBeGreaterThan(0);
  });

  test('should get visa-free destinations', async () => {
    const reqs = await database.getVisaFreeDestinations('CA');
    expect(reqs.length).toBeGreaterThan(0);
  });

  test('should check if visa is required', async () => {
    const required = await database.isVisaRequired('IN', 'US');
    expect(required).toBe(true);
  });

  test('should check if visa is not required', async () => {
    const required = await database.isVisaRequired('CA', 'US');
    expect(required).toBe(false);
  });

  test('should get checklist', async () => {
    const checklist = await database.getChecklist('IN', 'US', VisaType.WORK);
    expect(checklist).toBeDefined();
    expect(checklist?.employmentLetter).toBe(true);
  });

  test('should get processing time', async () => {
    const time = await database.getProcessingTime('IN', 'US');
    expect(time).toBeDefined();
    expect(time?.averageDays).toBeGreaterThan(0);
  });

  test('should get visa fees', async () => {
    const fees = await database.getVisaFees('IN', 'US');
    expect(fees).toBeDefined();
    expect(fees?.standard).toBeDefined();
  });

  test('should upsert requirement', async () => {
    const newReq = {
      id: 'visa-test-new',
      destinationCountry: 'TEST',
      sourceCountry: 'TEST',
      visaRequired: true,
      availableVisaTypes: [VisaType.TOURIST],
      visaOnArrival: false,
      eVisaAvailable: false,
      etaRequired: false,
      requirements: {
        validPassport: true,
        applicationForm: true,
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
        minDays: 10,
        maxDays: 20,
        averageDays: 15,
        expeditedAvailable: false,
        lastUpdated: new Date()
      },
      fees: {},
      entryType: 'single',
      lastUpdated: new Date(),
      sourceUrls: []
    };
    await database.upsertRequirement(newReq);
    const retrieved = await database.getRequirement('TEST', 'TEST');
    expect(retrieved).toBeDefined();
  });

  test('should clear data', () => {
    database.clear();
    expect(database.getCount()).toBe(0);
  });
});

// ============================================================================
// Visa Processing Tracker Tests
// ============================================================================

describe('VisaProcessingTracker', () => {
  let tracker: VisaProcessingTracker;

  beforeEach(() => {
    tracker = createVisaProcessingTracker(mockLogger);
  });

  const createTestApplication = () => ({
    id: 'app-1',
    userId: 'user-1',
    visaRequirementId: 'visa-us-in',
    status: VisaApplicationStatus.DRAFT,
    documentsSubmitted: [],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  test('should create application', async () => {
    const app = createTestApplication();
    const created = await tracker.createApplication(app);
    expect(created.status).toBe(VisaApplicationStatus.DRAFT);
  });

  test('should get application by ID', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    const retrieved = await tracker.getApplication('app-1');
    expect(retrieved).toBeDefined();
  });

  test('should get applications by user', async () => {
    await tracker.createApplication(createTestApplication());
    const apps = await tracker.getApplicationsByUser('user-1');
    expect(apps.length).toBe(1);
  });

  test('should update status', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    const update = await tracker.updateStatus('app-1', VisaApplicationStatus.SUBMITTED);
    expect(update.newStatus).toBe(VisaApplicationStatus.SUBMITTED);
  });

  test('should add documents', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    await tracker.addDocuments('app-1', ['passport', 'photo']);
    const retrieved = await tracker.getApplication('app-1');
    expect(retrieved?.documentsSubmitted.length).toBe(2);
  });

  test('should get status history', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    await tracker.updateStatus('app-1', VisaApplicationStatus.SUBMITTED);
    const history = await tracker.getStatusHistory('app-1');
    expect(history.length).toBe(1);
  });

  test('should get applications by status', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    const apps = await tracker.getApplicationsByStatus(VisaApplicationStatus.DRAFT);
    expect(apps.length).toBe(1);
  });

  test('should delete application', async () => {
    const app = createTestApplication();
    await tracker.createApplication(app);
    const deleted = await tracker.deleteApplication('app-1');
    expect(deleted).toBe(true);
  });

  test('should clear data', () => {
    tracker.createApplication(createTestApplication());
    tracker.clear();
  });
});

// ============================================================================
// Quality of Life Metrics Tests
// ============================================================================

describe('QualityOfLifeMetricsAggregator', () => {
  let aggregator: QualityOfLifeMetricsAggregator;

  beforeEach(() => {
    aggregator = createQualityOfLifeMetricsAggregator(mockLogger);
  });

  test('should initialize with sample data', () => {
    expect(aggregator.getCount()).toBeGreaterThan(0);
  });

  test('should get metrics by location', async () => {
    const metrics = await aggregator.getMetrics('new-york-us');
    expect(metrics).toBeDefined();
  });

  test('should get metrics by country', async () => {
    const metrics = await aggregator.getMetricsByCountry('US');
    expect(metrics.length).toBeGreaterThan(0);
  });

  test('should get metrics by city', async () => {
    const metrics = await aggregator.getMetricsByCity('London');
    expect(metrics.length).toBeGreaterThan(0);
  });

  test('should get all metrics', async () => {
    const metrics = await aggregator.getAllMetrics();
    expect(metrics.length).toBeGreaterThan(0);
  });

  test('should upsert metrics', async () => {
    const newMetrics: QualityOfLifeMetrics = {
      locationId: 'test-city-test',
      locationName: 'Test City',
      countryCode: 'TEST',
      overallIndex: 70,
      healthcareIndex: 75,
      safetyIndex: 80,
      pollutionIndex: 20,
      climateIndex: 65,
      trafficIndex: 30,
      propertyPriceToIncomeRatio: 6,
      healthCareIndex: 75,
      educationIndex: 70,
      environmentIndex: 65,
      economyIndex: 70,
      freedomIndex: 75,
      happinessIndex: 70,
      workLifeBalanceIndex: 65,
      internetQualityIndex: 70,
      englishProficiencyIndex: 80,
      details: {
        healthcare: {
          index: 75,
          systemQuality: 80,
          workerCompetence: 85,
          cost: 50,
          equipmentModernity: 75,
          staffFriendliness: 70,
          waitingTime: 40,
          accuracyCompleteness: 75
        },
        safety: {
          index: 80,
          crimeLevel: 20,
          safetyWalkingDay: 85,
          safetyWalkingNight: 70,
          worriesMugged: 15,
          worriesCarStolen: 10,
          worriesAttacked: 15,
          worriesInsulted: 10,
          worriesPhysicalAttack: 10,
          problemDrugs: 20,
          problemPropertyCrimes: 25,
          problemViolentCrimes: 15,
          problemCorruption: 20
        },
        pollution: {
          index: 20,
          airPollution: 25,
          waterPollution: 15,
          noisePollution: 30,
          lightPollution: 25,
          greenAreasSatisfaction: 70,
          cleanTolerant: 75,
          cleanWaterAccess: 85
        },
        education: {
          index: 70,
          publicSchoolQuality: 65,
          universityQuality: 75,
          educationSpending: 60,
          pisaScores: 70
        },
        environment: {
          index: 65,
          airQuality: 70,
          waterQuality: 75,
          greenSpaceAccess: 60,
          wasteManagement: 65,
          environmentalPolicy: 70
        }
      },
      sources: ['Test'],
      lastUpdated: new Date()
    };
    await aggregator.upsertMetrics(newMetrics);
    const retrieved = await aggregator.getMetrics('test-city-test');
    expect(retrieved).toBeDefined();
  });

  test('should clear data', () => {
    aggregator.clear();
    expect(aggregator.getCount()).toBe(0);
  });
});

// ============================================================================
// Personalized QoL Scoring Tests
// ============================================================================

describe('PersonalizedQoLScoring', () => {
  let scoring: PersonalizedQoLScoring;

  beforeEach(() => {
    scoring = createPersonalizedQoLScoring(mockLogger);
  });

  const createTestMetrics = (): QualityOfLifeMetrics => ({
    locationId: 'test-city',
    locationName: 'Test City',
    countryCode: 'TEST',
    overallIndex: 70,
    healthcareIndex: 75,
    safetyIndex: 80,
    pollutionIndex: 20,
    climateIndex: 65,
    trafficIndex: 30,
    propertyPriceToIncomeRatio: 6,
    healthCareIndex: 75,
    educationIndex: 70,
    environmentIndex: 65,
    economyIndex: 70,
    freedomIndex: 75,
    happinessIndex: 70,
    workLifeBalanceIndex: 65,
    internetQualityIndex: 70,
    englishProficiencyIndex: 80,
    details: {
      healthcare: {
        index: 75,
        systemQuality: 80,
        workerCompetence: 85,
        cost: 50,
        equipmentModernity: 75,
        staffFriendliness: 70,
        waitingTime: 40,
        accuracyCompleteness: 75
      },
      safety: {
        index: 80,
        crimeLevel: 20,
        safetyWalkingDay: 85,
        safetyWalkingNight: 70,
        worriesMugged: 15,
        worriesCarStolen: 10,
        worriesAttacked: 15,
        worriesInsulted: 10,
        worriesPhysicalAttack: 10,
        problemDrugs: 20,
        problemPropertyCrimes: 25,
        problemViolentCrimes: 15,
        problemCorruption: 20
      },
      pollution: {
        index: 20,
        airPollution: 25,
        waterPollution: 15,
        noisePollution: 30,
        lightPollution: 25,
        greenAreasSatisfaction: 70,
        cleanTolerant: 75,
        cleanWaterAccess: 85
      },
      education: {
        index: 70,
        publicSchoolQuality: 65,
        universityQuality: 75,
        educationSpending: 60,
        pisaScores: 70
      },
      environment: {
        index: 65,
        airQuality: 70,
        waterQuality: 75,
        greenSpaceAccess: 60,
        wasteManagement: 65,
        environmentalPolicy: 70
      }
    },
    sources: ['Test'],
    lastUpdated: new Date()
  });

  test('should calculate personalized score', async () => {
    const metrics = createTestMetrics();
    const score = await scoring.calculateScore(metrics);
    expect(score.overallScore).toBeGreaterThan(0);
    expect(score.overallScore).toBeLessThanOrEqual(100);
    expect(Object.keys(score.categoryScores).length).toBeGreaterThan(0);
  });

  test('should use custom priorities', async () => {
    const metrics = createTestMetrics();
    const customPriorities = {
      healthcare: 0.5,
      safety: 0.3,
      costOfLiving: 0.1,
      climate: 0.05,
      education: 0.05,
      environment: 0,
      careerOpportunities: 0,
      socialLife: 0,
      englishProficiency: 0,
      internetQuality: 0
    };
    const score = await scoring.calculateScore(metrics, customPriorities);
    expect(score.overallScore).toBeGreaterThan(0);
  });

  test('should compare multiple locations', async () => {
    const metricsList = [createTestMetrics(), createTestMetrics()];
    metricsList[1].locationId = 'test-city-2';
    metricsList[1].overallIndex = 80;
    
    const scores = await scoring.compareLocations(metricsList);
    expect(scores.length).toBe(2);
    expect(scores[0].overallScore).toBeGreaterThanOrEqual(scores[1].overallScore);
  });
});

// ============================================================================
// Recommendation Engine Tests
// ============================================================================

describe('RecommendationEngine', () => {
  let engine: RecommendationEngine;

  beforeEach(() => {
    engine = createRecommendationEngine(mockLogger);
  });

  test('should generate recommendations', async () => {
    const preferences: UserCountryPreferences = {
      userId: 'user-1',
      currentCountry: 'IN',
      targetCountries: ['US', 'CA', 'GB'],
      climatePreferences: [ClimatePreference.TEMPERATE],
      visaRequirements: {
        visaFreeRequired: false,
        willingToApplyVisa: true,
        digitalNomadVisaInterest: false,
        workVisaSponsorshipNeeded: true
      },
      lifestylePriorities: {
        careerGrowth: 8,
        workLifeBalance: 7,
        socialActivities: 5,
        outdoorActivities: 6,
        culturalExperiences: 7,
        nightlife: 4,
        natureAccess: 6,
        urbanLiving: 7,
        quietLiving: 3
      },
      remoteWork: true,
      healthcareImportance: 8,
      safetyImportance: 7,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const recommendations = await engine.generateRecommendations(
      preferences,
      [],
      [],
      []
    );

    expect(recommendations.length).toBeGreaterThan(0);
  });

  test('should exclude specified countries', async () => {
    const preferences: UserCountryPreferences = {
      userId: 'user-1',
      currentCountry: 'IN',
      targetCountries: ['US', 'CA'],
      excludedCountries: ['US'],
      climatePreferences: [ClimatePreference.TEMPERATE],
      visaRequirements: {
        visaFreeRequired: false,
        willingToApplyVisa: true,
        digitalNomadVisaInterest: false,
        workVisaSponsorshipNeeded: true
      },
      lifestylePriorities: {
        careerGrowth: 8,
        workLifeBalance: 7,
        socialActivities: 5,
        outdoorActivities: 6,
        culturalExperiences: 7,
        nightlife: 4,
        natureAccess: 6,
        urbanLiving: 7,
        quietLiving: 3
      },
      remoteWork: true,
      healthcareImportance: 8,
      safetyImportance: 7,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const recommendations = await engine.generateRecommendations(
      preferences,
      [],
      [],
      []
    );

    const hasUS = recommendations.some(r => r.countryCode === 'US');
    expect(hasUS).toBe(false);
  });
});
