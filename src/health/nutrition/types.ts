/**
 * Casper Health Module - Nutrition Types
 * 
 * TypeScript interfaces for meal planning, nutritional analysis,
 * and recipe recommendations.
 * 
 * @module @casper/health/nutrition/types
 */

import { DietaryRestriction } from '../types';

/**
 * Meal type
 */
export enum MealType {
  /** Breakfast */
  BREAKFAST = 'breakfast',
  /** Morning snack */
  MORNING_SNACK = 'morning_snack',
  /** Lunch */
  LUNCH = 'lunch',
  /** Afternoon snack */
  AFTERNOON_SNACK = 'afternoon_snack',
  /** Dinner */
  DINNER = 'dinner',
  /** Evening snack */
  EVENING_SNACK = 'evening_snack',
  /** Custom/other */
  OTHER = 'other'
}

/**
 * Nutritional information
 */
export interface NutritionalInfo {
  /** Calories (kcal) */
  calories: number;
  /** Total fat (g) */
  totalFat: number;
  /** Saturated fat (g) */
  saturatedFat: number;
  /** Trans fat (g) */
  transFat: number;
  /** Cholesterol (mg) */
  cholesterol: number;
  /** Sodium (mg) */
  sodium: number;
  /** Total carbohydrates (g) */
  totalCarbs: number;
  /** Dietary fiber (g) */
  dietaryFiber: number;
  /** Total sugars (g) */
  totalSugars: number;
  /** Added sugars (g) */
  addedSugars: number;
  /** Protein (g) */
  protein: number;
  /** Vitamin A (IU or mcg) */
  vitaminA?: number;
  /** Vitamin C (mg) */
  vitaminC?: number;
  /** Calcium (mg) */
  calcium?: number;
  /** Iron (mg) */
  iron?: number;
  /** Potassium (mg) */
  potassium?: number;
  /** Vitamin D (IU or mcg) */
  vitaminD?: number;
  /** Magnesium (mg) */
  magnesium?: number;
  /** Zinc (mg) */
  zinc?: number;
  /** Vitamin B12 (mcg) */
  vitaminB12?: number;
  /** Folate (mcg) */
  folate?: number;
  /** Omega-3 (g) */
  omega3?: number;
  /** Omega-6 (g) */
  omega6?: number;
}

/**
 * Macronutrient breakdown
 */
export interface MacroBreakdown {
  /** Protein grams and percentage */
  protein: MacroValue;
  /** Carbohydrates grams and percentage */
  carbs: MacroValue;
  /** Fat grams and percentage */
  fat: MacroValue;
  /** Fiber grams */
  fiber: number;
}

/**
 * Macro value
 */
export interface MacroValue {
  /** Grams */
  grams: number;
  /** Percentage of total calories */
  percentage: number;
  /** Calories from this macro */
  calories: number;
}

/**
 * Food item
 */
export interface FoodItem {
  /** Food ID (USDA FDC ID or internal) */
  id: string;
  /** Food name */
  name: string;
  /** Brand name (if applicable) */
  brand?: string;
  /** Category */
  category: string;
  /** Subcategory */
  subcategory?: string;
  /** Serving size */
  servingSize: number;
  /** Serving unit */
  servingUnit: string;
  /** Nutritional info per serving */
  nutrition: NutritionalInfo;
  /** Ingredients list */
  ingredients?: string;
  /** Allergens */
  allergens?: string[];
  /** Dietary tags */
  dietaryTags?: DietaryRestriction[];
  /** Glycemic index */
  glycemicIndex?: number;
  /** Glycemic load */
  glycemicLoad?: number;
  /** Water content (g) */
  waterContent?: number;
  /** Source */
  source: FoodSource;
  /** Last updated */
  updatedAt?: Date;
}

/**
 * Food source
 */
export enum FoodSource {
  /** USDA FoodData Central */
  USDA = 'usda',
  /** Edamam */
  EDAMAM = 'edamam',
  /** OpenFoodFacts */
  OPENFOODFACTS = 'openfoodfacts',
  /** Manual entry */
  MANUAL = 'manual',
  /** Custom recipe */
  CUSTOM = 'custom'
}

/**
 * Meal entry
 */
export interface MealEntry {
  /** Entry ID */
  id: string;
  /** User ID */
  userId: string;
  /** Meal type */
  mealType: MealType;
  /** Meal date */
  date: Date;
  /** Food items in the meal */
  items: MealFoodItem[];
  /** Total nutritional info */
  totalNutrition: NutritionalInfo;
  /** Total macros */
  totalMacros: MacroBreakdown;
  /** Notes */
  notes?: string;
  /** Photo URL */
  photoUrl?: string;
  /** Source (logged, planned, etc.) */
  source: MealSource;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Meal food item
 */
export interface MealFoodItem {
  /** Item ID */
  id: string;
  /** Food item reference */
  foodId: string;
  /** Food name */
  name: string;
  /** Quantity consumed */
  quantity: number;
  /** Unit */
  unit: string;
  /** Nutritional info for this quantity */
  nutrition: NutritionalInfo;
}

/**
 * Meal source
 */
export enum MealSource {
  /** Manually logged */
  MANUAL = 'manual',
  /** From meal plan */
  MEAL_PLAN = 'meal_plan',
  /** From recipe */
  RECIPE = 'recipe',
  /** Photo recognition */
  PHOTO = 'photo',
  /** Barcode scan */
  BARCODE = 'barcode'
}

/**
 * Daily nutrition summary
 */
export interface DailyNutritionSummary {
  /** User ID */
  userId: string;
  /** Date */
  date: Date;
  /** Total calories consumed */
  totalCalories: number;
  /** Total macros */
  macros: MacroBreakdown;
  /** Total nutrition */
  nutrition: NutritionalInfo;
  /** Meals logged */
  meals: MealEntry[];
  /** Water intake (ml) */
  waterIntakeMl: number;
  /** Daily targets */
  targets?: DailyNutritionTargets;
  /** Progress towards targets */
  progress?: NutritionProgress;
}

/**
 * Daily nutrition targets
 */
export interface DailyNutritionTargets {
  /** Target calories */
  calories: number;
  /** Target protein (g) */
  protein: number;
  /** Target carbs (g) */
  carbs: number;
  /** Target fat (g) */
  fat: number;
  /** Target fiber (g) */
  fiber: number;
  /** Target water (ml) */
  water: number;
  /** Target sodium (mg) */
  sodium?: number;
  /** Target sugar (g) */
  sugar?: number;
}

/**
 * Nutrition progress
 */
export interface NutritionProgress {
  /** Calories progress (0-100) */
  caloriesPercent: number;
  /** Protein progress (0-100) */
  proteinPercent: number;
  /** Carbs progress (0-100) */
  carbsPercent: number;
  /** Fat progress (0-100) */
  fatPercent: number;
  /** Fiber progress (0-100) */
  fiberPercent: number;
  /** Water progress (0-100) */
  waterPercent: number;
  /** Remaining calories */
  remainingCalories: number;
  /** Over/under target */
  status: 'under' | 'on_track' | 'over';
}

/**
 * Meal plan
 */
export interface MealPlan {
  /** Plan ID */
  id: string;
  /** User ID */
  userId: string;
  /** Plan name */
  name: string;
  /** Description */
  description?: string;
  /** Start date */
  startDate: Date;
  /** End date */
  endDate: Date;
  /** Daily calorie target */
  dailyCalorieTarget: number;
  /** Macro targets */
  macroTargets: {
    proteinPercent: number;
    carbsPercent: number;
    fatPercent: number;
  };
  /** Meals per day */
  mealsPerDay: number;
  /** Dietary restrictions */
  dietaryRestrictions: DietaryRestriction[];
  /** Excluded ingredients */
  excludedIngredients?: string[];
  /** Days in the plan */
  days: MealPlanDay[];
  /** Whether plan is active */
  isActive: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Meal plan day
 */
export interface MealPlanDay {
  /** Day number */
  dayNumber: number;
  /** Date */
  date: Date;
  /** Total calories */
  totalCalories: number;
  /** Meals */
  meals: PlannedMeal[];
}

/**
 * Planned meal
 */
export interface PlannedMeal {
  /** Meal ID */
  id: string;
  /** Meal type */
  mealType: MealType;
  /** Recipe reference */
  recipeId?: string;
  /** Meal name */
  name: string;
  /** Description */
  description?: string;
  /** Calories */
  calories: number;
  /** Macros */
  macros: {
    protein: number;
    carbs: number;
    fat: number;
  };
  /** Prep time (minutes) */
  prepTimeMinutes?: number;
  /** Cook time (minutes) */
  cookTimeMinutes?: number;
  /** Servings */
  servings: number;
  /** Ingredients */
  ingredients: RecipeIngredient[];
  /** Instructions */
  instructions?: string[];
}

/**
 * Recipe
 */
export interface Recipe {
  /** Recipe ID */
  id: string;
  /** Recipe name */
  name: string;
  /** Description */
  description: string;
  /** Category */
  category: string;
  /** Cuisine type */
  cuisine?: string;
  /** Meal types */
  mealTypes: MealType[];
  /** Prep time (minutes) */
  prepTimeMinutes: number;
  /** Cook time (minutes) */
  cookTimeMinutes: number;
  /** Total time (minutes) */
  totalTimeMinutes: number;
  /** Servings */
  servings: number;
  /** Difficulty level */
  difficulty: RecipeDifficulty;
  /** Ingredients */
  ingredients: RecipeIngredient[];
  /** Instructions */
  instructions: string[];
  /** Nutritional info per serving */
  nutrition: NutritionalInfo;
  /** Macros per serving */
  macros: {
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
  /** Dietary tags */
  dietaryTags: DietaryRestriction[];
  /** Allergens */
  allergens: string[];
  /** Equipment needed */
  equipment?: string[];
  /** Image URL */
  imageUrl?: string;
  /** Source URL */
  sourceUrl?: string;
  /** Rating (1-5) */
  rating?: number;
  /** Review count */
  reviewCount?: number;
  /** Whether recipe is favorited */
  isFavorite?: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Recipe difficulty
 */
export enum RecipeDifficulty {
  /** Easy */
  EASY = 'easy',
  /** Medium */
  MEDIUM = 'medium',
  /** Hard */
  HARD = 'hard'
}

/**
 * Recipe ingredient
 */
export interface RecipeIngredient {
  /** Ingredient name */
  name: string;
  /** Quantity */
  quantity: number;
  /** Unit */
  unit: string;
  /** Notes (e.g., "chopped", "diced") */
  notes?: string;
  /** Optional */
  optional?: boolean;
  /** Substitutes */
  substitutes?: string[];
  /** Nutritional info */
  nutrition?: NutritionalInfo;
}

/**
 * Recipe recommendation
 */
export interface RecipeRecommendation {
  /** Recipe */
  recipe: Recipe;
  /** Match score (0-100) */
  matchScore: number;
  /** Match reasons */
  matchReasons: string[];
  /** Compatibility with dietary restrictions */
  dietaryCompatible: boolean;
  /** Estimated cost */
  estimatedCost?: number;
}

/**
 * Meal plan generation request
 */
export interface MealPlanRequest {
  /** User ID */
  userId: string;
  /** Start date */
  startDate: Date;
  /** Number of days */
  days: number;
  /** Daily calorie target */
  dailyCalorieTarget: number;
  /** Macro ratio */
  macroRatio: {
    proteinPercent: number;
    carbsPercent: number;
    fatPercent: number;
  };
  /** Dietary restrictions */
  dietaryRestrictions: DietaryRestriction[];
  /** Excluded ingredients */
  excludedIngredients?: string[];
  /** Preferred cuisines */
  preferredCuisines?: string[];
  /** Meals per day */
  mealsPerDay: number;
  /** Budget per week (optional) */
  weeklyBudget?: number;
  /** Cooking skill level */
  cookingSkill?: RecipeDifficulty;
  /** Max prep time (minutes) */
  maxPrepTime?: number;
  /** Include snacks */
  includeSnacks: boolean;
  /** Allow recipe repeats */
  allowRepeats: boolean;
}

/**
 * Nutrition API response
 */
export interface NutritionApiResponse {
  /** Food items found */
  foods: FoodItem[];
  /** Total results */
  total: number;
  /** Page */
  page: number;
  /** Per page */
  perPage: number;
}

/**
 * Barcode lookup result
 */
export interface BarcodeResult {
  /** Product found */
  found: boolean;
  /** Food item */
  food?: FoodItem;
  /** Barcode */
  barcode: string;
  /** Source */
  source: FoodSource;
}

/**
 * Nutrition analysis request
 */
export interface NutritionAnalysisRequest {
  /** Food description (for NLP parsing) */
  description?: string;
  /** Food items */
  items?: Array<{
    name: string;
    quantity: number;
    unit: string;
  }>;
  /** Image URL (for photo recognition) */
  imageUrl?: string;
  /** User ID */
  userId: string;
}

/**
 * Water intake log
 */
export interface WaterIntakeLog {
  /** Log ID */
  id: string;
  /** User ID */
  userId: string;
  /** Amount (ml) */
  amountMl: number;
  /** Timestamp */
  timestamp: Date;
  /** Source */
  source: 'manual' | 'smart_bottle' | 'reminder';
  /** Notes */
  notes?: string;
}
