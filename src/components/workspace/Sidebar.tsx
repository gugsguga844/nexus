'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { useState } from 'react';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { t } = useTranslation();
  const [signingOut, setSigningOut] = useState(false);

  const navItems = [
    { href: '/workspace', icon: 'folder', label: t('nav.library') },
    { href: '/workspace/credits', icon: 'payments', label: t('nav.credits') },
    { href: '/workspace/settings', icon: 'settings', label: t('nav.settings') },
  ];

  const initials = user?.displayName
    ? user.displayName.split(' ').map(n => n[0]).join('').toUpperCase()
    : 'U';

  return (
    <aside className="w-64 border-r border-slate-200 flex flex-col justify-between p-6 bg-white shrink-0">
      <div className="flex flex-col gap-8">
        <div className="flex items-center gap-3">
          <div className="bg-primary-workspace/10 p-2 rounded-xl">
            <span className="material-symbols-outlined text-primary-workspace text-3xl">hub</span>
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">NexusMap</h1>
            <p className="text-xs text-primary-workspace font-medium uppercase tracking-widest">{t('brand.tagline')}</p>
          </div>
        </div>
        <nav className="flex flex-col gap-2">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${isActive
                  ? 'bg-primary-workspace text-white shadow-lg shadow-primary-workspace/20'
                  : 'text-slate-600 hover:bg-slate-50'
                  }`}
              >
                <span className="material-symbols-outlined">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
      <div className="pt-6 border-t border-slate-200">
        <div className="flex items-center gap-3 px-2">
          <div className="size-10 rounded-full bg-gradient-to-tr from-primary-workspace to-purple-500 flex items-center justify-center text-white">
            <span className="font-bold">{initials}</span>
          </div>
          <div className="flex flex-col overflow-hidden">
            <p className="text-sm font-bold truncate text-slate-900">{user?.displayName || t('common.user')}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email || t('common.anonymous')}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={signingOut}
          onClick={async () => {
            if (signingOut) return;
            setSigningOut(true);
            try {
              await signOut();
              router.push('/');
            } finally {
              setSigningOut(false);
            }
          }}
          className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold py-2 rounded-xl transition-all border border-slate-200 shadow-sm mt-2 group cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-[20px] transition-transform group-hover:-translate-x-0.5 text-red-500">logout</span>
          <span className="text-sm">Log Out</span>
        </button>
      </div>
    </aside>
  );
}
