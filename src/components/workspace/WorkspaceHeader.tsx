'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { useState } from 'react';
import UploadModal from './UploadModal';

export default function WorkspaceHeader() {
  const { credits } = useAuth();
  const { t } = useTranslation();
  const [showUpload, setShowUpload] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-orange-100 bg-[#fffdfb]/90 px-6 py-4 backdrop-blur-xl lg:px-8">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 items-center gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{t('brand.workspace')}</p>
              <h2 className="text-2xl font-semibold tracking-[-0.04em] text-slate-950">{t('workspace.title')}</h2>
            </div>
            <div className="relative hidden max-w-xl flex-1 md:block">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">search</span>
              <input
                className="w-full rounded-full border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
                placeholder={t('workspace.searchPlaceholder')}
                type="text"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-orange-100 bg-orange-50 px-4 py-2 text-sm font-medium text-orange-900">
              <span className="material-symbols-outlined text-[18px] text-orange-500">token</span>
              <span>{t('workspace.creditsRemaining', { count: credits })}</span>
            </div>
            <Link
              href="/workspace/credits"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:text-slate-950"
            >
              <span className="material-symbols-outlined text-[18px]">add_card</span>
              {t('workspace.topUp')}
            </Link>
            <button
              onClick={() => setShowUpload(true)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800"
            >
              <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
              <span>{t('workspace.uploadNewAudio')}</span>
            </button>
          </div>
        </div>
      </header>
      {showUpload && <UploadModal onClose={() => setShowUpload(false)} />}
    </>
  );
}
