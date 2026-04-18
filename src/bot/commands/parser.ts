/**
 * Casper Telegram Bot - Command Parser
 * 
 * Parses Telegram messages to extract commands and arguments.
 * 
 * @module @casper/bot/commands/parser
 */

import { ParsedCommand } from '../types/telegram';

/**
 * Parse a command from message text
 * 
 * Expected format: /command arg1 arg2 arg3
 * Also handles: /command@botname arg1 arg2
 */
export function parseCommand(text: string): ParsedCommand {
  if (!text || !text.startsWith('/')) {
    return {
      command: '',
      args: [],
      rawText: text,
      isValid: false
    };
  }

  // Remove the leading slash
  const commandPart = text.slice(1).trim();
  
  // Split by whitespace
  const parts = commandPart.split(/\s+/);
  
  // Extract command name (remove @botname if present)
  const rawCommand = parts[0] || '';
  const commandName = rawCommand.split('@')[0].toLowerCase();
  
  // Extract arguments
  const args = parts.slice(1);

  // Validate command name
  const isValidCommand = /^[a-z0-9_]+$/.test(commandName);

  return {
    command: commandName,
    args,
    rawText: text,
    isValid: isValidCommand && commandName.length > 0
  };
}

/**
 * Check if message text contains a command
 */
export function isCommand(text: string): boolean {
  return text.startsWith('/');
}

/**
 * Extract command name from text (without validation)
 */
export function extractCommandName(text: string): string {
  if (!text.startsWith('/')) {
    return '';
  }
  
  const commandPart = text.slice(1).split(/\s+/)[0] || '';
  return commandPart.split('@')[0].toLowerCase();
}

export default {
  parseCommand,
  isCommand,
  extractCommandName
};
