'use client';

import { useCallback } from 'react';

interface InsufficientCreditsModalProps {
  open: boolean;
  onClose: () => void;
  creditsRequired?: number;
  creditsAvailable?: number;
}

export default function InsufficientCreditsModal({
  open,
  onClose,
  creditsRequired,
  creditsAvailable,
}: InsufficientCreditsModalProps) {
  const handleBuyCredits = useCallback(() => {
    window.location.href = '/workspace/credits';
  }, []);

  if (!open) return null;

  const shortfall =
    creditsRequired && creditsAvailable !== undefined
      ? creditsRequired - creditsAvailable
      : null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-200/60 w-full max-w-md overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        {/* Header — matches app primary blue */}
        <div className="bg-gradient-to-r from-primary to-blue-500 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-white/20 flex items-center justify-center">
              <span className="material-symbols-outlined text-white text-[24px]">account_balance_wallet</span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Insufficient Credits</h3>
              <p className="text-sm text-white/80">You need more credits to continue</p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <div className="flex items-center justify-between bg-slate-50 rounded-xl p-4 mb-4">
            <div className="text-center flex-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Required</p>
              <p className="text-2xl font-bold text-slate-800">{creditsRequired ?? '?'}</p>
              <p className="text-[11px] text-slate-400">credits</p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div className="text-center flex-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Available</p>
              <p className="text-2xl font-bold text-red-500">{creditsAvailable ?? 0}</p>
              <p className="text-[11px] text-slate-400">credits</p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div className="text-center flex-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1">Shortfall</p>
              <p className="text-2xl font-bold text-primary">{shortfall ?? '?'}</p>
              <p className="text-[11px] text-slate-400">credits</p>
            </div>
          </div>

          <p className="text-sm text-slate-500 text-center mb-5">
            This action requires <strong className="text-slate-700">{creditsRequired} credit{creditsRequired !== 1 ? 's' : ''}</strong>.
            Purchase more credits to continue generating mind maps.
          </p>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleBuyCredits}
              className="flex-1 px-4 py-2.5 rounded-xl bg-primary hover:bg-blue-600 text-white text-sm font-semibold transition-all shadow-lg shadow-primary/25 flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-[18px]">shopping_cart</span>
              Buy Credits
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
