import Anthropic from '@anthropic-ai/sdk';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';
import { TaskType, pickModel } from './tiering';

export interface LlmCallOptions {
  systemPrompt: string;
  userMessage: string;
  taskType?: TaskType;
  /** Override model selection entirely */
  model?: string;
  tools?: unknown[];
  /** When true, mark the systemPrompt for prompt caching (ephemeral cache_control) */
  cacheSystemPrompt?: boolean;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cachedTokens?: number;
}

export interface LlmResponse {
  text: string;
  model: string;
  usage: LlmUsage;
}

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1000;

let clientCache: Anthropic | null = null;

async function getClient(): Promise<Anthropic> {
  if (!clientCache) {
    const apiKey = await loadSecret('ANTHROPIC_API_KEY');
    clientCache = new Anthropic({ apiKey, maxRetries: 0 }); // manual retry for logging
  }
  return clientCache;
}

function isRetryable(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function callLLM(options: LlmCallOptions): Promise<LlmResponse> {
  const logger = getLogger();
  const model = options.model ?? pickModel(options.taskType ?? 'default');
  const client = await getClient();
  const cacheEnabled = options.cacheSystemPrompt !== false; // default on

  const startMs = Date.now();
  logger.debug('LLM call start', {
    model,
    taskType: options.taskType ?? 'default',
    inputLength: options.userMessage.length,
    cacheEnabled,
  });

  const systemContent: Anthropic.Messages.TextBlockParam & { cache_control?: { type: 'ephemeral' } } = {
    type: 'text',
    text: options.systemPrompt,
    ...(cacheEnabled ? { cache_control: { type: 'ephemeral' } } : {}),
  };

  let attempt = 0;
  while (true) {
    attempt++;
    try {
      const response = await client.messages.create({
        model,
        max_tokens: 4096,
        system: [systemContent],
        messages: [{ role: 'user', content: options.userMessage }],
      });

      const text = response.content
        .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('');

      const usage: LlmUsage = {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cachedTokens: (response.usage as unknown as Record<string, unknown>)['cache_read_input_tokens'] as number | undefined,
      };

      logger.info('LLM call complete', {
        model,
        taskType: options.taskType ?? 'default',
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedTokens: usage.cachedTokens,
        cacheHit: (usage.cachedTokens ?? 0) > 0,
        latencyMs: Date.now() - startMs,
      });

      return { text, model, usage };
    } catch (err) {
      const status = typeof (err as Record<string, unknown>)['status'] === 'number'
        ? (err as { status: number }).status : 0;
      if (isRetryable(status) && attempt < MAX_RETRIES) {
        const delay = RETRY_BASE_MS * Math.pow(2, attempt - 1);
        logger.warn('LLM request failed, retrying', { status, attempt, delayMs: delay });
        await sleep(delay);
        continue;
      }
      throw err;
    }
  }
}

// Test-only: reset the cached client
export function _resetClientCache(): void {
  clientCache = null;
}
