/**
 * Firestore Time-Series Data Service
 * Replaces Bigtable for cost optimization ($468/month savings)
 * 
 * This service provides time-series data storage and retrieval using Firestore
 * with optimized data models for efficient queries and cost-effective storage.
 */

import { Firestore, Timestamp, WriteBatch } from '@google-cloud/firestore';

/**
 * Logger interface compatible with project standards
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => console.log(`[FirestoreTimeSeriesService INFO] ${msg}`, meta || ''),
  error: (msg: string, meta?: Record<string, unknown>) => console.error(`[FirestoreTimeSeriesService ERROR] ${msg}`, meta || ''),
  warn: (msg: string, meta?: Record<string, unknown>) => console.warn(`[FirestoreTimeSeriesService WARN] ${msg}`, meta || ''),
  debug: (msg: string, meta?: Record<string, unknown>) => console.debug(`[FirestoreTimeSeriesService DEBUG] ${msg}`, meta || '')
};

export interface TimeSeriesDataPoint {
  timestamp: Date;
  value: number;
  metadata?: Record<string, any>;
}

export interface TimeSeriesQuery {
  userId: string;
  domain: string;
  metric: string;
  startDate: Date;
  endDate: Date;
  aggregation?: 'raw' | 'hourly' | 'daily' | 'weekly' | 'monthly';
}

export interface DailyAggregateData {
  date: string; // YYYY-MM-DD format
  count: number;
  sum: number;
  avg: number;
  min: number;
  max: number;
  values: TimeSeriesDataPoint[];
  hourly?: Record<string, { count: number; sum: number; avg: number }>;
}

export class FirestoreTimeSeriesService {
  private db: Firestore;
  private batchSize = 500; // Firestore batch limit
  private logger: ServiceLogger;

  constructor(firestore: Firestore, logger?: ServiceLogger) {
    this.db = firestore;
    this.logger = logger || defaultLogger;
  }

  /**
   * Write time-series data points to Firestore
   * Data is aggregated by day for efficient storage and querying
   */
  async writeTimeSeriesData(
    userId: string,
    domain: string,
    metric: string,
    dataPoints: TimeSeriesDataPoint[]
  ): Promise<void> {
    try {
      // Group data points by date
      const dailyGroups = this.groupByDate(dataPoints);
      
      // Process each day's data
      for (const [dateStr, dayData] of dailyGroups) {
        await this.writeDailyAggregate(userId, domain, metric, dateStr, dayData);
      }

      this.logger.info('Time-series data written successfully', {
        userId,
        domain,
        metric,
        pointCount: dataPoints.length,
        daysCount: dailyGroups.size
      });
    } catch (error) {
      this.logger.error('Failed to write time-series data', {
        userId,
        domain,
        metric,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Read time-series data from Firestore
   */
  async readTimeSeriesData(query: TimeSeriesQuery): Promise<TimeSeriesDataPoint[]> {
    try {
      const { userId, domain, metric, startDate, endDate, aggregation = 'daily' } = query;
      
      if (aggregation === 'raw') {
        return await this.readRawData(userId, domain, metric, startDate, endDate);
      } else {
        return await this.readAggregatedData(userId, domain, metric, startDate, endDate, aggregation);
      }
    } catch (error) {
      this.logger.error('Failed to read time-series data', {
        query,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Get analytics for a time period
   */
  async getAnalytics(
    userId: string,
    domain: string,
    metric: string,
    startDate: Date,
    endDate: Date
  ): Promise<{
    totalCount: number;
    totalSum: number;
    average: number;
    min: number;
    max: number;
    trend: 'increasing' | 'decreasing' | 'stable';
    dailyAverages: Array<{ date: string; average: number }>;
  }> {
    try {
      const collectionRef = this.db
        .collection(`users/${userId}/time_series/${domain}/${metric}`)
        .where('date', '>=', this.formatDate(startDate))
        .where('date', '<=', this.formatDate(endDate))
        .orderBy('date', 'asc');

      const snapshot = await collectionRef.get();
      
      if (snapshot.empty) {
        return {
          totalCount: 0,
          totalSum: 0,
          average: 0,
          min: 0,
          max: 0,
          trend: 'stable',
          dailyAverages: []
        };
      }

      let totalCount = 0;
      let totalSum = 0;
      let min = Infinity;
      let max = -Infinity;
      const dailyAverages: Array<{ date: string; average: number }> = [];

      snapshot.docs.forEach(doc => {
        const data = doc.data() as DailyAggregateData;
        totalCount += data.count;
        totalSum += data.sum;
        min = Math.min(min, data.min);
        max = Math.max(max, data.max);
        dailyAverages.push({ date: data.date, average: data.avg });
      });

      const average = totalCount > 0 ? totalSum / totalCount : 0;
      const trend = this.calculateTrend(dailyAverages);

      return {
        totalCount,
        totalSum,
        average,
        min: min === Infinity ? 0 : min,
        max: max === -Infinity ? 0 : max,
        trend,
        dailyAverages
      };
    } catch (error) {
      this.logger.error('Failed to get analytics', {
        userId,
        domain,
        metric,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Delete old time-series data for cost optimization
   */
  async archiveOldData(
    userId: string,
    domain: string,
    metric: string,
    cutoffDate: Date
  ): Promise<number> {
    try {
      const collectionRef = this.db
        .collection(`users/${userId}/time_series/${domain}/${metric}`)
        .where('date', '<', this.formatDate(cutoffDate));

      const snapshot = await collectionRef.get();
      
      if (snapshot.empty) {
        return 0;
      }

      // Delete in batches
      const batches: WriteBatch[] = [];
      let currentBatch = this.db.batch();
      let operationCount = 0;
      let batchCount = 0;

      snapshot.docs.forEach(doc => {
        currentBatch.delete(doc.ref);
        operationCount++;

        if (operationCount >= this.batchSize) {
          batches.push(currentBatch);
          currentBatch = this.db.batch();
          operationCount = 0;
          batchCount++;
        }
      });

      if (operationCount > 0) {
        batches.push(currentBatch);
        batchCount++;
      }

      // Execute all batches
      await Promise.all(batches.map(batch => batch.commit()));

      this.logger.info('Archived old time-series data', {
        userId,
        domain,
        metric,
        deletedDocs: snapshot.size,
        batchCount
      });

      return snapshot.size;
    } catch (error) {
      this.logger.error('Failed to archive old data', {
        userId,
        domain,
        metric,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Group data points by date
   */
  private groupByDate(dataPoints: TimeSeriesDataPoint[]): Map<string, TimeSeriesDataPoint[]> {
    const groups = new Map<string, TimeSeriesDataPoint[]>();

    dataPoints.forEach(point => {
      const dateStr = this.formatDate(point.timestamp);
      if (!groups.has(dateStr)) {
        groups.set(dateStr, []);
      }
      groups.get(dateStr)!.push(point);
    });

    return groups;
  }

  /**
   * Write daily aggregate data to Firestore
   */
  private async writeDailyAggregate(
    userId: string,
    domain: string,
    metric: string,
    dateStr: string,
    dataPoints: TimeSeriesDataPoint[]
  ): Promise<void> {
    const docRef = this.db
      .doc(`users/${userId}/time_series/${domain}/${metric}/${dateStr}`);

    // Calculate aggregates
    const values = dataPoints.map(p => p.value);
    const sum = values.reduce((a, b) => a + b, 0);
    const count = values.length;
    const avg = count > 0 ? sum / count : 0;
    const min = Math.min(...values);
    const max = Math.max(...values);

    // Group by hour for detailed analysis
    const hourlyData: Record<string, { count: number; sum: number; avg: number }> = {};
    dataPoints.forEach(point => {
      const hour = point.timestamp.getHours().toString().padStart(2, '0');
      if (!hourlyData[hour]) {
        hourlyData[hour] = { count: 0, sum: 0, avg: 0 };
      }
      hourlyData[hour].count++;
      hourlyData[hour].sum += point.value;
      hourlyData[hour].avg = hourlyData[hour].sum / hourlyData[hour].count;
    });

    const aggregateData: DailyAggregateData = {
      date: dateStr,
      count,
      sum,
      avg,
      min,
      max,
      values: dataPoints,
      hourly: hourlyData
    };

    await docRef.set(aggregateData, { merge: true });
  }

  /**
   * Read raw data points
   */
  private async readRawData(
    userId: string,
    domain: string,
    metric: string,
    startDate: Date,
    endDate: Date
  ): Promise<TimeSeriesDataPoint[]> {
    const collectionRef = this.db
      .collection(`users/${userId}/time_series/${domain}/${metric}`)
      .where('date', '>=', this.formatDate(startDate))
      .where('date', '<=', this.formatDate(endDate))
      .orderBy('date', 'asc');

    const snapshot = await collectionRef.get();
    const dataPoints: TimeSeriesDataPoint[] = [];

    snapshot.docs.forEach(doc => {
      const data = doc.data() as DailyAggregateData;
      dataPoints.push(...data.values);
    });

    return dataPoints.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  /**
   * Read aggregated data
   */
  private async readAggregatedData(
    userId: string,
    domain: string,
    metric: string,
    startDate: Date,
    endDate: Date,
    aggregation: string
  ): Promise<TimeSeriesDataPoint[]> {
    const collectionRef = this.db
      .collection(`users/${userId}/time_series/${domain}/${metric}`)
      .where('date', '>=', this.formatDate(startDate))
      .where('date', '<=', this.formatDate(endDate))
      .orderBy('date', 'asc');

    const snapshot = await collectionRef.get();
    const dataPoints: TimeSeriesDataPoint[] = [];

    snapshot.docs.forEach(doc => {
      const data = doc.data() as DailyAggregateData;
      
      // Create aggregated data point for the day
      dataPoints.push({
        timestamp: new Date(data.date + 'T12:00:00Z'), // Noon UTC
        value: data.avg,
        metadata: {
          count: data.count,
          sum: data.sum,
          min: data.min,
          max: data.max,
          aggregation
        }
      });
    });

    return dataPoints;
  }

  /**
   * Calculate trend from daily averages
   */
  private calculateTrend(dailyAverages: Array<{ date: string; average: number }>): 'increasing' | 'decreasing' | 'stable' {
    if (dailyAverages.length < 2) return 'stable';

    const firstHalf = dailyAverages.slice(0, Math.floor(dailyAverages.length / 2));
    const secondHalf = dailyAverages.slice(Math.floor(dailyAverages.length / 2));

    const firstAvg = firstHalf.reduce((sum, item) => sum + item.average, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, item) => sum + item.average, 0) / secondHalf.length;

    const changePercent = ((secondAvg - firstAvg) / firstAvg) * 100;

    if (changePercent > 5) return 'increasing';
    if (changePercent < -5) return 'decreasing';
    return 'stable';
  }

  /**
   * Format date as YYYY-MM-DD string
   */
  private formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }
}

/**
 * Factory function to create FirestoreTimeSeriesService
 */
export function createFirestoreTimeSeriesService(firestore: Firestore): FirestoreTimeSeriesService {
  return new FirestoreTimeSeriesService(firestore);
}

/**
 * Migration utility for existing Bigtable data
 */
export class BigtableToFirestoreMigration {
  private firestoreService: FirestoreTimeSeriesService;
  private logger: ServiceLogger;

  constructor(firestore: Firestore, logger?: ServiceLogger) {
    this.firestoreService = new FirestoreTimeSeriesService(firestore, logger);
    this.logger = logger || defaultLogger;
  }

  /**
   * Migrate time-series data from Bigtable format to Firestore
   * This would be used during the migration process
   */
  async migrateUserData(
    userId: string,
    bigtableData: Array<{
      rowKey: string;
      data: Record<string, any>;
      timestamp: Date;
    }>
  ): Promise<void> {
    try {
      // Parse Bigtable row keys and group by domain/metric
      const groupedData = new Map<string, TimeSeriesDataPoint[]>();

      bigtableData.forEach(row => {
        // Parse row key format: userId#domain#metric#timestamp
        const [, domain, metric] = row.rowKey.split('#');
        const key = `${domain}#${metric}`;

        if (!groupedData.has(key)) {
          groupedData.set(key, []);
        }

        groupedData.get(key)!.push({
          timestamp: row.timestamp,
          value: row.data.value || 0,
          metadata: row.data.metadata
        });
      });

      // Write each group to Firestore
      for (const [key, dataPoints] of groupedData) {
        const [domain, metric] = key.split('#');
        await this.firestoreService.writeTimeSeriesData(userId, domain, metric, dataPoints);
      }

      this.logger.info('Successfully migrated user data from Bigtable to Firestore', {
        userId,
        groupCount: groupedData.size,
        totalPoints: bigtableData.length
      });
    } catch (error) {
      this.logger.error('Failed to migrate user data', {
        userId,
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }
}