import Anthropic from '@anthropic-ai/sdk';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';
import { TaskType, pickModel } from './tiering';

const MAX_TOOL_DEPTH = 3;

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
  /** Tool definitions to pass to the API (Anthropic SDK type). */
  tools?: Anthropic.Messages.Tool[];
  /** Callback invoked for each tool_use block. Must NOT throw — return error info instead. */
  toolExecutor?: (toolName: string, toolInput: Record<string, unknown>) => Promise<unknown>;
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
  /** Names of all tools called during this LLM turn (across all loop iterations). */
  toolCalls?: string[];
}

// SDK Usage type exposes cache fields as `number | null`; this alias makes them explicit
type AnthropicUsageWithCache = Anthropic.Messages.Usage & {
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

const MAX_RETRIES = 3;
const RETRY_BASE_MS = 1000;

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
  // OpenRouter uses OpenAI message format; no native multi-block system support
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

type CacheableBlock = Anthropic.Messages.TextBlockParam & { cache_control?: { type: 'ephemeral' } };

function buildSystemBlocks(options: LlmCallOptions): CacheableBlock[] {
  const cacheEnabled = options.cacheSystemPrompt !== false;
  const blocks: CacheableBlock[] = [
    {
      type: 'text',
      text: options.systemPrompt,
      ...(cacheEnabled ? { cache_control: { type: 'ephemeral' } } : {}),
    },
  ];
  if (options.systemSuffix) {
    blocks.push({ type: 'text', text: options.systemSuffix });
  }
  return blocks;
}

function accumulateUsage(acc: LlmUsage, rawUsage: AnthropicUsageWithCache): void {
  acc.inputTokens += rawUsage.input_tokens ?? 0;
  acc.outputTokens += rawUsage.output_tokens ?? 0;
  acc.cachedTokens = (acc.cachedTokens ?? 0) + (rawUsage.cache_read_input_tokens ?? 0);
  acc.cacheWriteTokens = (acc.cacheWriteTokens ?? 0) + (rawUsage.cache_creation_input_tokens ?? 0);
}

async function executeToolUseBlocks(
  blocks: Anthropic.Messages.ToolUseBlock[],
  executor: NonNullable<LlmCallOptions['toolExecutor']>,
  toolCalls: string[],
  logger: ReturnType<typeof getLogger>
): Promise<Anthropic.Messages.ToolResultBlockParam[]> {
  return Promise.all(
    blocks.map(async (block) => {
      toolCalls.push(block.name);
      try {
        const result = await executor(block.name, block.input as Record<string, unknown>);
        return {
          type: 'tool_result' as const,
          tool_use_id: block.id,
          content: JSON.stringify(result),
        };
      } catch (err) {
        logger.warn('Tool executor error', {
          tool: block.name,
          error: err instanceof Error ? err.message : String(err),
        });
        return {
          type: 'tool_result' as const,
          tool_use_id: block.id,
          content: err instanceof Error ? err.message : String(err),
          is_error: true,
        };
      }
    })
  );
}

async function forceFinalResponse(
  client: Anthropic,
  model: string,
  systemBlocks: CacheableBlock[],
  messages: Anthropic.Messages.MessageParam[],
  usage: LlmUsage
): Promise<string> {
  const logger = getLogger();
  logger.warn('Tool loop reached max depth, forcing text response', { maxDepth: MAX_TOOL_DEPTH });
  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    system: systemBlocks,
    messages,
  });
  accumulateUsage(usage, response.usage as AnthropicUsageWithCache);
  const text = response.content
    .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
    .map(b => b.text)
    .join('');
  return text || '[Max tool depth reached — partial response]';
}

async function runToolLoop(
  client: Anthropic,
  model: string,
  systemBlocks: CacheableBlock[],
  options: LlmCallOptions,
  tools: Anthropic.Messages.Tool[],
  executor: NonNullable<LlmCallOptions['toolExecutor']>,
  usage: LlmUsage,
  toolCalls: string[]
): Promise<string> {
  const logger = getLogger();

  const messages: Anthropic.Messages.MessageParam[] = [
    { role: 'user', content: options.userMessage },
  ];

  for (let depth = 0; depth < MAX_TOOL_DEPTH; depth++) {
    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      system: systemBlocks,
      tools,
      messages,
    });

    accumulateUsage(usage, response.usage as AnthropicUsageWithCache);

    if (response.stop_reason !== 'tool_use') {
      return response.content
        .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
        .map(b => b.text)
        .join('');
    }

    const toolUseBlocks = response.content.filter(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use'
    );

    messages.push({ role: 'assistant', content: response.content });

    const toolResults = await executeToolUseBlocks(toolUseBlocks, executor, toolCalls, logger);

    messages.push({ role: 'user', content: toolResults });
  }

  return forceFinalResponse(client, model, systemBlocks, messages, usage);
}

async function* runToolLoopStream(
  client: Anthropic,
  model: string,
  systemBlocks: CacheableBlock[],
  options: LlmCallOptions,
  tools: Anthropic.Messages.Tool[],
  executor: NonNullable<LlmCallOptions['toolExecutor']>
): AsyncGenerator<string> {
  const logger = getLogger();

  const messages: Anthropic.Messages.MessageParam[] = [
    { role: 'user', content: options.userMessage },
  ];

  for (let depth = 0; depth < MAX_TOOL_DEPTH; depth++) {
    const stream = client.messages.stream({
      model,
      max_tokens: 4096,
      system: systemBlocks,
      tools,
      messages,
    });

    // Yield text_deltas in real-time so the voice TTS / Telegram surface starts
    // playing/typing as soon as tokens arrive. Tool_use blocks come through as
    // content_block_start + input_json_delta + content_block_stop events; we
    // ignore those here and let stream.finalMessage() assemble them below.
    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
      }
    }

    const finalMessage = await stream.finalMessage();

    if (finalMessage.stop_reason !== 'tool_use') {
      return;
    }

    const toolUseBlocks = finalMessage.content.filter(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use'
    );

    messages.push({ role: 'assistant', content: finalMessage.content });

    const toolResults = await executeToolUseBlocks(toolUseBlocks, executor, [], logger);

    messages.push({ role: 'user', content: toolResults });
  }

  // Max depth reached. Mirror the buffered path: force a non-streaming final
  // response so the consumer always closes with a coherent answer, delivered
  // as one buffered chunk.
  logger.warn('Streaming tool loop reached max depth, forcing buffered final response', {
    maxDepth: MAX_TOOL_DEPTH,
  });
  const finalText = await forceFinalResponse(
    client, model, systemBlocks, messages, { inputTokens: 0, outputTokens: 0 }
  );
  if (finalText) yield finalText;
}

async function callViaAnthropic(options: LlmCallOptions, model: string): Promise<LlmResponse> {
  const logger = getLogger();
  const client = await getClient();

  const startMs = Date.now();
  logger.debug('LLM call start', {
    model,
    taskType: options.taskType ?? 'default',
    inputLength: options.userMessage.length,
    hasTools: !!options.tools?.length,
  });

  const systemBlocks = buildSystemBlocks(options);

  const usage: LlmUsage = { inputTokens: 0, outputTokens: 0 };
  const toolCalls: string[] = [];

  let attempt = 0;
  while (true) {
    attempt++;
    try {
      let text: string;

      if (options.tools && options.tools.length > 0 && options.toolExecutor) {
        text = await runToolLoop(client, model, systemBlocks, options, options.tools, options.toolExecutor, usage, toolCalls);
      } else {
        const response = await client.messages.create({
          model,
          max_tokens: 4096,
          system: systemBlocks,
          messages: [{ role: 'user', content: options.userMessage }],
        });

        text = response.content
          .filter((b): b is Anthropic.Messages.TextBlock => b.type === 'text')
          .map(b => b.text)
          .join('');

        accumulateUsage(usage, response.usage as AnthropicUsageWithCache);
      }

      logger.info('LLM call complete', {
        model,
        taskType: options.taskType ?? 'default',
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedTokens: usage.cachedTokens,
        cacheWriteTokens: usage.cacheWriteTokens,
        cacheHit: (usage.cachedTokens ?? 0) > 0,
        hasSuffix: !!options.systemSuffix,
        toolCallCount: toolCalls.length,
        latencyMs: Date.now() - startMs,
      });

      return {
        text,
        model,
        usage,
        ...(toolCalls.length > 0 ? { toolCalls } : {}),
      };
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

export async function* callLLMStream(options: LlmCallOptions): AsyncIterable<string> {
  const logger = getLogger();

  let yieldedAny = false;

  try {
    const client = await getClient();
    const model = options.model ?? pickModel(options.taskType ?? 'default');
    const systemBlocks = buildSystemBlocks(options);

    if (options.tools?.length && options.toolExecutor) {
      // Streaming tool loop: yields text_deltas across all iterations, executes
      // tools between iterations, resumes streaming until end_turn or max depth.
      for await (const chunk of runToolLoopStream(
        client, model, systemBlocks, options, options.tools, options.toolExecutor
      )) {
        yield chunk;
        yieldedAny = true;
      }
      return;
    }

    const stream = client.messages.stream({
      model,
      max_tokens: 4096,
      system: systemBlocks,
      messages: [{ role: 'user', content: options.userMessage }],
    });

    for await (const event of stream) {
      if (
        event.type === 'content_block_delta' &&
        event.delta.type === 'text_delta'
      ) {
        yield event.delta.text;
        yieldedAny = true;
      }
    }
  } catch (err) {
    if (yieldedAny) {
      // Mid-stream error after partial content was already yielded. Falling back to
      // callLLM here would re-yield the full response and duplicate what the consumer
      // already has. Log and rethrow so the consumer can surface a recovery prompt.
      logger.warn('LLM stream errored after partial content; rethrowing (no fallback)', {
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
    // Pre-stream / first-chunk error. callLLM has retry + OpenRouter fallback wired in,
    // so the safe path is to retry buffered. Yield the full buffered text as one chunk.
    logger.warn('LLM stream errored before first chunk; falling back to buffered callLLM', {
      error: err instanceof Error ? err.message : String(err),
    });
    const result = await callLLM(options);
    yield result.text;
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
