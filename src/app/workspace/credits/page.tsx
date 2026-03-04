'use client';

import { useAuth } from '@/lib/auth-context';

const packages = [
  { icon: 'bolt', name: 'Starter Bundle', desc: 'Perfect for quick small projects.', price: '$10', credits: 50, popular: false },
  { icon: 'stars', name: 'Pro Creator', desc: 'Ideal for regular meeting mapping.', price: '$25', credits: 150, popular: true },
  { icon: 'diamond', name: 'Enterprise Pack', desc: 'For teams and large archives.', price: '$60', credits: 500, popular: false },
];

const transactions = [
  { type: 'add' as const, title: 'Pro Creator Purchase', date: 'Oct 12, 2023 • Visa **** 4242', amount: '+$25.00', credits: '+150 Credits', positive: true },
  { type: 'remove' as const, title: 'Q4 Marketing Strategy Processing', date: 'Oct 12, 2023 • 12:45 Duration', amount: '—', credits: '-13 Credits', positive: false },
  { type: 'remove' as const, title: 'Product Sync Call Processing', date: 'Oct 11, 2023 • 45:20 Duration', amount: '—', credits: '-46 Credits', positive: false },
];

export default function CreditsPage() {
  const { credits } = useAuth();

  return (
    <div className="p-8">
      <div className="mb-8">
        <h3 className="text-3xl font-black text-slate-900 tracking-tight">Credits &amp; Billing</h3>
        <p className="text-slate-500 mt-1">Refill your credits and view your transaction history.</p>
      </div>

      {/* Balance Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-8 mb-10 flex flex-col md:flex-row items-center gap-8 shadow-sm">
        <div className="bg-primary-workspace/5 p-6 rounded-2xl">
          <span className="material-symbols-outlined text-primary-workspace text-6xl">token</span>
        </div>
        <div className="flex-1 text-center md:text-left">
          <span className="text-xs font-black uppercase tracking-widest text-primary-workspace">Current Balance</span>
          <h4 className="text-5xl font-black text-slate-900 mt-1">
            {credits} <span className="text-2xl text-slate-400">Credits</span>
          </h4>
          <p className="text-slate-500 mt-2">1 Credit = 1 Minute of high-fidelity audio mapping</p>
        </div>
        <div className="shrink-0">
          <button className="px-8 py-3 bg-primary-workspace text-white font-bold rounded-xl shadow-lg shadow-primary-workspace/30 hover:bg-blue-600 transition-all">
            Auto-refill: Off
          </button>
        </div>
      </div>

      {/* Packages */}
      <h4 className="text-xl font-bold text-slate-900 mb-6">Choose a Credit Package</h4>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {packages.map((pkg) => (
          <div
            key={pkg.name}
            className={`group bg-white ${
              pkg.popular ? 'border-2 border-primary-workspace shadow-xl shadow-primary-workspace/10 relative' : 'border border-slate-200 hover:border-primary-workspace hover:shadow-xl hover:shadow-slate-200/50'
            } rounded-xl p-6 flex flex-col gap-4 transition-all`}
          >
            {pkg.popular && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary-workspace text-white px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                Most Popular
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
            <div className="text-2xl font-black text-primary-workspace mt-2">{pkg.credits} Credits</div>
            <button
              className={`w-full py-2.5 mt-2 ${
                pkg.popular
                  ? 'bg-primary-workspace text-white shadow-lg shadow-primary-workspace/20'
                  : 'bg-slate-100 hover:bg-primary-workspace hover:text-white'
              } rounded-lg font-bold text-sm transition-all`}
            >
              Purchase Pack
            </button>
          </div>
        ))}
      </div>

      {/* Transaction History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <h4 className="font-bold text-slate-900">Transaction History</h4>
          <button className="text-sm text-primary-workspace font-bold">Download All Receipts</button>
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
