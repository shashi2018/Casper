/**
 * Casper Real-Time Processing System - Event Dispatcher
 * 
 * Real-time event dispatching system with rule-based routing,
 * throttling, transformation, and multi-channel delivery.
 * 
 * @module @casper/realtime/event-dispatcher
 */

import {
  EventDispatchRule,
  EventDispatchResult,
  DispatchStatus,
  EventDispatcherConfig,
  DEFAULT_EVENT_DISPATCHER_CONFIG,
  WebSocketMessage,
  WebSocketMessageType
} from './types';
import { DataDomain, EventPriority } from '../pipeline/types';
import { RealTimeEvent } from '../ml/models/real-time/types';
import { getLogger } from '../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Throttle state for a rule
 */
interface ThrottleState {
  lastDispatchedAt: Date;
  count: number;
}

/**
 * Event Dispatcher - Routes and dispatches events to WebSocket channels
 */
export class EventDispatcher {
  private readonly config: EventDispatcherConfig;
  private readonly logger: ServiceLogger;
  private readonly rules: Map<string, EventDispatchRule> = new Map();
  private readonly throttleStates: Map<string, ThrottleState> = new Map();
  private isRunning: boolean = false;
  private dispatchQueue: Array<{ event: RealTimeEvent; rule: EventDispatchRule }> = [];
  private isProcessing: boolean = false;
  private totalDispatched: number = 0;
  private totalFailed: number = 0;

  /**
   * Callback for broadcasting messages
   */
  private broadcastFn?: (message: WebSocketMessage, channel?: string) => Promise<number>;

  constructor(
    config?: Partial<EventDispatcherConfig>,
    logger?: ServiceLogger,
    broadcastFn?: (message: WebSocketMessage, channel?: string) => Promise<number>
  ) {
    this.config = { ...DEFAULT_EVENT_DISPATCHER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.broadcastFn = broadcastFn;
  }

  /**
   * Initialize the event dispatcher
   * 
   * @param rules - Dispatch rules to register
   */
  async initialize(rules: EventDispatchRule[] = []): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Event dispatcher is already running');
      return;
    }

    this.logger.info('Initializing event dispatcher', {
      ruleCount: rules.length
    });

    // Register rules
    for (const rule of rules) {
      this.addRule(rule);
    }

    this.isRunning = true;
    this.startProcessing();

    this.logger.info('Event dispatcher initialized');
  }

  /**
   * Add a dispatch rule
   * 
   * @param rule - Dispatch rule
   */
  addRule(rule: EventDispatchRule): void {
    this.rules.set(rule.id, rule);
    this.logger.info('Dispatch rule added', { ruleId: rule.id, name: rule.name });
  }

  /**
   * Remove a dispatch rule
   * 
   * @param ruleId - Rule ID
   */
  removeRule(ruleId: string): boolean {
    const removed = this.rules.delete(ruleId);
    if (removed) {
      this.logger.info('Dispatch rule removed', { ruleId });
    }
    return removed;
  }

  /**
   * Get a dispatch rule
   * 
   * @param ruleId - Rule ID
   */
  getRule(ruleId: string): EventDispatchRule | undefined {
    return this.rules.get(ruleId);
  }

  /**
   * Get all dispatch rules
   */
  getAllRules(): EventDispatchRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Enable/disable a rule
   * 
   * @param ruleId - Rule ID
   * @param enabled - Enable state
   */
  setRuleEnabled(ruleId: string, enabled: boolean): void {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = enabled;
      this.logger.info(`Rule ${ruleId} ${enabled ? 'enabled' : 'disabled'}`);
    }
  }

  /**
   * Dispatch an event
   * 
   * @param event - Event to dispatch
   */
  async dispatch(event: RealTimeEvent): Promise<EventDispatchResult[]> {
    if (!this.isRunning) {
      this.logger.warn('Event dispatcher is not running, event queued', { eventId: event.id });
      this.dispatchQueue.push({ event, rule: { id: 'queue', name: 'Queue', eventTypes: [], domains: [], targetChannels: [], enabled: true, throttleMs: 0 } });
      return [];
    }

    // Find matching rules
    const matchingRules = this.findMatchingRules(event);
    const results: EventDispatchResult[] = [];

    for (const rule of matchingRules) {
      const result = await this.dispatchToRule(event, rule);
      results.push(result);
    }

    return results;
  }

  /**
   * Find rules that match an event
   */
  private findMatchingRules(event: RealTimeEvent): EventDispatchRule[] {
    const matchingRules: EventDispatchRule[] = [];

    for (const rule of this.rules.values()) {
      if (!rule.enabled) continue;

      // Check event type match
      const typeMatch = rule.eventTypes.length === 0 || 
        rule.eventTypes.includes(event.eventType);
      
      // Check domain match
      const domainMatch = rule.domains.length === 0 || 
        rule.domains.includes(event.domain);

      // Check priority filter
      const priorityMatch = !rule.minPriority || 
        this.isPriorityHighEnough(event.priority, rule.minPriority);

      // Check user filter
      const userMatch = !rule.userIdFilter || 
        event.userId === rule.userIdFilter;

      if (typeMatch && domainMatch && priorityMatch && userMatch) {
        matchingRules.push(rule);
      }
    }

    return matchingRules;
  }

  /**
   * Check if event priority meets minimum requirement
   */
  private isPriorityHighEnough(eventPriority: EventPriority, minPriority: EventPriority): boolean {
    const priorityOrder = {
      [EventPriority.LOW]: 0,
      [EventPriority.MEDIUM]: 1,
      [EventPriority.HIGH]: 2,
      [EventPriority.CRITICAL]: 3
    };
    return priorityOrder[eventPriority] >= priorityOrder[minPriority];
  }

  /**
   * Dispatch event to a specific rule
   */
  private async dispatchToRule(event: RealTimeEvent, rule: EventDispatchRule): Promise<EventDispatchResult> {
    const startTime = Date.now();
    const result: EventDispatchResult = {
      id: `dispatch-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      eventId: event.id,
      status: DispatchStatus.PENDING,
      targetChannels: [...rule.targetChannels],
      clientsNotified: 0,
      processingTimeMs: 0,
      dispatchedAt: new Date()
    };

    try {
      // Check throttle
      if (rule.throttleMs > 0 && this.isThrottled(rule.id, rule.throttleMs)) {
        result.status = DispatchStatus.CANCELLED;
        result.processingTimeMs = Date.now() - startTime;
        this.logger.debug('Event throttled', { ruleId: rule.id, eventId: event.id });
        return result;
      }

      result.status = DispatchStatus.DISPATCHING;

      // Create WebSocket message
      const message = this.createMessage(event, rule);

      // Broadcast to channels
      if (this.broadcastFn) {
        for (const channel of rule.targetChannels) {
          const notified = await this.broadcastFn(message, channel);
          result.clientsNotified += notified;
        }
      }

      // Update throttle state
      this.updateThrottle(rule.id);

      result.status = DispatchStatus.COMPLETED;
      result.processingTimeMs = Date.now() - startTime;
      this.totalDispatched++;

      this.logger.debug('Event dispatched', {
        resultId: result.id,
        channels: rule.targetChannels,
        clientsNotified: result.clientsNotified
      });
    } catch (error) {
      result.status = DispatchStatus.FAILED;
      result.errorMessage = (error as Error).message;
      result.processingTimeMs = Date.now() - startTime;
      this.totalFailed++;

      this.logger.error('Event dispatch failed', {
        resultId: result.id,
        error: (error as Error).message
      });
    }

    return result;
  }

  /**
   * Create WebSocket message from event
   */
  private createMessage(event: RealTimeEvent, rule: EventDispatchRule): WebSocketMessage {
    let payload = { ...event.data };

    // Apply transform if defined
    if (rule.transformFn) {
      // In a real implementation, this would call a registered transform function
      this.logger.debug('Applying transform', { transformFn: rule.transformFn });
    }

    return {
      type: this.getMessageType(event.eventType),
      payload,
      timestamp: new Date(),
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      channel: rule.targetChannels[0]
    };
  }

  /**
   * Get WebSocket message type from event type
   */
  private getMessageType(eventType: string): WebSocketMessageType {
    if (eventType.includes('alert')) return WebSocketMessageType.ALERT;
    if (eventType.includes('pattern')) return WebSocketMessageType.PATTERN_DETECTED;
    if (eventType.includes('metrics')) return WebSocketMessageType.METRICS_UPDATE;
    if (eventType.includes('system')) return WebSocketMessageType.SYSTEM_STATUS;
    return WebSocketMessageType.DATA_UPDATE;
  }

  /**
   * Check if a rule is throttled
   */
  private isThrottled(ruleId: string, throttleMs: number): boolean {
    const state = this.throttleStates.get(ruleId);
    if (!state) return false;

    const timeSinceLastDispatch = Date.now() - state.lastDispatchedAt.getTime();
    return timeSinceLastDispatch < throttleMs;
  }

  /**
   * Update throttle state for a rule
   */
  private updateThrottle(ruleId: string): void {
    this.throttleStates.set(ruleId, {
      lastDispatchedAt: new Date(),
      count: (this.throttleStates.get(ruleId)?.count || 0) + 1
    });
  }

  /**
   * Start the processing loop for queued events
   */
  private startProcessing(): void {
    const processLoop = async () => {
      while (this.isRunning) {
        if (this.dispatchQueue.length > 0 && !this.isProcessing) {
          this.isProcessing = true;
          const item = this.dispatchQueue.shift()!;
          await this.dispatch(item.event);
          this.isProcessing = false;
        } else {
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
    };

    processLoop().catch(error => {
      this.logger.error('Dispatch processing loop error', {
        error: (error as Error).message
      });
    });
  }

  /**
   * Get dispatcher statistics
   */
  getStats(): {
    totalDispatched: number;
    totalFailed: number;
    activeRules: number;
    queueSize: number;
    isRunning: boolean;
  } {
    return {
      totalDispatched: this.totalDispatched,
      totalFailed: this.totalFailed,
      activeRules: Array.from(this.rules.values()).filter(r => r.enabled).length,
      queueSize: this.dispatchQueue.length,
      isRunning: this.isRunning
    };
  }

  /**
   * Clear throttle states
   */
  clearThrottleStates(): void {
    this.throttleStates.clear();
  }

  /**
   * Shutdown the dispatcher
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down event dispatcher');
    this.isRunning = false;

    // Process remaining queue
    while (this.dispatchQueue.length > 0) {
      const item = this.dispatchQueue.shift()!;
      await this.dispatch(item.event);
    }

    this.rules.clear();
    this.throttleStates.clear();
    this.logger.info('Event dispatcher shut down');
  }

  /**
   * Set the broadcast function
   * 
   * @param broadcastFn - Broadcast function
   */
  setBroadcastFn(broadcastFn: (message: WebSocketMessage, channel?: string) => Promise<number>): void {
    this.broadcastFn = broadcastFn;
  }
}

/**
 * Factory function to create an event dispatcher
 * 
 * @param config - Dispatcher configuration
 * @param logger - Optional logger
 * @param broadcastFn - Optional broadcast function
 * @returns Event dispatcher instance
 */
export function createEventDispatcher(
  config?: Partial<EventDispatcherConfig>,
  logger?: ServiceLogger,
  broadcastFn?: (message: WebSocketMessage, channel?: string) => Promise<number>
): EventDispatcher {
  return new EventDispatcher(config, logger, broadcastFn);
}

export default EventDispatcher;
