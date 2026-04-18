/**
 * Casper Telegram Bot - Command Router
 * 
 * Routes parsed commands to appropriate handlers.
 * 
 * @module @casper/bot/commands/router
 */

import { CommandContext, CommandHandler, CommandRegistration, TelegramMessage, TelegramUser, TelegramChat, UserSession, ReplyOptions, InlineKeyboardMarkup, EditMessageOptions, ParsedCommand } from '../types/telegram';
import { parseCommand } from './parser';
import { getLogger, logDebug, logWarn } from '../utils/logger';
import { BotError } from '../utils/errors';

/**
 * Command Router
 * 
 * Manages command registration and routing to handlers.
 */
export class CommandRouter {
  private commands: Map<string, CommandRegistration> = new Map();
  private adminUserIds: string[];

  constructor(adminUserIds: string[] = []) {
    this.adminUserIds = adminUserIds;
  }

  /**
   * Register a command handler
   */
  register(config: {
    command: string;
    description: string;
    handler: CommandHandler;
    requiresSession?: boolean;
    adminOnly?: boolean;
    aliases?: string[];
    category?: string;
  }): void {
    const registration: CommandRegistration = {
      command: config.command.toLowerCase(),
      description: config.description,
      handler: config.handler,
      requiresSession: config.requiresSession ?? true,
      adminOnly: config.adminOnly ?? false,
      aliases: (config.aliases || []).map(a => a.toLowerCase()),
      category: config.category || 'general'
    };

    // Register main command
    this.commands.set(registration.command, registration);

    // Register aliases
    for (const alias of registration.aliases) {
      this.commands.set(alias, registration);
    }

    logDebug(`Registered command: /${registration.command}`, {
      aliases: registration.aliases,
      category: registration.category
    });
  }

  /**
   * Handle a message by parsing and routing the command
   */
  async handleMessage(
    message: TelegramMessage,
    user: TelegramUser,
    chat: TelegramChat,
    session: UserSession,
    replyFn: (text: string, options?: ReplyOptions) => Promise<void>,
    keyboardFn: (text: string, keyboard: InlineKeyboardMarkup, options?: ReplyOptions) => Promise<void>,
    editFn: (text: string, options?: EditMessageOptions) => Promise<void>,
    deleteFn: () => Promise<void>
  ): Promise<void> {
    if (!message.text || !message.text.startsWith('/')) {
      return;
    }

    const parsed = parseCommand(message.text);
    if (!parsed.isValid) {
      logWarn(`Invalid command format: ${message.text}`);
      await replyFn(`Invalid command format. Use /help to see available commands.`);
      return;
    }

    const context: CommandContext = {
      message,
      user,
      chat,
      session,
      command: parsed,
      reply: replyFn,
      replyWithKeyboard: keyboardFn,
      editMessage: editFn,
      deleteMessage: deleteFn
    };

    await this.executeCommand(parsed, context);
  }

  /**
   * Handle a command directly (from webhook handler)
   */
  async handleCommand(context: CommandContext): Promise<void> {
    const parsed = parseCommand(context.message.text || '');
    if (!parsed.isValid) {
      return;
    }

    await this.executeCommand(parsed, context);
  }

  /**
   * Execute a parsed command
   */
  private async executeCommand(parsed: ParsedCommand, context: CommandContext): Promise<void> {
    const registration = this.commands.get(parsed.command);

    if (!registration) {
      logWarn(`Unknown command: ${parsed.command}`);
      await context.reply(`Unknown command: /${parsed.command}. Use /help to see available commands.`);
      return;
    }

    // Check admin-only restriction
    if (registration.adminOnly) {
      const isAdmin = this.adminUserIds.includes(context.user.id.toString());
      if (!isAdmin) {
        logWarn(`Non-admin user attempted to use admin command`, {
          userId: context.user.id,
          command: parsed.command
        });
        await context.reply('You do not have permission to use this command.');
        return;
      }
    }

    // Update context with parsed command
    const fullContext: CommandContext = {
      ...context,
      command: parsed
    };

    // Execute handler
    await registration.handler(fullContext);
  }

  /**
   * Get all registered commands
   */
  getCommands(): CommandRegistration[] {
    // Deduplicate by command name
    const seen = new Set<string>();
    const commands: CommandRegistration[] = [];

    for (const [name, reg] of this.commands) {
      if (!seen.has(name)) {
        seen.add(name);
        commands.push(reg);
      }
    }

    return commands;
  }

  /**
   * Get commands by category
   */
  getCommandsByCategory(category: string): CommandRegistration[] {
    return this.getCommands().filter(cmd => cmd.category === category);
  }

  /**
   * Get help text for all commands
   */
  getHelpText(): string {
    const commands = this.getCommands();
    const categories = new Map<string, CommandRegistration[]>();

    for (const cmd of commands) {
      const existing = categories.get(cmd.category) || [];
      existing.push(cmd);
      categories.set(cmd.category, existing);
    }

    let helpText = '*Available Commands:*\n\n';

    for (const [category, cmds] of categories) {
      helpText += `*${category.charAt(0).toUpperCase() + category.slice(1)}*\n`;
      for (const cmd of cmds) {
        helpText += `/${cmd.command} - ${cmd.description}\n`;
      }
      helpText += '\n';
    }

    return helpText;
  }
}

export default CommandRouter;
