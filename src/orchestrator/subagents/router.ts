import { callLLM } from '../llm/client';

export type SubagentName = 'briefing' | 'finance' | 'life';

const ROUTER_SYSTEM_PROMPT = `You are an intent classifier for Casper, a personal AI assistant.

Classify the user's message into exactly ONE of these categories and respond with ONLY that word:
- briefing  — news digest, morning/evening brief, meeting brief, "what happened today", "what's in the news", "my schedule"
- finance   — money, bank accounts, transactions, spending, budget, anomalies, Plaid, investments, balances
- life      — everything else: travel, scheduling, calendar events, health goals, household tasks, general questions, reminders

Respond with only the single word: briefing, finance, or life.`;

export async function classifyIntent(inputText: string): Promise<SubagentName> {
  const result = await callLLM({
    systemPrompt: ROUTER_SYSTEM_PROMPT,
    userMessage: inputText,
    taskType: 'intent_classify', // Haiku — cheap classification
    cacheSystemPrompt: true,
  });

  const label = result.text.trim().toLowerCase();
  if (label === 'briefing') return 'briefing';
  if (label === 'finance') return 'finance';
  // 'life' is the intentional catch-all: any unexpected model output also lands here
  return 'life';
}
