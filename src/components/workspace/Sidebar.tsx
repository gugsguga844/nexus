'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { useState } from 'react';
import { isSupportAdminEmail } from '@/lib/support-admin';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { t } = useTranslation();
  const [signingOut, setSigningOut] = useState(false);

  const navItems = [
    { href: '/workspace', icon: 'dashboard', label: t('nav.library') },
    { href: '/workspace/credits', icon: 'payments', label: t('nav.credits') },
    { href: '/workspace/support', icon: 'support_agent', label: t('nav.support') },
    ...(isSupportAdminEmail(user?.email)
      ? [{ href: '/workspace/support/admin', icon: 'admin_panel_settings', label: t('nav.supportAdmin') }]
      : []),
    { href: '/workspace/settings', icon: 'settings', label: t('nav.settings') },
  ];

  const initials = user?.displayName
    ? user.displayName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
    : 'U';

  return (
    <aside className="hidden w-72 shrink-0 border-r border-orange-100 bg-[#fff8f3] lg:flex lg:flex-col lg:justify-between">
      <div className="p-5">
        <div className="rounded-[28px] border border-orange-100 bg-white/90 p-5 shadow-[0_18px_45px_rgba(146,64,14,0.06)]">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-[0_10px_25px_rgba(15,23,42,0.16)]">
              <span className="material-symbols-outlined text-[22px]">hub</span>
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-[-0.03em] text-slate-950">NexusMap</h1>
              <p className="text-xs text-orange-700/80">{t('brand.workspace')}</p>
            </div>
          </div>
          <nav className="mt-5 flex flex-col gap-2">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-[0_12px_28px_rgba(15,23,42,0.14)]'
                      : 'text-slate-600 hover:bg-orange-50 hover:text-slate-950'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-5 pt-0">
        <div className="rounded-[28px] border border-orange-100 bg-white/90 p-4 shadow-[0_18px_45px_rgba(146,64,14,0.06)]">
          <div className="flex items-center gap-3">
            {user?.photoURL ? (
              <Image
                src={user.photoURL}
                alt={user.displayName || t('settings.profileLabel')}
                width={44}
                height={44}
                unoptimized
                className="size-11 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-300 via-amber-200 to-rose-200 text-sm font-semibold text-slate-950">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-950">{user?.displayName || t('common.user')}</p>
              <p className="truncate text-xs text-slate-500">{user?.email || t('common.anonymous')}</p>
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
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px] text-rose-400">logout</span>
            {signingOut ? t('settings.signingOut') : t('settings.signOut')}
          </button>
        </div>
      </div>
    </aside>
  );
}
