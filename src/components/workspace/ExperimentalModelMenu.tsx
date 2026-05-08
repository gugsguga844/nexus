'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@/lib/i18n';
import {
  getGeminiMapModelOptions,
  type GeminiMapModelPreference,
} from '@/lib/gemini-models';

interface ExperimentalModelMenuProps {
  value: GeminiMapModelPreference;
  onChange: (value: GeminiMapModelPreference) => void;
  showExperimentalOptions?: boolean;
}

function getCompactLabel(value: GeminiMapModelPreference, locale: 'en' | 'pt') {
  if (value === 'auto') return locale === 'pt' ? 'Rápido' : 'Fast';
  if (value === 'quality') return locale === 'pt' ? 'Alta' : 'Pro';
  if (value === 'gemini-2.5-flash') return '2.5F';
  if (value === 'gemini-3-flash-preview') return '3F';
  if (value === 'gemini-2.5-pro') return '2.5P';
  if (value === 'gemini-3.1-pro-preview') return '3.1P';
  if (value === 'openai:gpt-4.1-mini') return 'O4m';
  if (value === 'openai:gpt-5.4-nano') return 'O54n';
  if (value === 'openai:gpt-5') return 'O5';
  return 'O51';
}

export default function ExperimentalModelMenu({ value, onChange, showExperimentalOptions = false }: ExperimentalModelMenuProps) {
  const { locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => getGeminiMapModelOptions(locale, showExperimentalOptions), [locale, showExperimentalOptions]);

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3 py-2 text-xs font-semibold tracking-[0.08em] text-slate-600 transition-colors hover:border-orange-200 hover:text-slate-950"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={locale === 'pt' ? 'Selecionar qualidade da IA' : 'Select AI quality'}
      >
        <span className="material-symbols-outlined text-[16px]">tune</span>
        <span>{getCompactLabel(value, locale)}</span>
        <span className="material-symbols-outlined text-[16px]">unfold_more</span>
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+0.5rem)] z-20 min-w-[290px] overflow-hidden rounded-[20px] border border-slate-200 bg-white p-1.5 shadow-[0_18px_40px_rgba(15,23,42,0.12)]">
          <div className="px-3 pb-2 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              {locale === 'pt' ? 'Qualidade da IA' : 'AI quality'}
            </p>
          </div>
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
                className={`flex w-full items-start justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-[#fff7ed] text-slate-950'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
                role="menuitemradio"
                aria-checked={active}
              >
                <div>
                  <span className="block text-sm font-medium">{option.label}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-400">{option.hint}</span>
                </div>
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
