import { createAdminClient } from '@/lib/supabase-server';

export type AiGenerationStatus =
  | 'success'
  | 'sparse'
  | 'provider_busy'
  | 'api_error'
  | 'invalid_json'
  | 'truncated_response'
  | 'missing_response';

export interface AiTokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  totalTokens?: number;
}

export interface AiNodeCounts {
  totalNodes?: number;
  coreNodes?: number;
  subNodes?: number;
  leafNodes?: number;
}

export interface AiGenerationTelemetryInput {
  generationId?: string;
  userId?: string | null;
  provider?: 'gemini' | 'openai';
  model: string;
  requestedModel: string;
  sourceType: string;
  route?: string;
  status: AiGenerationStatus;
  selected?: boolean;
  attempt?: number;
  providerRetryCount?: number;
  latencyMs?: number;
  usage?: AiTokenUsage;
  nodeCounts?: AiNodeCounts;
  finishReason?: string;
  errorCode?: string;
  errorMessage?: string;
  validationReasons?: string[];
  metadata?: Record<string, unknown>;
}

const GEMINI_TEXT_PRICE_PER_MILLION: Record<string, { input: number; output: number }> = {
  'gemini-2.5-flash': { input: 0.3, output: 2.5 },
  'gemini-3-flash-preview': { input: 0.5, output: 3 },
  'gemini-3.1-flash-preview': { input: 0.5, output: 3 },
  'gemini-2.5-pro': { input: 1.25, output: 10 },
  'gemini-3.1-pro-preview': { input: 2, output: 12 },
};

const OPENAI_TEXT_PRICE_PER_MILLION: Record<string, { input: number; output: number }> = {
  'gpt-4.1-mini': { input: 0.4, output: 1.6 },
  'gpt-5.4-nano': { input: 0.2, output: 1.25 },
  'gpt-5': { input: 1.25, output: 10 },
  'gpt-5.1': { input: 1.25, output: 10 },
};

function estimateTextCostUsd(model: string, usage: AiTokenUsage | undefined, provider: 'gemini' | 'openai') {
  if (!usage) return null;

  const price = provider === 'openai' ? OPENAI_TEXT_PRICE_PER_MILLION[model] : GEMINI_TEXT_PRICE_PER_MILLION[model];
  if (!price) return null;

  const inputTokens = usage.inputTokens ?? 0;
  const outputTokens = usage.outputTokens ?? 0;

  if (inputTokens <= 0 && outputTokens <= 0) return null;

  return ((inputTokens * price.input) + (outputTokens * price.output)) / 1_000_000;
}

export async function recordAiGenerationAttempt(input: AiGenerationTelemetryInput) {
  try {
    const supabaseAdmin = createAdminClient();
    const provider = input.provider ?? 'gemini';
    const estimatedCostUsd = estimateTextCostUsd(input.model, input.usage, provider);

    const { error } = await supabaseAdmin.from('ai_generation_attempts').insert({
      generation_id: input.generationId ?? undefined,
      user_id: input.userId ?? null,
      provider,
      model: input.model,
      requested_model: input.requestedModel,
      source_type: input.sourceType,
      route: input.route ?? null,
      status: input.status,
      selected: input.selected ?? false,
      attempt: input.attempt ?? 0,
      provider_retry_count: input.providerRetryCount ?? 0,
      latency_ms: input.latencyMs ?? null,
      input_tokens: input.usage?.inputTokens ?? null,
      output_tokens: input.usage?.outputTokens ?? null,
      thinking_tokens: input.usage?.thinkingTokens ?? null,
      total_tokens: input.usage?.totalTokens ?? null,
      estimated_cost_usd: estimatedCostUsd,
      node_total: input.nodeCounts?.totalNodes ?? null,
      node_core: input.nodeCounts?.coreNodes ?? null,
      node_sub: input.nodeCounts?.subNodes ?? null,
      node_leaf: input.nodeCounts?.leafNodes ?? null,
      finish_reason: input.finishReason ?? null,
      error_code: input.errorCode ?? null,
      error_message: input.errorMessage?.slice(0, 1200) ?? null,
      validation_reasons: input.validationReasons ?? [],
      metadata: input.metadata ?? {},
    });

    if (error) {
      console.error('Failed to record AI generation telemetry:', error);
    }
  } catch (error) {
    console.error('AI generation telemetry error:', error);
  }
}
