/**
 * Casper Health Module - Fitbit Integration
 * 
 * Integration with Fitbit Web API for activity data.
 * 
 * @module @casper/health/activity/integrations/fitbit
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivityDataType,
  ExerciseSession,
  SleepSession,
  SleepStage,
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
 * Fitbit API base URL
 */
const FITBIT_API_URL = 'https://api.fitbit.com';

/**
 * Fitbit activity type mapping
 */
const FITBIT_ACTIVITY_MAP: Record<string, ExerciseType> = {
  'Run': ExerciseType.RUNNING,
  'Walk': ExerciseType.WALKING,
  'Bike': ExerciseType.CYCLING,
  'Swim': ExerciseType.SWIMMING,
  'Weights': ExerciseType.STRENGTH_TRAINING,
  'Yoga': ExerciseType.YOGA,
  'HIIT': ExerciseType.HIIT,
  'Pilates': ExerciseType.PILATES,
  'Dance': ExerciseType.DANCING,
  'Hike': ExerciseType.HIKING,
  'Rowing': ExerciseType.ROWING,
  'Elliptical': ExerciseType.ELLIPTICAL,
  'Stairs': ExerciseType.STAIR_CLIMBING,
  'Boxing': ExerciseType.BOXING,
  'Martial Arts': ExerciseType.MARTIAL_ARTS,
  'Tennis': ExerciseType.TENNIS,
  'Basketball': ExerciseType.BASKETBALL,
  'Soccer': ExerciseType.SOCCER,
  'Golf': ExerciseType.GOLF,
  'Other': ExerciseType.OTHER
};

/**
 * Fitbit sleep stage mapping
 */
const FITBIT_SLEEP_STAGE_MAP: Record<string, SleepStage> = {
  'wake': SleepStage.AWAKE,
  'light': SleepStage.LIGHT,
  'deep': SleepStage.DEEP,
  'rem': SleepStage.REM,
  'restless': SleepStage.AWAKE,
  'awake': SleepStage.AWAKE,
  'asleep': SleepStage.LIGHT
};

/**
 * Fitbit integration implementation
 */
export class FitbitIntegration extends BaseActivityIntegration {
  /** Source provider */
  readonly source = ActivitySource.FITBIT;
  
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
      expires_in: '604800' // 7 days
    });
    
    return `https://www.fitbit.com/oauth2/authorize?${params.toString()}`;
  }
  
  /**
   * Exchange authorization code for tokens
   */
  async exchangeToken(options: TokenExchangeOptions): Promise<OAuthTokens> {
    const auth = btoa(`${this.config.clientId}:${this.config.clientSecret}`);
    
    const response = await fetch('https://api.fitbit.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        code: options.code,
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
    const auth = btoa(`${this.config.clientId}:${this.config.clientSecret}`);
    
    const response = await fetch('https://api.fitbit.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        refresh_token: refreshToken,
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
      refreshToken: data.refresh_token as string || refreshToken,
      tokenType: data.token_type as string,
      expiresAt: new Date(Date.now() + (data.expires_in as number) * 1000),
      scopes: (data.scope as string)?.split(' ') || []
    };
  }
  
  /**
   * Revoke access token
   */
  async revokeToken(accessToken: string): Promise<void> {
    await this.makeAuthenticatedRequest<void>(
      `${FITBIT_API_URL}/oauth2/revoke`,
      { accessToken, refreshToken: '', tokenType: 'Bearer', expiresAt: new Date(), scopes: [] },
      {
        method: 'POST',
        body: new URLSearchParams({ token: accessToken })
      }
    );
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
   * Fetch data points from Fitbit
   */
  async fetchDataPoints(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataPoint[]> {
    const dataPoints: ActivityDataPoint[] = [];
    const dateStr = options.startDate.toISOString().split('T')[0];
    
    // Fetch daily summary
    const summary = await this.makeAuthenticatedRequest<Record<string, unknown>>(
      `${FITBIT_API_URL}/1/user/-/activities/date/${dateStr}.json`,
      tokens
    );
    
    // Steps
    if (summary.steps) {
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.STEPS,
        value: summary.steps as number,
        unit: 'count',
        source: this.source,
        timestamp: options.startDate,
        synced: false,
        createdAt: new Date()
      });
    }
    
    // Distance
    if (summary.distances) {
      const distances = summary.distances as Array<Record<string, unknown>>;
      const totalDistance = distances.reduce((sum, d) => sum + (d.distance as number || 0), 0);
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.DISTANCE,
        value: totalDistance * 1000, // Convert km to m
        unit: 'm',
        source: this.source,
        timestamp: options.startDate,
        synced: false,
        createdAt: new Date()
      });
    }
    
    // Calories
    if (summary.caloriesOut) {
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.CALORIES_BURNED,
        value: summary.caloriesOut as number,
        unit: 'kcal',
        source: this.source,
        timestamp: options.startDate,
        synced: false,
        createdAt: new Date()
      });
    }
    
    // Very active minutes
    if (summary.veryActiveMinutes) {
      dataPoints.push({
        id: this.generateId(),
        userId,
        dataType: ActivityDataType.ACTIVE_MINUTES,
        value: summary.veryActiveMinutes as number,
        unit: 'minutes',
        source: this.source,
        timestamp: options.startDate,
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
    const startDate = options.startDate.toISOString().split('T')[0];
    const endDate = options.endDate.toISOString().split('T')[0];
    
    const response = await this.makeAuthenticatedRequest<Record<string, unknown>>(
      `${FITBIT_API_URL}/1.2/user/-/activities/list.json?afterDate=${startDate}&sort=asc&limit=100`,
      tokens
    );
    
    const exerciseSessions: ExerciseSession[] = [];
    
    if (response.activities) {
      for (const activity of response.activities as Array<Record<string, unknown>>) {
        const activityType = (activity.activityName as string) || 'Other';
        const exerciseType = FITBIT_ACTIVITY_MAP[activityType] || ExerciseType.OTHER;
        
        const durationMs = (activity.duration as number || 0) * 1000; // Fitbit returns milliseconds
        const startTime = new Date(activity.startTime as string);
        const endTime = new Date(startTime.getTime() + durationMs);
        
        exerciseSessions.push({
          id: this.generateId(),
          userId,
          exerciseType,
          durationSeconds: Math.round(durationMs / 1000),
          caloriesBurned: activity.calories as number,
          avgHeartRate: (activity.averageHeartRate as number) || undefined,
          maxHeartRate: (activity.maxHeartRate as number) || undefined,
          source: this.source,
          startTime,
          endTime,
          metadata: activity as Record<string, unknown>,
          createdAt: new Date()
        });
      }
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
    const startDate = options.startDate.toISOString().split('T')[0];
    const endDate = options.endDate.toISOString().split('T')[0];
    
    const response = await this.makeAuthenticatedRequest<Record<string, unknown>>(
      `${FITBIT_API_URL}/1.2/user/-/sleep/date/${startDate}/${endDate}.json`,
      tokens
    );
    
    const sleepSessions: SleepSession[] = [];
    
    if (response.sleep) {
      for (const sleep of response.sleep as Array<Record<string, unknown>>) {
        const levels = sleep.levels as Record<string, unknown> | undefined;
        const summary = sleep.summary as Record<string, unknown> | undefined;
        
        let totalSleepSeconds = 0;
        let awakeSeconds = 0;
        let lightSleepSeconds = 0;
        let deepSleepSeconds = 0;
        let remSleepSeconds = 0;
        const stages: SleepSession['stages'] = [];
        
        if (levels?.data) {
          const sleepData = levels.data as Array<Record<string, unknown>>;
          for (const entry of sleepData) {
            const stage = FITBIT_SLEEP_STAGE_MAP[entry.level as string] || SleepStage.UNKNOWN;
            const start = new Date(entry.dateTime as string);
            const duration = (entry.seconds as number) || 0;
            const end = new Date(start.getTime() + duration * 1000);
            
            switch (stage) {
              case SleepStage.LIGHT:
                lightSleepSeconds += duration;
                totalSleepSeconds += duration;
                break;
              case SleepStage.DEEP:
                deepSleepSeconds += duration;
                totalSleepSeconds += duration;
                break;
              case SleepStage.REM:
                remSleepSeconds += duration;
                totalSleepSeconds += duration;
                break;
              default:
                awakeSeconds += duration;
                break;
            }
            
            stages.push({
              stage,
              startTime: start,
              endTime: end,
              durationSeconds: duration
            });
          }
        }
        
        const startTime = new Date(sleep.startTime as string);
        const durationMs = sleep.duration as number;
        const endTime = new Date(startTime.getTime() + durationMs);
        const efficiency = (sleep.efficiency as number) || 0;
        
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
          efficiency,
          score: (summary?.efficiency as number) || undefined,
          source: this.source,
          stages: stages.length > 0 ? stages : undefined,
          metadata: sleep as Record<string, unknown>,
          createdAt: new Date()
        });
      }
    }
    
    return sleepSessions;
  }
  
  /**
   * Get user profile
   */
  async getUserProfile(tokens: OAuthTokens): Promise<Record<string, unknown>> {
    return this.makeAuthenticatedRequest<Record<string, unknown>>(
      `${FITBIT_API_URL}/1/user/-/profile.json`,
      tokens
    );
  }
  
  /**
   * Get required scopes
   */
  getRequiredScopes(dataTypes: string[]): string[] {
    const baseScopes = ['activity', 'location', 'heartrate'];
    
    if (dataTypes.includes(ActivityDataType.SLEEP)) {
      baseScopes.push('sleep');
    }
    
    if (dataTypes.includes(ActivityDataType.WEIGHT) || dataTypes.includes(ActivityDataType.BMI)) {
      baseScopes.push('weight');
    }
    
    if (dataTypes.includes(ActivityDataType.WATER_INTAKE)) {
      baseScopes.push('nutrition');
    }
    
    return baseScopes.map(s => s);
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `fb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
