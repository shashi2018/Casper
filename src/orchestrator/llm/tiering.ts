export type TaskType =
  | 'intent_classify'
  | 'extract'
  | 'default'
  | 'brief'
  | 'tool_routing'
  | 'complex_reasoning'
  | 'multi_step_plan';

const MODEL_MAP: Record<TaskType, string> = {
  intent_classify:   'claude-haiku-4-5-20251001',
  extract:           'claude-haiku-4-5-20251001',
  default:           'claude-sonnet-4-6',
  brief:             'claude-sonnet-4-6',
  tool_routing:      'claude-sonnet-4-6',
  complex_reasoning: 'claude-opus-4-7',
  multi_step_plan:   'claude-opus-4-7',
};

export function pickModel(taskType: TaskType): string {
  return MODEL_MAP[taskType];
}
