/**
 * Casper Travel & Immigration Intelligence System - Policy Research Service
 * 
 * Service for automated immigration policy research, change detection, and notifications.
 * Orchestrates API client, repository, and notification system.
 * 
 * @module @casper/travel/immigration/policies/research-service
 */

import { ImmigrationPolicyAPIClient } from './api-client';
import { PolicyRepository, PolicyChangeDetectionResult } from './repository';
import {
  ImmigrationPolicy,
  PolicyCategory,
  PolicyChange,
  PolicyResearchQuery,
  TravelAPIConfig,
  TravelLogger
} from '../../types';

/**
 * Policy notification callback
 */
export type PolicyNotificationCallback = (changes: PolicyChange[]) => Promise<void>;

/**
 * Policy Research Service Configuration
 */
export interface PolicyResearchServiceConfig {
  /** API configuration */
  apiConfig: TravelAPIConfig;
  /** Logger */
  logger: TravelLogger;
  /** Auto-detect changes on fetch */
  autoDetectChanges: boolean;
  /** Default countries to monitor */
  monitoredCountries: string[];
  /** Default categories to monitor */
  monitoredCategories: PolicyCategory[];
  /** Notification callback */
  notificationCallback?: PolicyNotificationCallback;
}

/**
 * Policy Research Service
 */
export class PolicyResearchService {
  private apiClient: ImmigrationPolicyAPIClient;
  private repository: PolicyRepository;
  private config: PolicyResearchServiceConfig;
  private notificationCallback?: PolicyNotificationCallback;

  constructor(config: PolicyResearchServiceConfig) {
    this.config = config;
    this.apiClient = new ImmigrationPolicyAPIClient(config.apiConfig, config.logger);
    this.repository = new PolicyRepository(config.logger);
    this.notificationCallback = config.notificationCallback;
  }

  /**
   * Research policies for a specific country
   */
  async researchPolicies(
    countryCode: string,
    categories?: PolicyCategory[]
  ): Promise<ImmigrationPolicy[]> {
    this.config.logger.info(`Starting policy research for ${countryCode}`, {
      countryCode,
      categories
    });

    try {
      // Fetch policies from government sources
      const policies = await this.apiClient.fetchPolicies(countryCode, categories);

      // Save policies and detect changes
      for (const policy of policies) {
        await this.repository.savePolicy(policy);
      }

      // Detect changes if enabled
      if (this.config.autoDetectChanges) {
        const changeResult = await this.repository.detectChanges(policies);
        
        if (changeResult.changes.length > 0) {
          await this.repository.saveChanges(changeResult.changes);
          
          // Send notifications
          if (this.notificationCallback) {
            await this.notificationCallback(changeResult.changes);
          }
        }
      }

      this.config.logger.info(`Policy research complete for ${countryCode}`, {
        policyCount: policies.length
      });

      return policies;
    } catch (error) {
      this.config.logger.error(`Policy research failed for ${countryCode}`, error as Error);
      throw error;
    }
  }

  /**
   * Research policies for multiple countries
   */
  async researchMultipleCountries(
    countryCodes: string[],
    categories?: PolicyCategory[]
  ): Promise<Map<string, ImmigrationPolicy[]>> {
    const results = new Map<string, ImmigrationPolicy[]>();

    for (const countryCode of countryCodes) {
      try {
        const policies = await this.researchPolicies(countryCode, categories);
        results.set(countryCode, policies);
      } catch (error) {
        this.config.logger.warn(`Failed to research ${countryCode}`, { error });
        results.set(countryCode, []);
      }
    }

    return results;
  }

  /**
   * Get policies for a country
   */
  async getPoliciesByCountry(countryCode: string): Promise<ImmigrationPolicy[]> {
    return this.repository.getPoliciesByCountry(countryCode);
  }

  /**
   * Get policies by category
   */
  async getPoliciesByCategory(category: PolicyCategory): Promise<ImmigrationPolicy[]> {
    return this.repository.getPoliciesByCategory(category);
  }

  /**
   * Get policy by ID
   */
  async getPolicy(id: string): Promise<ImmigrationPolicy | undefined> {
    return this.repository.getPolicy(id);
  }

  /**
   * Get policy history
   */
  async getPolicyHistory(id: string): Promise<ImmigrationPolicy[]> {
    return this.repository.getPolicyHistory(id);
  }

  /**
   * Get recent policy changes
   */
  async getRecentChanges(limit: number = 50): Promise<PolicyChange[]> {
    return this.repository.getAllChanges(limit);
  }

  /**
   * Get changes for a specific policy
   */
  async getPolicyChanges(policyId: string): Promise<PolicyChange[]> {
    return this.repository.getPolicyChanges(policyId);
  }

  /**
   * Execute a policy research query
   */
  async executeQuery(query: PolicyResearchQuery): Promise<ImmigrationPolicy[]> {
    this.config.logger.info(`Executing policy research query`, { queryId: query.id });

    const allPolicies: ImmigrationPolicy[] = [];

    for (const countryCode of query.targetCountries) {
      const policies = await this.researchPolicies(countryCode, query.categories);
      allPolicies.push(...policies);
    }

    // Filter by keywords if provided
    if (query.keywords && query.keywords.length > 0) {
      return this.filterPoliciesByKeywords(allPolicies, query.keywords);
    }

    return allPolicies;
  }

  /**
   * Filter policies by keywords
   */
  private filterPoliciesByKeywords(
    policies: ImmigrationPolicy[],
    keywords: string[]
  ): ImmigrationPolicy[] {
    const lowerKeywords = keywords.map(k => k.toLowerCase());
    
    return policies.filter(policy => {
      const content = `${policy.title} ${policy.description} ${policy.content}`.toLowerCase();
      return lowerKeywords.some(keyword => content.includes(keyword));
    });
  }

  /**
   * Start automated monitoring for configured countries
   */
  async startMonitoring(): Promise<void> {
    this.config.logger.info('Starting automated policy monitoring', {
      countries: this.config.monitoredCountries,
      categories: this.config.monitoredCategories
    });

    await this.researchMultipleCountries(
      this.config.monitoredCountries,
      this.config.monitoredCategories
    );
  }

  /**
   * Get repository statistics
   */
  getStats(): Record<string, unknown> {
    return {
      policyCount: this.repository.getPolicyCount(),
      rateLimiterStatus: this.apiClient.getRateLimiterStatus()
    };
  }

  /**
   * Set notification callback
   */
  setNotificationCallback(callback: PolicyNotificationCallback): void {
    this.notificationCallback = callback;
  }
}

/**
 * Create a policy research service
 */
export function createPolicyResearchService(
  config: PolicyResearchServiceConfig
): PolicyResearchService {
  return new PolicyResearchService(config);
}

export default PolicyResearchService;
