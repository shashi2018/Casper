/**
 * Casper Real-Time Processing System - WebSocket Server
 * 
 * WebSocket server implementation for real-time data streaming
 * to connected clients with authentication, channels, and keep-alive.
 * 
 * @module @casper/realtime/websocket-server
 */

import {
  WebSocketClient,
  WebSocketMessage,
  WebSocketMessageType,
  WebSocketStatus,
  WebSocketServerConfig,
  DEFAULT_WEBSOCKET_SERVER_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
/**
 * Generate a unique ID (replaces uuid dependency)
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * WebSocket Server - Manages real-time client connections
 * 
 * Note: This is a TypeScript implementation designed to work with
 * the ws library or similar WebSocket implementations. The actual
 * WebSocket server would be instantiated using the ws package.
 */
export class WebSocketServer {
  private readonly config: WebSocketServerConfig;
  private readonly logger: ServiceLogger;
  private readonly clients: Map<string, WebSocketClient> = new Map();
  private readonly channels: Map<string, Set<string>> = new Map(); // channel -> client IDs
  private isRunning: boolean = false;
  private pingInterval: NodeJS.Timeout | null = null;
  private serverInstance: unknown = null;

  constructor(config?: Partial<WebSocketServerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_WEBSOCKET_SERVER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Start the WebSocket server
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('WebSocket server is already running');
      return;
    }

    this.logger.info('Starting WebSocket server', {
      port: this.config.port,
      host: this.config.host,
      maxConnections: this.config.maxConnections
    });

    // In a real implementation, this would create the ws.Server
    // For now, we simulate the server startup
    this.isRunning = true;

    // Start ping interval for keep-alive
    this.startPingInterval();

    this.logger.info('WebSocket server started', {
      port: this.config.port
    });
  }

  /**
   * Stop the WebSocket server
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.logger.info('Stopping WebSocket server');

    // Close all client connections
    for (const client of this.clients.values()) {
      await client.close(1000, 'Server shutting down');
    }

    this.clients.clear();
    this.channels.clear();

    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }

    this.isRunning = false;
    this.logger.info('WebSocket server stopped');
  }

  /**
   * Handle a new client connection
   * 
   * @param userId - User ID for the connection
   * @param metadata - Optional client metadata
   * @returns WebSocket client instance
   */
  async handleConnection(userId: string, metadata?: Record<string, unknown>): Promise<WebSocketClient> {
    // Check max connections
    if (this.clients.size >= this.config.maxConnections) {
      throw new Error('Maximum connections reached');
    }

    const clientId = generateId();
    const now = new Date();

    const client: WebSocketClient = {
      id: clientId,
      userId,
      status: WebSocketStatus.OPEN,
      connectedAt: now,
      lastActivityAt: now,
      subscribedChannels: [],
      metadata,
      send: async (message: string) => {
        // In real implementation, this would call ws.send()
        this.logger.debug('Sending message to client', { clientId, messageLength: message.length });
      },
      close: async (code?: number, reason?: string) => {
        await this.handleDisconnect(clientId, code, reason);
      }
    };

    this.clients.set(clientId, client);
    this.logger.info('Client connected', { clientId, userId });

    return client;
  }

  /**
   * Handle client disconnection
   * 
   * @param clientId - Client ID
   * @param code - Close code
   * @param reason - Close reason
   */
  async handleDisconnect(clientId: string, code?: number, reason?: string): Promise<void> {
    const client = this.clients.get(clientId);
    if (!client) {
      return;
    }

    this.logger.info('Client disconnected', { clientId, code, reason });

    // Remove from channels
    for (const channel of client.subscribedChannels) {
      this.removeFromChannel(clientId, channel);
    }

    client.status = WebSocketStatus.CLOSED;
    this.clients.delete(clientId);
  }

  /**
   * Subscribe a client to a channel
   * 
   * @param clientId - Client ID
   * @param channel - Channel name
   */
  subscribeToChannel(clientId: string, channel: string): boolean {
    const client = this.clients.get(clientId);
    if (!client) {
      this.logger.warn('Client not found for channel subscription', { clientId });
      return false;
    }

    if (!client.subscribedChannels.includes(channel)) {
      client.subscribedChannels.push(channel);
    }

    if (!this.channels.has(channel)) {
      this.channels.set(channel, new Set());
    }
    this.channels.get(channel)!.add(clientId);

    this.logger.debug('Client subscribed to channel', { clientId, channel });
    return true;
  }

  /**
   * Unsubscribe a client from a channel
   * 
   * @param clientId - Client ID
   * @param channel - Channel name
   */
  unsubscribeFromChannel(clientId: string, channel: string): boolean {
    const client = this.clients.get(clientId);
    if (!client) {
      return false;
    }

    client.subscribedChannels = client.subscribedChannels.filter(c => c !== channel);
    this.removeFromChannel(clientId, channel);

    this.logger.debug('Client unsubscribed from channel', { clientId, channel });
    return true;
  }

  /**
   * Remove client from channel
   */
  private removeFromChannel(clientId: string, channel: string): void {
    const channelClients = this.channels.get(channel);
    if (channelClients) {
      channelClients.delete(clientId);
      if (channelClients.size === 0) {
        this.channels.delete(channel);
      }
    }
  }

  /**
   * Broadcast a message to all clients in a channel
   * 
   * @param message - Message to broadcast
   * @param channel - Target channel (optional, broadcasts to all if not specified)
   */
  async broadcast(message: WebSocketMessage, channel?: string): Promise<number> {
    let targetClients: WebSocketClient[];

    if (channel) {
      const channelClientIds = this.channels.get(channel);
      if (!channelClientIds) {
        this.logger.debug('Channel not found', { channel });
        return 0;
      }
      targetClients = Array.from(channelClientIds)
        .map(id => this.clients.get(id))
        .filter((c): c is WebSocketClient => c !== undefined && c.status === WebSocketStatus.OPEN);
    } else {
      targetClients = Array.from(this.clients.values())
        .filter(c => c.status === WebSocketStatus.OPEN);
    }

    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    for (const client of targetClients) {
      try {
        await client.send(messageStr);
        client.lastActivityAt = new Date();
        sentCount++;
      } catch (error) {
        this.logger.error('Failed to send message to client', {
          clientId: client.id,
          error: (error as Error).message
        });
      }
    }

    return sentCount;
  }

  /**
   * Send a message to a specific client
   * 
   * @param clientId - Client ID
   * @param message - Message to send
   */
  async sendToClient(clientId: string, message: WebSocketMessage): Promise<boolean> {
    const client = this.clients.get(clientId);
    if (!client || client.status !== WebSocketStatus.OPEN) {
      return false;
    }

    try {
      await client.send(JSON.stringify(message));
      client.lastActivityAt = new Date();
      return true;
    } catch (error) {
      this.logger.error('Failed to send message to client', {
        clientId,
        error: (error as Error).message
      });
      return false;
    }
  }

  /**
   * Send a message to a specific user (all their connections)
   * 
   * @param userId - User ID
   * @param message - Message to send
   */
  async sendToUser(userId: string, message: WebSocketMessage): Promise<number> {
    const userClients = Array.from(this.clients.values())
      .filter(c => c.userId === userId && c.status === WebSocketStatus.OPEN);

    const messageStr = JSON.stringify(message);
    let sentCount = 0;

    for (const client of userClients) {
      try {
        await client.send(messageStr);
        client.lastActivityAt = new Date();
        sentCount++;
      } catch (error) {
        this.logger.error('Failed to send message to user client', {
          userId,
          clientId: client.id,
          error: (error as Error).message
        });
      }
    }

    return sentCount;
  }

  /**
   * Start ping interval for keep-alive
   */
  private startPingInterval(): void {
    this.pingInterval = setInterval(async () => {
      const pingMessage: WebSocketMessage = {
        type: WebSocketMessageType.PING,
        payload: { timestamp: new Date().toISOString() },
        timestamp: new Date(),
        id: generateId()
      };

      await this.broadcast(pingMessage);
    }, this.config.pingIntervalMs);
  }

  /**
   * Get connected clients count
   */
  getConnectedClientsCount(): number {
    return Array.from(this.clients.values())
      .filter(c => c.status === WebSocketStatus.OPEN).length;
  }

  /**
   * Get client by ID
   * 
   * @param clientId - Client ID
   */
  getClient(clientId: string): WebSocketClient | undefined {
    return this.clients.get(clientId);
  }

  /**
   * Get all clients for a user
   * 
   * @param userId - User ID
   */
  getUserClients(userId: string): WebSocketClient[] {
    return Array.from(this.clients.values()).filter(c => c.userId === userId);
  }

  /**
   * Get all channels
   */
  getChannels(): string[] {
    return Array.from(this.channels.keys());
  }

  /**
   * Get clients in a channel
   * 
   * @param channel - Channel name
   */
  getChannelClients(channel: string): string[] {
    return Array.from(this.channels.get(channel) || []);
  }

  /**
   * Get server statistics
   */
  getStats(): {
    connectedClients: number;
    activeChannels: number;
    uptime: string;
  } {
    return {
      connectedClients: this.getConnectedClientsCount(),
      activeChannels: this.channels.size,
      uptime: this.isRunning ? 'running' : 'stopped'
    };
  }

  /**
   * Check if server is running
   */
  isServerRunning(): boolean {
    return this.isRunning;
  }
}

/**
 * Factory function to create a WebSocket server
 * 
 * @param config - Server configuration
 * @param logger - Optional logger
 * @returns WebSocket server instance
 */
export function createWebSocketServer(config?: Partial<WebSocketServerConfig>, logger?: ServiceLogger): WebSocketServer {
  return new WebSocketServer(config, logger);
}

export default WebSocketServer;
