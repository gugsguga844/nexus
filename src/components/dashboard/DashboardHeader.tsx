'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n';
import type { ExportFormat } from '@/lib/export-map';

interface DashboardHeaderProps {
  title: string;
  onToggleInsights: () => void;
  onSave?: () => void;
  onExport?: (format: ExportFormat) => Promise<void>;
  isSaving?: boolean;
  hasUnsavedChanges?: boolean;
}

export default function DashboardHeader({
  title,
  onToggleInsights,
  onSave,
  onExport,
  isSaving,
  hasUnsavedChanges,
}: DashboardHeaderProps) {
  const { t } = useTranslation();
  const [exportOpen, setExportOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    if (!exportOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClick);
    return () => window.removeEventListener('mousedown', handleClick);
  }, [exportOpen]);

  const handleExport = async (format: ExportFormat) => {
    setExportingFormat(format);
    try {
      await onExport?.(format);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExportingFormat(null);
      setExportOpen(false);
    }
  };

  return (
    <header className="flex items-center justify-between whitespace-nowrap border-b border-slate-200 bg-white px-6 py-3 shrink-0 z-20 shadow-sm">
      <div className="flex items-center gap-8">
        <Link href="/workspace" className="flex items-center gap-3 text-slate-900">
          <div className="size-8 text-primary">
            <svg className="w-full h-full" fill="none" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
              <path
                clipRule="evenodd"
                d="M12.0799 24L4 19.2479L9.95537 8.75216L18.04 13.4961L18.0446 4H29.9554L29.96 13.4961L38.0446 8.75216L44 19.2479L35.92 24L44 28.7521L38.0446 39.2479L29.96 34.5039L29.9554 44H18.0446L18.04 34.5039L9.95537 39.2479L4 28.7521L12.0799 24Z"
                fill="currentColor"
                fillRule="evenodd"
              />
            </svg>
          </div>
          <h2 className="text-slate-900 text-xl font-bold leading-tight tracking-tight">NexusMap</h2>
        </Link>
        <div className="hidden md:flex items-center gap-3 px-4 py-1.5 bg-slate-100 rounded-full border border-slate-200">
          <span className="material-symbols-outlined text-green-500 text-[20px]">check_circle</span>
          <span className="text-sm font-medium text-slate-600">{title}</span>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          {/* Save Button */}
          {onSave && (
            <button
              onClick={onSave}
              disabled={isSaving}
              className={`flex items-center justify-center rounded-lg h-9 px-4 text-sm font-bold transition-all gap-2 ${isSaving
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : hasUnsavedChanges
                  ? 'bg-green-500 text-white hover:bg-green-600 shadow-md animate-pulse'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSaving ? 'sync' : 'save'}
              </span>
              <span>{isSaving ? t('dashboard.saving') : hasUnsavedChanges ? t('dashboard.saveMap') : t('dashboard.saved')}</span>
            </button>
          )}

          {/* Export Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setExportOpen(!exportOpen)}
              disabled={!!exportingFormat}
              className="hidden lg:flex items-center justify-center rounded-lg h-9 px-4 bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors gap-2 disabled:opacity-60"
            >
              {exportingFormat ? (
                <>
                  <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>
                    {exportingFormat === 'png' ? 'Generating PNG...'
                      : exportingFormat === 'svg' ? 'Generating SVG...'
                      : 'Generating PDF...'}
                  </span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">download</span>
                  <span>{t('dashboard.export')}</span>
                  <span className="material-symbols-outlined text-[14px] -ml-1">expand_more</span>
                </>
              )}
            </button>

            {/* Dropdown menu */}
            {exportOpen && !exportingFormat && (
              <div className="absolute right-0 top-full mt-2 bg-white/95 backdrop-blur-xl rounded-xl border border-slate-200/60 shadow-2xl ring-1 ring-black/[0.03] py-1.5 min-w-[220px] z-50 animate-in fade-in zoom-in-95 duration-150">
                {/* PNG */}
                <button
                  onClick={() => handleExport('png')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] text-blue-500">image</span>
                  <div className="text-left flex-1">
                    <div className="font-semibold flex items-center gap-2">
                      Image (PNG)
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full tracking-wider">Free</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Standard resolution</div>
                  </div>
                </button>

                <div className="h-px bg-slate-100 mx-3 my-1" />

                {/* SVG */}
                <button
                  onClick={() => handleExport('svg')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] text-emerald-500">draw</span>
                  <div className="text-left flex-1">
                    <div className="font-semibold flex items-center gap-2">
                      Vector (SVG)
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-slate-900 text-white rounded-full tracking-wider">⚡ 5 Credits</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Infinitely scalable</div>
                  </div>
                </button>

                <div className="h-px bg-slate-100 mx-3 my-1" />

                {/* PDF */}
                <button
                  onClick={() => handleExport('pdf')}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] text-rose-500">description</span>
                  <div className="text-left flex-1">
                    <div className="font-semibold flex items-center gap-2">
                      Document (PDF)
                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-slate-900 text-white rounded-full tracking-wider">⚡ 5 Credits</span>
                    </div>
                    <div className="text-[11px] text-slate-400">Professional format</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          <button className="hidden lg:flex items-center justify-center rounded-lg h-9 px-4 bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors gap-2">
            <span className="material-symbols-outlined text-[18px]">share</span>
            <span>{t('dashboard.share')}</span>
          </button>
          <button
            onClick={onToggleInsights}
            className="flex items-center justify-center rounded-lg h-9 px-4 bg-slate-900 text-white text-sm font-bold hover:opacity-90 transition-all gap-2 shadow-md"
          >
            <span className="material-symbols-outlined text-[18px]">insights</span>
            <span>{t('dashboard.viewInsights')}</span>
          </button>
        </div>
        <Link
          href="/workspace"
          className="p-2 text-slate-400 hover:text-primary transition-colors"
          title="Back to Workspace"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
      </div>
    </header>
  );
}
