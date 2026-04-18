/**
 * Casper User Management System - Validation Middleware
 * 
 * Request validation middleware for user management endpoints.
 * 
 * @module @casper/users/middleware/validation
 */

import { Request, Response, NextFunction } from 'express';
import { getLogger } from '../../bot/utils/logger';

/**
 * Validation error
 */
export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Validate request body against schema
 */
export function validateBody(schema: Record<string, ValidationRule>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ValidationError[] = [];
    const body = req.body || {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = body[field];

      // Check required
      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push({ field, message: rule.message || `${field} is required` });
        continue;
      }

      // Skip further validation if not required and not present
      if (value === undefined || value === null) {
        continue;
      }

      // Check type
      if (rule.type && typeof value !== rule.type) {
        errors.push({ field, message: rule.message || `${field} must be of type ${rule.type}` });
        continue;
      }

      // Check min length
      if (rule.minLength && typeof value === 'string' && value.length < rule.minLength) {
        errors.push({ field, message: rule.message || `${field} must be at least ${rule.minLength} characters` });
      }

      // Check max length
      if (rule.maxLength && typeof value === 'string' && value.length > rule.maxLength) {
        errors.push({ field, message: rule.message || `${field} must be at most ${rule.maxLength} characters` });
      }

      // Check pattern
      if (rule.pattern && typeof value === 'string' && !rule.pattern.test(value)) {
        errors.push({ field, message: rule.message || `${field} format is invalid` });
      }

      // Check enum
      if (rule.enum && !rule.enum.includes(value)) {
        errors.push({ field, message: rule.message || `${field} must be one of: ${rule.enum.join(', ')}` });
      }

      // Custom validator
      if (rule.validate) {
        const customError = rule.validate(value, body);
        if (customError) {
          errors.push({ field, message: customError });
        }
      }
    }

    if (errors.length > 0) {
      res.status(400).json({ error: 'Validation failed', details: errors });
      return;
    }

    next();
  };
}

/**
 * Validation rule
 */
export interface ValidationRule {
  /** Field is required */
  required?: boolean;
  /** Expected type */
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array';
  /** Minimum length (for strings) */
  minLength?: number;
  /** Maximum length (for strings) */
  maxLength?: number;
  /** Regex pattern */
  pattern?: RegExp;
  /** Allowed values */
  enum?: string[];
  /** Custom validation function */
  validate?: (value: any, body: Record<string, any>) => string | undefined;
  /** Custom error message */
  message?: string;
}

/**
 * Validate request parameters
 */
export function validateParams(schema: Record<string, ValidationRule>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ValidationError[] = [];
    const params = req.params || {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = params[field];

      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push({ field, message: rule.message || `${field} is required` });
        continue;
      }

      if (value === undefined || value === null) {
        continue;
      }

      if (rule.pattern && typeof value === 'string' && !rule.pattern.test(value)) {
        errors.push({ field, message: rule.message || `${field} format is invalid` });
      }
    }

    if (errors.length > 0) {
      res.status(400).json({ error: 'Invalid parameters', details: errors });
      return;
    }

    next();
  };
}

/**
 * Validate query parameters
 */
export function validateQuery(schema: Record<string, ValidationRule>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ValidationError[] = [];
    const query = req.query || {};

    for (const [field, rule] of Object.entries(schema)) {
      const value = query[field];

      if (rule.required && (value === undefined || value === null || value === '')) {
        errors.push({ field, message: rule.message || `${field} is required` });
        continue;
      }

      if (value === undefined || value === null) {
        continue;
      }

      if (rule.enum && !rule.enum.includes(value as string)) {
        errors.push({ field, message: rule.message || `${field} must be one of: ${rule.enum.join(', ')}` });
      }
    }

    if (errors.length > 0) {
      res.status(400).json({ error: 'Invalid query parameters', details: errors });
      return;
    }

    next();
  };
}

export default {
  validateBody,
  validateParams,
  validateQuery
};
