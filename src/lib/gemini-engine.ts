/**
 * Shared Gemini mind map generation engine.
 *
 * Used by both /api/process-text and /api/generate/youtube
 * to produce a structured JSON with summary, action items,
 * and two-sided React Flow mind map data.
 */
import {
  applyBranchColors,
  buildMindMapPrompt,
  buildMindMapResponseSchema,
  fixEdgeHandles,
  normalizeMindMapData,
  type MindMapSourceType,
  type ReactFlowMapData,
  validateMindMapOutput,
} from '@/lib/mind-map-generation';
import type { OutputLanguage } from '@/lib/output-language';

export { applyBranchColors } from '@/lib/mind-map-generation';

export interface GeneratedInsights {
  title: string;
  summary: string;
  detailedInsights: Array<{
    title: string;
    description: string;
    timestamp: string;
  }>;
  actionItems: string[];
  actionItemsData: Array<{
    text: string;
    timestamp: string;
  }>;
  reactFlowData: { nodes: object[]; edges: object[] };
}

export type GeminiGenerationErrorCode =
  | 'provider_busy'
  | 'api_error'
  | 'missing_response'
  | 'truncated_response'
  | 'invalid_json';

export class GeminiGenerationError extends Error {
  code: GeminiGenerationErrorCode;

  constructor(code: GeminiGenerationErrorCode, message: string) {
    super(message);
    this.name = 'GeminiGenerationError';
    this.code = code;
  }
}

/**
 * Generate a two-sided mind map from text using Gemini.
 *
 * @param text - The input text (transcript, prompt, etc.)
 * @param title - The title for the core node
 * @param apiKey - Gemini API key
 */
export async function generateInsightsWithGemini(
  text: string,
  title: string,
  apiKey: string,
  options?: { sourceType?: MindMapSourceType; outputLanguage?: OutputLanguage }
): Promise<GeneratedInsights> {
  const sourceType = options?.sourceType ?? 'general';
  const outputLanguage = options?.outputLanguage ?? 'auto';
  const MAX_RETRIES = 1;
  const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-3-flash-preview'];
  let bestCandidate: GeneratedInsights | null = null;
  let bestCandidateScore = -1;

  for (const model of GEMINI_MODELS) {
    let validationFeedback:
      | ReturnType<typeof validateMindMapOutput>
      | undefined;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const prompt = buildMindMapPrompt({
        text,
        title,
        sourceType,
        model,
        outputLanguage,
        validationFeedback,
      });

      const payload = {
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 8192,
          thinkingConfig: { thinkingBudget: 0 },
          responseMimeType: 'application/json',
          responseSchema: buildMindMapResponseSchema(),
        },
      };

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
        encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (response.status === 503) {
        console.warn(`Gemini model ${model} returned 503 (high demand), trying next model...`);
        break; // Break inner retry loop, try next model
      }

      if (!response.ok) {
        const errBody = await response.text();
        throw new GeminiGenerationError('api_error', `Gemini API error: ${response.status} — ${errBody}`);
      }

      const data = await response.json();
      const candidate = data?.candidates?.[0];
      const rawText: string | undefined = candidate?.content?.parts?.[0]?.text;

      if (!rawText) {
        throw new GeminiGenerationError('missing_response', 'Gemini response missing text content');
      }

      // Check if response was truncated
      const finishReason = candidate?.finishReason;
      if (finishReason === 'MAX_TOKENS' && attempt < MAX_RETRIES) {
        console.warn(`Gemini response truncated (MAX_TOKENS), retrying... (attempt ${attempt + 1})`);
        continue;
      }
      if (finishReason === 'MAX_TOKENS') {
        throw new GeminiGenerationError(
          'truncated_response',
          `Gemini response remained truncated after ${MAX_RETRIES + 1} attempts`
        );
      }

      try {
        const parsed = JSON.parse(rawText);
        const reactFlowData: ReactFlowMapData = parsed.reactFlowData || { nodes: [], edges: [] };

        // Normalize model-specific node type labels before downstream logic.
        normalizeMindMapData(reactFlowData);

        // Initial map generation should stay keyword-focused and compact.
        reactFlowData.nodes.forEach((node) => {
          if (node.data && 'subtitle' in node.data) {
            delete node.data.subtitle;
          }
        });

        // Deterministically fix edge handles based on node positions
        fixEdgeHandles(reactFlowData);

        // Apply branch colors for visual grouping
        applyBranchColors(reactFlowData);

        const validation = validateMindMapOutput(reactFlowData, text, sourceType);
        const candidate: GeneratedInsights = {
          title,
          summary: parsed.summary || '',
          detailedInsights: Array.isArray(parsed.detailedInsights) ? parsed.detailedInsights : [],
          actionItemsData: Array.isArray(parsed.actionItemsData) ? parsed.actionItemsData : [],
          actionItems: Array.isArray(parsed.actionItemsData)
            ? parsed.actionItemsData
              .map((item) => (typeof item?.text === 'string' ? item.text.trim() : ''))
              .filter(Boolean)
            : [],
          reactFlowData,
        };

        const candidateScore =
          validation.counts.totalNodes +
          validation.counts.leafNodes +
          validation.counts.subNodes * 2 -
          validation.reasons.length * 10;

        if (candidateScore > bestCandidateScore) {
          bestCandidateScore = candidateScore;
          bestCandidate = candidate;
        }

        if (!validation.ok && attempt < MAX_RETRIES) {
          console.warn(`Mind map output from ${model} was too sparse, retrying with stronger guidance:`, validation.reasons);
          validationFeedback = validation;
          continue;
        }

        if (!validation.ok) {
          console.warn(`Mind map output from ${model} remained sparse after retry:`, validation.reasons);
          break;
        }

        return candidate;
      } catch (parseErr) {
        if (attempt < MAX_RETRIES) {
          console.warn(`Gemini JSON parse failed, retrying... (attempt ${attempt + 1}):`, parseErr);
          continue;
        }
        throw new GeminiGenerationError(
          'invalid_json',
          `Failed to parse Gemini response after ${MAX_RETRIES + 1} attempts: ${parseErr}`
        );
      }
    }
  }

  if (bestCandidate) {
    console.warn('Returning the best available mind map candidate after sparse-output retries were exhausted.');
    return bestCandidate;
  }

  throw new GeminiGenerationError(
    'provider_busy',
    'Gemini generation failed — all models returned 503 or failed after retries'
  );
}

/** Demo fallback when no API key is set */
export function getDemoResponse(title: string, text: string) {
  const data = {
    title,
    duration: '00:00',
    transcript: text,
    summary: 'Demo summary (set GEMINI_API_KEY to enable AI).',
    detailedInsights: [
      { title: 'Kickoff', description: 'The session opens with a clear framing of the core topic.', timestamp: '[00:00]' },
      { title: 'Main thread', description: 'Early discussion introduces the primary structure of the conversation.', timestamp: '[00:15]' },
      { title: 'Key moment', description: 'A concrete point is raised that helps anchor the rest of the map.', timestamp: '[01:00]' },
    ],
    actionItems: ['Demo action item 1', 'Demo action item 2'],
    actionItemsData: [
      { text: 'Demo action item 1', timestamp: '[00:15]' },
      { text: 'Demo action item 2', timestamp: '[01:00]' },
    ],
    reactFlowData: {
      nodes: [
        {
          id: 'core',
          type: 'core',
          position: { x: 0, y: 0 },
          data: { label: title, icon: 'rocket_launch' },
        },
        {
          id: 'sub-1',
          type: 'sub',
          position: { x: 500, y: -60 },
          data: { label: 'Key Points', icon: 'lightbulb', iconColor: 'text-purple-500' },
        },
        {
          id: 'sub-2',
          type: 'sub',
          position: { x: -500, y: -60 },
          data: { label: 'Details', icon: 'analytics', iconColor: 'text-blue-500' },
        },
        {
          id: 'leaf-1',
          type: 'leaf',
          position: { x: 900, y: -80 },
          data: { label: 'First point' },
        },
        {
          id: 'leaf-2',
          type: 'leaf',
          position: { x: -900, y: -80 },
          data: { label: 'Second point' },
        },
      ],
      edges: [
        { id: 'e-core-sub-1', source: 'core', target: 'sub-1', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-right', targetHandle: 'target-left' },
        { id: 'e-core-sub-2', source: 'core', target: 'sub-2', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-left', targetHandle: 'target-right' },
        { id: 'e-sub-1-leaf-1', source: 'sub-1', target: 'leaf-1', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-right', targetHandle: 'target-left' },
        { id: 'e-sub-2-leaf-2', source: 'sub-2', target: 'leaf-2', type: 'default', style: { stroke: '#94a3b8', strokeWidth: 2 }, sourceHandle: 'source-left', targetHandle: 'target-right' },
      ],
    },
  };
  applyBranchColors(data.reactFlowData);
  return data;
}
