/**
 * Casper Deployment Orchestration System - Config Manager
 * 
 * Configuration management for deployment orchestration.
 * 
 * @module @casper/deployment/config-manager
 */

/**
 * Configuration Manager - Configuration management
 */
export class ConfigManager {
  private configs: Map<string, Record<string, unknown>>;

  constructor() {
    this.configs = new Map();
  }

  /**
   * Get configuration
   */
  getConfig(key: string): Record<string, unknown> | undefined {
    return this.configs.get(key);
  }

  /**
   * Set configuration
   */
  setConfig(key: string, value: Record<string, unknown>): void {
    this.configs.set(key, value);
  }

  /**
   * Delete configuration
   */
  deleteConfig(key: string): boolean {
    return this.configs.delete(key);
  }

  /**
   * Get all configurations
   */
  getAllConfigs(): Map<string, Record<string, unknown>> {
    return new Map(this.configs);
  }
}

/**
 * Create a new ConfigManager instance
 */
export function createConfigManager(): ConfigManager {
  return new ConfigManager();
}
