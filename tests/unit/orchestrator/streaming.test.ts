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

// Tool-loop streaming uses both the async iterator AND stream.finalMessage().
// This helper builds a mock with both — text_deltas yielded during iteration,
// and finalMessage() resolving with the full assembled blocks + stop_reason.
function makeToolStreamMock(
  textChunks: string[],
  finalContent: Array<Record<string, unknown>>,
  stopReason: 'tool_use' | 'end_turn' = 'end_turn'
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      for (const text of textChunks) {
        yield { type: 'content_block_delta', delta: { type: 'text_delta', text } };
      }
    },
    finalMessage: jest.fn().mockResolvedValue({
      content: finalContent,
      stop_reason: stopReason,
      usage: { input_tokens: 5, output_tokens: 5 },
      model: 'claude-sonnet-4-6',
    }),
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

  it('streams text deltas across a tool-use round-trip', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    // Iteration 0: assistant streams "Looking up... " then issues a tool_use.
    // Iteration 1: assistant streams "Your accounts are: A, B, C" and ends.
    mockMessagesStream
      .mockReturnValueOnce(makeToolStreamMock(
        ['Looking up... '],
        [
          { type: 'text', text: 'Looking up... ' },
          { type: 'tool_use', id: 't1', name: 'getAccounts', input: { userId: 'u1' } },
        ],
        'tool_use'
      ))
      .mockReturnValueOnce(makeToolStreamMock(
        ['Your accounts are: A, B, C'],
        [{ type: 'text', text: 'Your accounts are: A, B, C' }],
        'end_turn'
      ));

    const executor = jest.fn().mockResolvedValue({ accounts: ['A', 'B', 'C'] });

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({
      systemPrompt: 'sys',
      userMessage: 'list my accounts',
      tools: [{ name: 'getAccounts', description: 'get accounts', input_schema: { type: 'object' as const, properties: { userId: { type: 'string' } } } }],
      toolExecutor: executor,
    })) {
      chunks.push(chunk);
    }

    expect(chunks).toEqual(['Looking up... ', 'Your accounts are: A, B, C']);
    expect(executor).toHaveBeenCalledTimes(1);
    expect(executor).toHaveBeenCalledWith('getAccounts', { userId: 'u1' });
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
    expect(mockCreate).not.toHaveBeenCalled(); // No max-depth, no force-final
  });

  it('forces a buffered final response when tool loop hits max depth', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    // Three consecutive tool_use iterations exhaust MAX_TOOL_DEPTH (=3).
    // forceFinalResponse then runs via mockCreate and yields the buffered text.
    const toolUseIteration = () => makeToolStreamMock(
      [],
      [{ type: 'tool_use', id: 't1', name: 'getAccounts', input: { userId: 'u1' } }],
      'tool_use'
    );
    mockMessagesStream
      .mockReturnValueOnce(toolUseIteration())
      .mockReturnValueOnce(toolUseIteration())
      .mockReturnValueOnce(toolUseIteration());

    mockCreate.mockResolvedValueOnce({
      content: [{ type: 'text', text: 'final after max depth' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 5, output_tokens: 5 },
      model: 'claude-sonnet-4-6',
    });

    const executor = jest.fn().mockResolvedValue({ ok: true });

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({
      systemPrompt: 'sys',
      userMessage: 'loop forever',
      tools: [{ name: 'getAccounts', description: 'g', input_schema: { type: 'object' as const, properties: {} } }],
      toolExecutor: executor,
    })) {
      chunks.push(chunk);
    }

    expect(mockMessagesStream).toHaveBeenCalledTimes(3); // MAX_TOOL_DEPTH
    expect(executor).toHaveBeenCalledTimes(3);
    expect(mockCreate).toHaveBeenCalledTimes(1); // forceFinalResponse
    expect(chunks).toEqual(['final after max depth']);
  });

  it('continues the loop with is_error when tool executor throws', async () => {
    const { callLLMStream } = await import('../../../src/orchestrator/llm/client');

    mockMessagesStream
      .mockReturnValueOnce(makeToolStreamMock(
        [],
        [{ type: 'tool_use', id: 't1', name: 'getAccounts', input: {} }],
        'tool_use'
      ))
      .mockReturnValueOnce(makeToolStreamMock(
        ['Sorry, accounts unavailable.'],
        [{ type: 'text', text: 'Sorry, accounts unavailable.' }],
        'end_turn'
      ));

    const executor = jest.fn().mockRejectedValue(new Error('Plaid 503'));

    const chunks: string[] = [];
    for await (const chunk of callLLMStream({
      systemPrompt: 'sys',
      userMessage: 'list my accounts',
      tools: [{ name: 'getAccounts', description: 'g', input_schema: { type: 'object' as const, properties: {} } }],
      toolExecutor: executor,
    })) {
      chunks.push(chunk);
    }

    // Tool error did NOT throw out of callLLMStream; it became is_error: true
    // in the tool_result, the loop continued, and the model produced a final
    // text response that was streamed.
    expect(chunks).toEqual(['Sorry, accounts unavailable.']);
    expect(executor).toHaveBeenCalledTimes(1);
    expect(mockMessagesStream).toHaveBeenCalledTimes(2);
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
