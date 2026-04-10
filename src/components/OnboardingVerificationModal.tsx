'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/lib/auth-context';

interface OnboardingVerificationModalProps {
  open: boolean;
  onClose: () => void;
}

function dismissedKey(userId: string) {
  return `nexusmap:onboarding_dismissed:${userId}`;
}

/** Brazilian CPF mask: 000.000.000-00 */
function maskCPF(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export default function OnboardingVerificationModal({
  open,
  onClose,
}: OnboardingVerificationModalProps) {
  const { user, refreshProfile } = useAuth();

  const [step, setStep] = useState<'form' | 'success'>('form');
  const [cpfValue, setCpfValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creditsAwarded, setCreditsAwarded] = useState(0);

  const handleSkip = useCallback(() => {
    if (user?.id) localStorage.setItem(dismissedKey(user.id), '1');
    onClose();
  }, [onClose, user?.id]);

  const handleSubmit = useCallback(async () => {
    if (!user) return;
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch('/api/verify-identity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          country: 'BR',
          cpf: cpfValue,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Verification failed. Please try again.');
        setSubmitting(false);
        return;
      }

      setCreditsAwarded(data.creditsAwarded || 10);
      if (user?.id) localStorage.setItem(dismissedKey(user.id), '1');
      await refreshProfile();
      setStep('success');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [user, cpfValue, refreshProfile]);

  if (!open) return null;

  const canSubmit = cpfValue.replace(/\D/g, '').length === 11;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={step === 'success' ? onClose : undefined}
      />

      {/* Modal */}
      <div className="relative w-full max-w-lg bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in duration-300">
        {/* Top accent bar */}
        <div className="h-2 bg-primary" />

        {/* ── Main form view ── */}
        {step === 'form' && (
          <div className="p-8 md:p-10 text-center">
            {/* Icon */}
            <div className="inline-flex items-center justify-center size-16 bg-primary/10 text-primary rounded-2xl mb-6">
              <span className="material-symbols-outlined text-4xl">card_giftcard</span>
            </div>

            {/* Header */}
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Thank you for signing up! 🎉</h2>
            <p className="text-slate-600 font-medium mb-6">
              You&apos;ve earned <span className="text-primary font-bold">5 free credits</span> to start mapping your ideas.
            </p>

            {/* Verification form card */}
            <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 text-left mb-8">
              <p className="text-sm text-slate-500 leading-relaxed">
                Want to earn <span className="font-bold text-slate-700">10 extra credits</span>? Simply verify your account to help
                us keep the system fast and secure against bots.
              </p>

              <div className="mt-6 space-y-4">
                {/* Email (pre-filled, read-only) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-tighter" htmlFor="verify-email">
                    Email Address
                  </label>
                  <input
                    id="verify-email"
                    type="email"
                    readOnly
                    value={user?.email || ''}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-slate-900 cursor-default opacity-70"
                  />
                </div>

                {/* CPF */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-400 uppercase tracking-tighter" htmlFor="verify-cpf">
                    CPF
                  </label>
                  <input
                    id="verify-cpf"
                    type="text"
                    inputMode="numeric"
                    value={cpfValue}
                    onChange={(e) => setCpfValue(maskCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    disabled={submitting}
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent transition-all outline-none text-slate-900 disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            {/* Error */}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 text-left mb-4 flex items-start gap-2">
                <span className="material-symbols-outlined text-red-500 text-[18px] mt-0.5 shrink-0">error</span>
                {error}
              </div>
            )}

            {/* Buttons */}
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!canSubmit || submitting}
                className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 group disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <div className="size-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <span>Verify &amp; Claim +10 Credits</span>
                    <span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleSkip}
                className="w-full text-slate-400 hover:text-slate-600 font-bold py-2 text-sm transition-colors"
              >
                Skip for now
              </button>
            </div>
          </div>
        )}

        {/* ── Success view ── */}
        {step === 'success' && (
          <div className="p-8 md:p-10 text-center">
            <div className="relative mx-auto mb-6">
              <div className="absolute inset-0 bg-primary/20 blur-3xl rounded-full animate-pulse" />
              <div className="relative size-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-primary text-[44px]">verified</span>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-900 mb-2">You&apos;re verified! 🎉</h2>
            <p className="text-slate-500 mb-6">
              <span className="text-primary font-bold text-lg">+{creditsAwarded} credits</span> have been added to your account.
            </p>

            <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 mb-8 inline-flex items-center gap-3">
              <span className="material-symbols-outlined text-primary text-[22px]">account_balance_wallet</span>
              <span className="text-sm font-bold text-slate-800">You now have 15 credits to explore</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full bg-primary hover:bg-blue-700 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-primary/20 flex items-center justify-center gap-2 group"
            >
              <span>Start Mapping</span>
              <span className="material-symbols-outlined text-[20px] transition-transform group-hover:translate-x-1">arrow_forward</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
