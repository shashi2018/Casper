import Anthropic from '@anthropic-ai/sdk';
import { _resetClientCache } from '../../../src/orchestrator/llm/client';

jest.mock('../../../src/utils/secrets/load-secret', () => ({
  loadSecret: jest.fn().mockResolvedValue('test-api-key'),
}));

jest.mock('@anthropic-ai/sdk');

function makeStreamMock(textChunks: string[]): AsyncIterable<{ type: string; delta: { type: string; text: string } }> {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const text of textChunks) {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
      }
    },
  };
}

let mockCreate: jest.Mock;
let mockMessagesStream: jest.Mock;

beforeEach(() => {
  _resetClientCache();
  jest.clearAllMocks();

  mockCreate = jest.fn();
  mockMessagesStream = jest.fn().mockReturnValue(makeStreamMock(['Hello', ', world', '!']));

  (Anthropic as jest.MockedClass<typeof Anthropic>).mockImplementation(() => ({
    messages: {
      create: mockCreate,
      stream: mockMessagesStream,
    },
  }) as unknown as Anthropic);
});

describe('callLLMStream', () => {
  it('yields tokens from the Anthropic stream', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({ systemPrompt: 'sys', userMessage: 'hi' })) {
      chunks.push(chunk);
    }
    expect(chunks).toEqual(['Hello', ', world', '!']);
  });

  it('falls back to buffered callLLM when tools are present', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'buffered response' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 5, output_tokens: 5 },
      model: 'claude-sonnet-4-6',
    });

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({
      systemPrompt: 'sys',
      userMessage: 'hi',
      tools: [{ name: 'test_tool', description: 'test', input_schema: { type: 'object' as const, properties: {} } }],
      toolExecutor: async () => ({}),
    })) {
      chunks.push(chunk);
    }
    expect(chunks).toEqual(['buffered response']);
    expect(mockMessagesStream).not.toHaveBeenCalled();
  });

  it('uses messages.stream not messages.create for no-tools path', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    for await (const _ of callLLMStream({ systemPrompt: 'sys', userMessage: 'hi' })) { /* drain */ }
    expect(mockMessagesStream).toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('falls back to buffered callLLM when stream errors before first chunk', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    mockMessagesStream.mockReturnValue({
      [Symbol.asyncIterator]: async function* () {
        throw new Error('connection reset');
      },
    });

    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'fallback response' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 5, output_tokens: 5 },
      model: 'claude-sonnet-4-6',
    });

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({ systemPrompt: 'sys', userMessage: 'hi' })) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual(['fallback response']);
    expect(mockMessagesStream).toHaveBeenCalledTimes(1);
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('rethrows when stream errors after yielding partial content (no fallback to avoid duplication)', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    mockMessagesStream.mockReturnValue({
      [Symbol.asyncIterator]: async function* () {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text: 'partial' } };
        throw new Error('connection dropped mid-stream');
      },
    });

    const chunks: string[] = [];
    let caught: Error | null = null;
    try {
      for await (const chunk of callLLMStream({ systemPrompt: 'sys', userMessage: 'hi' })) {
        chunks.push(chunk);
      }
    } catch (err) {
      caught = err as Error;
    }

    expect(chunks).toEqual(['partial']);
    expect(caught).toBeInstanceOf(Error);
    expect(caught?.message).toContain('connection dropped mid-stream');
    // Fallback would duplicate content already yielded, so callLLM must NOT be invoked.
    expect(mockCreate).not.toHaveBeenCalled();
  });
});
