/**
 * Casper Transaction Categorization Engine - Category Manager
 * 
 * CRUD operations for transaction categories including hierarchical
 * structure support, merging, splitting, and template management.
 * 
 * @module @casper/financial/categorization/services/category-manager
 */

import {
  TransactionCategory,
  CategoryHierarchy,
  CategoryMergeRequest,
  CategorySplitRequest,
  DefaultCategoryTemplate,
  CategoryOperation
} from '../types';
import { 
  getDefaultCategories, 
  buildCategoryMap 
} from '../config';
import { 
  validateCategory, 
  validateCategoryMergeRequest, 
  validateCategorySplitRequest,
  validateCategoryHierarchy,
  throwIfInvalid 
} from '../utils/validation';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Category audit log entry
 */
export interface CategoryAuditLogEntry {
  /** Operation type */
  operation: CategoryOperation;
  /** Category ID */
  categoryId: string;
  /** User ID who performed operation */
  userId: string;
  /** Timestamp */
  timestamp: Date;
  /** Details */
  details: Record<string, unknown>;
}

/**
 * Category Manager
 * 
 * Manages transaction categories with full CRUD operations:
 * - Create, read, update, delete categories
 * - Hierarchical category structure
 * - Category merging and splitting
 * - Template management
 * - Audit logging
 */
export class CategoryManager {
  private categories: Map<string, TransactionCategory>;
  private auditLog: CategoryAuditLogEntry[];
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new category manager
   */
  constructor() {
    this.categories = new Map();
    this.auditLog = [];
    this.logger = getLogger();
  }

  /**
   * Initialize with default categories
   * 
   * @param template - Category template to use
   */
  initializeWithDefaults(template: DefaultCategoryTemplate = DefaultCategoryTemplate.PERSONAL_FINANCE): void {
    const defaultCategories = getDefaultCategories(template);
    for (const category of defaultCategories) {
      this.categories.set(category.id, { ...category });
    }
    this.logOperation(CategoryOperation.IMPORT, 'system', 'system', { template });
    this.logger.info('Category manager initialized with defaults', { 
      template, 
      categoryCount: this.categories.size 
    });
  }

  /**
   * Create a new category
   * 
   * @param category - Category to create
   * @param userId - User ID creating the category
   * @returns Created category
   */
  createCategory(category: Omit<TransactionCategory, 'id' | 'createdAt' | 'updatedAt'>, userId: string): TransactionCategory {
    // Validate
    const validation = validateCategory(category);
    throwIfInvalid(validation, 'Category creation validation');

    // Generate ID from name if not provided
    const id = category.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');

    if (this.categories.has(id)) {
      throw new Error(`Category with ID "${id}" already exists`);
    }

    const now = new Date();
    const newCategory: TransactionCategory = {
      ...category,
      id,
      createdAt: now,
      updatedAt: now
    };

    this.categories.set(id, newCategory);
    this.logOperation(CategoryOperation.CREATE, id, userId, { category: newCategory });

    this.logger.info('Category created', { categoryId: id, name: newCategory.name, userId });

    return newCategory;
  }

  /**
   * Get a category by ID
   * 
   * @param categoryId - Category ID
   * @returns Category or undefined
   */
  getCategory(categoryId: string): TransactionCategory | undefined {
    return this.categories.get(categoryId);
  }

  /**
   * Get all categories
   * 
   * @param includeInactive - Whether to include inactive categories
   * @returns Array of categories
   */
  getAllCategories(includeInactive: boolean = false): TransactionCategory[] {
    const categories = Array.from(this.categories.values());
    if (!includeInactive) {
      return categories.filter(c => c.isActive);
    }
    return categories;
  }

  /**
   * Update an existing category
   * 
   * @param categoryId - Category ID
   * @param updates - Updates to apply
   * @param userId - User ID making the update
   * @returns Updated category
   */
  updateCategory(
    categoryId: string,
    updates: Partial<Omit<TransactionCategory, 'id' | 'createdAt' | 'updatedAt'>>,
    userId: string
  ): TransactionCategory {
    const existing = this.categories.get(categoryId);
    if (!existing) {
      throw new Error(`Category "${categoryId}" not found`);
    }

    // Validate updates
    const validation = validateCategory(updates, true);
    throwIfInvalid(validation, 'Category update validation');

    const updatedCategory: TransactionCategory = {
      ...existing,
      ...updates,
      id: categoryId,
      createdAt: existing.createdAt,
      updatedAt: new Date()
    };

    this.categories.set(categoryId, updatedCategory);
    this.logOperation(CategoryOperation.UPDATE, categoryId, userId, { updates });

    this.logger.info('Category updated', { categoryId, userId });

    return updatedCategory;
  }

  /**
   * Delete a category
   * 
   * @param categoryId - Category ID
   * @param userId - User ID deleting the category
   * @param reassignToId - Category ID to reassign transactions to (optional)
   */
  deleteCategory(categoryId: string, userId: string, reassignToId?: string): void {
    const existing = this.categories.get(categoryId);
    if (!existing) {
      throw new Error(`Category "${categoryId}" not found`);
    }

    if (existing.isDefault) {
      throw new Error(`Cannot delete default category "${categoryId}"`);
    }

    // Check for children
    const children = this.getChildren(categoryId);
    if (children.length > 0) {
      throw new Error(`Cannot delete category "${categoryId}" with ${children.length} children. Reassign or delete children first.`);
    }

    this.categories.delete(categoryId);
    this.logOperation(CategoryOperation.DELETE, categoryId, userId, { reassignToId });

    this.logger.info('Category deleted', { categoryId, userId, reassignToId });
  }

  /**
   * Get child categories
   * 
   * @param parentId - Parent category ID
   * @returns Array of child categories
   */
  getChildren(parentId: string): TransactionCategory[] {
    return Array.from(this.categories.values())
      .filter(c => c.parentId === parentId && c.isActive);
  }

  /**
   * Get parent category
   * 
   * @param categoryId - Category ID
   * @returns Parent category or undefined
   */
  getParent(categoryId: string): TransactionCategory | undefined {
    const category = this.categories.get(categoryId);
    if (category?.parentId) {
      return this.categories.get(category.parentId);
    }
    return undefined;
  }

  /**
   * Get full category hierarchy
   * 
   * @returns Category hierarchy
   */
  getHierarchy(): CategoryHierarchy {
    const roots: TransactionCategory[] = [];
    const childrenByParent = new Map<string, TransactionCategory[]>();

    for (const category of this.getAllCategories()) {
      if (category.parentId) {
        const children = childrenByParent.get(category.parentId) || [];
        children.push(category);
        childrenByParent.set(category.parentId, children);
      } else {
        roots.push(category);
      }
    }

    return {
      roots,
      byId: this.categories,
      childrenByParent
    };
  }

  /**
   * Merge multiple categories into one
   * 
   * @param request - Merge request
   * @returns Merged category
   */
  mergeCategories(request: CategoryMergeRequest): TransactionCategory {
    // Validate request
    const validation = validateCategoryMergeRequest(request);
    throwIfInvalid(validation, 'Category merge validation');

    const { sourceCategoryIds, targetCategoryId, newCategoryName, userId, reassignTransactions } = request;

    // Get source categories
    const sourceCategories = sourceCategoryIds
      .map(id => this.categories.get(id))
      .filter((c): c is TransactionCategory => c !== undefined);

    if (sourceCategories.length !== sourceCategoryIds.length) {
      throw new Error('One or more source categories not found');
    }

    // Get or create target category
    let targetCategory = this.categories.get(targetCategoryId);
    if (!targetCategory && newCategoryName) {
      // Create new merged category
      targetCategory = this.createCategory({
        name: newCategoryName,
        description: `Merged from: ${sourceCategories.map(c => c.name).join(', ')}`,
        isDefault: false,
        isActive: true,
        keywords: [...new Set(sourceCategories.flatMap(c => c.keywords))],
        merchantPatterns: [...new Set(sourceCategories.flatMap(c => c.merchantPatterns))],
        color: sourceCategories[0]?.color,
        icon: sourceCategories[0]?.icon
      }, userId);
    } else if (!targetCategory) {
      throw new Error(`Target category "${targetCategoryId}" not found and no new name provided`);
    }

    // Merge keywords and patterns
    const mergedKeywords = [...new Set([
      ...targetCategory.keywords,
      ...sourceCategories.flatMap(c => c.keywords)
    ])];
    const mergedPatterns = [...new Set([
      ...targetCategory.merchantPatterns,
      ...sourceCategories.flatMap(c => c.merchantPatterns)
    ])];

    // Update target category
    targetCategory = this.updateCategory(targetCategory.id, {
      keywords: mergedKeywords,
      merchantPatterns: mergedPatterns,
      description: targetCategory.description || `Merged category`
    }, userId);

    // Delete source categories (if not reassigning)
    if (!reassignTransactions) {
      for (const sourceId of sourceCategoryIds) {
        const source = this.categories.get(sourceId);
        if (source && !source.isDefault) {
          this.deleteCategory(sourceId, userId, targetCategoryId);
        }
      }
    }

    this.logOperation(CategoryOperation.MERGE, targetCategoryId, userId, {
      sourceCategoryIds,
      reassignTransactions
    });

    this.logger.info('Categories merged', {
      targetCategoryId,
      sourceCategoryIds,
      userId
    });

    return targetCategory;
  }

  /**
   * Split a category into multiple new categories
   * 
   * @param request - Split request
   * @returns Array of new categories
   */
  splitCategories(request: CategorySplitRequest): TransactionCategory[] {
    // Validate request
    const validation = validateCategorySplitRequest(request);
    throwIfInvalid(validation, 'Category split validation');

    const { sourceCategoryId, newCategories, userId } = request;

    const sourceCategory = this.categories.get(sourceCategoryId);
    if (!sourceCategory) {
      throw new Error(`Source category "${sourceCategoryId}" not found`);
    }

    const createdCategories: TransactionCategory[] = [];

    for (const newCat of newCategories) {
      const created = this.createCategory({
        name: newCat.name,
        description: newCat.description,
        isDefault: false,
        isActive: true,
        keywords: newCat.keywords,
        merchantPatterns: newCat.merchantPatterns,
        parentId: sourceCategoryId
      }, userId);
      createdCategories.push(created);
    }

    this.logOperation(CategoryOperation.SPLIT, sourceCategoryId, userId, {
      newCategoryIds: createdCategories.map(c => c.id)
    });

    this.logger.info('Category split', {
      sourceCategoryId,
      newCategoryCount: createdCategories.length,
      userId
    });

    return createdCategories;
  }

  /**
   * Search categories by keyword
   * 
   * @param keyword - Search keyword
   * @returns Matching categories
   */
  searchCategories(keyword: string): TransactionCategory[] {
    const lowerKeyword = keyword.toLowerCase();
    return this.getAllCategories().filter(category => 
      category.name.toLowerCase().includes(lowerKeyword) ||
      category.description?.toLowerCase().includes(lowerKeyword) ||
      category.keywords.some(k => k.toLowerCase().includes(lowerKeyword)) ||
      category.merchantPatterns.some(p => p.toLowerCase().includes(lowerKeyword))
    );
  }

  /**
   * Get categories by keyword match
   * 
   * @param text - Text to match against
   * @returns Categories with matching keywords or patterns
   */
  getCategoriesByKeywordMatch(text: string): Array<{ category: TransactionCategory; matchCount: number }> {
    const lowerText = text.toLowerCase();
    const results: Array<{ category: TransactionCategory; matchCount: number }> = [];

    for (const category of this.getAllCategories()) {
      let matchCount = 0;

      // Check keywords
      for (const keyword of category.keywords) {
        if (lowerText.includes(keyword.toLowerCase())) {
          matchCount++;
        }
      }

      // Check merchant patterns
      for (const pattern of category.merchantPatterns) {
        if (lowerText.includes(pattern.toLowerCase())) {
          matchCount++;
        }
      }

      if (matchCount > 0) {
        results.push({ category, matchCount });
      }
    }

    return results.sort((a, b) => b.matchCount - a.matchCount);
  }

  /**
   * Export all categories
   * 
   * @returns Array of all categories
   */
  exportCategories(): TransactionCategory[] {
    return Array.from(this.categories.values());
  }

  /**
   * Import categories
   * 
   * @param categories - Categories to import
   * @param userId - User ID importing
   */
  importCategories(categories: TransactionCategory[], userId: string): void {
    for (const category of categories) {
      this.categories.set(category.id, { ...category });
    }
    this.logOperation(CategoryOperation.IMPORT, 'system', userId, { count: categories.length });
    this.logger.info('Categories imported', { count: categories.length, userId });
  }

  /**
   * Get audit log
   * 
   * @param categoryId - Filter by category ID
   * @param limit - Maximum entries to return
   * @returns Audit log entries
   */
  getAuditLog(categoryId?: string, limit: number = 100): CategoryAuditLogEntry[] {
    let entries = this.auditLog;
    if (categoryId) {
      entries = entries.filter(e => e.categoryId === categoryId);
    }
    return entries.slice(-limit);
  }

  /**
   * Log an operation
   */
  private logOperation(
    operation: CategoryOperation,
    categoryId: string,
    userId: string,
    details: Record<string, unknown>
  ): void {
    this.auditLog.push({
      operation,
      categoryId,
      userId,
      timestamp: new Date(),
      details
    });

    // Keep last 1000 entries
    if (this.auditLog.length > 1000) {
      this.auditLog = this.auditLog.slice(-500);
    }
  }

  /**
   * Get category count
   */
  getCategoryCount(): number {
    return this.categories.size;
  }

  /**
   * Clear all categories
   */
  clearAll(): void {
    this.categories.clear();
    this.logger.info('All categories cleared');
  }
}

/**
 * Create a new category manager
 */
export function createCategoryManager(): CategoryManager {
  return new CategoryManager();
}
