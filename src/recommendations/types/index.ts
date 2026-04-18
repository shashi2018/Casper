/**
 * Local Recommendations Engine - Type Definitions
 * 
 * Comprehensive TypeScript type definitions for the local recommendations system.
 * Includes location, weather, events, restaurants, businesses, and user preferences.
 */

// ============================================================================
// Location Types
// ============================================================================

/**
 * Represents a geographic location with detailed address information
 */
export interface Location {
  lat: number;
  lng: number;
  city: string;
  state: string;
  country: string;
  timezone: string;
  address?: string;
  zipCode?: string;
}

// ============================================================================
// Weather Types
// ============================================================================

/**
 * Weather condition types for normalization
 */
export type WeatherCondition = 
  | 'sunny'
  | 'partly-cloudy'
  | 'cloudy'
  | 'rainy'
  | 'stormy'
  | 'snowy'
  | 'foggy'
  | 'windy'
  | 'hot'
  | 'cold'
  | 'mild';

/**
 * Comprehensive weather data including current conditions and forecast
 */
export interface WeatherData {
  temperature: number;
  temperatureUnit: 'celsius' | 'fahrenheit';
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  conditions: WeatherCondition;
  description: string;
  forecast: WeatherForecast[];
  alerts?: WeatherAlert[];
  lastUpdated: Date;
  location: Location;
}

/**
 * Weather forecast for a specific day
 */
export interface WeatherForecast {
  date: Date;
  highTemp: number;
  lowTemp: number;
  conditions: WeatherCondition;
  precipitationChance: number;
  description: string;
}

/**
 * Weather alert or warning
 */
export interface WeatherAlert {
  id: string;
  type: 'warning' | 'watch' | 'advisory';
  severity: 'minor' | 'moderate' | 'severe' | 'extreme';
  title: string;
  description: string;
  startTime: Date;
  endTime: Date;
  source: string;
}

// ============================================================================
// Event Types
// ============================================================================

/**
 * Categories for local events
 */
export enum EventCategory {
  CONCERT = 'concert',
  SPORTS = 'sports',
  THEATER = 'theater',
  FESTIVAL = 'festival',
  FAMILY = 'family',
  FOOD = 'food',
  ART = 'art',
  OUTDOOR = 'outdoor',
}

/**
 * Represents a local event with full details
 */
export interface LocalEvent {
  id: string;
  name: string;
  description: string;
  location: Location & { venue?: string };
  startDate: Date;
  endDate?: Date;
  category: EventCategory;
  price: {
    min: number;
    max: number;
    currency: string;
    isFree: boolean;
  };
  familyFriendly: boolean;
  ageRestriction?: string;
  organizer?: string;
  website?: string;
  imageUrl?: string;
  tags?: string[];
  capacity?: number;
  ticketsAvailable?: boolean;
}

// ============================================================================
// Restaurant Types
// ============================================================================

/**
 * Cuisine type classifications
 */
export enum CuisineType {
  ITALIAN = 'italian',
  MEXICAN = 'mexican',
  CHINESE = 'chinese',
  JAPANESE = 'japanese',
  AMERICAN = 'american',
  INDIAN = 'indian',
  THAI = 'thai',
  MEDITERRANEAN = 'mediterranean',
  FRENCH = 'french',
  KOREAN = 'korean',
  VIETNAMESE = 'vietnamese',
  GREEK = 'greek',
  SPANISH = 'spanish',
  OTHER = 'other',
}

/**
 * Price range classifications
 */
export enum PriceRange {
  LOW = 'low',        // $
  MEDIUM = 'medium',  // $$
  HIGH = 'high',      // $$$
  LUXURY = 'luxury',  // $$$$
}

/**
 * Operating hours for a business
 */
export interface BusinessHours {
  open: string;  // Format: "HH:MM" (24-hour)
  close: string; // Format: "HH:MM" (24-hour)
}

/**
 * Weekly hours schedule
 */
export interface WeeklyHours {
  monday?: BusinessHours;
  tuesday?: BusinessHours;
  wednesday?: BusinessHours;
  thursday?: BusinessHours;
  friday?: BusinessHours;
  saturday?: BusinessHours;
  sunday?: BusinessHours;
}

/**
 * Restaurant details with comprehensive information
 */
export interface Restaurant {
  id: string;
  name: string;
  cuisine: CuisineType[];
  rating: number;           // 0-5 scale
  reviewCount: number;
  priceRange: PriceRange;
  location: Location & { address: string };
  hours?: WeeklyHours;
  menu?: MenuItem[];
  menuUrl?: string;
  familyFriendly: boolean;
  phone?: string;
  website?: string;
  imageUrl?: string;
  features?: RestaurantFeature[];
  deliveryAvailable?: boolean;
  reservationRequired?: boolean;
  dietaryOptions?: DietaryOption[];
}

/**
 * Menu item details
 */
export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isGlutenFree?: boolean;
  isPopular?: boolean;
  imageUrl?: string;
}

/**
 * Restaurant features
 */
export enum RestaurantFeature {
  OUTDOOR_SEATING = 'outdoor_seating',
  DELIVERY = 'delivery',
  TAKEOUT = 'takeout',
  RESERVATIONS = 'reservations',
  WIFI = 'wifi',
  PARKING = 'parking',
  WHEELCHAIR_ACCESSIBLE = 'wheelchair_accessible',
  KIDS_MENU = 'kids_menu',
  HIGH_CHAIRS = 'high_chairs',
  LIVE_MUSIC = 'live_music',
  PRIVATE_DINING = 'private_dining',
  CATERING = 'catering',
}

/**
 * Dietary options
 */
export enum DietaryOption {
  VEGETARIAN = 'vegetarian',
  VEGAN = 'vegan',
  GLUTEN_FREE = 'gluten_free',
  HALAL = 'halal',
  KOSHER = 'kosher',
  DAIRY_FREE = 'dairy_free',
  NUT_FREE = 'nut_free',
}

// ============================================================================
// Local Business Types
// ============================================================================

/**
 * Local business categories
 */
export enum BusinessCategory {
  RETAIL = 'retail',
  SERVICES = 'services',
  HEALTH = 'health',
  FITNESS = 'fitness',
  EDUCATION = 'education',
  ENTERTAINMENT = 'entertainment',
  GROCERY = 'grocery',
  PHARMACY = 'pharmacy',
  BANKING = 'banking',
  AUTOMOTIVE = 'automotive',
  PET_SERVICES = 'pet_services',
  HOME_SERVICES = 'home_services',
  OTHER = 'other',
}

/**
 * Local business information
 */
export interface LocalBusiness {
  id: string;
  name: string;
  category: BusinessCategory;
  rating: number;           // 0-5 scale
  reviewCount: number;
  location: Location & { address: string };
  hours?: WeeklyHours;
  description: string;
  phone?: string;
  website?: string;
  imageUrl?: string;
  priceRange?: PriceRange;
  features?: string[];
  familyFriendly?: boolean;
}

// ============================================================================
// Recommendation Types
// ============================================================================

/**
 * Types of recommendations
 */
export enum RecommendationType {
  WEATHER_ACTIVITY = 'weather_activity',
  FAMILY_EVENT = 'family_event',
  RESTAURANT = 'restaurant',
  ENTERTAINMENT = 'entertainment',
  LOCAL_BUSINESS = 'local_business',
}

/**
 * A recommendation with scoring and context
 */
export interface Recommendation<T = LocalEvent | Restaurant | LocalBusiness | WeatherActivity> {
  id: string;
  type: RecommendationType;
  item: T;
  score: number;            // 0-100 recommendation score
  reason: string;           // Why this is recommended
  distance: number;         // Distance in kilometers
  distanceUnit: 'km' | 'mi';
  relevanceFactors: RelevanceFactor[];
  expiresAt?: Date;         // When this recommendation expires
  metadata?: Record<string, unknown>;
}

/**
 * Factor contributing to recommendation relevance
 */
export interface RelevanceFactor {
  factor: string;
  weight: number;           // 0-1 weight
  description: string;
}

// ============================================================================
// User Preferences Types
// ============================================================================

/**
 * User interests for personalization
 */
export enum UserInterest {
  OUTDOORS = 'outdoors',
  INDOORS = 'indoors',
  CULTURE = 'culture',
  SPORTS = 'sports',
  FOOD = 'food',
  MUSIC = 'music',
  ART = 'art',
  SHOPPING = 'shopping',
  WELLNESS = 'wellness',
  FAMILY_ACTIVITIES = 'family_activities',
  NIGHTLIFE = 'nightlife',
  HISTORY = 'history',
  NATURE = 'nature',
  ADVENTURE = 'adventure',
}

/**
 * User preferences for personalized recommendations
 */
export interface UserPreferences {
  location: Location;
  preferredCuisines: CuisineType[];
  budgetRange: {
    min: number;
    max: number;
    currency: string;
  };
  priceRangePreference: PriceRange[];
  familySize: number;
  hasChildren: boolean;
  childrenAges?: number[];
  interests: UserInterest[];
  maxDistance: number;      // Maximum distance in km
  dietaryRestrictions?: DietaryOption[];
  accessibilityNeeds?: string[];
  preferredEventCategories?: EventCategory[];
  excludedBusinessCategories?: BusinessCategory[];
  timeOfDayPreference?: ('morning' | 'afternoon' | 'evening')[];
}

// ============================================================================
// Weather Activity Types
// ============================================================================

/**
 * Activity recommendation based on weather conditions
 */
export interface WeatherActivity {
  id: string;
  activity: string;
  weatherCondition: WeatherCondition[];
  description: string;
  indoor: boolean;
  category: string;
  location?: Location & { address?: string };
  duration?: string;        // Estimated duration
  cost?: {
    min: number;
    max: number;
    currency: string;
  };
  familyFriendly: boolean;
  tags?: string[];
}

// ============================================================================
// API Response Types
// ============================================================================

/**
 * Paginated response wrapper
 */
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

/**
 * API response envelope
 */
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  metadata?: {
    timestamp: Date;
    requestId: string;
    processingTimeMs: number;
  };
}

/**
 * API error details
 */
export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  stack?: string;
}

// ============================================================================
// Search and Filter Types
// ============================================================================

/**
 * Common search parameters
 */
export interface SearchParams {
  location: Location;
  radius: number;           // Search radius in km
  page?: number;
  pageSize?: number;
  sortBy?: 'distance' | 'rating' | 'price' | 'relevance';
  sortOrder?: 'asc' | 'desc';
}

/**
 * Event search parameters
 */
export interface EventSearchParams extends SearchParams {
  category?: EventCategory;
  startDate?: Date;
  endDate?: Date;
  familyFriendly?: boolean;
  maxPrice?: number;
  isFree?: boolean;
}

/**
 * Restaurant search parameters
 */
export interface RestaurantSearchParams extends SearchParams {
  cuisine?: CuisineType[];
  priceRange?: PriceRange[];
  minRating?: number;
  familyFriendly?: boolean;
  deliveryAvailable?: boolean;
  dietaryOptions?: DietaryOption[];
  features?: RestaurantFeature[];
}

/**
 * Business search parameters
 */
export interface BusinessSearchParams extends SearchParams {
  category?: BusinessCategory;
  minRating?: number;
  familyFriendly?: boolean;
}

// ============================================================================
// Cache Types
// ============================================================================

/**
 * Cache entry with metadata
 */
export interface CacheEntry<T> {
  data: T;
  timestamp: Date;
  ttl: number;              // Time to live in seconds
  key: string;
}

/**
 * Cache configuration
 */
export interface CacheConfig {
  enabled: boolean;
  defaultTtl: number;       // Default TTL in seconds
  maxEntries: number;
  cleanupInterval: number;  // Cleanup interval in seconds
}
