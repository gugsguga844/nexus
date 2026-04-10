'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import en from '@/i18n/en.json';
import pt from '@/i18n/pt.json';

type Dictionary = typeof en;
type Locale = 'en' | 'pt';

const dictionaries: Record<Locale, Dictionary> = { en, pt };

interface I18nContextValue {
    locale: Locale;
    t: (key: string, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
    locale: 'en',
    t: (key) => key,
});

/**
 * Detect locale from browser navigator.
 * Returns 'pt' if the user's preferred language starts with 'pt',
 * otherwise defaults to 'en'.
 */
function detectLocale(): Locale {
    if (typeof navigator === 'undefined') return 'en';
    const lang = navigator.language || (navigator as any).userLanguage || 'en';
    return lang.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

/**
 * Get a nested value from an object using a dot-separated path.
 * e.g. getValue(dict, 'workspace.title') => dict.workspace.title
 */
function getValue(obj: any, path: string): string | undefined {
    return path.split('.').reduce((acc, part) => acc?.[part], obj);
}

export function I18nProvider({ children }: { children: ReactNode }) {
    const locale = useMemo(() => detectLocale(), []);

    const t = useMemo(() => {
        const dict = dictionaries[locale] || dictionaries.en;
        const fallback = dictionaries.en;

        return (key: string, params?: Record<string, string | number>): string => {
            let value = getValue(dict, key) || getValue(fallback, key) || key;

            // Replace {param} placeholders
            if (params) {
                Object.entries(params).forEach(([k, v]) => {
                    value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
                });
            }

            return value;
        };
    }, [locale]);

    return (
        <I18nContext.Provider value={{ locale, t }}>
            {children}
        </I18nContext.Provider>
    );
}

export function useTranslation() {
    return useContext(I18nContext);
}

export type { Locale };
