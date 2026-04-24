'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { createClient } from '@/lib/supabase';
import CreditActivityList from '@/components/workspace/CreditActivityList';
import type { CreditTransaction } from '@/lib/credit-activity';

export default function CreditsPage() {
  const { credits, user, refreshCredits, identityVerified, verificationBonusClaimed } = useAuth();
  const { locale } = useTranslation();
  const searchParams = useSearchParams();
  const supabase = useMemo(() => createClient(), []);

  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      setSuccessMsg(
        locale === 'pt'
          ? 'Pagamento confirmado. Seus créditos já estão disponíveis.'
          : 'Payment confirmed. Your credits are now available.'
      );
      refreshCredits();
      const timer = setTimeout(() => setSuccessMsg(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [searchParams, refreshCredits, locale]);

  useEffect(() => {
    let cancelled = false;

    async function loadTransactions() {
      if (!user) return;
      setLoadingTransactions(true);
      setTransactionsError(null);

      const { data, error } = await supabase
        .from('credit_transactions')
        .select('id, amount, balance_after, reason, metadata, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (cancelled) return;

      if (error) {
        setTransactions([]);
        setTransactionsError(
          locale === 'pt'
            ? 'Não foi possível carregar seu histórico de créditos agora.'
            : 'We could not load your credit activity right now.'
        );
      } else {
        setTransactions((data ?? []) as CreditTransaction[]);
      }

      setLoadingTransactions(false);
    }

    loadTransactions();
    return () => {
      cancelled = true;
    };
  }, [user, supabase, locale]);

  const handlePurchase = async (packageId: string) => {
    if (!user) return;
    setPurchasing(packageId);

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId, locale }),
      });

      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        console.error('Checkout error:', data.error);
      }
    } catch (err) {
      console.error('Purchase failed:', err);
    } finally {
      setPurchasing(null);
    }
  };

  const currency = locale === 'pt' ? 'R$' : '$';
  const packages = [
    {
      id: 'starter',
      icon: 'bolt',
      name: locale === 'pt' ? 'Starter' : 'Starter',
      desc: locale === 'pt' ? 'Para mapear ideias do dia a dia com folga.' : 'For everyday idea mapping without friction.',
      price: `${currency}9,90`,
      credits: 50,
      popular: false,
    },
    {
      id: 'pro',
      icon: 'stars',
      name: locale === 'pt' ? 'Pro' : 'Pro',
      desc: locale === 'pt' ? 'Melhor custo para quem usa NexusMap toda semana.' : 'Best value for teams and frequent creators.',
      price: `${currency}29,90`,
      credits: 215,
      popular: true,
    },
  ];

  const monthlySummary = useMemo(() => {
    const now = new Date();
    let added = 0;
    let spent = 0;

    for (const tx of transactions) {
      const createdAt = new Date(tx.created_at);
      if (createdAt.getMonth() !== now.getMonth() || createdAt.getFullYear() !== now.getFullYear()) continue;
      if (tx.amount > 0) added += tx.amount;
      if (tx.amount < 0) spent += Math.abs(tx.amount);
    }

    return { added, spent };
  }, [transactions]);

  const recentTransactions = useMemo(() => transactions.slice(0, 5), [transactions]);

  const quickFacts = [
    {
      icon: 'flash_on',
      title: locale === 'pt' ? 'Promptos e ações rápidas' : 'Prompts and quick AI actions',
      desc: locale === 'pt' ? '1 crédito por geração via prompt e por microações do canvas.' : '1 credit for prompt generation and canvas micro-actions.',
    },
    {
      icon: 'picture_as_pdf',
      title: locale === 'pt' ? 'PDFs e documentos' : 'PDFs and documents',
      desc: locale === 'pt' ? 'Em geral, 1 crédito a cada 5 páginas.' : 'Usually 1 credit for every 5 pages.',
    },
    {
      icon: 'smart_display',
      title: locale === 'pt' ? 'YouTube e áudio' : 'YouTube and audio',
      desc: locale === 'pt' ? 'O custo acompanha a duração do conteúdo.' : 'Cost scales with the length of the source material.',
    },
  ];

  return (
    <div className="p-6 lg:p-8">
      {successMsg && (
        <div className="mb-6 rounded-[24px] border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-800 shadow-[0_18px_40px_rgba(16,185,129,0.08)]">
          {successMsg}
        </div>
      )}

      <div className="mb-8 flex flex-col gap-3">
        <span className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-700/70">
          {locale === 'pt' ? 'Créditos' : 'Credits'}
        </span>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.05em] text-slate-950">
              {locale === 'pt' ? 'Seu espaço de consumo e recarga.' : 'Your usage and top-up hub.'}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              {locale === 'pt'
                ? 'Agora esta área mostra o saldo real, o histórico real de movimentações e uma explicação honesta de como os créditos são usados no NexusMap.'
                : 'This area now shows your real balance, real credit activity, and a clear view of how credits are used across NexusMap.'}
            </p>
          </div>
          <Link
            href="/workspace/support"
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="material-symbols-outlined text-[18px] text-orange-500">support_agent</span>
            {locale === 'pt' ? 'Precisou de ajuda?' : 'Need help?'}
          </Link>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.45fr_0.85fr]">
        <section className="rounded-[32px] border border-orange-100 bg-[linear-gradient(135deg,#fffaf6_0%,#ffffff_55%,#fff4eb_100%)] p-6 shadow-[0_24px_60px_rgba(146,64,14,0.08)]">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/80">
                <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                {locale === 'pt' ? 'Saldo disponível' : 'Available balance'}
              </div>
              <div>
                <div className="text-6xl font-semibold tracking-[-0.07em] text-slate-950">{credits}</div>
                <p className="mt-2 text-sm text-slate-500">
                  {locale === 'pt'
                    ? 'Créditos são consumidos quando você gera mapas, expande nós com IA ou exporta resultados.'
                    : 'Credits are used when you generate maps, expand nodes with AI, or export results.'}
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[24px] border border-white bg-white/85 p-4 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {locale === 'pt' ? 'Este mês' : 'This month'}
                </p>
                <div className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-slate-950">+{monthlySummary.added}</div>
                <p className="mt-1 text-sm text-slate-500">{locale === 'pt' ? 'Créditos adicionados' : 'Credits added'}</p>
              </div>
              <div className="rounded-[24px] border border-white bg-white/85 p-4 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {locale === 'pt' ? 'Uso recente' : 'Recent usage'}
                </p>
                <div className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-slate-950">-{monthlySummary.spent}</div>
                <p className="mt-1 text-sm text-slate-500">{locale === 'pt' ? 'Créditos consumidos' : 'Credits consumed'}</p>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-[32px] border border-orange-100 bg-white p-6 shadow-[0_24px_60px_rgba(146,64,14,0.06)]">
          <div className="flex items-start gap-3">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
              <span className="material-symbols-outlined text-[24px]">
                {identityVerified ? 'verified' : 'shield'}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.03em] text-slate-950">
                {locale === 'pt' ? 'Status da conta' : 'Account status'}
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                {identityVerified
                  ? locale === 'pt'
                    ? 'Sua identidade já foi verificada e o bônus foi registrado.'
                    : 'Your identity is verified and the bonus has already been recorded.'
                  : locale === 'pt'
                    ? 'Verificar a conta libera mais confiança e rende 10 créditos extras.'
                    : 'Verifying your account adds trust and unlocks 10 extra credits.'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                {locale === 'pt' ? 'Verificação' : 'Verification'}
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {identityVerified
                  ? locale === 'pt'
                    ? 'Concluída'
                    : 'Completed'
                  : locale === 'pt'
                    ? 'Pendente'
                    : 'Pending'}
              </p>
            </div>
            <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                {locale === 'pt' ? 'Bônus de boas-vindas' : 'Welcome bonus'}
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {verificationBonusClaimed
                  ? locale === 'pt'
                    ? 'Resgatado'
                    : 'Claimed'
                  : locale === 'pt'
                    ? 'Disponível'
                    : 'Available'}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section className="mt-8">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-[-0.04em] text-slate-950">
              {locale === 'pt' ? 'Comprar créditos' : 'Top up your balance'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {locale === 'pt'
                ? 'Mantivemos os pacotes simples e próximos da forma como o produto é usado hoje.'
                : 'We kept the packages simple and aligned with how the product is used today.'}
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2 xl:max-w-4xl">
          {packages.map((pkg) => (
            <article
              key={pkg.id}
              className={`relative overflow-hidden rounded-[30px] border p-6 transition-all ${
                pkg.popular
                  ? 'border-slate-800 bg-slate-950 text-white shadow-[0_24px_70px_rgba(15,23,42,0.28)]'
                  : 'border-orange-100 bg-white text-slate-950 shadow-[0_20px_50px_rgba(146,64,14,0.06)]'
              }`}
            >
              {pkg.popular && (
                <div className="absolute right-5 top-5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/80">
                  {locale === 'pt' ? 'Mais escolhido' : 'Most popular'}
                </div>
              )}

              <div className={`inline-flex size-12 items-center justify-center rounded-2xl ${pkg.popular ? 'bg-white/10 text-white' : 'bg-orange-50 text-orange-600'}`}>
                <span className="material-symbols-outlined text-[24px]">{pkg.icon}</span>
              </div>

              <div className="mt-6 flex items-end justify-between gap-4">
                <div>
                  <h3 className={`text-2xl font-semibold tracking-[-0.04em] ${pkg.popular ? 'text-white' : 'text-slate-950'}`}>{pkg.name}</h3>
                  <p className={`mt-2 text-sm leading-6 ${pkg.popular ? 'text-slate-300' : 'text-slate-500'}`}>{pkg.desc}</p>
                </div>
                <div className={`text-3xl font-semibold tracking-[-0.06em] ${pkg.popular ? 'text-white' : 'text-slate-950'}`}>{pkg.price}</div>
              </div>

              <div className={`mt-6 rounded-[24px] border px-4 py-4 ${pkg.popular ? 'border-white/10 bg-white/5' : 'border-orange-100 bg-[#fff8f3]'}`}>
                <div className={`text-4xl font-semibold tracking-[-0.06em] ${pkg.popular ? 'text-white' : 'text-slate-950'}`}>{pkg.credits}</div>
                <p className={`mt-1 text-sm ${pkg.popular ? 'text-slate-300' : 'text-slate-500'}`}>
                  {locale === 'pt' ? 'créditos adicionados imediatamente após o pagamento' : 'credits added immediately after payment'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handlePurchase(pkg.id)}
                disabled={purchasing === pkg.id}
                className={`mt-6 inline-flex w-full items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                  pkg.popular
                    ? 'bg-white text-slate-950 hover:bg-slate-100'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {purchasing === pkg.id
                  ? locale === 'pt'
                    ? 'Redirecionando...'
                    : 'Redirecting...'
                  : locale === 'pt'
                    ? 'Comprar pacote'
                    : 'Buy package'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8 grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
          <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
            {locale === 'pt' ? 'Como os créditos funcionam' : 'How credits work'}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {locale === 'pt'
              ? 'Essa área precisava ficar mais clara. Então trouxemos a lógica real de consumo para perto da compra.'
              : 'This area needed to be clearer, so the real usage logic now sits right next to purchasing.'}
          </p>

          <div className="mt-5 grid gap-3">
            {quickFacts.map((fact) => (
              <div key={fact.title} className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex size-10 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
                    <span className="material-symbols-outlined text-[20px]">{fact.icon}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-950">{fact.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-500">{fact.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                {locale === 'pt' ? 'Atividade de créditos' : 'Credit activity'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {locale === 'pt'
                  ? 'Compras, bônus e consumos reais aparecem aqui.'
                  : 'Real purchases, bonuses, and usage show up here.'}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <CreditActivityList
              transactions={recentTransactions}
              loading={loadingTransactions}
              error={transactionsError}
              emptyTitle={locale === 'pt' ? 'Nenhuma movimentação ainda' : 'No activity yet'}
              emptyDescription={
                locale === 'pt'
                  ? 'Assim que você comprar créditos, verificar sua conta ou usar IA, o histórico aparecerá aqui.'
                  : 'Once you purchase credits, verify your account, or use AI features, the ledger will appear here.'
              }
              footer={
                !loadingTransactions && !transactionsError && transactions.length > 5 ? (
                  <div className="pt-2">
                    <Link
                      href="/workspace/credits/history"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-[20px] border border-orange-100 bg-white px-4 py-3 text-sm font-medium text-orange-700 transition-colors hover:bg-[#fff8f2] hover:text-orange-800"
                    >
                      {locale === 'pt' ? 'Ver todo o histórico' : 'View all history'}
                      <span className="material-symbols-outlined text-[18px]">north_east</span>
                    </Link>
                  </div>
                ) : null
              }
            />
          </div>
        </div>
      </section>
    </div>
  );
}
