import {
  generateInsightsWithGemini,
  type GeneratedInsights,
} from '@/lib/gemini-engine';
import type { GeminiMapModelPreference } from '@/lib/gemini-models';
import { generateInsightsWithOpenAI, isOpenAIMapModelPreference } from '@/lib/openai-engine';
import type { MindMapSourceType } from '@/lib/mind-map-generation';
import type { OutputLanguage } from '@/lib/output-language';

export async function generateInsightsWithSelectedModel(
  text: string,
  title: string,
  options: {
    sourceType?: MindMapSourceType;
    outputLanguage?: OutputLanguage;
    modelPreference: GeminiMapModelPreference;
    telemetry?: {
      userId?: string;
      sourceType?: string;
      route?: string;
      metadata?: Record<string, unknown>;
    };
  }
): Promise<GeneratedInsights | null> {
  if (isOpenAIMapModelPreference(options.modelPreference)) {
    const openaiKey = process.env.OPENAI_API_KEY;
    if (!openaiKey) return null;

    return generateInsightsWithOpenAI(text, title, openaiKey, {
      ...options,
      modelPreference: options.modelPreference,
    });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;

  return generateInsightsWithGemini(text, title, geminiKey, options);
}
