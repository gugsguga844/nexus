'use client';

import LandingHeader from '@/components/landing/Header';
import Footer from '@/components/landing/Footer';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { saveIntent, saveIntentFile } from '@/lib/action-intent';

/**
 * Landing Page — Intent-Only Architecture
 *
 * This page NEVER executes API calls. It only:
 * 1. Captures user intent (prompt, file, or URL)
 * 2. Persists the intent via action-intent module
 * 3. Redirects to /workspace?intent=pending (logged in) or shows auth wall (not logged in)
 *
 * All heavy execution happens exclusively in /workspace.
 */

export default function LandingPage() {
  const { user } = useAuth();
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showAuthWall, setShowAuthWall] = useState(false);

  // Tabbed input state
  const [activeTab, setActiveTab] = useState<'prompt' | 'files' | 'web'>('prompt');
  const [promptText, setPromptText] = useState('');
  const [urlText, setUrlText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Label for auth wall — shows what the user entered
  const pendingContentLabel = selectedFile
    ? selectedFile.name
    : promptText.trim()
      ? `"${promptText.trim().slice(0, 50)}${promptText.trim().length > 50 ? '...' : ''}"`
      : urlText.trim() || null;

  // ── Core: save intent and redirect ──

  const saveAndRedirect = useCallback(
    async (authPath?: '/login' | '/register') => {
      // Save the intent based on active tab
      if (activeTab === 'prompt') {
        const text = promptText.trim();
        if (!text) return;
        saveIntent({ type: 'prompt', text });
      } else if (activeTab === 'files') {
        if (!selectedFile) return;
        saveIntent({ type: 'file' });
        await saveIntentFile(selectedFile);
      } else if (activeTab === 'web') {
        const url = urlText.trim();
        if (!url) return;
        saveIntent({ type: 'youtube', url });
      }

      if (authPath) {
        // Not logged in → go to auth page, then come back to workspace
        router.push(`${authPath}?redirect=/workspace?intent=pending`);
      } else {
        // Already logged in → go straight to workspace
        router.push('/workspace?intent=pending');
      }
    },
    [activeTab, promptText, selectedFile, urlText, router]
  );

  // ── Button handlers ──

  const handleGenerate = useCallback(() => {
    if (user) {
      saveAndRedirect();
    } else {
      setShowAuthWall(true);
    }
  }, [user, saveAndRedirect]);

  const handleStart = () => {
    if (user) {
      router.push('/workspace');
    } else {
      router.push('/login');
    }
  };

  // ── File handling (no execution, just capture) ──

  const handleFile = useCallback(
    (selected: File | null) => {
      if (!selected) return;
      setSelectedFile(selected);
      if (!user) {
        // Save intent immediately so the auth wall buttons work
        saveIntent({ type: 'file' });
        void saveIntentFile(selected);
        setShowAuthWall(true);
      } else {
        // Logged in: save + redirect immediately
        saveIntent({ type: 'file' });
        void saveIntentFile(selected).then(() => {
          router.push('/workspace?intent=pending');
        });
      }
    },
    [user, router]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const dropped = e.dataTransfer.files?.[0] ?? null;
      handleFile(dropped);
    },
    [handleFile]
  );

  const handleBrowse = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0] ?? null;
      handleFile(selected);
      e.target.value = '';
    },
    [handleFile]
  );

  // ── Tab definitions ──

  const tabs = [
    { key: 'prompt' as const, label: 'AI Prompt', icon: 'auto_awesome' },
    { key: 'files' as const, label: 'Upload Files', icon: 'folder_open' },
    { key: 'web' as const, label: 'Web & Video', icon: 'link' },
  ];

  return (
    <div className="bg-surface font-display text-editorial-black selection:bg-primary/20">
      <LandingHeader />

      <main>
        {/* ─── HERO ─── */}
        <section className="pt-32 pb-24 px-6 lg:px-12 max-w-[1400px] mx-auto text-center">
          <div className="mb-8 flex justify-center">
            <span className="px-3 py-1 border border-primary text-primary text-[10px] font-black uppercase tracking-[0.2em]">
              Product-Led Intelligence
            </span>
          </div>
          <h1 className="text-5xl md:text-7xl lg:text-8xl font-black editorial-tracking leading-[0.9] uppercase mb-8">
            Stop taking notes.
            <br /> <span className="text-primary italic">See the big picture.</span>
          </h1>
          <p className="max-w-3xl mx-auto font-serif text-xl md:text-2xl italic text-slate-500 mb-16">
            Turn any topic, document, video, or recording into an interactive mind map with AI-powered insights
            and actionable tasks. Try it below.
          </p>

          {/* ─── TABBED INPUT AREA ─── */}
          <div className="max-w-3xl mx-auto">
            {/* Tab bar */}
            <div className="flex justify-center mb-6">
              <div className="inline-flex p-1 bg-slate-100 rounded-full border border-slate-200 shadow-sm">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`flex items-center gap-2 px-5 py-2 rounded-full font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${
                      activeTab === tab.key
                        ? 'bg-primary text-white shadow-md'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Tab content */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-200/40 overflow-hidden">
              {/* ── AI Prompt ── */}
              {activeTab === 'prompt' && (
                <div className="p-8 space-y-5">
                  <div className="border-b border-slate-100 pb-2">
                    <textarea
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      className="w-full border-none focus:ring-0 text-lg text-slate-800 placeholder-slate-400 min-h-[140px] resize-none p-0 font-medium"
                      placeholder="Type a topic to brainstorm, paste lecture notes, or describe an idea..."
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={!promptText.trim()}
                      className="flex items-center gap-2 bg-primary hover:bg-blue-600 text-white font-black text-xs uppercase tracking-widest px-8 py-3.5 rounded-xl transition-all shadow-lg shadow-primary/20 group disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <span>Generate Map</span>
                      <span className="material-symbols-outlined text-[18px] group-hover:rotate-12 transition-transform">auto_awesome</span>
                    </button>
                  </div>
                </div>
              )}

              {/* ── Upload Files ── */}
              {activeTab === 'files' && (
                <div className="p-8 space-y-5">
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    onClick={handleBrowse}
                    className="border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 rounded-2xl p-12 transition-all group flex flex-col items-center justify-center cursor-pointer"
                  >
                    <div className="size-16 rounded-full bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-primary transition-colors mb-4">
                      <span className="material-symbols-outlined text-4xl">upload_file</span>
                    </div>
                    <p className="text-slate-900 font-bold text-lg">Click or drag files here</p>
                    <p className="text-slate-500 text-sm mt-1">Supports audio (.mp3, .wav, .m4a) and PDF documents</p>
                    <input
                      ref={fileInputRef}
                      className="hidden"
                      type="file"
                      accept="audio/*,.pdf"
                      onChange={handleFileSelect}
                    />
                  </div>

                  {selectedFile && (
                    <div className="flex items-center gap-2 bg-white border border-primary/20 px-4 py-2 rounded-full text-sm font-semibold text-slate-700 shadow-sm w-fit">
                      <span className="material-symbols-outlined text-primary text-[18px]">
                        {selectedFile.type === 'application/pdf' ? 'description' : 'audio_file'}
                      </span>
                      <span>{selectedFile.name}</span>
                      <span className="text-slate-400 font-normal ml-1">{(selectedFile.size / (1024 * 1024)).toFixed(1)} MB</span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setSelectedFile(null); }}
                        className="hover:text-red-500 ml-1 flex items-center"
                      >
                        <span className="material-symbols-outlined text-[16px]">close</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ── Web & Video ── */}
              {activeTab === 'web' && (
                <div className="p-8 space-y-5">
                  <div className="flex gap-3">
                    <div className="flex-1 relative">
                      <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-[20px]">link</span>
                      <input
                        type="url"
                        value={urlText}
                        onChange={(e) => setUrlText(e.target.value)}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="w-full pl-12 pr-4 py-3.5 border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-primary/20 focus:border-primary font-medium"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={!urlText.trim()}
                      className="flex items-center gap-2 bg-primary hover:bg-blue-600 text-white font-black text-xs uppercase tracking-widest px-6 py-3.5 rounded-xl transition-all shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <span>Generate</span>
                      <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                    </button>
                  </div>

                  <p className="text-xs text-slate-400 text-center italic">
                    Paste a YouTube link and we&apos;ll extract the transcript to generate your mind map.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ─── HOW IT WORKS ─── */}
        <section className="py-32 border-t border-slate-200" id="how-it-works">
          <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-start">
              <div className="lg:col-span-5">
                <h2 className="text-4xl font-black uppercase editorial-tracking leading-tight mb-8">HOW IT WORKS</h2>
                <p className="font-serif text-2xl text-slate-800 drop-cap leading-relaxed mb-12">
                  Drop any content and watch the magic happen. NexusMap&apos;s AI interprets the semantic logic
                  of your input to build a visual architecture of your ideas in seconds.
                </p>
                <div className="space-y-12">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary block mb-4">
                      01 / DROP ANYTHING
                    </span>
                    <p className="text-sm text-slate-500 leading-relaxed italic font-medium">
                      Type a topic, paste text, upload a PDF or audio recording, or share a YouTube link.
                      NexusMap handles it all.
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary block mb-4">
                      02 / AI EXTRACTION
                    </span>
                    <p className="text-sm text-slate-500 leading-relaxed italic font-medium">
                      Our engine reads, listens, and understands context — automatically pulling out
                      core concepts, relationships, and actionable tasks.
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary block mb-4">
                      03 / EXPLORE &amp; EDIT
                    </span>
                    <p className="text-sm text-slate-500 leading-relaxed italic font-medium">
                      Interact with a fully editable mind map. Connect new ideas, expand branches with AI,
                      change colors, and export to high-res formats.
                    </p>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-7 grid grid-cols-12 gap-6 h-fit">
                <div className="col-span-8 aspect-[4/3] bg-editorial-black magazine-border relative group overflow-hidden shadow-2xl">
                  <img
                    alt="Data-optimized audio waveform with digital grid lines"
                    className="w-full h-full object-cover opacity-80"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuDvPZ66OUkHBMBI7hCd9JGAIHw8bOWscqmZGrZEzEhjmJPCDoyUz2cwxs5FfwfHLwT8SFnwoSLN9QsSnrdiAZ9eV4GK0I68Xumx_vZXg9bEPjHnFcHpVlI3jUDUs3-PPurOp7bnEzWG_px3XcHxCbOMIKOZYBtGUP-WFIyFgs-SRlXFplWe8RPH5tW3ZUERqNx963tKE-smVlbOYcQtL3zn4D73OT_6lqeMLDwpf4W0i7BYqn8GTkfBpYFhdNySXSTSmU7rJTTPS9A"
                  />
                  <div className="absolute inset-0 bg-gradient-to-tr from-primary/20 via-transparent to-transparent mix-blend-overlay" />
                  <div className="absolute bottom-6 left-6 text-white">
                    <span className="text-[9px] font-bold uppercase tracking-widest block mb-1 opacity-70">
                      Extraction Phase
                    </span>
                    <h4 className="text-lg font-black italic">Content Analysis</h4>
                  </div>
                </div>
                <div className="col-start-4 col-span-9 -mt-20 aspect-[4/3] bg-white magazine-border relative group overflow-hidden shadow-2xl z-10 border-4 border-white">
                  <img
                    alt="Precision UI diagram showing structured node clusters"
                    className="w-full h-full object-cover"
                    src="https://lh3.googleusercontent.com/aida-public/AB6AXuCQwDiJbpUfuqz5ojIJmqyYGgCRQdjZuK8LC69YA9Ty-hFiWlO4GrPRtOsljXXJBY226G03T_cLlfsZMvPyxyBK6kwUBhZZv3e3s-_rhJu06JOFAC69rL7Gs2EXxHm6ZIOWsbecfVLzRaYWvY17-0Q3kC--gdhnQUycIFV140tw20Z3V7dSHOfDETKwa2_MCvKaKBfS-CSkpe-OOU9xHJNdIjCljn14XlKOKiuRDWic8zDiGKEYL9qoGQWvtqvVsKypzY7Evaq1LFg"
                  />
                  <div className="absolute inset-0 bg-slate-50/30" />
                  <div className="absolute bottom-6 left-6 text-editorial-black">
                    <span className="text-[9px] font-bold uppercase tracking-widest block mb-1 text-primary">
                      Output Render
                    </span>
                    <h4 className="text-lg font-black italic">Node Architecture</h4>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── FEATURES ─── */}
        <section className="py-32 bg-slate-50" id="features">
          <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
            <div className="mb-20 text-center">
              <h2 className="text-4xl md:text-5xl font-black uppercase editorial-tracking">
                Everything you need <br />to think better.
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-slate-200 border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-16 bg-gradient-to-br from-white to-blue-50/30 group hover:bg-white transition-all">
                <div className="size-14 bg-blue-50 flex items-center justify-center mb-8 border border-blue-100">
                  <span className="material-symbols-outlined text-primary text-3xl">grid_view</span>
                </div>
                <h3 className="text-2xl font-black uppercase mb-4 tracking-tighter">Interactive Canvas</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic">
                  Not just a static image. Move nodes, edit text, and build upon the AI&apos;s foundation.
                </p>
              </div>
              <div className="p-16 bg-gradient-to-br from-white to-slate-50 group hover:bg-white transition-all">
                <div className="size-14 bg-slate-50 flex items-center justify-center mb-8 border border-slate-100">
                  <span className="material-symbols-outlined text-primary text-3xl">checklist_rtl</span>
                </div>
                <h3 className="text-2xl font-black uppercase mb-4 tracking-tighter">Action Items &amp; Deadlines</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic">
                  Never miss a task. AI automatically detects who needs to do what, and by when.
                </p>
              </div>
              <div className="p-16 bg-gradient-to-br from-white to-slate-50 group hover:bg-white transition-all">
                <div className="size-14 bg-slate-50 flex items-center justify-center mb-8 border border-slate-100">
                  <span className="material-symbols-outlined text-primary text-3xl">language_pinyin</span>
                </div>
                <h3 className="text-2xl font-black uppercase mb-4 tracking-tighter">Universal Language</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic">
                  Speak in Portuguese, read in English. Our AI perfectly handles multi-language inputs.
                </p>
              </div>
              <div className="p-16 bg-gradient-to-br from-white to-blue-50/30 group hover:bg-white transition-all">
                <div className="size-14 bg-blue-50 flex items-center justify-center mb-8 border border-blue-100">
                  <span className="material-symbols-outlined text-primary text-3xl">file_export</span>
                </div>
                <h3 className="text-2xl font-black uppercase mb-4 tracking-tighter">High-Res Export</h3>
                <p className="text-slate-500 font-medium leading-relaxed italic">
                  Download your maps in vector formats (SVG/PDF) ready for your next big presentation.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ─── PRICING ─── */}
        <section className="py-32 bg-white" id="pricing">
          <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
            <div className="text-center mb-16">
              <h2 className="text-5xl font-black uppercase editorial-tracking mb-4">
                Simple, Pay-As-You-Go Pricing.
              </h2>
              <p className="text-xl text-slate-500 font-serif italic">
                No monthly subscriptions. Pay only for what you create. Credits scale based on content length.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
              <div className="p-12 border border-slate-200 flex flex-col justify-between hover:border-primary transition-colors bg-white">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-[0.3em] text-slate-400 mb-8">Starter</h3>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-5xl font-black">$9.90</span>
                  </div>
                  <p className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-10">
                    Perfect for occasional use.
                  </p>
                  <ul className="space-y-6">
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-600">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      50 Credits
                    </li>
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-600">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      Unlimited Map Editing
                    </li>
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-600">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      Standard Exports
                    </li>
                  </ul>
                </div>
                <button
                  onClick={() => router.push('/workspace/credits')}
                  className="mt-12 w-full border-2 border-editorial-black py-4 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-editorial-black hover:text-white transition-all"
                >
                  BUY STARTER
                </button>
              </div>
              <div className="p-12 bg-editorial-black text-white relative flex flex-col justify-between pro-card-glow overflow-hidden group">
                <div className="relative z-10">
                  <div className="flex justify-between items-start mb-8">
                    <h3 className="text-xs font-black uppercase tracking-[0.3em] text-primary">Pro</h3>
                    <span className="px-3 py-1 bg-primary text-white text-[9px] font-black uppercase tracking-widest">
                      Most Popular
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-5xl font-black">$29.90</span>
                  </div>
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-10">
                    For professionals and heavy learners.
                  </p>
                  <ul className="space-y-6">
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-300">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      215 Credits
                    </li>
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-300">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      Unlimited Map Editing
                    </li>
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-300">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      Action Items Extraction
                    </li>
                    <li className="flex items-center gap-3 text-[11px] font-black uppercase tracking-widest text-slate-300">
                      <span className="material-symbols-outlined text-primary text-lg">check_circle</span>
                      High-Res Vector Exports
                    </li>
                  </ul>
                </div>
                <button
                  onClick={() => router.push('/workspace/credits')}
                  className="mt-12 w-full bg-primary text-white py-4 text-[10px] font-black uppercase tracking-[0.2em] hover:bg-white hover:text-editorial-black transition-all shadow-[0_0_20px_rgba(19,127,236,0.3)] relative z-10"
                >
                  BUY PRO
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ─── CTA ─── */}
        <section className="py-32 bg-editorial-black text-white text-center">
          <div className="max-w-4xl mx-auto px-6">
            <h2 className="text-5xl md:text-7xl font-black uppercase editorial-tracking leading-tight mb-8">
              Ready to map <br />
              <span className="italic text-primary">your mind?</span>
            </h2>
            <p className="text-xl text-slate-400 font-serif italic mb-12">
              Join the thinkers who are turning ideas, documents, and videos into instant visual intelligence.
            </p>
            <button
              className="bg-primary text-white px-12 py-6 text-sm font-black uppercase tracking-widest hover:bg-white hover:text-editorial-black transition-all"
              onClick={handleStart}
            >
              Get Started Free
            </button>
          </div>
        </section>
      </main>

      {/* ─── AUTH WALL MODAL ─── */}
      {showAuthWall && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-6"
          onClick={() => setShowAuthWall(false)}
        >
          <div
            className="relative w-full max-w-lg animate-in fade-in zoom-in duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white rounded-[2rem] shadow-2xl shadow-primary/10 border border-slate-200/60 overflow-hidden">
              <div className="h-2 w-full bg-gradient-to-r from-primary via-blue-400 to-purple-500" />
              <div className="p-8 md:p-12">
                <div className="flex justify-center mb-8">
                  <div className="relative">
                    <div className="absolute inset-0 bg-primary/20 blur-2xl rounded-full" />
                    <div className="relative bg-white p-5 rounded-2xl shadow-xl shadow-primary/20 border border-primary/10">
                      <span className="material-symbols-outlined text-primary text-5xl font-light">check_circle</span>
                    </div>
                    <span className="material-symbols-outlined absolute -bottom-1 -left-4 text-blue-300 text-xl">
                      auto_awesome
                    </span>
                  </div>
                </div>

                <div className="text-center space-y-4">
                  <h2 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight leading-tight">
                    Content ready for mapping!
                  </h2>
                  <p className="text-lg text-slate-500 leading-relaxed max-w-sm mx-auto">
                    Create your free account to unlock your interactive{' '}
                    <span className="text-slate-900 font-semibold">Mind Map</span>,{' '}
                    <span className="text-slate-900 font-semibold">Summaries</span>, and{' '}
                    <span className="text-slate-900 font-semibold">Action Items</span>.
                  </p>
                  {pendingContentLabel && (
                    <p className="text-sm text-slate-500">
                      Your content: <span className="font-bold text-slate-700">{pendingContentLabel}</span>
                    </p>
                  )}
                  <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/5 border border-primary/10 rounded-full mt-2">
                    <span className="material-symbols-outlined text-primary text-lg">redeem</span>
                    <span className="text-sm font-bold text-primary tracking-wide">You will get 15 Free Credits to start.</span>
                  </div>
                </div>

                <div className="mt-10 space-y-4">
                  <button
                    type="button"
                    className="group relative flex items-center justify-center w-full bg-primary hover:bg-blue-600 text-white py-4 px-6 rounded-2xl font-bold text-lg transition-all shadow-xl shadow-primary/25 hover:shadow-primary/40 overflow-hidden"
                    onClick={() => saveAndRedirect('/register')}
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      Claim 15 Free Credits &amp; Sign Up
                      <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">
                        arrow_forward
                      </span>
                    </span>
                  </button>
                  <div className="text-center pt-2">
                    <p className="text-slate-400 text-sm font-medium">
                      Already have an account?
                      <button
                        type="button"
                        className="text-primary hover:text-blue-700 font-bold transition-colors ml-1"
                        onClick={() => saveAndRedirect('/login')}
                      >
                        Sign in here.
                      </button>
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-10 pt-8 border-t border-slate-100">
                  <div className="text-center">
                    <span className="material-symbols-outlined text-slate-400 text-xl block mb-1">psychology</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">AI Logic</span>
                  </div>
                  <div className="text-center">
                    <span className="material-symbols-outlined text-slate-400 text-xl block mb-1">bolt</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Instant</span>
                  </div>
                  <div className="text-center">
                    <span className="material-symbols-outlined text-slate-400 text-xl block mb-1">share</span>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Exportable</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 text-center">
              <button
                type="button"
                className="text-slate-400 hover:text-slate-600 text-sm transition-colors flex items-center justify-center mx-auto gap-1"
                onClick={() => setShowAuthWall(false)}
              >
                <span className="material-symbols-outlined text-sm">close</span>
                Dismiss for now
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
