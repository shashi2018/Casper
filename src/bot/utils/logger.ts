/**
 * Casper Telegram Bot - Structured Logger
 * 
 * Implements structured logging using Winston with Google Cloud Logging integration.
 * Follows the existing project logging patterns.
 * 
 * @module @casper/bot/utils/logger
 */

import winston from 'winston';
import { ErrorContext } from '../types/telegram';

/**
 * Log levels
 */
export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug'
}

/**
 * Logger configuration
 */
interface LoggerConfig {
  /** Environment name */
  environment: string;
  /** Enable debug logging */
  debug: boolean;
  /** Service name */
  serviceName: string;
  /** Enable JSON logging */
  jsonFormat: boolean;
}

/**
 * Default logger configuration
 */
// Cloud Run always injects K_SERVICE; treat any Cloud Run container as prod-format.
const isCloudRun = !!process.env.K_SERVICE;
const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'prod';

const defaultConfig: LoggerConfig = {
  environment: process.env.NODE_ENV || 'development',
  debug: process.env.LOG_LEVEL === 'debug' || process.env.DEBUG_LOGGING === 'true' ||
    (!isProd && !isCloudRun && !process.env.LOG_LEVEL),
  serviceName: 'casper-bot',
  jsonFormat: isProd || isCloudRun
};

// PII patterns to redact from log messages and metadata
const PII_PATTERNS: Array<[RegExp, string]> = [
  [/\b(access|public|development)-[a-z]+-[a-z0-9_-]{10,}\b/g, '[PLAID_TOKEN]'],
  [/\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g, '[EMAIL]'],
  [/\b\d{10,17}\b/g, '[ACCOUNT_NUM]'],
];

function redactString(value: string): string {
  let result = value;
  for (const [pattern, replacement] of PII_PATTERNS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

function redactValue(value: unknown): unknown {
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Redact known sensitive key names entirely
      if (/token|secret|password|credential|key/i.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactValue(v);
      }
    }
    return out;
  }
  return value;
}

const piiRedact = winston.format((info: winston.Logform.TransformableInfo) => {
  if (typeof info.message === 'string') {
    info.message = redactString(info.message);
  }
  // Redact all metadata fields
  for (const key of Object.keys(info)) {
    if (key === 'level' || key === 'timestamp' || key === 'service' || key === 'environment') continue;
    if (key !== 'message') {
      (info as Record<string, unknown>)[key] = redactValue((info as Record<string, unknown>)[key]);
    }
  }
  return info;
});

/**
 * Resolve effective log level from LOG_LEVEL env var or config.
 * Defaults to 'debug' in dev, 'info' in prod.
 */
function resolveLogLevel(isDebug: boolean): string {
  const envLevel = process.env.LOG_LEVEL?.toLowerCase();
  if (envLevel && ['error', 'warn', 'info', 'debug', 'verbose', 'silly'].includes(envLevel)) {
    return envLevel;
  }
  return isDebug ? 'debug' : 'info';
}

/**
 * Create a Winston logger instance
 */
export function createLogger(config: Partial<LoggerConfig> = {}): winston.Logger {
  const finalConfig = { ...defaultConfig, ...config };
  const level = resolveLogLevel(finalConfig.debug);

  const commonFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.errors({ stack: true }),
    piiRedact(),
    winston.format((info: winston.Logform.TransformableInfo) => {
      (info as any).service = finalConfig.serviceName;
      (info as any).environment = finalConfig.environment;
      return info;
    })()
  );

  const severityMap: Record<string, string> = {
    error: 'ERROR', warn: 'WARNING', info: 'INFO',
    debug: 'DEBUG', verbose: 'DEBUG', silly: 'DEBUG'
  };
  const addSeverity = winston.format((info: winston.Logform.TransformableInfo) => {
    (info as any).severity = severityMap[info.level] ?? 'DEFAULT';
    return info;
  });

  const format = finalConfig.jsonFormat
    ? winston.format.combine(commonFormat, addSeverity(), winston.format.json())
    : winston.format.combine(
        commonFormat,
        winston.format.printf(({ timestamp, level: lvl, message, service, environment, ...meta }: winston.Logform.TransformableInfo) => {
          const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
          return `[${timestamp}] [${service}] [${environment}] ${String(lvl).toUpperCase()}: ${message} ${metaStr}`;
        })
      );

  const transports: winston.transport[] = [
    new winston.transports.Console({ level, format })
  ];

  return winston.createLogger({ level, transports, exitOnError: false });
}

/**
 * Global logger instance
 */
let loggerInstance: winston.Logger | null = null;

/**
 * Get the global logger instance
 */
export function getLogger(): winston.Logger {
  if (!loggerInstance) {
    loggerInstance = createLogger();
  }
  return loggerInstance;
}

/**
 * Log an error with context
 */
export function logError(message: string, error: Error | unknown, context?: ErrorContext): void {
  const logger = getLogger();
  const errorObj = error instanceof Error ? error : new Error(String(error));
  
  logger.error(message, {
    error: {
      name: errorObj.name,
      message: errorObj.message,
      stack: errorObj.stack
    },
    context
  });
}

/**
 * Log a warning with context
 */
export function logWarn(message: string, context?: Record<string, unknown>): void {
  getLogger().warn(message, context);
}

/**
 * Log an info message
 */
export function logInfo(message: string, context?: Record<string, unknown>): void {
  getLogger().info(message, context);
}

/**
 * Log a debug message
 */
export function logDebug(message: string, context?: Record<string, unknown>): void {
  getLogger().debug(message, context);
}

/**
 * Create a child logger with additional context
 */
export function createChildLogger(context: Record<string, unknown>): winston.Logger {
  const parent = getLogger();
  return parent.child(context);
}

export default {
  createLogger,
  getLogger,
  logError,
  logWarn,
  logInfo,
  logDebug,
  createChildLogger
};
