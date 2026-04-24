import { callLLM, _resetClientCache } from '../../../src/orchestrator/llm/client';
import { pickModel } from '../../../src/orchestrator/llm/tiering';
import Anthropic from '@anthropic-ai/sdk';

// Mock the Anthropic SDK
jest.mock('@anthropic-ai/sdk');

function makeTextBlock(text: string): Anthropic.Messages.TextBlock {
  return { type: 'text', text };
}

function makeSuccessResponse(text: string, inputTokens = 100, outputTokens = 50, cachedTokens?: number) {
  return {
    content: [makeTextBlock(text)],
    model: 'claude-sonnet-4-6',
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      ...(cachedTokens !== undefined ? { cache_read_input_tokens: cachedTokens } : {}),
    },
  };
}

let mockCreate: jest.Mock;

beforeEach(() => {
  _resetClientCache();
  jest.clearAllMocks();

  mockCreate = jest.fn().mockResolvedValue(makeSuccessResponse('Hello from Casper'));

  (Anthropic as jest.MockedClass<typeof Anthropic>).mockImplementation(() => ({
    messages: { create: mockCreate },
  }) as unknown as Anthropic);
});

describe('pickModel tiering', () => {
  it('maps Haiku tier correctly', () => {
    expect(pickModel('intent_classify')).toBe('claude-haiku-4-5-20251001');
    expect(pickModel('extract')).toBe('claude-haiku-4-5-20251001');
  });
  it('maps Sonnet tier correctly', () => {
    expect(pickModel('default')).toBe('claude-sonnet-4-6');
    expect(pickModel('brief')).toBe('claude-sonnet-4-6');
    expect(pickModel('tool_routing')).toBe('claude-sonnet-4-6');
  });
  it('maps Opus tier correctly', () => {
    expect(pickModel('complex_reasoning')).toBe('claude-opus-4-7');
    expect(pickModel('multi_step_plan')).toBe('claude-opus-4-7');
  });
});

describe('callLLM', () => {
  it('returns text and usage from a successful response', async () => {
    const result = await callLLM({ systemPrompt: 'You are Casper.', userMessage: 'Hello' });
    expect(result.text).toBe('Hello from Casper');
    expect(result.usage.inputTokens).toBe(100);
    expect(result.usage.outputTokens).toBe(50);
  });

  it('uses the model from pickModel when no override is given', async () => {
    await callLLM({ systemPrompt: 'sys', userMessage: 'msg', taskType: 'intent_classify' });
    expect(mockCreate.mock.calls[0][0].model).toBe('claude-haiku-4-5-20251001');
  });

  it('uses explicit model override when provided', async () => {
    await callLLM({ systemPrompt: 'sys', userMessage: 'msg', model: 'claude-opus-4-7' });
    expect(mockCreate.mock.calls[0][0].model).toBe('claude-opus-4-7');
  });

  it('marks system prompt with cache_control ephemeral by default', async () => {
    await callLLM({ systemPrompt: 'You are Casper.', userMessage: 'Hi' });
    const call = mockCreate.mock.calls[0][0];
    expect(call.system[0].cache_control).toEqual({ type: 'ephemeral' });
  });

  it('omits cache_control when cacheSystemPrompt is false', async () => {
    await callLLM({ systemPrompt: 'sys', userMessage: 'msg', cacheSystemPrompt: false });
    const call = mockCreate.mock.calls[0][0];
    expect(call.system[0].cache_control).toBeUndefined();
  });

  it('reports cache hit when cache_read_input_tokens > 0', async () => {
    mockCreate.mockResolvedValueOnce(makeSuccessResponse('cached reply', 10, 50, 90));
    const result = await callLLM({ systemPrompt: 'sys', userMessage: 'msg' });
    expect(result.usage.cachedTokens).toBe(90);
  });

  it('retries on 429 and succeeds on the next attempt', async () => {
    const rateLimitErr = Object.assign(new Error('rate limit'), { status: 429 });
    jest.spyOn(global, 'setTimeout').mockImplementation((fn) => {
      (fn as () => void)();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    });
    mockCreate
      .mockRejectedValueOnce(rateLimitErr)
      .mockResolvedValueOnce(makeSuccessResponse('retried ok'));
    const result = await callLLM({ systemPrompt: 'sys', userMessage: 'msg' });
    expect(result.text).toBe('retried ok');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('exhausts retries on 503 and throws', async () => {
    const serverErr = Object.assign(new Error('server error'), { status: 503 });
    jest.spyOn(global, 'setTimeout').mockImplementation((fn) => {
      (fn as () => void)();
      return 0 as unknown as ReturnType<typeof setTimeout>;
    });
    mockCreate.mockRejectedValue(serverErr);
    await expect(callLLM({ systemPrompt: 'sys', userMessage: 'msg' })).rejects.toThrow();
    expect(mockCreate).toHaveBeenCalledTimes(3);
  });

  it('does not retry on non-retryable errors (no status field)', async () => {
    mockCreate.mockRejectedValueOnce(new Error('auth failed'));
    await expect(callLLM({ systemPrompt: 'sys', userMessage: 'msg' })).rejects.toThrow('auth failed');
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });
});
