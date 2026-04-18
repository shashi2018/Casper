/**
 * Casper Travel & Immigration Intelligence System - Immigration Policies Module
 * 
 * Re-exports all immigration policy utilities.
 * 
 * @module @casper/travel/immigration/policies
 */

export { ImmigrationPolicyAPIClient, createImmigrationPolicyAPIClient } from './api-client';
export { PolicyRepository, PolicyChangeDetectionResult, createPolicyRepository } from './repository';
export { 
  PolicyResearchService, 
  PolicyResearchServiceConfig, 
  PolicyNotificationCallback,
  createPolicyResearchService 
} from './research-service';
