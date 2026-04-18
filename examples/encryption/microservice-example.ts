/**
 * Casper - Microservice Communication Example
 * 
 * Demonstrates secure inter-service data exchange using the Casper
 * encryption utilities.
 * 
 * This example shows:
 * - Service-to-service encrypted message passing
 * - Event-driven encryption for message queues
 * - Shared key management across services
 * - Request/response encryption patterns
 * - Service identity verification
 * 
 * @module examples/encryption/microservice-example
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult,
  EnvelopeDecryptionResult
} from '../../src/utils/encryption';

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * Service identity information
 */
interface ServiceIdentity {
  serviceId: string;
  serviceName: string;
  environment: string;
  version: string;
}

/**
 * Encrypted message for inter-service communication
 */
interface EncryptedMessage {
  messageId: string;
  sourceService: ServiceIdentity;
  targetService: string;
  messageType: string;
  encryptedPayload: string; // JSON string of envelope encryption result
  encryptionMetadata: MessageEncryptionMetadata;
  timestamp: Date;
  ttl: number; // Time-to-live in milliseconds
  correlationId?: string; // For request/response tracking
  replyTo?: string; // Service ID for responses
}

/**
 * Message encryption metadata
 */
interface MessageEncryptionMetadata {
  algorithm: string;
  kekResourceId: string;
  encryptedAt: Date;
  context: Record<string, string>;
}

/**
 * Service message handler interface
 */
interface IMessageHandler {
  handleMessage(message: EncryptedMessage): Promise<void>;
}

/**
 * Service bus for message routing
 */
interface IServiceBus {
  publish(message: EncryptedMessage): Promise<void>;
  subscribe(serviceId: string, handler: IMessageHandler): void;
}

/**
 * Request/Response pattern types
 */
interface ServiceRequest {
  requestId: string;
  sourceService: ServiceIdentity;
  targetService: string;
  action: string;
  encryptedPayload: string;
  timestamp: Date;
  timeout: number;
}

interface ServiceResponse {
  requestId: string;
  sourceService: string;
  encryptedPayload: string;
  success: boolean;
  error?: string;
  timestamp: Date;
}

// ============================================================================
// Message Encryption Service
// ============================================================================

/**
 * Service for encrypting/decrypting inter-service messages
 */
class MessageEncryptionService {
  private readonly encryptionService: EncryptionService;
  private readonly serviceIdentity: ServiceIdentity;

  constructor(
    encryptionService: EncryptionService,
    serviceIdentity: ServiceIdentity
  ) {
    this.encryptionService = encryptionService;
    this.serviceIdentity = serviceIdentity;
  }

  /**
   * Create an encrypted message for another service
   * 
   * Security considerations:
   * - Messages are encrypted with envelope encryption for efficiency
   * - Context includes source/target for audit trail
   * - TTL prevents stale message processing
   * 
   * @param targetService - Target service identifier
   * @param messageType - Type of message
   * @param payload - Message payload (will be JSON stringified)
   * @param options - Optional message configuration
   * @returns Encrypted message ready for publishing
   */
  async createEncryptedMessage(
    targetService: string,
    messageType: string,
    payload: unknown,
    options: {
      correlationId?: string;
      replyTo?: string;
      ttl?: number;
      context?: Record<string, string>;
    } = {}
  ): Promise<EncryptedMessage> {
    const payloadJson = JSON.stringify(payload);
    const context = {
      sourceService: this.serviceIdentity.serviceId,
      targetService,
      messageType,
      ...options.context
    };

    // Use envelope encryption for message payloads
    // This allows the target service to decrypt without additional KMS calls
    const envelopeResult = await this.encryptionService.encryptWithEnvelope(
      payloadJson,
      DataClassification.GENERAL,
      context
    );

    const message: EncryptedMessage = {
      messageId: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      sourceService: this.serviceIdentity,
      targetService,
      messageType,
      encryptedPayload: JSON.stringify(envelopeResult),
      encryptionMetadata: {
        algorithm: 'AES-256-GCM',
        kekResourceId: envelopeResult.kekResourceId,
        encryptedAt: new Date(),
        context
      },
      timestamp: new Date(),
      ttl: options.ttl || 5 * 60 * 1000, // Default 5 minute TTL
      correlationId: options.correlationId,
      replyTo: options.replyTo
    };

    console.log(
      `[MessageEncryption] Created encrypted message ${message.messageId}`,
      `from ${this.serviceIdentity.serviceName} to ${targetService}`
    );

    return message;
  }

  /**
   * Decrypt and process a received message
   * 
   * @param message - Encrypted message to decrypt
   * @returns Decrypted payload
   */
  async decryptMessage<T = unknown>(message: EncryptedMessage): Promise<T> {
    // Verify message is not expired
    const messageAge = Date.now() - message.timestamp.getTime();
    if (messageAge > message.ttl) {
      throw new Error(
        `Message ${message.messageId} has expired (age: ${messageAge}ms, TTL: ${message.ttl}ms)`
      );
    }

    // Verify target service
    if (message.targetService !== this.serviceIdentity.serviceId) {
      throw new Error(
        `Message intended for ${message.targetService}, not ${this.serviceIdentity.serviceId}`
      );
    }

    try {
      // Parse envelope result
      const envelopeResult: EnvelopeEncryptionResult = JSON.parse(message.encryptedPayload);

      // Decrypt using envelope decryption
      const decryptionResult: EnvelopeDecryptionResult = await this.encryptionService.decryptWithEnvelope(
        envelopeResult
      );

      const payloadJson = decryptionResult.plaintext.toString('utf8');
      const payload: T = JSON.parse(payloadJson);

      console.log(
        `[MessageEncryption] Decrypted message ${message.messageId}`,
        `from ${message.sourceService.serviceName}`
      );

      return payload;
    } catch (error) {
      console.error(
        `[MessageEncryption] Failed to decrypt message ${message.messageId}:`,
        error
      );
      throw new Error(
        `Message decryption failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Create a service request with encrypted payload
   * 
   * @param targetService - Target service
   * @param action - Action to perform
   * @param payload - Request payload
   * @param timeout - Request timeout in milliseconds
   * @returns Service request
   */
  async createServiceRequest(
    targetService: string,
    action: string,
    payload: unknown,
    timeout: number = 30000
  ): Promise<ServiceRequest> {
    const payloadJson = JSON.stringify(payload);
    const envelopeResult = await this.encryptionService.encryptWithEnvelope(
      payloadJson,
      DataClassification.GENERAL,
      { action, targetService }
    );

    return {
      requestId: `req_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      sourceService: this.serviceIdentity,
      targetService,
      action,
      encryptedPayload: JSON.stringify(envelopeResult),
      timestamp: new Date(),
      timeout
    };
  }

  /**
   * Create a service response with encrypted payload
   * 
   * @param requestId - Original request ID
   * @param payload - Response payload
   * @param success - Whether the request was successful
   * @param error - Optional error message
   * @returns Service response
   */
  async createServiceResponse(
    requestId: string,
    payload: unknown,
    success: boolean = true,
    error?: string
  ): Promise<ServiceResponse> {
    const payloadJson = JSON.stringify(payload);
    const envelopeResult = await this.encryptionService.encryptWithEnvelope(
      payloadJson,
      DataClassification.GENERAL,
      { requestId, success: String(success) }
    );

    return {
      requestId,
      sourceService: this.serviceIdentity.serviceId,
      encryptedPayload: JSON.stringify(envelopeResult),
      success,
      error,
      timestamp: new Date()
    };
  }

  /**
   * Decrypt a service response
   * 
   * @param response - Service response to decrypt
   * @returns Decrypted response payload
   */
  async decryptServiceResponse<T = unknown>(response: ServiceResponse): Promise<T> {
    if (!response.success) {
      throw new Error(`Service request failed: ${response.error}`);
    }

    const envelopeResult: EnvelopeEncryptionResult = JSON.parse(response.encryptedPayload);
    const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelopeResult);
    const payloadJson = decryptionResult.plaintext.toString('utf8');
    return JSON.parse(payloadJson) as T;
  }
}

// ============================================================================
// Simulated Service Bus
// ============================================================================

/**
 * In-memory service bus for demonstration
 */
class InMemoryServiceBus implements IServiceBus {
  private readonly handlers: Map<string, IMessageHandler[]> = new Map();
  private readonly messageLog: EncryptedMessage[] = [];

  async publish(message: EncryptedMessage): Promise<void> {
    this.messageLog.push(message);
    console.log(`[ServiceBus] Published message ${message.messageId} to ${message.targetService}`);

    // Deliver to handlers
    const handlers = this.handlers.get(message.targetService) || [];
    for (const handler of handlers) {
      try {
        await handler.handleMessage(message);
      } catch (error) {
        console.error(
          `[ServiceBus] Handler failed for message ${message.messageId}:`,
          error
        );
      }
    }
  }

  subscribe(serviceId: string, handler: IMessageHandler): void {
    const handlers = this.handlers.get(serviceId) || [];
    handlers.push(handler);
    this.handlers.set(serviceId, handlers);
    console.log(`[ServiceBus] ${handler.constructor.name} subscribed to ${serviceId}`);
  }

  getMessageLog(): EncryptedMessage[] {
    return [...this.messageLog];
  }
}

// ============================================================================
// Example Services
// ============================================================================

/**
 * Order service - creates and processes orders
 */
class OrderService implements IMessageHandler {
  private readonly messageEncryption: MessageEncryptionService;
  private readonly serviceBus: IServiceBus;
  private readonly orders: Map<string, unknown> = new Map();

  constructor(
    encryptionService: EncryptionService,
    serviceBus: IServiceBus
  ) {
    this.messageEncryption = new MessageEncryptionService(
      encryptionService,
      {
        serviceId: 'order-service',
        serviceName: 'Order Service',
        environment: 'development',
        version: '1.0.0'
      }
    );
    this.serviceBus = serviceBus;
    this.serviceBus.subscribe('order-service', this);
  }

  /**
   * Create a new order and notify payment service
   */
  async createOrder(orderData: {
    userId: string;
    items: Array<{ productId: string; quantity: number; price: number }>;
  }): Promise<string> {
    const orderId = `order_${Date.now()}`;
    const order = {
      orderId,
      userId: orderData.userId,
      items: orderData.items,
      total: orderData.items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      status: 'pending',
      createdAt: new Date()
    };

    this.orders.set(orderId, order);
    console.log(`[OrderService] Created order ${orderId}`);

    // Notify payment service with encrypted order data
    const message = await this.messageEncryption.createEncryptedMessage(
      'payment-service',
      'order.created',
      { orderId, userId: order.userId, amount: order.total },
      { replyTo: 'order-service' }
    );

    await this.serviceBus.publish(message);
    return orderId;
  }

  /**
   * Handle incoming messages
   */
  async handleMessage(message: EncryptedMessage): Promise<void> {
    console.log(`[OrderService] Received message ${message.messageId} type: ${message.messageType}`);

    const payload = await this.messageEncryption.decryptMessage(message);
    console.log(`[OrderService] Decrypted payload:`, payload);

    if (message.messageType === 'payment.completed') {
      const order = this.orders.get((payload as any).orderId);
      if (order) {
        (order as any).status = 'paid';
        console.log(`[OrderService] Order ${(order as any).orderId} marked as paid`);
      }
    }
  }
}

/**
 * Payment service - processes payments
 */
class PaymentService implements IMessageHandler {
  private readonly messageEncryption: MessageEncryptionService;
  private readonly serviceBus: IServiceBus;

  constructor(
    encryptionService: EncryptionService,
    serviceBus: IServiceBus
  ) {
    this.messageEncryption = new MessageEncryptionService(
      encryptionService,
      {
        serviceId: 'payment-service',
        serviceName: 'Payment Service',
        environment: 'development',
        version: '1.0.0'
      }
    );
    this.serviceBus = serviceBus;
    this.serviceBus.subscribe('payment-service', this);
  }

  /**
   * Handle incoming messages
   */
  async handleMessage(message: EncryptedMessage): Promise<void> {
    console.log(`[PaymentService] Received message ${message.messageId} type: ${message.messageType}`);

    const payload = await this.messageEncryption.decryptMessage(message);
    console.log(`[PaymentService] Decrypted payload:`, payload);

    if (message.messageType === 'order.created') {
      const orderPayload = payload as { orderId: string; userId: string; amount: number };

      // Simulate payment processing
      console.log(`[PaymentService] Processing payment for order ${orderPayload.orderId}`);
      console.log(`[PaymentService] Amount: $${orderPayload.amount.toFixed(2)}`);

      // Notify order service of payment completion
      const responseMessage = await this.messageEncryption.createEncryptedMessage(
        message.replyTo || 'order-service',
        'payment.completed',
        { orderId: orderPayload.orderId, status: 'success', transactionId: `txn_${Date.now()}` }
      );

      await this.serviceBus.publish(responseMessage);
    }
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating microservice communication
 */
async function runMicroserviceCommunicationExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Microservice Communication Example');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  // Create service bus
  const serviceBus = new InMemoryServiceBus();

  // Create services
  const orderService = new OrderService(encryptionService, serviceBus);
  const paymentService = new PaymentService(encryptionService, serviceBus);

  // ========================================================================
  // Example 1: Order Creation with Encrypted Message
  // ========================================================================
  console.log('\n--- Example 1: Order Creation with Encrypted Message ---');

  const orderId = await orderService.createOrder({
    userId: 'user_001',
    items: [
      { productId: 'prod_001', quantity: 2, price: 29.99 },
      { productId: 'prod_002', quantity: 1, price: 49.99 }
    ]
  });

  console.log('Order created:', orderId);

  // ========================================================================
  // Example 2: Direct Request/Response Pattern
  // ========================================================================
  console.log('\n--- Example 2: Direct Request/Response Pattern ---');

  const messageEncryption = new MessageEncryptionService(
    encryptionService,
    {
      serviceId: 'api-gateway',
      serviceName: 'API Gateway',
      environment: 'development',
      version: '1.0.0'
    }
  );

  // Create a request to order service
  const request = await messageEncryption.createServiceRequest(
    'order-service',
    'getOrder',
    { orderId },
    30000
  );

  console.log('Created request:', request.requestId);
  console.log('Request action:', request.action);
  console.log('Request timeout:', request.timeout, 'ms');

  // Simulate order service responding
  const orderData = {
    orderId,
    userId: 'user_001',
    status: 'paid',
    total: 109.97
  };

  const response = await messageEncryption.createServiceResponse(
    request.requestId,
    orderData,
    true
  );

  console.log('\nCreated response:');
  console.log('  Request ID:', response.requestId);
  console.log('  Success:', response.success);
  console.log('  Encrypted payload length:', response.encryptedPayload.length);

  // Decrypt the response
  const decryptedResponse = await messageEncryption.decryptServiceResponse(response);
  console.log('  Decrypted response:', decryptedResponse);

  // ========================================================================
  // Example 3: Message TTL and Expiration
  // ========================================================================
  console.log('\n--- Example 3: Message TTL and Expiration ---');

  const shortTtlMessage = await messageEncryption.createEncryptedMessage(
    'notification-service',
    'user.alert',
    { userId: 'user_001', message: 'Your order has shipped!' },
    { ttl: 1000 } // 1 second TTL
  );

  console.log('Created message with 1 second TTL');
  console.log('Message timestamp:', shortTtlMessage.timestamp.toISOString());
  console.log('Message TTL:', shortTtlMessage.ttl, 'ms');

  // Wait for TTL to expire
  await new Promise(resolve => setTimeout(resolve, 1100));

  try {
    await messageEncryption.decryptMessage(shortTtlMessage);
    console.log('ERROR: Should have thrown for expired message');
  } catch (error) {
    console.log('Correctly rejected expired message:', (error as Error).message);
  }

  // ========================================================================
  // Example 4: Message Log Analysis
  // ========================================================================
  console.log('\n--- Example 4: Message Log Analysis ---');

  const messageLog = serviceBus.getMessageLog();
  console.log('Total messages published:', messageLog.length);
  console.log('Messages:');
  for (const msg of messageLog) {
    console.log(`  - ${msg.messageId}: ${msg.messageType} (${msg.sourceService.serviceName} -> ${msg.targetService})`);
  }

  console.log('\n--- Example Complete ---');
}

// Run the example if executed directly
void runMicroserviceCommunicationExample().catch(console.error);

export {
  MessageEncryptionService,
  InMemoryServiceBus,
  OrderService,
  PaymentService,
  EncryptedMessage,
  ServiceRequest,
  ServiceResponse,
  ServiceIdentity,
  MessageEncryptionMetadata,
  IMessageHandler,
  IServiceBus,
  runMicroserviceCommunicationExample
};
