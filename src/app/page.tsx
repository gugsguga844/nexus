'use client';

import LandingHeader from '@/components/landing/Header';
import Footer from '@/components/landing/Footer';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { saveIntent, saveIntentFile } from '@/lib/action-intent';
import { useTranslation } from '@/lib/i18n';

const trustLogos = ['Acme Corp', 'Global', 'Vertex', 'Northstar', 'Helix', 'Mode'];

export default function LandingPage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showAuthWall, setShowAuthWall] = useState(false);
  const [activeTab, setActiveTab] = useState<'prompt' | 'files' | 'web'>('prompt');
  const [promptText, setPromptText] = useState('');
  const [urlText, setUrlText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const tabs = [
    { key: 'prompt' as const, label: t('landing.input.tabs.prompt'), icon: 'auto_awesome', hint: t('landing.input.hints.prompt') },
    { key: 'files' as const, label: t('landing.input.tabs.files'), icon: 'upload_file', hint: t('landing.input.hints.files') },
    { key: 'web' as const, label: t('landing.input.tabs.web'), icon: 'link', hint: t('landing.input.hints.web') },
  ];

  const pricingTiers = [
    {
      name: t('landing.pricing.starter.name'),
      price: '$9.90',
      description: t('landing.pricing.starter.description'),
      features: [
        t('landing.pricing.starter.features.credits'),
        t('landing.pricing.starter.features.editing'),
        t('landing.pricing.starter.features.exports'),
      ],
      featured: false,
    },
    {
      name: t('landing.pricing.pro.name'),
      price: '$29.90',
      description: t('landing.pricing.pro.description'),
      features: [
        t('landing.pricing.pro.features.credits'),
        t('landing.pricing.pro.features.expand'),
        t('landing.pricing.pro.features.exports'),
        t('landing.pricing.pro.features.research'),
      ],
      featured: true,
    },
  ];

  const pendingContentLabel = selectedFile
    ? selectedFile.name
    : promptText.trim()
      ? `"${promptText.trim().slice(0, 50)}${promptText.trim().length > 50 ? '...' : ''}"`
      : urlText.trim() || null;

  const saveAndRedirect = useCallback(
    async (authPath?: '/login' | '/register') => {
      if (activeTab === 'prompt') {
        const text = promptText.trim();
        if (!text) return;
        saveIntent({ type: 'prompt', text });
      } else if (activeTab === 'files') {
        if (!selectedFile) return;
        saveIntent({ type: 'file' });
        await saveIntentFile(selectedFile);
      } else {
        const url = urlText.trim();
        if (!url) return;
        saveIntent({ type: 'youtube', url });
      }

      if (authPath) {
        router.push(`${authPath}?redirect=/workspace?intent=pending`);
      } else {
        router.push('/workspace?intent=pending');
      }
    },
    [activeTab, promptText, selectedFile, urlText, router]
  );

  const handleGenerate = useCallback(() => {
    if (user) {
      void saveAndRedirect();
    } else {
      setShowAuthWall(true);
    }
  }, [user, saveAndRedirect]);

  const handleStart = useCallback(() => {
    if (user) {
      router.push('/workspace');
    } else {
      router.push('/login');
    }
  }, [user, router]);

  const handleFile = useCallback(
    (selected: File | null) => {
      if (!selected) return;
      setSelectedFile(selected);

      if (!user) {
        saveIntent({ type: 'file' });
        void saveIntentFile(selected);
        setShowAuthWall(true);
        return;
      }

      saveIntent({ type: 'file' });
      void saveIntentFile(selected).then(() => {
        router.push('/workspace?intent=pending');
      });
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

  return (
    <div className="min-h-screen bg-white text-slate-950 selection:bg-blue-100">
      <LandingHeader />

      <main>
        <section className="relative overflow-hidden bg-[radial-gradient(circle_at_top,#dbeafe_0%,rgba(219,234,254,0.35)_18%,rgba(255,255,255,0)_52%),linear-gradient(180deg,#f8fbff_0%,#ffffff_38%)] pt-28" id="product">
          <div className="absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(circle_at_center,rgba(37,99,235,0.18),transparent_58%)] blur-3xl" />
          <div className="absolute right-0 top-24 h-72 w-72 rounded-full bg-blue-200/40 blur-3xl" />
          <div className="absolute left-0 top-36 h-72 w-72 rounded-full bg-sky-100/70 blur-3xl" />

          <div className="relative mx-auto grid max-w-[1280px] gap-14 px-6 pb-10 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:px-10 lg:pb-18 lg:pt-16">
            <div className="max-w-2xl pt-4 lg:pt-14">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-4 py-2 text-sm text-slate-600 backdrop-blur-xl">
                <span className="material-symbols-outlined text-[18px] text-blue-600">network_node</span>
                {t('landing.hero.badge')}
              </div>

              <h1 className="max-w-4xl text-5xl font-semibold leading-[0.92] tracking-[-0.06em] text-slate-950 md:text-7xl lg:text-[84px]">
                {t('landing.hero.titleLine1')}
                <br />
                {t('landing.hero.titleLine2')}
              </h1>

              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600 md:text-xl">
                {t('landing.hero.description')}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4 text-sm text-slate-500">
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2">
                  <span className="material-symbols-outlined text-[18px] text-emerald-500">check_circle</span>
                  {t('landing.hero.pillInputs')}
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2">
                  <span className="material-symbols-outlined text-[18px] text-blue-600">check_circle</span>
                  {t('landing.hero.pillCanvas')}
                </div>
              </div>
            </div>

            <div className="relative lg:pt-8">
              <div className="absolute inset-x-8 top-12 h-64 rounded-full bg-blue-500/18 blur-3xl" />
              <div className="absolute inset-x-16 bottom-6 h-44 rounded-full bg-slate-900/10 blur-3xl" />

              <div className="relative overflow-hidden rounded-[30px] border border-white/70 bg-white/72 p-4 shadow-[0_30px_80px_rgba(15,23,42,0.08)] backdrop-blur-2xl md:p-5">
                <div className="rounded-[24px] border border-slate-200/80 bg-white/92 p-3 md:p-4">
                  <div className="mb-4 flex flex-wrap gap-2 rounded-2xl bg-slate-100/80 p-1.5">
                    {tabs.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key)}
                        className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                          activeTab === tab.key
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-500 hover:text-slate-950'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">{tab.icon}</span>
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                    {tabs.find((tab) => tab.key === activeTab)?.hint}
                  </div>

                  {activeTab === 'prompt' && (
                    <div className="space-y-4">
                      <textarea
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        className="min-h-[180px] w-full resize-none rounded-3xl border border-slate-200 bg-white px-5 py-4 text-base leading-7 text-slate-800 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100"
                        placeholder={t('landing.input.promptPlaceholder')}
                      />
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm text-slate-500">{t('landing.input.promptNote')}</p>
                        <button
                          type="button"
                          onClick={handleGenerate}
                          disabled={!promptText.trim()}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {t('landing.input.generate')}
                          <span className="material-symbols-outlined text-[18px]">north_east</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {activeTab === 'files' && (
                    <div className="space-y-4">
                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleDrop}
                        onClick={handleBrowse}
                        className="rounded-[28px] border border-dashed border-slate-300 bg-[linear-gradient(180deg,#ffffff,rgba(248,250,252,0.88))] px-6 py-14 text-center transition-all hover:border-blue-300 hover:bg-blue-50/40"
                      >
                        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-slate-950 text-white">
                          <span className="material-symbols-outlined text-[28px]">upload_file</span>
                        </div>
                        <p className="text-lg font-medium tracking-[-0.02em] text-slate-950">{t('landing.input.dropTitle')}</p>
                        <p className="mt-2 text-sm text-slate-500">{t('landing.input.dropDescription')}</p>
                        <input
                          ref={fileInputRef}
                          className="hidden"
                          type="file"
                          accept="audio/*,.pdf"
                          onChange={handleFileSelect}
                        />
                      </div>

                      {selectedFile && (
                        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                          <span className="material-symbols-outlined text-[18px] text-blue-600">
                            {selectedFile.type === 'application/pdf' ? 'description' : 'audio_file'}
                          </span>
                          <span className="font-medium text-slate-900">{selectedFile.name}</span>
                          <span>{(selectedFile.size / (1024 * 1024)).toFixed(1)} MB</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedFile(null);
                            }}
                            className="ml-auto inline-flex items-center text-slate-400 transition-colors hover:text-slate-700"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'web' && (
                    <div className="space-y-4">
                      <div className="relative">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-[20px] text-slate-400">link</span>
                        <input
                          type="url"
                          value={urlText}
                          onChange={(e) => setUrlText(e.target.value)}
                          placeholder={t('landing.input.webPlaceholder')}
                          className="w-full rounded-full border border-slate-200 bg-white py-4 pl-12 pr-4 text-base text-slate-800 outline-none transition focus:border-blue-300 focus:ring-4 focus:ring-blue-100"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm text-slate-500">{t('landing.input.webNote')}</p>
                        <button
                          type="button"
                          onClick={handleGenerate}
                          disabled={!urlText.trim()}
                          className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {t('landing.input.generate')}
                          <span className="material-symbols-outlined text-[18px]">north_east</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="border-y border-slate-200/80 bg-white/80 backdrop-blur-xl">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-6 px-6 py-6 lg:flex-row lg:items-center lg:justify-between lg:px-10">
              <p className="text-sm font-medium text-slate-500">{t('landing.trust')}</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {trustLogos.map((logo) => (
                  <div key={logo} className="flex items-center gap-3 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-500">
                    <div className="size-2.5 rounded-full bg-slate-400" />
                    <span>{logo}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1280px] px-6 py-24 lg:px-10 lg:py-28" id="features">
          <div className="max-w-2xl">
            <span className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">{t('landing.features.label')}</span>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-slate-950 md:text-6xl">
              {t('landing.features.title')}
            </h2>
            <p className="mt-5 text-lg leading-8 text-slate-600">
              {t('landing.features.description')}
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:grid-rows-[1.1fr_0.9fr]">
            <article className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-slate-950 p-8 text-white lg:col-span-7 lg:row-span-2">
              <div className="relative z-10 max-w-md">
                <span className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-300">{t('landing.features.workflow.label')}</span>
                <h3 className="mt-4 text-3xl font-semibold tracking-[-0.04em]">{t('landing.features.workflow.title')}</h3>
                <p className="mt-4 text-base leading-7 text-slate-300">{t('landing.features.workflow.description')}</p>
              </div>

              <div className="relative mt-10 overflow-hidden rounded-[28px] border border-white/10 bg-[radial-gradient(circle_at_top_left,rgba(96,165,250,0.22),transparent_35%),linear-gradient(180deg,#111827,#020617)] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                <div className="aspect-[16/10] rounded-[22px] border border-white/10 bg-slate-900 p-5">
                  <div className="grid h-full grid-cols-[1.2fr_0.8fr] gap-4">
                    <div className="relative overflow-hidden rounded-[24px] border border-white/10 bg-[radial-gradient(circle_at_center,#60a5fa33,transparent_34%),linear-gradient(180deg,#f8fafc,#e2e8f0)] p-5">
                      <div className="absolute left-1/2 top-1/2 flex h-16 w-36 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl border border-blue-400 bg-white text-center text-xs font-semibold text-slate-800 shadow-lg">
                        {t('landing.features.workflow.coreNode')}
                      </div>
                      {[
                        ['left-[8%] top-[18%]', 'bg-rose-400'],
                        ['left-[12%] bottom-[18%]', 'bg-emerald-400'],
                        ['right-[8%] top-[20%]', 'bg-violet-400'],
                        ['right-[10%] bottom-[20%]', 'bg-amber-400'],
                      ].map(([position, color], index) => (
                        <div key={index} className={`absolute ${position} h-8 w-24 rounded-xl border border-slate-200 bg-white shadow-sm`}>
                          <div className={`ml-3 mt-3 size-2 rounded-full ${color}`} />
                        </div>
                      ))}
                      <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent_49%,rgba(148,163,184,0.22)_50%,transparent_51%),linear-gradient(0deg,transparent_49%,rgba(148,163,184,0.16)_50%,transparent_51%)] bg-[length:56px_56px] opacity-40" />
                    </div>

                    <div className="grid gap-3">
                      {[
                        ['summary', 'article'],
                        ['actions', 'task_alt'],
                        ['transcript', 'subtitles'],
                      ].map(([key, icon]) => (
                        <div key={key} className="rounded-2xl border border-white/10 bg-white/8 p-4">
                          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-200">
                            <span className="material-symbols-outlined text-[16px]">{icon}</span>
                            {t(`landing.features.workflow.panels.${key}`)}
                          </div>
                          <div className="space-y-2">
                            <div className="h-2 rounded-full bg-white/30" />
                            <div className="h-2 w-4/5 rounded-full bg-white/20" />
                            <div className="h-2 w-2/3 rounded-full bg-white/10" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </article>

            <article className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-white p-8 lg:col-span-5">
              <span className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">{t('landing.features.expand.label')}</span>
              <h3 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{t('landing.features.expand.title')}</h3>
              <p className="mt-4 max-w-sm text-base leading-7 text-slate-600">
                {t('landing.features.expand.description')}
              </p>

              <div className="mt-10 rounded-[28px] border border-slate-200 bg-[linear-gradient(180deg,#f8fafc,#ffffff)] p-5 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
                <div className="rounded-[24px] border border-slate-200 bg-white p-5">
                  <div className="mb-4 flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400">
                    <span>{t('landing.features.expand.menuLabel')}</span>
                    <span>{t('landing.features.expand.previewLabel')}</span>
                  </div>
                  <div className="grid gap-3">
                    {[
                      t('landing.features.expand.items.expand'),
                      t('landing.features.expand.items.ask'),
                      t('landing.features.expand.items.subtitle'),
                      t('landing.features.expand.items.style'),
                    ].map((item) => (
                      <div key={item} className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm text-slate-600">
                        <span>{item}</span>
                        <span className="material-symbols-outlined text-[18px] text-slate-400">chevron_right</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </article>

            <article className="relative overflow-hidden rounded-[32px] border border-slate-200 bg-[linear-gradient(180deg,#fff7ed,#ffffff)] p-8 lg:col-span-5">
              <span className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">{t('landing.features.styling.label')}</span>
              <h3 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950">{t('landing.features.styling.title')}</h3>
              <p className="mt-4 max-w-sm text-base leading-7 text-slate-600">
                {t('landing.features.styling.description')}
              </p>

              <div className="relative mt-10 rounded-[28px] border border-slate-200 bg-white p-5 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
                <div className="aspect-[16/10] rounded-[24px] bg-[radial-gradient(circle_at_top,#fed7aa,transparent_35%),linear-gradient(180deg,#fff7ed,#fde68a_120%)] p-5">
                  <div className="flex h-full items-end justify-between gap-4">
                    <div className="flex-1 rounded-[22px] border border-orange-200/80 bg-white/75 p-4 backdrop-blur-xl">
                      <div className="mb-4 text-xs uppercase tracking-[0.18em] text-orange-500">{t('landing.features.styling.sunset')}</div>
                      <div className="space-y-3">
                        <div className="h-3 w-24 rounded-full bg-orange-200" />
                        <div className="h-3 w-36 rounded-full bg-amber-200" />
                        <div className="h-3 w-28 rounded-full bg-rose-200" />
                        <div className="h-24 rounded-[18px] border border-dashed border-orange-200/70 bg-white/55" />
                      </div>
                    </div>
                    <div className="w-40 translate-y-4 rounded-[24px] border border-slate-200 bg-slate-950 p-4 text-white shadow-2xl">
                      <div className="mb-4 text-xs uppercase tracking-[0.18em] text-slate-400">{t('landing.features.styling.panel')}</div>
                      <div className="space-y-3">
                        <div className="h-9 rounded-xl bg-white/8" />
                        <div className="grid grid-cols-4 gap-2">
                          {['#fb923c', '#f59e0b', '#f43f5e', '#0f172a'].map((color) => (
                            <div key={color} className="h-8 rounded-lg" style={{ backgroundColor: color }} />
                          ))}
                        </div>
                        <div className="h-9 rounded-xl bg-white/8" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section className="bg-slate-50 py-24" id="pricing">
          <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
            <div className="max-w-2xl">
              <span className="text-sm font-semibold uppercase tracking-[0.18em] text-blue-600">{t('landing.pricing.label')}</span>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.05em] text-slate-950 md:text-6xl">
                {t('landing.pricing.title')}
              </h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">
                {t('landing.pricing.description')}
              </p>
            </div>

            <div className="mt-14 grid gap-6 lg:grid-cols-2">
              {pricingTiers.map((tier) => (
                <article
                  key={tier.name}
                  className={tier.featured
                    ? 'pro-card-glow relative overflow-hidden rounded-[32px] bg-slate-900 p-8 text-white'
                    : 'rounded-[32px] border border-slate-200 bg-white p-8 shadow-[0_18px_60px_rgba(15,23,42,0.05)]'}
                >
                  {tier.featured && (
                    <div className="absolute right-6 top-6 rounded-full border border-blue-400/30 bg-blue-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-blue-200">
                      {t('landing.pricing.mostPopular')}
                    </div>
                  )}

                  <div className="max-w-md">
                    <div className={`text-sm font-semibold uppercase tracking-[0.18em] ${tier.featured ? 'text-blue-300' : 'text-slate-400'}`}>
                      {tier.name}
                    </div>
                    <div className="mt-6 flex items-end gap-3">
                      <span className="text-5xl font-semibold tracking-[-0.05em]">{tier.price}</span>
                      <span className={tier.featured ? 'pb-1 text-slate-400' : 'pb-1 text-slate-500'}>{t('landing.pricing.oneTime')}</span>
                    </div>
                    <p className={`mt-4 text-base leading-7 ${tier.featured ? 'text-slate-300' : 'text-slate-600'}`}>
                      {tier.description}
                    </p>
                  </div>

                  <div className={`mt-8 h-px ${tier.featured ? 'bg-white/10' : 'bg-slate-200'}`} />

                  <ul className="mt-8 space-y-4">
                    {tier.features.map((feature) => (
                      <li key={feature} className={`flex items-center gap-3 text-sm ${tier.featured ? 'text-slate-200' : 'text-slate-600'}`}>
                        <span className={`material-symbols-outlined text-[18px] ${tier.featured ? 'text-blue-300' : 'text-blue-600'}`}>check_circle</span>
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <button
                    onClick={() => router.push('/workspace/credits')}
                    className={tier.featured
                      ? 'mt-10 inline-flex w-full items-center justify-center rounded-full border border-white/10 bg-white px-6 py-3.5 text-sm font-semibold text-slate-950 transition-all hover:bg-slate-100'
                      : 'mt-10 inline-flex w-full items-center justify-center rounded-full bg-slate-950 px-6 py-3.5 text-sm font-semibold text-white transition-all hover:bg-slate-800'}
                  >
                    {t('landing.pricing.buy', { name: tier.name })}
                  </button>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-slate-950 py-24 text-white">
          <div className="mx-auto flex max-w-[960px] flex-col items-center px-6 text-center lg:px-10">
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300">
              {t('landing.cta.badge')}
            </span>
            <h2 className="mt-6 text-4xl font-semibold tracking-[-0.05em] md:text-6xl">
              {t('landing.cta.title')}
            </h2>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-300">
              {t('landing.cta.description')}
            </p>
            <button
              className="mt-10 inline-flex items-center justify-center rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-slate-950 transition-all hover:bg-slate-100"
              onClick={handleStart}
            >
              {t('landing.cta.button')}
            </button>
          </div>
        </section>
      </main>

      {showAuthWall && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-sm"
          onClick={() => setShowAuthWall(false)}
        >
          <div className="relative w-full max-w-lg animate-in fade-in zoom-in duration-300" onClick={(e) => e.stopPropagation()}>
            <div className="overflow-hidden rounded-[2rem] border border-slate-200/70 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.16)]">
              <div className="h-1.5 w-full bg-gradient-to-r from-slate-950 via-blue-500 to-sky-300" />
              <div className="p-8 md:p-10">
                <div className="mb-8 flex justify-center">
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-blue-500/20 blur-2xl" />
                    <div className="relative flex size-20 items-center justify-center rounded-[28px] border border-slate-200 bg-slate-950 text-white shadow-[0_20px_60px_rgba(15,23,42,0.18)]">
                      <span className="material-symbols-outlined text-[36px]">check_circle</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 text-center">
                  <h2 className="text-3xl font-semibold tracking-[-0.04em] text-slate-950 md:text-4xl">
                    {t('landing.authWall.title')}
                  </h2>
                  <p className="mx-auto max-w-sm text-base leading-7 text-slate-500">
                    {t('landing.authWall.description')}
                  </p>
                  {pendingContentLabel && (
                    <p className="text-sm text-slate-500">
                      {t('landing.authWall.savedInput')} <span className="font-semibold text-slate-800">{pendingContentLabel}</span>
                    </p>
                  )}
                  <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700">
                    <span className="material-symbols-outlined text-[18px]">redeem</span>
                    {t('landing.authWall.freeCredits')}
                  </div>
                </div>

                <div className="mt-10 space-y-4">
                  <button
                    type="button"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-950 px-6 py-4 text-base font-semibold text-white transition-all hover:bg-slate-800"
                    onClick={() => saveAndRedirect('/register')}
                  >
                    {t('landing.authWall.claim')}
                    <span className="material-symbols-outlined text-[18px]">north_east</span>
                  </button>
                  <p className="text-center text-sm text-slate-500">
                    {t('landing.authWall.hasAccount')}
                    <button
                      type="button"
                      className="ml-1 font-semibold text-blue-600 transition-colors hover:text-blue-700"
                      onClick={() => saveAndRedirect('/login')}
                    >
                      {t('landing.authWall.signIn')}
                    </button>
                  </p>
                </div>

                <div className="mt-10 grid grid-cols-3 gap-4 border-t border-slate-100 pt-8 text-center">
                  <div>
                    <span className="material-symbols-outlined block text-[20px] text-slate-400">psychology</span>
                    <span className="mt-2 block text-[11px] uppercase tracking-[0.16em] text-slate-400">{t('landing.authWall.benefits.maps')}</span>
                  </div>
                  <div>
                    <span className="material-symbols-outlined block text-[20px] text-slate-400">bolt</span>
                    <span className="mt-2 block text-[11px] uppercase tracking-[0.16em] text-slate-400">{t('landing.authWall.benefits.setup')}</span>
                  </div>
                  <div>
                    <span className="material-symbols-outlined block text-[20px] text-slate-400">share</span>
                    <span className="mt-2 block text-[11px] uppercase tracking-[0.16em] text-slate-400">{t('landing.authWall.benefits.export')}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 text-center">
              <button
                type="button"
                className="inline-flex items-center justify-center gap-1 text-sm text-slate-400 transition-colors hover:text-slate-600"
                onClick={() => setShowAuthWall(false)}
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
                {t('landing.authWall.dismiss')}
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
