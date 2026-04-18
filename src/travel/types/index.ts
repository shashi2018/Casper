/**
 * Casper Travel & Immigration Intelligence System - Type Definitions
 * 
 * Core type definitions for the travel and immigration intelligence system.
 * 
 * @module @casper/travel/types
 */

// ============================================================================
// Immigration Policy Types
// ============================================================================

/**
 * Immigration policy category
 */
export enum PolicyCategory {
  VISA_FREE_ENTRY = 'visa_free_entry',
  WORK_PERMIT = 'work_permit',
  STUDENT_VISA = 'student_visa',
  FAMILY_REUNIFICATION = 'family_reunification',
  PERMANENT_RESIDENCY = 'permanent_residency',
  CITIZENSHIP = 'citizenship',
  ASYLUM_REFUGEE = 'asylum_refugee',
  BUSINESS_INVESTOR = 'business_investor',
  DIGITAL_NOMAD = 'digital_nomad',
  RETIREMENT = 'retirement',
  TRANSIT = 'transit',
  HEALTHCARE = 'healthcare',
  TAXATION = 'taxation',
  CUSTOMS = 'customs'
}

/**
 * Policy change type
 */
export enum PolicyChangeType {
  NEW = 'new',
  AMENDED = 'amended',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
  EXTENDED = 'extended'
}

/**
 * Severity level for policy changes
 */
export enum PolicyChangeSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

/**
 * Immigration policy document
 */
export interface ImmigrationPolicy {
  /** Unique policy identifier */
  id: string;
  /** Country code (ISO 3166-1 alpha-2) */
  countryCode: string;
  /** Policy title */
  title: string;
  /** Policy description */
  description: string;
  /** Policy category */
  category: PolicyCategory;
  /** Effective date */
  effectiveDate: Date;
  /** Expiration date (if applicable) */
  expirationDate?: Date;
  /** Source URL */
  sourceUrl: string;
  /** Official document reference number */
  referenceNumber?: string;
  /** Policy content (full text or summary) */
  content: string;
  /** Language code (ISO 639-1) */
  language: string;
  /** Version number */
  version: number;
  /** Parent policy ID (for amendments) */
  parentPolicyId?: string;
  /** Metadata */
  metadata: PolicyMetadata;
  /** Created timestamp */
  createdAt: Date;
  /** Last updated timestamp */
  updatedAt: Date;
}

/**
 * Policy metadata
 */
export interface PolicyMetadata {
  /** Tags for categorization */
  tags: string[];
  /** Affected nationalities */
  affectedNationalities?: string[];
  /** Requirements summary */
  requirements?: string[];
  /** Related policies */
  relatedPolicies?: string[];
  /** Confidence score (0-1) */
  confidenceScore: number;
  /** Verification status */
  verified: boolean;
  /** Last verified date */
  lastVerifiedDate?: Date;
}

/**
 * Policy change notification
 */
export interface PolicyChange {
  /** Unique change identifier */
  id: string;
  /** Policy ID */
  policyId: string;
  /** Change type */
  changeType: PolicyChangeType;
  /** Severity level */
  severity: PolicyChangeSeverity;
  /** Summary of changes */
  summary: string;
  /** Detailed description */
  details: string;
  /** Previous version content (if applicable) */
  previousContent?: string;
  /** New version content */
  newContent: string;
  /** Detected timestamp */
  detectedAt: Date;
  /** Published timestamp */
  publishedAt?: Date;
  /** Affected users count */
  affectedUsersCount?: number;
}

/**
 * Policy research query
 */
export interface PolicyResearchQuery {
  /** Query identifier */
  id: string;
  /** User ID */
  userId: string;
  /** Target country codes */
  targetCountries: string[];
  /** Source country code */
  sourceCountry: string;
  /** Categories of interest */
  categories: PolicyCategory[];
  /** Keywords for search */
  keywords?: string[];
  /** Date range */
  dateRange?: {
    start: Date;
    end: Date;
  };
  /** Created timestamp */
  createdAt: Date;
}

// ============================================================================
// Visa Requirement Types
// ============================================================================

/**
 * Visa type classification
 */
export enum VisaType {
  TOURIST = 'tourist',
  BUSINESS = 'business',
  WORK = 'work',
  STUDENT = 'student',
  TRANSIT = 'transit',
  FAMILY = 'family',
  MEDICAL = 'medical',
  JOURNALIST = 'journalist',
  DIPLOMATIC = 'diplomatic',
  INVESTOR = 'investor',
  DIGITAL_NOMAD = 'digital_nomad',
  RETIREMENT = 'retirement',
  PERMANENT_RESIDENT = 'permanent_resident',
  REFUGEE = 'refugee',
  ASYLUM = 'asylum'
}

/**
 * Visa requirement for a country pair
 */
export interface VisaRequirement {
  /** Unique identifier */
  id: string;
  /** Destination country code */
  destinationCountry: string;
  /** Source country code (passport holder) */
  sourceCountry: string;
  /** Visa required flag */
  visaRequired: boolean;
  /** Visa types available */
  availableVisaTypes: VisaType[];
  /** Visa-free duration (days) */
  visaFreeDays?: number;
  /** Visa on arrival available */
  visaOnArrival: boolean;
  /** E-visa available */
  eVisaAvailable: boolean;
  /** ETA (Electronic Travel Authorization) required */
  etaRequired: boolean;
  /** Requirements summary */
  requirements: VisaRequirements;
  /** Processing time estimates */
  processingTime: ProcessingTimeEstimate;
  /** Fees */
  fees: VisaFees;
  /** Validity period */
  validityPeriod?: string;
  /** Maximum stay duration */
  maxStayDuration?: string;
  /** Entry type allowed */
  entryType: 'single' | 'double' | 'multiple';
  /** Last updated */
  lastUpdated: Date;
  /** Source URLs */
  sourceUrls: string[];
  /** Notes */
  notes?: string;
}

/**
 * Visa requirements checklist
 */
export interface VisaRequirements {
  /** Valid passport required */
  validPassport: boolean;
  /** Minimum passport validity (months) */
  passportValidityMonths?: number;
  /** Blank pages required */
  blankPagesRequired?: number;
  /** Application form required */
  applicationForm: boolean;
  /** Photos required */
  photosRequired?: number;
  /** Proof of accommodation */
  proofOfAccommodation: boolean;
  /** Return ticket required */
  returnTicket: boolean;
  /** Proof of funds */
  proofOfFunds: boolean;
  /** Minimum funds amount */
  minimumFunds?: {
    amount: number;
    currency: string;
  };
  /** Travel insurance required */
  travelInsurance: boolean;
  /** Medical certificate required */
  medicalCertificate: boolean;
  /** Police clearance required */
  policeClearance: boolean;
  /** Invitation letter required */
  invitationLetter: boolean;
  /** Employment letter required */
  employmentLetter: boolean;
  /** Bank statements required */
  bankStatements: boolean;
  /** Additional documents */
  additionalDocuments?: string[];
}

/**
 * Processing time estimate
 */
export interface ProcessingTimeEstimate {
  /** Minimum processing days */
  minDays: number;
  /** Maximum processing days */
  maxDays: number;
  /** Average processing days */
  averageDays: number;
  /** Expedited processing available */
  expeditedAvailable: boolean;
  /** Expedited processing days */
  expeditedDays?: number;
  /** Last updated */
  lastUpdated: Date;
}

/**
 * Visa fees
 */
export interface VisaFees {
  /** Standard fee */
  standard?: {
    amount: number;
    currency: string;
  };
  /** Expedited fee */
  expedited?: {
    amount: number;
    currency: string;
  };
  /** Service fee (if using agency) */
  service?: {
    amount: number;
    currency: string;
  };
}

/**
 * Visa application tracking
 */
export interface VisaApplication {
  /** Application ID */
  id: string;
  /** User ID */
  userId: string;
  /** Visa requirement ID */
  visaRequirementId: string;
  /** Application status */
  status: VisaApplicationStatus;
  /** Submission date */
  submittedAt?: Date;
  /** Expected decision date */
  expectedDecisionDate?: Date;
  /** Actual decision date */
  decisionDate?: Date;
  /** Application reference number */
  referenceNumber?: string;
  /** Documents submitted */
  documentsSubmitted: string[];
  /** Notes */
  notes?: string;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
}

/**
 * Visa application status
 */
export enum VisaApplicationStatus {
  DRAFT = 'draft',
  DOCUMENTS_PREPARING = 'documents_preparing',
  READY_TO_SUBMIT = 'ready_to_submit',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  ADDITIONAL_INFO_REQUESTED = 'additional_info_requested',
  INTERVIEW_SCHEDULED = 'interview_scheduled',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn'
}

// ============================================================================
// Cost of Living Types
// ============================================================================

/**
 * Cost of living data for a city
 */
export interface CostOfLivingData {
  /** City identifier */
  cityId: string;
  /** City name */
  cityName: string;
  /** Country code */
  countryCode: string;
  /** Currency code */
  currencyCode: string;
  /** Cost index (relative to New York = 100) */
  costIndex: number;
  /** Rent index */
  rentIndex: number;
  /** Cost of living plus rent index */
  costPlusRentIndex: number;
  /** Groceries index */
  groceriesIndex: number;
  /** Restaurant price index */
  restaurantIndex: number;
  /** Local purchasing power index */
  purchasingPowerIndex: number;
  /** Category breakdowns */
  categories: CostCategoryBreakdown;
  /** Data source */
  source: string;
  /** Last updated */
  lastUpdated: Date;
  /** Sample size */
  sampleSize: number;
}

/**
 * Cost category breakdown
 */
export interface CostCategoryBreakdown {
  /** Housing costs */
  housing: HousingCosts;
  /** Food costs */
  food: FoodCosts;
  /** Transportation costs */
  transportation: TransportationCosts;
  /** Utilities costs */
  utilities: UtilitiesCosts;
  /** Healthcare costs */
  healthcare: HealthcareCosts;
  /** Entertainment costs */
  entertainment: EntertainmentCosts;
  /** Clothing costs */
  clothing: ClothingCosts;
  /** Education costs */
  education: EducationCosts;
  /** Miscellaneous costs */
  miscellaneous: MiscellaneousCosts;
}

/**
 * Housing costs
 */
export interface HousingCosts {
  /** Apartment rent (1 bedroom, city center) */
  rentCityCenter1BR: number;
  /** Apartment rent (1 bedroom, outside center) */
  rentOutsideCenter1BR: number;
  /** Apartment rent (3 bedroom, city center) */
  rentCityCenter3BR: number;
  /** Apartment rent (3 bedroom, outside center) */
  rentOutsideCenter3BR: number;
  /** Price per sqm (city center) */
  pricePerSqmCityCenter: number;
  /** Price per sqm (outside center) */
  pricePerSqmOutsideCenter: number;
  /** Mortgage interest rate (%) */
  mortgageInterestRate: number;
}

/**
 * Food costs
 */
export interface FoodCosts {
  /** Meal (inexpensive restaurant) */
  mealInexpensive: number;
  /** Meal for 2 (mid-range restaurant) */
  mealMidRange2People: number;
  /** McMeal at McDonald's */
  mcMeal: number;
  /** Domestic beer (0.5L draught) */
  domesticBeer: number;
  /** Imported beer (0.33L bottle) */
  importedBeer: number;
  /** Cappuccino */
  cappuccino: number;
  /** Coke/Pepsi (0.33L) */
  cokePepsi: number;
  /** Water (0.33L) */
  water: number;
  /** Milk (1L) */
  milk: number;
  /** Bread (500g) */
  bread: number;
  /** Rice (1kg) */
  rice: number;
  /** Eggs (12) */
  eggs: number;
  /** Cheese (1kg) */
  cheese: number;
  /** Chicken (1kg) */
  chicken: number;
  /** Beef (1kg) */
  beef: number;
  /** Apples (1kg) */
  apples: number;
  /** Bananas (1kg) */
  bananas: number;
  /** Oranges (1kg) */
  oranges: number;
  /** Tomatoes (1kg) */
  tomatoes: number;
  /** Potatoes (1kg) */
  potatoes: number;
  /** Onions (1kg) */
  onions: number;
  /** Water (1.5L bottle) */
  waterBottle: number;
  /** Wine (mid-range bottle) */
  wine: number;
  /** Local beer (0.5L) */
  localBeer: number;
  /** Imported beer (0.33L) */
  importedBeerStore: number;
  /** Cigarettes (20 pack) */
  cigarettes: number;
}

/**
 * Transportation costs
 */
export interface TransportationCosts {
  /** One-way ticket (local transport) */
  oneWayTicket: number;
  /** Monthly pass */
  monthlyPass: number;
  /** Taxi start (normal tariff) */
  taxiStart: number;
  /** Taxi (1km) */
  taxi1km: number;
  /** Taxi (1 hour waiting) */
  taxiWaiting1Hour: number;
  /** Gasoline (1L) */
  gasoline: number;
  /** Volkswagen Golf (1.4, 90kW) */
  volkswagenGolf: number;
  /** Toyota Corolla (1.6, 85kW) */
  toyotaCorolla: number;
}

/**
 * Utilities costs
 */
export interface UtilitiesCosts {
  /** Basic utilities (85m2 apartment) */
  basicUtilities: number;
  /** Mobile phone (1 min prepaid) */
  mobilePrepaid: number;
  /** Internet (60 Mbps, unlimited) */
  internet: number;
}

/**
 * Healthcare costs
 */
export interface HealthcareCosts {
  /** Doctor visit (private) */
  doctorVisit: number;
  /** Dentist visit */
  dentistVisit: number;
  /** Optometrist visit */
  optometristVisit: number;
  /** Cold medicine (6 days) */
  coldMedicine: number;
  /** Antibiotics (12 doses) */
  antibiotics: number;
  /** Gym membership (monthly) */
  gymMembership: number;
  /** Tennis court rent (1 hour) */
  tennisCourtRent: number;
  /** Cinema ticket */
  cinemaTicket: number;
}

/**
 * Entertainment costs
 */
export interface EntertainmentCosts {
  /** Fitness club (monthly) */
  fitnessClub: number;
  /** Tennis court rental (1 hour) */
  tennisRental: number;
  /** Cinema (international release) */
  cinema: number;
  /** Theater ticket */
  theaterTicket: number;
  /** Concert ticket */
  concertTicket: number;
}

/**
 * Clothing costs
 */
export interface ClothingCosts {
  /** Jeans (Levis 501) */
  jeans: number;
  /** Summer dress (chain store) */
  summerDress: number;
  /** Running shoes (Nike) */
  runningShoes: number;
  /** Leather business shoes */
  leatherShoes: number;
}

/**
 * Education costs
 */
export interface EducationCosts {
  /** Preschool (monthly, private) */
  preschoolMonthly: number;
  /** International primary school (yearly) */
  internationalPrimarySchool: number;
}

/**
 * Miscellaneous costs
 */
export interface MiscellaneousCosts {
  /** Pair of jeans */
  jeans: number;
  /** Summer dress */
  summerDress: number;
  /** Nike running shoes */
  nikeShoes: number;
  /** Leather shoes */
  leatherShoes: number;
}

/**
 * Currency exchange rate
 */
export interface ExchangeRate {
  /** Base currency code */
  baseCurrency: string;
  /** Target currency code */
  targetCurrency: string;
  /** Exchange rate */
  rate: number;
  /** Inverse rate */
  inverseRate: number;
  /** Last updated */
  lastUpdated: Date;
  /** Source */
  source: string;
}

/**
 * Cost comparison result
 */
export interface CostComparison {
  /** Source city */
  sourceCity: string;
  /** Target city */
  targetCity: string;
  /** Cost difference percentage */
  costDifferencePercent: number;
  /** Rent difference percentage */
  rentDifferencePercent: number;
  /** Cost plus rent difference percentage */
  costPlusRentDifferencePercent: number;
  /** Category comparisons */
  categoryComparisons: CategoryComparison[];
  /** Monthly budget estimate (target city) */
  monthlyBudgetEstimate: MonthlyBudgetEstimate;
  /** Comparison date */
  comparedAt: Date;
}

/**
 * Category comparison
 */
export interface CategoryComparison {
  /** Category name */
  category: string;
  /** Source city cost */
  sourceCost: number;
  /** Target city cost */
  targetCost: number;
  /** Difference percentage */
  differencePercent: number;
}

/**
 * Monthly budget estimate
 */
export interface MonthlyBudgetEstimate {
  /** Single person estimate */
  singlePerson: {
    total: number;
    currency: string;
    breakdown: Record<string, number>;
  };
  /** Family of four estimate */
  familyOfFour: {
    total: number;
    currency: string;
    breakdown: Record<string, number>;
  };
  /** Excludes rent */
  excludesRent: boolean;
}

// ============================================================================
// Quality of Life Types
// ============================================================================

/**
 * Quality of life metrics for a city/country
 */
export interface QualityOfLifeMetrics {
  /** Location identifier */
  locationId: string;
  /** Location name */
  locationName: string;
  /** Country code */
  countryCode: string;
  /** Overall quality of life index */
  overallIndex: number;
  /** Healthcare index */
  healthcareIndex: number;
  /** Safety index */
  safetyIndex: number;
  /** Pollution index (lower is better) */
  pollutionIndex: number;
  /** Climate index */
  climateIndex: number;
  /** Traffic commute index (lower is better) */
  trafficIndex: number;
  /** Property price to income ratio */
  propertyPriceToIncomeRatio: number;
  /** Healthcare index */
  healthCareIndex: number;
  /** Education index */
  educationIndex: number;
  /** Environment index */
  environmentIndex: number;
  /** Economy index */
  economyIndex: number;
  /** Freedom index */
  freedomIndex: number;
  /** Happiness index */
  happinessIndex: number;
  /** Work-life balance index */
  workLifeBalanceIndex: number;
  /** Internet quality index */
  internetQualityIndex: number;
  /** English proficiency index */
  englishProficiencyIndex: number;
  /** Detailed metrics */
  details: QualityOfLifeDetails;
  /** Data sources */
  sources: string[];
  /** Last updated */
  lastUpdated: Date;
}

/**
 * Quality of life details
 */
export interface QualityOfLifeDetails {
  /** Healthcare details */
  healthcare: HealthcareDetails;
  /** Safety details */
  safety: SafetyDetails;
  /** Pollution details */
  pollution: PollutionDetails;
  /** Education details */
  education: EducationDetails;
  /** Environment details */
  environment: EnvironmentDetails;
}

/**
 * Healthcare details
 */
export interface HealthcareDetails {
  /** Overall healthcare index */
  index: number;
  /** Healthcare system quality */
  systemQuality: number;
  /** Competence of healthcare workers */
  workerCompetence: number;
  /** Cost of healthcare */
  cost: number;
  /** Equipment modernity */
  equipmentModernity: number;
  /** Staff friendliness */
  staffFriendliness: number;
  /** Waiting time */
  waitingTime: number;
  /** Accuracy and completeness */
  accuracyCompleteness: number;
}

/**
 * Safety details
 */
export interface SafetyDetails {
  /** Overall safety index */
  index: number;
  /** Crime level */
  crimeLevel: number;
  /** Safety walking alone day */
  safetyWalkingDay: number;
  /** Safety walking alone night */
  safetyWalkingNight: number;
  /** Worries mugged */
  worriesMugged: number;
  /** Worries car stolen */
  worriesCarStolen: number;
  /** Worries attacked */
  worriesAttacked: number;
  /** Worries insulted */
  worriesInsulted: number;
  /** Worries physical attack */
  worriesPhysicalAttack: number;
  /** Problem drugs */
  problemDrugs: number;
  /** Problem property crimes */
  problemPropertyCrimes: number;
  /** Problem violent crimes */
  problemViolentCrimes: number;
  /** Problem corruption */
  problemCorruption: number;
}

/**
 * Pollution details
 */
export interface PollutionDetails {
  /** Overall pollution index */
  index: number;
  /** Air pollution */
  airPollution: number;
  /** Water pollution */
  waterPollution: number;
  /** Noise pollution */
  noisePollution: number;
  /** Light pollution */
  lightPollution: number;
  /** Green areas satisfaction */
  greenAreasSatisfaction: number;
  /** Clean and tolerant */
  cleanTolerant: number;
  /** Clean water access */
  cleanWaterAccess: number;
}

/**
 * Education details
 */
export interface EducationDetails {
  /** Overall education index */
  index: number;
  /** Public school quality */
  publicSchoolQuality: number;
  /** University quality */
  universityQuality: number;
  /** Education spending */
  educationSpending: number;
  /** PISA scores */
  pisaScores: number;
}

/**
 * Environment details
 */
export interface EnvironmentDetails {
  /** Overall environment index */
  index: number;
  /** Air quality */
  airQuality: number;
  /** Water quality */
  waterQuality: number;
  /** Green space access */
  greenSpaceAccess: number;
  /** Waste management */
  wasteManagement: number;
  /** Environmental policy */
  environmentalPolicy: number;
}

/**
 * Personalized quality of life score
 */
export interface PersonalizedQoLScore {
  /** Location ID */
  locationId: string;
  /** User ID */
  userId: string;
  /** Overall personalized score (0-100) */
  overallScore: number;
  /** Category scores */
  categoryScores: Record<string, number>;
  /** User priorities used */
  userPriorities: UserQLPriorities;
  /** Calculation date */
  calculatedAt: Date;
}

/**
 * User quality of life priorities
 */
export interface UserQLPriorities {
  /** Healthcare weight (0-1) */
  healthcare: number;
  /** Safety weight (0-1) */
  safety: number;
  /** Cost of living weight (0-1) */
  costOfLiving: number;
  /** Climate weight (0-1) */
  climate: number;
  /** Education weight (0-1) */
  education: number;
  /** Environment weight (0-1) */
  environment: number;
  /** Career opportunities weight (0-1) */
  careerOpportunities: number;
  /** Social life weight (0-1) */
  socialLife: number;
  /** English proficiency weight (0-1) */
  englishProficiency: number;
  /** Internet quality weight (0-1) */
  internetQuality: number;
}

// ============================================================================
// Recommendation Types
// ============================================================================

/**
 * User preferences for country recommendation
 */
export interface UserCountryPreferences {
  /** User ID */
  userId: string;
  /** Current country */
  currentCountry: string;
  /** Target countries of interest */
  targetCountries?: string[];
  /** Excluded countries */
  excludedCountries?: string[];
  /** Budget range (monthly, USD) */
  budgetRange?: {
    min: number;
    max: number;
  };
  /** Climate preferences */
  climatePreferences: ClimatePreference[];
  /** Language preferences */
  languagePreferences?: string[];
  /** Visa requirements */
  visaRequirements: VisaPreference;
  /** Lifestyle priorities */
  lifestylePriorities: LifestylePriorities;
  /** Family status */
  familyStatus?: FamilyStatus;
  /** Remote work */
  remoteWork: boolean;
  /** Healthcare importance */
  healthcareImportance: number; // 1-10
  /** Safety importance */
  safetyImportance: number; // 1-10
  /** Education needs */
  educationNeeds?: boolean;
  /** Created timestamp */
  createdAt: Date;
  /** Updated timestamp */
  updatedAt: Date;
}

/**
 * Climate preference
 */
export enum ClimatePreference {
  TROPICAL = 'tropical',
  SUBTROPICAL = 'subtropical',
  TEMPERATE = 'temperate',
  CONTINENTAL = 'continental',
  ARID = 'arid',
  MEDITERRANEAN = 'mediterranean',
  OCEANIC = 'oceanic'
}

/**
 * Visa preference
 */
export interface VisaPreference {
  /** Visa-free entry required */
  visaFreeRequired: boolean;
  /** Willing to apply for visa */
  willingToApplyVisa: boolean;
  /** Digital nomad visa interest */
  digitalNomadVisaInterest: boolean;
  /** Work visa sponsorship needed */
  workVisaSponsorshipNeeded: boolean;
}

/**
 * Lifestyle priorities
 */
export interface LifestylePriorities {
  /** Career growth */
  careerGrowth: number; // 1-10
  /** Work-life balance */
  workLifeBalance: number; // 1-10
  /** Social activities */
  socialActivities: number; // 1-10
  /** Outdoor activities */
  outdoorActivities: number; // 1-10
  /** Cultural experiences */
  culturalExperiences: number; // 1-10
  /** Nightlife */
  nightlife: number; // 1-10
  /** Nature access */
  natureAccess: number; // 1-10
  /** Urban living */
  urbanLiving: number; // 1-10
  /** Quiet living */
  quietLiving: number; // 1-10
}

/**
 * Family status
 */
export interface FamilyStatus {
  /** Has children */
  hasChildren: boolean;
  /** Children ages */
  childrenAges?: number[];
  /** Planning children */
  planningChildren: boolean;
  /** Partner relocation */
  partnerRelocation: boolean;
  /** Pet relocation */
  petRelocation: boolean;
}

/**
 * Country recommendation result
 */
export interface CountryRecommendation {
  /** Recommendation ID */
  id: string;
  /** User ID */
  userId: string;
  /** Country code */
  countryCode: string;
  /** Country name */
  countryName: string;
  /** Overall match score (0-100) */
  matchScore: number;
  /** Category scores */
  categoryScores: RecommendationCategoryScores;
  /** Pros */
  pros: string[];
  /** Cons */
  cons: string[];
  /** Key considerations */
  considerations: string[];
  /** Visa summary */
  visaSummary: VisaSummary;
  /** Cost summary */
  costSummary: CostSummary;
  /** Quality of life summary */
  qolSummary: QoLSummary;
  /** Recommended cities */
  recommendedCities: RecommendedCity[];
  /** Generated timestamp */
  generatedAt: Date;
}

/**
 * Recommendation category scores
 */
export interface RecommendationCategoryScores {
  /** Visa accessibility score */
  visaAccessibility: number;
  /** Cost of living score */
  costOfLiving: number;
  /** Quality of life score */
  qualityOfLife: number;
  /** Career opportunities score */
  careerOpportunities: number;
  /** Lifestyle compatibility score */
  lifestyleCompatibility: number;
  /** Safety score */
  safety: number;
  /** Healthcare score */
  healthcare: number;
  /** Climate compatibility score */
  climateCompatibility: number;
}

/**
 * Visa summary
 */
export interface VisaSummary {
  /** Visa required */
  visaRequired: boolean;
  /** Visa-free days */
  visaFreeDays?: number;
  /** Visa on arrival */
  visaOnArrival: boolean;
  /** E-visa available */
  eVisaAvailable: boolean;
  /** Recommended visa type */
  recommendedVisaType?: VisaType;
  /** Processing time estimate */
  processingTimeEstimate?: string;
}

/**
 * Cost summary
 */
export interface CostSummary {
  /** Cost of living index */
  costIndex: number;
  /** Monthly budget (single person) */
  monthlyBudgetSingle: number;
  /** Monthly budget (family) */
  monthlyBudgetFamily: number;
  /** Currency */
  currency: string;
  /** Compared to current */
  comparedToCurrent: number; // percentage difference
}

/**
 * Quality of life summary
 */
export interface QoLSummary {
  /** Overall QoL index */
  overallIndex: number;
  /** Safety index */
  safetyIndex: number;
  /** Healthcare index */
  healthcareIndex: number;
  /** Climate index */
  climateIndex: number;
  /** Pollution index */
  pollutionIndex: number;
}

/**
 * Recommended city
 */
export interface RecommendedCity {
  /** City ID */
  cityId: string;
  /** City name */
  cityName: string;
  /** Match score */
  matchScore: number;
  /** Highlights */
  highlights: string[];
  /** Cost index */
  costIndex: number;
  /** QoL index */
  qolIndex: number;
}

/**
 * Country comparison report
 */
export interface CountryComparisonReport {
  /** Report ID */
  id: string;
  /** User ID */
  userId: string;
  /** Countries compared */
  countries: ComparedCountry[];
  /** Comparison metrics */
  metrics: ComparisonMetrics;
  /** Rankings */
  rankings: CountryRanking[];
  /** Summary */
  summary: string;
  /** Recommendations */
  recommendations: string[];
  /** Generated timestamp */
  generatedAt: Date;
}

/**
 * Compared country
 */
export interface ComparedCountry {
  /** Country code */
  countryCode: string;
  /** Country name */
  countryName: string;
  /** Flag emoji */
  flagEmoji?: string;
  /** Capital city */
  capital: string;
  /** Population */
  population?: number;
  /** Official languages */
  officialLanguages: string[];
  /** Currency */
  currency: string;
}

/**
 * Comparison metrics
 */
export interface ComparisonMetrics {
  /** Visa requirements comparison */
  visaComparison: Record<string, VisaSummary>;
  /** Cost of living comparison */
  costComparison: Record<string, CostSummary>;
  /** Quality of life comparison */
  qolComparison: Record<string, QoLSummary>;
  /** Overall scores */
  overallScores: Record<string, number>;
}

/**
 * Country ranking
 */
export interface CountryRanking {
  /** Rank */
  rank: number;
  /** Country code */
  countryCode: string;
  /** Overall score */
  overallScore: number;
  /** Strengths */
  strengths: string[];
  /** Weaknesses */
  weaknesses: string[];
}

// ============================================================================
// API Configuration Types
// ============================================================================

/**
 * External API configuration
 */
export interface TravelAPIConfig {
  /** Numbeo API key */
  numbeoApiKey?: string;
  /** Expatistan API key */
  expatistanApiKey?: string;
  /** Exchange rate API key */
  exchangeRateApiKey?: string;
  /** IATA API key */
  iataApiKey?: string;
  /** Government API endpoints */
  governmentAPIs: Record<string, string>;
  /** Rate limiting settings */
  rateLimiting: RateLimitConfig;
  /** Retry settings */
  retryConfig: RetryConfig;
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  /** Requests per minute */
  requestsPerMinute: number;
  /** Requests per hour */
  requestsPerHour: number;
  /** Requests per day */
  requestsPerDay: number;
  /** Backoff multiplier */
  backoffMultiplier: number;
  /** Maximum backoff (ms) */
  maxBackoffMs: number;
  /** Initial delay for backoff (ms) */
  initialDelayMs: number;
}

/**
 * Retry configuration
 */
export interface RetryConfig {
  /** Maximum retries */
  maxRetries: number;
  /** Initial delay (ms) */
  initialDelayMs: number;
  /** Maximum delay (ms) */
  maxDelayMs: number;
  /** Retryable status codes */
  retryableStatusCodes: number[];
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Travel module error types
 */
export enum TravelErrorType {
  API_ERROR = 'api_error',
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  INVALID_INPUT = 'invalid_input',
  NOT_FOUND = 'not_found',
  AUTHENTICATION_ERROR = 'authentication_error',
  TIMEOUT_ERROR = 'timeout_error',
  NETWORK_ERROR = 'network_error',
  DATA_VALIDATION_ERROR = 'data_validation_error',
  CONFIGURATION_ERROR = 'configuration_error'
}

/**
 * Travel module error
 */
export class TravelError extends Error {
  constructor(
    message: string,
    public type: TravelErrorType,
    public statusCode?: number,
    public details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'TravelError';
  }
}

// ============================================================================
// Logger Types
// ============================================================================

/**
 * Travel module logger interface
 */
export interface TravelLogger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: Error, context?: Record<string, unknown>): void;
  debug(message: string, context?: Record<string, unknown>): void;
}
