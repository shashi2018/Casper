/**
 * Casper Telegram Bot - Help Command Handler
 * 
 * Handles the /help command to show available commands.
 * 
 * @module @casper/bot/commands/handlers/help
 */

import { CommandContext } from '../../types/telegram';

/**
 * Help text template
 */
const HELP_TEXT = `
*Welcome to Casper AI Assistant!* 🤖

*Available Commands:*

*General*
/start - Initialize your session
/help - Show this help message
/settings - Manage your preferences
/status - Check bot status

*Financial*
/finance - View financial dashboard
/spending - View spending analysis
/budget - View budget information

*Health*
/health - View health dashboard
/activity - Log an activity
/meals - View meal plan

*Travel*
/travel - Travel research
/weather - Current weather

*AI*
/insights - View AI insights
/ask - Ask a question

Need more help? Just type your question!
`.trim();

/**
 * Handle /help command
 */
export async function handleHelp(context: CommandContext): Promise<void> {
  await context.reply(HELP_TEXT, { parse_mode: 'Markdown' });
}
