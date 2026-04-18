/**
 * Casper Telegram Bot - Start Command Handler
 * 
 * Handles the /start command for new user initialization.
 * 
 * @module @casper/bot/commands/handlers/start
 */

import { CommandRouter } from '../router';
import { CommandContext } from '../../types/telegram';

/**
 * Register the /start command
 */
export function registerStartCommand(router: CommandRouter): void {
  router.register({
    command: 'start',
    description: 'Initialize your session and show the main menu',
    requiresSession: true,
    adminOnly: false,
    category: 'general',
    handler: handleStart
  });
}

/**
 * Handle /start command
 */
async function handleStart(context: CommandContext): Promise<void> {
  // Update session state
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
