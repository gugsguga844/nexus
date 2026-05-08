'use client';

import { useTranslation } from '@/lib/i18n';

export default function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-slate-200 bg-white py-20">
      <div className="mx-auto max-w-[1280px] px-6 lg:px-10">
        <div className="flex flex-col gap-14 border-b border-slate-200 pb-14 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-2xl border border-slate-200 bg-slate-950 text-white">
                <span className="material-symbols-outlined text-[18px]">account_tree</span>
              </div>
              <div>
                <div className="text-base font-semibold tracking-[-0.03em] text-slate-950">NexusMap</div>
                <div className="text-sm text-slate-500">{t('landing.footer.tagline')}</div>
              </div>
            </div>
            <p className="text-sm leading-6 text-slate-500">
              {t('landing.footer.description')}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-12 md:grid-cols-3">
            <div className="space-y-4">
              <h5 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t('landing.footer.product')}</h5>
              <ul className="space-y-3 text-sm text-slate-600">
                <li><a className="transition-colors hover:text-slate-950" href="#product">{t('landing.footer.demo')}</a></li>
                <li><a className="transition-colors hover:text-slate-950" href="#features">{t('landing.footer.features')}</a></li>
                <li><a className="transition-colors hover:text-slate-950" href="#pricing">{t('landing.footer.pricing')}</a></li>
              </ul>
            </div>
            <div className="space-y-4">
              <h5 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t('landing.footer.company')}</h5>
              <ul className="space-y-3 text-sm text-slate-600">
                <li><a className="transition-colors hover:text-slate-950" href="/login">{t('landing.footer.login')}</a></li>
                <li><a className="transition-colors hover:text-slate-950" href="/register">{t('landing.footer.createAccount')}</a></li>
              </ul>
            </div>
            <div className="space-y-4">
              <h5 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{t('landing.footer.contact')}</h5>
              <div className="flex gap-3">
                <a className="flex size-11 items-center justify-center rounded-2xl border border-slate-200 text-slate-500 transition-all hover:border-slate-950 hover:text-slate-950" href="#">
                  <span className="material-symbols-outlined text-[18px]">mail</span>
                </a>
                <a className="flex size-11 items-center justify-center rounded-2xl border border-slate-200 text-slate-500 transition-all hover:border-slate-950 hover:text-slate-950" href="#">
                  <span className="material-symbols-outlined text-[18px]">language</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 pt-8 text-sm text-slate-400 md:flex-row md:items-center md:justify-between">
          <p>{t('landing.footer.copyright')}</p>
          <p>{t('landing.footer.flow')}</p>
        </div>
      </div>
    </footer>
  );
}
