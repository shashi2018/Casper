/**
 * Casper Plaid Integration - Balance Service
 * 
 * Handles account balance monitoring, change detection, and alerting.
 * 
 * @module @casper/integrations/plaid/services/balance-service
 */

import { 
  PlaidAccount,
  PlaidBalanceResponse,
  PlaidBalanceSyncResult,
  StoredPlaidToken
} from '../types';
import { PlaidClient } from '../client/plaid-client';
import { PlaidTokenManager } from '../client/token-manager';
import { EncryptionService } from '../../../utils/encryption';
import { DataClassification } from '../../../utils/encryption/types';
import { encryptBalanceData } from '../utils/encryption';
import { getLogger } from '../../../bot/utils/logger';

// Shim for Firestore types
type FirestoreDb = any;

/**
 * Stored balance snapshot
 */
export interface PlaidBalanceSnapshot {
  /** Snapshot ID */
  snapshotId: string;
  /** User ID */
  userId: string;
  /** Item ID */
  itemId: string;
  /** Account ID */
  accountId: string;
  /** Encrypted balance data */
  encryptedBalanceData: string;
  /** Current balance */
  currentBalance: number | null;
  /** Available balance */
  availableBalance: number | null;
  /** Limit */
  limit: number | null;
  /** Currency */
  isoCurrencyCode: string;
  /** Snapshot timestamp */
  snapshotAt: Date;
}

/**
 * Balance change alert
 */
export interface BalanceChangeAlert {
  /** Alert ID */
  alertId: string;
  /** User ID */
  userId: string;
  /** Account ID */
  accountId: string;
  /** Previous balance */
  previousBalance: number | null;
  /** New balance */
  newBalance: number | null;
  /** Change amount */
  changeAmount: number;
  /** Change percentage */
  changePercent: number;
  /** Alert type */
  alertType: 'large_deposit' | 'large_withdrawal' | 'low_balance' | 'threshold_breach';
  /** Alert timestamp */
  createdAt: Date;
  /** Whether alert has been notified */
  notified: boolean;
}

/**
 * Balance threshold configuration
 */
export interface BalanceThresholdConfig {
  /** Low balance threshold */
  lowBalanceThreshold: number;
  /** Large transaction threshold */
  largeTransactionThreshold: number;
  /** Enable alerts */
  enableAlerts: boolean;
}

/**
 * Default threshold configuration
 */
const DEFAULT_THRESHOLD_CONFIG: BalanceThresholdConfig = {
  lowBalanceThreshold: 100,
  largeTransactionThreshold: 1000,
  enableAlerts: true
};

/**
 * Plaid Balance Service
 * 
 * Manages balance monitoring and alerting:
 * - Fetch current balances
 * - Track balance history
 * - Detect balance changes
 * - Generate alerts for significant changes
 */
export class PlaidBalanceService {
  private readonly plaidClient: PlaidClient;
  private readonly tokenManager: PlaidTokenManager;
  private readonly encryptionService: EncryptionService;
  private readonly db: FirestoreDb;
  private readonly logger: ReturnType<typeof getLogger>;
  private readonly snapshotsCollectionName: string;
  private readonly alertsCollectionName: string;
  private readonly thresholdsCollectionName: string;

  /**
   * Create a new balance service
   * 
   * @param plaidClient - Plaid API client
   * @param tokenManager - Token manager
   * @param encryptionService - Encryption service
   * @param db - Firestore database
   * @param options - Collection name options
   */
  constructor(
    plaidClient: PlaidClient,
    tokenManager: PlaidTokenManager,
    encryptionService: EncryptionService,
    db: FirestoreDb,
    options?: {
      snapshotsCollectionName?: string;
      alertsCollectionName?: string;
      thresholdsCollectionName?: string;
    }
  ) {
    this.plaidClient = plaidClient;
    this.tokenManager = tokenManager;
    this.encryptionService = encryptionService;
    this.db = db;
    this.snapshotsCollectionName = options?.snapshotsCollectionName || 'plaid_balance_snapshots';
    this.alertsCollectionName = options?.alertsCollectionName || 'plaid_balance_alerts';
    this.thresholdsCollectionName = options?.thresholdsCollectionName || 'plaid_balance_thresholds';
    this.logger = getLogger();
  }

  /**
   * Fetch and sync balances for an item
   * 
   * @param token - Stored Plaid token
   * @returns Balance sync result
   */
  async syncBalances(token: StoredPlaidToken): Promise<PlaidBalanceSyncResult> {
    this.logger.info('Syncing Plaid balances', {
      userId: token.userId,
      itemId: token.itemId
    });

    try {
      const accessToken = await this.tokenManager.getDecryptedAccessToken(token.itemId);

      const response = await this.plaidClient.executeWithRetry(
        async () => {
          const client = this.plaidClient.getClient();
          if (!client) {
            throw new Error('Plaid client not available');
          }
          return client.accountsBalanceGet({
            access_token: accessToken
          });
        },
        'accountsBalanceGet'
      );

      const accounts = response.data?.accounts || [];
      const changes: PlaidBalanceSyncResult['changes'] = [];

      // Process each account
      for (const account of accounts) {
        // Get previous balance
        const previousSnapshot = await this.getLatestSnapshot(account.account_id);
        const previousBalance = previousSnapshot?.currentBalance ?? null;

        // Store new snapshot
        await this.storeBalanceSnapshot(account, token);

        // Detect changes
        const currentBalance = account.balances?.current ?? null;
        if (previousBalance !== null && currentBalance !== null) {
          const changeAmount = currentBalance - previousBalance;
          const changePercent = previousBalance !== 0 
            ? (changeAmount / Math.abs(previousBalance)) * 100 
            : 0;

          changes.push({
            accountId: account.account_id,
            previousBalance,
            newBalance: currentBalance,
            change: changeAmount,
            changePercent
          });

          // Check for alerts
          await this.checkForAlerts(
            token.userId,
            account,
            previousBalance,
            currentBalance,
            changeAmount
          );
        }
      }

      // Update token sync time
      await this.tokenManager.recordSync(token.itemId);

      this.logger.info('Balances synced successfully', {
        userId: token.userId,
        itemId: token.itemId,
        accountCount: accounts.length,
        changesDetected: changes.length
      });

      return {
        userId: token.userId,
        itemId: token.itemId,
        balances: accounts.map((a: PlaidAccount) => ({
          accountId: a.account_id,
          current: a.balances?.current ?? null,
          available: a.balances?.available ?? null,
          limit: a.balances?.limit ?? null,
          currency: a.balances?.iso_currency_code || 'USD'
        })),
        changes,
        syncedAt: new Date()
      };
    } catch (error) {
      this.logger.error('Failed to sync balances', {
        userId: token.userId,
        itemId: token.itemId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Store a balance snapshot
   * 
   * @param account - Plaid account
   * @param token - Stored Plaid token
   * @returns Stored snapshot
   */
  async storeBalanceSnapshot(
    account: PlaidAccount,
    token: StoredPlaidToken
  ): Promise<PlaidBalanceSnapshot> {
    const balances = account.balances;

    // Encrypt balance data
    const encryptedData = await encryptBalanceData(
      {
        current: balances?.current,
        available: balances?.available,
        limit: balances?.limit,
        currency: balances?.iso_currency_code
      },
      this.encryptionService,
      {
        userId: token.userId,
        itemId: token.itemId,
        accountId: account.account_id,
        purpose: 'plaid_balance_snapshot'
      }
    );

    const snapshot: PlaidBalanceSnapshot = {
      snapshotId: `${account.account_id}_${Date.now()}`,
      userId: token.userId,
      itemId: token.itemId,
      accountId: account.account_id,
      encryptedBalanceData: encryptedData.ciphertext,
      currentBalance: balances?.current ?? null,
      availableBalance: balances?.available ?? null,
      limit: balances?.limit ?? null,
      isoCurrencyCode: balances?.iso_currency_code || 'USD',
      snapshotAt: new Date()
    };

    // Save to Firestore
    const docRef = this.db.collection(this.snapshotsCollectionName).doc(snapshot.snapshotId);
    await docRef.set({
      ...snapshot,
      snapshotAt: snapshot.snapshotAt.toISOString()
    });

    return snapshot;
  }

  /**
   * Get latest balance snapshot for an account
   * 
   * @param accountId - Account ID
   * @returns Latest snapshot or null
   */
  async getLatestSnapshot(accountId: string): Promise<PlaidBalanceSnapshot | null> {
    const snapshot = await this.db.collection(this.snapshotsCollectionName)
      .where('accountId', '==', accountId)
      .orderBy('snapshotAt', 'desc')
      .limit(1)
      .get();

    if (snapshot.empty) {
      return null;
    }

    const doc = snapshot.docs[0];
    const data = doc.data();

    return {
      ...data,
      snapshotAt: new Date(data.snapshotAt)
    };
  }

  /**
   * Get balance history for an account
   * 
   * @param accountId - Account ID
   * @param limit - Number of snapshots to return
   * @returns Array of snapshots
   */
  async getBalanceHistory(accountId: string, limit: number = 30): Promise<PlaidBalanceSnapshot[]> {
    const snapshots = await this.db.collection(this.snapshotsCollectionName)
      .where('accountId', '==', accountId)
      .orderBy('snapshotAt', 'desc')
      .limit(limit)
      .get();

    return snapshots.docs.map((doc: any) => {
      const data = doc.data();
      return {
        ...data,
        snapshotAt: new Date(data.snapshotAt)
      } as PlaidBalanceSnapshot;
    });
  }

  /**
   * Check for balance change alerts
   */
  private async checkForAlerts(
    userId: string,
    account: PlaidAccount,
    previousBalance: number,
    currentBalance: number,
    changeAmount: number
  ): Promise<void> {
    // Get threshold configuration
    const config = await this.getThresholdConfig(userId);
    if (!config.enableAlerts) {
      return;
    }

    const alerts: Partial<BalanceChangeAlert>[] = [];

    // Check for large withdrawal
    if (changeAmount < -config.largeTransactionThreshold) {
      alerts.push({
        alertType: 'large_withdrawal'
      });
    }

    // Check for large deposit
    if (changeAmount > config.largeTransactionThreshold) {
      alerts.push({
        alertType: 'large_deposit'
      });
    }

    // Check for low balance
    if (currentBalance < config.lowBalanceThreshold && currentBalance >= 0) {
      alerts.push({
        alertType: 'low_balance'
      });
    }

    // Create alerts
    for (const alert of alerts) {
      await this.createAlert({
        ...alert,
        alertId: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        accountId: account.account_id,
        previousBalance,
        newBalance: currentBalance,
        changeAmount,
        changePercent: previousBalance !== 0 
          ? (changeAmount / Math.abs(previousBalance)) * 100 
          : 0,
        createdAt: new Date(),
        notified: false
      } as BalanceChangeAlert);
    }
  }

  /**
   * Create a balance alert
   */
  async createAlert(alert: BalanceChangeAlert): Promise<void> {
    const docRef = this.db.collection(this.alertsCollectionName).doc(alert.alertId);
    await docRef.set({
      ...alert,
      createdAt: alert.createdAt.toISOString()
    });

    this.logger.info('Balance alert created', {
      alertId: alert.alertId,
      alertType: alert.alertType,
      accountId: alert.accountId
    });
  }

  /**
   * Get pending alerts for a user
   * 
   * @param userId - User ID
   * @returns Array of pending alerts
   */
  async getPendingAlerts(userId: string): Promise<BalanceChangeAlert[]> {
    const alerts = await this.db.collection(this.alertsCollectionName)
      .where('userId', '==', userId)
      .where('notified', '==', false)
      .orderBy('createdAt', 'desc')
      .get();

    return alerts.docs.map((doc: any) => {
      const data = doc.data();
      return {
        ...data,
        createdAt: new Date(data.createdAt)
      } as BalanceChangeAlert;
    });
  }

  /**
   * Mark alert as notified
   * 
   * @param alertId - Alert ID
   */
  async markAlertNotified(alertId: string): Promise<void> {
    const docRef = this.db.collection(this.alertsCollectionName).doc(alertId);
    await docRef.update({ notified: true });
  }

  /**
   * Get threshold configuration for a user
   * 
   * @param userId - User ID
   * @returns Threshold configuration
   */
  async getThresholdConfig(userId: string): Promise<BalanceThresholdConfig> {
    const docRef = this.db.collection(this.thresholdsCollectionName).doc(userId);
    const doc = await docRef.get();

    if (!doc.exists) {
      return DEFAULT_THRESHOLD_CONFIG;
    }

    return doc.data() as BalanceThresholdConfig;
  }

  /**
   * Update threshold configuration for a user
   * 
   * @param userId - User ID
   * @param config - Threshold configuration
   */
  async updateThresholdConfig(
    userId: string,
    config: Partial<BalanceThresholdConfig>
  ): Promise<void> {
    const docRef = this.db.collection(this.thresholdsCollectionName).doc(userId);
    await docRef.set(config, { merge: true });
  }

  /**
   * Get current balance for an account
   * 
   * @param accountId - Account ID
   * @returns Current balance info
   */
  async getCurrentBalance(accountId: string): Promise<{
    current: number | null;
    available: number | null;
    limit: number | null;
    currency: string;
    updatedAt: Date | null;
  } | null> {
    const snapshot = await this.getLatestSnapshot(accountId);

    if (!snapshot) {
      return null;
    }

    return {
      current: snapshot.currentBalance,
      available: snapshot.availableBalance,
      limit: snapshot.limit,
      currency: snapshot.isoCurrencyCode,
      updatedAt: snapshot.snapshotAt
    };
  }
}
