'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { isSupportAdminEmail } from '@/lib/support-admin';
import {
  formatSupportAttachmentSize,
  formatSupportReplyDate,
  formatSupportRequestDate,
  getSupportStatusClasses,
  getSupportStatusLabel,
  getSupportTypeLabel,
  mapSupportRequestRow,
  type SupportRequestRow,
} from '@/lib/support-requests';
import type { SupportRequest, SupportRequestStatus } from '@/types';

type AdminRequestRow = SupportRequestRow & {
  profiles?: {
    display_name: string | null;
    email: string | null;
  } | null;
};

const STATUS_OPTIONS: Array<SupportRequestStatus | 'all'> = ['all', 'open', 'reviewing', 'resolved', 'closed'];

const CATEGORY_LABELS = {
  pt: {
    credits: 'Créditos e cobrança',
    bug: 'Bug ou erro no produto',
    account: 'Conta e autenticação',
    export: 'Exportação e arquivos',
    product: 'Produto e roadmap',
    ai: 'IA e qualidade dos mapas',
    ux: 'UX e interface',
    integrations: 'Integrações e fontes',
    other: 'Outro',
  },
  en: {
    credits: 'Credits and billing',
    bug: 'Bug or product error',
    account: 'Account and authentication',
    export: 'Exports and files',
    product: 'Product and roadmap',
    ai: 'AI and map quality',
    ux: 'UX and interface',
    integrations: 'Integrations and sources',
    other: 'Other',
  },
} as const;

export default function SupportAdminPage() {
  const { user } = useAuth();
  const { locale } = useTranslation();

  const [statusFilter, setStatusFilter] = useState<SupportRequestStatus | 'all'>('open');
  const [requests, setRequests] = useState<Array<SupportRequest & { requesterName?: string | null; requesterEmail?: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, SupportRequestStatus>>({});

  const canAccess = useMemo(() => isSupportAdminEmail(user?.email), [user?.email]);

  const getCategoryLabel = (value: string) => {
    return CATEGORY_LABELS[locale][value as keyof (typeof CATEGORY_LABELS)[typeof locale]] ?? value;
  };

  useEffect(() => {
    if (!canAccess) return;

    let cancelled = false;

    async function loadRequests() {
      setLoading(true);
      setError(null);

      const query = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
      const response = await fetch(`/api/support/admin/requests${query}`, { cache: 'no-store' });
      const data = await response.json().catch(() => null);

      if (cancelled) return;

      if (!response.ok) {
        setRequests([]);
        setError(
          data?.error ||
          (locale === 'pt'
            ? 'Não foi possível carregar o painel de suporte agora.'
            : 'We could not load the support admin panel right now.')
        );
        setLoading(false);
        return;
      }

      const mapped = ((data?.requests ?? []) as AdminRequestRow[]).map((row) => ({
        ...mapSupportRequestRow(row),
        requesterName: row.profiles?.display_name ?? null,
        requesterEmail: row.profiles?.email ?? null,
      }));

      setRequests(mapped);
      setReplyDrafts(
        Object.fromEntries(
          mapped.map((request) => [request.id, request.adminReply ?? ''])
        )
      );
      setStatusDrafts(
        Object.fromEntries(
          mapped.map((request) => [request.id, request.status])
        )
      );
      setLoading(false);
    }

    loadRequests();

    return () => {
      cancelled = true;
    };
  }, [canAccess, locale, statusFilter]);

  const handleStatusChange = async (requestId: string, status: SupportRequestStatus) => {
    setUpdatingId(requestId);
    const adminReply = replyDrafts[requestId] ?? '';
    const response = await fetch(`/api/support/admin/requests/${requestId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, adminReply }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.request) {
      setError(
        data?.error ||
        (locale === 'pt'
          ? 'Não foi possível atualizar o status agora.'
          : 'We could not update the status right now.')
      );
      setUpdatingId(null);
      return;
    }

    const row = data.request as AdminRequestRow;
    const updated = {
      ...mapSupportRequestRow(row),
      requesterName: row.profiles?.display_name ?? null,
      requesterEmail: row.profiles?.email ?? null,
    };

    setRequests((current) => current.map((item) => (item.id === requestId ? updated : item)));
    setReplyDrafts((current) => ({
      ...current,
      [requestId]: updated.adminReply ?? '',
    }));
    setStatusDrafts((current) => ({
      ...current,
      [requestId]: updated.status,
    }));
    setUpdatingId(null);
  };

  const handleOpenAttachment = async (attachmentId: string) => {
    const response = await fetch(`/api/support/attachments/${attachmentId}`, { cache: 'no-store' });
    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.url) {
      setError(
        data?.error ||
        (locale === 'pt'
          ? 'Não foi possível abrir o anexo agora.'
          : 'We could not open the attachment right now.')
      );
      return;
    }

    window.open(data.url, '_blank', 'noopener,noreferrer');
  };

  if (!canAccess) {
    return (
      <div className="p-6 lg:p-8">
        <div className="rounded-[30px] border border-red-200 bg-white p-6 shadow-[0_20px_50px_rgba(239,68,68,0.06)]">
          <h1 className="text-2xl font-semibold tracking-[-0.04em] text-slate-950">
            {locale === 'pt' ? 'Acesso restrito' : 'Restricted access'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {locale === 'pt'
              ? 'Este painel é visível apenas para contas administrativas autorizadas.'
              : 'This panel is visible only to authorized administrative accounts.'}
          </p>
          <Link
            href="/workspace/support"
            className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-orange-700 transition-colors hover:text-orange-800"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            {locale === 'pt' ? 'Voltar para suporte' : 'Back to support'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-700/70">
            {locale === 'pt' ? 'Painel interno' : 'Internal panel'}
          </span>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-slate-950">
            {locale === 'pt' ? 'Suporte e sugestões recebidos.' : 'Incoming support and suggestions.'}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            {locale === 'pt'
              ? 'Use este painel para acompanhar solicitações reais do lançamento, revisar anexos e mover cada item entre aberto, em análise e resolvido.'
              : 'Use this panel to review real launch feedback, inspect attachments, and move each item between open, reviewing, and resolved.'}
          </p>
        </div>

        <Link
          href="/workspace/support"
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          {locale === 'pt' ? 'Voltar para suporte' : 'Back to support'}
        </Link>
      </div>

      <section className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_OPTIONS.map((status) => {
            const active = statusFilter === status;
            const label = status === 'all'
              ? locale === 'pt' ? 'Todos' : 'All'
              : getSupportStatusLabel(status, locale);

            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mt-6 space-y-4">
          {loading ? (
            <div className="rounded-[24px] border border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
              {locale === 'pt' ? 'Carregando chamados e sugestões...' : 'Loading support requests and suggestions...'}
            </div>
          ) : requests.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-sm text-slate-500">
              {locale === 'pt' ? 'Nenhum item encontrado para este filtro.' : 'No items found for this filter.'}
            </div>
          ) : (
            requests.map((request) => (
              <article
                key={request.id}
                className="rounded-[26px] border border-slate-200 bg-slate-50/80 p-5"
              >
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                        {getSupportTypeLabel(request.type, locale)}
                      </span>
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${getSupportStatusClasses(request.status)}`}>
                        {getSupportStatusLabel(request.status, locale)}
                      </span>
                    </div>

                    <h2 className="mt-3 text-lg font-semibold tracking-[-0.03em] text-slate-950">{request.subject}</h2>
                    <p className="mt-2 text-sm leading-7 text-slate-600">{request.message}</p>

                    <div className="mt-4 grid gap-2 text-sm text-slate-500 lg:grid-cols-2">
                      <p>
                        <span className="font-medium text-slate-700">{locale === 'pt' ? 'Conta:' : 'Account:'}</span>{' '}
                        {request.requesterName || request.requesterEmail || request.userId}
                      </p>
                      <p>
                        <span className="font-medium text-slate-700">{locale === 'pt' ? 'Email:' : 'Email:'}</span>{' '}
                        {request.requesterEmail || '—'}
                      </p>
                      <p>
                        <span className="font-medium text-slate-700">{locale === 'pt' ? 'Categoria:' : 'Category:'}</span>{' '}
                        {getCategoryLabel(request.category)}
                      </p>
                      <p>
                        <span className="font-medium text-slate-700">{locale === 'pt' ? 'Enviado em:' : 'Submitted at:'}</span>{' '}
                        {formatSupportRequestDate(request.createdAt, locale)}
                      </p>
                    </div>

                    {request.attachments && request.attachments.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                          {locale === 'pt' ? 'Anexos' : 'Attachments'}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {request.attachments.map((attachment) => (
                            <button
                              key={attachment.id}
                              type="button"
                              onClick={() => handleOpenAttachment(attachment.id)}
                              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                            >
                              <span className="material-symbols-outlined text-[18px] text-orange-500">attachment</span>
                              <span className="max-w-[180px] truncate">{attachment.fileName}</span>
                              <span className="text-xs text-slate-400">
                                {formatSupportAttachmentSize(attachment.fileSize, locale)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-4 rounded-[22px] border border-slate-200 bg-white px-4 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                          {locale === 'pt' ? 'Devolutiva ao usuário' : 'Reply to user'}
                        </p>
                        {request.repliedAt && request.adminReply && (
                          <span className="text-xs text-slate-400">
                            {locale === 'pt' ? 'Última resposta:' : 'Last reply:'} {formatSupportReplyDate(request.repliedAt, locale)}
                          </span>
                        )}
                      </div>
                      <textarea
                        value={replyDrafts[request.id] ?? ''}
                        onChange={(event) =>
                          setReplyDrafts((current) => ({
                            ...current,
                            [request.id]: event.target.value,
                          }))
                        }
                        rows={4}
                        placeholder={
                          locale === 'pt'
                            ? 'Ex.: Identificamos o problema e reembolsamos 3 créditos. A correção já entrou em produção.'
                            : 'e.g. We identified the issue and refunded 3 credits. The fix is already in production.'
                        }
                        className="mt-3 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
                      />
                    </div>
                  </div>

                  <div className="w-full xl:w-56">
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                      {locale === 'pt' ? 'Mover status' : 'Move status'}
                    </label>
                    <select
                      value={statusDrafts[request.id] ?? request.status}
                      onChange={(event) =>
                        setStatusDrafts((current) => ({
                          ...current,
                          [request.id]: event.target.value as SupportRequestStatus,
                        }))
                      }
                      disabled={updatingId === request.id}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {STATUS_OPTIONS.filter((option): option is SupportRequestStatus => option !== 'all').map((status) => (
                        <option key={status} value={status}>
                          {getSupportStatusLabel(status, locale)}
                        </option>
                      ))}
                    </select>
                    {updatingId === request.id && (
                      <p className="mt-2 text-xs text-slate-400">
                        {locale === 'pt' ? 'Salvando alteração...' : 'Saving change...'}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStatusChange(request.id, statusDrafts[request.id] ?? request.status)}
                      disabled={updatingId === request.id}
                      className="mt-3 inline-flex w-full items-center justify-center rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {updatingId === request.id
                        ? locale === 'pt'
                          ? 'Salvando...'
                          : 'Saving...'
                        : locale === 'pt'
                          ? 'Salvar devolutiva'
                          : 'Save reply'}
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
