/**
 * Casper Telegram Bot - Type Definitions
 * 
 * TypeScript interfaces and types for the Telegram bot framework.
 * 
 * @module @casper/bot/types
 */

/**
 * Telegram User object
 */
export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

/**
 * Telegram Chat object
 */
export interface TelegramChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

/**
 * Telegram Message object
 */
export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
  entities?: MessageEntity[];
  reply_to_message?: TelegramMessage;
}

/**
 * Message entity for parsing commands and mentions
 */
export interface MessageEntity {
  type: string;
  offset: number;
  length: number;
  url?: string;
  user?: TelegramUser;
  language?: string;
  custom_emoji_id?: string;
}

/**
 * Inline keyboard markup
 */
export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

/**
 * Inline keyboard button
 */
export interface InlineKeyboardButton {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: { url: string };
  login_url?: { url: string; forward_text?: string };
  switch_inline_query?: string;
  switch_inline_query_current_chat?: string;
  callback_game?: Record<string, unknown>;
  pay?: boolean;
}

/**
 * Telegram update structure for webhook handling
 */
export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  channel_post?: TelegramMessage;
  edited_channel_post?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

/**
 * Callback query from inline keyboard
 */
export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  inline_message_id?: string;
  chat_instance: string;
  data?: string;
  game_short_name?: string;
}

/**
 * Parsed command structure
 */
export interface ParsedCommand {
  /** Command name without slash */
  command: string;
  /** Command arguments */
  args: string[];
  /** Raw message text */
  rawText: string;
  /** Whether this is a valid command */
  isValid: boolean;
}

/**
 * Command handler function type
 */
export type CommandHandler = (context: CommandContext) => Promise<void>;

/**
 * Command context passed to handlers
 */
export interface CommandContext {
  /** Original message */
  message: TelegramMessage;
  /** Parsed command */
  command: ParsedCommand;
  /** User who sent the message */
  user: TelegramUser;
  /** Chat where message was sent */
  chat: TelegramChat;
  /** Session data for this user */
  session: UserSession;
  /** Send a text response */
  reply: (text: string, options?: ReplyOptions) => Promise<void>;
  /** Send a message with inline keyboard */
  replyWithKeyboard: (text: string, keyboard: InlineKeyboardMarkup, options?: ReplyOptions) => Promise<void>;
  /** Edit the original message */
  editMessage: (text: string, options?: EditMessageOptions) => Promise<void>;
  /** Delete the original message */
  deleteMessage: () => Promise<void>;
}

/**
 * Reply options for sending messages
 */
export interface ReplyOptions {
  parse_mode?: 'Markdown' | 'HTML';
  disable_web_page_preview?: boolean;
  disable_notification?: boolean;
  reply_to_message_id?: number;
}

/**
 * Edit message options
 */
export interface EditMessageOptions {
  parse_mode?: 'Markdown' | 'HTML';
  disable_web_page_preview?: boolean;
  reply_markup?: InlineKeyboardMarkup;
}

/**
 * User session data structure
 */
export interface UserSession {
  /** User ID */
  userId: string;
  /** Session creation timestamp */
  createdAt: Date;
  /** Last activity timestamp */
  lastActivity: Date;
  /** Current conversation state */
  currentState: string;
  /** Session-specific data store */
  data: Record<string, unknown>;
  /** Conversation history */
  history: SessionHistoryEntry[];
}

/**
 * Session history entry
 */
export interface SessionHistoryEntry {
  /** Entry timestamp */
  timestamp: Date;
  /** Entry type */
  type: 'command' | 'message' | 'callback' | 'system';
  /** Entry content */
  content: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  /** Maximum requests per window */
  maxRequests: number;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Message to return when rate limited */
  message?: string;
  /** Status code to return */
  statusCode?: number;
  /** Whether to trust X-Forwarded-For header */
  trustProxy?: boolean;
  /** Whether to skip rate limiting for certain requests */
  skip?: (req: any) => boolean;
}

/**
 * User-based rate limit configuration
 */
export interface UserRateLimitConfig {
  /** Default rate limit for regular users */
  default: RateLimitConfig;
  /** Rate limit for admin users (can be higher or unlimited) */
  admin: RateLimitConfig;
  /** Rate limit for webhook endpoints */
  webhook: RateLimitConfig;
}

/**
 * Bot configuration
 */
export interface BotConfig {
  /** Telegram bot token */
  botToken: string;
  /** Webhook URL for receiving updates */
  webhookUrl: string;
  /** Webhook path for the endpoint */
  webhookPath: string;
  /** Server port */
  port: number;
  /** Server host */
  host: string;
  /** Environment name */
  environment: string;
  /** Admin user IDs */
  adminUserIds: string[];
  /** Rate limit configuration */
  rateLimit: UserRateLimitConfig;
  /** Session configuration */
  session: SessionConfig;
  /** Firestore configuration */
  firestore: FirestoreConfig;
  /** Enable debug logging */
  debugLogging: boolean;
}

/**
 * Session configuration
 */
export interface SessionConfig {
  /** Session timeout in milliseconds */
  timeoutMs: number;
  /** Maximum session data size in bytes */
  maxDataSize: number;
  /** Cleanup interval in milliseconds */
  cleanupIntervalMs: number;
}

/**
 * Firestore configuration
 */
export interface FirestoreConfig {
  /** Firestore project ID */
  projectId: string;
  /** Firestore database ID */
  databaseId?: string;
  /** Enable offline persistence */
  ignoreUndefinedProperties: boolean;
}

/**
 * Webhook validation result
 */
export interface WebhookValidationResult {
  /** Whether the webhook request is valid */
  isValid: boolean;
  /** Error message if invalid */
  error?: string;
  /** Parsed update if valid */
  update?: TelegramUpdate;
}

/**
 * Bot response structure
 */
export interface BotResponse {
  /** Response text */
  text: string;
  /** Parse mode */
  parse_mode?: 'Markdown' | 'HTML';
  /** Inline keyboard markup */
  reply_markup?: InlineKeyboardMarkup;
  /** Additional options */
  options?: Record<string, unknown>;
}

/**
 * Command registration metadata
 */
export interface CommandRegistration {
  /** Command name */
  command: string;
  /** Command description */
  description: string;
  /** Handler function */
  handler: CommandHandler;
  /** Whether this command requires user session */
  requiresSession: boolean;
  /** Whether this command is admin-only */
  adminOnly: boolean;
  /** Command aliases */
  aliases: string[];
  /** Command category for grouping */
  category: string;
}

/**
 * Error context for error handling
 */
export interface ErrorContext {
  /** Error type */
  type: 'webhook' | 'command' | 'session' | 'database' | 'rate_limit' | 'unknown';
  /** Error message */
  message: string;
  /** Stack trace */
  stack?: string;
  /** Additional context */
  context?: Record<string, unknown>;
  /** User ID if available */
  userId?: string;
  /** Chat ID if available */
  chatId?: string;
  /** Command if applicable */
  command?: string;
}
