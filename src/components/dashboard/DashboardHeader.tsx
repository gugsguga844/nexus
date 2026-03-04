'use client';

import Link from 'next/link';

interface DashboardHeaderProps {
  title: string;
  onToggleInsights: () => void;
}

export default function DashboardHeader({ title, onToggleInsights }: DashboardHeaderProps) {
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
          <button className="hidden lg:flex items-center justify-center rounded-lg h-9 px-4 bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors gap-2">
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export</span>
          </button>
          <button className="hidden lg:flex items-center justify-center rounded-lg h-9 px-4 bg-slate-100 text-slate-700 text-sm font-bold hover:bg-slate-200 transition-colors gap-2">
            <span className="material-symbols-outlined text-[18px]">share</span>
            <span>Share</span>
          </button>
          <button
            onClick={onToggleInsights}
            className="flex items-center justify-center rounded-lg h-9 px-4 bg-slate-900 text-white text-sm font-bold hover:opacity-90 transition-all gap-2 shadow-md"
          >
            <span className="material-symbols-outlined text-[18px]">insights</span>
            <span>View Insights</span>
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
