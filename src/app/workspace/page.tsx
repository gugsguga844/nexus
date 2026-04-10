'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { createNexus, deleteNexus, getUserNexusList } from '@/lib/database';
import type { NexusDocument } from '@/types';
import InsufficientCreditsModal from '@/components/InsufficientCreditsModal';
import OnboardingVerificationModal from '@/components/OnboardingVerificationModal';
import { readIntent, readIntentFile, clearAllIntents } from '@/lib/action-intent';

function onboardingDismissedKey(userId: string) {
  return `nexusmap:onboarding_dismissed:${userId}`;
}

function justSignedUpKey(userId: string) {
  return `nexusmap:just_signed_up:${userId}`;
}

export default function WorkspaceLibrary() {
  const { user, identityVerified } = useAuth();
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const intentHydrated = useRef(false);
  const intentAutoExecRef = useRef<'prompt' | 'youtube' | 'file' | null>(null);
  const [nexusList, setNexusList] = useState<NexusDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [processError, setProcessError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'prompt' | 'files' | 'web'>('prompt');
  const [promptText, setPromptText] = useState('');
  const [urlText, setUrlText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [youtubeStage, setYoutubeStage] = useState<'idle' | 'extracting' | 'generating'>('idle');
  const [creditModal, setCreditModal] = useState<{ open: boolean; creditsRequired?: number; creditsAvailable?: number }>({
    open: false,
  });
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Auto-pop onboarding modal for unverified users who haven't dismissed it
  useEffect(() => {
    if (!user) return;
    if (identityVerified) return;
    if (typeof window === 'undefined') return;

    const dismissed = localStorage.getItem(onboardingDismissedKey(user.id));
    if (dismissed) return;

    // Only auto-open on first access after signup.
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
          throw new Error('Unsupported file type. Please upload an audio file (.mp3, .wav, .m4a) or a PDF document.');
        }

        const formData = new FormData();
        formData.append('userId', user.id);
        setProgress(30);

        let apiUrl: string;
        if (isPdf) {
          formData.append('file', file);
          apiUrl = '/api/generate/pdf';
        } else {
          formData.append('audio', file);
          apiUrl = '/api/process';
        }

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
          const msg = body?.error || 'Failed to process file';
          throw new Error(msg);
        }

        const result = await response.json();
        setProgress(90);

        // Use title from API response (for PDFs it's the filename minus .pdf), fallback to file.name
        const docTitle = result.title || file.name.replace(/\.pdf$/i, '');
        const source = isPdf ? 'PDF Document' : file.type.includes('zoom') ? 'Zoom Audio' : 'Uploaded Audio';

        const nexusId = await createNexus(user.id, {
          title: docTitle,
          duration: result.duration || '00:00',
          source,
          summary: result.summary || '',
          actionItems: result.actionItems || [],
          transcript: result.transcript || '',
          reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
          status: 'completed',
        });

        setProgress(100);
        window.location.href = `/nexus/${nexusId}`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to process file';
        setProcessError(msg);
        setProgress(0);
        setProcessing(false);
      }
    },
    [processing, user]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const dropped = Array.from(e.dataTransfer.files || []);
      if (!dropped.length) return;
      setSelectedFiles(dropped);
    },
    []
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files || []);
      if (files.length) setSelectedFiles(files);
      e.target.value = '';
    },
    []
  );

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
        body: JSON.stringify({ userId: user.id, text }),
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
        const msg = body?.error || 'Failed to process prompt';
        throw new Error(msg);
      }

      const result = await response.json();
      setProgress(90);

      const nexusId = await createNexus(user.id, {
        title: result.title || 'Text Prompt',
        duration: result.duration || '00:00',
        source: 'Text Prompt',
        summary: result.summary || '',
        actionItems: result.actionItems || [],
        transcript: result.transcript || text,
        reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
        status: 'completed',
      });

      setProgress(100);
      window.location.href = `/nexus/${nexusId}`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process prompt';
      setProcessError(msg);
      setProgress(0);
      setProcessing(false);
    }
  }, [processing, promptText, user]);

  const handleProcessUrl = useCallback(async () => {
    if (!user || processing) return;
    const u = urlText.trim();
    if (!u) return;

    // Basic YouTube URL validation
    const isYouTube = /(?:youtube\.com|youtu\.be)/.test(u);
    if (!isYouTube) {
      setProcessError('Please paste a valid YouTube URL (e.g., https://www.youtube.com/watch?v=...).');
      return;
    }

    setProcessing(true);
    setProgress(10);
    setProcessError(null);
    setYoutubeStage('extracting');

    try {
      setProgress(20);

      // Simulate a brief pause so user sees "Extracting subtitles..."
      await new Promise((r) => setTimeout(r, 300));
      setProgress(30);
      setYoutubeStage('generating');

      const response = await fetch('/api/generate/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: u, userId: user.id }),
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
        const msg = body?.error || 'Failed to process YouTube video';
        throw new Error(msg);
      }

      const result = await response.json();
      setProgress(90);

      const nexusId = await createNexus(user.id, {
        title: result.title || 'YouTube Video',
        duration: result.duration || '00:00',
        source: 'YouTube',
        summary: result.summary || '',
        actionItems: result.actionItems || [],
        transcript: result.transcript || '',
        reactFlowData: result.reactFlowData || { nodes: [], edges: [] },
        status: 'completed',
      });

      setProgress(100);
      window.location.href = `/nexus/${nexusId}`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process YouTube video';
      setProcessError(msg);
      setProgress(0);
      setProcessing(false);
      setYoutubeStage('idle');
    }
  }, [processing, urlText, user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getUserNexusList(user.id)
      .then((list) => setNexusList(list))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  // ── Hydrate pending intent from Landing Page ──
  useEffect(() => {
    if (!user) return;
    if (intentHydrated.current) return;
    if (searchParams.get('intent') !== 'pending') return;
    intentHydrated.current = true;

    const intent = readIntent();
    if (!intent) return;

    // Clear intent immediately to prevent re-execution on re-render
    void clearAllIntents();

    // Clean the URL without triggering a re-render
    window.history.replaceState({}, '', '/workspace');

    if (intent.type === 'prompt') {
      setActiveTab('prompt');
      setPromptText(intent.text);
      // Auto-trigger after a tick so state is set
      setTimeout(() => {
        // We call the prompt handler programmatically by setting state and relying on a ref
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

  // Auto-execute intent once state is hydrated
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
    } catch (e) {
      console.error(e);
    }
  };

  const formatDate = (d: Date) => {
    try {
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return '—';
    }
  };

  const getRowMeta = (n: NexusDocument) => {
    const source = (n.source || '').toLowerCase();
    const title = (n.title || '').toLowerCase();
    const isAudio = source.includes('audio') || title.endsWith('.mp3') || title.endsWith('.wav') || title.endsWith('.m4a');
    const isPdf = title.endsWith('.pdf') || source.includes('pdf') || source.includes('document');
    const isPrompt = source.includes('prompt') || source.includes('text');

    if (isAudio) {
      return { icon: 'audio_file', iconWrap: 'bg-blue-50 text-blue-600 border-blue-100', badge: 'AUDIO', badgeWrap: 'text-blue-600 bg-blue-50', dot: 'bg-blue-600' };
    }
    if (isPdf) {
      return { icon: 'description', iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-100', badge: 'DOCUMENT', badgeWrap: 'text-emerald-600 bg-emerald-50', dot: 'bg-emerald-600' };
    }
    if (isPrompt) {
      return { icon: 'chat_bubble', iconWrap: 'bg-orange-50 text-orange-600 border-orange-100', badge: 'PROMPT', badgeWrap: 'text-orange-600 bg-orange-50', dot: 'bg-orange-600' };
    }
    return { icon: 'account_tree', iconWrap: 'bg-slate-50 text-slate-500 border-slate-200', badge: 'NEXUS', badgeWrap: 'text-slate-600 bg-slate-100', dot: 'bg-slate-500' };
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-8 space-y-12">
      {/* Verification bonus banner — shows for unverified users */}
      {user && !identityVerified && (
        <button
          type="button"
          onClick={() => setShowOnboarding(true)}
          className="w-full flex items-center justify-between gap-4 bg-primary/5 hover:bg-primary/10 border border-primary/15 rounded-2xl px-6 py-4 transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="size-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-primary text-[20px]">redeem</span>
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-slate-800">Earn 10 free credits</p>
              <p className="text-xs text-slate-500">Verify your identity to unlock bonus credits</p>
            </div>
          </div>
          <span className="material-symbols-outlined text-primary text-[20px] group-hover:translate-x-1 transition-transform">arrow_forward</span>
        </button>
      )}

      <section className="space-y-6">
        <div className="flex justify-center">
          <div className="inline-flex p-1 bg-slate-100 rounded-full border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('prompt')}
              className={`flex items-center gap-2 px-6 py-2 rounded-full font-bold text-sm transition-all cursor-pointer ${
                activeTab === 'prompt'
                  ? 'bg-primary-workspace text-white'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
              <span>AI Prompt</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('files')}
              className={`flex items-center gap-2 px-6 py-2 rounded-full font-bold text-sm transition-all cursor-pointer ${
                activeTab === 'files'
                  ? 'bg-primary-workspace text-white shadow-md'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">folder_open</span>
              <span>Upload Files</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('web')}
              className={`flex items-center gap-2 px-6 py-2 rounded-full font-bold text-sm transition-all cursor-pointer ${
                activeTab === 'web'
                  ? 'bg-primary-workspace text-white shadow-md'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">link</span>
              <span>Web & Video</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/40 p-8">
          {activeTab === 'prompt' && (
            <div className="space-y-6">
              <div className="border-b border-slate-100 pb-2 relative">
                <textarea
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  disabled={processing}
                  className={`w-full border-none focus:ring-0 text-xl text-slate-800 placeholder-slate-400 min-h-[160px] resize-none p-[5px] disabled:opacity-50 ${processing ? 'text-transparent' : ''}`}
                  placeholder="Type a topic to brainstorm or paste a long text..."
                />

                {/* Shimmer skeleton overlay when processing */}
                {processing && (
                  <div className="absolute inset-0 rounded-xl overflow-hidden pointer-events-none">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-shimmer" />
                    <div className="space-y-3 p-1">
                      <div className="h-4 bg-slate-200/60 rounded-full w-3/4 animate-pulse" />
                      <div className="h-4 bg-slate-200/60 rounded-full w-full animate-pulse delay-75" />
                      <div className="h-4 bg-slate-200/60 rounded-full w-2/3 animate-pulse delay-150" />
                      <div className="h-4 bg-slate-200/60 rounded-full w-5/6 animate-pulse delay-200" />
                    </div>
                  </div>
                )}
              </div>

              {/* Progress bar */}
              {processing && progress > 0 && (
                <div className="w-full">
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-primary-workspace to-blue-400 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 mt-2 font-medium">
                    {progress < 30 ? 'Sending to AI...' : progress < 70 ? 'Generating mind map...' : progress < 95 ? 'Building structure...' : 'Almost done...'}
                  </p>
                </div>
              )}

              {/* Error */}
              {processError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {processError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleGenerateFromPrompt}
                  disabled={processing || !promptText.trim()}
                  className="flex items-center gap-2 bg-primary-workspace hover:bg-blue-700 text-white font-bold px-8 py-3.5 rounded-xl transition-all shadow-lg shadow-primary-workspace/20 group disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {processing ? (
                    <>
                      <div className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Thinking...</span>
                      <span className="material-symbols-outlined text-[20px] animate-pulse">auto_awesome</span>
                    </>
                  ) : (
                    <>
                      <span>Generate Map</span>
                      <span className="material-symbols-outlined text-[20px] group-hover:rotate-12 transition-transform">auto_awesome</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="space-y-6">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={handleBrowse}
                className="border-2 border-dashed border-slate-300 hover:border-primary-workspace hover:bg-primary-workspace/5 rounded-2xl p-12 transition-all group flex flex-col items-center justify-center cursor-pointer"
              >
                <div className="size-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-primary-workspace transition-colors mb-4">
                  <span className="material-symbols-outlined text-4xl">upload_file</span>
                </div>
                <p className="text-slate-900 font-bold text-lg">Click or drag files here</p>
                <p className="text-slate-500 text-sm mt-1">Supports .mp3, .wav, .pdf</p>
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
                    <div
                      key={`${f.name}-${f.size}`}
                      className="flex items-center gap-2 bg-white border border-primary-workspace/20 px-4 py-2 rounded-full text-sm font-semibold text-slate-700 shadow-sm"
                    >
                      <span className="material-symbols-outlined text-primary-workspace text-[18px]">
                        {f.type.startsWith('audio/') ? 'audio_file' : 'description'}
                      </span>
                      <span>{f.name}</span>
                      <span className="text-slate-400 font-normal ml-1">{(f.size / (1024 * 1024)).toFixed(1)} MB</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedFiles((prev) => prev.filter((x) => x !== f));
                        }}
                        className="hover:text-red-500 ml-1 flex items-center"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {(processing || progress > 0) && (
                <div className="w-full max-w-md">
                  <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div className="h-full bg-primary-workspace" style={{ width: `${progress}%` }} />
                  </div>
                  <div className="mt-2 text-xs font-bold text-slate-500">{progress}%</div>
                </div>
              )}

              {processError && (
                <div className="max-w-md w-full text-left rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {processError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleProcessSelectedFiles}
                  disabled={processing || selectedFiles.length === 0}
                  className="flex items-center gap-2 bg-primary-workspace/10 text-primary-workspace hover:bg-primary-workspace hover:text-white font-bold px-8 py-3.5 rounded-xl transition-all group disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <span>Process File</span>
                  <span className="material-symbols-outlined text-[20px]">rocket_launch</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'web' && (
            <div className="space-y-6">
              {/* YouTube branding hint */}
              <div className="flex items-center gap-3 text-slate-400">
                <svg viewBox="0 0 28 20" className="w-7 h-5 text-red-500" fill="currentColor">
                  <path d="M27.4 3.1c-.3-1.2-1.2-2.1-2.4-2.4C22.8 0 14 0 14 0S5.2 0 3 .7C1.8 1 .9 1.9.6 3.1 0 5.3 0 10 0 10s0 4.7.6 6.9c.3 1.2 1.2 2.1 2.4 2.4C5.2 20 14 20 14 20s8.8 0 11-.7c1.2-.3 2.1-1.2 2.4-2.4C28 14.7 28 10 28 10s0-4.7-.6-6.9zM11 14V6l7.5 4-7.5 4z" />
                </svg>
                <span className="text-sm font-medium">Paste a YouTube video URL below to extract its transcript and generate a mind map</span>
              </div>

              <div className="relative">
                <input
                  value={urlText}
                  onChange={(e) => setUrlText(e.target.value)}
                  disabled={processing}
                  className="w-full bg-white border border-slate-200 rounded-2xl px-6 py-5 text-lg text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-primary-workspace focus:border-transparent shadow-lg shadow-slate-200/50 disabled:opacity-50"
                  placeholder="https://www.youtube.com/watch?v=..."
                  type="url"
                />
                <span className="material-symbols-outlined absolute right-6 top-1/2 -translate-y-1/2 text-slate-300">link</span>
              </div>

              {/* Loading progress */}
              {processing && progress > 0 && (
                <div className="w-full">
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-500 to-primary-workspace rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <span className="text-xs text-slate-400 mt-2 font-medium flex items-center gap-2">
                    <span className="block size-3 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
                    {youtubeStage === 'extracting' ? 'Extracting subtitles from YouTube...' : 'Generating mind map with AI...'}
                  </span>
                </div>
              )}

              {processError && (
                <div className="w-full text-left rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {processError}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleProcessUrl}
                  disabled={processing || !urlText.trim()}
                  className="flex items-center gap-2 bg-primary-workspace hover:bg-blue-700 text-white font-bold px-8 py-3.5 rounded-xl transition-all shadow-lg shadow-primary-workspace/20 group disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {processing ? (
                    <>
                      <div className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{youtubeStage === 'extracting' ? 'Extracting...' : 'Generating...'}</span>
                    </>
                  ) : (
                    <>
                      <span>Extract & Map</span>
                      <span className="material-symbols-outlined text-[20px]">link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section>
        <div className="flex items-end justify-between mb-6">
          <div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Recent Conversions</h3>
            <p className="text-slate-500 text-sm mt-0.5">Manage and browse your generated maps.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <button className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-slate-300 transition-colors" type="button">
            <span>All Dates</span>
            <span className="material-symbols-outlined text-[14px]">keyboard_arrow_down</span>
          </button>
          <button className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:border-slate-300 transition-colors" type="button">
            <span>Source</span>
            <span className="material-symbols-outlined text-[14px]">keyboard_arrow_down</span>
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="size-10 border-4 border-primary-workspace border-t-transparent rounded-full animate-spin" />
          </div>
        ) : nexusList.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 md:p-12 shadow-sm">
            <div className="max-w-2xl">
              <h4 className="text-2xl font-black text-slate-900 tracking-tight">Your library is empty</h4>
              <p className="text-slate-500 mt-2">Start with an AI prompt, upload a file, or paste a URL to generate your first map.</p>
            </div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm divide-y divide-slate-100">
            <div className="hidden md:grid grid-cols-12 gap-4 px-6 py-2.5 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200">
              <div className="col-span-6">File Name &amp; Source</div>
              <div className="col-span-2">Date</div>
              <div className="col-span-2">Type</div>
              <div className="col-span-2 text-right pr-2">Actions</div>
            </div>

            {nexusList.map((n) => {
              const meta = getRowMeta(n);
              return (
                <div key={n.id} className="grid grid-cols-12 items-center gap-4 px-6 py-3.5 hover:bg-slate-50 transition-colors group">
                  <div className="col-span-12 md:col-span-6 flex items-center gap-3">
                    <div className={`size-8 rounded flex items-center justify-center shrink-0 border ${meta.iconWrap}`}>
                      <span className="material-symbols-outlined text-[18px]">{meta.icon}</span>
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-bold text-slate-900 truncate text-sm">{n.title}</span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter bg-slate-100 px-1.5 py-0.5 rounded leading-none">
                          {n.source}
                        </span>
                        <span className="text-[10px] text-slate-400">{n.duration}</span>
                      </div>
                    </div>
                  </div>

                  <div className="hidden md:block col-span-2 text-xs font-medium text-slate-500">{formatDate(n.createdAt)}</div>

                  <div className="hidden md:block col-span-2">
                    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded ${meta.badgeWrap}`}>
                      <span className={`size-1.5 rounded-full ${meta.dot}`} />
                      {meta.badge}
                    </span>
                  </div>

                  <div className="col-span-12 md:col-span-2 flex justify-end items-center gap-2">
                    <Link
                      href={`/nexus/${n.id}`}
                      className="p-2 text-slate-400 hover:text-primary-workspace hover:bg-primary-workspace/5 rounded-lg transition-all"
                      title="View Mind Map"
                    >
                      <span className="material-symbols-outlined text-[20px]">account_tree</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(n.id)}
                      className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                      title="Remove"
                    >
                      <span className="material-symbols-outlined text-[20px]">delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {nexusList.length > 0 && (
          <div className="mt-8 flex justify-center pb-20">
            <button className="px-8 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-500 hover:text-primary-workspace hover:border-primary-workspace transition-all shadow-sm" type="button">
              {t('workspace.loadMore')}
            </button>
          </div>
        )}
      </section>

      {/* Insufficient Credits Modal */}
      <InsufficientCreditsModal
        open={creditModal.open}
        onClose={() => setCreditModal({ open: false })}
        creditsRequired={creditModal.creditsRequired}
        creditsAvailable={creditModal.creditsAvailable}
      />

      {/* Onboarding Verification Modal */}
      <OnboardingVerificationModal
        open={showOnboarding}
        onClose={() => setShowOnboarding(false)}
      />
    </div>
  );
}
