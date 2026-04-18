/**
 * Casper Performance Optimization System - Query Optimizer
 * 
 * Database query optimization including query caching, plan analysis,
 * complexity scoring, batching, and index suggestions.
 * 
 * @module @casper/optimization/query-optimizer
 */

import {
  QueryOptimizationConfig,
  QueryMetrics,
  OptimizationStrategy,
  OptimizationRecommendation,
  DEFAULT_QUERY_OPTIMIZATION_CONFIG
} from './types';

/**
 * Query execution plan
 */
export interface QueryPlan {
  /** Query text */
  query: string;
  /** Estimated cost */
  estimatedCost: number;
  /** Execution time in ms */
  executionTimeMs: number;
  /** Rows scanned */
  rowsScanned: number;
  /** Rows returned */
  rowsReturned: number;
  /** Indexes used */
  indexesUsed: string[];
  /** Join types */
  joinTypes: string[];
  /** Is using index */
  isUsingIndex: boolean;
  /** Complexity score */
  complexityScore: number;
}

/**
 * Query execution result
 */
export interface QueryExecutionResult<T = unknown> {
  /** Query succeeded */
  success: boolean;
  /** Result data */
  data?: T;
  /** Execution time in ms */
  executionTimeMs: number;
  /** Rows affected */
  rowsAffected: number;
  /** Error message if failed */
  error?: string;
  /** Query plan used */
  plan?: QueryPlan;
  /** Was result from cache */
  fromCache: boolean;
}

/**
 * Index suggestion
 */
export interface IndexSuggestion {
  /** Table name */
  table: string;
  /** Columns to index */
  columns: string[];
  /** Reason for suggestion */
  reason: string;
  /** Expected improvement percentage */
  expectedImprovement: number;
  /** Index type */
  type: 'btree' | 'hash' | 'gin' | 'gist';
}

/**
 * Query batch
 */
export interface QueryBatch {
  /** Batch ID */
  id: string;
  /** Queries in batch */
  queries: Array<{ query: string; params?: unknown[] }>;
  /** Created at */
  createdAt: Date;
  /** Executed at */
  executedAt?: Date;
  /** Results */
  results?: QueryExecutionResult[];
}

/**
 * Query Optimizer - Advanced query optimization engine
 * 
 * Provides intelligent query optimization including:
 * - Query result caching
 * - Query plan analysis
 * - Complexity scoring
 * - Query batching
 * - Index suggestions
 */
export class QueryOptimizer {
  private config: QueryOptimizationConfig;
  private queryCache: Map<string, { result: unknown; expiresAt: number }>;
  private queryHistory: QueryPlan[];
  private metrics: QueryMetrics;
  private slowQueries: QueryPlan[];
  private batchQueue: QueryBatch[];

  constructor(config?: Partial<QueryOptimizationConfig>) {
    this.config = { ...DEFAULT_QUERY_OPTIMIZATION_CONFIG, ...config };
    this.queryCache = new Map();
    this.queryHistory = [];
    this.metrics = this.initializeMetrics();
    this.slowQueries = [];
    this.batchQueue = [];
  }

  /**
   * Initialize query metrics
   */
  private initializeMetrics(): QueryMetrics {
    return {
      totalQueries: 0,
      avgQueryTimeMs: 0,
      p95QueryTimeMs: 0,
      p99QueryTimeMs: 0,
      slowQueryCount: 0,
      cachedQueryCount: 0,
      cacheHitRate: 0,
      avgComplexityScore: 0
    };
  }

  /**
   * Execute a query with optimization
   */
  async execute<T = unknown>(
    query: string,
    params?: unknown[],
    executor?: (q: string, p?: unknown[]) => Promise<T>
  ): Promise<QueryExecutionResult<T>> {
    const startTime = Date.now();

    // Check cache first
    if (this.config.queryCacheEnabled) {
      const cacheKey = this.getCacheKey(query, params);
      const cached = this.queryCache.get(cacheKey);
      
      if (cached && Date.now() < cached.expiresAt) {
        this.metrics.cachedQueryCount++;
        this.updateMetrics(0, true);
        return {
          success: true,
          data: cached.result as T,
          executionTimeMs: Date.now() - startTime,
          rowsAffected: 0,
          fromCache: true
        };
      }
    }

    // Check query complexity
    const complexity = this.calculateComplexity(query);
    if (complexity > this.config.maxComplexityScore) {
      return {
        success: false,
        executionTimeMs: Date.now() - startTime,
        rowsAffected: 0,
        fromCache: false,
        error: `Query complexity (${complexity}) exceeds maximum (${this.config.maxComplexityScore})`
      };
    }

    // Execute query
    try {
      const result = executor ? await executor(query, params) : null;
      const executionTime = Date.now() - startTime;

      // Create query plan
      const plan: QueryPlan = {
        query,
        estimatedCost: complexity,
        executionTimeMs: executionTime,
        rowsScanned: 0,
        rowsReturned: 0,
        indexesUsed: this.detectIndexesUsed(query),
        joinTypes: this.detectJoinTypes(query),
        isUsingIndex: this.detectIndexesUsed(query).length > 0,
        complexityScore: complexity
      };

      // Track slow queries
      if (executionTime > this.config.maxQueryTimeMs) {
        this.slowQueries.push(plan);
        this.metrics.slowQueryCount++;
      }

      this.queryHistory.push(plan);
      this.updateMetrics(executionTime, false);

      // Cache result
      if (this.config.queryCacheEnabled) {
        this.cacheResult(query, params, result);
      }

      return {
        success: true,
        data: result as T,
        executionTimeMs: executionTime,
        rowsAffected: 0,
        fromCache: false,
        plan
      };
    } catch (error) {
      return {
        success: false,
        executionTimeMs: Date.now() - startTime,
        rowsAffected: 0,
        fromCache: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Execute multiple queries in batch
   */
  async executeBatch(
    queries: Array<{ query: string; params?: unknown[] }>,
    executor?: (q: string, p?: unknown[]) => Promise<unknown>
  ): Promise<QueryExecutionResult[]> {
    if (!this.config.batchingEnabled || queries.length > this.config.maxBatchSize) {
      // Execute individually
      return Promise.all(
        queries.map(q => this.execute(q.query, q.params, executor))
      );
    }

    const batch: QueryBatch = {
      id: `batch-${Date.now()}`,
      queries,
      createdAt: new Date()
    };

    const results: QueryExecutionResult[] = [];
    for (const q of queries) {
      const result = await this.execute(q.query, q.params, executor);
      results.push(result);
    }

    batch.executedAt = new Date();
    batch.results = results;
    this.batchQueue.push(batch);

    return results;
  }

  /**
   * Get index suggestions based on query history
   */
  getIndexSuggestions(): IndexSuggestion[] {
    const suggestions: IndexSuggestion[] = [];
    const tableColumnUsage = new Map<string, Set<string>>();

    for (const plan of this.queryHistory) {
      if (!plan.isUsingIndex) {
        const tables = this.extractTables(plan.query);
        const columns = this.extractWhereColumns(plan.query);
        
        for (const table of tables) {
          if (!tableColumnUsage.has(table)) {
            tableColumnUsage.set(table, new Set());
          }
          for (const col of columns) {
            tableColumnUsage.get(table)!.add(col);
          }
        }
      }
    }

    for (const [table, columns] of tableColumnUsage) {
      if (columns.size > 0) {
        suggestions.push({
          table,
          columns: Array.from(columns),
          reason: `Columns frequently used in WHERE clauses without index`,
          expectedImprovement: Math.min(80, columns.size * 20),
          type: 'btree'
        });
      }
    }

    return suggestions;
  }

  /**
   * Get current query metrics
   */
  getMetrics(): QueryMetrics {
    return { ...this.metrics };
  }

  /**
   * Get optimization recommendations
   */
  getRecommendations(): OptimizationRecommendation[] {
    const recommendations: OptimizationRecommendation[] = [];

    if (this.metrics.slowQueryCount > 10) {
      recommendations.push({
        id: 'query-slow-queries',
        type: 'query',
        priority: 'high',
        title: 'High number of slow queries',
        description: `${this.metrics.slowQueryCount} queries exceeded ${this.config.maxQueryTimeMs}ms threshold`,
        expectedImprovementPercent: 30,
        effort: 'medium',
        action: 'Review and optimize slow queries, consider adding indexes',
        configChanges: {
          maxQueryTimeMs: this.config.maxQueryTimeMs
        }
      });
    }

    if (this.metrics.cacheHitRate < 0.5 && this.config.queryCacheEnabled) {
      recommendations.push({
        id: 'query-cache-low-hit',
        type: 'query',
        priority: 'medium',
        title: 'Low query cache hit rate',
        description: `Query cache hit rate is ${(this.metrics.cacheHitRate * 100).toFixed(1)}%`,
        expectedImprovementPercent: 25,
        effort: 'low',
        action: 'Increase query cache TTL or review query patterns',
        configChanges: {
          queryCacheTtlSeconds: this.config.queryCacheTtlSeconds * 2
        }
      });
    }

    const indexSuggestions = this.getIndexSuggestions();
    if (indexSuggestions.length > 0) {
      recommendations.push({
        id: 'query-index-suggestions',
        type: 'query',
        priority: 'high',
        title: 'Missing indexes detected',
        description: `${indexSuggestions.length} potential index improvements identified`,
        expectedImprovementPercent: 40,
        effort: 'medium',
        action: 'Review and apply suggested indexes',
        configChanges: {}
      });
    }

    return recommendations;
  }

  /**
   * Clear query cache
   */
  clearCache(): void {
    this.queryCache.clear();
  }

  /**
   * Get cache key for query
   */
  private getCacheKey(query: string, params?: unknown[]): string {
    return `${query}:${JSON.stringify(params || [])}`;
  }

  /**
   * Cache query result
   */
  private cacheResult(query: string, params: unknown[] | undefined, result: unknown): void {
    const cacheKey = this.getCacheKey(query, params);
    this.queryCache.set(cacheKey, {
      result,
      expiresAt: Date.now() + this.config.queryCacheTtlSeconds * 1000
    });

    // Clean expired entries
    this.cleanExpiredCache();
  }

  /**
   * Clean expired cache entries
   */
  private cleanExpiredCache(): void {
    const now = Date.now();
    for (const [key, value] of this.queryCache) {
      if (now >= value.expiresAt) {
        this.queryCache.delete(key);
      }
    }
  }

  /**
   * Calculate query complexity score
   */
  private calculateComplexity(query: string): number {
    let score = 0;
    const upperQuery = query.toUpperCase();

    // Base complexity
    score += query.length;

    // JOIN complexity
    const joinCount = (upperQuery.match(/JOIN/g) || []).length;
    score += joinCount * 20;

    // Subquery complexity
    const subqueryCount = (upperQuery.match(/SELECT/g) || []).length - 1;
    score += subqueryCount * 30;

    // GROUP BY complexity
    if (upperQuery.includes('GROUP BY')) {
      score += 15;
    }

    // ORDER BY complexity
    if (upperQuery.includes('ORDER BY')) {
      score += 10;
    }

    // DISTINCT complexity
    if (upperQuery.includes('DISTINCT')) {
      score += 10;
    }

    // UNION complexity
    if (upperQuery.includes('UNION')) {
      score += 25;
    }

    return score;
  }

  /**
   * Detect indexes used in query
   */
  private detectIndexesUsed(query: string): string[] {
    const indexes: string[] = [];
    const indexPattern = /USING\s+INDEX\s+(\w+)/gi;
    let match;
    
    while ((match = indexPattern.exec(query)) !== null) {
      indexes.push(match[1]);
    }
    
    return indexes;
  }

  /**
   * Detect join types in query
   */
  private detectJoinTypes(query: string): string[] {
    const joins: string[] = [];
    const joinTypes = ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL JOIN', 'CROSS JOIN'];
    
    for (const joinType of joinTypes) {
      if (query.toUpperCase().includes(joinType)) {
        joins.push(joinType);
      }
    }
    
    return joins;
  }

  /**
   * Extract table names from query
   */
  private extractTables(query: string): string[] {
    const tables: string[] = [];
    const fromPattern = /FROM\s+(\w+)/gi;
    const joinPattern = /JOIN\s+(\w+)/gi;
    let match;
    
    while ((match = fromPattern.exec(query)) !== null) {
      tables.push(match[1]);
    }
    
    while ((match = joinPattern.exec(query)) !== null) {
      tables.push(match[1]);
    }
    
    return [...new Set(tables)];
  }

  /**
   * Extract WHERE clause columns
   */
  private extractWhereColumns(query: string): string[] {
    const columns: string[] = [];
    const whereMatch = query.match(/WHERE\s+(.+?)(?:GROUP|ORDER|LIMIT|$)/i);
    
    if (whereMatch) {
      const whereClause = whereMatch[1];
      const columnPattern = /(\w+)\s*(?:=|!=|<>|>|<|>=|<=|LIKE|IN|BETWEEN)/gi;
      let match;
      
      while ((match = columnPattern.exec(whereClause)) !== null) {
        columns.push(match[1]);
      }
    }
    
    return [...new Set(columns)];
  }

  /**
   * Update metrics after query execution
   */
  private updateMetrics(executionTimeMs: number, fromCache: boolean): void {
    this.metrics.totalQueries++;
    
    if (!fromCache) {
      // Update average
      this.metrics.avgQueryTimeMs = 
        (this.metrics.avgQueryTimeMs * (this.metrics.totalQueries - 1) + executionTimeMs) / 
        this.metrics.totalQueries;
      
      // Update complexity average
      const lastPlan = this.queryHistory[this.queryHistory.length - 1];
      if (lastPlan) {
        this.metrics.avgComplexityScore = 
          (this.metrics.avgComplexityScore * (this.metrics.totalQueries - 1) + lastPlan.complexityScore) / 
          this.metrics.totalQueries;
      }
    } else {
      this.metrics.cacheHitRate = 
        (this.metrics.cacheHitRate * (this.metrics.totalQueries - 1) + 1) / 
        this.metrics.totalQueries;
    }

    // Calculate percentiles
    if (this.queryHistory.length > 0) {
      const times = this.queryHistory.map(p => p.executionTimeMs).sort((a, b) => a - b);
      const p95Index = Math.floor(times.length * 0.95);
      const p99Index = Math.floor(times.length * 0.99);
      this.metrics.p95QueryTimeMs = times[p95Index] || 0;
      this.metrics.p99QueryTimeMs = times[p99Index] || 0;
    }
  }
}

/**
 * Create a new QueryOptimizer instance
 */
export function createQueryOptimizer(config?: Partial<QueryOptimizationConfig>): QueryOptimizer {
  return new QueryOptimizer(config);
}
