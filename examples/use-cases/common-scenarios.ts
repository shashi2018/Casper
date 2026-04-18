/**
 * Casper - Common Use Case Scenarios
 * 
 * End-to-end encryption scenarios demonstrating real-world application patterns.
 * 
 * This file contains:
 * - User Registration Flow: End-to-end encryption of user signup data
 * - Payment Processing: PCI-DSS compliant payment data handling
 * - Session Management: Secure session token encryption and storage
 * - File Upload Security: Encrypting uploaded files before storage
 * - Audit Logging: Secure logging with encrypted sensitive data
 * 
 * @module examples/use-cases/common-scenarios
 */

import {
  EncryptionService,
  DataClassification,
  EnvelopeEncryptionResult
} from '../../src/utils/encryption';

// Shim for Buffer when @types/node is not available
interface BufferShim {
  toString(encoding?: string): string;
  equals(other: BufferShim): boolean;
  length: number;
}
declare const Buffer: {
  from(data: string, encoding?: string): BufferShim;
  isBuffer(obj: unknown): obj is BufferShim;
};

// ============================================================================
// Type Definitions
// ============================================================================

/**
 * User registration data
 */
interface RegistrationData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  dateOfBirth?: string;
  marketingConsent: boolean;
}

/**
 * Registered user with encrypted data
 */
interface RegisteredUser {
  id: string;
  email: string;
  encryptedPassword: string;
  encryptedPersonalInfo: string;
  encryptedPhone?: string;
  encryptedDob?: string;
  marketingConsent: boolean;
  emailVerified: boolean;
  createdAt: Date;
}

/**
 * Payment processing data
 */
interface PaymentData {
  orderId: string;
  userId: string;
  cardNumber: string;
  cardHolder: string;
  expiryMonth: string;
  expiryYear: string;
  cvv: string;
  amount: number;
  currency: string;
}

/**
 * Processed payment record
 */
interface ProcessedPayment {
  transactionId: string;
  orderId: string;
  userId: string;
  encryptedCardData: string;
  cardLastFour: string;
  amount: number;
  currency: string;
  status: 'authorized' | 'captured' | 'failed';
  processedAt: Date;
}

/**
 * Session data
 */
interface SessionData {
  sessionId: string;
  userId: string;
  deviceFingerprint: string;
  ipAddress: string;
  userAgent: string;
  expiresAt: Date;
  createdAt: Date;
}

/**
 * Encrypted session token
 */
interface EncryptedSession {
  token: string; // Encrypted session data
  sessionId: string;
  userId: string;
  expiresAt: Date;
  createdAt: Date;
}

/**
 * File upload metadata
 */
interface FileUploadMetadata {
  fileId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  size: number;
  encryptedContent: string; // Base64 encrypted file content
  encryptionMetadata: {
    keyResourceId: string;
    encryptedAt: Date;
    classification: DataClassification;
  };
  uploadedAt: Date;
}

/**
 * Audit log entry with encrypted sensitive data
 */
interface SecureAuditLog {
  id: string;
  timestamp: Date;
  level: 'info' | 'warn' | 'error' | 'security';
  action: string;
  userId?: string;
  encryptedDetails: string;
  ipAddress?: string;
  userAgent?: string;
  requestId: string;
}

// ============================================================================
// Use Case 1: User Registration Flow
// ============================================================================

/**
 * Service for handling encrypted user registration
 */
class UserRegistrationService {
  private readonly encryptionService: EncryptionService;

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Process user registration with end-to-end encryption
   * 
   * Security decisions:
   * - Password is encrypted with envelope encryption for maximum security
   * - PII fields are encrypted individually for selective access
   * - Email remains unencrypted for account lookup/verification
   * - Marketing consent is stored in plaintext for compliance
   * 
   * @param registrationData - User registration data
   * @returns Registered user with encrypted sensitive data
   */
  async registerUser(registrationData: RegistrationData): Promise<RegisteredUser> {
    console.log('[UserRegistration] Processing registration for:', registrationData.email);

    // Encrypt password with envelope encryption (highest security)
    const passwordEnvelope = await this.encryptionService.encryptWithEnvelope(
      registrationData.password,
      DataClassification.USER_DATA,
      { field: 'password', email: registrationData.email }
    );

    // Encrypt personal information
    const personalInfo = JSON.stringify({
      firstName: registrationData.firstName,
      lastName: registrationData.lastName
    });
    const personalInfoResult = await this.encryptionService.encrypt(
      personalInfo,
      DataClassification.USER_DATA
    );

    // Optionally encrypt phone and DOB
    let encryptedPhone: string | undefined;
    let encryptedDob: string | undefined;

    if (registrationData.phone) {
      const phoneResult = await this.encryptionService.encrypt(
        registrationData.phone,
        DataClassification.USER_DATA
      );
      encryptedPhone = phoneResult.ciphertext;
    }

    if (registrationData.dateOfBirth) {
      const dobResult = await this.encryptionService.encrypt(
        registrationData.dateOfBirth,
        DataClassification.USER_DATA
      );
      encryptedDob = dobResult.ciphertext;
    }

    const registeredUser: RegisteredUser = {
      id: `usr_${Date.now()}`,
      email: registrationData.email, // Keep for login lookup
      encryptedPassword: JSON.stringify(passwordEnvelope),
      encryptedPersonalInfo: personalInfoResult.ciphertext,
      encryptedPhone,
      encryptedDob,
      marketingConsent: registrationData.marketingConsent,
      emailVerified: false,
      createdAt: new Date()
    };

    console.log('[UserRegistration] User registered successfully:', registeredUser.id);
    return registeredUser;
  }

  /**
   * Verify user password during login
   * 
   * @param registeredUser - Registered user record
   * @param password - Password to verify
   * @returns True if password matches
   */
  async verifyPassword(registeredUser: RegisteredUser, password: string): Promise<boolean> {
    try {
      const passwordEnvelope: EnvelopeEncryptionResult = JSON.parse(registeredUser.encryptedPassword);
      const decryptionResult = await this.encryptionService.decryptWithEnvelope(passwordEnvelope);
      const storedPassword = decryptionResult.plaintext.toString('utf8');
      
      // Constant-time comparison to prevent timing attacks
      return this.constantTimeCompare(storedPassword, password);
    } catch (error) {
      console.error('[UserRegistration] Password verification failed:', error);
      return false;
    }
  }

  /**
   * Constant-time string comparison to prevent timing attacks
   */
  private constantTimeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let result = 0;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return result === 0;
  }
}

// ============================================================================
// Use Case 2: Payment Processing
// ============================================================================

/**
 * Service for PCI-DSS compliant payment processing
 */
class PaymentProcessingService {
  private readonly encryptionService: EncryptionService;

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Process a payment with encrypted card data
   * 
   * PCI-DSS Requirements:
   * - Card number must be encrypted at rest
   * - CVV must NEVER be stored after authorization
   * - Full card data should use envelope encryption
   * - Transaction amount should be encrypted for confidentiality
   * 
   * @param paymentData - Payment data to process
   * @returns Processed payment record
   */
  async processPayment(paymentData: PaymentData): Promise<ProcessedPayment> {
    console.log('[PaymentProcessing] Processing payment for order:', paymentData.orderId);

    // Encrypt full card data with envelope encryption
    const cardData = JSON.stringify({
      cardNumber: paymentData.cardNumber,
      cardHolder: paymentData.cardHolder,
      expiryMonth: paymentData.expiryMonth,
      expiryYear: paymentData.expiryYear
      // CVV is intentionally NOT stored - only used for authorization
    });

    const cardEnvelope = await this.encryptionService.encryptWithEnvelope(
      cardData,
      DataClassification.FINANCIAL_DATA,
      { orderId: paymentData.orderId, userId: paymentData.userId }
    );

    // Extract last four digits for display (not sensitive)
    const cardLastFour = paymentData.cardNumber.slice(-4);

    const processedPayment: ProcessedPayment = {
      transactionId: `txn_${Date.now()}`,
      orderId: paymentData.orderId,
      userId: paymentData.userId,
      encryptedCardData: JSON.stringify(cardEnvelope),
      cardLastFour,
      amount: paymentData.amount,
      currency: paymentData.currency,
      status: 'authorized',
      processedAt: new Date()
    };

    console.log('[PaymentProcessing] Payment processed:', processedPayment.transactionId);
    console.log('[PaymentProcessing] CVV NOT stored (PCI-DSS compliant)');
    
    return processedPayment;
  }

  /**
   * Retrieve card data for refund processing
   * 
   * @param payment - Processed payment record
   * @returns Decrypted card data
   */
  async retrieveCardData(payment: ProcessedPayment): Promise<Record<string, string>> {
    const cardEnvelope: EnvelopeEncryptionResult = JSON.parse(payment.encryptedCardData);
    const decryptionResult = await this.encryptionService.decryptWithEnvelope(cardEnvelope);
    return JSON.parse(decryptionResult.plaintext.toString('utf8'));
  }
}

// ============================================================================
// Use Case 3: Session Management
// ============================================================================

/**
 * Service for secure session management
 */
class SessionManagementService {
  private readonly encryptionService: EncryptionService;
  private readonly sessions: Map<string, EncryptedSession> = new Map();

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Create a new encrypted session
   * 
   * Security decisions:
   * - Session data is encrypted to prevent tampering
   * - IP address and device info are encrypted for privacy
   * - Session token contains all necessary data (stateless)
   * 
   * @param sessionData - Session data to encrypt
   * @returns Encrypted session token
   */
  async createSession(sessionData: SessionData): Promise<EncryptedSession> {
    console.log('[SessionManagement] Creating session for user:', sessionData.userId);

    // Encrypt session data with envelope encryption
    const sessionPayload = JSON.stringify({
      deviceFingerprint: sessionData.deviceFingerprint,
      ipAddress: sessionData.ipAddress,
      userAgent: sessionData.userAgent
    });

    const envelope = await this.encryptionService.encryptWithEnvelope(
      sessionPayload,
      DataClassification.USER_DATA,
      { userId: sessionData.userId, sessionId: sessionData.sessionId }
    );

    const encryptedSession: EncryptedSession = {
      token: JSON.stringify(envelope),
      sessionId: sessionData.sessionId,
      userId: sessionData.userId,
      expiresAt: sessionData.expiresAt,
      createdAt: sessionData.createdAt
    };

    this.sessions.set(sessionData.sessionId, encryptedSession);
    console.log('[SessionManagement] Session created:', sessionData.sessionId);
    
    return encryptedSession;
  }

  /**
   * Validate and decrypt a session token
   * 
   * @param token - Encrypted session token
   * @returns Decrypted session data or null if invalid
   */
  async validateSession(token: string): Promise<SessionData | null> {
    try {
      const envelope: EnvelopeEncryptionResult = JSON.parse(token);
      const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelope);
      const sessionPayload = JSON.parse(decryptionResult.plaintext.toString('utf8'));

      // Find the session to get metadata
      const session = Array.from(this.sessions.values()).find(s => s.token === token);
      if (!session) return null;

      // Check expiration
      if (new Date() > session.expiresAt) {
        console.log('[SessionManagement] Session expired:', session.sessionId);
        return null;
      }

      return {
        sessionId: session.sessionId,
        userId: session.userId,
        deviceFingerprint: sessionPayload.deviceFingerprint,
        ipAddress: sessionPayload.ipAddress,
        userAgent: sessionPayload.userAgent,
        expiresAt: session.expiresAt,
        createdAt: session.createdAt
      };
    } catch (error) {
      console.error('[SessionManagement] Session validation failed:', error);
      return null;
    }
  }

  /**
   * Revoke a session
   */
  async revokeSession(sessionId: string): Promise<boolean> {
    return this.sessions.delete(sessionId);
  }
}

// ============================================================================
// Use Case 4: File Upload Security
// ============================================================================

/**
 * Service for secure file upload with encryption
 */
class FileUploadService {
  private readonly encryptionService: EncryptionService;
  private readonly files: Map<string, FileUploadMetadata> = new Map();

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Encrypt and store an uploaded file
   * 
   * Security decisions:
   * - File content is encrypted before storage
   * - File name is kept in plaintext for display
   * - Encryption metadata is stored for audit purposes
   * 
   * @param userId - User uploading the file
   * @param fileName - Original file name
   * @param mimeType - File MIME type
   * @param content - File content as Buffer
   * @returns File upload metadata
   */
  async uploadFile(
    userId: string,
    fileName: string,
    mimeType: string,
    content: BufferShim
  ): Promise<FileUploadMetadata> {
    console.log('[FileUpload] Encrypting file:', fileName);

    // Encrypt file content using envelope encryption
    // Envelope encryption is ideal for large data as it:
    // 1. Generates a unique DEK for each file
    // 2. Only requires one KMS call to wrap the DEK
    // 3. Allows efficient decryption without repeated KMS calls
    const envelope = await this.encryptionService.encryptWithEnvelope(
      content,
      DataClassification.USER_DATA,
      { userId, fileName, mimeType }
    );

    const fileMetadata: FileUploadMetadata = {
      fileId: `file_${Date.now()}`,
      userId,
      fileName,
      mimeType,
      size: content.length,
      encryptedContent: JSON.stringify(envelope),
      encryptionMetadata: {
        keyResourceId: envelope.kekResourceId,
        encryptedAt: new Date(),
        classification: DataClassification.USER_DATA
      },
      uploadedAt: new Date()
    };

    this.files.set(fileMetadata.fileId, fileMetadata);
    console.log('[FileUpload] File encrypted and stored:', fileMetadata.fileId);

    return fileMetadata;
  }

  /**
   * Retrieve and decrypt a file
   * 
   * @param fileId - File ID to retrieve
   * @returns File content and metadata
   */
  async downloadFile(fileId: string): Promise<{ content: BufferShim; metadata: FileUploadMetadata } | null> {
    const fileMetadata = this.files.get(fileId);
    if (!fileMetadata) return null;

    console.log('[FileUpload] Decrypting file:', fileId);

    const envelope: EnvelopeEncryptionResult = JSON.parse(fileMetadata.encryptedContent);
    const decryptionResult = await this.encryptionService.decryptWithEnvelope(envelope);

    return {
      content: decryptionResult.plaintext,
      metadata: fileMetadata
    };
  }
}

// ============================================================================
// Use Case 5: Secure Audit Logging
// ============================================================================

/**
 * Service for secure audit logging with encrypted sensitive data
 */
class SecureAuditLoggingService {
  private readonly encryptionService: EncryptionService;
  private readonly logs: SecureAuditLog[] = [];

  constructor(encryptionService: EncryptionService) {
    this.encryptionService = encryptionService;
  }

  /**
   * Create a secure audit log entry
   * 
   * Security decisions:
   * - Action and timestamp are plaintext for efficient querying
   * - Sensitive details are encrypted to prevent data leakage
   * - IP address may be encrypted based on privacy requirements
   * 
   * @param action - Action being logged
   * @param details - Sensitive details to encrypt
   * @param context - Additional context
   * @returns Created audit log entry
   */
  async logAudit(
    action: string,
    details: Record<string, unknown>,
    context: {
      userId?: string;
      ipAddress?: string;
      userAgent?: string;
      requestId: string;
      level?: 'info' | 'warn' | 'error' | 'security';
    }
  ): Promise<SecureAuditLog> {
    // Encrypt sensitive details
    const detailsJson = JSON.stringify(details);
    const encryptionResult = await this.encryptionService.encrypt(
      detailsJson,
      DataClassification.GENERAL,
      undefined,
      { action, requestId: context.requestId }
    );

    const logEntry: SecureAuditLog = {
      id: `log_${Date.now()}`,
      timestamp: new Date(),
      level: context.level || 'info',
      action,
      userId: context.userId,
      encryptedDetails: encryptionResult.ciphertext,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId
    };

    this.logs.push(logEntry);
    console.log(`[AuditLog] Logged: ${action} (${logEntry.id})`);

    return logEntry;
  }

  /**
   * Retrieve and decrypt audit log details
   * 
   * @param logEntry - Audit log entry
   * @returns Decrypted details
   */
  async getDecryptedDetails(logEntry: SecureAuditLog): Promise<Record<string, unknown>> {
    const decryptionResult = await this.encryptionService.decrypt(
      logEntry.encryptedDetails,
      DataClassification.GENERAL
    );
    return JSON.parse(decryptionResult.plaintext.toString('utf8'));
  }

  /**
   * Get all logs for a user
   */
  getLogsForUser(userId: string): SecureAuditLog[] {
    return this.logs.filter(log => log.userId === userId);
  }

  /**
   * Get all logs for an action
   */
  getLogsForAction(action: string): SecureAuditLog[] {
    return this.logs.filter(log => log.action === action);
  }
}

// ============================================================================
// Example Usage
// ============================================================================

/**
 * Example demonstrating all common use case scenarios
 */
async function runCommonUseCasesExample(): Promise<void> {
  console.log('='.repeat(80));
  console.log('Casper - Common Use Case Scenarios');
  console.log('='.repeat(80));

  // Initialize encryption service
  const encryptionService = new EncryptionService('development');
  await encryptionService.initialize();

  // ========================================================================
  // Use Case 1: User Registration
  // ========================================================================
  console.log('\n--- Use Case 1: User Registration Flow ---');

  const registrationService = new UserRegistrationService(encryptionService);

  const registrationData: RegistrationData = {
    email: 'newuser@example.com',
    password: 'SecureP@ssw0rd123!',
    firstName: 'Alice',
    lastName: 'Johnson',
    phone: '+1-555-0789',
    dateOfBirth: '1992-08-20',
    marketingConsent: true
  };

  console.log('Registering user:', registrationData.email);
  const registeredUser = await registrationService.registerUser(registrationData);

  console.log('Registered User ID:', registeredUser.id);
  console.log('Email (unencrypted):', registeredUser.email);
  console.log('Password encrypted:', !!registeredUser.encryptedPassword);
  console.log('Personal info encrypted:', !!registeredUser.encryptedPersonalInfo);
  console.log('Phone encrypted:', !!registeredUser.encryptedPhone);

  // Verify password
  const passwordValid = await registrationService.verifyPassword(registeredUser, 'SecureP@ssw0rd123!');
  const passwordInvalid = await registrationService.verifyPassword(registeredUser, 'WrongPassword');
  console.log('Password verification (correct):', passwordValid);
  console.log('Password verification (wrong):', passwordInvalid);

  // ========================================================================
  // Use Case 2: Payment Processing
  // ========================================================================
  console.log('\n--- Use Case 2: Payment Processing (PCI-DSS) ---');

  const paymentService = new PaymentProcessingService(encryptionService);

  const paymentData: PaymentData = {
    orderId: 'ord_001',
    userId: registeredUser.id,
    cardNumber: '4111111111111111',
    cardHolder: 'Alice Johnson',
    expiryMonth: '12',
    expiryYear: '2025',
    cvv: '123',
    amount: 149.99,
    currency: 'USD'
  };

  console.log('Processing payment for order:', paymentData.orderId);
  const processedPayment = await paymentService.processPayment(paymentData);

  console.log('Transaction ID:', processedPayment.transactionId);
  console.log('Card Last Four:', processedPayment.cardLastFour);
  console.log('Amount:', processedPayment.amount, processedPayment.currency);
  console.log('Status:', processedPayment.status);
  console.log('Card data encrypted:', !!processedPayment.encryptedCardData);

  // Retrieve card data for refund
  const cardData = await paymentService.retrieveCardData(processedPayment);
  console.log('Retrieved card number:', cardData.cardNumber);

  // ========================================================================
  // Use Case 3: Session Management
  // ========================================================================
  console.log('\n--- Use Case 3: Session Management ---');

  const sessionService = new SessionManagementService(encryptionService);

  const sessionData: SessionData = {
    sessionId: `sess_${Date.now()}`,
    userId: registeredUser.id,
    deviceFingerprint: 'fp_abc123xyz',
    ipAddress: '192.168.1.100',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    createdAt: new Date()
  };

  console.log('Creating session for user:', sessionData.userId);
  const encryptedSession = await sessionService.createSession(sessionData);

  console.log('Session ID:', encryptedSession.sessionId);
  console.log('Token length:', encryptedSession.token.length);
  console.log('Expires at:', encryptedSession.expiresAt.toISOString());

  // Validate session
  const validatedSession = await sessionService.validateSession(encryptedSession.token);
  console.log('Session validated:', !!validatedSession);
  console.log('User ID from session:', validatedSession?.userId);
  console.log('IP address from session:', validatedSession?.ipAddress);

  // ========================================================================
  // Use Case 4: File Upload Security
  // ========================================================================
  console.log('\n--- Use Case 4: File Upload Security ---');

  const fileUploadService = new FileUploadService(encryptionService);

  // Simulate file content
  const fileContent = Buffer.from('This is the content of a sensitive document.');
  const fileMetadata = await fileUploadService.uploadFile(
    registeredUser.id,
    'tax-document-2024.pdf',
    'application/pdf',
    fileContent
  );

  console.log('File ID:', fileMetadata.fileId);
  console.log('File name:', fileMetadata.fileName);
  console.log('File size:', fileMetadata.size, 'bytes');
  console.log('Encrypted at:', fileMetadata.encryptionMetadata.encryptedAt.toISOString());
  console.log('KEK Resource ID:', fileMetadata.encryptionMetadata.keyResourceId);

  // Download and decrypt
  const downloadedFile = await fileUploadService.downloadFile(fileMetadata.fileId);
  if (downloadedFile) {
    console.log('Downloaded file content:', downloadedFile.content.toString('utf8'));
    console.log('Content matches original:', downloadedFile.content.equals(fileContent));
  }

  // ========================================================================
  // Use Case 5: Secure Audit Logging
  // ========================================================================
  console.log('\n--- Use Case 5: Secure Audit Logging ---');

  const auditService = new SecureAuditLoggingService(encryptionService);

  // Log various actions
  await auditService.logAudit(
    'user.login',
    { userId: registeredUser.id, loginMethod: 'password', mfaUsed: false },
    {
      userId: registeredUser.id,
      ipAddress: '192.168.1.100',
      requestId: 'req_001'
    }
  );

  await auditService.logAudit(
    'payment.process',
    { 
      transactionId: processedPayment.transactionId,
      amount: processedPayment.amount,
      cardLastFour: processedPayment.cardLastFour
    },
    {
      userId: registeredUser.id,
      requestId: 'req_002',
      level: 'info'
    }
  );

  await auditService.logAudit(
    'security.failed_login',
    { 
      attemptedEmail: 'admin@example.com',
      reason: 'invalid_password',
      attemptCount: 3
    },
    {
      ipAddress: '10.0.0.1',
      requestId: 'req_003',
      level: 'security'
    }
  );

  // Retrieve logs
  const userLogs = auditService.getLogsForUser(registeredUser.id);
  console.log('Logs for user:', userLogs.length);

  // Decrypt details from first log
  if (userLogs.length > 0) {
    const decryptedDetails = await auditService.getDecryptedDetails(userLogs[0]);
    console.log('Decrypted login log details:', decryptedDetails);
  }

  const securityLogs = auditService.getLogsForAction('security.failed_login');
  console.log('Security logs:', securityLogs.length);

  console.log('\n--- All Use Cases Complete ---');
}

// Run the example if executed directly
void runCommonUseCasesExample().catch(console.error);

export {
  UserRegistrationService,
  PaymentProcessingService,
  SessionManagementService,
  FileUploadService,
  SecureAuditLoggingService,
  RegistrationData,
  RegisteredUser,
  PaymentData,
  ProcessedPayment,
  SessionData,
  EncryptedSession,
  FileUploadMetadata,
  SecureAuditLog,
  runCommonUseCasesExample
};
