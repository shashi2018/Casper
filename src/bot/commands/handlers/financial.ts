/**
 * Casper Telegram Bot - Financial Dashboard Command Handlers
 *
 * Handles financial analytics dashboard commands:
 * - /dashboard - Main dashboard overview
 * - /balance   - Live account balances from Plaid
 * - /spending  - Spending breakdown by period
 * - /budget    - Budget status and management
 * - /portfolio - Investment portfolio overview
 * - /goals     - Financial goals progress
 * - /analyze   - Deep dive analysis
 *
 * @module @casper/bot/commands/handlers/financial
 */

import { Firestore } from '@google-cloud/firestore';
import { CommandRouter } from '../router';
import { CommandContext } from '../../types/telegram';
import { getLogger } from '../../utils/logger';
import {
  getConnection,
  getBalances,
  getTransactions,
  summariseByCategory,
  formatCurrency
} from '../../services/plaid';

const logger = getLogger();

/**
 * Register all financial dashboard commands.
 *
 * @param router - The command router
 * @param db     - Firestore client (optional; enables real Plaid data)
 */
export function registerFinancialCommands(router: CommandRouter, db?: Firestore): void {
  registerDashboardCommand(router, db);
  registerBalanceCommand(router, db);
  registerSpendingCommand(router, db);
  registerBudgetCommand(router);
  registerPortfolioCommand(router);
  registerGoalsCommand(router);
  registerAnalyzeCommand(router, db);
}

// ---------------------------------------------------------------------------
// /dashboard
// ---------------------------------------------------------------------------

function registerDashboardCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'dashboard',
    description: 'View your financial dashboard overview',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();
      logger.info('Dashboard command', { userId });

      if (!db) {
        await context.reply(
          '📊 *Financial Dashboard*\n\n_Database not available. Please contact support._',
          { parse_mode: 'Markdown' }
        );
        return;
      }

      try {
        const connection = await getConnection(userId, db);

        if (!connection) {
          await context.reply(
            '📊 *Financial Dashboard*\n\n' +
            '_No bank account connected yet._\n\n' +
            'Use /connect to link your bank account and unlock:\n' +
            '• Live account balances\n' +
            '• Spending analysis\n' +
            '• Transaction history\n' +
            '• Budget tracking',
            { parse_mode: 'Markdown' }
          );
          return;
        }

        // Fetch balances and last 30 days of transactions in parallel
        const [accounts, transactions] = await Promise.all([
          getBalances(connection.accessToken),
          getTransactions(connection.accessToken, 30)
        ]);

        const totalBalance = accounts.reduce((sum, a) => {
          if (a.type === 'depository' && a.balance.current !== null) return sum + a.balance.current;
          return sum;
        }, 0);

        const totalSpent = transactions
          .filter(t => !t.pending && t.amount > 0)
          .reduce((sum, t) => sum + t.amount, 0);

        const lines = [
          `📊 *Financial Dashboard* — ${connection.institutionName}`,
          '',
          `*💰 Total Cash:* ${formatCurrency(totalBalance)}`,
          `*📉 Spent (30 days):* ${formatCurrency(totalSpent)}`,
          `*🧾 Transactions:* ${transactions.length} this month`,
          '',
          `*Accounts (${accounts.length}):*`
        ];

        for (const a of accounts.slice(0, 5)) {
          const balance = a.balance.current !== null
            ? formatCurrency(a.balance.current, a.balance.currency)
            : 'N/A';
          const emoji = a.type === 'credit' ? '💳' : '🏦';
          lines.push(`${emoji} ${a.name} (•••${a.mask}): *${balance}*`);
        }

        lines.push('', '_Use /balance for live balances • /spending for breakdown_');

        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Dashboard failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to load dashboard. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /balance
// ---------------------------------------------------------------------------

function registerBalanceCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'balance',
    description: 'View live account balances',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available.', { parse_mode: 'Markdown' });
        return;
      }

      try {
        const connection = await getConnection(userId, db);
        if (!connection) {
          await context.reply(
            '🏦 *Account Balances*\n\n_No bank connected. Use /connect to link your account._',
            { parse_mode: 'Markdown' }
          );
          return;
        }

        await context.reply('🏦 Fetching live balances…');

        const accounts = await getBalances(connection.accessToken);
        if (accounts.length === 0) {
          await context.reply('🏦 No accounts found for the connected bank.');
          return;
        }

        const lines = [`🏦 *Account Balances* — ${connection.institutionName}`, ''];
        for (const a of accounts) {
          const emoji = a.type === 'credit' ? '💳' : a.type === 'investment' ? '📈' : '🏦';
          const current = formatCurrency(a.balance.current, a.balance.currency);
          const available = a.balance.available !== null
            ? ` _(available: ${formatCurrency(a.balance.available, a.balance.currency)})_`
            : '';
          lines.push(`${emoji} *${a.name}* (•••${a.mask})`);
          lines.push(`   Balance: *${current}*${available}`);
          lines.push('');
        }
        lines.push('_Balances are live from your bank._');

        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Balance command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to fetch balances. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /spending [period]
// ---------------------------------------------------------------------------

function registerSpendingCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'spending',
    description: 'View spending analysis (daily/weekly/monthly/yearly)',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();
      const args = context.command.args || [];
      const period = args[0]?.toLowerCase() || 'monthly';

      const periodDays: Record<string, number> = {
        daily: 1,
        weekly: 7,
        monthly: 30,
        yearly: 365
      };

      const periodLabels: Record<string, string> = {
        daily: 'Today',
        weekly: 'This Week',
        monthly: 'This Month',
        yearly: 'This Year'
      };

      if (!periodDays[period]) {
        await context.reply('⚠️ Invalid period. Use: daily, weekly, monthly, or yearly');
        return;
      }

      if (!db) {
        await context.reply('❌ Database not available.');
        return;
      }

      try {
        const connection = await getConnection(userId, db);
        if (!connection) {
          await context.reply(
            `📊 *Spending — ${periodLabels[period]}*\n\n_No bank connected. Use /connect to link your account._`,
            { parse_mode: 'Markdown' }
          );
          return;
        }

        const transactions = await getTransactions(connection.accessToken, periodDays[period]);
        const posted = transactions.filter(t => !t.pending && t.amount > 0);
        const total = posted.reduce((sum, t) => sum + t.amount, 0);
        const categories = summariseByCategory(posted);

        const lines = [
          `📊 *Spending — ${periodLabels[period]}*`,
          `*Total Spent: ${formatCurrency(total)}*`,
          ''
        ];

        if (categories.length === 0) {
          lines.push('_No transactions found for this period._');
        } else {
          lines.push('*By Category:*');
          for (const c of categories) {
            const pct = total > 0 ? Math.round((c.total / total) * 100) : 0;
            lines.push(`• ${c.category}: *${formatCurrency(c.total)}* (${pct}%, ${c.count} txns)`);
          }

          // Recent transactions (top 5)
          const recent = posted.slice(0, 5);
          if (recent.length > 0) {
            lines.push('', '*Recent Transactions:*');
            for (const t of recent) {
              const merchant = t.merchantName || t.name;
              lines.push(`• ${merchant} — *${formatCurrency(t.amount)}* (${t.date})`);
            }
          }
        }

        lines.push('', `_Connected: ${connection.institutionName}_`);
        await context.reply(lines.join('\n'), { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Spending command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to load spending data. Please try again.');
      }
    }
  });
}

// ---------------------------------------------------------------------------
// /budget
// ---------------------------------------------------------------------------

function registerBudgetCommand(router: CommandRouter): void {
  router.register({
    command: 'budget',
    description: 'View budget status and alerts',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      await context.reply(
        '💰 *Budget Status*\n\n' +
        '_Budget tracking coming soon — use /spending to review your actual spend against your own targets._\n\n' +
        '*Quick check:*\n' +
        '• /spending weekly — weekly spend\n' +
        '• /spending monthly — monthly spend\n' +
        '• /analyze — AI spending insights',
        { parse_mode: 'Markdown' }
      );
    }
  });
}

// ---------------------------------------------------------------------------
// /portfolio
// ---------------------------------------------------------------------------

function registerPortfolioCommand(router: CommandRouter): void {
  router.register({
    command: 'portfolio',
    description: 'View investment portfolio overview',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      await context.reply(
        '💼 *Investment Portfolio*\n\n' +
        '_Investment account data will appear once Plaid Investments is enabled._\n\n' +
        'Currently available:\n' +
        '• /balance — all account balances\n' +
        '• /dashboard — full financial overview\n\n' +
        '💡 _Ask me about investment strategy: /ask best ETFs for long-term growth_',
        { parse_mode: 'Markdown' }
      );
    }
  });
}

// ---------------------------------------------------------------------------
// /goals
// ---------------------------------------------------------------------------

function registerGoalsCommand(router: CommandRouter): void {
  router.register({
    command: 'goals',
    description: 'View financial goals progress',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      await context.reply(
        '🎯 *Financial Goals*\n\n' +
        '_Goal tracking with automatic progress updates coming soon._\n\n' +
        '💡 For now, ask Casper to help you plan:\n' +
        '• /ask Help me save $10,000 in 12 months\n' +
        '• /ask What should my emergency fund be?\n' +
        '• /ask How do I pay off credit card debt fastest?',
        { parse_mode: 'Markdown' }
      );
    }
  });
}

// ---------------------------------------------------------------------------
// /analyze
// ---------------------------------------------------------------------------

function registerAnalyzeCommand(router: CommandRouter, db?: Firestore): void {
  router.register({
    command: 'analyze',
    description: 'AI-powered spending analysis',
    requiresSession: true,
    adminOnly: false,
    category: 'financial',
    handler: async (context: CommandContext) => {
      const userId = context.user.id.toString();

      if (!db) {
        await context.reply('❌ Database not available.');
        return;
      }

      try {
        const connection = await getConnection(userId, db);
        if (!connection) {
          await context.reply(
            '🔍 *Spending Analysis*\n\n_Connect your bank with /connect to get AI-powered spending insights._',
            { parse_mode: 'Markdown' }
          );
          return;
        }

        const transactions = await getTransactions(connection.accessToken, 30);
        const posted = transactions.filter(t => !t.pending && t.amount > 0);
        const total = posted.reduce((sum, t) => sum + t.amount, 0);
        const categories = summariseByCategory(posted);

        const topCats = categories.slice(0, 3).map(c =>
          `${c.category}: ${formatCurrency(c.total)}`
        ).join(', ');

        const { askGemini } = await import('../../services/gemini');
        const prompt =
          `My spending last 30 days: total ${formatCurrency(total)}, ` +
          `${transactions.length} transactions. Top categories: ${topCats}. ` +
          `Give me 3 specific, actionable insights to reduce spending and save more. ` +
          `Keep it concise and formatted for Telegram.`;

        const insight = await askGemini(prompt);
        await context.reply(`🔍 *Your Spending Analysis*\n\n${insight}`, { parse_mode: 'Markdown' });
      } catch (err) {
        logger.error('Analyze command failed', { error: (err as Error).message, userId });
        await context.reply('❌ Failed to run analysis. Please try again.');
      }
    }
  });
}
