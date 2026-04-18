/**
 * Casper Travel & Immigration Intelligence System - Cost Comparison Service
 * 
 * Compares cost of living between cities and generates detailed reports.
 * 
 * @module @casper/travel/cost-of-living/comparisons
 */

import { CostOfLivingAPIClient } from '../apis/client';
import {
  CostOfLivingData,
  CostComparison,
  CategoryComparison,
  MonthlyBudgetEstimate,
  TravelAPIConfig,
  TravelLogger
} from '../../types';

/**
 * Cost Comparison Service
 */
export class CostComparisonService {
  private apiClient: CostOfLivingAPIClient;
  private logger: TravelLogger;

  constructor(config: TravelAPIConfig, logger: TravelLogger) {
    this.apiClient = new CostOfLivingAPIClient(config, logger);
    this.logger = logger;
  }

  /**
   * Compare cost of living between two cities
   */
  async compareCities(
    sourceCity: string,
    sourceCountry: string,
    targetCity: string,
    targetCountry: string
  ): Promise<CostComparison> {
    this.logger.info(`Comparing cost of living: ${sourceCity} vs ${targetCity}`);

    const [sourceData, targetData] = await Promise.all([
      this.apiClient.getCostOfLiving(sourceCity, sourceCountry),
      this.apiClient.getCostOfLiving(targetCity, targetCountry)
    ]);

    return this.generateComparison(sourceData, targetData);
  }

  /**
   * Generate comparison between two cost of living datasets
   */
  private generateComparison(source: CostOfLivingData, target: CostOfLivingData): CostComparison {
    const costDifference = this.calculatePercentageDifference(source.costIndex, target.costIndex);
    const rentDifference = this.calculatePercentageDifference(source.rentIndex, target.rentIndex);
    const costPlusRentDifference = this.calculatePercentageDifference(
      source.costPlusRentIndex,
      target.costPlusRentIndex
    );

    return {
      sourceCity: source.cityName,
      targetCity: target.cityName,
      costDifferencePercent: costDifference,
      rentDifferencePercent: rentDifference,
      costPlusRentDifferencePercent: costPlusRentDifference,
      categoryComparisons: this.generateCategoryComparisons(source, target),
      monthlyBudgetEstimate: this.generateMonthlyBudgetEstimate(target),
      comparedAt: new Date()
    };
  }

  /**
   * Calculate percentage difference
   */
  private calculatePercentageDifference(source: number, target: number): number {
    if (source === 0) return target > 0 ? 100 : 0;
    return ((target - source) / source) * 100;
  }

  /**
   * Generate category comparisons
   */
  private generateCategoryComparisons(source: CostOfLivingData, target: CostOfLivingData): CategoryComparison[] {
    const comparisons: CategoryComparison[] = [];

    // Housing comparison
    const sourceHousing = this.getAverageHousingCost(source);
    const targetHousing = this.getAverageHousingCost(target);
    comparisons.push({
      category: 'Housing',
      sourceCost: sourceHousing,
      targetCost: targetHousing,
      differencePercent: this.calculatePercentageDifference(sourceHousing, targetHousing)
    });

    // Food comparison
    const sourceFood = this.getAverageFoodCost(source);
    const targetFood = this.getAverageFoodCost(target);
    comparisons.push({
      category: 'Food',
      sourceCost: sourceFood,
      targetCost: targetFood,
      differencePercent: this.calculatePercentageDifference(sourceFood, targetFood)
    });

    // Transportation comparison
    const sourceTransport = this.getAverageTransportCost(source);
    const targetTransport = this.getAverageTransportCost(target);
    comparisons.push({
      category: 'Transportation',
      sourceCost: sourceTransport,
      targetCost: targetTransport,
      differencePercent: this.calculatePercentageDifference(sourceTransport, targetTransport)
    });

    // Utilities comparison
    comparisons.push({
      category: 'Utilities',
      sourceCost: source.categories.utilities.basicUtilities,
      targetCost: target.categories.utilities.basicUtilities,
      differencePercent: this.calculatePercentageDifference(
        source.categories.utilities.basicUtilities,
        target.categories.utilities.basicUtilities
      )
    });

    // Healthcare comparison
    const sourceHealthcare = this.getAverageHealthcareCost(source);
    const targetHealthcare = this.getAverageHealthcareCost(target);
    comparisons.push({
      category: 'Healthcare',
      sourceCost: sourceHealthcare,
      targetCost: targetHealthcare,
      differencePercent: this.calculatePercentageDifference(sourceHealthcare, targetHealthcare)
    });

    return comparisons;
  }

  /**
   * Get average housing cost
   */
  private getAverageHousingCost(data: CostOfLivingData): number {
    const housing = data.categories.housing;
    return (
      (housing.rentCityCenter1BR +
        housing.rentOutsideCenter1BR +
        housing.rentCityCenter3BR +
        housing.rentOutsideCenter3BR) /
      4
    );
  }

  /**
   * Get average food cost
   */
  private getAverageFoodCost(data: CostOfLivingData): number {
    const food = data.categories.food;
    return (
      (food.mealInexpensive +
        food.mealMidRange2People +
        data.groceriesIndex * 10) /
      3
    );
  }

  /**
   * Get average transport cost
   */
  private getAverageTransportCost(data: CostOfLivingData): number {
    const transport = data.categories.transportation;
    return (transport.oneWayTicket * 40 + transport.monthlyPass) / 2;
  }

  /**
   * Get average healthcare cost
   */
  private getAverageHealthcareCost(data: CostOfLivingData): number {
    const healthcare = data.categories.healthcare;
    return (
      (healthcare.doctorVisit +
        healthcare.dentistVisit +
        healthcare.gymMembership) /
      3
    );
  }

  /**
   * Generate monthly budget estimate
   */
  private generateMonthlyBudgetEstimate(data: CostOfLivingData): MonthlyBudgetEstimate {
    const housing = data.categories.housing;
    const food = data.categories.food;
    const transport = data.categories.transportation;
    const utilities = data.categories.utilities;

    const singlePersonBreakdown = {
      rent: housing.rentCityCenter1BR,
      food: food.mealInexpensive * 60 + data.groceriesIndex * 20,
      transport: transport.monthlyPass,
      utilities: utilities.basicUtilities,
      entertainment: data.categories.entertainment.cinema * 4 + data.categories.entertainment.fitnessClub,
      miscellaneous: data.categories.clothing.jeans / 12 + data.categories.miscellaneous.jeans / 12
    };

    const familyOfFourBreakdown = {
      rent: housing.rentCityCenter3BR,
      food: food.mealMidRange2People * 16 + data.groceriesIndex * 80,
      transport: transport.monthlyPass * 2,
      utilities: utilities.basicUtilities * 1.5,
      entertainment: data.categories.entertainment.cinema * 8 + data.categories.entertainment.fitnessClub * 2,
      education: data.categories.education.preschoolMonthly,
      miscellaneous: data.categories.clothing.jeans / 6 + data.categories.miscellaneous.jeans / 6
    };

    return {
      singlePerson: {
        total: Object.values(singlePersonBreakdown).reduce((a, b) => a + b, 0),
        currency: data.currencyCode,
        breakdown: singlePersonBreakdown
      },
      familyOfFour: {
        total: Object.values(familyOfFourBreakdown).reduce((a, b) => a + b, 0),
        currency: data.currencyCode,
        breakdown: familyOfFourBreakdown
      },
      excludesRent: false
    };
  }

  /**
   * Get cost of living data for a city
   */
  async getCityData(cityName: string, countryCode: string): Promise<CostOfLivingData> {
    return this.apiClient.getCostOfLiving(cityName, countryCode);
  }

  /**
   * Convert cost data to different currency
   */
  async convertCostDataToCurrency(
    data: CostOfLivingData,
    targetCurrency: string
  ): Promise<CostOfLivingData> {
    if (data.currencyCode === targetCurrency) {
      return data;
    }

    const { convertedAmount, rate } = await this.apiClient.convertCurrency(
      1,
      data.currencyCode,
      targetCurrency
    );

    // Create a copy with converted values
    const converted = JSON.parse(JSON.stringify(data)) as CostOfLivingData;
    converted.currencyCode = targetCurrency;

    // Convert all numeric values in categories
    this.convertCategories(converted.categories, rate.rate);
    converted.costIndex = converted.costIndex; // Indices remain the same
    converted.rentIndex = converted.rentIndex;
    converted.costPlusRentIndex = converted.costPlusRentIndex;
    converted.groceriesIndex = converted.groceriesIndex;
    converted.restaurantIndex = converted.restaurantIndex;
    converted.purchasingPowerIndex = converted.purchasingPowerIndex;

    return converted;
  }

  /**
   * Convert numeric values in an object
   */
  private convertCategories(categories: CostOfLivingData['categories'], rate: number): void {
    const categoryKeys = Object.keys(categories) as (keyof CostOfLivingData['categories'])[];
    
    for (const key of categoryKeys) {
      const category = categories[key] as unknown as Record<string, unknown>;
      for (const subKey in category) {
        if (typeof category[subKey] === 'number') {
          category[subKey] = (category[subKey] as number) * rate;
        }
      }
    }
  }
}

/**
 * Create a cost comparison service
 */
export function createCostComparisonService(
  config: TravelAPIConfig,
  logger: TravelLogger
): CostComparisonService {
  return new CostComparisonService(config, logger);
}

export default CostComparisonService;
