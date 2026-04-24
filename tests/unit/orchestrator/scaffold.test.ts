import { pickModel } from '../../../src/orchestrator/llm/tiering';

describe('orchestrator scaffold', () => {
  it('pickModel returns correct model for each tier', () => {
    expect(pickModel('intent_classify')).toBe('claude-haiku-4-5-20251001');
    expect(pickModel('extract')).toBe('claude-haiku-4-5-20251001');
    expect(pickModel('default')).toBe('claude-sonnet-4-6');
    expect(pickModel('brief')).toBe('claude-sonnet-4-6');
    expect(pickModel('tool_routing')).toBe('claude-sonnet-4-6');
    expect(pickModel('complex_reasoning')).toBe('claude-opus-4-7');
    expect(pickModel('multi_step_plan')).toBe('claude-opus-4-7');
  });
});
