/**
 * Casper Load Balancing System - Strategies
 * 
 * Load balancing strategy implementations.
 * 
 * @module @casper/load-balancer/strategies
 */

import { BackendServer, LoadBalancingStrategy, RequestContext } from '../types';

/**
 * Base load balancing strategy interface
 */
export interface LoadBalancingStrategyImpl {
  /** Strategy name */
  name: LoadBalancingStrategy;
  /** Select a backend server */
  select(backends: BackendServer[], context?: RequestContext): BackendServer | null;
}

/**
 * Round-robin strategy implementation
 */
export class RoundRobinStrategy implements LoadBalancingStrategyImpl {
  name = LoadBalancingStrategy.ROUND_ROBIN;
  private currentIndex = 0;

  select(backends: BackendServer[], _context?: RequestContext): BackendServer | null {
    const healthy = backends.filter(b => b.status === 'healthy' || b.status === 'degraded');
    if (healthy.length === 0) return null;

    const server = healthy[this.currentIndex % healthy.length];
    this.currentIndex = (this.currentIndex + 1) % healthy.length;
    return server;
  }
}

/**
 * Weighted strategy implementation
 */
export class WeightedStrategy implements LoadBalancingStrategyImpl {
  name = LoadBalancingStrategy.WEIGHTED;
  private currentWeight = 0;
  private currentIndex = 0;

  select(backends: BackendServer[], _context?: RequestContext): BackendServer | null {
    const healthy = backends.filter(b => b.status === 'healthy' || b.status === 'degraded');
    if (healthy.length === 0) return null;

    const totalWeight = healthy.reduce((sum, b) => sum + b.weight, 0);
    if (totalWeight === 0) return healthy[0];

    this.currentWeight = (this.currentWeight + 1) % totalWeight;
    
    let cumulativeWeight = 0;
    for (const backend of healthy) {
      cumulativeWeight += backend.weight;
      if (this.currentWeight < cumulativeWeight) {
        return backend;
      }
    }

    return healthy[0];
  }
}

/**
 * Least connections strategy implementation
 */
export class LeastConnectionsStrategy implements LoadBalancingStrategyImpl {
  name = LoadBalancingStrategy.LEAST_CONNECTIONS;

  select(backends: BackendServer[], _context?: RequestContext): BackendServer | null {
    const healthy = backends.filter(b => b.status === 'healthy' || b.status === 'degraded');
    if (healthy.length === 0) return null;

    return healthy.reduce((min, b) => b.activeConnections < min.activeConnections ? b : min, healthy[0]);
  }
}

/**
 * Random strategy implementation
 */
export class RandomStrategy implements LoadBalancingStrategyImpl {
  name = LoadBalancingStrategy.RANDOM;

  select(backends: BackendServer[], _context?: RequestContext): BackendServer | null {
    const healthy = backends.filter(b => b.status === 'healthy' || b.status === 'degraded');
    if (healthy.length === 0) return null;
    return healthy[Math.floor(Math.random() * healthy.length)];
  }
}

/**
 * IP hash strategy implementation
 */
export class IpHashStrategy implements LoadBalancingStrategyImpl {
  name = LoadBalancingStrategy.IP_HASH;

  select(backends: BackendServer[], context?: RequestContext): BackendServer | null {
    const healthy = backends.filter(b => b.status === 'healthy' || b.status === 'degraded');
    if (healthy.length === 0) return null;
    if (!context?.clientIp) return healthy[0];

    const hash = this.hashIp(context.clientIp);
    return healthy[hash % healthy.length];
  }

  private hashIp(ip: string): number {
    let hash = 0;
    for (let i = 0; i < ip.length; i++) {
      hash = ((hash << 5) - hash) + ip.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }
}

/**
 * Strategy factory
 */
export function createStrategy(strategy: LoadBalancingStrategy): LoadBalancingStrategyImpl {
  switch (strategy) {
    case LoadBalancingStrategy.ROUND_ROBIN:
      return new RoundRobinStrategy();
    case LoadBalancingStrategy.WEIGHTED:
      return new WeightedStrategy();
    case LoadBalancingStrategy.LEAST_CONNECTIONS:
      return new LeastConnectionsStrategy();
    case LoadBalancingStrategy.RANDOM:
      return new RandomStrategy();
    case LoadBalancingStrategy.IP_HASH:
      return new IpHashStrategy();
    default:
      return new RoundRobinStrategy();
  }
}
