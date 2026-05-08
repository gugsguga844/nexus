import { randomUUID } from 'crypto';
import {
  applyBranchColors,
  buildMindMapPrompt,
  fixEdgeHandles,
  normalizeMindMapData,
  type MindMapSourceType,
  type ReactFlowMapData,
  validateMindMapOutput,
} from '@/lib/mind-map-generation';
import { recordAiGenerationAttempt, type AiTokenUsage } from '@/lib/ai-generation-telemetry';
import type { OutputLanguage } from '@/lib/output-language';
import type { GeneratedInsights, GeminiGenerationErrorCode } from '@/lib/gemini-engine';
import { GeminiGenerationError } from '@/lib/gemini-engine';

export type OpenAIMapModelPreference =
  | 'openai:gpt-4.1-mini'
  | 'openai:gpt-5.4-nano'
  | 'openai:gpt-5'
  | 'openai:gpt-5.1';

const OPENAI_MODEL_BY_PREFERENCE: Record<OpenAIMapModelPreference, string> = {
  'openai:gpt-4.1-mini': 'gpt-4.1-mini',
  'openai:gpt-5.4-nano': 'gpt-5.4-nano',
  'openai:gpt-5': 'gpt-5',
  'openai:gpt-5.1': 'gpt-5.1',
};

const MAX_GENERATION_RETRIES = 1;

function getOpenAIMaxOutputTokens(model: string) {
  if (model === 'gpt-5' || model === 'gpt-5.1') return 24000;
  return 16000;
}

function getOpenAIReasoningConfig(model: string) {
  if (model === 'gpt-5.1' || model === 'gpt-5.4-nano') {
    return { reasoning: { effort: 'none' }, text: { verbosity: 'low' } };
  }

  if (model === 'gpt-5') {
    return { reasoning: { effort: 'minimal' }, text: { verbosity: 'low' } };
  }

  return {};
}

function buildOpenAIResponseSchema() {
  const textNodeData = {
    type: 'object',
    additionalProperties: false,
    required: ['label', 'icon', 'iconColor'],
    properties: {
      label: { type: 'string' },
      icon: { type: 'string' },
      iconColor: { type: 'string' },
    },
  };

  return {
    type: 'object',
    additionalProperties: false,
    required: ['summary', 'detailedInsights', 'actionItemsData', 'reactFlowData'],
    properties: {
      summary: { type: 'string' },
      detailedInsights: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'description', 'timestamp'],
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            timestamp: { type: 'string' },
          },
        },
      },
      actionItemsData: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['text', 'timestamp'],
          properties: {
            text: { type: 'string' },
            timestamp: { type: 'string' },
          },
        },
      },
      reactFlowData: {
        type: 'object',
        additionalProperties: false,
        required: ['nodes', 'edges'],
        properties: {
          nodes: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'type', 'position', 'data'],
              properties: {
                id: { type: 'string' },
                type: { type: 'string' },
                position: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['x', 'y'],
                  properties: {
                    x: { type: 'number' },
                    y: { type: 'number' },
                  },
                },
                data: textNodeData,
              },
            },
          },
          edges: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'source', 'target', 'type', 'style', 'sourceHandle', 'targetHandle'],
              properties: {
                id: { type: 'string' },
                source: { type: 'string' },
                target: { type: 'string' },
                type: { type: 'string' },
                style: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['stroke', 'strokeWidth'],
                  properties: {
                    stroke: { type: 'string' },
                    strokeWidth: { type: 'number' },
                  },
                },
                sourceHandle: { type: 'string' },
                targetHandle: { type: 'string' },
              },
            },
          },
        },
      },
    },
  };
}

function extractOpenAIText(data: Record<string, unknown>) {
  if (typeof data.output_text === 'string') return data.output_text;

  const output = Array.isArray(data.output) ? data.output : [];
  for (const item of output) {
    if (!item || typeof item !== 'object') continue;
    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : [];

    for (const contentItem of content) {
      if (!contentItem || typeof contentItem !== 'object') continue;
      const text = (contentItem as { text?: unknown }).text;
      if (typeof text === 'string') return text;
    }
  }

  return undefined;
}

function extractOpenAIUsage(usage: Record<string, unknown> | undefined): AiTokenUsage | undefined {
  if (!usage) return undefined;

  const inputTokens = typeof usage.input_tokens === 'number' ? usage.input_tokens : undefined;
  const outputTokens = typeof usage.output_tokens === 'number' ? usage.output_tokens : undefined;
  const totalTokens = typeof usage.total_tokens === 'number' ? usage.total_tokens : undefined;

  return { inputTokens, outputTokens, totalTokens };
}

function normalizeCandidate(
  parsed: Record<string, unknown>,
  title: string,
  text: string,
  sourceType: MindMapSourceType
) {
  const reactFlowData: ReactFlowMapData =
    parsed.reactFlowData && typeof parsed.reactFlowData === 'object'
      ? (parsed.reactFlowData as ReactFlowMapData)
      : { nodes: [], edges: [] };

  normalizeMindMapData(reactFlowData);
  reactFlowData.nodes.forEach((node) => {
    if (node.data && 'subtitle' in node.data) {
      delete node.data.subtitle;
    }
  });
  fixEdgeHandles(reactFlowData);
  applyBranchColors(reactFlowData);

  const validation = validateMindMapOutput(reactFlowData, text, sourceType);
  const actionItemsData = Array.isArray(parsed.actionItemsData) ? parsed.actionItemsData : [];
  const detailedInsights = Array.isArray(parsed.detailedInsights) ? parsed.detailedInsights : [];

  const candidate: GeneratedInsights = {
    title,
    summary: typeof parsed.summary === 'string' ? parsed.summary : '',
    detailedInsights: detailedInsights as GeneratedInsights['detailedInsights'],
    actionItemsData: actionItemsData as GeneratedInsights['actionItemsData'],
    actionItems: actionItemsData
      .map((item) => {
        if (!item || typeof item !== 'object') return '';
        const textValue = (item as { text?: unknown }).text;
        return typeof textValue === 'string' ? textValue.trim() : '';
      })
      .filter(Boolean),
    reactFlowData,
  };

  return { candidate, validation };
}

export function isOpenAIMapModelPreference(value: unknown): value is OpenAIMapModelPreference {
  return (
    value === 'openai:gpt-4.1-mini' ||
    value === 'openai:gpt-5.4-nano' ||
    value === 'openai:gpt-5' ||
    value === 'openai:gpt-5.1'
  );
}

export async function generateInsightsWithOpenAI(
  text: string,
  title: string,
  apiKey: string,
  options: {
    sourceType?: MindMapSourceType;
    outputLanguage?: OutputLanguage;
    modelPreference: OpenAIMapModelPreference;
    telemetry?: {
      userId?: string;
      sourceType?: string;
      route?: string;
      metadata?: Record<string, unknown>;
    };
  }
): Promise<GeneratedInsights> {
  const model = OPENAI_MODEL_BY_PREFERENCE[options.modelPreference];
  const sourceType = options.sourceType ?? 'general';
  const outputLanguage = options.outputLanguage ?? 'auto';
  const generationId = randomUUID();
  const maxOutputTokens = getOpenAIMaxOutputTokens(model);
  let validationFeedback: ReturnType<typeof validateMindMapOutput> | undefined;
  let compactOutput = false;
  let bestCandidate: GeneratedInsights | null = null;
  let bestValidation: ReturnType<typeof validateMindMapOutput> | null = null;
  let bestScore = -1;

  for (let attempt = 0; attempt <= MAX_GENERATION_RETRIES; attempt++) {
    const startedAt = Date.now();
    const prompt = buildMindMapPrompt({
      text,
      title,
      sourceType,
      model,
      outputLanguage,
      validationFeedback,
      compactOutput,
    });

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input: [{ role: 'user', content: prompt }],
        max_output_tokens: maxOutputTokens,
        ...getOpenAIReasoningConfig(model),
        text: {
          ...getOpenAIReasoningConfig(model).text,
          format: {
            type: 'json_schema',
            name: 'nexus_map_generation',
            strict: true,
            schema: buildOpenAIResponseSchema(),
          },
        },
      }),
    });

    if (response.status === 429 || response.status === 503) {
      await recordAiGenerationAttempt({
        generationId,
        userId: options.telemetry?.userId,
        provider: 'openai',
        model,
        requestedModel: options.modelPreference,
        sourceType: options.telemetry?.sourceType ?? sourceType,
        route: options.telemetry?.route,
        status: 'provider_busy',
        attempt,
        latencyMs: Date.now() - startedAt,
        errorCode: 'provider_busy',
        errorMessage: await response.text(),
        metadata: { ...options.telemetry?.metadata, outputLanguage, compactOutput, maxOutputTokens },
      });
      throw new GeminiGenerationError('provider_busy', 'OpenAI provider is busy or rate limited');
    }

    if (!response.ok) {
      const errBody = await response.text();
      await recordAiGenerationAttempt({
        generationId,
        userId: options.telemetry?.userId,
        provider: 'openai',
        model,
        requestedModel: options.modelPreference,
        sourceType: options.telemetry?.sourceType ?? sourceType,
        route: options.telemetry?.route,
        status: 'api_error',
        attempt,
        latencyMs: Date.now() - startedAt,
        errorCode: `http_${response.status}`,
        errorMessage: errBody,
        metadata: { ...options.telemetry?.metadata, outputLanguage, compactOutput, maxOutputTokens },
      });
      throw new GeminiGenerationError('api_error', `OpenAI API error: ${response.status} - ${errBody}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    const usage = extractOpenAIUsage(data.usage as Record<string, unknown> | undefined);
    const rawText = extractOpenAIText(data);

    if (!rawText) {
      throw new GeminiGenerationError('missing_response', 'OpenAI response missing text content');
    }

    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const { candidate, validation } = normalizeCandidate(parsed, title, text, sourceType);
      const score =
        validation.counts.totalNodes +
        validation.counts.leafNodes +
        validation.counts.subNodes * 2 -
        validation.reasons.length * 10;

      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
        bestValidation = validation;
      }

      if (!validation.ok && attempt < MAX_GENERATION_RETRIES) {
        await recordAiGenerationAttempt({
          generationId,
          userId: options.telemetry?.userId,
          provider: 'openai',
          model,
          requestedModel: options.modelPreference,
          sourceType: options.telemetry?.sourceType ?? sourceType,
          route: options.telemetry?.route,
          status: 'sparse',
          attempt,
          latencyMs: Date.now() - startedAt,
          usage,
          nodeCounts: validation.counts,
          validationReasons: validation.reasons,
          metadata: { ...options.telemetry?.metadata, outputLanguage, compactOutput, maxOutputTokens },
        });
        validationFeedback = validation;
        compactOutput = true;
        continue;
      }

      if (!validation.ok) {
        await recordAiGenerationAttempt({
          generationId,
          userId: options.telemetry?.userId,
          provider: 'openai',
          model,
          requestedModel: options.modelPreference,
          sourceType: options.telemetry?.sourceType ?? sourceType,
          route: options.telemetry?.route,
          status: 'sparse',
          attempt,
          latencyMs: Date.now() - startedAt,
          usage,
          nodeCounts: validation.counts,
          validationReasons: validation.reasons,
          metadata: { ...options.telemetry?.metadata, outputLanguage, compactOutput, maxOutputTokens },
        });
        break;
      }

      await recordAiGenerationAttempt({
        generationId,
        userId: options.telemetry?.userId,
        provider: 'openai',
        model,
        requestedModel: options.modelPreference,
        sourceType: options.telemetry?.sourceType ?? sourceType,
        route: options.telemetry?.route,
        status: 'success',
        selected: true,
        attempt,
        latencyMs: Date.now() - startedAt,
        usage,
        nodeCounts: validation.counts,
        validationReasons: validation.reasons,
        metadata: { ...options.telemetry?.metadata, outputLanguage, compactOutput, maxOutputTokens },
      });
      return candidate;
    } catch (error) {
      const code: GeminiGenerationErrorCode = error instanceof SyntaxError ? 'invalid_json' : 'api_error';
      if (attempt < MAX_GENERATION_RETRIES) {
        compactOutput = true;
        continue;
      }

      throw new GeminiGenerationError(code, error instanceof Error ? error.message : String(error));
    }
  }

  if (bestCandidate && bestValidation && sourceType !== 'prompt') return bestCandidate;

  if (bestCandidate && bestValidation) {
    const structuralFailures = bestValidation.reasons.filter((reason) =>
      reason.startsWith('Expected exactly') ||
      reason.startsWith('Only ') ||
      reason.includes('do not have any child') ||
      reason.includes('does not preserve enough explicit categories')
    );

    if (structuralFailures.length === 0) {
      return bestCandidate;
    }
  }

  throw new GeminiGenerationError(
    'quality_floor',
    bestValidation
      ? `OpenAI map remained below the minimum quality floor: ${bestValidation.reasons.join(' ')}`
      : 'OpenAI map remained below the minimum quality floor'
  );
}
