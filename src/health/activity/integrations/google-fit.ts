/**
 * Casper Health Module - Google Fit Integration
 * 
 * Integration with Google Fit API for activity data.
 * 
 * @module @casper/health/activity/integrations/google-fit
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivityDataType,
  ExerciseSession,
  SleepSession,
  ExerciseType,
  HealthError,
  HealthErrorType
} from '../../types';
import {
  BaseActivityIntegration,
  IntegrationConfig,
  OAuthTokens,
  AuthUrlOptions,
  TokenExchangeOptions,
  DataFetchOptions,
  ActivityDataResponse
} from './base';

/**
 * Google Fit data source names
 */
const GOOGLE_FIT_DATA_SOURCES: Partial<Record<ActivityDataType, string>> = {
  [ActivityDataType.STEPS]: 'com.google.step_count.delta',
  [ActivityDataType.DISTANCE]: 'com.google.distance.delta',
  [ActivityDataType.CALORIES_BURNED]: 'com.google.calories.expended',
  [ActivityDataType.ACTIVE_MINUTES]: 'com.google.active_minutes',
  [ActivityDataType.HEART_RATE]: 'com.google.heart_rate.bpm',
  [ActivityDataType.HRV]: 'com.google.heart_rate.summary',
  [ActivityDataType.BLOOD_OXYGEN]: 'com.google.oxygen_saturation',
  [ActivityDataType.BODY_TEMPERATURE]: 'com.google.body.temperature',
  [ActivityDataType.RESPIRATORY_RATE]: 'com.google.respiratory_rate',
  [ActivityDataType.BLOOD_GLUCOSE]: 'com.google.blood_glucose',
  [ActivityDataType.WEIGHT]: 'com.google.weight',
  [ActivityDataType.BMI]: 'com.google.body.mass.index',
  [ActivityDataType.BODY_FAT]: 'com.google.body.fat.percentage',
  [ActivityDataType.WATER_INTAKE]: 'com.google.water',
  [ActivityDataType.SLEEP]: 'com.google.sleep.segment',
  [ActivityDataType.EXERCISE]: 'com.google.activity.segment',
  [ActivityDataType.WORKOUT]: 'com.google.activity.segment',
  [ActivityDataType.MINDFULNESS]: 'com.google.mindfulness',
  [ActivityDataType.STAND_HOURS]: 'com.google.stand_minutes',
  [ActivityDataType.BLOOD_PRESSURE]: 'com.google.blood_pressure'
};

/**
 * Google Fit activity type mapping
 */
const GOOGLE_FIT_ACTIVITY_MAP: Record<number, ExerciseType> = {
  8: ExerciseType.RUNNING,
  9: ExerciseType.WALKING,
  2: ExerciseType.CYCLING,
  19: ExerciseType.SWIMMING,
  20: ExerciseType.WALKING,
  34: ExerciseType.STRENGTH_TRAINING,
  42: ExerciseType.YOGA,
  52: ExerciseType.HIIT,
  58: ExerciseType.PILATES,
  28: ExerciseType.DANCING,
  15: ExerciseType.HIKING,
  30: ExerciseType.ROWING,
  23: ExerciseType.ELLIPTICAL,
  17: ExerciseType.STAIR_CLIMBING,
  63: ExerciseType.BOXING,
  47: ExerciseType.MARTIAL_ARTS,
  44: ExerciseType.TENNIS,
  3: ExerciseType.BASKETBALL,
  36: ExerciseType.SOCCER,
  35: ExerciseType.GOLF,
  0: ExerciseType.OTHER
};

/**
 * Google Fit integration implementation
 */
export class GoogleFitIntegration extends BaseActivityIntegration {
  /** Source provider */
  readonly source = ActivitySource.GOOGLE_FIT;
  
  /** Google Fit API base URL */
  private readonly API_BASE_URL = 'https://www.googleapis.com/fitness/v1';
  
  /**
   * Constructor
   * @param config - Integration configuration
   * @param logger - Optional logger function
   */
  constructor(config: IntegrationConfig, logger?: (message: string, context?: Record<string, unknown>) => void) {
    super(config, logger);
  }
  
  /**
   * Get the OAuth authorization URL
   */
  getAuthorizationUrl(options: AuthUrlOptions): string {
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      response_type: 'code',
      scope: options.scopes.join(' '),
      state: options.state,
      access_type: 'offline',
      prompt: 'consent'
    });
    
    if (options.additionalParams) {
      for (const [key, value] of Object.entries(options.additionalParams)) {
        params.append(key, value);
      }
    }
    
    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }
  
  /**
   * Exchange authorization code for tokens
   */
  async exchangeToken(options: TokenExchangeOptions): Promise<OAuthTokens> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: options.code,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.redirectUri,
        grant_type: 'authorization_code'
      })
    });
    
    if (!response.ok) {
      throw new HealthError(
        'Token exchange failed',
        HealthErrorType.AUTH_ERROR,
        undefined,
        { source: this.source, status: response.status }
      );
    }
    
    const data = await response.json() as Record<string, unknown>;
    
    return {
      accessToken: data.access_token as string,
      refreshToken: data.refresh_token as string,
      tokenType: data.token_type as string,
      expiresAt: new Date(Date.now() + (data.expires_in as number) * 1000),
      scopes: (data.scope as string)?.split(' ') || []
    };
  }
  
  /**
   * Refresh access token
   */
  async refreshToken(refreshToken: string): Promise<OAuthTokens> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        refresh_token: refreshToken,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        grant_type: 'refresh_token'
      })
    });
    
    if (!response.ok) {
      throw new HealthError(
        'Token refresh failed',
        HealthErrorType.AUTH_ERROR,
        undefined,
        { source: this.source, status: response.status }
      );
    }
    
    const data = await response.json() as Record<string, unknown>;
    
    return {
      accessToken: data.access_token as string,
      refreshToken: refreshToken,
      tokenType: data.token_type as string,
      expiresAt: new Date(Date.now() + (data.expires_in as number) * 1000),
      scopes: (data.scope as string)?.split(' ') || []
    };
  }
  
  /**
   * Revoke access token
   */
  async revokeToken(accessToken: string): Promise<void> {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${accessToken}`, {
      method: 'POST'
    });
  }
  
  /**
   * Fetch activity data
   */
  async fetchActivityData(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataResponse> {
    const [dataPoints, exerciseSessions, sleepSessions] = await Promise.all([
      this.fetchDataPoints(userId, tokens, options),
      this.fetchExerciseSessions(userId, tokens, options),
      this.fetchSleepSessions(userId, tokens, options)
    ]);
    
    return {
      dataPoints,
      exerciseSessions,
      sleepSessions,
      hasMore: false
    };
  }
  
  /**
   * Fetch data points from Google Fit
   */
  async fetchDataPoints(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataPoint[]> {
    const dataPoints: ActivityDataPoint[] = [];
    
    // Fetch step count
    const stepsData = await this.fetchDataset(
      tokens,
      GOOGLE_FIT_DATA_SOURCES[ActivityDataType.STEPS]!,
      options
    );
    
    for (const point of stepsData) {
      const pointValue = point.value as Array<Record<string, unknown>>;
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.STEPS,
        value: pointValue[0]?.intVal as number || 0,
        unit: 'count',
        source: this.source,
        timestamp: new Date(Number(point.startTimeNanos) / 1000000),
        endTimestamp: new Date(Number(point.endTimeNanos) / 1000000),
        synced: false,
        createdAt: new Date()
      });
    }
    
    // Fetch heart rate
    const hrData = await this.fetchDataset(
      tokens,
      GOOGLE_FIT_DATA_SOURCES[ActivityDataType.HEART_RATE]!,
      options
    );
    
    for (const point of hrData) {
      const pointValue = point.value as Array<Record<string, unknown>>;
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.HEART_RATE,
        value: pointValue[0]?.fpVal as number || 0,
        unit: 'bpm',
        source: this.source,
        timestamp: new Date(Number(point.startTimeNanos) / 1000000),
        synced: false,
        createdAt: new Date()
      });
    }
    
    return dataPoints;
  }
  
  /**
   * Fetch exercise sessions
   */
  async fetchExerciseSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ExerciseSession[]> {
    const sessions = await this.fetchSessions(tokens, options);
    const exerciseSessions: ExerciseSession[] = [];
    
    for (const session of sessions) {
      const activityType = (session.activityType as number) || 0;
      const exerciseType = GOOGLE_FIT_ACTIVITY_MAP[activityType] || ExerciseType.OTHER;
      
      const startTimeMs = session.startTimeMillis as number;
      const endTimeMs = session.endTimeMillis as number;
      
      exerciseSessions.push({
        id: this.generateId(),
        userId,
        exerciseType,
        durationSeconds: Math.round((endTimeMs - startTimeMs) / 1000),
        source: this.source,
        startTime: new Date(startTimeMs),
        endTime: new Date(endTimeMs),
        metadata: session as Record<string, unknown>,
        createdAt: new Date()
      });
    }
    
    return exerciseSessions;
  }
  
  /**
   * Fetch sleep sessions
   */
  async fetchSleepSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<SleepSession[]> {
    const sleepData = await this.fetchDataset(
      tokens,
      GOOGLE_FIT_DATA_SOURCES[ActivityDataType.SLEEP]!,
      options
    );
    
    const sleepSessions: SleepSession[] = [];
    let totalSleepSeconds = 0;
    let awakeSeconds = 0;
    let lightSleepSeconds = 0;
    let deepSleepSeconds = 0;
    let remSleepSeconds = 0;
    let startTime: Date | null = null;
    let endTime: Date | null = null;
    
    for (const point of sleepData) {
      const start = new Date(Number(point.startTimeNanos) / 1000000);
      const end = new Date(Number(point.endTimeNanos) / 1000000);
      const duration = (end.getTime() - start.getTime()) / 1000;
      
      if (!startTime || start < startTime) startTime = start;
      if (!endTime || end > endTime) endTime = end;
      
      // Google Fit sleep values: 0=awake, 1=light, 2=deep, 3=REM, 4=awake
      const pointValue = point.value as Array<Record<string, unknown>>;
      const sleepValue = pointValue[0]?.intVal as number || 0;
      
      switch (sleepValue) {
        case 1: // light
          lightSleepSeconds += duration;
          totalSleepSeconds += duration;
          break;
        case 2: // deep
          deepSleepSeconds += duration;
          totalSleepSeconds += duration;
          break;
        case 3: // REM
          remSleepSeconds += duration;
          totalSleepSeconds += duration;
          break;
        default: // awake
          awakeSeconds += duration;
          break;
      }
    }
    
    if (startTime && endTime && totalSleepSeconds > 0) {
      const totalDuration = (endTime.getTime() - startTime.getTime()) / 1000;
      const efficiency = (totalSleepSeconds / totalDuration) * 100;
      
      sleepSessions.push({
        id: this.generateId(),
        userId,
        startTime,
        endTime,
        totalSleepSeconds: Math.round(totalSleepSeconds),
        awakeSeconds: Math.round(awakeSeconds),
        lightSleepSeconds: Math.round(lightSleepSeconds),
        deepSleepSeconds: Math.round(deepSleepSeconds),
        remSleepSeconds: Math.round(remSleepSeconds),
        efficiency: Math.round(efficiency * 100) / 100,
        source: this.source,
        createdAt: new Date()
      });
    }
    
    return sleepSessions;
  }
  
  /**
   * Get user profile
   */
  async getUserProfile(tokens: OAuthTokens): Promise<Record<string, unknown>> {
    const response = await this.makeAuthenticatedRequest<{
      profile: Record<string, unknown>;
    }>(
      `${this.API_BASE_URL}/users/me`,
      tokens
    );
    
    return response.profile || {};
  }
  
  /**
   * Get required scopes
   */
  getRequiredScopes(dataTypes: string[]): string[] {
    const baseScopes = [
      'https://www.googleapis.com/auth/fitness.activity.read',
      'https://www.googleapis.com/auth/fitness.body.read',
      'https://www.googleapis.com/auth/fitness.heart_rate.read'
    ];
    
    if (dataTypes.includes(ActivityDataType.SLEEP)) {
      baseScopes.push('https://www.googleapis.com/auth/fitness.sleep.read');
    }
    
    if (dataTypes.includes(ActivityDataType.BLOOD_OXYGEN)) {
      baseScopes.push('https://www.googleapis.com/auth/fitness.blood_glucose.read');
    }
    
    return [...new Set(baseScopes)];
  }
  
  /**
   * Fetch dataset from Google Fit
   */
  private async fetchDataset(
    tokens: OAuthTokens,
    dataSource: string,
    options: DataFetchOptions
  ): Promise<Array<Record<string, unknown>>> {
    const startTimeNanos = options.startDate.getTime() * 1000000;
    const endTimeNanos = options.endDate.getTime() * 1000000;
    
    const url = `${this.API_BASE_URL}/users/me/datasets/${dataSource}`;
    
    const response = await this.makeAuthenticatedRequest<{
      point: Array<Record<string, unknown>>;
      dataSource: Record<string, unknown>;
    }>(url, tokens, {
      method: 'POST',
      body: JSON.stringify({
        aggregateBy: [{
          dataTypeName: dataSource
        }],
        bucketByTime: {
          durationMillis: String((options.endDate.getTime() - options.startDate.getTime()))
        },
        startTimeMillis: String(startTimeNanos / 1000),
        endTimeMillis: String(endTimeNanos / 1000)
      })
    });
    
    // Extract points from buckets
    const points: Array<Record<string, unknown>> = [];
    const responseData = response as Record<string, unknown>;
    if (responseData.bucket) {
      for (const bucket of responseData.bucket as Array<Record<string, unknown>>) {
        if (bucket.dataset) {
          for (const dataset of bucket.dataset as Array<Record<string, unknown>>) {
            if (dataset.point) {
              points.push(...(dataset.point as Array<Record<string, unknown>>));
            }
          }
        }
      }
    }
    
    return points;
  }
  
  /**
   * Fetch sessions from Google Fit
   */
  private async fetchSessions(
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<Array<Record<string, unknown>>> {
    const startTime = options.startDate.toISOString();
    const endTime = options.endDate.toISOString();
    
    const url = `${this.API_BASE_URL}/users/me/sessions?startTime=${startTime}&endTime=${endTime}`;
    
    const response = await this.makeAuthenticatedRequest<{
      session: Array<Record<string, unknown>>;
    }>(url, tokens);
    
    return response.session || [];
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `gf_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
