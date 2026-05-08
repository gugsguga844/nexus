import type { Locale } from '@/lib/i18n';

export type CreditTransaction = {
  id: number;
  amount: number;
  balance_after: number;
  reason: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

export function formatCreditActivityLabel(
  reason: string,
  metadata: Record<string, unknown> | null,
  locale: Locale
) {
  const labels: Record<string, { en: string; pt: string }> = {
    stripe_checkout: { en: 'Credit package purchased', pt: 'Pacote de créditos comprado' },
    verification_bonus: { en: 'Identity verification bonus', pt: 'Bônus por verificação de identidade' },
    export_charge: { en: 'Map export', pt: 'Exportação do mapa' },
    generate_from_prompt: { en: 'Created from prompt', pt: 'Criação por prompt' },
    generate_from_pdf: { en: 'Created from PDF', pt: 'Criação por PDF' },
    generate_from_audio: { en: 'Created from audio', pt: 'Criação por áudio' },
    generate_from_youtube: { en: 'Created from YouTube', pt: 'Criação por YouTube' },
    generate_from_web: { en: 'Created from web page', pt: 'Criação por página web' },
    ask_node_ai: { en: 'Ask AI on node', pt: 'Perguntar para IA no nó' },
    ask_nexus_ai: { en: 'Ask AI in insights', pt: 'Perguntar para IA nos insights' },
    ask_nexus_ai_refund: { en: 'Ask AI refund', pt: 'Reembolso do Perguntar para IA' },
    expand_node_ai: { en: 'AI node expansion', pt: 'Expansão de nó com IA' },
    generate_subtitle_ai: { en: 'AI subtitle generation', pt: 'Geração de subtítulo com IA' },
  };

  const base = labels[reason]?.[locale] ?? (locale === 'pt' ? 'Movimento de créditos' : 'Credit activity');

  if (reason === 'export_charge' && typeof metadata?.format === 'string') {
    return `${base} · ${String(metadata.format).toUpperCase()}`;
  }

  if (reason === 'stripe_checkout' && typeof metadata?.packageId === 'string') {
    const packageName = String(metadata.packageId);
    return `${base} · ${packageName.charAt(0).toUpperCase()}${packageName.slice(1)}`;
  }

  return base;
}

export function formatCreditActivityNote(tx: CreditTransaction, locale: Locale) {
  const formatter = new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return locale === 'pt'
    ? `${formatter.format(new Date(tx.created_at))} · Saldo após ação: ${tx.balance_after}`
    : `${formatter.format(new Date(tx.created_at))} · Balance after action: ${tx.balance_after}`;
}
