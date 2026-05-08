import type { GeminiMapModelPreference } from '@/lib/gemini-models';

const EXPERIMENTAL_GEMINI_MODEL_EMAILS = new Set([
  'jonhcena.guga@gmail.com',
]);

const EXCLUSIVE_EXPERIMENTAL_GEMINI_MODELS = new Set<GeminiMapModelPreference>([
  'gemini-2.5-pro',
  'gemini-3.1-pro-preview',
  'openai:gpt-4.1-mini',
  'openai:gpt-5.4-nano',
  'openai:gpt-5',
  'openai:gpt-5.1',
]);

export function canUseExperimentalGeminiModels(email: string | null | undefined) {
  return EXPERIMENTAL_GEMINI_MODEL_EMAILS.has((email ?? '').toLowerCase());
}

export function isRestrictedExperimentalGeminiModel(preference: GeminiMapModelPreference) {
  return EXCLUSIVE_EXPERIMENTAL_GEMINI_MODELS.has(preference);
}

export function canUseGeminiModelPreference(
  email: string | null | undefined,
  preference: GeminiMapModelPreference
) {
  if (!isRestrictedExperimentalGeminiModel(preference)) {
    return true;
  }

  return canUseExperimentalGeminiModels(email);
}
