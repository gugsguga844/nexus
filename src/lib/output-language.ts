import type { Locale } from '@/lib/i18n';

export type OutputLanguage = 'auto' | 'en' | 'pt' | 'es' | 'fr' | 'de';

export interface OutputLanguageOption {
  value: OutputLanguage;
  label: string;
}

export function defaultOutputLanguageForLocale(locale: Locale): OutputLanguage {
  if (locale === 'pt') return 'pt';
  return 'en';
}

export function getOutputLanguageOptions(locale: Locale): OutputLanguageOption[] {
  return [
    {
      value: 'auto',
      label: locale === 'pt' ? 'Detectar automaticamente (idioma da fonte)' : 'Auto-detect (Source Language)',
    },
    { value: 'en', label: 'English' },
    { value: 'pt', label: 'Portuguese' },
    { value: 'es', label: 'Spanish' },
    { value: 'fr', label: 'French' },
    { value: 'de', label: 'German' },
  ];
}

export function getOutputLanguageInstruction(outputLanguage: OutputLanguage): string {
  switch (outputLanguage) {
    case 'en':
      return 'Generate all output in English, regardless of the source language.';
    case 'pt':
      return 'Generate all output in Portuguese, regardless of the source language.';
    case 'es':
      return 'Generate all output in Spanish, regardless of the source language.';
    case 'fr':
      return 'Generate all output in French, regardless of the source language.';
    case 'de':
      return 'Generate all output in German, regardless of the source language.';
    case 'auto':
    default:
      return 'Generate all output in the same language as the source content.';
  }
}
