/**
 * Casper - Express.js Middleware Integration Patterns
 * 
 * Demonstrates automatic encryption/decryption for API endpoints
 * using Express.js middleware with the Casper encryption utilities.
 * 
 * This example shows:
 * - Request body encryption middleware
 * - Response body encryption middleware
 * - Selective field encryption based on routes
 * - Error handling for encryption failures
 * - Performance monitoring for encryption operations
 * 
 * Note: This is a conceptual example that demonstrates the patterns.
 * In production, install express and @types/express dependencies.
 * 
 * @module examples/patterns/express-middleware
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult
} from '../../src/utils/encryption';

// Shim for process.env
declare const process: { env: Record<string, string | undefined> };

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Express-style request object (simplified for demonstration)
 */
interface Request {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
  params: Record<string, string>;
  query: Record<string, string>;
  // Custom properties added by middleware
  encryptionContext?: Record<string, string>;
  encryptionMetadata?: EncryptionMetadata;
}

/**
 * Express-style response object (simplified for demonstration)
 */
interface Response {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
  setHeader(name: string, value: string): void;
  send(body: unknown): void;
  json(body: unknown): void;
}

/**
 * Express-style next function
 */
type NextFunction = (error?: Error) => void;

/**
 * Express middleware function
 */
type Middleware = (req: Request, res: Response, next: NextFunction) => void | Promise<void>;

/**
 * Encryption metadata attached to request
 */
interface EncryptionMetadata {
  encryptedFields: string[];
  encryptionDuration: number;
  keyResourceId: string;
}

/**
 * Route encryption configuration
 */
interface RouteEncryptionConfig {
  /** Route path pattern (e.g., '/api/users/:id') */
  path: string;
  /** HTTP methods to apply encryption (default: all) */
  methods?: string[];
  /** Fields to encrypt in request body */
  requestFields?: string[];
  /** Fields to encrypt in response body */
  responseFields?: string[];
  /** Data classification for encryption */
  classification: DataClassification;
  /** Use envelope encryption */
  useEnvelope?: boolean;
}

/**
 * Encryption middleware options
 */
interface EncryptionMiddlewareOptions {
  /** Route-specific encryption configurations */
  routes: RouteEncryptionConfig[];
  /** Default classification for unconfigured routes */
  defaultClassification?: DataClassification;
  /** Enable request encryption */
  encryptRequest?: boolean;
  /** Enable response encryption */
  encryptResponse?: boolean;
  /** Add encryption headers to response */
  addEncryptionHeaders?: boolean;
  /** Log encryption operations */
  logOperations?: boolean;
  /** Skip encryption for these paths */
  skipPaths?: string[];
}

// ============================================================================
// Simulated Express Application
// ============================================================================

/**
 * Simulated Express application for demonstration
 */
class SimulatedExpress {
  private middleware: Middleware[] = [];
  private routes: Map<string, (req: Request) => Promise<Response>> = new Map();

  use(middleware: Middleware): void {
    this.middleware.push(middleware);
  }

  get(path: string, handler: (req: Request) => Promise<Response>): void {
    this.routes.set(`GET ${path}`, handler);
  }

  post(path: string, handler: (req: Request) => Promise<Response>): void {
    this.routes.set(`POST ${path}`, handler);
  }

  put(path: string, handler: (req: Request) => Promise<Response>): void {
    this.routes.set(`PUT ${path}`, handler);
  }

  delete(path: string, handler: (req: Request) => Promise<Response>): void {
    this.routes.set(`DELETE ${path}`, handler);
  }

  async request(method: string, path: string, body?: unknown): Promise<Response> {
    const req: Request = {
      method,
      path,
      headers: { 'content-type': 'application/json' },
      body: body || {},
      params: {},
      query: {}
    };

    let response: Response = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(name: string, value: string) {
        this.headers[name] = value;
      },
      send(body: unknown) {
        this.body = body;
      },
      json(body: unknown) {
        this.body = body;
        this.setHeader('content-type', 'application/json');
      }
    };

    // Run middleware chain
    for (const mw of this.middleware) {
      await new Promise<void>((resolve, reject) => {
        const next = (error?: Error) => {
          if (error) reject(error);
          else resolve();
        };
        const result = mw(req, response, next);
        if (result && typeof (result as Promise<void>).catch === 'function') {
          (result as Promise<void>).catch(reject);
        } else {
          resolve();
        }
      });
    }

    // Run route handler
    const routeKey = `${method} ${path}`;
    const handler = this.routes.get(routeKey);
    if (handler) {
      response = await handler(req);
    }

    return response;
  }
}

// ============================================================================
// Encryption Middleware Factory
// ============================================================================

/**
 * Factory for creating encryption middleware
 */
class EncryptionMiddlewareFactory {
  private readonly encryptionService: EncryptionService;
  private readonly options: EncryptionMiddlewareOptions;

  constructor(
    encryptionService: EncryptionService,
    options: EncryptionMiddlewareOptions
  ) {
    this.encryptionService = encryptionService;
    this.options = {
      defaultClassification: DataClassification.GENERAL,
      encryptRequest: true,
      encryptResponse: false,
      addEncryptionHeaders: true,
      logOperations: true,
      skipPaths: ['/health', '/metrics', '/docs'],
      ...options
    };
  }

  /**
   * Create request encryption middleware
   * 
   * This middleware:
   * - Identifies fields to encrypt based on route configuration
   * - Encrypts specified fields in the request body
   * - Adds encryption metadata to the request
   * - Adds encryption headers to indicate encrypted fields
   */
  createRequestEncryptionMiddleware(): Middleware {
    return async (req: Request, res: Response, next: NextFunction) => {
      // Skip if not a method that needs encryption
      if (!this.options.encryptRequest) {
        return next();
      }

      // Skip if path is in skip list
      if (this.options.skipPaths?.some(path => req.path.startsWith(path))) {
        return next();
      }

      // Find matching route configuration
      const routeConfig = this.options.routes.find(
        config => this.pathMatches(config.path, req.path)
      );

      if (!routeConfig) {
        return next();
      }

      // Check if method matches
      if (routeConfig.methods && !routeConfig.methods.includes(req.method.toUpperCase())) {
        return next();
      }

      // Check if there are fields to encrypt
      if (!routeConfig.requestFields || routeConfig.requestFields.length === 0) {
        return next();
      }

      const startTime = Date.now();
      const encryptedFields: string[] = [];
      const body = req.body as Record<string, unknown>;

      try {
        // Encrypt specified fields
        for (const field of routeConfig.requestFields) {
          const value = body[field];
          if (value === undefined || value === null) continue;

          const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
          let encrypted: string;

          if (routeConfig.useEnvelope) {
            const envelopeResult = await this.encryptionService.encryptWithEnvelope(
              stringValue,
              routeConfig.classification,
              { field, path: req.path, method: req.method }
            );
            encrypted = JSON.stringify(envelopeResult);
          } else {
            const result = await this.encryptionService.encrypt(
              stringValue,
              routeConfig.classification,
              undefined,
              { field, path: req.path }
            );
            encrypted = result.ciphertext;
          }

          body[`encrypted_${field}`] = encrypted;
          delete body[field];
          encryptedFields.push(field);
        }

        // Add encryption metadata to request
        req.encryptionMetadata = {
          encryptedFields,
          encryptionDuration: Date.now() - startTime,
          keyResourceId: routeConfig.classification
        };

        // Add encryption headers to response
        if (this.options.addEncryptionHeaders) {
          res.setHeader('X-Encrypted-Fields', encryptedFields.join(','));
          res.setHeader('X-Encryption-Duration', `${Date.now() - startTime}ms`);
        }

        if (this.options.logOperations) {
          console.log(
            `[EncryptionMiddleware] Encrypted fields [${encryptedFields.join(', ')}]`,
            `for ${req.method} ${req.path} (${Date.now() - startTime}ms)`
          );
        }

        next();
      } catch (error) {
        console.error('[EncryptionMiddleware] Encryption failed:', error);
        next(new Error(`Request encryption failed: ${error instanceof Error ? error.message : String(error)}`));
      }
    };
  }

  /**
   * Create response encryption middleware
   * 
   * This middleware:
   * - Intercepts response body
   * - Encrypts specified fields before sending
   * - Adds encryption headers
   */
  createResponseEncryptionMiddleware(): Middleware {
    return async (req: Request, res: Response, next: NextFunction) => {
      if (!this.options.encryptResponse) {
        return next();
      }

      // Skip if path is in skip list
      if (this.options.skipPaths?.some(path => req.path.startsWith(path))) {
        return next();
      }

      // Find matching route configuration
      const routeConfig = this.options.routes.find(
        config => this.pathMatches(config.path, req.path)
      );

      if (!routeConfig || !routeConfig.responseFields) {
        return next();
      }

      // Store original json method
      const originalJson = res.json.bind(res);

      // Override json method to encrypt before sending
      res.json = async (body: unknown) => {
        const startTime = Date.now();
        const bodyObj = body as Record<string, unknown>;
        const encryptedFields: string[] = [];

        try {
          for (const field of routeConfig.responseFields!) {
            const value = bodyObj[field];
            if (value === undefined || value === null) continue;

            const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
            let encrypted: string;

            if (routeConfig.useEnvelope) {
              const envelopeResult = await this.encryptionService.encryptWithEnvelope(
                stringValue,
                routeConfig.classification,
                { field, path: req.path }
              );
              encrypted = JSON.stringify(envelopeResult);
            } else {
              const result = await this.encryptionService.encrypt(
                stringValue,
                routeConfig.classification
              );
              encrypted = result.ciphertext;
            }

            bodyObj[`encrypted_${field}`] = encrypted;
            delete bodyObj[field];
            encryptedFields.push(field);
          }

          if (this.options.addEncryptionHeaders) {
            res.setHeader('X-Encrypted-Response-Fields', encryptedFields.join(','));
            res.setHeader('X-Encryption-Duration', `${Date.now() - startTime}ms`);
          }

          if (this.options.logOperations) {
            console.log(
              `[EncryptionMiddleware] Encrypted response fields [${encryptedFields.join(', ')}]`,
              `for ${req.method} ${req.path} (${Date.now() - startTime}ms)`
            );
          }

          originalJson(bodyObj);
        } catch (error) {
          console.error('[EncryptionMiddleware] Response encryption failed:', error);
          originalJson(body); // Send unencrypted on error
        }
      };

      next();
    };
  }

  /**
   * Create decryption middleware for incoming responses
   * 
   * Use this in a client service to decrypt encrypted responses
   */
  createDecryptionMiddleware(): Middleware {
    return async (req: Request, res: Response, next: NextFunction) => {
      // Store original json method
      const originalJson = res.json.bind(res);

      // Override json method to decrypt before processing
      res.json = async (body: unknown) => {
        const bodyObj = body as Record<string, unknown>;
        const decryptedFields: string[] = [];

        try {
          // Find encrypted fields
          for (const [key, value] of Object.entries(bodyObj)) {
            if (key.startsWith('encrypted_') && typeof value === 'string') {
              const originalField = key.replace('encrypted_', '');
              let decrypted: string;

              try {
                // Try envelope decryption first
                const envelopeResult: EnvelopeEncryptionResult = JSON.parse(value);
                const result = await this.encryptionService.decryptWithEnvelope(envelopeResult);
                decrypted = result.plaintext.toString('utf8');
              } catch {
                // Fall back to direct decryption
                const result = await this.encryptionService.decrypt(
                  value,
                  this.options.defaultClassification || DataClassification.GENERAL
                );
                decrypted = result.plaintext.toString('utf8');
              }

              // Try to parse as JSON
              try {
                bodyObj[originalField] = JSON.parse(decrypted);
              } catch {
                bodyObj[originalField] = decrypted;
              }

              delete bodyObj[key];
              decryptedFields.push(originalField);
            }
          }

          if (this.options.logOperations && decryptedFields.length > 0) {
            console.log(
              `[EncryptionMiddleware] Decrypted fields [${decryptedFields.join(', ')}]`
            );
          }

          originalJson(bodyObj);
        } catch (error) {
          console.error('[EncryptionMiddleware] Decryption failed:', error);
          originalJson(body); // Send original on error
        }
      };

      next();
    };
  }

  /**
   * Check if a path pattern matches a request path
   */
  private pathMatches(pattern: string, path: string): boolean {
    // Simple path matching - in production use a proper router
    const patternParts = pattern.split('/');
    const pathParts = path.split('/');

    if (patternParts.length !== pathParts.length) return false;

    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i].startsWith(':')) continue; // Path parameter
      if (patternParts[i] !== pathParts[i]) return false;
    }

    return true;
  }
}

// ============================================================================
// Error Handling Middleware
// ============================================================================

/**
 * Create error handling middleware for encryption errors
 */
function createEncryptionErrorHandler(): Middleware {
  return async (req: Request, res: Response, next: NextFunction) => {
    // This would be called with an error in Express
    // For demonstration, we show the pattern
    const errorHandler = (error: Error, _req: Request, _res: Response, _next: NextFunction) => {
      if (error.message.includes('encryption') || error.message.includes('decryption')) {
        console.error('[EncryptionErrorHandler] Encryption error:', error.message);
        
        _res.statusCode = 500;
        _res.json({
          error: 'Encryption operation failed',
          message: (process.env.NODE_ENV || 'production') === 'development' ? error.message : undefined,
          requestId: req.headers['x-request-id']
        });
      } else {
        _next(error);
      }
    };

    next();
  };
}

// ============================================================================
// Performance Monitoring Middleware
// ============================================================================

/**
 * Create performance monitoring middleware for encryption operations
 */
function createEncryptionMonitor(): Middleware {
  const metrics = {
    totalEncryptions: 0,
    totalDecryptions: 0,
    totalDuration: 0,
    errors: 0
  };

  return async (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();

    // Store original send method
    const originalSend = res.send.bind(res);

    res.send = (body: unknown) => {
      const duration = Date.now() - startTime;
      
      // Add encryption metrics header
      res.setHeader('X-Encryption-Metrics', JSON.stringify({
        ...metrics,
        requestDuration: duration
      }));

      originalSend(body);
    };

    next();
  };
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating Express.js middleware patterns
 */
async function runExpressMiddlewareExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Express.js Middleware Integration Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  // Create middleware factory
  const middlewareFactory = new EncryptionMiddlewareFactory(encryptionService, {
    routes: [
      {
        path: '/api/users',
        methods: ['POST', 'PUT'],
        requestFields: ['email', 'ssn', 'phone', 'address'],
        responseFields: ['email', 'phone'],
        classification: DataClassification.USER_DATA,
        useEnvelope: false
      },
      {
        path: '/api/users/:id/ssn',
        methods: ['GET'],
        responseFields: ['ssn'],
        classification: DataClassification.USER_DATA,
        useEnvelope: true
      },
      {
        path: '/api/payments',
        methods: ['POST'],
        requestFields: ['cardNumber', 'cardHolder', 'billingAddress'],
        responseFields: ['cardNumber'],
        classification: DataClassification.FINANCIAL_DATA,
        useEnvelope: true
      }
    ],
    encryptRequest: true,
    encryptResponse: true,
    addEncryptionHeaders: true,
    logOperations: true
  });

  // Create simulated Express app
  const app = new SimulatedExpress();

  // Add middleware
  app.use(middlewareFactory.createRequestEncryptionMiddleware());
  app.use(middlewareFactory.createResponseEncryptionMiddleware());

  // Add route handlers
  app.post('/api/users', async (req: Request) => {
    console.log('\n[Handler] Processing user creation request');
    console.log('[Handler] Request body:', JSON.stringify(req.body, null, 2));
    
    // Simulate user creation
    const user = {
      id: 'usr_001',
      name: 'John Doe',
      encrypted_email: (req.body as any).encrypted_email,
      encrypted_ssn: (req.body as any).encrypted_ssn,
      createdAt: new Date()
    };

    const userResponse: Response = {
      statusCode: 201,
      headers: {},
      body: user,
      setHeader() {},
      send(body: unknown) { this.body = body; },
      json(body: unknown) { this.body = body; this.setHeader('content-type', 'application/json'); }
    };
    return userResponse;
  });

  // Simulate a request
  console.log('\n--- Simulating POST /api/users ---');
  const response = await app.request('POST', '/api/users', {
    name: 'John Doe',
    email: 'john.doe@example.com',
    ssn: '123-45-6789',
    phone: '+1-555-0123',
    address: '123 Main St, San Francisco, CA 94102'
  });

  console.log('\n--- Response ---');
  console.log('Response Headers:', response.headers);
  console.log('Response Body:', JSON.stringify(response.body, null, 2));

  // Demonstrate decryption middleware
  console.log('\n--- Simulating Decryption Middleware ---');
  const decryptionMiddleware = middlewareFactory.createDecryptionMiddleware();

  const decryptReq: Request = {
    method: 'GET',
    path: '/api/users/usr_001',
    headers: {},
    body: {},
    params: { id: 'usr_001' },
    query: {}
  };

  const decryptRes: Response = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader() {},
    send(body: unknown) { this.body = body; },
    json(body: unknown) { this.body = body; }
  };

  await decryptionMiddleware(decryptReq, decryptRes, () => {});

  // Simulate encrypted response
  decryptRes.json({
    id: 'usr_001',
    name: 'John Doe',
    encrypted_email: 'encrypted_email_data_here',
    encrypted_ssn: JSON.stringify({
      encryptedData: 'encrypted_ssn_data',
      encryptedDek: 'encrypted_dek',
      dekIdentifier: 'dek_001',
      kekResourceId: 'kek_001',
      iv: 'iv_data',
      authTag: 'auth_tag',
      timestamp: new Date(),
      dataClassification: DataClassification.USER_DATA
    })
  });

  console.log('Decrypted Response Body:', JSON.stringify(decryptRes.body, null, 2));

  console.log('\n--- Example Complete ---');
  console.log('\nNote: This is a conceptual demonstration.');
  console.log('In production, use with actual Express.js:');
  console.log('  const express = require("express");');
  console.log('  const app = express();');
  console.log('  app.use(requestEncryptionMiddleware);');
  console.log('  app.use(responseEncryptionMiddleware);');
}

// Run the example if executed directly
void runExpressMiddlewareExample().catch(console.error);

export {
  EncryptionMiddlewareFactory,
  EncryptionMiddlewareOptions,
  RouteEncryptionConfig,
  Request,
  Response,
  NextFunction,
  Middleware,
  SimulatedExpress,
  createEncryptionErrorHandler,
  createEncryptionMonitor,
  runExpressMiddlewareExample
};
