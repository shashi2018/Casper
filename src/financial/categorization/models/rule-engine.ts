/**
 * Casper Transaction Categorization Engine - Rule Engine
 * 
 * Rule-based categorization system for edge cases and specific patterns.
 * Supports pattern matching for merchant names, descriptions, and amounts.
 * 
 * @module @casper/financial/categorization/models/rule-engine
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import {
  CategorizationRule,
  RuleCondition,
  RuleEngineResult,
  TransactionCategory
} from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Rule Engine
 * 
 * Evaluates transactions against a set of categorization rules.
 * Rules are applied in priority order (lower priority number = higher priority).
 */
export class RuleEngine {
  private rules: Map<string, CategorizationRule> = new Map();
  private categories: Map<string, TransactionCategory> = new Map();
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new rule engine
   */
  constructor() {
    this.logger = getLogger();
  }

  /**
   * Add a rule to the engine
   * 
   * @param rule - Rule to add
   */
  addRule(rule: CategorizationRule): void {
    this.rules.set(rule.id, rule);
    this.logger.debug('Rule added', { ruleId: rule.id, name: rule.name, priority: rule.priority });
  }

  /**
   * Add multiple rules
   * 
   * @param rules - Rules to add
   */
  addRules(rules: CategorizationRule[]): void {
    for (const rule of rules) {
      this.addRule(rule);
    }
    this.logger.info('Rules added', { count: rules.length, totalRules: this.rules.size });
  }

  /**
   * Remove a rule by ID
   * 
   * @param ruleId - Rule ID to remove
   * @returns True if rule was removed
   */
  removeRule(ruleId: string): boolean {
    const result = this.rules.delete(ruleId);
    if (result) {
      this.logger.debug('Rule removed', { ruleId });
    }
    return result;
  }

  /**
   * Update an existing rule
   * 
   * @param rule - Updated rule
   * @returns True if rule was updated
   */
  updateRule(rule: CategorizationRule): boolean {
    if (!this.rules.has(rule.id)) {
      return false;
    }
    this.rules.set(rule.id, rule);
    this.logger.debug('Rule updated', { ruleId: rule.id });
    return true;
  }

  /**
   * Get a rule by ID
   * 
   * @param ruleId - Rule ID
   * @returns Rule or undefined
   */
  getRule(ruleId: string): CategorizationRule | undefined {
    return this.rules.get(ruleId);
  }

  /**
   * Get all rules
   * 
   * @param includeInactive - Whether to include inactive rules
   * @returns Array of rules
   */
  getAllRules(includeInactive: boolean = false): CategorizationRule[] {
    const rules = Array.from(this.rules.values());
    if (!includeInactive) {
      return rules.filter(rule => rule.isActive);
    }
    return rules;
  }

  /**
   * Get rules sorted by priority
   * 
   * @returns Rules sorted by priority (ascending)
   */
  getRulesByPriority(): CategorizationRule[] {
    return this.getAllRules()
      .sort((a, b) => a.priority - b.priority);
  }

  /**
   * Set category lookup map
   * 
   * @param categories - Category map
   */
  setCategories(categories: Map<string, TransactionCategory>): void {
    this.categories = categories;
  }

  /**
   * Evaluate a transaction against all rules
   * 
   * @param transaction - Transaction to evaluate
   * @returns First matching rule result or null
   */
  evaluate(transaction: PlaidTransaction): RuleEngineResult | null {
    const sortedRules = this.getRulesByPriority();

    for (const rule of sortedRules) {
      if (!rule.isActive) {
        continue;
      }

      const matchResult = this.evaluateRule(transaction, rule);
      if (matchResult) {
        // Update match count
        rule.matchCount++;
        rule.lastMatchedAt = new Date();

        this.logger.debug('Rule matched', {
          ruleId: rule.id,
          ruleName: rule.name,
          categoryId: rule.categoryId
        });

        return matchResult;
      }
    }

    return null;
  }

  /**
   * Evaluate a single rule against a transaction
   */
  private evaluateRule(
    transaction: PlaidTransaction,
    rule: CategorizationRule
  ): RuleEngineResult | null {
    const matchedConditions: RuleCondition[] = [];

    for (const condition of rule.conditions) {
      if (!this.evaluateCondition(transaction, condition)) {
        return null;
      }
      matchedConditions.push(condition);
    }

    return {
      ruleId: rule.id,
      categoryId: rule.categoryId,
      confidence: 1.0,
      matchedRule: rule,
      matchedConditions
    };
  }

  /**
   * Evaluate a single condition against a transaction
   */
  private evaluateCondition(
    transaction: PlaidTransaction,
    condition: RuleCondition
  ): boolean {
    const fieldValue = this.getFieldValue(transaction, condition.field);
    
    if (fieldValue === undefined || fieldValue === null) {
      return condition.negate || false;
    }

    let matches = false;

    switch (condition.matchType) {
      case 'contains':
        matches = this.containsMatch(fieldValue, condition.value as string, condition.caseInsensitive);
        break;
      case 'equals':
        matches = this.equalsMatch(fieldValue, condition.value as string | number, condition.caseInsensitive);
        break;
      case 'regex':
        matches = this.regexMatch(fieldValue, condition.value as string, condition.caseInsensitive);
        break;
      case 'starts_with':
        matches = this.startsWithMatch(fieldValue, condition.value as string, condition.caseInsensitive);
        break;
      case 'ends_with':
        matches = this.endsWithMatch(fieldValue, condition.value as string, condition.caseInsensitive);
        break;
      case 'greater_than':
        matches = this.greaterThanMatch(fieldValue, condition.value as number);
        break;
      case 'less_than':
        matches = this.lessThanMatch(fieldValue, condition.value as number);
        break;
      case 'between':
        matches = this.betweenMatch(fieldValue, condition.value as Array<string | number>);
        break;
      case 'in':
        matches = this.inMatch(fieldValue, condition.value as Array<string | number>, condition.caseInsensitive);
        break;
      default:
        matches = false;
    }

    return condition.negate ? !matches : matches;
  }

  /**
   * Get field value from transaction
   */
  private getFieldValue(
    transaction: PlaidTransaction,
    field: RuleCondition['field']
  ): string | number | undefined {
    switch (field) {
      case 'description':
        return transaction.name;
      case 'merchant_name':
        return transaction.merchant_name;
      case 'original_description':
        return transaction.original_description;
      case 'amount':
        return transaction.amount;
      case 'category':
        return transaction.category?.join(' ');
      case 'transaction_type':
        return transaction.transaction_type;
      default:
        return undefined;
    }
  }

  /**
   * Contains match
   */
  private containsMatch(
    fieldValue: string | number,
    pattern: string,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue !== 'string') {
      return false;
    }
    const searchValue = caseInsensitive ? fieldValue.toLowerCase() : fieldValue;
    const searchPattern = caseInsensitive ? pattern.toLowerCase() : pattern;
    return searchValue.includes(searchPattern);
  }

  /**
   * Equals match
   */
  private equalsMatch(
    fieldValue: string | number,
    value: string | number,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue !== typeof value) {
      return false;
    }
    if (typeof fieldValue === 'string' && typeof value === 'string') {
      return caseInsensitive 
        ? fieldValue.toLowerCase() === value.toLowerCase()
        : fieldValue === value;
    }
    return fieldValue === value;
  }

  /**
   * Regex match
   */
  private regexMatch(
    fieldValue: string | number,
    pattern: string,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue !== 'string') {
      return false;
    }
    try {
      const flags = caseInsensitive ? 'i' : '';
      const regex = new RegExp(pattern, flags);
      return regex.test(fieldValue);
    } catch {
      return false;
    }
  }

  /**
   * Starts with match
   */
  private startsWithMatch(
    fieldValue: string | number,
    prefix: string,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue !== 'string') {
      return false;
    }
    const searchValue = caseInsensitive ? fieldValue.toLowerCase() : fieldValue;
    const searchPrefix = caseInsensitive ? prefix.toLowerCase() : prefix;
    return searchValue.startsWith(searchPrefix);
  }

  /**
   * Ends with match
   */
  private endsWithMatch(
    fieldValue: string | number,
    suffix: string,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue !== 'string') {
      return false;
    }
    const searchValue = caseInsensitive ? fieldValue.toLowerCase() : fieldValue;
    const searchSuffix = caseInsensitive ? suffix.toLowerCase() : suffix;
    return searchValue.endsWith(searchSuffix);
  }

  /**
   * Greater than match
   */
  private greaterThanMatch(
    fieldValue: string | number,
    value: number
  ): boolean {
    const numValue = typeof fieldValue === 'string' ? parseFloat(fieldValue) : fieldValue;
    return !isNaN(numValue) && numValue > value;
  }

  /**
   * Less than match
   */
  private lessThanMatch(
    fieldValue: string | number,
    value: number
  ): boolean {
    const numValue = typeof fieldValue === 'string' ? parseFloat(fieldValue) : fieldValue;
    return !isNaN(numValue) && numValue < value;
  }

  /**
   * Between match
   */
  private betweenMatch(
    fieldValue: string | number,
    range: Array<string | number>
  ): boolean {
    if (range.length !== 2) {
      return false;
    }
    const numValue = typeof fieldValue === 'string' ? parseFloat(fieldValue) : fieldValue;
    const min = typeof range[0] === 'string' ? parseFloat(range[0]) : range[0];
    const max = typeof range[1] === 'string' ? parseFloat(range[1]) : range[1];
    return !isNaN(numValue) && !isNaN(min) && !isNaN(max) && numValue >= min && numValue <= max;
  }

  /**
   * In match
   */
  private inMatch(
    fieldValue: string | number,
    values: Array<string | number>,
    caseInsensitive: boolean = true
  ): boolean {
    if (typeof fieldValue === 'string') {
      return values.some(v => {
        if (typeof v === 'string') {
          return caseInsensitive 
            ? fieldValue.toLowerCase() === v.toLowerCase()
            : fieldValue === v;
        }
        return false;
      });
    }
    return values.includes(fieldValue);
  }

  /**
   * Get rule statistics
   */
  getStats(): {
    totalRules: number;
    activeRules: number;
    userDefinedRules: number;
    rulesByCategory: Map<string, number>;
    mostMatchedRules: Array<{ ruleId: string; name: string; matchCount: number }>;
  } {
    const allRules = Array.from(this.rules.values());
    const activeRules = allRules.filter(r => r.isActive);
    const userDefinedRules = allRules.filter(r => r.isUserDefined);

    const rulesByCategory = new Map<string, number>();
    for (const rule of allRules) {
      rulesByCategory.set(rule.categoryId, (rulesByCategory.get(rule.categoryId) || 0) + 1);
    }

    const mostMatchedRules = allRules
      .filter(r => r.matchCount > 0)
      .sort((a, b) => b.matchCount - a.matchCount)
      .slice(0, 10)
      .map(r => ({ ruleId: r.id, name: r.name, matchCount: r.matchCount }));

    return {
      totalRules: allRules.length,
      activeRules: activeRules.length,
      userDefinedRules: userDefinedRules.length,
      rulesByCategory,
      mostMatchedRules
    };
  }

  /**
   * Export rules for serialization
   */
  exportRules(): CategorizationRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Import rules from serialized data
   * 
   * @param rules - Rules to import
   */
  importRules(rules: CategorizationRule[]): void {
    this.rules.clear();
    for (const rule of rules) {
      this.rules.set(rule.id, rule);
    }
    this.logger.info('Rules imported', { count: rules.length });
  }

  /**
   * Clear all rules
   */
  clearRules(): void {
    this.rules.clear();
    this.logger.info('All rules cleared');
  }
}

/**
 * Create a new rule engine instance
 */
export function createRuleEngine(): RuleEngine {
  return new RuleEngine();
}
