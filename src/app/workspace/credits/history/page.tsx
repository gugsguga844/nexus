'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { createClient } from '@/lib/supabase';
import CreditActivityList from '@/components/workspace/CreditActivityList';
import type { CreditTransaction } from '@/lib/credit-activity';

const PAGE_SIZE = 20;

export default function CreditHistoryPage() {
  const { user } = useAuth();
  const { locale } = useTranslation();
  const supabase = useMemo(() => createClient(), []);

  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialTransactions() {
      if (!user) return;
      setLoadingTransactions(true);
      setTransactionsError(null);

      const { data, error } = await supabase
        .from('credit_transactions')
        .select('id, amount, balance_after, reason, metadata, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1);

      if (cancelled) return;

      if (error) {
        setTransactions([]);
        setHasMore(false);
        setTransactionsError(
          locale === 'pt'
            ? 'Não foi possível carregar seu histórico de créditos agora.'
            : 'We could not load your credit activity right now.'
        );
      } else {
        const rows = (data ?? []) as CreditTransaction[];
        setTransactions(rows);
        setHasMore(rows.length === PAGE_SIZE);
      }

      setLoadingTransactions(false);
    }

    loadInitialTransactions();

    return () => {
      cancelled = true;
    };
  }, [locale, supabase, user]);

  const handleLoadMore = async () => {
    if (!user || loadingMore || !hasMore) return;

    setLoadingMore(true);
    setTransactionsError(null);

    const from = transactions.length;
    const to = from + PAGE_SIZE - 1;

    const { data, error } = await supabase
      .from('credit_transactions')
      .select('id, amount, balance_after, reason, metadata, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      setTransactionsError(
        locale === 'pt'
          ? 'Não foi possível carregar mais movimentações agora.'
          : 'We could not load more activity right now.'
      );
      setLoadingMore(false);
      return;
    }

    const rows = (data ?? []) as CreditTransaction[];
    setTransactions((existing) => [...existing, ...rows]);
    setHasMore(rows.length === PAGE_SIZE);
    setLoadingMore(false);
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-8 flex flex-col gap-4">
        <Link
          href="/workspace/credits"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-slate-950"
        >
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          {locale === 'pt' ? 'Voltar para créditos' : 'Back to Credits'}
        </Link>

        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-700/70">
            {locale === 'pt' ? 'Histórico completo' : 'Full history'}
          </span>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-slate-950">
            {locale === 'pt' ? 'Todas as movimentações de créditos.' : 'All credit activity.'}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            {locale === 'pt'
              ? 'Aqui você pode acompanhar compras, bônus, consumos e reembolsos com mais espaço e sem comprimir a página principal.'
              : 'Track purchases, bonuses, usage, and refunds here with more breathing room and without crowding the main billing page.'}
          </p>
        </div>
      </div>

      <section className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
        <CreditActivityList
          transactions={transactions}
          loading={loadingTransactions}
          error={transactionsError}
          emptyTitle={locale === 'pt' ? 'Nenhuma movimentação ainda' : 'No activity yet'}
          emptyDescription={
            locale === 'pt'
              ? 'Assim que você comprar créditos, verificar sua conta ou usar IA, o histórico aparecerá aqui.'
              : 'Once you purchase credits, verify your account, or use AI features, the ledger will appear here.'
          }
          footer={
            !loadingTransactions && transactions.length > 0 ? (
              <div className="pt-2">
                {hasMore ? (
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-[20px] border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loadingMore
                      ? locale === 'pt'
                        ? 'Carregando mais...'
                        : 'Loading more...'
                      : locale === 'pt'
                        ? 'Carregar mais'
                        : 'Load more'}
                  </button>
                ) : (
                  <div className="rounded-[20px] border border-slate-200 bg-slate-50 px-4 py-3 text-center text-sm text-slate-500">
                    {locale === 'pt' ? 'Você chegou ao fim do histórico.' : 'You reached the end of the history.'}
                  </div>
                )}
              </div>
            ) : null
          }
        />
      </section>
    </div>
  );
}
