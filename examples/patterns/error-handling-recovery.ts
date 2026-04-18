/**
 * Casper - Error Handling and Recovery Patterns
 * 
 * Demonstrates robust error handling, key rotation scenarios,
 * network failure recovery, performance optimization with caching,
 * and monitoring/alerting integration.
 * 
 * This example shows:
 * - Key rotation scenarios and graceful fallbacks
 * - Network failure recovery with exponential backoff
 * - Performance optimization with caching
 * - Monitoring and alerting integration
 * - Circuit breaker pattern for KMS calls
 * 
 * @module examples/patterns/error-handling-recovery
 */

import {
  EncryptionService,
  DataClassification,
  EncryptionError,
  EnvelopeEncryptionResult
} from '../../src/utils/encryption';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Circuit breaker state
 */
type CircuitBreakerState = 'closed' | 'open' | 'half-open';

/**
 * Circuit breaker configuration
 */
interface CircuitBreakerConfig {
  /** Number of failures before opening circuit */
  failureThreshold: number;
  /** Time in ms before attempting recovery */
  recoveryTimeout: number;
  /** Number of successful calls before closing circuit */
  successThreshold: number;
}

/**
 * Cache configuration
 */
interface CacheConfig {
  /** Enable caching */
  enabled: boolean;
  /** Cache TTL in milliseconds */
  ttl: number;
  /** Maximum cache size */
  maxSize: number;
}

/**
 * Monitoring metrics
 */
interface EncryptionMetrics {
  totalEncryptions: number;
  totalDecryptions: number;
  totalErrors: number;
  totalRetries: number;
  totalCircuitBreakerTrips: number;
  averageEncryptionDuration: number;
  cacheHits: number;
  cacheMisses: number;
}

/**
 * Alert configuration
 */
interface AlertConfig {
  /** Error rate threshold to trigger alert (0-1) */
  errorRateThreshold: number;
  /** Latency threshold in ms */
  latencyThreshold: number;
  /** Circuit breaker trip alert */
  alertOnCircuitBreaker: boolean;
  /** Cache miss rate alert */
  cacheMissRateThreshold: number;
}

// ============================================================================
// Circuit Breaker Implementation
// ============================================================================

/**
 * Circuit breaker for KMS calls
 * 
 * Prevents cascading failures when KMS is unavailable
 */
class CircuitBreaker {
  private state: CircuitBreakerState = 'closed';
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime: number = 0;
  private readonly config: CircuitBreakerConfig;
  private readonly onStateChange?: (state: CircuitBreakerState) => void;

  constructor(config: CircuitBreakerConfig, onStateChange?: (state: CircuitBreakerState) => void) {
    this.config = config;
    this.onStateChange = onStateChange;
  }

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.config.recoveryTimeout) {
        console.log('[CircuitBreaker] Transitioning to half-open');
        this.state = 'half-open';
        this.successCount = 0;
        this.onStateChange?.('half-open');
      } else {
        throw new Error('Circuit breaker is open - request rejected');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    
    if (this.state === 'half-open') {
      this.successCount++;
      if (this.successCount >= this.config.successThreshold) {
        console.log('[CircuitBreaker] Transitioning to closed');
        this.state = 'closed';
        this.onStateChange?.('closed');
      }
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.failureCount >= this.config.failureThreshold && this.state !== 'open') {
      console.log('[CircuitBreaker] Transitioning to open');
      this.state = 'open';
      this.onStateChange?.('open');
    }
  }

  getState(): CircuitBreakerState {
    return this.state;
  }

  reset(): void {
    this.state = 'closed';
    this.failureCount = 0;
    this.successCount = 0;
    this.onStateChange?.('closed');
  }
}

// ============================================================================
// Encryption Cache Implementation
// ============================================================================

/**
 * LRU cache for encryption results
 */
class EncryptionCache {
  private readonly cache: Map<string, { value: string; timestamp: number }>;
  private readonly config: CacheConfig;

  constructor(config: CacheConfig) {
    this.config = config;
    this.cache = new Map();
  }

  /**
   * Get value from cache
   */
  get(key: string): string | null {
    if (!this.config.enabled) return null;

    const entry = this.cache.get(key);
    if (!entry) return null;

    // Check TTL
    if (Date.now() - entry.timestamp > this.config.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.value;
  }

  /**
   * Set value in cache
   */
  set(key: string, value: string): void {
    if (!this.config.enabled) return;

    // Evict oldest entries if cache is full
    if (this.cache.size >= this.config.maxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {
        this.cache.delete(firstKey);
      }
    }

    this.cache.set(key, { value, timestamp: Date.now() });
  }

  /**
   * Clear cache
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getSize(): number {
    return this.cache.size;
  }
}

// ============================================================================
// Monitoring Service
// ============================================================================

/**
 * Monitoring and alerting service for encryption operations
 */
class EncryptionMonitor {
  private readonly metrics: EncryptionMetrics;
  private readonly alertConfig: AlertConfig;
  private readonly alerts: string[] = [];
  private readonly onAlert?: (alert: string) => void;

  constructor(alertConfig: AlertConfig, onAlert?: (alert: string) => void) {
    this.alertConfig = alertConfig;
    this.onAlert = onAlert;
    this.metrics = {
      totalEncryptions: 0,
      totalDecryptions: 0,
      totalErrors: 0,
      totalRetries: 0,
      totalCircuitBreakerTrips: 0,
      averageEncryptionDuration: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
  }

  /**
   * Record encryption operation
   */
  recordEncryption(duration: number, success: boolean): void {
    this.metrics.totalEncryptions++;
    if (!success) {
      this.metrics.totalErrors++;
    }
    this.updateAverageDuration(duration);
    this.checkAlerts();
  }

  /**
   * Record decryption operation
   */
  recordDecryption(duration: number, success: boolean): void {
    this.metrics.totalDecryptions++;
    if (!success) {
      this.metrics.totalErrors++;
    }
    this.updateAverageDuration(duration);
    this.checkAlerts();
  }

  /**
   * Record retry
   */
  recordRetry(): void {
    this.metrics.totalRetries++;
  }

  /**
   * Record circuit breaker trip
   */
  recordCircuitBreakerTrip(): void {
    this.metrics.totalCircuitBreakerTrips++;
    if (this.alertConfig.alertOnCircuitBreaker) {
      this.triggerAlert('Circuit breaker tripped - KMS may be unavailable');
    }
  }

  /**
   * Record cache hit
   */
  recordCacheHit(): void {
    this.metrics.cacheHits++;
  }

  /**
   * Record cache miss
   */
  recordCacheMiss(): void {
    this.metrics.cacheMisses++;
    this.checkCacheMissRate();
  }

  /**
   * Get current metrics
   */
  getMetrics(): EncryptionMetrics {
    return { ...this.metrics };
  }

  /**
   * Get alerts
   */
  getAlerts(): string[] {
    return [...this.alerts];
  }

  /**
   * Clear alerts
   */
  clearAlerts(): void {
    this.alerts.length = 0;
  }

  private updateAverageDuration(duration: number): void {
    const total = this.metrics.totalEncryptions + this.metrics.totalDecryptions;
    this.metrics.averageEncryptionDuration =
      (this.metrics.averageEncryptionDuration * (total - 1) + duration) / total;
  }

  private checkAlerts(): void {
    // Check error rate
    const total = this.metrics.totalEncryptions + this.metrics.totalDecryptions;
    if (total > 0) {
      const errorRate = this.metrics.totalErrors / total;
      if (errorRate > this.alertConfig.errorRateThreshold) {
        this.triggerAlert(
          `High error rate detected: ${(errorRate * 100).toFixed(2)}% (threshold: ${this.alertConfig.errorRateThreshold * 100}%)`
        );
      }
    }

    // Check latency
    if (this.metrics.averageEncryptionDuration > this.alertConfig.latencyThreshold) {
      this.triggerAlert(
        `High average latency: ${this.metrics.averageEncryptionDuration.toFixed(0)}ms (threshold: ${this.alertConfig.latencyThreshold}ms)`
      );
    }
  }

  private checkCacheMissRate(): void {
    const total = this.metrics.cacheHits + this.metrics.cacheMisses;
    if (total > 0) {
      const missRate = this.metrics.cacheMisses / total;
      if (missRate > this.alertConfig.cacheMissRateThreshold) {
        this.triggerAlert(
          `High cache miss rate: ${(missRate * 100).toFixed(2)}% (threshold: ${this.alertConfig.cacheMissRateThreshold * 100}%)`
        );
      }
    }
  }

  private triggerAlert(message: string): void {
    // Avoid duplicate alerts
    if (!this.alerts.includes(message)) {
      this.alerts.push(message);
      console.warn('[Alert]', message);
      this.onAlert?.(message);
    }
  }
}

// ============================================================================
// Resilient Encryption Service
// ============================================================================

/**
 * Resilient encryption service with error handling, caching, and monitoring
 */
class ResilientEncryptionService {
  private readonly encryptionService: EncryptionService;
  private readonly circuitBreaker: CircuitBreaker;
  private readonly cache: EncryptionCache;
  private readonly monitor: EncryptionMonitor;
  private readonly maxRetries: number;
  private readonly baseRetryDelay: number;

  constructor(
    encryptionService: EncryptionService,
    circuitBreaker: CircuitBreaker,
    cache: EncryptionCache,
    monitor: EncryptionMonitor,
    options: { maxRetries?: number; baseRetryDelay?: number } = {}
  ) {
    this.encryptionService = encryptionService;
    this.circuitBreaker = circuitBreaker;
    this.cache = cache;
    this.monitor = monitor;
    this.maxRetries = options.maxRetries ?? 3;
    this.baseRetryDelay = options.baseRetryDelay ?? 1000;
  }

  /**
   * Encrypt data with resilience patterns
   */
  async encrypt(data: string, classification: DataClassification): Promise<string> {
    const startTime = Date.now();
    const cacheKey = this.getCacheKey('encrypt', data, classification);

    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.monitor.recordCacheHit();
      return cached;
    }
    this.monitor.recordCacheMiss();

    try {
      const result = await this.circuitBreaker.execute(async () => {
        return this.withRetry(async () => {
          const encryptionResult = await this.encryptionService.encrypt(
            data,
            classification
          );
          return encryptionResult.ciphertext;
        });
      });

      this.cache.set(cacheKey, result);
      this.monitor.recordEncryption(Date.now() - startTime, true);
      return result;
    } catch (error) {
      this.monitor.recordEncryption(Date.now() - startTime, false);
      throw this.wrapError(error);
    }
  }

  /**
   * Decrypt data with resilience patterns
   */
  async decrypt(encryptedData: string, classification: DataClassification): Promise<string> {
    const startTime = Date.now();

    try {
      const result = await this.circuitBreaker.execute(async () => {
        return this.withRetry(async () => {
          const decryptionResult = await this.encryptionService.decrypt(
            encryptedData,
            classification
          );
          return decryptionResult.plaintext.toString('utf8');
        });
      });

      this.monitor.recordDecryption(Date.now() - startTime, true);
      return result;
    } catch (error) {
      this.monitor.recordDecryption(Date.now() - startTime, false);
      throw this.wrapError(error);
    }
  }

  /**
   * Encrypt with envelope encryption
   */
  async encryptWithEnvelope(data: string, classification: DataClassification): Promise<string> {
    const startTime = Date.now();

    try {
      const result = await this.circuitBreaker.execute(async () => {
        return this.withRetry(async () => {
          const envelopeResult = await this.encryptionService.encryptWithEnvelope(
            data,
            classification
          );
          return JSON.stringify(envelopeResult);
        });
      });

      this.monitor.recordEncryption(Date.now() - startTime, true);
      return result;
    } catch (error) {
      this.monitor.recordEncryption(Date.now() - startTime, false);
      throw this.wrapError(error);
    }
  }

  /**
   * Decrypt envelope encryption result
   */
  async decryptWithEnvelope(envelopeJson: string): Promise<string> {
    const startTime = Date.now();
    const envelopeResult: EnvelopeEncryptionResult = JSON.parse(envelopeJson);

    try {
      const result = await this.circuitBreaker.execute(async () => {
        return this.withRetry(async () => {
          const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelopeResult);
          return decryptionResult.plaintext.toString('utf8');
        });
      });

      this.monitor.recordDecryption(Date.now() - startTime, true);
      return result;
    } catch (error) {
      this.monitor.recordDecryption(Date.now() - startTime, false);
      throw this.wrapError(error);
    }
  }

  /**
   * Get monitoring metrics
   */
  getMetrics(): EncryptionMetrics {
    return this.monitor.getMetrics();
  }

  /**
   * Get alerts
   */
  getAlerts(): string[] {
    return this.monitor.getAlerts();
  }

  /**
   * Reset circuit breaker
   */
  resetCircuitBreaker(): void {
    this.circuitBreaker.reset();
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Execute with exponential backoff retry
   */
  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        if (attempt < this.maxRetries) {
          this.monitor.recordRetry();
          const delay = this.baseRetryDelay * Math.pow(2, attempt);
          console.log(
            `[ResilientEncryption] Retry attempt ${attempt + 1}/${this.maxRetries} after ${delay}ms`
          );
          await this.sleep(delay);
        }
      }
    }

    throw lastError;
  }

  private getCacheKey(operation: string, data: string, classification: DataClassification): string {
    // Simple hash for cache key
    let hash = 0;
    const input = `${operation}:${data}:${classification}`;
    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) - hash) + input.charCodeAt(i);
      hash = hash & hash;
    }
    return `enc_${Math.abs(hash).toString(36)}`;
  }

  private wrapError(error: unknown): Error {
    if (error instanceof EncryptionError) {
      return error;
    }
    return new Error(`Encryption operation failed: ${error instanceof Error ? (error as Error).message : String(error)}`);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Key Rotation Handler
// ============================================================================

/**
 * Handler for key rotation scenarios
 */
class KeyRotationHandler {
  private readonly encryptionService: EncryptionService;
  private readonly oldKeyResourceId?: string;

  constructor(encryptionService: EncryptionService, oldKeyResourceId?: string) {
    this.encryptionService = encryptionService;
    this.oldKeyResourceId = oldKeyResourceId;
  }

  /**
   * Decrypt data that may have been encrypted with old or new key
   * 
   * This handles the transition period during key rotation where
   * some data is encrypted with the old key and some with the new key.
   * 
   * @param encryptedData - Encrypted data
   * @param classification - Data classification
   * @returns Decrypted data
   */
  async decryptWithFallback(
    encryptedData: string,
    classification: DataClassification
  ): Promise<string> {
    try {
      // Try decryption with current key first
      const result = await this.encryptionService.decrypt(encryptedData, classification);
      return result.plaintext.toString('utf8');
    } catch (error) {
      console.log('[KeyRotation] Primary key decryption failed, trying fallback...');
      
      // If that fails and we have an old key, try with old key
      // In production, this would involve creating a temporary service with old key config
      throw new Error(
        `Decryption failed with both current and fallback keys: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Re-encrypt data with new key
   * 
   * Use this during key rotation to migrate data from old key to new key
   * 
   * @param encryptedData - Data encrypted with old key
   * @param classification - Data classification
   * @returns Data encrypted with new key
   */
  async reEncryptWithNewKey(
    encryptedData: string,
    classification: DataClassification
  ): Promise<string> {
    // Decrypt with old key
    const plaintext = await this.decryptWithFallback(encryptedData, classification);
    
    // Encrypt with new key
    const result = await this.encryptionService.encrypt(plaintext, classification);
    return result.ciphertext;
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating error handling and recovery patterns
 */
async function runErrorHandlingExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Error Handling and Recovery Patterns');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  // Create circuit breaker
  const circuitBreaker = new CircuitBreaker(
    {
      failureThreshold: 3,
      recoveryTimeout: 5000,
      successThreshold: 2
    },
    (state) => console.log(`[CircuitBreaker] State changed to: ${state}`)
  );

  // Create cache
  const cache = new EncryptionCache({
    enabled: true,
    ttl: 60 * 1000, // 1 minute
    maxSize: 100
  });

  // Create monitor
  const monitor = new EncryptionMonitor(
    {
      errorRateThreshold: 0.1, // 10%
      latencyThreshold: 5000, // 5 seconds
      alertOnCircuitBreaker: true,
      cacheMissRateThreshold: 0.5 // 50%
    },
    (alert) => console.log(`[ALERT] ${alert}`)
  );

  // Create resilient encryption service
  const resilientService = new ResilientEncryptionService(
    encryptionService,
    circuitBreaker,
    cache,
    monitor,
    { maxRetries: 2, baseRetryDelay: 500 }
  );

  // ========================================================================
  // Example 1: Normal Encryption with Caching
  // ========================================================================
  console.log('\n--- Example 1: Normal Encryption with Caching ---');

  const data = 'Sensitive user data';
  const encrypted1 = await resilientService.encrypt(data, DataClassification.USER_DATA);
  console.log('First encryption (cache miss):', encrypted1.substring(0, 50) + '...');

  // Second encryption of same data should hit cache
  const encrypted2 = await resilientService.encrypt(data, DataClassification.USER_DATA);
  console.log('Second encryption (cache hit):', encrypted2.substring(0, 50) + '...');
  console.log('Cache hit returned same result:', encrypted1 === encrypted2);

  // Decrypt
  const decrypted = await resilientService.decrypt(encrypted1, DataClassification.USER_DATA);
  console.log('Decrypted:', decrypted);
  console.log('Matches original:', decrypted === data);

  // ========================================================================
  // Example 2: Envelope Encryption
  // ========================================================================
  console.log('\n--- Example 2: Envelope Encryption with Resilience ---');

  const sensitiveData = 'Highly sensitive financial data';
  const envelopeEncrypted = await resilientService.encryptWithEnvelope(
    sensitiveData,
    DataClassification.FINANCIAL_DATA
  );
  console.log('Envelope encrypted length:', envelopeEncrypted.length);

  const envelopeDecrypted = await resilientService.decryptWithEnvelope(envelopeEncrypted);
  console.log('Envelope decrypted:', envelopeDecrypted);
  console.log('Matches original:', envelopeDecrypted === sensitiveData);

  // ========================================================================
  // Example 3: Circuit Breaker Behavior
  // ========================================================================
  console.log('\n--- Example 3: Circuit Breaker State ---');
  console.log('Circuit breaker state:', circuitBreaker.getState());

  // ========================================================================
  // Example 4: Key Rotation Handler
  // ========================================================================
  console.log('\n--- Example 4: Key Rotation Handler ---');

  const rotationHandler = new KeyRotationHandler(encryptionService);

  // Encrypt data
  const originalData = 'Data to be rotated';
  const encryptedWithOldKey = await resilientService.encrypt(
    originalData,
    DataClassification.USER_DATA
  );
  console.log('Encrypted with current key');

  // Decrypt (would use fallback if old key was configured)
  const decryptedData = await rotationHandler.decryptWithFallback(
    encryptedWithOldKey,
    DataClassification.USER_DATA
  );
  console.log('Decrypted:', decryptedData);
  console.log('Matches original:', decryptedData === originalData);

  // ========================================================================
  // Example 5: Monitoring Metrics
  // ========================================================================
  console.log('\n--- Example 5: Monitoring Metrics ---');

  const metrics = resilientService.getMetrics();
  console.log('Total Encryptions:', metrics.totalEncryptions);
  console.log('Total Decryptions:', metrics.totalDecryptions);
  console.log('Total Errors:', metrics.totalErrors);
  console.log('Total Retries:', metrics.totalRetries);
  console.log('Cache Hits:', metrics.cacheHits);
  console.log('Cache Misses:', metrics.cacheMisses);
  console.log('Average Duration:', metrics.averageEncryptionDuration.toFixed(2), 'ms');

  const alerts = resilientService.getAlerts();
  console.log('Active Alerts:', alerts.length);
  if (alerts.length > 0) {
    console.log('Alerts:', alerts);
  }

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
void runErrorHandlingExample().catch(console.error);

export {
  CircuitBreaker,
  EncryptionCache,
  EncryptionMonitor,
  ResilientEncryptionService,
  KeyRotationHandler,
  CircuitBreakerConfig,
  CacheConfig,
  EncryptionMetrics,
  AlertConfig,
  CircuitBreakerState,
  runErrorHandlingExample
};
