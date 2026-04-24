import TelegramBot from 'node-telegram-bot-api';
import { Urgency, ActionProposalDetail } from './types';
import { getLogger } from '../bot/utils/logger';

let botInstance: TelegramBot | null = null;

export function setBotInstance(bot: TelegramBot): void {
  botInstance = bot;
}

export async function proposeAction(
  actionId: string,
  proposal: ActionProposalDetail,
  urgency: Urgency,
  telegramChatId: string
): Promise<void> {
  const logger = getLogger();

  if (urgency === 'brief') {
    logger.info('Action queued for next brief', { action_id: actionId, domain: proposal.domain });
    return;
  }

  // urgency === 'push' — send Telegram inline buttons immediately
  if (!botInstance) {
    logger.warn('proposeAction: bot not initialised, cannot push', { action_id: actionId });
    return;
  }

  const text =
    `*Casper wants to: ${proposal.description}*\n` +
    `Domain: \`${proposal.domain}\` › \`${proposal.actionType}\``;

  await botInstance.sendMessage(telegramChatId, text, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [[
        { text: '✓ Confirm', callback_data: `confirm:${actionId}` },
        { text: '✗ Reject',  callback_data: `reject:${actionId}` },
        { text: '⋯ Details', callback_data: `details:${actionId}` },
      ]],
    },
  });

  logger.info('Action proposal pushed to Telegram', {
    action_id: actionId,
    chat_id: telegramChatId.slice(0, 4) + '****',
  });
}
