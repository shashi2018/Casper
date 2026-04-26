import { callLLM, _resetClientCache } from '../../../src/orchestrator/llm/client';
import Anthropic from '@anthropic-ai/sdk';

jest.mock('@anthropic-ai/sdk');

function makeTextBlock(text: string): Anthropic.Messages.TextBlock {
  return { type: 'text', text };
}

function makeToolUseBlock(id: string, name: string, input: Record<string, unknown>): Anthropic.Messages.ToolUseBlock {
  return { type: 'tool_use', id, name, input };
}

function makeResponse(
  content: Anthropic.Messages.ContentBlock[],
  stopReason: 'end_turn' | 'tool_use',
  inputTokens = 100,
  outputTokens = 50
) {
  return {
    content,
    model: 'claude-sonnet-4-6',
    stop_reason: stopReason,
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
  };
}

const SAMPLE_TOOL: Anthropic.Messages.Tool = {
  name: 'getNewsArticles',
  description: 'Fetch recent news articles',
  input_schema: {
    type: 'object' as const,
    properties: { hours: { type: 'number' } },
  },
};

let mockCreate: jest.Mock;

beforeEach(() => {
  _resetClientCache();
  jest.clearAllMocks();

  mockCreate = jest.fn();
  (Anthropic as jest.MockedClass<typeof Anthropic>).mockImplementation(() => ({
    messages: { create: mockCreate },
  }) as unknown as Anthropic);
});

describe('tool loop — single tool call and return', () => {
  it('calls tool once and returns final text', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_1', 'getNewsArticles', { hours: 12 })],
      'tool_use'
    );
    const finalResponse = makeResponse([makeTextBlock('Here is your news brief.')], 'end_turn');

    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalResponse);

    const toolExecutor = jest.fn().mockResolvedValue([{ headline: 'Markets up 2%' }]);

    const result = await callLLM({
      systemPrompt: 'You are Casper.',
      userMessage: 'What is in the news?',
      tools: [SAMPLE_TOOL],
      toolExecutor,
    });

    expect(toolExecutor).toHaveBeenCalledTimes(1);
    expect(toolExecutor).toHaveBeenCalledWith('getNewsArticles', { hours: 12 });
    expect(result.text).toBe('Here is your news brief.');
    expect(result.toolCalls).toEqual(['getNewsArticles']);
  });

  it('passes tool_result content back as second user message', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_2', 'getNewsArticles', {})],
      'tool_use'
    );
    const finalResponse = makeResponse([makeTextBlock('Done.')], 'end_turn');

    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalResponse);

    const toolExecutor = jest.fn().mockResolvedValue({ ok: true });

    await callLLM({
      systemPrompt: 'sys',
      userMessage: 'news?',
      tools: [SAMPLE_TOOL],
      toolExecutor,
    });

    // Second call should include the tool_result message
    const secondCall = mockCreate.mock.calls[1][0];
    const lastMessage = secondCall.messages[secondCall.messages.length - 1];
    expect(lastMessage.role).toBe('user');
    expect(Array.isArray(lastMessage.content)).toBe(true);
    expect(lastMessage.content[0].type).toBe('tool_result');
    expect(lastMessage.content[0].tool_use_id).toBe('tu_2');
  });

  it('accumulates usage across all loop iterations', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_3', 'getNewsArticles', {})],
      'tool_use',
      80,
      30
    );
    const finalResponse = makeResponse([makeTextBlock('Done.')], 'end_turn', 60, 20);

    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalResponse);

    const result = await callLLM({
      systemPrompt: 'sys',
      userMessage: 'news?',
      tools: [SAMPLE_TOOL],
      toolExecutor: jest.fn().mockResolvedValue({}),
    });

    expect(result.usage.inputTokens).toBe(140);
    expect(result.usage.outputTokens).toBe(50);
  });

  it('no toolCalls field when tools not provided', async () => {
    mockCreate.mockResolvedValueOnce(makeResponse([makeTextBlock('Hello.')], 'end_turn'));

    const result = await callLLM({
      systemPrompt: 'sys',
      userMessage: 'hi',
    });

    expect(result.toolCalls).toBeUndefined();
  });
});

describe('tool loop — max depth guard', () => {
  it('stops after MAX_TOOL_DEPTH iterations and calls final text endpoint', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_x', 'getNewsArticles', {})],
      'tool_use'
    );
    const finalTextResponse = makeResponse([makeTextBlock('Partial.')], 'end_turn');

    // 3 tool_use responses (depth 0, 1, 2) then one final text call
    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalTextResponse);

    const toolExecutor = jest.fn().mockResolvedValue({ data: 'result' });

    const result = await callLLM({
      systemPrompt: 'sys',
      userMessage: 'loop forever',
      tools: [SAMPLE_TOOL],
      toolExecutor,
    });

    // 3 tool_use calls + 1 final = 4 total API calls
    expect(mockCreate).toHaveBeenCalledTimes(4);
    expect(toolExecutor).toHaveBeenCalledTimes(3);
    expect(result.toolCalls).toHaveLength(3);
    // Final call should have no tools parameter (forcing text response)
    const finalCall = mockCreate.mock.calls[3][0];
    expect(finalCall.tools).toBeUndefined();
  });
});

describe('tool loop — tool error handling', () => {
  it('returns is_error: true in tool_result when executor throws', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_err', 'getNewsArticles', {})],
      'tool_use'
    );
    const finalResponse = makeResponse([makeTextBlock('Handled.')], 'end_turn');

    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalResponse);

    const toolExecutor = jest.fn().mockRejectedValue(new Error('MCP server unavailable'));

    const result = await callLLM({
      systemPrompt: 'sys',
      userMessage: 'news?',
      tools: [SAMPLE_TOOL],
      toolExecutor,
    });

    // Should NOT throw — error is captured in tool_result
    expect(result.text).toBe('Handled.');

    const secondCall = mockCreate.mock.calls[1][0];
    const lastMessage = secondCall.messages[secondCall.messages.length - 1];
    const toolResult = lastMessage.content[0];
    expect(toolResult.is_error).toBe(true);
    expect(toolResult.content).toContain('MCP server unavailable');
  });

  it('still records tool name in toolCalls even when executor errors', async () => {
    const toolUseResponse = makeResponse(
      [makeToolUseBlock('tu_err2', 'getNewsArticles', {})],
      'tool_use'
    );
    const finalResponse = makeResponse([makeTextBlock('Done.')], 'end_turn');

    mockCreate
      .mockResolvedValueOnce(toolUseResponse)
      .mockResolvedValueOnce(finalResponse);

    const result = await callLLM({
      systemPrompt: 'sys',
      userMessage: 'news?',
      tools: [SAMPLE_TOOL],
      toolExecutor: jest.fn().mockRejectedValue(new Error('oops')),
    });

    expect(result.toolCalls).toEqual(['getNewsArticles']);
  });
});
