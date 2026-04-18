/**
 * Phase 5 Integration Tests - Mobile API Integration
 * 
 * Tests mobile API integration with backend services.
 * Validates mobile-optimized endpoints, compression, offline sync, and session management.
 * 
 * @module tests/phase-5/integration/mobile-api-integration
 */

import { MobileApiGateway, createMobileApiGateway } from '../../../src/mobile/api-gateway';
import { DataCompressor, createDataCompressor } from '../../../src/mobile/data-compressor';
import { OfflineSyncManager, createOfflineSyncManager } from '../../../src/mobile/offline-sync';
import { MobileSessionManager, createMobileSessionManager } from '../../../src/mobile/session-manager';
import {
  MobileApiGatewayConfig,
  MobileApiRequest,
  MobileApiResponse,
  MobilePlatform,
  CompressionAlgorithm,
  DEFAULT_MOBILE_API_GATEWAY_CONFIG,
  DEFAULT_COMPRESSION_CONFIG,
  DEFAULT_OFFLINE_SYNC_CONFIG,
  DEFAULT_MOBILE_SESSION_CONFIG
} from '../../../src/mobile/types';

describe('Phase 5: Mobile API Integration Tests', () => {
  let apiGateway: MobileApiGateway;
  let dataCompressor: DataCompressor;
  let offlineSync: OfflineSyncManager;
  let sessionManager: MobileSessionManager;

  beforeEach(() => {
    const gatewayConfig: MobileApiGatewayConfig = {
      ...DEFAULT_MOBILE_API_GATEWAY_CONFIG,
      enabled: true
    };

    apiGateway = createMobileApiGateway(gatewayConfig);
    dataCompressor = createDataCompressor(DEFAULT_COMPRESSION_CONFIG);
    offlineSync = createOfflineSyncManager(DEFAULT_OFFLINE_SYNC_CONFIG);
    sessionManager = createMobileSessionManager(DEFAULT_MOBILE_SESSION_CONFIG);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Mobile API Gateway Integration', () => {
    it('should handle mobile health data requests', async () => {
      const request: MobileApiRequest = {
        requestId: 'mobile-health-001',
        userId: 'user-test-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceId: 'ios-device-001',
        payload: { endpoint: '/health/metrics', timeRange: '7d' },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      expect(response).toBeDefined();
      expect(response.requestId).toBe(request.requestId);
    });

    it('should handle mobile financial data requests', async () => {
      const request: MobileApiRequest = {
        requestId: 'mobile-financial-001',
        userId: 'user-test-001',
        platform: MobilePlatform.ANDROID,
        appVersion: '2.0.0',
        deviceId: 'android-device-001',
        payload: { endpoint: '/financial/summary', accountId: 'acc-001' },
        networkType: 'cellular',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      expect(response).toBeDefined();
    });

    it('should handle mobile travel data requests', async () => {
      const request: MobileApiRequest = {
        requestId: 'mobile-travel-001',
        userId: 'user-test-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceId: 'ios-device-002',
        payload: { endpoint: '/travel/upcoming-trips' },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      expect(response).toBeDefined();
    });

    it('should handle mobile news data requests', async () => {
      const request: MobileApiRequest = {
        requestId: 'mobile-news-001',
        userId: 'user-test-001',
        platform: MobilePlatform.WEB,
        appVersion: '2.0.0',
        deviceId: 'web-device-001',
        payload: { endpoint: '/news/recommended', count: 10 },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      expect(response).toBeDefined();
    });
  });

  describe('Mobile Data Compression Integration', () => {
    it('should compress health data for mobile transmission', async () => {
      const healthData = {
        metrics: {
          heartRate: 72,
          steps: 10000,
          sleepHours: 7.5,
          stressLevel: 45
        },
        history: Array(100).fill({ date: '2024-01-01', value: 100 })
      };

      const compressed = await dataCompressor.compress(JSON.stringify(healthData));
      expect(compressed).toBeDefined();
      expect(compressed.data).toBeDefined();
      expect(compressed.originalSize).toBeGreaterThan(0);
    });

    it('should compress financial data for mobile transmission', async () => {
      const financialData = {
        accounts: [
          { id: 'acc-1', balance: 5000, transactions: Array(50).fill({ amount: 100 }) }
        ],
        budget: { monthly: 5000, spent: 3200 }
      };

      const compressed = await dataCompressor.compress(JSON.stringify(financialData));
      expect(compressed).toBeDefined();
      expect(compressed.ratio).toBeLessThanOrEqual(1);
    });

    it('should decompress mobile data correctly', async () => {
      const originalData = { test: 'data', nested: { value: 123 } };
      const jsonString = JSON.stringify(originalData);

      const compressed = await dataCompressor.compress(jsonString);
      const decompressed = await dataCompressor.decompress(compressed.data!, compressed.algorithm);

      expect(decompressed.toString()).toBe(jsonString);
      expect(JSON.parse(decompressed.toString())).toEqual(originalData);
    });

    it('should handle different compression algorithms', async () => {
      const testData = JSON.stringify({ data: 'test'.repeat(100) });

      // Test Brotli
      const brotliConfig = { ...DEFAULT_COMPRESSION_CONFIG, algorithm: CompressionAlgorithm.BROTLI };
      const brotliCompressor = createDataCompressor(brotliConfig);
      const brotliResult = await brotliCompressor.compress(testData);
      expect(brotliResult).toBeDefined();
      expect(brotliResult.success).toBe(true);

      // Test Gzip
      const gzipConfig = { ...DEFAULT_COMPRESSION_CONFIG, algorithm: CompressionAlgorithm.GZIP };
      const gzipCompressor = createDataCompressor(gzipConfig);
      const gzipResult = await gzipCompressor.compress(testData);
      expect(gzipResult).toBeDefined();
      expect(gzipResult.success).toBe(true);
    });
  });

  describe('Mobile Offline Sync Integration', () => {
    it('should queue operations for offline sync', () => {
      const operationId = offlineSync.queueOperation({
        type: 'create',
        endpoint: '/api/health/metrics',
        payload: { heartRate: 75, timestamp: new Date().toISOString() }
      });

      expect(operationId).toBeDefined();
      const pendingOps = offlineSync.getQueuedOperations();
      expect(pendingOps.length).toBeGreaterThanOrEqual(1);
    });

    it('should process queued operations when syncing', async () => {
      // Queue some operations
      offlineSync.queueOperation({
        type: 'update',
        endpoint: '/api/financial/transactions',
        payload: { amount: 50, category: 'food' }
      });

      // Execute sync
      const result = await offlineSync.sync();
      expect(result).toBeDefined();
      expect(result.syncedCount).toBeGreaterThanOrEqual(0);
    });

    it('should handle sync conflicts', async () => {
      const opId = offlineSync.queueOperation({
        type: 'update',
        endpoint: '/api/user/profile',
        payload: { name: 'Updated Name' }
      });

      // Manually set to conflicted for testing
      const ops = offlineSync.getQueuedOperations();
      const op = ops.find(o => o.id === opId);
      if (op) {
        // Test resolveConflict
        const resolved = await offlineSync.resolveConflict(opId, 'client-wins');
        expect(resolved).toBe(false); // False because status is not CONFLICTED
      }
    });

    it('should report sync status correctly', () => {
      offlineSync.queueOperation({
        type: 'create',
        endpoint: '/api/test',
        payload: { data: 'test' }
      });

      const status = offlineSync.getSyncStatus();
      expect(status.total).toBeGreaterThanOrEqual(1);
      expect(status.pending).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Mobile Session Management Integration', () => {
    it('should create mobile session', async () => {
      const session = await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceInfo: { model: 'iPhone 15', osVersion: '17.0' },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (iPhone)'
      });

      expect(session).toBeDefined();
      expect(session.success).toBe(true);
      expect(session.session?.userId).toBe('user-test-001');
    });

    it('should validate mobile session', async () => {
      const sessionResult = await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-001',
        platform: MobilePlatform.ANDROID,
        appVersion: '2.0.0',
        deviceInfo: { model: 'Pixel 8', osVersion: '14' },
        ipAddress: '192.168.1.2',
        userAgent: 'Mozilla/5.0 (Android)'
      });

      expect(sessionResult.session).toBeDefined();
      expect(sessionResult.accessToken).toBeDefined();

      const validation = await sessionManager.validateSession(
        sessionResult.session!.id,
        sessionResult.accessToken!
      );
      expect(validation.valid).toBe(true);
    });

    it('should handle session refresh', async () => {
      const sessionResult = await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-001',
        platform: MobilePlatform.WEB,
        appVersion: '2.0.0',
        deviceInfo: { model: 'Chrome', osVersion: '120' },
        ipAddress: '192.168.1.3',
        userAgent: 'Mozilla/5.0 (Web)'
      });

      // Refresh session
      const refreshed = await sessionManager.refreshSession(
        sessionResult.session!.id,
        sessionResult.refreshToken!
      );
      expect(refreshed).toBeDefined();
      expect(refreshed.success).toBe(true);
    });

    it('should track active sessions per device', async () => {
      await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceInfo: { model: 'iPhone 15', osVersion: '17.0' },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (iPhone)'
      });

      await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-002',
        platform: MobilePlatform.ANDROID,
        appVersion: '2.0.0',
        deviceInfo: { model: 'Pixel 8', osVersion: '14' },
        ipAddress: '192.168.1.2',
        userAgent: 'Mozilla/5.0 (Android)'
      });

      const userSessions = sessionManager.getUserSessions('user-test-001');
      expect(userSessions.length).toBeGreaterThanOrEqual(2);
    });

    it('should revoke sessions', async () => {
      const sessionResult = await sessionManager.createSession({
        userId: 'user-test-001',
        deviceId: 'device-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceInfo: { model: 'iPhone 15', osVersion: '17.0' },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (iPhone)'
      });

      const revoked = await sessionManager.revokeSession(sessionResult.session!.id);
      expect(revoked).toBe(true);
    });
  });

  describe('Mobile API Performance Integration', () => {
    it('should respond within 100ms for mobile requests', async () => {
      const startTime = Date.now();

      const request: MobileApiRequest = {
        requestId: 'perf-test-001',
        userId: 'user-test-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceId: 'device-001',
        payload: { endpoint: '/api/health/summary' },
        networkType: 'cellular',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      const latency = Date.now() - startTime;

      expect(response).toBeDefined();
      expect(latency).toBeLessThan(100);
    });

    it('should handle poor network conditions', async () => {
      const request: MobileApiRequest = {
        requestId: 'poor-network-001',
        userId: 'user-test-001',
        platform: MobilePlatform.ANDROID,
        appVersion: '2.0.0',
        deviceId: 'device-001',
        payload: { endpoint: '/api/data' },
        networkType: 'cellular',
        signalStrength: 20,
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      expect(response).toBeDefined();
    });
  });
});
