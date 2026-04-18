/**
 * Casper Bigtable Client - Row Key Utilities
 * 
 * Utilities for generating and parsing Bigtable row keys
 * following the optimized schema for time-series user metrics.
 * 
 * Row Key Format: {user_id_hash_prefix}:{metric_domain}:{metric_type}:{reverse_timestamp}
 * 
 * @module @casper/bigtable/row-key
 */

import { createHash } from 'crypto';
import {
  MetricDomain,
  RowKeyComponents,
  RowKey
} from './types';

/**
 * The maximum timestamp value used for reverse timestamp calculation
 * Represents year 2286 in milliseconds
 */
const MAX_TIMESTAMP = 9999999999999;

/**
 * Format for reverse timestamp: YYYYMMDDHHmmss
 */
const TIMESTAMP_FORMAT = 'YYYYMMDDHHmmss';

/**
 * Generate a SHA256 hash prefix from a user ID
 * 
 * @param userId - The user ID to hash
 * @param prefixLength - Length of the hash prefix (default: 2)
 * @returns The hash prefix string
 */
export function generateUserIdHashPrefix(userId: string, prefixLength: number = 2): string {
  const hash = createHash('sha256')
    .update(userId)
    .digest('hex')
    .toLowerCase();
  return hash.substring(0, prefixLength);
}

/**
 * Convert a timestamp to a reverse timestamp string
 * 
 * The reverse timestamp ensures that more recent data sorts first,
 * enabling efficient queries for recent data.
 * 
 * @param timestamp - The timestamp to convert
 * @returns Reverse timestamp string in format YYYYMMDDHHmmss
 */
export function toReverseTimestamp(timestamp: Date): string {
  const ms = timestamp.getTime();
  const reversed = MAX_TIMESTAMP - ms;
  
  // Convert back to a date for formatting
  const reversedDate = new Date(reversed);
  
  const year = reversedDate.getUTCFullYear().toString().padStart(4, '0');
  const month = (reversedDate.getUTCMonth() + 1).toString().padStart(2, '0');
  const day = reversedDate.getUTCDate().toString().padStart(2, '0');
  const hours = reversedDate.getUTCHours().toString().padStart(2, '0');
  const minutes = reversedDate.getUTCMinutes().toString().padStart(2, '0');
  const seconds = reversedDate.getUTCSeconds().toString().padStart(2, '0');
  
  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

/**
 * Convert a reverse timestamp string back to the original timestamp
 * 
 * @param reverseTimestamp - The reverse timestamp string
 * @returns The original Date object
 */
export function fromReverseTimestamp(reverseTimestamp: string): Date {
  // Parse the reverse timestamp
  const year = parseInt(reverseTimestamp.substring(0, 4), 10);
  const month = parseInt(reverseTimestamp.substring(4, 6), 10) - 1;
  const day = parseInt(reverseTimestamp.substring(6, 8), 10);
  const hours = parseInt(reverseTimestamp.substring(8, 10), 10);
  const minutes = parseInt(reverseTimestamp.substring(10, 12), 10);
  const seconds = parseInt(reverseTimestamp.substring(12, 14), 10);
  
  const reversedDate = new Date(Date.UTC(year, month, day, hours, minutes, seconds));
  const reversedMs = reversedDate.getTime();
  const originalMs = MAX_TIMESTAMP - reversedMs;
  
  return new Date(originalMs);
}

/**
 * Generate a complete row key from components
 * 
 * @param components - The row key components
 * @returns The complete row key object
 */
export function generateRowKey(components: RowKeyComponents): RowKey {
  const { userIdHashPrefix, domain, metricType, timestamp } = components;
  const reverseTimestamp = toReverseTimestamp(timestamp);
  
  const full = `${userIdHashPrefix}:${domain}:${metricType}:${reverseTimestamp}`;
  
  return {
    full,
    userIdHashPrefix,
    domain,
    metricType,
    reverseTimestamp,
    timestamp
  };
}

/**
 * Generate a row key from user ID and metric details
 * 
 * @param userId - The user ID
 * @param domain - The metric domain
 * @param metricType - The specific metric type
 * @param timestamp - The timestamp (defaults to now)
 * @returns The complete row key object
 */
export function generateRowKeyFromUserId(
  userId: string,
  domain: MetricDomain,
  metricType: string,
  timestamp: Date = new Date()
): RowKey {
  const userIdHashPrefix = generateUserIdHashPrefix(userId);
  
  return generateRowKey({
    userIdHashPrefix,
    domain,
    metricType,
    timestamp
  });
}

/**
 * Parse a row key into its components
 * 
 * @param rowKey - The row key string to parse
 * @returns The parsed row key components
 * @throws Error if the row key format is invalid
 */
export function parseRowKey(rowKey: string): RowKey {
  const parts = rowKey.split(':');
  
  if (parts.length !== 4) {
    throw new Error(`Invalid row key format: ${rowKey}. Expected format: {hash_prefix}:{domain}:{type}:{reverse_timestamp}`);
  }
  
  const [userIdHashPrefix, domain, metricType, reverseTimestamp] = parts;
  
  // Validate domain
  if (!Object.values(MetricDomain).includes(domain as MetricDomain)) {
    throw new Error(`Invalid metric domain: ${domain}`);
  }
  
  const timestamp = fromReverseTimestamp(reverseTimestamp);
  
  return {
    full: rowKey,
    userIdHashPrefix,
    domain: domain as MetricDomain,
    metricType,
    reverseTimestamp,
    timestamp
  };
}

/**
 * Generate a row key prefix for range queries
 * 
 * @param userIdHashPrefix - The user ID hash prefix (optional)
 * @param domain - The metric domain (optional)
 * @param metricType - The metric type (optional)
 * @returns A row key prefix for querying
 */
export function generateRowKeyPrefix(
  userIdHashPrefix?: string,
  domain?: MetricDomain,
  metricType?: string
): string {
  const parts: string[] = [];
  
  if (userIdHashPrefix) parts.push(userIdHashPrefix);
  if (domain) parts.push(domain);
  if (metricType) parts.push(metricType);
  
  return parts.length > 0 ? parts.join(':') + ':' : '';
}

/**
 * Generate a row key range for a time period
 * 
 * @param userIdHashPrefix - The user ID hash prefix
 * @param domain - The metric domain
 * @param metricType - The metric type
 * @param startTime - Start of the time range
 * @param endTime - End of the time range
 * @returns Object with start and end row keys
 */
export function generateRowKeyRange(
  userIdHashPrefix: string,
  domain: MetricDomain,
  metricType: string,
  startTime: Date,
  endTime: Date
): { start: string; end: string } {
  const startReverseTimestamp = toReverseTimestamp(endTime); // End time becomes start in reverse
  const endReverseTimestamp = toReverseTimestamp(startTime); // Start time becomes end in reverse
  
  const start = `${userIdHashPrefix}:${domain}:${metricType}:${startReverseTimestamp}`;
  const end = `${userIdHashPrefix}:${domain}:${metricType}:${endReverseTimestamp}~`; // ~ is after all alphanumeric chars
  
  return { start, end };
}

/**
 * Generate row key prefixes for all hash buckets (for full table scans)
 * 
 * @param domain - The metric domain (optional)
 * @param metricType - The metric type (optional)
 * @returns Array of row key prefixes covering all hash buckets
 */
export function generateAllHashPrefixes(
  domain?: MetricDomain,
  metricType?: string
): string[] {
  const hexChars = '0123456789abcdef';
  const prefixes: string[] = [];
  
  for (const char1 of hexChars) {
    for (const char2 of hexChars) {
      const prefix = `${char1}${char2}`;
      prefixes.push(generateRowKeyPrefix(prefix, domain, metricType));
    }
  }
  
  return prefixes;
}
