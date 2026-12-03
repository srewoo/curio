// Request parameters that differ between OpenAI's classic chat models
// (GPT-4o / GPT-4.1 / gpt-5-chat) and its reasoning models (o1, o3, o4-mini,
// GPT-5). Reasoning models reject `temperature` and the old `max_tokens`, and
// spend part of `max_completion_tokens` on hidden reasoning before answering.

// o-series and GPT-5, except gpt-5-chat*, which is a classic chat model.
export const isReasoningModel = (model: string): boolean => /^(o\d|gpt-5)/.test(model) && !/^gpt-5-chat/.test(model);

// Room for hidden reasoning on top of the visible answer. Curio asks for very
// short replies (a 4-token safety verdict, a 300-token grade); without this a
// reasoning model can spend the whole allowance thinking and return nothing.
// Reasoning tokens are billed as output and counted by the session budget.
export const REASONING_HEADROOM_TOKENS = 4096;

// 'low' is accepted by every current reasoning model and keeps cost and delay
// close to a classic model for Curio's short, grounded answers.
const EFFORT = 'low';

export interface ChatParams {
  readonly max_completion_tokens: number;
  readonly temperature?: number;
  readonly reasoning_effort?: string;
}

export function chatParams(model: string, maxTokens: number, temperature: number | undefined): ChatParams {
  if (isReasoningModel(model)) {
    return { max_completion_tokens: maxTokens + REASONING_HEADROOM_TOKENS, reasoning_effort: EFFORT };
  }
  return temperature === undefined ? { max_completion_tokens: maxTokens } : { max_completion_tokens: maxTokens, temperature };
}

// Responses API (web search) spells the same ideas differently.
export function responsesParams(model: string, maxTokens: number): { max_output_tokens: number; reasoning?: { effort: string } } {
  return isReasoningModel(model)
    ? { max_output_tokens: maxTokens + REASONING_HEADROOM_TOKENS, reasoning: { effort: EFFORT } }
    : { max_output_tokens: maxTokens };
}
