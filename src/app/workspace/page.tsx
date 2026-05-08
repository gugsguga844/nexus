'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { createNexus, deleteNexus, getUserNexusCount, getUserNexusList } from '@/lib/database';
import type { NexusDocument } from '@/types';
import InsufficientCreditsModal from '@/components/InsufficientCreditsModal';
import OnboardingVerificationModal from '@/components/OnboardingVerificationModal';
import { readIntent, readIntentFile, clearAllIntents } from '@/lib/action-intent';
import { useTranslation } from '@/lib/i18n';
import {
  defaultOutputLanguageForLocale,
  type OutputLanguage,
} from '@/lib/output-language';
import type { GeminiMapModelPreference } from '@/lib/gemini-models';
import { canUseExperimentalGeminiModels } from '@/lib/experimental-access';
import OutputLanguageMenu from '@/components/workspace/OutputLanguageMenu';
import ExperimentalModelMenu from '@/components/workspace/ExperimentalModelMenu';

function onboardingDismissedKey(userId: string) {
  return `nexusmap:onboarding_dismissed:${userId}`;
}

function justSignedUpKey(userId: string) {
  return `nexusmap:just_signed_up:${userId}`;
}

const sourceStyles: Record<string, { badge: string; icon: string; gradient: string }> = {
  audio: {
    badge: 'bg-sky-50 text-sky-700 border-sky-100',
    icon: 'audio_file',
    gradient: 'from-sky-200 to-blue-100',
  },
  document: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    icon: 'description',
    gradient: 'from-emerald-200 to-teal-100',
  },
  prompt: {
    badge: 'bg-orange-50 text-orange-700 border-orange-100',
    icon: 'chat_bubble',
    gradient: 'from-orange-200 to-rose-100',
  },
  nexus: {
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: 'account_tree',
    gradient: 'from-slate-200 to-slate-100',
  },
  web: {
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-100',
    icon: 'language',
    gradient: 'from-cyan-200 to-sky-100',
  },
};

const NEXUS_PAGE_SIZE = 6;

function progressStatusKey(progress: number) {
  if (progress < 30) return 'workspace.progress.sendingToAi';
  if (progress < 70) return 'workspace.progress.generatingMindMap';
  if (progress < 95) return 'workspace.progress.buildingStructure';
  return 'workspace.progress.almostDone';
}

function isYouTubeUrl(value: string) {
  try {
    const parsed = new URL(value);
    return /(^|\.)youtube\.com$/i.test(parsed.hostname) || /^youtu\.be$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export default function WorkspaceLibrary() {
  const { user, identityVerified, credits } = useAuth();
  const { locale, t } = useTranslation();
  const searchParams = useSearchParams();
  const intentHydrated = useRef(false);
  const intentAutoExecRef = useRef<'prompt' | 'youtube' | 'file' | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [nexusList, setNexusList] = useState<NexusDocument[]>([]);
  const [nexusTotal, setNexusTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processError, setProcessError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'prompt' | 'files' | 'web'>('prompt');
  const [promptText, setPromptText] = useState('');
  const [urlText, setUrlText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [youtubeStage, setYoutubeStage] = useState<'idle' | 'extracting' | 'generating'>('idle');
  const [creditModal, setCreditModal] = useState<{ open: boolean; creditsRequired?: number; creditsAvailable?: number }>({ open: false });
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [outputLanguage, setOutputLanguage] = useState<OutputLanguage>(() => defaultOutputLanguageForLocale(locale));
  const [modelPreference, setModelPreference] = useState<GeminiMapModelPreference>('auto');
  const canUseExperimentalModels = canUseExperimentalGeminiModels(user?.email);

  useEffect(() => {
    setOutputLanguage(defaultOutputLanguageForLocale(locale));
  }, [locale]);

  useEffect(() => {
    if (!processing) return;

    const interval = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 96) return current;

        const increment = current < 55 ? 1.5 : current < 82 ? 0.8 : 0.35;
        return Math.min(96, current + increment);
      });
    }, 900);

    return () => window.clearInterval(interval);
  }, [processing]);

  const localizeProcessError = useCallback(
    (message: string | null | undefined, fallbackKey: string) => {
      const normalized = (message || '').toLowerCase();

      if (!normalized) return t(fallbackKey);
      if (normalized.includes('heavy demand') || normalized.includes('under heavy demand') || normalized.includes('provider_busy')) {
        return t('workspace.errors.aiBusy');
      }
      if (normalized.includes('incomplete response') || normalized.includes('invalid_json') || normalized.includes('truncated')) {
        return t('workspace.errors.aiIncomplete');
      }
      if (normalized.includes('too shallow') || normalized.includes('quality_floor')) {
        return t('workspace.errors.aiTooShallow');
      }
      if (normalized.includes('not available for your account')) {
        return t('workspace.errors.modelUnavailable');
      }
      if (normalized.includes('too many')) {
        return t('workspace.errors.rateLimited');
      }
      if (normalized.includes('unauthorized')) {
        return t('workspace.errors.unauthorized');
      }
      if (normalized.includes('transcript not available')) {
        return t('workspace.errors.transcriptUnavailable');
      }
      if (normalized.includes('no clear speech')) {
        return t('workspace.errors.noClearSpeech');
      }
      if (normalized.includes('pdf file is too large')) {
        return t('workspace.errors.pdfTooLarge');
      }
      if (normalized.includes('audio file is too large')) {
        return t('workspace.errors.audioTooLarge');
      }
      if (normalized.includes('no text could be extracted')) {
        return t('workspace.errors.emptyPdf');
      }
      if (normalized.includes('failed to read pdf')) {
        return t('workspace.errors.readPdf');
      }
      if (normalized.includes('extract enough readable text') || normalized.includes('requires login') || normalized.includes('block bots')) {
        return t('workspace.errors.webUnreadable');
      }
      if (normalized.includes('valid public web page url') || normalized.includes('web page url')) {
        return t('workspace.errors.invalidWebUrl');
      }
      if (normalized.includes('web page processing failed')) {
        return t('workspace.errors.processWeb');
      }

      return message || t(fallbackKey);
    },
    [t]
  );

  useEffect(() => {
    if (!user) return;
    if (identityVerified) return;
    if (typeof window === 'undefined') return;

    const dismissed = localStorage.getItem(onboardingDismissedKey(user.id));
    if (dismissed) return;

    const justSignedUp = localStorage.getItem(justSignedUpKey(user.id));
    if (!justSignedUp) return;

    localStorage.removeItem(justSignedUpKey(user.id));
    setShowOnboarding(true);
  }, [user, identityVerified]);

  const handleBrowse = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      if (!user || processing) return;
      setProcessing(true);
      setProgress(10);
      setProcessError(null);
      try {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const isAudio = file.type.startsWith('audio/');

        if (!isPdf && !isAudio) {
          throw new Error(t('workspace.errors.unsupportedFile'));
        }

        const formData = new FormData();
        setProgress(30);

        let apiUrl: string;
        if (isPdf) {
          formData.append('file', file);
          apiUrl = '/api/generate/pdf';
        } else {
          formData.append('audio', file);
          apiUrl = '/api/process';
        }
        formData.append('outputLanguage', outputLanguage);
        formData.append('modelPreference', modelPreference);

        const response = await fetch(apiUrl, {
          method: 'POST',
          body: formData,
        });

        setProgress(70);

        if (!response.ok) {
          const body = await response.json().catch(() => null);
          if (response.status === 402 && body) {
            setCreditModal({ open: true, creditsRequired: body.creditsRequired, creditsAvailable: body.creditsAvailable });
            setProgress(0);
            setProcessing(false);
            return;
          }
          throw new Error(body?.error || t('workspace.errors.processFile'));
        }

        const result = await response.json();
        setProgress(90);

        const docTitle = result.title || file.name.replace(/\.pdf$/i, '');
        const source = isPdf ? 'PDF Document' : file.type.includes('zoom') ? 'Zoom Audio' : 'Uploaded Audio';

        const nexusId = await createNexus(user.id, {
          title: docTitle,
          duration: result.duration || '00:00',
          pageCount: typeof result.pageCount === 'number' ? result.pageCount : undefined,
          source,
          summary: result.summary || '',
          detailedInsights: result.detailedInsights || [],
          actionItems: result.actionItems || [],
          actionItemsData: result.actionItemsData || [],
          transcript: result.transcript || '',
          reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
          status: 'completed',
        });

        setProgress(100);
        window.location.href = `/nexus/${nexusId}`;
      } catch (err) {
        setProcessError(localizeProcessError(err instanceof Error ? err.message : null, 'workspace.errors.processFile'));
        setProgress(0);
        setProcessing(false);
      }
    },
    [localizeProcessError, modelPreference, outputLanguage, processing, t, user]
  );

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files || []);
    if (!dropped.length) return;
    setSelectedFiles(dropped);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) setSelectedFiles(files);
    e.target.value = '';
  }, []);

  const handleProcessSelectedFiles = useCallback(async () => {
    const file = selectedFiles[0];
    if (!file) return;
    await processFile(file);
  }, [processFile, selectedFiles]);

  const handleGenerateFromPrompt = useCallback(async () => {
    if (!user || processing) return;
    const text = promptText.trim();
    if (!text) return;
    setProcessing(true);
    setProgress(10);
    setProcessError(null);
    try {
      setProgress(30);
      const response = await fetch('/api/process-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, outputLanguage, modelPreference }),
      });

      setProgress(70);

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (response.status === 402 && body) {
          setCreditModal({ open: true, creditsRequired: body.creditsRequired, creditsAvailable: body.creditsAvailable });
          setProgress(0);
          setProcessing(false);
          return;
        }
        throw new Error(body?.error || t('workspace.errors.processPrompt'));
      }

      const result = await response.json();
      setProgress(90);

      const nexusId = await createNexus(user.id, {
        title: result.title || 'Text Prompt',
        duration: result.duration || '00:00',
        source: 'Text Prompt',
        summary: result.summary || '',
        detailedInsights: result.detailedInsights || [],
        actionItems: result.actionItems || [],
        actionItemsData: result.actionItemsData || [],
        transcript: result.transcript || text,
        reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
        status: 'completed',
      });

      setProgress(100);
      window.location.href = `/nexus/${nexusId}`;
    } catch (err) {
      setProcessError(localizeProcessError(err instanceof Error ? err.message : null, 'workspace.errors.processPrompt'));
      setProgress(0);
      setProcessing(false);
    }
  }, [localizeProcessError, modelPreference, outputLanguage, processing, promptText, t, user]);

  const handleProcessUrl = useCallback(async () => {
    if (!user || processing) return;
    const u = urlText.trim();
    if (!u) return;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(u);
    } catch {
      setProcessError(t('workspace.errors.invalidWebUrl'));
      return;
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      setProcessError(t('workspace.errors.invalidWebUrl'));
      return;
    }

    const isYouTube = isYouTubeUrl(u);

    setProcessing(true);
    setProgress(10);
    setProcessError(null);
    setYoutubeStage('extracting');

    try {
      setProgress(20);
      await new Promise((r) => setTimeout(r, 300));
      setProgress(30);
      setYoutubeStage('generating');

      const response = await fetch(isYouTube ? '/api/generate/youtube' : '/api/generate/web', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: u, outputLanguage, modelPreference }),
      });

      setProgress(70);

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        if (response.status === 402 && body) {
          setCreditModal({ open: true, creditsRequired: body.creditsRequired, creditsAvailable: body.creditsAvailable });
          setProgress(0);
          setProcessing(false);
          setYoutubeStage('idle');
          return;
        }
        throw new Error(body?.error || t(isYouTube ? 'workspace.errors.processYoutube' : 'workspace.errors.processWeb'));
      }

      const result = await response.json();
      setProgress(90);

      const nexusId = await createNexus(user.id, {
        title: result.title || (isYouTube ? 'YouTube Video' : parsedUrl.hostname.replace(/^www\./, '')),
        duration: result.duration || '00:00',
        source: isYouTube ? 'YouTube' : 'Web Page',
        summary: result.summary || '',
        detailedInsights: result.detailedInsights || [],
        actionItems: result.actionItems || [],
        actionItemsData: result.actionItemsData || [],
        transcript: result.transcript || '',
        reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
        status: 'completed',
      });

      setProgress(100);
      window.location.href = `/nexus/${nexusId}`;
    } catch (err) {
      setProcessError(localizeProcessError(err instanceof Error ? err.message : null, isYouTube ? 'workspace.errors.processYoutube' : 'workspace.errors.processWeb'));
      setProgress(0);
      setProcessing(false);
      setYoutubeStage('idle');
    }
  }, [localizeProcessError, modelPreference, outputLanguage, processing, t, urlText, user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      getUserNexusList(user.id, { limit: NEXUS_PAGE_SIZE, offset: 0 }),
      getUserNexusCount(user.id),
    ])
      .then(([list, count]) => {
        setNexusList(list);
        setNexusTotal(count);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const loadMoreNexus = useCallback(async () => {
    if (!user || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await getUserNexusList(user.id, {
        limit: NEXUS_PAGE_SIZE,
        offset: nexusList.length,
      });
      setNexusList((prev) => [...prev, ...next]);
    } catch (error) {
      console.error(error);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, nexusList.length, user]);

  useEffect(() => {
    if (!user) return;
    if (intentHydrated.current) return;
    if (searchParams.get('intent') !== 'pending') return;
    intentHydrated.current = true;

    const intent = readIntent();
    if (!intent) return;

    void clearAllIntents();
    window.history.replaceState({}, '', '/workspace');

    if (intent.type === 'prompt') {
      setActiveTab('prompt');
      setPromptText(intent.text);
      setTimeout(() => {
        intentAutoExecRef.current = 'prompt';
      }, 100);
    } else if (intent.type === 'youtube') {
      setActiveTab('web');
      setUrlText(intent.url);
      setTimeout(() => {
        intentAutoExecRef.current = 'youtube';
      }, 100);
    } else if (intent.type === 'file') {
      setActiveTab('files');
      void readIntentFile().then((file) => {
        if (file) {
          setSelectedFiles([file]);
          setTimeout(() => {
            intentAutoExecRef.current = 'file';
          }, 100);
        }
      });
    }
  }, [user, searchParams]);

  useEffect(() => {
    const action = intentAutoExecRef.current;
    if (!action) return;
    intentAutoExecRef.current = null;

    if (action === 'prompt' && promptText.trim()) {
      handleGenerateFromPrompt();
    } else if (action === 'youtube' && urlText.trim()) {
      handleProcessUrl();
    } else if (action === 'file' && selectedFiles.length > 0) {
      void processFile(selectedFiles[0]);
    }
  }, [promptText, urlText, selectedFiles, handleGenerateFromPrompt, handleProcessUrl, processFile]);

  const handleDelete = async (id: string) => {
    if (!user) return;
    try {
      await deleteNexus(user.id, id);
      setNexusList((prev) => prev.filter((n) => n.id !== id));
      setNexusTotal((prev) => Math.max(0, prev - 1));
    } catch (e) {
      console.error(e);
    }
  };

  const formatDate = (d: Date) => {
    try {
      return d.toLocaleDateString(locale === 'pt' ? 'pt-BR' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  const getMeta = (n: NexusDocument) => {
    const source = (n.source || '').toLowerCase();
    const title = (n.title || '').toLowerCase();
    const isAudio = source.includes('audio') || title.endsWith('.mp3') || title.endsWith('.wav') || title.endsWith('.m4a');
    const isPdf = title.endsWith('.pdf') || source.includes('pdf') || source.includes('document');
    const isPrompt = source.includes('prompt') || source.includes('text');
    const isWeb = source.includes('web');

    if (isAudio) return { key: 'audio', label: t('workspace.card.audio') };
    if (isPdf) return { key: 'document', label: t('workspace.card.document') };
    if (isPrompt) return { key: 'prompt', label: t('workspace.card.prompt') };
    if (isWeb) return { key: 'web', label: t('workspace.card.web') };
    return { key: 'nexus', label: t('workspace.card.nexus') };
  };

  const getCardTopRightMeta = (n: NexusDocument, metaKey: string) => {
    const source = (n.source || '').toLowerCase();
    const duration = (n.duration || '').trim();
    const pageCount = n.pageCount;

    if (metaKey === 'document') {
      if (typeof pageCount === 'number' && pageCount > 0) {
        return `${pageCount} ${pageCount === 1 ? t('workspace.card.page') : t('workspace.card.pages')}`;
      }
      return null;
    }

    if (metaKey === 'prompt') {
      return null;
    }

    const hasValidDuration = duration !== '' && duration !== '00:00';
    const isMediaSource =
      metaKey === 'audio'
      || source.includes('youtube')
      || source.includes('video');

    if (hasValidDuration && isMediaSource) {
      return duration;
    }

    return null;
  };

  const totalNodes = useMemo(() => nexusList.reduce((sum, item) => sum + (item.reactFlowData?.nodes?.length || 0), 0), [nexusList]);
  const totalActionItems = useMemo(() => nexusList.reduce((sum, item) => sum + (item.actionItems?.length || 0), 0), [nexusList]);

  const stats = [
    { label: t('workspace.stats.maps'), value: nexusTotal || nexusList.length },
    { label: t('workspace.stats.credits'), value: credits },
    { label: t('workspace.stats.nodes'), value: totalNodes },
    { label: t('workspace.stats.actions'), value: totalActionItems },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-6 py-6 lg:px-8 lg:py-8">
      {user && !identityVerified && (
        <button
          type="button"
          onClick={() => setShowOnboarding(true)}
          className="group flex w-full items-center justify-between gap-4 rounded-[24px] border border-orange-100 bg-[linear-gradient(135deg,#fff7ed,#ffffff)] px-5 py-4 text-left shadow-[0_10px_30px_rgba(146,64,14,0.05)] transition-colors hover:bg-orange-50/70"
        >
          <div className="flex items-center gap-4">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <span className="material-symbols-outlined text-[20px]">verified</span>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-950">{t('workspace.verificationBannerTitle')}</p>
              <p className="mt-1 text-sm text-slate-500">{t('workspace.verificationBannerDescription')}</p>
            </div>
          </div>
          <span className="material-symbols-outlined text-orange-500 transition-transform group-hover:translate-x-1">arrow_forward</span>
        </button>
      )}

      <section>
        <div className="rounded-[28px] border border-orange-100 bg-white p-5 shadow-[0_18px_45px_rgba(146,64,14,0.05)] lg:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-orange-700/70">{t('workspace.createLabel')}</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{t('workspace.createTitle')}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                {t('workspace.createDescription')}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((stat) => (
                <div key={stat.label} className="rounded-2xl bg-[#fff8f3] px-4 py-3 border border-orange-100">
                  <div className="text-2xl font-semibold tracking-[-0.04em] text-slate-950">{stat.value}</div>
                  <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 rounded-[24px] border border-slate-200 bg-[#fffdfb] p-4 lg:p-5">
            <div className="mb-4 flex flex-wrap gap-2 rounded-2xl bg-[#fff3e8] p-1.5">
              {(['prompt', 'files', 'web'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium transition-all ${
                    activeTab === tab
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-500 hover:text-slate-950'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {tab === 'prompt' ? 'auto_awesome' : tab === 'files' ? 'upload_file' : 'link'}
                  </span>
                  {tab === 'prompt' ? t('workspace.tabs.prompt') : tab === 'files' ? t('workspace.tabs.files') : t('workspace.tabs.web')}
                </button>
              ))}
            </div>

            {activeTab === 'prompt' && (
              <div className="space-y-4">
                <textarea
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  disabled={processing}
                  className={`min-h-[220px] w-full resize-none rounded-[24px] border border-slate-200 bg-white px-5 py-4 text-base leading-7 text-slate-800 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100 disabled:opacity-50 ${processing ? 'text-transparent' : ''}`}
                  placeholder={t('workspace.promptPlaceholder')}
                />

                {processing && progress > 0 && (
                  <div className="rounded-2xl border border-orange-100 bg-orange-50/60 px-4 py-3">
                    <div className="h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-400 transition-all duration-500" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-500">
                      {t(progressStatusKey(progress))}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{t('workspace.progress.longRunningHint')}</p>
                  </div>
                )}

                {processError && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{processError}</div>}

                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm text-slate-500">{t('workspace.promptHelp')}</p>
                  <div className="flex items-center gap-3">
                    <OutputLanguageMenu value={outputLanguage} onChange={setOutputLanguage} />
                    <ExperimentalModelMenu
                      value={modelPreference}
                      onChange={setModelPreference}
                      showExperimentalOptions={canUseExperimentalModels}
                    />
                    <button
                      type="button"
                      onClick={handleGenerateFromPrompt}
                      disabled={processing || !promptText.trim()}
                      className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {processing ? t('common.thinking') : t('workspace.generateMap')}
                      <span className="material-symbols-outlined text-[18px]">north_east</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'files' && (
              <div className="space-y-4">
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={handleBrowse}
                  className="cursor-pointer rounded-[24px] border border-dashed border-orange-200 bg-white px-6 py-12 text-center transition-all hover:bg-orange-50/40"
                >
                  <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-3xl bg-[#fff3e8] text-orange-500">
                    <span className="material-symbols-outlined text-[28px]">upload_file</span>
                  </div>
                  <p className="text-base font-semibold text-slate-950">{t('workspace.dropFilesTitle')}</p>
                  <p className="mt-2 text-sm text-slate-500">{t('workspace.dropFilesDescription')}</p>
                  <input
                    ref={fileInputRef}
                    className="hidden"
                    multiple
                    type="file"
                    accept="audio/*,.pdf"
                    onChange={handleFileSelect}
                  />
                </div>

                {selectedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {selectedFiles.map((f) => (
                      <div key={`${f.name}-${f.size}`} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-700">
                        <span className="material-symbols-outlined text-[18px] text-orange-500">{f.type.startsWith('audio/') ? 'audio_file' : 'description'}</span>
                        <span className="font-medium">{f.name}</span>
                        <span className="text-slate-400">{(f.size / (1024 * 1024)).toFixed(1)} MB</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFiles((prev) => prev.filter((x) => x !== f));
                          }}
                          className="inline-flex items-center text-slate-400 transition-colors hover:text-red-500"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {(processing || progress > 0) && (
                  <div className="rounded-2xl border border-orange-100 bg-orange-50/60 px-4 py-3">
                    <div className="h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-amber-400" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-500">{t(progressStatusKey(progress))}</p>
                    <p className="mt-1 text-xs text-slate-400">{t('workspace.progress.longRunningHint')}</p>
                  </div>
                )}

                {processError && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{processError}</div>}

                <div className="flex items-end justify-end gap-3">
                  <OutputLanguageMenu value={outputLanguage} onChange={setOutputLanguage} />
                  <ExperimentalModelMenu
                    value={modelPreference}
                    onChange={setModelPreference}
                    showExperimentalOptions={canUseExperimentalModels}
                  />
                  <button
                    type="button"
                    onClick={handleProcessSelectedFiles}
                    disabled={processing || selectedFiles.length === 0}
                    className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {t('workspace.processFile')}
                    <span className="material-symbols-outlined text-[18px]">rocket_launch</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'web' && (
              <div className="space-y-4">
                <input
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                  disabled={processing}
                  className="w-full rounded-[24px] border border-slate-200 bg-white px-5 py-4 text-base text-slate-800 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100 disabled:opacity-50"
                  placeholder={t('workspace.webPlaceholder')}
                  type="url"
                />

                {processing && progress > 0 && (
                  <div className="rounded-2xl border border-orange-100 bg-orange-50/60 px-4 py-3">
                    <div className="h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-gradient-to-r from-red-400 to-orange-400 transition-all duration-500" style={{ width: `${progress}%` }} />
                    </div>
                    <p className="mt-2 text-xs font-medium text-slate-500">
                      {youtubeStage === 'extracting'
                        ? t(isYouTubeUrl(urlText) ? 'workspace.progress.extractingSubtitles' : 'workspace.progress.readingWebPage')
                        : t('workspace.progress.generatingMindMap')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">{t('workspace.progress.longRunningHint')}</p>
                  </div>
                )}

                {processError && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{processError}</div>}

                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm text-slate-500">{t('workspace.webHelp')}</p>
                  <div className="flex items-center gap-3">
                    <OutputLanguageMenu value={outputLanguage} onChange={setOutputLanguage} />
                    <ExperimentalModelMenu
                      value={modelPreference}
                      onChange={setModelPreference}
                      showExperimentalOptions={canUseExperimentalModels}
                    />
                    <button
                      type="button"
                      onClick={handleProcessUrl}
                      disabled={processing || !urlText.trim()}
                      className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {processing ? t('common.working') : t('workspace.extractAndMap')}
                      <span className="material-symbols-outlined text-[18px]">north_east</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-[28px] border border-orange-100 bg-white p-5 shadow-[0_18px_45px_rgba(146,64,14,0.05)] lg:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-orange-700/70">{t('workspace.libraryLabel')}</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">{t('workspace.libraryTitle')}</h3>
            <p className="mt-2 text-sm text-slate-500">{t('workspace.libraryDescription')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600" type="button">
              <span>{t('workspace.filters.allDates')}</span>
              <span className="material-symbols-outlined text-[16px]">keyboard_arrow_down</span>
            </button>
            <button className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600" type="button">
              <span>{t('workspace.filters.source')}</span>
              <span className="material-symbols-outlined text-[16px]">keyboard_arrow_down</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="size-10 rounded-full border-4 border-primary-workspace border-t-transparent animate-spin" />
          </div>
        ) : nexusList.length === 0 ? (
          <div className="mt-6 rounded-[24px] border border-dashed border-orange-200 bg-[#fffdfb] px-6 py-10 text-center">
            <h4 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">{t('workspace.emptyTitle')}</h4>
            <p className="mt-2 text-sm text-slate-500">{t('workspace.emptyDescription')}</p>
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {nexusList.map((n) => {
                const meta = getMeta(n);
                const style = sourceStyles[meta.key];
                const nodeCount = n.reactFlowData?.nodes?.length || 0;
                const topRightMeta = getCardTopRightMeta(n, meta.key);
                return (
                  <article key={n.id} className="overflow-hidden rounded-[24px] border border-slate-200 bg-[#fffdfb] transition-colors hover:border-orange-200">
                    <div className={`bg-gradient-to-r ${style.gradient} p-4`}>
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${style.badge}`}>
                            <span className="material-symbols-outlined text-[14px]">{style.icon}</span>
                            {meta.label}
                          </span>
                          <h4 className="mt-3 truncate text-xl font-semibold tracking-[-0.03em] text-slate-950">{n.title}</h4>
                          <p className="mt-1 text-sm text-slate-600">{n.source}</p>
                        </div>
                        {topRightMeta && (
                          <div className="rounded-2xl bg-white/70 px-3 py-2 text-sm font-medium text-slate-700">
                            {topRightMeta}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between text-sm text-slate-500">
                        <span>{formatDate(n.createdAt)}</span>
                        <span>{nodeCount} {t('workspace.card.nodes')}</span>
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <Link
                          href={`/nexus/${n.id}`}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-slate-800"
                        >
                          {t('workspace.actions.open')}
                          <span className="material-symbols-outlined text-[18px]">north_east</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(n.id)}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:border-red-200 hover:text-red-500"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                          {t('workspace.actions.remove')}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            {nexusList.length < nexusTotal && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={loadMoreNexus}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:bg-[#fff8f2] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingMore && <span className="size-4 rounded-full border-2 border-orange-200 border-t-orange-500 animate-spin" />}
                  {t('workspace.actions.loadMore')}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      <InsufficientCreditsModal
        open={creditModal.open}
        creditsRequired={creditModal.creditsRequired}
        creditsAvailable={creditModal.creditsAvailable}
        onClose={() => setCreditModal({ open: false })}
      />

      <OnboardingVerificationModal
        open={showOnboarding}
        onClose={() => {
          if (user && typeof window !== 'undefined') {
            localStorage.setItem(onboardingDismissedKey(user.id), '1');
          }
          setShowOnboarding(false);
        }}
      />
    </div>
  );
}
