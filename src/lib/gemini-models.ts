export type GeminiMapModelPreference =
  | 'auto'
  | 'quality'
  | 'gemini-2.5-flash'
  | 'gemini-3-flash-preview'
  | 'gemini-2.5-pro'
  | 'gemini-3.1-pro-preview'
  | 'openai:gpt-4.1-mini'
  | 'openai:gpt-5.4-nano'
  | 'openai:gpt-5'
  | 'openai:gpt-5.1';

const GEMINI_MAP_MODEL_VALUES: GeminiMapModelPreference[] = [
  'auto',
  'quality',
  'gemini-2.5-flash',
  'gemini-3-flash-preview',
  'gemini-2.5-pro',
  'gemini-3.1-pro-preview',
  'openai:gpt-4.1-mini',
  'openai:gpt-5.4-nano',
  'openai:gpt-5',
  'openai:gpt-5.1',
];

export function isGeminiMapModelPreference(value: unknown): value is GeminiMapModelPreference {
  return typeof value === 'string' && GEMINI_MAP_MODEL_VALUES.includes(value as GeminiMapModelPreference);
}

export function parseGeminiMapModelPreference(value: unknown): GeminiMapModelPreference {
  return isGeminiMapModelPreference(value) ? value : 'auto';
}

export function getGeminiMapModelSequence(preference: GeminiMapModelPreference) {
  if (preference === 'auto') {
    return ['gemini-2.5-flash', 'gemini-3-flash-preview'];
  }

  if (preference === 'quality') {
    return ['gemini-2.5-pro', 'gemini-3.1-pro-preview'];
  }

  if (preference.startsWith('openai:')) {
    return [];
  }

  return [preference];
}

export function getGeminiMapModelOptions(locale: 'en' | 'pt', includeExperimental = false) {
  const publicOptions = [
    {
      value: 'auto' as const,
      label: locale === 'pt' ? 'Rápido' : 'Fast',
      hint:
        locale === 'pt'
          ? 'Gera mais rápido e funciona bem para mapas do dia a dia'
          : 'Generates faster and works well for everyday maps',
    },
    {
      value: 'quality' as const,
      label: locale === 'pt' ? 'Alta qualidade' : 'High quality',
      hint:
        locale === 'pt'
          ? 'Mais lento, com leitura mais profunda e mapas mais completos'
          : 'Slower, with deeper reading and more complete maps',
    },
  ];

  if (!includeExperimental) {
    return publicOptions;
  }

  return [
    ...publicOptions,
    {
      value: 'gemini-2.5-flash' as const,
      label: 'Gemini 2.5 Flash',
      hint: locale === 'pt' ? 'Seu baseline atual de melhor qualidade' : 'Your current best-quality baseline',
    },
    {
      value: 'gemini-3-flash-preview' as const,
      label: 'Gemini 3 Flash Preview',
      hint: locale === 'pt' ? 'Fallback rápido e barato' : 'Fast and lower-cost fallback',
    },
    {
      value: 'gemini-2.5-pro' as const,
      label: 'Gemini 2.5 Pro',
      hint: locale === 'pt' ? 'Teste de qualidade máxima' : 'Highest-quality test option',
    },
    {
      value: 'gemini-3.1-pro-preview' as const,
      label: 'Gemini 3.1 Pro Preview',
      hint:
        locale === 'pt'
          ? 'Novo preview Pro para comparação de qualidade'
          : 'New Pro preview for quality comparison',
    },
    {
      value: 'openai:gpt-4.1-mini' as const,
      label: 'GPT-4.1 mini',
      hint:
        locale === 'pt'
          ? 'Teste OpenAI sem etapa de raciocínio, com baixa latência'
          : 'OpenAI test without a reasoning step, tuned for lower latency',
    },
    {
      value: 'openai:gpt-5.4-nano' as const,
      label: 'GPT-5.4 nano',
      hint:
        locale === 'pt'
          ? 'Teste super rápido e barato para mapas simples'
          : 'Super-fast, low-cost test for simpler maps',
    },
    {
      value: 'openai:gpt-5' as const,
      label: 'GPT-5',
      hint:
        locale === 'pt'
          ? 'Teste de qualidade com raciocínio mínimo para reduzir latência'
          : 'Quality test with minimal reasoning to reduce latency',
    },
    {
      value: 'openai:gpt-5.1' as const,
      label: 'GPT-5.1',
      hint:
        locale === 'pt'
          ? 'Teste flagship com raciocínio desativado por padrão'
          : 'Flagship test with reasoning disabled by default',
    },
  ];
}
