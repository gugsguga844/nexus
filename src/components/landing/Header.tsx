'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n';

export default function LandingHeader() {
  const { user } = useAuth();
  const router = useRouter();
  const { t } = useTranslation();

  const handleStart = () => {
    if (user) {
      router.push('/workspace');
    } else {
      router.push('/login');
    }
  };

  return (
    <header className="fixed top-0 z-[100] w-full border-b border-slate-200/70 bg-white/75 backdrop-blur-2xl">
      <div className="mx-auto flex h-18 max-w-[1280px] items-center justify-between px-6 lg:h-20 lg:px-10">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-[0_10px_30px_rgba(15,23,42,0.18)]">
            <span className="material-symbols-outlined text-[20px]">account_tree</span>
          </div>
          <div>
            <div className="text-[15px] font-semibold tracking-[-0.03em] text-slate-950">NexusMap</div>
            <div className="text-[11px] text-slate-500">{t('landing.header.tagline')}</div>
          </div>
        </Link>

        <nav className="hidden items-center gap-8 lg:flex">
          <a className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950" href="#product">{t('landing.header.product')}</a>
          <a className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950" href="#features">{t('landing.header.workflows')}</a>
          <a className="text-sm font-medium text-slate-500 transition-colors hover:text-slate-950" href="#pricing">{t('landing.header.pricing')}</a>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <Link href="/workspace" className="hidden text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 sm:inline-flex">
              {t('brand.workspace')}
            </Link>
          ) : (
            <button onClick={handleStart} className="hidden text-sm font-medium text-slate-600 transition-colors hover:text-slate-950 sm:inline-flex">
              {t('landing.header.login')}
            </button>
          )}
          <button
            onClick={handleStart}
            className="inline-flex items-center justify-center rounded-full bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-slate-800"
          >
            {t('landing.header.start')}
          </button>
        </div>
      </div>
    </header>
  );
}
