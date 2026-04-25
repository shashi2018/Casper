/**
 * Casper Travel & Immigration Intelligence System - Policy Repository
 * 
 * Repository for storing and managing immigration policies with versioning and history tracking.
 * Uses Firestore for document storage and Bigtable for time-series history.
 * 
 * @module @casper/travel/immigration/policies/repository
 */

import {
  ImmigrationPolicy,
  PolicyChange,
  PolicyChangeType,
  PolicyChangeSeverity,
  TravelError,
  TravelErrorType,
  TravelLogger
} from '../../types';

/**
 * Policy change detection result
 */
export interface PolicyChangeDetectionResult {
  /** Changes detected */
  changes: PolicyChange[];
  /** New policies found */
  newPolicies: ImmigrationPolicy[];
  /** Updated policies */
  updatedPolicies: ImmigrationPolicy[];
  /** Detection timestamp */
  detectedAt: Date;
}

/**
 * In-memory policy repository (would be replaced with Firestore in production)
 */
export class PolicyRepository {
  private policies: Map<string, ImmigrationPolicy> = new Map();
  private policyHistory: Map<string, ImmigrationPolicy[]> = new Map();
  private policyChanges: Map<string, PolicyChange[]> = new Map();
  private logger: TravelLogger;

  constructor(logger: TravelLogger) {
    this.logger = logger;
  }

  /**
   * Save a policy
   */
  async savePolicy(policy: ImmigrationPolicy): Promise<void> {
    const existingPolicy = this.policies.get(policy.id);
    
    if (existingPolicy) {
      // Store in history before updating
      const history = this.policyHistory.get(policy.id) || [];
      history.push({ ...existingPolicy });
      this.policyHistory.set(policy.id, history);
      
      // Update the policy
      policy.version = existingPolicy.version + 1;
      policy.updatedAt = new Date();
    } else {
      policy.createdAt = new Date();
      policy.updatedAt = new Date();
    }

    this.policies.set(policy.id, { ...policy });
    this.logger.info(`Policy saved: ${policy.id}`, { 
      countryCode: policy.countryCode, 
      version: policy.version 
    });
  }

  /**
   * Get a policy by ID
   */
  async getPolicy(id: string): Promise<ImmigrationPolicy | undefined> {
    return this.policies.get(id);
  }

  /**
   * Get policies by country code
   */
  async getPoliciesByCountry(countryCode: string): Promise<ImmigrationPolicy[]> {
    return Array.from(this.policies.values()).filter(
      p => p.countryCode === countryCode
    );
  }

  /**
   * Get policies by category
   */
  async getPoliciesByCategory(category: string): Promise<ImmigrationPolicy[]> {
    return Array.from(this.policies.values()).filter(
      p => p.category === category
    );
  }

  /**
   * Get policy history
   */
  async getPolicyHistory(id: string): Promise<ImmigrationPolicy[]> {
    return this.policyHistory.get(id) || [];
  }

  /**
   * Detect changes between existing and new policies
   */
  async detectChanges(newPolicies: ImmigrationPolicy[]): Promise<PolicyChangeDetectionResult> {
    const changes: PolicyChange[] = [];
    const newPoliciesList: ImmigrationPolicy[] = [];
    const updatedPoliciesList: ImmigrationPolicy[] = [];
    const detectedAt = new Date();

    for (const newPolicy of newPolicies) {
      const existingPolicy = this.policies.get(newPolicy.id);

      if (!existingPolicy) {
        // New policy
        newPoliciesList.push(newPolicy);
        changes.push({
          id: `change-${Date.now()}-${newPolicy.id}`,
          policyId: newPolicy.id,
          changeType: PolicyChangeType.NEW,
          severity: PolicyChangeSeverity.MEDIUM,
          summary: `New immigration policy: ${newPolicy.title}`,
          details: newPolicy.description,
          newContent: newPolicy.content,
          detectedAt
        });
      } else if (this.hasPolicyChanged(existingPolicy, newPolicy)) {
        // Updated policy
        updatedPoliciesList.push(newPolicy);
        const change = this.createPolicyChange(existingPolicy, newPolicy, detectedAt);
        changes.push(change);
      }
    }

    // Check for revoked/expired policies
    for (const [id, existingPolicy] of this.policies.entries()) {
      const stillExists = newPolicies.some(p => p.id === id);
      
      if (!stillExists) {
        changes.push({
          id: `change-${Date.now()}-${id}`,
          policyId: id,
          changeType: PolicyChangeType.REVOKED,
          severity: PolicyChangeSeverity.HIGH,
          summary: `Policy revoked: ${existingPolicy.title}`,
          details: `Policy ${existingPolicy.title} is no longer available`,
          newContent: '',
          previousContent: existingPolicy.content,
          detectedAt
        });
      }
    }

    this.logger.info(`Policy change detection complete`, {
      newCount: newPoliciesList.length,
      updatedCount: updatedPoliciesList.length,
      changeCount: changes.length
    });

    return {
      changes,
      newPolicies: newPoliciesList,
      updatedPolicies: updatedPoliciesList,
      detectedAt
    };
  }

  /**
   * Check if a policy has changed
   */
  private hasPolicyChanged(existing: ImmigrationPolicy, newPolicy: ImmigrationPolicy): boolean {
    return (
      existing.content !== newPolicy.content ||
      existing.description !== newPolicy.description ||
      existing.effectiveDate.getTime() !== newPolicy.effectiveDate.getTime() ||
      existing.expirationDate?.getTime() !== newPolicy.expirationDate?.getTime() ||
      existing.category !== newPolicy.category
    );
  }

  /**
   * Create a policy change record
   */
  private createPolicyChange(
    existing: ImmigrationPolicy,
    newPolicy: ImmigrationPolicy,
    detectedAt: Date
  ): PolicyChange {
    const severity = this.determineChangeSeverity(existing, newPolicy);
    
    return {
      id: `change-${Date.now()}-${existing.id}`,
      policyId: existing.id,
      changeType: PolicyChangeType.AMENDED,
      severity,
      summary: `Policy amended: ${newPolicy.title}`,
      details: `Policy ${newPolicy.title} has been updated`,
      previousContent: existing.content,
      newContent: newPolicy.content,
      detectedAt
    };
  }

  /**
   * Determine change severity
   */
  private determineChangeSeverity(
    existing: ImmigrationPolicy,
    newPolicy: ImmigrationPolicy
  ): PolicyChangeSeverity {
    // High severity for visa requirement changes
    if (existing.category !== newPolicy.category) {
      return PolicyChangeSeverity.HIGH;
    }

    // Critical for effective date changes
    if (existing.effectiveDate.getTime() !== newPolicy.effectiveDate.getTime()) {
      return PolicyChangeSeverity.CRITICAL;
    }

    // Medium for content changes
    if (existing.content !== newPolicy.content) {
      return PolicyChangeSeverity.MEDIUM;
    }

    return PolicyChangeSeverity.LOW;
  }

  /**
   * Save policy changes
   */
  async saveChanges(changes: PolicyChange[]): Promise<void> {
    for (const change of changes) {
      const policyChanges = this.policyChanges.get(change.policyId) || [];
      policyChanges.push(change);
      this.policyChanges.set(change.policyId, policyChanges);
    }
    
    this.logger.info(`Saved ${changes.length} policy changes`);
  }

  /**
   * Get changes for a policy
   */
  async getPolicyChanges(policyId: string): Promise<PolicyChange[]> {
    return this.policyChanges.get(policyId) || [];
  }

  /**
   * Get all changes
   */
  async getAllChanges(limit: number = 100): Promise<PolicyChange[]> {
    const allChanges = Array.from(this.policyChanges.values()).flat();
    return allChanges
      .sort((a, b) => b.detectedAt.getTime() - a.detectedAt.getTime())
      .slice(0, limit);
  }

  /**
   * Delete a policy
   */
  async deletePolicy(id: string): Promise<boolean> {
    const policy = this.policies.get(id);
    
    if (!policy) {
      return false;
    }

    // Archive in history
    const history = this.policyHistory.get(id) || [];
    history.push(policy);
    this.policyHistory.set(id, history);

    this.policies.delete(id);
    this.logger.info(`Policy deleted: ${id}`);
    
    return true;
  }

  /**
   * Get policy count
   */
  getPolicyCount(): number {
    return this.policies.size;
  }

  /**
   * Clear all data (for testing)
   */
  clear(): void {
    this.policies.clear();
    this.policyHistory.clear();
    this.policyChanges.clear();
  }
}

/**
 * Create a policy repository
 */
export function createPolicyRepository(logger: TravelLogger): PolicyRepository {
  return new PolicyRepository(logger);
}

export default PolicyRepository;
