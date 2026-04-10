'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import { useSearchParams } from 'next/navigation';

export default function CreditsPage() {
  const { credits, user, refreshCredits } = useAuth();
  const { t, locale } = useTranslation();
  const searchParams = useSearchParams();
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState('');

  // Check for successful payment redirect
  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      setSuccessMsg(locale === 'pt' ? '✅ Pagamento confirmado! Créditos adicionados.' : '✅ Payment confirmed! Credits added to your account.');
      refreshCredits();
      const timer = setTimeout(() => setSuccessMsg(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [searchParams, refreshCredits, locale]);

  const handlePurchase = async (packageId: string) => {
    if (!user) return;
    setPurchasing(packageId);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId, locale, userId: user.id }),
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

  // PPP pricing display
  const currency = locale === 'pt' ? 'R$' : '$';
  const packages = [
    { id: 'starter', icon: 'bolt', name: t('credits.starterName'), desc: t('credits.starterDesc'), price: `${currency}9,90`, credits: 50, popular: false },
    { id: 'pro', icon: 'stars', name: t('credits.proName'), desc: t('credits.proDesc'), price: `${currency}29,90`, credits: 215, popular: true },
  ];

  const transactions = [
    { type: 'add' as const, title: 'Pro Creator Purchase', date: 'Oct 12, 2023 • Visa **** 4242', amount: '+$25.00', credits: '+150 Credits', positive: true },
    { type: 'remove' as const, title: 'Q4 Marketing Strategy Processing', date: 'Oct 12, 2023 • 12:45 Duration', amount: '—', credits: '-13 Credits', positive: false },
    { type: 'remove' as const, title: 'Product Sync Call Processing', date: 'Oct 11, 2023 • 45:20 Duration', amount: '—', credits: '-46 Credits', positive: false },
  ];

  return (
    <div className="p-8">
      {/* Success banner */}
      {successMsg && (
        <div className="mb-6 bg-green-50 border border-green-200 text-green-700 px-6 py-3 rounded-xl font-semibold text-sm animate-in fade-in">
          {successMsg}
        </div>
      )}

      <div className="mb-8">
        <h3 className="text-3xl font-black text-slate-900 tracking-tight">{t('credits.title')}</h3>
        <p className="text-slate-500 mt-1">{t('credits.subtitle')}</p>
      </div>

      {/* Balance Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-8 mb-10 flex flex-col md:flex-row items-center gap-8 shadow-sm">
        <div className="bg-primary-workspace/5 p-6 rounded-2xl">
          <span className="material-symbols-outlined text-primary-workspace text-6xl">token</span>
        </div>
        <div className="flex-1 text-center md:text-left">
          <span className="text-xs font-black uppercase tracking-widest text-primary-workspace">{t('credits.currentBalance')}</span>
          <h4 className="text-5xl font-black text-slate-900 mt-1">
            {credits} <span className="text-2xl text-slate-400">{t('credits.creditsLabel')}</span>
          </h4>
          <p className="text-slate-500 mt-2">{t('credits.creditExplanation')}</p>
        </div>
      </div>

      {/* Packages */}
      <h4 className="text-xl font-bold text-slate-900 mb-6">{t('credits.choosePackage')}</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12 max-w-2xl">
        {packages.map((pkg) => (
          <div
            key={pkg.id}
            className={`group bg-white ${pkg.popular ? 'border-2 border-primary-workspace shadow-xl shadow-primary-workspace/10 relative' : 'border border-slate-200 hover:border-primary-workspace hover:shadow-xl hover:shadow-slate-200/50'
              } rounded-xl p-6 flex flex-col gap-4 transition-all`}
          >
            {pkg.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary-workspace text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                {t('credits.mostPopular')}
              </div>
            )}
            <div className="flex justify-between items-start">
              <div className={`p-3 ${pkg.popular ? 'bg-primary-workspace/10 text-primary-workspace' : 'bg-slate-50 group-hover:bg-primary-workspace/10 group-hover:text-primary-workspace'} rounded-lg transition-colors`}>
                <span className="material-symbols-outlined">{pkg.icon}</span>
              </div>
              <span className="text-2xl font-black text-slate-900">{pkg.price}</span>
            </div>
            <div>
              <h5 className="font-bold text-slate-900 text-lg">{pkg.name}</h5>
              <p className="text-slate-500 text-sm mt-1">{pkg.desc}</p>
            </div>
            <div className="text-2xl font-black text-primary-workspace mt-2">{pkg.credits} {t('credits.creditsLabel')}</div>
            <button
              onClick={() => handlePurchase(pkg.id)}
              disabled={purchasing === pkg.id}
              className={`w-full py-2.5 mt-2 ${pkg.popular
                  ? 'bg-primary-workspace text-white shadow-lg shadow-primary-workspace/20'
                  : 'bg-slate-100 hover:bg-primary-workspace hover:text-white'
                } rounded-lg font-bold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {purchasing === pkg.id ? '...' : t('credits.purchasePack')}
            </button>
          </div>
        ))}
      </div>

      {/* Transaction History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <h4 className="font-bold text-slate-900">{t('credits.transactionHistory')}</h4>
          <button className="text-sm text-primary-workspace font-bold">{t('credits.downloadReceipts')}</button>
        </div>
        <div className="divide-y divide-slate-100">
          {transactions.map((tx, i) => (
            <div key={i} className="px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`size-10 ${tx.positive ? 'bg-green-50 text-green-600' : 'bg-slate-50 text-slate-400'} rounded-lg flex items-center justify-center`}>
                  <span className="material-symbols-outlined">{tx.type === 'add' ? 'add_circle' : 'remove_circle'}</span>
                </div>
                <div>
                  <p className="font-bold text-slate-900">{tx.title}</p>
                  <p className="text-xs text-slate-500">{tx.date}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-bold text-slate-900">{tx.amount}</p>
                <p className={`text-xs font-bold ${tx.positive ? 'text-green-600' : 'text-slate-500'}`}>{tx.credits}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
