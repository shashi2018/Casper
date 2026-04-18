/**
 * Casper Health Module - Nutrition Service
 * 
 * Meal planning, nutritional analysis, and recipe recommendations.
 * 
 * @module @casper/health/nutrition/service
 */

import {
  DietaryRestriction,
  HealthError,
  HealthErrorType
} from '../types';
import {
  MealType,
  NutritionalInfo,
  MacroBreakdown,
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

/**
 * Default daily nutrition targets by activity level
 */
const DEFAULT_TARGETS: Record<string, DailyNutritionTargets> = {
  sedentary: {
    calories: 1800,
    protein: 90,
    carbs: 225,
    fat: 60,
    fiber: 25,
    water: 2000,
    sodium: 2300,
    sugar: 36
  },
  lightly_active: {
    calories: 2000,
    protein: 100,
    carbs: 250,
    fat: 67,
    fiber: 28,
    water: 2500,
    sodium: 2300,
    sugar: 40
  },
  moderately_active: {
    calories: 2200,
    protein: 110,
    carbs: 275,
    fat: 73,
    fiber: 30,
    water: 3000,
    sodium: 2300,
    sugar: 44
  },
  very_active: {
    calories: 2600,
    protein: 130,
    carbs: 325,
    fat: 87,
    fiber: 35,
    water: 3500,
    sodium: 2300,
    sugar: 52
  },
  extra_active: {
    calories: 3000,
    protein: 150,
    carbs: 375,
    fat: 100,
    fiber: 40,
    water: 4000,
    sodium: 2300,
    sugar: 60
  }
};

/**
 * Sample recipe database
 */
const SAMPLE_RECIPES: Recipe[] = [
  {
    id: 'recipe_001',
    name: 'Grilled Chicken Salad',
    description: 'Fresh mixed greens with grilled chicken breast',
    category: 'Salads',
    cuisine: 'American',
    mealTypes: [MealType.LUNCH, MealType.DINNER],
    prepTimeMinutes: 15,
    cookTimeMinutes: 20,
    totalTimeMinutes: 35,
    servings: 2,
    difficulty: RecipeDifficulty.EASY,
    ingredients: [
      { name: 'Chicken breast', quantity: 2, unit: 'pieces', notes: 'boneless, skinless' },
      { name: 'Mixed greens', quantity: 4, unit: 'cups' },
      { name: 'Cherry tomatoes', quantity: 1, unit: 'cup', notes: 'halved' },
      { name: 'Cucumber', quantity: 1, unit: 'medium', notes: 'diced' },
      { name: 'Olive oil', quantity: 2, unit: 'tbsp' },
      { name: 'Lemon juice', quantity: 1, unit: 'tbsp' }
    ],
    instructions: [
      'Season chicken with salt and pepper',
      'Grill chicken for 6-7 minutes per side',
      'Combine greens, tomatoes, and cucumber',
      'Slice chicken and add to salad',
      'Drizzle with olive oil and lemon juice'
    ],
    nutrition: {
      calories: 350,
      totalFat: 15,
      saturatedFat: 2.5,
      transFat: 0,
      cholesterol: 85,
      sodium: 180,
      totalCarbs: 12,
      dietaryFiber: 4,
      totalSugars: 5,
      addedSugars: 0,
      protein: 42
    },
    macros: { protein: 42, carbs: 12, fat: 15, fiber: 4 },
    dietaryTags: [DietaryRestriction.GLUTEN_FREE, DietaryRestriction.DAIRY_FREE, DietaryRestriction.LOW_CARB],
    allergens: [],
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'recipe_002',
    name: 'Overnight Oats',
    description: 'Easy make-ahead breakfast with oats and berries',
    category: 'Breakfast',
    cuisine: 'American',
    mealTypes: [MealType.BREAKFAST],
    prepTimeMinutes: 10,
    cookTimeMinutes: 0,
    totalTimeMinutes: 10,
    servings: 1,
    difficulty: RecipeDifficulty.EASY,
    ingredients: [
      { name: 'Rolled oats', quantity: 0.5, unit: 'cup' },
      { name: 'Milk', quantity: 0.5, unit: 'cup' },
      { name: 'Greek yogurt', quantity: 0.25, unit: 'cup' },
      { name: 'Chia seeds', quantity: 1, unit: 'tbsp' },
      { name: 'Honey', quantity: 1, unit: 'tbsp' },
      { name: 'Mixed berries', quantity: 0.5, unit: 'cup' }
    ],
    instructions: [
      'Combine oats, milk, yogurt, and chia seeds',
      'Stir in honey',
      'Refrigerate overnight',
      'Top with berries before serving'
    ],
    nutrition: {
      calories: 380,
      totalFat: 8,
      saturatedFat: 2,
      transFat: 0,
      cholesterol: 10,
      sodium: 85,
      totalCarbs: 58,
      dietaryFiber: 9,
      totalSugars: 22,
      addedSugars: 8,
      protein: 18
    },
    macros: { protein: 18, carbs: 58, fat: 8, fiber: 9 },
    dietaryTags: [DietaryRestriction.VEGETARIAN],
    allergens: ['dairy'],
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'recipe_003',
    name: 'Salmon with Quinoa',
    description: 'Baked salmon with quinoa and roasted vegetables',
    category: 'Main Course',
    cuisine: 'Mediterranean',
    mealTypes: [MealType.DINNER],
    prepTimeMinutes: 15,
    cookTimeMinutes: 25,
    totalTimeMinutes: 40,
    servings: 2,
    difficulty: RecipeDifficulty.MEDIUM,
    ingredients: [
      { name: 'Salmon fillets', quantity: 2, unit: 'pieces', notes: '6 oz each' },
      { name: 'Quinoa', quantity: 1, unit: 'cup' },
      { name: 'Broccoli', quantity: 2, unit: 'cups', notes: 'florets' },
      { name: 'Bell pepper', quantity: 1, unit: 'large', notes: 'sliced' },
      { name: 'Olive oil', quantity: 3, unit: 'tbsp' },
      { name: 'Lemon', quantity: 1, unit: 'whole' },
      { name: 'Garlic', quantity: 2, unit: 'cloves', notes: 'minced' }
    ],
    instructions: [
      'Preheat oven to 400°F',
      'Cook quinoa according to package directions',
      'Season salmon with garlic, salt, and pepper',
      'Place salmon and vegetables on baking sheet',
      'Bake for 12-15 minutes',
      'Serve salmon over quinoa with roasted vegetables'
    ],
    nutrition: {
      calories: 520,
      totalFat: 22,
      saturatedFat: 3.5,
      transFat: 0,
      cholesterol: 75,
      sodium: 220,
      totalCarbs: 42,
      dietaryFiber: 7,
      totalSugars: 4,
      addedSugars: 0,
      protein: 38
    },
    macros: { protein: 38, carbs: 42, fat: 22, fiber: 7 },
    dietaryTags: [DietaryRestriction.GLUTEN_FREE, DietaryRestriction.PESCATARIAN],
    allergens: ['fish'],
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/**
 * Nutrition service
 */
export class NutritionService {
  /** Food database */
  private foodDatabase: Map<string, FoodItem> = new Map();
  
  /** Recipe database */
  private recipeDatabase: Recipe[] = [...SAMPLE_RECIPES];
  
  /** Meal entries by user */
  private mealEntries: Map<string, MealEntry[]> = new Map();
  
  /** Water intake logs by user */
  private waterLogs: Map<string, WaterIntakeLog[]> = new Map();
  
  /** Meal plans by user */
  private mealPlans: Map<string, MealPlan[]> = new Map();
  
  /** Logger */
  private logger?: (message: string, context?: Record<string, unknown>) => void;
  
  /**
   * Constructor
   * @param logger - Optional logger
   */
  constructor(logger?: (message: string, context?: Record<string, unknown>) => void) {
    this.logger = logger;
    this.initializeFoodDatabase();
  }
  
  /**
   * Initialize food database with sample data
   */
  private initializeFoodDatabase(): void {
    const sampleFoods: FoodItem[] = [
      {
        id: 'food_001',
        name: 'Chicken Breast',
        brand: 'Generic',
        category: 'Meat & Poultry',
        servingSize: 100,
        servingUnit: 'g',
        nutrition: {
          calories: 165,
          totalFat: 3.6,
          saturatedFat: 1,
          transFat: 0,
          cholesterol: 85,
          sodium: 74,
          totalCarbs: 0,
          dietaryFiber: 0,
          totalSugars: 0,
          addedSugars: 0,
          protein: 31
        },
        dietaryTags: [DietaryRestriction.GLUTEN_FREE, DietaryRestriction.DAIRY_FREE, DietaryRestriction.KETO, DietaryRestriction.PALEO],
        source: FoodSource.USDA
      },
      {
        id: 'food_002',
        name: 'Brown Rice',
        category: 'Grains',
        servingSize: 1,
        servingUnit: 'cup',
        nutrition: {
          calories: 216,
          totalFat: 1.8,
          saturatedFat: 0.4,
          transFat: 0,
          cholesterol: 0,
          sodium: 10,
          totalCarbs: 45,
          dietaryFiber: 3.5,
          totalSugars: 0.7,
          addedSugars: 0,
          protein: 5
        },
        dietaryTags: [DietaryRestriction.VEGAN, DietaryRestriction.VEGETARIAN, DietaryRestriction.GLUTEN_FREE],
        source: FoodSource.USDA
      },
      {
        id: 'food_003',
        name: 'Broccoli',
        category: 'Vegetables',
        servingSize: 1,
        servingUnit: 'cup',
        nutrition: {
          calories: 31,
          totalFat: 0.3,
          saturatedFat: 0,
          transFat: 0,
          cholesterol: 0,
          sodium: 30,
          totalCarbs: 6,
          dietaryFiber: 2.4,
          totalSugars: 1.5,
          addedSugars: 0,
          protein: 2.5
        },
        dietaryTags: [DietaryRestriction.VEGAN, DietaryRestriction.VEGETARIAN, DietaryRestriction.GLUTEN_FREE, DietaryRestriction.KETO, DietaryRestriction.PALEO],
        source: FoodSource.USDA
      }
    ];
    
    for (const food of sampleFoods) {
      this.foodDatabase.set(food.id, food);
    }
  }
  
  /**
   * Log a meal for a user
   * @param userId - User ID
   * @param mealType - Type of meal
   * @param items - Food items in the meal
   * @param notes - Optional notes
   * @returns Created meal entry
   */
  async logMeal(
    userId: string,
    mealType: MealType,
    items: Array<{ foodId: string; quantity: number; unit: string }>,
    notes?: string
  ): Promise<MealEntry> {
    const mealItems: MealFoodItem[] = [];
    let totalNutrition: NutritionalInfo = this.emptyNutrition();
    
    for (const item of items) {
      const food = this.foodDatabase.get(item.foodId);
      if (!food) {
        throw new HealthError(
          `Food item not found: ${item.foodId}`,
          HealthErrorType.INVALID_DATA
        );
      }
      
      const multiplier = item.quantity / food.servingSize;
      const itemNutrition = this.scaleNutrition(food.nutrition, multiplier);
      
      mealItems.push({
        id: this.generateId(),
        foodId: item.foodId,
        name: food.name,
        quantity: item.quantity,
        unit: item.unit,
        nutrition: itemNutrition
      });
      
      totalNutrition = this.addNutrition(totalNutrition, itemNutrition);
    }
    
    const entry: MealEntry = {
      id: this.generateId(),
      userId,
      mealType,
      date: new Date(),
      items: mealItems,
      totalNutrition,
      totalMacros: this.calculateMacros(totalNutrition),
      notes,
      source: MealSource.MANUAL,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    // Store entry
    if (!this.mealEntries.has(userId)) {
      this.mealEntries.set(userId, []);
    }
    this.mealEntries.get(userId)!.push(entry);
    
    this.log('Meal logged', { userId, mealType, calories: totalNutrition.calories });
    
    return entry;
  }
  
  /**
   * Get daily nutrition summary for a user
   * @param userId - User ID
   * @param date - Date to summarize
   * @param activityLevel - User's activity level for targets
   * @returns Daily nutrition summary
   */
  getDailySummary(userId: string, date: Date, activityLevel: string = 'moderately_active'): DailyNutritionSummary {
    const entries = this.mealEntries.get(userId) || [];
    const dayEntries = entries.filter(e => 
      e.date.toDateString() === date.toDateString()
    );
    
    let totalNutrition = this.emptyNutrition();
    let waterIntake = 0;
    
    for (const entry of dayEntries) {
      totalNutrition = this.addNutrition(totalNutrition, entry.totalNutrition);
    }
    
    // Add water intake
    const waterLogs = this.waterLogs.get(userId) || [];
    for (const log of waterLogs) {
      if (log.timestamp.toDateString() === date.toDateString()) {
        waterIntake += log.amountMl;
      }
    }
    
    const targets = DEFAULT_TARGETS[activityLevel] || DEFAULT_TARGETS.moderately_active;
    const macros = this.calculateMacros(totalNutrition);
    
    const progress: NutritionProgress = {
      caloriesPercent: Math.min(100, (totalNutrition.calories / targets.calories) * 100),
      proteinPercent: Math.min(100, (macros.protein.grams / targets.protein) * 100),
      carbsPercent: Math.min(100, (macros.carbs.grams / targets.carbs) * 100),
      fatPercent: Math.min(100, (macros.fat.grams / targets.fat) * 100),
      fiberPercent: Math.min(100, (totalNutrition.dietaryFiber / targets.fiber) * 100),
      waterPercent: Math.min(100, (waterIntake / targets.water) * 100),
      remainingCalories: Math.max(0, targets.calories - totalNutrition.calories),
      status: totalNutrition.calories <= targets.calories ? 'under' : 'over'
    };
    
    return {
      userId,
      date,
      totalCalories: totalNutrition.calories,
      macros,
      nutrition: totalNutrition,
      meals: dayEntries,
      waterIntakeMl: waterIntake,
      targets,
      progress
    };
  }
  
  /**
   * Log water intake
   * @param userId - User ID
   * @param amountMl - Amount in milliliters
   * @returns Water intake log
   */
  async logWaterIntake(userId: string, amountMl: number): Promise<WaterIntakeLog> {
    const log: WaterIntakeLog = {
      id: this.generateId(),
      userId,
      amountMl,
      timestamp: new Date(),
      source: 'manual'
    };
    
    if (!this.waterLogs.has(userId)) {
      this.waterLogs.set(userId, []);
    }
    this.waterLogs.get(userId)!.push(log);
    
    return log;
  }
  
  /**
   * Generate meal plan for a user
   * @param request - Meal plan request
   * @returns Generated meal plan
   */
  async generateMealPlan(request: MealPlanRequest): Promise<MealPlan> {
    const days: MealPlanDay[] = [];
    const dailyCalories = request.dailyCalorieTarget;
    
    for (let dayNum = 0; dayNum < request.days; dayNum++) {
      const date = new Date(request.startDate);
      date.setDate(date.getDate() + dayNum);
      
      const meals = this.selectMealsForDay(
        dailyCalories,
        request.mealsPerDay,
        request.dietaryRestrictions,
        request.maxPrepTime
      );
      
      const totalCalories = meals.reduce((sum, m) => sum + m.calories, 0);
      
      days.push({
        dayNumber: dayNum + 1,
        date,
        totalCalories,
        meals
      });
    }
    
    const plan: MealPlan = {
      id: this.generateId(),
      userId: request.userId,
      name: `Custom Plan - ${request.days} Days`,
      description: `Generated meal plan with ${request.dailyCalorieTarget} calories/day`,
      startDate: request.startDate,
      endDate: new Date(request.startDate.getTime() + request.days * 24 * 60 * 60 * 1000),
      dailyCalorieTarget: request.dailyCalorieTarget,
      macroTargets: request.macroRatio,
      mealsPerDay: request.mealsPerDay,
      dietaryRestrictions: request.dietaryRestrictions,
      excludedIngredients: request.excludedIngredients,
      days,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    if (!this.mealPlans.has(request.userId)) {
      this.mealPlans.set(request.userId, []);
    }
    this.mealPlans.get(request.userId)!.push(plan);
    
    this.log('Meal plan generated', { userId: request.userId, days: request.days });
    
    return plan;
  }
  
  /**
   * Get recipe recommendations for a user
   * @param userId - User ID
   * @param dietaryRestrictions - Dietary restrictions
   * @param mealType - Optional meal type filter
   * @param limit - Maximum recommendations
   * @returns Recipe recommendations
   */
  getRecipeRecommendations(
    userId: string,
    dietaryRestrictions: DietaryRestriction[],
    mealType?: MealType,
    limit: number = 10
  ): RecipeRecommendation[] {
    let recipes = [...this.recipeDatabase];
    
    // Filter by dietary restrictions
    if (dietaryRestrictions.length > 0) {
      recipes = recipes.filter(r => 
        dietaryRestrictions.every(dr => r.dietaryTags.includes(dr))
      );
    }
    
    // Filter by meal type
    if (mealType) {
      recipes = recipes.filter(r => r.mealTypes.includes(mealType));
    }
    
    // Score and sort recipes
    const recommendations: RecipeRecommendation[] = recipes.map(recipe => ({
      recipe,
      matchScore: this.calculateMatchScore(recipe, dietaryRestrictions),
      matchReasons: this.getMatchReasons(recipe, dietaryRestrictions),
      dietaryCompatible: dietaryRestrictions.every(dr => recipe.dietaryTags.includes(dr)),
      estimatedCost: this.estimateRecipeCost(recipe)
    }));
    
    recommendations.sort((a, b) => b.matchScore - a.matchScore);
    
    return recommendations.slice(0, limit);
  }
  
  /**
   * Search food items
   * @param query - Search query
   * @param limit - Maximum results
   * @returns Matching food items
   */
  searchFood(query: string, limit: number = 20): FoodItem[] {
    const lowerQuery = query.toLowerCase();
    const results: FoodItem[] = [];
    
    for (const food of this.foodDatabase.values()) {
      if (
        food.name.toLowerCase().includes(lowerQuery) ||
        food.category?.toLowerCase().includes(lowerQuery) ||
        food.brand?.toLowerCase().includes(lowerQuery)
      ) {
        results.push(food);
      }
      
      if (results.length >= limit) break;
    }
    
    return results;
  }
  
  /**
   * Get recipe by ID
   * @param recipeId - Recipe ID
   * @returns Recipe or null
   */
  getRecipe(recipeId: string): Recipe | null {
    return this.recipeDatabase.find(r => r.id === recipeId) || null;
  }
  
  /**
   * Calculate match score for a recipe
   */
  private calculateMatchScore(recipe: Recipe, dietaryRestrictions: DietaryRestriction[]): number {
    let score = 50; // Base score
    
    // Dietary compatibility bonus
    const compatibleTags = dietaryRestrictions.filter(dr => recipe.dietaryTags.includes(dr));
    score += compatibleTags.length * 10;
    
    // Quick prep bonus
    if (recipe.totalTimeMinutes <= 30) {
      score += 10;
    }
    
    // Healthy bonus (high protein, low sugar)
    if (recipe.macros.protein > 25) {
      score += 5;
    }
    if (recipe.nutrition.addedSugars < 5) {
      score += 5;
    }
    
    return Math.min(100, score);
  }
  
  /**
   * Get match reasons for a recipe
   */
  private getMatchReasons(recipe: Recipe, dietaryRestrictions: DietaryRestriction[]): string[] {
    const reasons: string[] = [];
    
    if (recipe.totalTimeMinutes <= 30) {
      reasons.push('Quick to prepare');
    }
    
    if (recipe.macros.protein > 25) {
      reasons.push('High protein');
    }
    
    if (recipe.nutrition.dietaryFiber > 5) {
      reasons.push('High fiber');
    }
    
    const compatibleTags = dietaryRestrictions.filter(dr => recipe.dietaryTags.includes(dr));
    if (compatibleTags.length > 0) {
      reasons.push(`Matches ${compatibleTags.length} dietary preference(s)`);
    }
    
    return reasons;
  }
  
  /**
   * Estimate recipe cost
   */
  private estimateRecipeCost(recipe: Recipe): number {
    // Simple estimation based on ingredient count
    return recipe.ingredients.length * 1.5;
  }
  
  /**
   * Select meals for a day
   */
  private selectMealsForDay(
    dailyCalories: number,
    mealsPerDay: number,
    dietaryRestrictions: DietaryRestriction[],
    maxPrepTime?: number
  ): PlannedMeal[] {
    const meals: PlannedMeal[] = [];
    const mealTypes = [MealType.BREAKFAST, MealType.LUNCH, MealType.DINNER];
    const caloriesPerMeal = Math.round(dailyCalories / mealsPerDay);
    
    for (let i = 0; i < Math.min(mealsPerDay, mealTypes.length); i++) {
      const mealType = mealTypes[i];
      
      // Find matching recipes
      const matchingRecipes = this.recipeDatabase.filter(r => 
        r.mealTypes.includes(mealType) &&
        dietaryRestrictions.every(dr => r.dietaryTags.includes(dr)) &&
        (!maxPrepTime || r.prepTimeMinutes <= maxPrepTime)
      );
      
      if (matchingRecipes.length > 0) {
        const recipe = matchingRecipes[Math.floor(Math.random() * matchingRecipes.length)];
        
        meals.push({
          id: this.generateId(),
          mealType,
          recipeId: recipe.id,
          name: recipe.name,
          description: recipe.description,
          calories: recipe.nutrition.calories,
          macros: recipe.macros,
          prepTimeMinutes: recipe.prepTimeMinutes,
          cookTimeMinutes: recipe.cookTimeMinutes,
          servings: recipe.servings,
          ingredients: recipe.ingredients,
          instructions: recipe.instructions
        });
      }
    }
    
    return meals;
  }
  
  /**
   * Create empty nutrition object
   */
  private emptyNutrition(): NutritionalInfo {
    return {
      calories: 0,
      totalFat: 0,
      saturatedFat: 0,
      transFat: 0,
      cholesterol: 0,
      sodium: 0,
      totalCarbs: 0,
      dietaryFiber: 0,
      totalSugars: 0,
      addedSugars: 0,
      protein: 0
    };
  }
  
  /**
   * Scale nutrition by multiplier
   */
  private scaleNutrition(nutrition: NutritionalInfo, multiplier: number): NutritionalInfo {
    return {
      calories: nutrition.calories * multiplier,
      totalFat: nutrition.totalFat * multiplier,
      saturatedFat: nutrition.saturatedFat * multiplier,
      transFat: nutrition.transFat * multiplier,
      cholesterol: nutrition.cholesterol * multiplier,
      sodium: nutrition.sodium * multiplier,
      totalCarbs: nutrition.totalCarbs * multiplier,
      dietaryFiber: nutrition.dietaryFiber * multiplier,
      totalSugars: nutrition.totalSugars * multiplier,
      addedSugars: nutrition.addedSugars * multiplier,
      protein: nutrition.protein * multiplier
    };
  }
  
  /**
   * Add two nutrition objects
   */
  private addNutrition(a: NutritionalInfo, b: NutritionalInfo): NutritionalInfo {
    return {
      calories: a.calories + b.calories,
      totalFat: a.totalFat + b.totalFat,
      saturatedFat: a.saturatedFat + b.saturatedFat,
      transFat: a.transFat + b.transFat,
      cholesterol: a.cholesterol + b.cholesterol,
      sodium: a.sodium + b.sodium,
      totalCarbs: a.totalCarbs + b.totalCarbs,
      dietaryFiber: a.dietaryFiber + b.dietaryFiber,
      totalSugars: a.totalSugars + b.totalSugars,
      addedSugars: a.addedSugars + b.addedSugars,
      protein: a.protein + b.protein
    };
  }
  
  /**
   * Calculate macro breakdown
   */
  private calculateMacros(nutrition: NutritionalInfo): MacroBreakdown {
    const proteinCalories = nutrition.protein * 4;
    const carbsCalories = nutrition.totalCarbs * 4;
    const fatCalories = nutrition.totalFat * 9;
    const totalCalories = proteinCalories + carbsCalories + fatCalories || 1;
    
    return {
      protein: {
        grams: nutrition.protein,
        percentage: Math.round((proteinCalories / totalCalories) * 100),
        calories: proteinCalories
      },
      carbs: {
        grams: nutrition.totalCarbs,
        percentage: Math.round((carbsCalories / totalCalories) * 100),
        calories: carbsCalories
      },
      fat: {
        grams: nutrition.totalFat,
        percentage: Math.round((fatCalories / totalCalories) * 100),
        calories: fatCalories
      },
      fiber: nutrition.dietaryFiber
    };
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `nut_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Log a message
   */
  private log(message: string, context?: Record<string, unknown>): void {
    if (this.logger) {
      this.logger(`[Nutrition] ${message}`, context);
    }
  }
}
