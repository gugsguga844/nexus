'use client';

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
      <header className="sticky top-0 z-10 flex items-center justify-between px-8 py-4 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="flex items-center gap-6 flex-1">
          <h2 className="text-xl font-bold text-slate-900 whitespace-nowrap">{t('workspace.title')}</h2>
          <div className="relative max-w-md w-full">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
              search
            </span>
            <input
              className="w-full bg-slate-100 border-none rounded-lg pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-primary-workspace focus:outline-none text-slate-900"
              placeholder={t('workspace.searchPlaceholder')}
              type="text"
            />
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-lg border border-slate-200">
            <span className="material-symbols-outlined text-primary-workspace text-[20px]">token</span>
            <span className="text-sm font-bold text-slate-700">{t('workspace.creditsRemaining', { count: credits })}</span>
          </div>
          <button className="p-2 text-slate-400 hover:text-primary-workspace transition-colors">
            <span className="material-symbols-outlined">notifications</span>
          </button>
          <button
            onClick={() => setShowUpload(true)}
            className="flex items-center gap-2 bg-primary-workspace hover:bg-blue-600 text-white px-5 py-2.5 rounded-lg font-bold text-sm transition-all shadow-lg shadow-primary-workspace/30"
          >
            <span className="material-symbols-outlined text-[20px]">cloud_upload</span>
            <span>{t('workspace.uploadNewAudio')}</span>
          </button>
        </div>
      </header>
      {showUpload && <UploadModal onClose={() => setShowUpload(false)} />}
    </>
  );
}
