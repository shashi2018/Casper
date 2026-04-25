/**
 * Casper Transaction Categorization Engine - Validation Utilities
 * 
 * Validation utilities for categorization requests, categories, rules,
 * and feedback data.
 * 
 * @module @casper/financial/categorization/utils/validation
 */

import {
  TransactionCategory,
  CategorizationRule,
  RuleCondition,
  CategorizationFeedback,
  CategorizationRequest,
  CategoryMergeRequest,
  CategorySplitRequest,
  MLCategorizationModel,
  ModelTrainingConfig
} from '../types';

/**
 * Validation error
 */
export interface ValidationError {
  /** Field that failed validation */
  field: string;
  /** Error message */
  message: string;
  /** Error code */
  code: string;
}

/**
 * Validation result
 */
export interface ValidationResult {
  /** Whether validation passed */
  valid: boolean;
  /** Validation errors */
  errors: ValidationError[];
}

/**
 * Create a validation result
 */
function createResult(valid: boolean, errors: ValidationError[] = []): ValidationResult {
  return { valid, errors };
}

/**
 * Add an error to the errors array
 */
function addError(
  errors: ValidationError[],
  field: string,
  message: string,
  code: string = 'VALIDATION_ERROR'
): void {
  errors.push({ field, message, code });
}

/**
 * Validate a transaction category
 * 
 * @param category - Category to validate
 * @param isUpdate - Whether this is an update operation
 * @returns Validation result
 */
export function validateCategory(
  category: Partial<TransactionCategory>,
  isUpdate: boolean = false
): ValidationResult {
  const errors: ValidationError[] = [];

  // Name validation
  if (!isUpdate && (!category.name || category.name.trim().length === 0)) {
    addError(errors, 'name', 'Category name is required');
  } else if (category.name !== undefined && category.name.trim().length === 0) {
    addError(errors, 'name', 'Category name cannot be empty');
  } else if (category.name && category.name.length > 100) {
    addError(errors, 'name', 'Category name must be less than 100 characters');
  }

  // Description validation
  if (category.description && category.description.length > 500) {
    addError(errors, 'description', 'Description must be less than 500 characters');
  }

  // Keywords validation
  if (category.keywords) {
    if (!Array.isArray(category.keywords)) {
      addError(errors, 'keywords', 'Keywords must be an array');
    } else if (category.keywords.length > 50) {
      addError(errors, 'keywords', 'Keywords must have at most 50 items');
    } else {
      category.keywords.forEach((keyword, index) => {
        if (typeof keyword !== 'string' || keyword.trim().length === 0) {
          addError(errors, `keywords[${index}]`, 'Each keyword must be a non-empty string');
        } else if (keyword.length > 50) {
          addError(errors, `keywords[${index}]`, `Keyword must be less than 50 characters`);
        }
      });
    }
  }

  // Merchant patterns validation
  if (category.merchantPatterns) {
    if (!Array.isArray(category.merchantPatterns)) {
      addError(errors, 'merchantPatterns', 'Merchant patterns must be an array');
    } else if (category.merchantPatterns.length > 100) {
      addError(errors, 'merchantPatterns', 'Merchant patterns must have at most 100 items');
    } else {
      category.merchantPatterns.forEach((pattern, index) => {
        if (typeof pattern !== 'string' || pattern.trim().length === 0) {
          addError(errors, `merchantPatterns[${index}]`, 'Each pattern must be a non-empty string');
        }
      });
    }
  }

  // Color validation
  if (category.color && !/^#[0-9A-Fa-f]{6}$/.test(category.color)) {
    addError(errors, 'color', 'Color must be a valid hex color (e.g., #FF0000)');
  }

  // Parent ID validation (for hierarchical categories)
  if (category.parentId && typeof category.parentId !== 'string') {
    addError(errors, 'parentId', 'Parent ID must be a string');
  }

  // ID validation for updates: only fail if id is explicitly provided but empty
  if (isUpdate && category.id !== undefined && !category.id) {
    addError(errors, 'id', 'Category ID is required for updates');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate a categorization rule
 * 
 * @param rule - Rule to validate
 * @param isUpdate - Whether this is an update operation
 * @returns Validation result
 */
export function validateRule(
  rule: Partial<CategorizationRule>,
  isUpdate: boolean = false
): ValidationResult {
  const errors: ValidationError[] = [];

  // Name validation
  if (!rule.name || rule.name.trim().length === 0) {
    addError(errors, 'name', 'Rule name is required');
  } else if (rule.name.length > 100) {
    addError(errors, 'name', 'Rule name must be less than 100 characters');
  }

  // Category ID validation
  if (!rule.categoryId || rule.categoryId.trim().length === 0) {
    addError(errors, 'categoryId', 'Category ID is required');
  }

  // Priority validation
  if (rule.priority !== undefined) {
    if (typeof rule.priority !== 'number' || rule.priority < 0) {
      addError(errors, 'priority', 'Priority must be a non-negative number');
    }
  }

  // Conditions validation
  if (!rule.conditions || rule.conditions.length === 0) {
    addError(errors, 'conditions', 'At least one condition is required');
  } else {
    rule.conditions.forEach((condition, index) => {
      const conditionErrors = validateRuleCondition(condition);
      errors.push(...conditionErrors.map(e => ({
        ...e,
        field: `conditions[${index}].${e.field}`
      })));
    });
  }

  // ID validation for updates
  if (isUpdate && !rule.id) {
    addError(errors, 'id', 'Rule ID is required for updates');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate a rule condition
 * 
 * @param condition - Condition to validate
 * @returns Array of validation errors
 */
export function validateRuleCondition(condition: Partial<RuleCondition>): ValidationError[] {
  const errors: ValidationError[] = [];

  // Field validation
  const validFields = ['description', 'merchant_name', 'original_description', 'amount', 'category', 'transaction_type'];
  if (!condition.field || !validFields.includes(condition.field)) {
    errors.push({
      field: 'field',
      message: `Field must be one of: ${validFields.join(', ')}`,
      code: 'INVALID_FIELD'
    });
  }

  // Match type validation
  const validMatchTypes = ['contains', 'equals', 'regex', 'starts_with', 'ends_with', 'greater_than', 'less_than', 'between', 'in'];
  if (!condition.matchType || !validMatchTypes.includes(condition.matchType)) {
    errors.push({
      field: 'matchType',
      message: `Match type must be one of: ${validMatchTypes.join(', ')}`,
      code: 'INVALID_MATCH_TYPE'
    });
  }

  // Value validation
  if (condition.value === undefined || condition.value === null) {
    errors.push({
      field: 'value',
      message: 'Value is required',
      code: 'MISSING_VALUE'
    });
  } else {
    // Validate regex patterns
    if (condition.matchType === 'regex' && typeof condition.value === 'string') {
      try {
        new RegExp(condition.value);
      } catch {
        errors.push({
          field: 'value',
          message: 'Invalid regular expression pattern',
          code: 'INVALID_REGEX'
        });
      }
    }

    // Validate numeric values for amount comparisons
    if (['greater_than', 'less_than'].includes(condition.matchType || '') && typeof condition.value !== 'number') {
      errors.push({
        field: 'value',
        message: 'Value must be a number for numeric comparisons',
        code: 'INVALID_NUMERIC_VALUE'
      });
    }

    // Validate array values for 'in' and 'between'
    if (['in', 'between'].includes(condition.matchType || '')) {
      if (!Array.isArray(condition.value)) {
        errors.push({
          field: 'value',
          message: 'Value must be an array for "in" and "between" match types',
          code: 'INVALID_ARRAY_VALUE'
        });
      } else if (condition.matchType === 'between' && condition.value.length !== 2) {
        errors.push({
          field: 'value',
          message: 'Value must have exactly 2 elements for "between" match type',
          code: 'INVALID_BETWEEN_VALUE'
        });
      }
    }
  }

  return errors;
}

/**
 * Validate a categorization request
 * 
 * @param request - Request to validate
 * @returns Validation result
 */
export function validateCategorizationRequest(request: Partial<CategorizationRequest>): ValidationResult {
  const errors: ValidationError[] = [];

  // Transaction validation
  if (!request.transaction) {
    addError(errors, 'transaction', 'Transaction is required');
  } else {
    if (!request.transaction.transaction_id) {
      addError(errors, 'transaction.transaction_id', 'Transaction ID is required');
    }
    if (typeof request.transaction.amount !== 'number') {
      addError(errors, 'transaction.amount', 'Transaction amount must be a number');
    }
    if (!request.transaction.name || request.transaction.name.trim().length === 0) {
      addError(errors, 'transaction.name', 'Transaction name is required');
    }
  }

  // User ID validation
  if (!request.userId || request.userId.trim().length === 0) {
    addError(errors, 'userId', 'User ID is required');
  }

  // Confidence threshold validation
  if (request.minConfidence !== undefined) {
    if (typeof request.minConfidence !== 'number' || request.minConfidence < 0 || request.minConfidence > 1) {
      addError(errors, 'minConfidence', 'Minimum confidence must be between 0 and 1');
    }
  }

  // Max alternatives validation
  if (request.maxAlternatives !== undefined) {
    if (typeof request.maxAlternatives !== 'number' || request.maxAlternatives < 0 || request.maxAlternatives > 10) {
      addError(errors, 'maxAlternatives', 'Maximum alternatives must be between 0 and 10');
    }
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate categorization feedback
 * 
 * @param feedback - Feedback to validate
 * @returns Validation result
 */
export function validateFeedback(feedback: Partial<CategorizationFeedback>): ValidationResult {
  const errors: ValidationError[] = [];

  // User ID validation
  if (!feedback.userId || feedback.userId.trim().length === 0) {
    addError(errors, 'userId', 'User ID is required');
  }

  // Transaction ID validation
  if (!feedback.transactionId || feedback.transactionId.trim().length === 0) {
    addError(errors, 'transactionId', 'Transaction ID is required');
  }

  // Original category ID validation
  if (!feedback.originalCategoryId || feedback.originalCategoryId.trim().length === 0) {
    addError(errors, 'originalCategoryId', 'Original category ID is required');
  }

  // Corrected category ID validation (if provided)
  if (feedback.correctedCategoryId && feedback.correctedCategoryId.trim().length === 0) {
    addError(errors, 'correctedCategoryId', 'Corrected category ID must be non-empty if provided');
  }

  // User confidence rating validation
  if (feedback.userConfidenceRating !== undefined) {
    if (typeof feedback.userConfidenceRating !== 'number' || 
        feedback.userConfidenceRating < 1 || 
        feedback.userConfidenceRating > 5) {
      addError(errors, 'userConfidenceRating', 'User confidence rating must be between 1 and 5');
    }
  }

  // Comments validation
  if (feedback.comments && feedback.comments.length > 500) {
    addError(errors, 'comments', 'Comments must be less than 500 characters');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate category merge request
 * 
 * @param request - Merge request to validate
 * @returns Validation result
 */
export function validateCategoryMergeRequest(request: Partial<CategoryMergeRequest>): ValidationResult {
  const errors: ValidationError[] = [];

  // Source category IDs validation
  if (!request.sourceCategoryIds || request.sourceCategoryIds.length === 0) {
    addError(errors, 'sourceCategoryIds', 'At least one source category ID is required');
  } else if (request.sourceCategoryIds.length < 2) {
    addError(errors, 'sourceCategoryIds', 'At least two source categories are required for merge');
  }

  // Target category ID validation
  if (!request.targetCategoryId || request.targetCategoryId.trim().length === 0) {
    addError(errors, 'targetCategoryId', 'Target category ID is required');
  }

  // Check that target is not in sources
  if (request.sourceCategoryIds && request.targetCategoryId) {
    if (request.sourceCategoryIds.includes(request.targetCategoryId)) {
      addError(errors, 'targetCategoryId', 'Target category cannot be one of the source categories');
    }
  }

  // User ID validation
  if (!request.userId || request.userId.trim().length === 0) {
    addError(errors, 'userId', 'User ID is required');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate category split request
 * 
 * @param request - Split request to validate
 * @returns Validation result
 */
export function validateCategorySplitRequest(request: Partial<CategorySplitRequest>): ValidationResult {
  const errors: ValidationError[] = [];

  // Source category ID validation
  if (!request.sourceCategoryId || request.sourceCategoryId.trim().length === 0) {
    addError(errors, 'sourceCategoryId', 'Source category ID is required');
  }

  // New categories validation
  if (!request.newCategories || request.newCategories.length === 0) {
    addError(errors, 'newCategories', 'At least one new category is required');
  } else if (request.newCategories.length < 2) {
    addError(errors, 'newCategories', 'At least two new categories are required for split');
  } else {
    request.newCategories.forEach((cat, index) => {
      if (!cat.name || cat.name.trim().length === 0) {
        addError(errors, `newCategories[${index}].name`, 'Category name is required');
      }
    });
  }

  // User ID validation
  if (!request.userId || request.userId.trim().length === 0) {
    addError(errors, 'userId', 'User ID is required');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate model training configuration
 * 
 * @param config - Training config to validate
 * @returns Validation result
 */
export function validateTrainingConfig(config: Partial<ModelTrainingConfig>): ValidationResult {
  const errors: ValidationError[] = [];

  // Learning rate validation
  if (config.learningRate !== undefined) {
    if (typeof config.learningRate !== 'number' || config.learningRate <= 0 || config.learningRate > 1) {
      addError(errors, 'learningRate', 'Learning rate must be between 0 and 1');
    }
  }

  // Epochs validation
  if (config.epochs !== undefined) {
    if (typeof config.epochs !== 'number' || config.epochs < 1 || config.epochs > 10000) {
      addError(errors, 'epochs', 'Epochs must be between 1 and 10000');
    }
  }

  // Batch size validation
  if (config.batchSize !== undefined) {
    if (typeof config.batchSize !== 'number' || config.batchSize < 1 || config.batchSize > 10000) {
      addError(errors, 'batchSize', 'Batch size must be between 1 and 10000');
    }
  }

  // Regularization validation
  if (config.regularization !== undefined) {
    if (typeof config.regularization !== 'number' || config.regularization < 0) {
      addError(errors, 'regularization', 'Regularization must be non-negative');
    }
  }

  // Min samples per category validation
  if (config.minSamplesPerCategory !== undefined) {
    if (typeof config.minSamplesPerCategory !== 'number' || config.minSamplesPerCategory < 1) {
      addError(errors, 'minSamplesPerCategory', 'Minimum samples per category must be at least 1');
    }
  }

  // Validation split validation
  if (config.validationSplit !== undefined) {
    if (typeof config.validationSplit !== 'number' || config.validationSplit < 0 || config.validationSplit >= 1) {
      addError(errors, 'validationSplit', 'Validation split must be between 0 and 1');
    }
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate ML model structure
 * 
 * @param model - Model to validate
 * @returns Validation result
 */
export function validateMLModel(model: Partial<MLCategorizationModel>): ValidationResult {
  const errors: ValidationError[] = [];

  // Version validation
  if (!model.version || model.version.trim().length === 0) {
    addError(errors, 'version', 'Model version is required');
  }

  // Model type validation
  const validModelTypes = ['logistic_regression', 'naive_bayes', 'svm', 'neural_network'];
  if (!model.modelType || !validModelTypes.includes(model.modelType)) {
    addError(errors, 'modelType', `Model type must be one of: ${validModelTypes.join(', ')}`);
  }

  // Category weights validation
  if (!model.categoryWeights || model.categoryWeights.size === 0) {
    addError(errors, 'categoryWeights', 'Model must have at least one category weight');
  }

  // Feature vocabulary validation
  if (!model.featureVocabulary || model.featureVocabulary.size === 0) {
    addError(errors, 'featureVocabulary', 'Model must have a feature vocabulary');
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Validate that a category hierarchy has no cycles
 * 
 * @param categories - Array of categories
 * @returns Validation result
 */
export function validateCategoryHierarchy(categories: TransactionCategory[]): ValidationResult {
  const errors: ValidationError[] = [];
  const categoryMap = new Map(categories.map(c => [c.id, c]));

  // Check for cycles using DFS
  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  function hasCycle(categoryId: string): boolean {
    if (recursionStack.has(categoryId)) {
      return true;
    }
    if (visited.has(categoryId)) {
      return false;
    }

    visited.add(categoryId);
    recursionStack.add(categoryId);

    const category = categoryMap.get(categoryId);
    if (category?.parentId) {
      if (hasCycle(category.parentId)) {
        errors.push({
          field: `categories[${categoryId}].parentId`,
          message: 'Category hierarchy contains a cycle',
          code: 'CYCLE_DETECTED'
        });
        return true;
      }
    }

    recursionStack.delete(categoryId);
    return false;
  }

  for (const category of categories) {
    if (!visited.has(category.id)) {
      hasCycle(category.id);
    }
  }

  // Check for non-existent parent references
  for (const category of categories) {
    if (category.parentId && !categoryMap.has(category.parentId)) {
      errors.push({
        field: `categories[${category.id}].parentId`,
        message: `Parent category "${category.parentId}" does not exist`,
        code: 'INVALID_PARENT_REFERENCE'
      });
    }
  }

  return createResult(errors.length === 0, errors);
}

/**
 * Throw a validation error if result is invalid
 * 
 * @param result - Validation result
 * @param context - Context description
 */
export function throwIfInvalid(result: ValidationResult, context: string = 'Validation'): void {
  if (!result.valid) {
    const errorMessages = result.errors.map(e => `${e.field}: ${e.message}`).join('; ');
    throw new Error(`${context} failed: ${errorMessages}`);
  }
}
