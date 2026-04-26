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
  /**
   * When true (default), mark systemPrompt with cache_control: ephemeral.
   * If systemSuffix is also provided, only systemPrompt is cached.
   */
  cacheSystemPrompt?: boolean;
  /**
   * Optional dynamic content appended after systemPrompt WITHOUT cache_control.
   * Use this for per-turn context (memory slice, retrieved facts) that changes
   * every call and should not be part of the cached prefix.
   */
  systemSuffix?: string;
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  /** Tokens served from cache (cache_read_input_tokens) */
  cachedTokens?: number;
  /** Tokens written to cache this call (cache_creation_input_tokens) */
  cacheWriteTokens?: number;
}

export interface LlmResponse {
  text: string;
  model: string;
  usage: LlmUsage;
}

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1000;

// Maps Anthropic model IDs to OpenRouter provider/model paths
const OPENROUTER_MODEL_MAP: Record<string, string> = {
  'claude-haiku-4-5-20251001': 'anthropic/claude-haiku-4-5-20251001',
  'claude-sonnet-4-6':         'anthropic/claude-sonnet-4-6',
  'claude-opus-4-7':           'anthropic/claude-opus-4-7',
};

let clientCache: Anthropic | null = null;

async function getClient(): Promise<Anthropic> {
  if (!clientCache) {
    const apiKey = await loadSecret('ANTHROPIC_API_KEY');
    clientCache = new Anthropic({
      apiKey,
      maxRetries: 0, // manual retry for logging
      defaultHeaders: { 'anthropic-beta': 'prompt-caching-2024-07-31' },
    });
  }
  return clientCache;
}

function isRetryable(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callViaOpenRouter(
  model: string,
  systemPrompt: string,
  systemSuffix: string | undefined,
  userMessage: string
): Promise<LlmResponse> {
  const logger = getLogger();
  const apiKey = await loadSecret('OPENROUTER_API_KEY');
  const orModel = OPENROUTER_MODEL_MAP[model] ?? `anthropic/${model}`;
  // OpenRouter uses standard OpenAI format — concatenate suffix into system message
  const systemContent = systemSuffix ? `${systemPrompt}\n\n${systemSuffix}` : systemPrompt;

  const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://casper-ai-assistant.app',
      'X-Title': 'Casper',
    },
    body: JSON.stringify({
      model: orModel,
      max_tokens: 4096,
      messages: [
        { role: 'system', content: systemContent },
        { role: 'user', content: userMessage },
      ],
    }),
  });

  if (!resp.ok) {
    throw new Error(`OpenRouter fallback failed: HTTP ${resp.status}`);
  }

  const data = await resp.json() as {
    choices: Array<{ message: { content: string } }>;
    usage?: { prompt_tokens: number; completion_tokens: number };
    model?: string;
  };

  const text = data.choices[0]?.message?.content ?? '';
  logger.info('LLM call via OpenRouter fallback', {
    model: orModel,
    inputTokens: data.usage?.prompt_tokens,
    outputTokens: data.usage?.completion_tokens,
  });

  return {
    text,
    model: data.model ?? orModel,
    usage: {
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    },
  };
}

async function callViaAnthropic(options: LlmCallOptions, model: string): Promise<LlmResponse> {
  const logger = getLogger();
  const client = await getClient();
  const cacheEnabled = options.cacheSystemPrompt !== false;

  const startMs = Date.now();
  logger.debug('LLM call start', {
    model,
    taskType: options.taskType ?? 'default',
    inputLength: options.userMessage.length,
    cacheEnabled,
  });

  // Build the system array:
  //   - systemPrompt gets cache_control when caching is on (stable workspace content)
  //   - systemSuffix (dynamic memory slice) is appended WITHOUT cache_control
  type CacheableBlock = Anthropic.Messages.TextBlockParam & { cache_control?: { type: 'ephemeral' } };
  const systemBlocks: CacheableBlock[] = [
    {
      type: 'text',
      text: options.systemPrompt,
      ...(cacheEnabled ? { cache_control: { type: 'ephemeral' } } : {}),
    },
  ];
  if (options.systemSuffix) {
    systemBlocks.push({ type: 'text', text: options.systemSuffix });
  }

  let attempt = 0;
  while (true) {
    attempt++;
    try {
      const response = await client.messages.create({
        model,
        max_tokens: 4096,
        system: systemBlocks,
        messages: [{ role: 'user', content: options.userMessage }],
      });

      const text = response.content
        .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('');

      // SDK Usage type doesn't yet expose cache fields; cast until @anthropic-ai/sdk adds them
      const rawUsage = response.usage as unknown as Record<string, unknown>;
      const usage: LlmUsage = {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cachedTokens: rawUsage['cache_read_input_tokens'] as number | undefined,
        cacheWriteTokens: rawUsage['cache_creation_input_tokens'] as number | undefined,
      };

      logger.info('LLM call complete', {
        model,
        taskType: options.taskType ?? 'default',
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedTokens: usage.cachedTokens,
        cacheWriteTokens: usage.cacheWriteTokens,
        cacheHit: (usage.cachedTokens ?? 0) > 0,
        hasSuffix: !!options.systemSuffix,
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

export async function callLLM(options: LlmCallOptions): Promise<LlmResponse> {
  const logger = getLogger();
  const model = options.model ?? pickModel(options.taskType ?? 'default');

  try {
    return await callViaAnthropic(options, model);
  } catch (anthropicErr) {
    const status = typeof (anthropicErr as Record<string, unknown>)['status'] === 'number'
      ? (anthropicErr as { status: number }).status : 0;
    // Only fall back for server errors and rate-limit exhaustion.
    // Auth/client errors (4xx, no-status) won't succeed on OpenRouter either.
    if (!isRetryable(status)) throw anthropicErr;

    logger.warn('Anthropic API retries exhausted, falling back to OpenRouter', {
      model,
      status,
      error: anthropicErr instanceof Error ? anthropicErr.message : String(anthropicErr),
    });
    return callViaOpenRouter(model, options.systemPrompt, options.systemSuffix, options.userMessage);
  }
}

// Test-only: reset the cached client
export function _resetClientCache(): void {
  clientCache = null;
}
