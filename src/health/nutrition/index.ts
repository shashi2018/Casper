/**
 * Casper Health Module - Nutrition
 * 
 * Meal planning, nutritional analysis, and recipe recommendations.
 * 
 * @module @casper/health/nutrition
 */

export {
  MealType,
  NutritionalInfo,
  MacroBreakdown,
  MacroValue,
  FoodItem,
  MealEntry,
  MealFoodItem,
  MealSource,
  DailyNutritionSummary,
  DailyNutritionTargets,
  NutritionProgress,
  MealPlan,
  MealPlanDay,
  PlannedMeal,
  Recipe,
  RecipeDifficulty,
  RecipeIngredient,
  RecipeRecommendation,
  MealPlanRequest,
  WaterIntakeLog,
  BarcodeResult,
  FoodSource,
  NutritionAnalysisRequest
} from './types';

export { NutritionService } from './service';
