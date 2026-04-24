'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@/lib/i18n';
import {
  getOutputLanguageOptions,
  type OutputLanguage,
} from '@/lib/output-language';

interface OutputLanguageMenuProps {
  value: OutputLanguage;
  onChange: (value: OutputLanguage) => void;
}

function getCompactLabel(value: OutputLanguage, locale: 'en' | 'pt') {
  if (value === 'auto') {
    return locale === 'pt' ? 'AUTO' : 'AUTO';
  }

  return value.toUpperCase();
}

export default function OutputLanguageMenu({ value, onChange }: OutputLanguageMenuProps) {
  const { locale, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => getOutputLanguageOptions(locale), [locale]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const buttonLabel = getCompactLabel(value, locale);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold tracking-[0.08em] text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('workspace.outputLanguageAria')}
      >
        <span className="material-symbols-outlined text-[16px]">translate</span>
        <span>{buttonLabel}</span>
        <span className="material-symbols-outlined text-[16px]">unfold_more</span>
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-20 min-w-[220px] overflow-hidden rounded-[20px] border border-slate-200 bg-white p-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.12)]">
          {options.map((option) => {
            const active = option.value === value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-sm transition-colors ${
                  active
                    ? 'bg-[#fff7ed] text-slate-950'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
                role="menuitemradio"
                aria-checked={active}
              >
                <span className="font-medium">{option.label}</span>
                <span className={`material-symbols-outlined text-[16px] ${active ? 'text-orange-500' : 'text-transparent'}`}>
                  check
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
