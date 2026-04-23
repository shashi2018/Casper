/**
 * Casper Performance Optimization System - Connection Pooler
 * 
 * Connection pooling optimization for database and external service connections
 * with health checking, auto-scaling, and circuit breaker integration.
 * 
 * @module @casper/optimization/connection-pooler
 */

import {
  ConnectionPoolConfig,
  ConnectionPoolMetrics,
  OptimizationStrategy,
  OptimizationRecommendation,
  DEFAULT_CONNECTION_POOL_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Connection state
 */
export enum ConnectionState {
  IDLE = 'idle',
  ACTIVE = 'active',
  VALIDATING = 'validating',
  CLOSED = 'closed',
  ERROR = 'error'
}

/**
 * Pooled connection
 */
interface PooledConnection<T = unknown> {
  id: string;
  connection: T;
  state: ConnectionState;
  createdAt: number;
  lastUsedAt: number;
  lastValidatedAt: number;
  useCount: number;
  errorCount: number;
}

/**
 * Connection factory
 */
export interface ConnectionFactory<T> {
  create: () => Promise<T>;
  destroy: (conn: T) => Promise<void>;
  validate: (conn: T) => Promise<boolean>;
  reset: (conn: T) => Promise<void>;
}

/**
 * Connection Pooler - Advanced connection pooling engine
 * 
 * Provides intelligent connection pooling including:
 * - Dynamic pool sizing
 * - Health checking
 * - Connection validation
 * - Auto-eviction
 * - Acquisition timeout handling
 */
export class ConnectionPooler<T = unknown> {
  private config: ConnectionPoolConfig;
  private factory: ConnectionFactory<T>;
  private pool: PooledConnection<T>[];
  private metrics: ConnectionPoolMetrics;
  private pendingAcquires: Array<{ resolve: (conn: PooledConnection<T>) => void; reject: (err: Error) => void; timestamp: number }>;
  private isRunning: boolean;
  private healthCheckInterval: NodeJS.Timeout | null;
  private evictionInterval: NodeJS.Timeout | null;

  constructor(config: Partial<ConnectionPoolConfig>, factory: ConnectionFactory<T>) {
    this.config = { ...DEFAULT_CONNECTION_POOL_CONFIG, ...config };
    this.factory = factory;
    this.pool = [];
    this.metrics = this.initializeMetrics();
    this.pendingAcquires = [];
    this.isRunning = false;
    this.healthCheckInterval = null;
    this.evictionInterval = null;
  }

  /**
   * Initialize connection pool metrics
   */
  private initializeMetrics(): ConnectionPoolMetrics {
    return {
      activeConnections: 0,
      idleConnections: 0,
      totalConnections: 0,
      pendingRequests: 0,
      avgAcquireTimeMs: 0,
      errorCount: 0,
      timeoutCount: 0,
      utilization: 0
    };
  }

  /**
   * Start the connection pooler
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    // Initialize minimum connections
    await this.initializePool();

    // Start health checking
    this.healthCheckInterval = setInterval(() => {
      this.performHealthCheck();
    }, this.config.healthCheckIntervalMs);

    // Start eviction
    this.evictionInterval = setInterval(() => {
      this.evictIdleConnections();
    }, this.config.evictionIntervalMs);

    this.log('Connection pooler started');
  }

  /**
   * Stop the connection pooler
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    if (this.evictionInterval) {
      clearInterval(this.evictionInterval);
      this.evictionInterval = null;
    }

    // Close all connections
    await this.closeAll();

    this.log('Connection pooler stopped');
  }

  /**
   * Acquire a connection from pool
   */
  async acquire(): Promise<PooledConnection<T>> {
    const startTime = Date.now();

    // Try to get an idle connection
    const idleConn = this.pool.find(c => c.state === ConnectionState.IDLE);
    if (idleConn) {
      if (this.config.validateOnBorrow) {
        const isValid = await this.validateConnection(idleConn);
        if (!isValid) {
          await this.removeConnection(idleConn);
          return this.acquire();
        }
      }

      idleConn.state = ConnectionState.ACTIVE;
      idleConn.lastUsedAt = Date.now();
      idleConn.useCount++;
      this.updateMetrics(Date.now() - startTime);
      return idleConn;
    }

    // Check if we can create a new connection
    const activeCount = this.pool.filter(c => c.state === ConnectionState.ACTIVE).length;
    if (activeCount < this.config.maxConnections) {
      const newConn = await this.createConnection();
      newConn.state = ConnectionState.ACTIVE;
      this.pool.push(newConn);
      this.updateMetrics(Date.now() - startTime);
      return newConn;
    }

    // Pool is full, wait for a connection
    return new Promise<PooledConnection<T>>((resolve, reject) => {
      const timeout = setTimeout(() => {
        const idx = this.pendingAcquires.findIndex(p => p.resolve === resolve);
        if (idx !== -1) {
          this.pendingAcquires.splice(idx, 1);
          this.metrics.timeoutCount++;
          reject(new Error('Connection acquisition timeout'));
        }
      }, this.config.acquireTimeoutMs);

      this.pendingAcquires.push({
        resolve: (conn) => {
          clearTimeout(timeout);
          resolve(conn);
        },
        reject: (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        timestamp: Date.now()
      });

      this.metrics.pendingRequests = this.pendingAcquires.length;
    });
  }

  /**
   * Release a connection back to pool
   */
  async release(conn: PooledConnection<T>): Promise<void> {
    if (this.config.validateOnReturn) {
      const isValid = await this.validateConnection(conn);
      if (!isValid) {
        await this.removeConnection(conn);
        return;
      }
    }

    conn.state = ConnectionState.IDLE;
    conn.lastUsedAt = Date.now();

    // Check if there are pending acquires
    const pending = this.pendingAcquires.shift();
    if (pending) {
      conn.state = ConnectionState.ACTIVE;
      conn.lastUsedAt = Date.now();
      conn.useCount++;
      pending.resolve(conn);
      this.metrics.pendingRequests = this.pendingAcquires.length;
    }

    this.updateMetrics(0);
  }

  /**
   * Get current metrics
   */
  getMetrics(): ConnectionPoolMetrics {
    this.updateMetrics(0);
    return { ...this.metrics };
  }

  /**
   * Get optimization recommendations
   */
  getRecommendations(): OptimizationRecommendation[] {
    this.updateMetrics(0);
    const recommendations: OptimizationRecommendation[] = [];

    if (this.metrics.utilization > 0.9) {
      recommendations.push({
        id: 'pool-high-utilization',
        type: 'connection',
        priority: 'high',
        title: 'Connection pool near capacity',
        description: `Pool utilization is at ${(this.metrics.utilization * 100).toFixed(1)}%`,
        expectedImprovementPercent: 25,
        effort: 'low',
        action: 'Increase maxConnections to handle higher load',
        configChanges: {
          maxConnections: this.config.maxConnections * 2
        }
      });
    }

    if (this.metrics.timeoutCount > 10) {
      recommendations.push({
        id: 'pool-timeouts',
        type: 'connection',
        priority: 'critical',
        title: 'Connection acquisition timeouts',
        description: `${this.metrics.timeoutCount} connection acquisition timeouts occurred`,
        expectedImprovementPercent: 30,
        effort: 'medium',
        action: 'Increase pool size or reduce connection usage time',
        configChanges: {
          acquireTimeoutMs: this.config.acquireTimeoutMs * 2
        }
      });
    }

    if (this.metrics.errorCount > 5) {
      recommendations.push({
        id: 'pool-errors',
        type: 'connection',
        priority: 'high',
        title: 'Connection errors detected',
        description: `${this.metrics.errorCount} connection errors occurred`,
        expectedImprovementPercent: 20,
        effort: 'medium',
        action: 'Investigate connection errors and validate connection factory',
        configChanges: {}
      });
    }

    return recommendations;
  }

  /**
   * Initialize pool with minimum connections
   */
  private async initializePool(): Promise<void> {
    for (let i = 0; i < this.config.minConnections; i++) {
      const conn = await this.createConnection();
      conn.state = ConnectionState.IDLE;
      this.pool.push(conn);
    }
    this.log(`Initialized pool with ${this.config.minConnections} connections`);
  }

  /**
   * Create a new connection
   */
  private async createConnection(): Promise<PooledConnection<T>> {
    const connection = await this.factory.create();
    return {
      id: `conn-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      connection,
      state: ConnectionState.IDLE,
      createdAt: Date.now(),
      lastUsedAt: Date.now(),
      lastValidatedAt: Date.now(),
      useCount: 0,
      errorCount: 0
    };
  }

  /**
   * Validate a connection
   */
  private async validateConnection(conn: PooledConnection<T>): Promise<boolean> {
    try {
      conn.state = ConnectionState.VALIDATING;
      const isValid = await this.factory.validate(conn.connection);
      conn.lastValidatedAt = Date.now();
      conn.state = isValid ? ConnectionState.IDLE : ConnectionState.ERROR;
      return isValid;
    } catch {
      conn.state = ConnectionState.ERROR;
      conn.errorCount++;
      this.metrics.errorCount++;
      return false;
    }
  }

  /**
   * Remove a connection from pool
   */
  private async removeConnection(conn: PooledConnection<T>): Promise<void> {
    const idx = this.pool.indexOf(conn);
    if (idx !== -1) {
      this.pool.splice(idx, 1);
      try {
        await this.factory.destroy(conn.connection);
      } catch {
        // Ignore destroy errors
      }
    }
  }

  /**
   * Close all connections
   */
  private async closeAll(): Promise<void> {
    for (const conn of this.pool) {
      await this.removeConnection(conn);
    }
    this.pool = [];
  }

  /**
   * Perform health check on all connections
   */
  private performHealthCheck(): void {
    for (const conn of this.pool) {
      if (conn.state === ConnectionState.IDLE) {
        this.validateConnection(conn).catch(() => {
          this.removeConnection(conn);
        });
      }
    }
  }

  /**
   * Evict idle connections that have exceeded idle timeout
   */
  private evictIdleConnections(): void {
    const now = Date.now();
    const toEvict: PooledConnection<T>[] = [];

    for (const conn of this.pool) {
      if (conn.state === ConnectionState.IDLE) {
        if (now - conn.lastUsedAt > this.config.idleTimeoutMs) {
          toEvict.push(conn);
        }
      }

      // Check max lifetime
      if (now - conn.createdAt > this.config.maxLifetimeMs) {
        toEvict.push(conn);
      }
    }

    // Don't evict below minimum
    const activeCount = this.pool.filter(c => c.state === ConnectionState.ACTIVE).length;
    const canEvict = this.pool.length - toEvict.length - activeCount;
    const evictCount = Math.min(toEvict.length, Math.max(0, canEvict - this.config.minConnections));

    for (let i = 0; i < evictCount; i++) {
      this.removeConnection(toEvict[i]);
    }
  }

  /**
   * Update metrics
   */
  private updateMetrics(acquireTimeMs: number): void {
    const active = this.pool.filter(c => c.state === ConnectionState.ACTIVE).length;
    const idle = this.pool.filter(c => c.state === ConnectionState.IDLE).length;

    this.metrics.activeConnections = active;
    this.metrics.idleConnections = idle;
    this.metrics.totalConnections = this.pool.length;
    this.metrics.utilization = this.config.maxConnections > 0 ? active / this.config.maxConnections : 0;

    if (acquireTimeMs > 0) {
      this.metrics.avgAcquireTimeMs = 
        (this.metrics.avgAcquireTimeMs + acquireTimeMs) / 2;
    }
  }

  /**
   * Log message
   */
  private log(message: string, level: string = 'info'): void {
    _logger.info(`[ConnectionPooler][${level.toUpperCase()}] ${message}`);
  }

  /**
   * Get pool size
   */
  get size(): number {
    return this.pool.length;
  }
}

/**
 * Create a new ConnectionPooler instance
 */
export function createConnectionPooler<T>(
  config: Partial<ConnectionPoolConfig>,
  factory: ConnectionFactory<T>
): ConnectionPooler<T> {
  return new ConnectionPooler(config, factory);
}
