'use client';

import { useCallback, useMemo, useState } from 'react';
import type { DetailedInsight, InsightTab, TimestampedActionItem } from '@/types';
import { useTranslation } from '@/lib/i18n';

interface AskInsightReply {
  id: string;
  summary: string;
  insights: DetailedInsight[];
}

interface AskActionReply {
  id: string;
  summary: string;
  actionItems: TimestampedActionItem[];
}

interface TranscriptBlock {
  timestamp: string;
  text: string;
}

interface InsightsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  nexusId?: string;
  source?: string;
  summary: string;
  detailedInsights?: DetailedInsight[];
  actionItems: string[];
  actionItemsData?: TimestampedActionItem[];
  transcript: string;
}

function getInsightsTitle(source: string | undefined, t: (key: string, params?: Record<string, string | number>) => string) {
  const normalized = (source || '').toLowerCase();

  if (normalized.includes('youtube') || normalized.includes('video')) return t('insights.titles.video');
  if (normalized.includes('pdf') || normalized.includes('document')) return t('insights.titles.document');
  if (normalized.includes('audio') || normalized.includes('zoom')) return t('insights.titles.audio');
  if (normalized.includes('prompt') || normalized.includes('text')) return t('insights.titles.prompt');
  return t('insights.titles.session');
}

function parseTranscriptBlocks(transcript: string): TranscriptBlock[] {
  if (!transcript.trim()) return [];

  return transcript
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const match = block.match(/^\[(\d{2}:\d{2}(?::\d{2})?)\]\s*([\s\S]*)$/);
      return {
        timestamp: match ? `[${match[1]}]` : '',
        text: match ? match[2].trim() : block,
      };
    });
}

function sentenceFallbackInsights(summary: string, t: (key: string, params?: Record<string, string | number>) => string): DetailedInsight[] {
  return summary
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0)
    .slice(0, 3)
    .map((sentence, index) => ({
      title: t('insights.summaryFallback.title', { index: index + 1 }),
      description: sentence,
      timestamp: '',
    }));
}

function askPlaceholder(tab: InsightTab, t: (key: string, params?: Record<string, string | number>) => string) {
  if (tab === 'actions') return t('insights.askAi.actionsPlaceholder');
  return t('insights.askAi.summaryPlaceholder');
}

function AskComposer({
  tab,
  value,
  loading,
  error,
  onChange,
  onSubmit,
  t,
}: {
  tab: InsightTab;
  value: string;
  loading: boolean;
  error: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  return (
    <div className="sticky bottom-0 z-10 rounded-[24px] border border-orange-100 bg-[linear-gradient(180deg,#fffdfb_0%,#ffffff_100%)] p-4 shadow-[0_-10px_35px_rgba(146,64,14,0.08)] backdrop-blur-xl">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex size-9 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
          <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
        </div>
        <div>
          <p className="text-sm font-semibold tracking-[-0.02em] text-slate-950">{t('insights.askAi.title')}</p>
          <p className="text-xs text-slate-500">
            {tab === 'actions'
              ? t('insights.askAi.actionsDescription')
              : t('insights.askAi.summaryDescription')}
          </p>
        </div>
      </div>

      <div className="flex items-end gap-3">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">{t('insights.askAi.title')}</span>
          <textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            rows={2}
            className="block min-h-[72px] w-full resize-none rounded-[20px] border border-orange-100 bg-[#fffaf6] px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-orange-300 focus:bg-white focus:ring-1 focus:ring-orange-300"
            placeholder={askPlaceholder(tab, t)}
          />
        </label>
        <button
          type="button"
          disabled={loading || !value.trim()}
          onClick={onSubmit}
          className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-[linear-gradient(135deg,#ea580c,#f97316)] px-4 text-sm font-medium text-white transition hover:brightness-105 disabled:cursor-not-allowed disabled:bg-slate-300 shadow-[0_12px_24px_rgba(249,115,22,0.24)]"
        >
          {loading ? (
            <span className="size-4 rounded-full border-2 border-white/50 border-t-white animate-spin" />
          ) : (
            <span className="material-symbols-outlined text-[18px]">arrow_upward</span>
          )}
          {loading ? t('insights.askAi.thinking') : t('insights.askAi.button')}
        </button>
      </div>

      {error && <p className="mt-3 text-xs font-medium text-rose-600">{error}</p>}
    </div>
  );
}

export default function InsightsPanel({
  isOpen,
  onClose,
  nexusId,
  source,
  summary,
  detailedInsights = [],
  actionItems,
  actionItemsData = [],
  transcript,
}: InsightsPanelProps) {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<InsightTab>('summary');
  const [searchQuery, setSearchQuery] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [askPrompt, setAskPrompt] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askError, setAskError] = useState('');
  const [customInsightReplies, setCustomInsightReplies] = useState<AskInsightReply[]>([]);
  const [customActionReplies, setCustomActionReplies] = useState<AskActionReply[]>([]);

  const title = getInsightsTitle(source, t);
  const transcriptBlocks = useMemo(() => parseTranscriptBlocks(transcript), [transcript]);
  const visibleTranscriptBlocks = useMemo(() => {
    if (!searchQuery.trim()) return transcriptBlocks;
    const needle = searchQuery.trim().toLowerCase();
    return transcriptBlocks.filter((block) => block.text.toLowerCase().includes(needle));
  }, [searchQuery, transcriptBlocks]);

  const visibleInsights = useMemo(() => {
    if (detailedInsights.length > 0) return detailedInsights.slice(0, 5);
    return sentenceFallbackInsights(summary, t);
  }, [detailedInsights, summary, t]);

  const visibleActionItems = useMemo(() => {
    if (actionItemsData.length > 0) return actionItemsData;
    return actionItems.map((item) => ({ text: item, timestamp: '' }));
  }, [actionItems, actionItemsData]);

  const handleCopyAll = useCallback(async () => {
    const payload = visibleActionItems
      .map((item) => (item.timestamp ? `${item.timestamp} ${item.text}` : item.text))
      .join('\n');

    if (!payload) return;

    try {
      await navigator.clipboard.writeText(payload);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2000);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 2000);
    }
  }, [visibleActionItems]);

  const handleAskAi = useCallback(async () => {
    if (!nexusId || !askPrompt.trim() || askLoading || activeTab === 'transcript') return;

    setAskLoading(true);
    setAskError('');

    try {
      const response = await fetch('/api/nexus/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nexusId,
          question: askPrompt.trim(),
          mode: activeTab === 'actions' ? 'actions' : 'summary',
        }),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        setAskError(typeof body?.error === 'string' ? body.error : t('insights.askAi.failed'));
        return;
      }

      if (activeTab === 'actions') {
        const actionReply: AskActionReply = {
          id: `${Date.now()}-actions`,
          summary: typeof body?.summary === 'string' ? body.summary : '',
          actionItems: Array.isArray(body?.actionItems) ? body.actionItems : [],
        };
        setCustomActionReplies((existing) => [...existing, actionReply]);
      } else {
        const insightReply: AskInsightReply = {
          id: `${Date.now()}-summary`,
          summary: typeof body?.summary === 'string' ? body.summary : '',
          insights: Array.isArray(body?.insights) ? body.insights : [],
        };
        setCustomInsightReplies((existing) => [...existing, insightReply]);
      }

      setAskPrompt('');
    } catch {
      setAskError(t('insights.askAi.failedBeforeResponse'));
    } finally {
      setAskLoading(false);
    }
  }, [activeTab, askLoading, askPrompt, nexusId, t]);

  const tabs: { id: InsightTab; label: string; icon: string }[] = [
    { id: 'summary', label: t('insights.tabs.summary'), icon: 'summarize' },
    { id: 'actions', label: t('insights.tabs.actions'), icon: 'check_box' },
    { id: 'transcript', label: t('insights.tabs.transcript'), icon: 'graphic_eq' },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/35 backdrop-blur-[2px] transition-all"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 right-0 z-40 flex h-full w-full max-w-[500px] flex-col border-l border-orange-100 bg-[linear-gradient(180deg,#fffdfb_0%,#fff8f1_100%)] shadow-[0_30px_80px_rgba(15,23,42,0.18)] transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="border-b border-orange-100 px-5 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex size-10 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                <span className="material-symbols-outlined text-[20px]">analytics</span>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/70">
                  {t('insights.label')}
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-[-0.03em] text-slate-950">{title}</h2>
              </div>
            </div>
            <button
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 transition-colors hover:bg-white hover:text-orange-600"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        <div className="flex border-b border-orange-100 bg-[#fff8f1]/80 px-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setAskError('');
              }}
              className={`flex flex-1 items-center justify-center gap-2 border-b-2 pb-3 pt-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-orange-500 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-orange-700'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'summary' && (
            <div className="space-y-6 pb-28">
              <section>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {t('insights.sections.keyTakeaways')}
                </h3>
                <div className="rounded-[24px] border border-orange-100 bg-[#fff8f3] p-4">
                  <p className="text-sm leading-7 text-slate-700">{summary || t('insights.empty.summary')}</p>
                </div>
              </section>

              <section>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {t('insights.sections.detailedInsights')}
                </h3>
                <div className="space-y-3">
                  {visibleInsights.length > 0 ? (
                    visibleInsights.map((insight, index) => (
                      <article
                        key={`${insight.title}-${index}`}
                        className="rounded-[22px] border border-orange-100 bg-white p-4 shadow-[0_10px_24px_rgba(249,115,22,0.06)]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            <div className="mt-2 size-2 rounded-full bg-orange-500" />
                            <div>
                              <h4 className="text-sm font-semibold text-slate-950">{insight.title}</h4>
                              <p className="mt-1 text-sm leading-6 text-slate-600">{insight.description}</p>
                            </div>
                          </div>
                          {insight.timestamp && (
                            <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                              {insight.timestamp}
                            </span>
                          )}
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="rounded-[22px] border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                      {t('insights.empty.detailedInsights')}
                    </div>
                  )}
                </div>
              </section>

              {customInsightReplies.length > 0 && (
                <section>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                    {t('insights.sections.askedAi')}
                  </h3>
                  <div className="space-y-3">
                    {customInsightReplies.map((reply) => (
                      <div key={reply.id} className="space-y-3">
                        {reply.summary && (
                          <div className="rounded-[22px] border border-orange-100 bg-[linear-gradient(180deg,#fffaf5,#ffffff)] p-4">
                            <div className="mb-2 flex items-center gap-2 text-orange-700">
                              <span className="material-symbols-outlined text-[16px]">auto_awesome</span>
                              <span className="text-xs font-semibold uppercase tracking-[0.16em]">{t('insights.sections.customInsight')}</span>
                            </div>
                            <p className="text-sm leading-6 text-slate-700">{reply.summary}</p>
                          </div>
                        )}

                        {reply.insights.map((insight, index) => (
                          <article
                            key={`${reply.id}-${insight.title}-${index}`}
                            className="rounded-[22px] border border-orange-100 bg-white p-4 shadow-[0_10px_24px_rgba(249,115,22,0.08)]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h4 className="text-sm font-semibold text-slate-950">{insight.title}</h4>
                                <p className="mt-1 text-sm leading-6 text-slate-600">{insight.description}</p>
                              </div>
                              {insight.timestamp && (
                                <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                                  {insight.timestamp}
                                </span>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <AskComposer
                tab={activeTab}
                value={askPrompt}
                loading={askLoading}
                error={askError}
                onChange={setAskPrompt}
                onSubmit={handleAskAi}
                t={t}
              />
            </div>
          )}

          {activeTab === 'actions' && (
            <div className="space-y-4 pb-28">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {t('insights.sections.actionItems')}
                </h3>
                {visibleActionItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyAll}
                    className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-[#fff8f2] hover:text-orange-700"
                  >
                    <span className="material-symbols-outlined text-[16px]">content_copy</span>
                    {copyState === 'copied' ? t('insights.copy.copied') : copyState === 'error' ? t('insights.copy.failed') : t('insights.copy.all')}
                  </button>
                )}
              </div>

              {visibleActionItems.length > 0 ? (
                visibleActionItems.map((item, index) => (
                  <div
                    key={`${item.text}-${index}`}
                    className="flex items-start gap-3 rounded-[22px] border border-orange-100 bg-white p-4 shadow-[0_10px_24px_rgba(249,115,22,0.06)]"
                  >
                    <div className="mt-1.5 size-2.5 rounded-full bg-emerald-500" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.timestamp && (
                          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                            {item.timestamp}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm font-medium leading-6 text-slate-800">{item.text}</p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm italic text-slate-500">{t('insights.empty.actionItems')}</p>
              )}

              {customActionReplies.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                    {t('insights.sections.askedAi')}
                  </h3>
                  {customActionReplies.map((reply) => (
                    <div key={reply.id} className="space-y-3">
                      {reply.summary && (
                        <div className="rounded-[22px] border border-orange-100 bg-[linear-gradient(180deg,#fffaf5,#ffffff)] p-4">
                          <div className="mb-2 flex items-center gap-2 text-orange-700">
                            <span className="material-symbols-outlined text-[16px]">bolt</span>
                            <span className="text-xs font-semibold uppercase tracking-[0.16em]">{t('insights.sections.customActionSet')}</span>
                          </div>
                          <p className="text-sm leading-6 text-slate-700">{reply.summary}</p>
                        </div>
                      )}

                      {reply.actionItems.map((item, index) => (
                        <div
                          key={`${reply.id}-${item.text}-${index}`}
                          className="flex items-start gap-3 rounded-[22px] border border-orange-100 bg-white p-4 shadow-[0_10px_24px_rgba(249,115,22,0.08)]"
                        >
                          <div className="mt-1.5 size-2.5 rounded-full bg-orange-500" />
                          <div className="min-w-0 flex-1">
                            {item.timestamp && (
                              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                                {item.timestamp}
                              </span>
                            )}
                            <p className="mt-2 text-sm font-medium leading-6 text-slate-800">{item.text}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              )}

              <AskComposer
                tab={activeTab}
                value={askPrompt}
                loading={askLoading}
                error={askError}
                onChange={setAskPrompt}
                onSubmit={handleAskAi}
                t={t}
              />
            </div>
          )}

          {activeTab === 'transcript' && (
            <div className="space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                {t('insights.sections.fullTranscript')}
              </h3>
              <div className="space-y-3">
                {visibleTranscriptBlocks.length > 0 ? (
                  visibleTranscriptBlocks.map((block, index) => (
                    <article
                      key={`${block.timestamp}-${index}`}
                      className="rounded-[22px] border border-orange-100 bg-white p-4 shadow-[0_10px_24px_rgba(249,115,22,0.06)]"
                    >
                      {block.timestamp && (
                        <div className="mb-3">
                          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700">
                            {block.timestamp}
                          </span>
                        </div>
                      )}
                      <p className="text-sm leading-7 text-slate-600">{block.text}</p>
                    </article>
                  ))
                ) : transcript ? (
                  <p className="text-sm italic text-slate-500">{t('insights.empty.transcriptSearch')}</p>
                ) : (
                  <p className="text-sm italic text-slate-500">{t('insights.empty.transcript')}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {activeTab === 'transcript' ? (
          <div className="border-t border-orange-100 bg-[#fff8f1]/80 p-4">
            <label className="relative block">
              <span className="sr-only">{t('insights.searchTranscriptSr')}</span>
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                <span className="material-symbols-outlined text-[18px]">search</span>
              </span>
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="block w-full rounded-xl border border-orange-100 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-300 focus:ring-1 focus:ring-orange-300"
                placeholder={t('insights.searchTranscript')}
                type="text"
              />
            </label>
          </div>
        ) : (
          <div className="border-t border-orange-100 bg-[#fff8f1]/80 px-4 py-3 text-xs text-slate-500">
            {t('insights.askAi.footer')}
          </div>
        )}
      </aside>
    </>
  );
}
