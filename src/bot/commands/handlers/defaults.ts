/**
 * Casper Telegram Bot - Default Command Handlers
 * 
 * Registers all default command handlers.
 * 
 * @module @casper/bot/commands/handlers/defaults
 */

import { CommandRouter } from '../router';
import { handleHelp } from './help';
import { CommandContext } from '../../types/telegram';

/**
 * Register all default commands
 */
export function registerDefaultCommands(router: CommandRouter): void {
  // Start command
  router.register({
    command: 'start',
    description: 'Initialize your session and show the main menu',
    requiresSession: true,
    adminOnly: false,
    category: 'general',
    handler: async (context: CommandContext) => {
      context.session.currentState = 'main_menu';
      context.session.lastActivity = new Date();
      
      const welcomeMessage = `
*Welcome to Casper AI Assistant!* 👋

I'm your personal AI assistant, ready to help you with:

• 📊 *Financial Dashboard* - Track spending and investments
• 🏥 *Health Tracking* - Monitor activities and meals
• ✈️ *Travel Planning* - Research and recommendations
• 🧠 *AI Insights* - Personalized recommendations
• 📰 *News Digest* - Curated intelligence updates

Use /help to see all available commands, or just ask me anything!
      `.trim();

      await context.reply(welcomeMessage, { parse_mode: 'Markdown' });
    }
  });

  // Help command
  router.register({
    command: 'help',
    description: 'Show available commands and help information',
    requiresSession: false,
    adminOnly: false,
    category: 'general',
    handler: handleHelp
  });

  // Status command
  router.register({
    command: 'status',
    description: 'Check bot status and connection',
    requiresSession: false,
    adminOnly: false,
    category: 'general',
    handler: async (context: CommandContext) => {
      await context.reply('✅ Casper Bot is online and running!');
    }
  });

  // Settings command (placeholder)
  router.register({
    command: 'settings',
    description: 'Manage your preferences',
    requiresSession: true,
    adminOnly: false,
    category: 'general',
    handler: async (context: CommandContext) => {
      await context.reply('⚙️ Settings management coming soon!');
    }
  });
}
