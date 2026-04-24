'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n';
import {
  formatCreditActivityLabel,
  formatCreditActivityNote,
  type CreditTransaction,
} from '@/lib/credit-activity';

interface CreditActivityListProps {
  transactions: CreditTransaction[];
  loading: boolean;
  error: string | null;
  emptyTitle: string;
  emptyDescription: string;
  footer?: ReactNode;
}

export default function CreditActivityList({
  transactions,
  loading,
  error,
  emptyTitle,
  emptyDescription,
  footer,
}: CreditActivityListProps) {
  const { locale, t } = useTranslation();

  if (loading) {
    return (
      <div className="rounded-[24px] border border-slate-200 bg-slate-50 px-5 py-10 text-center text-sm text-slate-500">
        {t('credits.loadingActivity')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-[24px] border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="rounded-[24px] border border-slate-200 bg-slate-50 px-5 py-10 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-[0_12px_30px_rgba(15,23,42,0.06)]">
          <span className="material-symbols-outlined text-[22px]">receipt_long</span>
        </div>
        <h3 className="mt-4 text-base font-semibold text-slate-950">{emptyTitle}</h3>
        <p className="mt-2 text-sm leading-6 text-slate-500">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {transactions.map((tx) => {
        const positive = tx.amount > 0;

        return (
          <div
            key={tx.id}
            className="flex flex-col gap-4 rounded-[24px] border border-slate-200 bg-slate-50 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <div className={`flex size-11 items-center justify-center rounded-2xl ${positive ? 'bg-emerald-100 text-emerald-700' : 'bg-white text-slate-700'}`}>
                <span className="material-symbols-outlined text-[20px]">
                  {positive ? 'north_east' : 'south_west'}
                </span>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-950">
                  {formatCreditActivityLabel(tx.reason, tx.metadata, locale)}
                </p>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  {formatCreditActivityNote(tx, locale)}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className={`text-lg font-semibold tracking-[-0.03em] ${positive ? 'text-emerald-700' : 'text-slate-950'}`}>
                {positive ? '+' : ''}
                {tx.amount}
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">
                {t('credits.balanceAfter', { count: tx.balance_after })}
              </p>
            </div>
          </div>
        );
      })}

      {footer}
    </div>
  );
}
