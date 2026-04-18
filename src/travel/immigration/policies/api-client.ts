/**
 * Casper Travel & Immigration Intelligence System - Immigration Policy API Client
 * 
 * Client for fetching immigration policy data from government APIs and official sources.
 * Implements rate limiting, retry logic, and proper error handling.
 * 
 * @module @casper/travel/immigration/policies/api-client
 */

import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';
import { RateLimiter } from '../../utils/rate-limiter';
import {
  ImmigrationPolicy,
  PolicyCategory,
  PolicyMetadata,
  TravelAPIConfig,
  TravelError,
  TravelErrorType,
  TravelLogger,
  RetryConfig
} from '../../types';

/**
 * Immigration Policy API Client
 */
export class ImmigrationPolicyAPIClient {
  private httpClient: AxiosInstance;
  private rateLimiter: RateLimiter;
  private config: TravelAPIConfig;
  private retryConfig: RetryConfig;
  private logger: TravelLogger;

  constructor(config: TravelAPIConfig, logger: TravelLogger) {
    this.config = config;
    this.logger = logger;
    this.rateLimiter = new RateLimiter(config.rateLimiting);
    this.retryConfig = config.retryConfig;

    this.httpClient = axios.create({
      timeout: 30000,
      headers: {
        'User-Agent': 'Casper-AI-Assistant/1.0',
        'Accept': 'application/json'
      }
    });

    this.setupInterceptors();
  }

  /**
   * Setup HTTP interceptors for rate limiting and logging
   */
  private setupInterceptors(): void {
    // Request interceptor for rate limiting
    this.httpClient.interceptors.request.use(
      async (config: InternalAxiosRequestConfig) => {
        await this.rateLimiter.waitForAvailability();
        this.rateLimiter.recordRequest();
        return config;
      },
      (error: unknown) => Promise.reject(error)
    );

    // Response interceptor for retry logic
    this.httpClient.interceptors.response.use(
      (response: unknown) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config;
        
        if (!originalRequest) {
          return Promise.reject(error);
        }

        const shouldRetry = this.shouldRetryRequest(error);
        
        if (shouldRetry && originalRequest._retryCount < this.retryConfig.maxRetries) {
          originalRequest._retryCount = (originalRequest._retryCount || 0) + 1;
          
          const delay = this.calculateRetryDelay(originalRequest._retryCount);
          this.logger.warn(`Retrying request (${originalRequest._retryCount}/${this.retryConfig.maxRetries}) after ${delay}ms`, {
            url: originalRequest.url,
            status: error.response?.status
          });

          await this.sleep(delay);
          return this.httpClient.request(originalRequest);
        }

        if (error.response?.status === 429) {
          this.rateLimiter.enterBackoff();
          setTimeout(() => this.rateLimiter.exitBackoff(), 60000);
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * Check if request should be retried
   */
  private shouldRetryRequest(error: AxiosError): boolean {
    if (!error.response) {
      return true; // Network errors are retryable
    }

    return this.retryConfig.retryableStatusCodes.includes(error.response.status);
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  private calculateRetryDelay(attempt: number): number {
    const delay = this.retryConfig.initialDelayMs * Math.pow(2, attempt - 1);
    return Math.min(delay, this.retryConfig.maxDelayMs);
  }

  /**
   * Fetch immigration policies for a country
   */
  async fetchPolicies(countryCode: string, categories?: PolicyCategory[]): Promise<ImmigrationPolicy[]> {
    const baseUrl = this.config.governmentAPIs[countryCode];
    
    if (!baseUrl) {
      throw new TravelError(
        `No government API endpoint configured for country: ${countryCode}`,
        TravelErrorType.CONFIGURATION_ERROR
      );
    }

    try {
      this.logger.info(`Fetching immigration policies for ${countryCode}`, { countryCode, categories });

      // Fetch from official government sources
      const policies = await this.fetchFromGovernmentSource(baseUrl, countryCode, categories);
      
      // Validate and normalize policies
      const validatedPolicies = policies.map(policy => this.validatePolicy(policy));
      
      this.logger.info(`Successfully fetched ${validatedPolicies.length} policies for ${countryCode}`);
      
      return validatedPolicies;
    } catch (error) {
      this.logger.error(`Failed to fetch policies for ${countryCode}`, error as Error, { countryCode });
      throw this.handleError(error);
    }
  }

  /**
   * Fetch policies from government source
   */
  private async fetchFromGovernmentSource(
    baseUrl: string,
    countryCode: string,
    categories?: PolicyCategory[]
  ): Promise<ImmigrationPolicy[]> {
    // Implementation would vary based on specific government API
    // This is a generic implementation that would be customized per source
    
    const policies: ImmigrationPolicy[] = [];
    
    // Example: Fetch from US State Department
    if (countryCode === 'US') {
      const response = await this.httpClient.get(`${baseUrl}/api/immigration-policies`);
      
      if (response.data && Array.isArray(response.data.policies)) {
        for (const policyData of response.data.policies) {
          const policy = this.mapGovernmentDataToPolicy(policyData, countryCode);
          
          if (!categories || categories.includes(policy.category)) {
            policies.push(policy);
          }
        }
      }
    }
    
    return policies;
  }

  /**
   * Map government API data to ImmigrationPolicy format
   */
  private mapGovernmentDataToPolicy(data: Record<string, unknown>, countryCode: string): ImmigrationPolicy {
    const now = new Date();
    
    return {
      id: data.id as string || `policy-${countryCode}-${Date.now()}`,
      countryCode,
      title: data.title as string || 'Untitled Policy',
      description: data.description as string || '',
      category: (data.category as PolicyCategory) || PolicyCategory.VISA_FREE_ENTRY,
      effectiveDate: new Date(data.effectiveDate as string || now),
      expirationDate: data.expirationDate ? new Date(data.expirationDate as string) : undefined,
      sourceUrl: data.sourceUrl as string || '',
      referenceNumber: data.referenceNumber as string,
      content: data.content as string || '',
      language: data.language as string || 'en',
      version: data.version as number || 1,
      parentPolicyId: data.parentPolicyId as string,
      metadata: this.extractMetadata(data),
      createdAt: now,
      updatedAt: now
    };
  }

  /**
   * Extract metadata from government data
   */
  private extractMetadata(data: Record<string, unknown>): PolicyMetadata {
    return {
      tags: (data.tags as string[]) || [],
      affectedNationalities: data.affectedNationalities as string[],
      requirements: data.requirements as string[],
      relatedPolicies: data.relatedPolicies as string[],
      confidenceScore: 0.8,
      verified: false
    };
  }

  /**
   * Validate a policy object
   */
  private validatePolicy(policy: ImmigrationPolicy): ImmigrationPolicy {
    if (!policy.id || !policy.countryCode || !policy.title || !policy.content) {
      throw new TravelError(
        'Invalid policy: missing required fields',
        TravelErrorType.DATA_VALIDATION_ERROR,
        400,
        { policy }
      );
    }

    return policy;
  }

  /**
   * Handle errors and convert to TravelError
   */
  private handleError(error: unknown): TravelError {
    if (error instanceof TravelError) {
      return error;
    }

    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      let errorType = TravelErrorType.NETWORK_ERROR;

      if (status === 401 || status === 403) {
        errorType = TravelErrorType.AUTHENTICATION_ERROR;
      } else if (status === 404) {
        errorType = TravelErrorType.NOT_FOUND;
      } else if (status === 429) {
        errorType = TravelErrorType.RATE_LIMIT_EXCEEDED;
      } else if (status && status >= 500) {
        errorType = TravelErrorType.API_ERROR;
      }

      return new TravelError(
        error.message,
        errorType,
        status,
        { url: error.config?.url }
      );
    }

    return new TravelError(
      error instanceof Error ? error.message : 'Unknown error occurred',
      TravelErrorType.API_ERROR
    );
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise<void>(resolve => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, ms);
    });
  }

  /**
   * Get rate limiter status
   */
  getRateLimiterStatus(): Record<string, unknown> {
    return this.rateLimiter.getStatus();
  }
}

/**
 * Create an Immigration Policy API Client
 */
export function createImmigrationPolicyAPIClient(
  config: TravelAPIConfig,
  logger: TravelLogger
): ImmigrationPolicyAPIClient {
  return new ImmigrationPolicyAPIClient(config, logger);
}

export default ImmigrationPolicyAPIClient;
