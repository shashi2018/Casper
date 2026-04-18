/**
 * Casper Telegram Bot - Command Parser Tests
 * 
 * Unit tests for the command parser module.
 */

import { parseCommand, isCommand, extractCommandName } from '@casper/bot/commands/parser';

describe('Command Parser', () => {
  describe('parseCommand', () => {
    it('should parse a simple command without arguments', () => {
      const result = parseCommand('/start');
      expect(result).toEqual({
        command: 'start',
        args: [],
        rawText: '/start',
        isValid: true
      });
    });

    it('should parse a command with arguments', () => {
      const result = parseCommand('/help arg1 arg2');
      expect(result).toEqual({
        command: 'help',
        args: ['arg1', 'arg2'],
        rawText: '/help arg1 arg2',
        isValid: true
      });
    });

    it('should handle command with bot name', () => {
      const result = parseCommand('/start@casper_bot');
      expect(result).toEqual({
        command: 'start',
        args: [],
        rawText: '/start@casper_bot',
        isValid: true
      });
    });

    it('should return invalid for non-command text', () => {
      const result = parseCommand('Hello world');
      expect(result.isValid).toBe(false);
      expect(result.command).toBe('');
    });

    it('should handle empty text', () => {
      const result = parseCommand('');
      expect(result.isValid).toBe(false);
    });

    it('should handle command with multiple spaces', () => {
      const result = parseCommand('/start   arg1   arg2');
      expect(result.command).toBe('start');
      expect(result.args).toEqual(['arg1', 'arg2']);
    });

    it('should handle uppercase commands', () => {
      const result = parseCommand('/START');
      expect(result.command).toBe('start');
    });
  });

  describe('isCommand', () => {
    it('should return true for command text', () => {
      expect(isCommand('/start')).toBe(true);
    });

    it('should return false for non-command text', () => {
      expect(isCommand('Hello')).toBe(false);
    });
  });

  describe('extractCommandName', () => {
    it('should extract command name without slash', () => {
      expect(extractCommandName('/start')).toBe('start');
    });

    it('should handle command with bot name', () => {
      expect(extractCommandName('/start@bot')).toBe('start');
    });

    it('should return empty for non-command', () => {
      expect(extractCommandName('Hello')).toBe('');
    });
  });
});