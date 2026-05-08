'use client';

import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { createClient } from '@/lib/supabase';
import {
  formatSupportAttachmentSize,
  formatSupportReplyDate,
  formatSupportRequestDate,
  getSupportStatusClasses,
  getSupportStatusLabel,
  getSupportTypeLabel,
  isSupportAttachmentAllowed,
  mapSupportRequestRow,
  SUPPORT_ATTACHMENT_MAX_FILES,
  SUPPORT_ATTACHMENT_MAX_SIZE_BYTES,
  type SupportRequestRow,
} from '@/lib/support-requests';
import { isSupportAdminEmail } from '@/lib/support-admin';
import type { SupportRequest, SupportRequestType } from '@/types';

const SUPPORT_CATEGORY_OPTIONS = {
  pt: [
    { value: 'credits', label: 'Créditos e cobrança' },
    { value: 'bug', label: 'Bug ou erro no produto' },
    { value: 'account', label: 'Conta e autenticação' },
    { value: 'export', label: 'Exportação e arquivos' },
    { value: 'other', label: 'Outro assunto' },
  ],
  en: [
    { value: 'credits', label: 'Credits and billing' },
    { value: 'bug', label: 'Bug or product error' },
    { value: 'account', label: 'Account and authentication' },
    { value: 'export', label: 'Exports and files' },
    { value: 'other', label: 'Other topic' },
  ],
} as const;

const SUGGESTION_CATEGORY_OPTIONS = {
  pt: [
    { value: 'product', label: 'Produto e roadmap' },
    { value: 'ai', label: 'IA e qualidade dos mapas' },
    { value: 'ux', label: 'UX e interface' },
    { value: 'integrations', label: 'Integrações e fontes' },
    { value: 'other', label: 'Outra sugestão' },
  ],
  en: [
    { value: 'product', label: 'Product and roadmap' },
    { value: 'ai', label: 'AI and map quality' },
    { value: 'ux', label: 'UX and interface' },
    { value: 'integrations', label: 'Integrations and sources' },
    { value: 'other', label: 'Other suggestion' },
  ],
} as const;

export default function SupportPage() {
  const { user } = useAuth();
  const { locale, t } = useTranslation();
  const supabase = useMemo(() => createClient(), []);

  const [requestType, setRequestType] = useState<SupportRequestType>('support');
  const [category, setCategory] = useState('credits');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const categoryOptions = requestType === 'support'
    ? SUPPORT_CATEGORY_OPTIONS[locale]
    : SUGGESTION_CATEGORY_OPTIONS[locale];
  const isAdmin = isSupportAdminEmail(user?.email);

  useEffect(() => {
    let cancelled = false;

    async function loadRequests() {
      if (!user) return;

      setLoadingRequests(true);
      setHistoryError(null);

      const { data, error: loadError } = await supabase
        .from('support_requests')
        .select(`
          id,
          user_id,
          type,
          category,
          subject,
          message,
          status,
          admin_reply,
          replied_at,
          created_at,
          support_request_attachments (
            id,
            request_id,
            user_id,
            file_name,
            file_size,
            content_type,
            storage_path,
            created_at
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(12);

      if (cancelled) return;

      if (loadError) {
        setRequests([]);
        setHistoryError(
          locale === 'pt'
            ? 'Não foi possível carregar seus envios agora.'
            : 'We could not load your submissions right now.'
        );
      } else {
        setRequests(((data ?? []) as SupportRequestRow[]).map(mapSupportRequestRow));
      }

      setLoadingRequests(false);
    }

    loadRequests();

    return () => {
      cancelled = true;
    };
  }, [locale, supabase, user]);

  const handleFileSelection = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (files.length === 0) return;

    const nextFiles = [...selectedFiles, ...files];
    if (nextFiles.length > SUPPORT_ATTACHMENT_MAX_FILES) {
      setSubmitError(
        locale === 'pt'
          ? `Você pode enviar no máximo ${SUPPORT_ATTACHMENT_MAX_FILES} anexos por mensagem.`
          : `You can upload up to ${SUPPORT_ATTACHMENT_MAX_FILES} attachments per message.`
      );
      return;
    }

    for (const file of files) {
      if (!isSupportAttachmentAllowed(file)) {
        setSubmitError(
          locale === 'pt'
            ? 'Use PNG, JPG, WEBP, PDF, TXT, JSON ou ZIP nos anexos.'
            : 'Use PNG, JPG, WEBP, PDF, TXT, JSON, or ZIP attachments.'
        );
        return;
      }

      if (file.size > SUPPORT_ATTACHMENT_MAX_SIZE_BYTES) {
        setSubmitError(
          locale === 'pt'
            ? 'Cada anexo pode ter no máximo 10 MB.'
            : 'Each attachment can be up to 10 MB.'
        );
        return;
      }
    }

    setSubmitError(null);
    setSelectedFiles(nextFiles);
  };

  const handleRemoveFile = (index: number) => {
    setSelectedFiles((current) => current.filter((_, currentIndex) => currentIndex !== index));
  };

  const handleSubmit = async () => {
    if (!user) return;

    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (!trimmedSubject || !trimmedMessage) {
      setFeedback(null);
      setSubmitError(
        locale === 'pt'
          ? 'Preencha o assunto e a mensagem antes de enviar.'
          : 'Please fill in both the subject and message before sending.'
      );
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setFeedback(null);

    const payload = {
      user_id: user.id,
      type: requestType,
      category,
      subject: trimmedSubject,
      message: trimmedMessage,
    };

    const { data, error: insertError } = await supabase
      .from('support_requests')
      .insert(payload)
      .select(`
        id,
        user_id,
        type,
        category,
        subject,
        message,
        status,
        admin_reply,
        replied_at,
        created_at,
        support_request_attachments (
          id,
          request_id,
          user_id,
          file_name,
          file_size,
          content_type,
          storage_path,
          created_at
        )
      `)
      .single();

    if (insertError || !data) {
      setSubmitError(
        locale === 'pt'
          ? 'Não foi possível enviar agora. Tente novamente em instantes.'
          : 'We could not send this right now. Please try again in a moment.'
      );
      setSubmitting(false);
      return;
    }

    const requestId = data.id;
    const uploadedAttachments: SupportRequestRow['support_request_attachments'] = [];

    if (selectedFiles.length > 0) {
      const uploadedPaths: string[] = [];

      for (const file of selectedFiles) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
        const storagePath = `${user.id}/${requestId}/${Date.now()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from('support-attachments')
          .upload(storagePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type,
          });

        if (uploadError) {
          setSubmitError(
            locale === 'pt'
              ? 'Seu envio foi criado, mas um anexo falhou. Tente reenviar o arquivo.'
              : 'Your request was created, but one attachment failed. Please try uploading the file again.'
          );
          break;
        }

        uploadedPaths.push(storagePath);

        uploadedAttachments.push({
          id: '',
          request_id: requestId,
          user_id: user.id,
          file_name: file.name,
          file_size: file.size,
          content_type: file.type,
          storage_path: storagePath,
          created_at: new Date().toISOString(),
        });
      }

      if (uploadedAttachments.length > 0) {
        const { data: attachmentRows, error: attachmentError } = await supabase
          .from('support_request_attachments')
          .insert(
            uploadedAttachments.map((attachment) => ({
              request_id: attachment.request_id,
              user_id: attachment.user_id,
              file_name: attachment.file_name,
              file_size: attachment.file_size,
              content_type: attachment.content_type,
              storage_path: attachment.storage_path,
            }))
          )
          .select('id, request_id, user_id, file_name, file_size, content_type, storage_path, created_at');

        if (!attachmentError && Array.isArray(attachmentRows)) {
          data.support_request_attachments = attachmentRows;
        } else if (attachmentError) {
          if (uploadedPaths.length > 0) {
            await supabase.storage.from('support-attachments').remove(uploadedPaths);
          }
          setSubmitError(
            locale === 'pt'
              ? 'Seu envio foi criado, mas os metadados dos anexos falharam. Revise no painel admin.'
              : 'Your request was created, but attachment metadata failed to save. Please review it in the admin panel.'
          );
        }
      }
    }

    const created = mapSupportRequestRow(data as SupportRequestRow);
    setRequests((current) => [created, ...current].slice(0, 12));
    setSubject('');
    setMessage('');
    setSelectedFiles([]);
    setFeedback(
      requestType === 'support'
        ? locale === 'pt'
          ? 'Sua solicitação foi enviada. Vamos analisar seu caso.'
          : 'Your support request has been submitted. We will review it.'
        : locale === 'pt'
          ? 'Sua sugestão foi registrada. Obrigado por ajudar a moldar o produto.'
          : 'Your suggestion has been recorded. Thanks for helping shape the product.'
    );
    setSubmitting(false);
  };

  const infoCards = [
    {
      icon: 'support_agent',
      title: locale === 'pt' ? 'Suporte para problemas reais' : 'Support for real issues',
      description:
        locale === 'pt'
          ? 'Use este canal quando algo der errado com créditos, geração, exportação ou autenticação.'
          : 'Use this channel when something goes wrong with credits, generation, exports, or authentication.',
    },
    {
      icon: 'lightbulb',
      title: locale === 'pt' ? 'Sugestões para o roadmap' : 'Suggestions for the roadmap',
      description:
        locale === 'pt'
          ? 'Se alguma parte do produto poderia ser melhor, queremos ouvir antes e depois do lançamento.'
          : 'If any part of the product could be better, we want to hear it before and after launch.',
    },
    {
      icon: 'history',
      title: locale === 'pt' ? 'Histórico visível para você' : 'A visible history for you',
      description:
        locale === 'pt'
          ? 'Cada envio fica registrado aqui, com status simples para você saber o que já foi visto ou resolvido.'
          : 'Each submission stays here with a simple status so you can see what has been reviewed or resolved.',
    },
  ];

  const getCategoryLabel = (type: SupportRequestType, value: string) => {
    const options = type === 'support' ? SUPPORT_CATEGORY_OPTIONS[locale] : SUGGESTION_CATEGORY_OPTIONS[locale];
    return options.find((option) => option.value === value)?.label ?? value;
  };

  const handleOpenAttachment = async (attachmentId: string) => {
    const response = await fetch(`/api/support/attachments/${attachmentId}`, { cache: 'no-store' });
    const data = await response.json().catch(() => null);

    if (!response.ok || !data?.url) {
      setHistoryError(
        data?.error ||
        (locale === 'pt'
          ? 'Não foi possível abrir o anexo agora.'
          : 'We could not open the attachment right now.')
      );
      return;
    }

    window.open(data.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-8 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-700/70">
            {t('support.sectionLabel')}
          </span>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-slate-950">
            {t('support.pageTitle')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            {t('support.pageDescription')}
          </p>
        </div>
        {isAdmin && (
          <Link
            href="/workspace/support/admin"
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="material-symbols-outlined text-[18px] text-orange-500">admin_panel_settings</span>
            {locale === 'pt' ? 'Abrir painel interno' : 'Open internal panel'}
          </Link>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-[32px] border border-orange-100 bg-white p-6 shadow-[0_24px_60px_rgba(146,64,14,0.06)]">
          <div className="flex flex-col gap-4 border-b border-orange-100 pb-6">
            <div className="inline-flex w-fit items-center rounded-full border border-orange-200 bg-[#fff8f3] p-1">
              {(['support', 'suggestion'] as SupportRequestType[]).map((type) => {
                const active = requestType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setRequestType(type);
                      const nextOptions = type === 'support'
                        ? SUPPORT_CATEGORY_OPTIONS[locale]
                        : SUGGESTION_CATEGORY_OPTIONS[locale];
                      setCategory(nextOptions[0]?.value ?? 'other');
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition-all ${
                      active
                        ? 'bg-slate-900 text-white shadow-[0_10px_24px_rgba(15,23,42,0.14)]'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {getSupportTypeLabel(type, locale)}
                  </button>
                );
              })}
            </div>

            <div>
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                {requestType === 'support' ? t('support.form.supportTitle') : t('support.form.suggestionTitle')}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {requestType === 'support'
                  ? t('support.form.supportDescription')
                  : t('support.form.suggestionDescription')}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="support-category">
                {t('support.form.category')}
              </label>
              <select
                id="support-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
              >
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="support-subject">
                {t('support.form.subject')}
              </label>
              <input
                id="support-subject"
                type="text"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                maxLength={120}
                placeholder={t('support.form.subjectPlaceholder')}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <label className="text-sm font-medium text-slate-700" htmlFor="support-message">
                  {t('support.form.message')}
                </label>
                <span className="text-xs font-medium text-slate-400">{message.length}/2500</span>
              </div>
              <textarea
                id="support-message"
                value={message}
                onChange={(event) => setMessage(event.target.value.slice(0, 2500))}
                rows={7}
                placeholder={t('support.form.messagePlaceholder')}
                className="w-full resize-none rounded-[24px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <label className="text-sm font-medium text-slate-700" htmlFor="support-attachments">
                  {locale === 'pt' ? 'Anexos' : 'Attachments'}
                </label>
                <span className="text-xs text-slate-400">
                  {selectedFiles.length}/{SUPPORT_ATTACHMENT_MAX_FILES}
                </span>
              </div>
              <input
                id="support-attachments"
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.json,.zip"
                onChange={handleFileSelection}
                className="block w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-500 file:mr-4 file:rounded-full file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white"
              />
              <p className="text-xs leading-5 text-slate-400">
                {locale === 'pt'
                  ? 'Aceita PNG, JPG, WEBP, PDF, TXT, JSON e ZIP. Até 5 anexos de 10 MB cada.'
                  : 'Accepts PNG, JPG, WEBP, PDF, TXT, JSON, and ZIP. Up to 5 attachments of 10 MB each.'}
              </p>
              {selectedFiles.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${index}`}
                      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                    >
                      <span className="material-symbols-outlined text-[18px] text-orange-500">attachment</span>
                      <span className="max-w-[180px] truncate">{file.name}</span>
                      <span className="text-xs text-slate-400">{formatSupportAttachmentSize(file.size, locale)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(index)}
                        className="text-slate-400 transition-colors hover:text-slate-700"
                        aria-label={locale === 'pt' ? 'Remover anexo' : 'Remove attachment'}
                      >
                        <span className="material-symbols-outlined text-[18px]">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(feedback || submitError) && (
              <div className={`rounded-2xl px-4 py-3 text-sm ${
                submitError
                  ? 'border border-red-200 bg-red-50 text-red-700'
                  : 'border border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}>
                {submitError || feedback}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? t('support.form.sending') : t('support.form.send')}
              </button>
              <p className="text-sm text-slate-500">
                {t('support.form.notice')}
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-6">
          <section className="rounded-[32px] border border-orange-100 bg-[linear-gradient(135deg,#fffaf6_0%,#ffffff_55%,#fff4eb_100%)] p-6 shadow-[0_24px_60px_rgba(146,64,14,0.08)]">
            <div className="space-y-3">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                {t('support.side.title')}
              </h2>
              <p className="text-sm leading-6 text-slate-500">
                {t('support.side.description')}
              </p>
            </div>

            <div className="mt-5 grid gap-3">
              {infoCards.map((card) => (
                <div
                  key={card.title}
                  className="rounded-[24px] border border-white bg-white/85 p-4 shadow-[0_14px_34px_rgba(15,23,42,0.05)]"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex size-11 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                      <span className="material-symbols-outlined text-[21px]">{card.icon}</span>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-950">{card.title}</h3>
                      <p className="mt-1 text-sm leading-6 text-slate-500">{card.description}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[32px] border border-orange-100 bg-white p-6 shadow-[0_24px_60px_rgba(146,64,14,0.06)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                  {t('support.history.title')}
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {t('support.history.description')}
                </p>
              </div>
              {requests.length > 0 && (
                <span className="rounded-full border border-orange-200 bg-[#fff8f3] px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/80">
                  {requests.length}
                </span>
              )}
            </div>

            <div className="mt-5 space-y-3">
              {loadingRequests ? (
                <div className="rounded-[24px] border border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">
                  {t('support.history.loading')}
                </div>
              ) : historyError ? (
                <div className="rounded-[24px] border border-red-200 bg-red-50 px-4 py-5 text-sm text-red-700">
                  {historyError}
                </div>
              ) : requests.length === 0 ? (
                <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-sm leading-6 text-slate-500">
                  <p className="font-medium text-slate-700">{t('support.history.emptyTitle')}</p>
                  <p className="mt-1">{t('support.history.emptyDescription')}</p>
                </div>
              ) : (
                requests.map((request) => (
                  <article
                    key={request.id}
                    className="rounded-[24px] border border-slate-200 bg-slate-50/80 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
                        {getSupportTypeLabel(request.type, locale)}
                      </span>
                      <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] ${getSupportStatusClasses(request.status)}`}>
                        {getSupportStatusLabel(request.status, locale)}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-semibold text-slate-950">{request.subject}</h3>
                    <p className="mt-1 line-clamp-3 text-sm leading-6 text-slate-500">{request.message}</p>
                    {request.adminReply && (
                      <div className="mt-3 rounded-[18px] border border-emerald-200 bg-emerald-50/80 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700/80">
                          {locale === 'pt' ? 'Resposta da equipe' : 'Team reply'}
                        </p>
                        <p className="mt-2 text-sm leading-6 text-emerald-900">{request.adminReply}</p>
                        {request.repliedAt && (
                          <p className="mt-2 text-xs uppercase tracking-[0.14em] text-emerald-700/70">
                            {locale === 'pt' ? 'Respondido em' : 'Replied on'} {formatSupportReplyDate(request.repliedAt, locale)}
                          </p>
                        )}
                      </div>
                    )}
                    {request.attachments && request.attachments.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {request.attachments.map((attachment) => (
                          <button
                            key={attachment.id}
                            type="button"
                            onClick={() => handleOpenAttachment(attachment.id)}
                            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 transition-colors hover:bg-slate-50"
                          >
                            <span className="material-symbols-outlined text-[16px] text-orange-500">attachment</span>
                            <span className="max-w-[140px] truncate">{attachment.fileName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="mt-3 text-xs uppercase tracking-[0.14em] text-slate-400">
                      {getCategoryLabel(request.type, request.category)} · {formatSupportRequestDate(request.createdAt, locale)}
                    </p>
                  </article>
                ))
              )}
            </div>

            {requests.length > 0 && (
              <div className="mt-5">
                <Link
                  href="/workspace/settings"
                  className="inline-flex items-center gap-2 text-sm font-medium text-orange-700 transition-colors hover:text-orange-800"
                >
                  <span className="material-symbols-outlined text-[18px]">settings</span>
                  {t('support.history.settingsCta')}
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
