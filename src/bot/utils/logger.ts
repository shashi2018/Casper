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
const defaultConfig: LoggerConfig = {
  environment: process.env.NODE_ENV || 'development',
  debug: process.env.DEBUG_LOGGING === 'true',
  serviceName: 'casper-bot',
  jsonFormat: process.env.NODE_ENV === 'production'
};

/**
 * Create a Winston logger instance
 */
export function createLogger(config: Partial<LoggerConfig> = {}): winston.Logger {
  const finalConfig = { ...defaultConfig, ...config };

  const commonFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
    winston.format.errors({ stack: true }),
    winston.format((info: winston.Logform.TransformableInfo) => {
      (info as any).service = finalConfig.serviceName;
      (info as any).environment = finalConfig.environment;
      return info;
    })()
  );

  const format = finalConfig.jsonFormat
    ? winston.format.combine(commonFormat, winston.format.json())
    : winston.format.combine(
        commonFormat,
        winston.format.printf(({ timestamp, level, message, service, environment, ...meta }: winston.Logform.TransformableInfo) => {
          const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
          return `[${timestamp}] [${service}] [${environment}] ${level.toUpperCase()}: ${message} ${metaStr}`;
        })
      );

  const transports: winston.transport[] = [
    new winston.transports.Console({
      level: finalConfig.debug ? 'debug' : 'info',
      format
    })
  ];

  return winston.createLogger({
    level: finalConfig.debug ? 'debug' : 'info',
    transports,
    exitOnError: false
  });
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
