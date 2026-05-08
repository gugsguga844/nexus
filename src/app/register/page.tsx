'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';

export default function RegisterPage() {
  const { signUpWithEmail, signInWithOAuth } = useAuth();
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [rememberSession, setRememberSession] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const redirectParam = searchParams.get('redirect');
  const redirectTo = redirectParam && redirectParam.startsWith('/') ? redirectParam : '/workspace';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError(t('auth.register.errors.passwordMismatch'));
      return;
    }
    if (!acceptTerms) {
      setError(t('auth.register.errors.terms'));
      return;
    }

    setLoading(true);
    try {
      await signUpWithEmail(fullName, email, password, { rememberSession });
      router.push(redirectTo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : t('auth.register.errors.create');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'github') => {
    setError(null);
    setOauthLoading(provider);
    try {
      await signInWithOAuth(provider, { nextPath: redirectTo, rememberSession });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('auth.login.errors.oauth'));
      setOauthLoading(null);
    }
  };

  return (
    <div className="bg-background-light text-slate-900 antialiased overflow-x-hidden min-h-screen">
      <div className="flex min-h-screen">
        <div className="hidden lg:flex lg:w-1/2 relative bg-white border-r border-slate-200 overflow-hidden items-center justify-center p-12">
          <div className="absolute inset-0 mind-map-pattern opacity-60" />
          <div className="absolute top-1/4 left-1/4 w-64 h-64 bg-primary/5 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/5 rounded-full blur-3xl" />
          <div className="relative z-10 max-w-md w-full">
            <div className="flex items-center gap-4 mb-12">
              <div className="bg-primary/10 p-4 rounded-2xl">
                <span className="material-symbols-outlined text-primary text-5xl">hub</span>
              </div>
              <div className="flex flex-col">
                <h1 className="text-4xl font-bold tracking-tight text-slate-900">NexusMap</h1>
                <p className="text-sm text-primary font-bold uppercase tracking-[0.2em]">{t('brand.tagline')}</p>
              </div>
            </div>
            <div className="space-y-8">
              <h2 className="text-3xl font-bold text-slate-900 leading-tight">
                {t('auth.register.sideTitle')}
              </h2>
              <ul className="space-y-6">
                <li className="flex items-start gap-4">
                  <div className="bg-primary/10 p-1.5 rounded-lg mt-1">
                    <span className="material-symbols-outlined text-primary text-xl">auto_awesome</span>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{t('auth.register.benefits.instantTitle')}</p>
                    <p className="text-slate-500 text-sm">
                      {t('auth.register.benefits.instantDescription')}
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <div className="bg-primary/10 p-1.5 rounded-lg mt-1">
                    <span className="material-symbols-outlined text-primary text-xl">groups</span>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{t('auth.register.benefits.workflowTitle')}</p>
                    <p className="text-slate-500 text-sm">
                      {t('auth.register.benefits.workflowDescription')}
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-4">
                  <div className="bg-primary/10 p-1.5 rounded-lg mt-1">
                    <span className="material-symbols-outlined text-primary text-xl">cloud_sync</span>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{t('auth.register.benefits.syncTitle')}</p>
                    <p className="text-slate-500 text-sm">
                      {t('auth.register.benefits.syncDescription')}
                    </p>
                  </div>
                </li>
              </ul>
              <div className="pt-8 border-t border-slate-100">
                <div className="flex -space-x-3 mb-4">
                  <div className="size-10 rounded-full border-2 border-white bg-slate-200 flex items-center justify-center text-xs font-bold">
                    JD
                  </div>
                  <div className="size-10 rounded-full border-2 border-white bg-primary text-white flex items-center justify-center text-xs font-bold">
                    AS
                  </div>
                  <div className="size-10 rounded-full border-2 border-white bg-purple-500 text-white flex items-center justify-center text-xs font-bold">
                    RK
                  </div>
                  <div className="size-10 rounded-full border-2 border-white bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-400">
                    +1k
                  </div>
                </div>
                <p className="text-sm font-medium text-slate-600">{t('auth.register.trusted')}</p>
              </div>
            </div>
          </div>
          <div className="absolute bottom-8 left-12 flex items-center gap-2 text-slate-400 text-xs">
            <span>{t('auth.footerCopyright')}</span>
          </div>
        </div>

        <div className="w-full lg:w-1/2 flex items-center justify-center p-6 bg-background-light">
          <div className="max-w-md w-full space-y-6">
            <div className="lg:hidden flex flex-col items-center gap-3 mb-8">
              <div className="bg-primary/10 p-3 rounded-xl">
                <span className="material-symbols-outlined text-primary text-3xl">hub</span>
              </div>
              <div className="text-center">
                <h1 className="text-2xl font-bold text-slate-900">NexusMap</h1>
                <p className="text-[10px] text-primary font-bold uppercase tracking-widest">{t('brand.tagline')}</p>
              </div>
            </div>

            <div className="bg-white p-8 lg:p-10 rounded-2xl border border-slate-200 shadow-xl shadow-slate-200/50">
              <div className="text-center mb-8">
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{t('auth.register.title')}</h3>
                <p className="text-slate-500 mt-2">{t('auth.register.subtitle')}</p>
              </div>

              {error && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSubmit}>
                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5" htmlFor="full-name">
                    {t('auth.fullNameLabel')}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xl">
                      person
                    </span>
                    <input
                      id="full-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent focus:outline-none text-slate-900 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5" htmlFor="email">
                    {t('auth.emailLabel')}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xl">
                      mail
                    </span>
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-4 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent focus:outline-none text-slate-900 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5" htmlFor="password">
                    {t('auth.passwordLabel')}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xl">
                      lock
                    </span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-11 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent focus:outline-none text-slate-900 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-xl">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 mb-1.5" htmlFor="confirm-password">
                    {t('auth.confirmPasswordLabel')}
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xl">
                      lock_reset
                    </span>
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-11 pr-11 py-3 text-sm focus:ring-2 focus:ring-primary focus:border-transparent focus:outline-none text-slate-900 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? t('auth.hidePasswordConfirmation') : t('auth.showPasswordConfirmation')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-xl">
                        {showConfirmPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-start pt-2">
                  <div className="flex items-center h-5">
                    <input
                      id="terms"
                      name="terms"
                      type="checkbox"
                      required
                      checked={acceptTerms}
                      onChange={(e) => setAcceptTerms(e.target.checked)}
                      className="h-4 w-4 text-primary focus:ring-primary border-slate-300 rounded"
                    />
                  </div>
                  <div className="ml-3 text-sm">
                    <label className="text-slate-600" htmlFor="terms">
                      {t('auth.register.termsPrefix')}{' '}
                      <span className="text-primary font-bold hover:underline cursor-pointer">{t('auth.register.terms')}</span>{' '}
                      {t('auth.register.termsAnd')}{' '}
                      <span className="text-primary font-bold hover:underline cursor-pointer">{t('auth.register.privacy')}</span>
                    </label>
                  </div>
                </div>

                <div className="flex items-center pt-1">
                  <input
                    id="remember-session"
                    name="remember-session"
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => setRememberSession(e.target.checked)}
                    className="h-4 w-4 text-primary focus:ring-primary border-slate-300 rounded"
                  />
                  <label className="ml-2 block text-sm text-slate-600" htmlFor="remember-session">
                    {t('auth.keepLoggedInDevice')}
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed text-white py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg shadow-primary/30 flex items-center justify-center gap-2 mt-4"
                >
                  <span>{loading ? t('auth.register.creating') : t('auth.register.submit')}</span>
                  <span className="material-symbols-outlined text-[18px]">person_add</span>
                </button>
              </form>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-white text-slate-400 font-medium">{t('auth.register.orSignUpWith')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={oauthLoading !== null}
                  onClick={() => handleOAuth('google')}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 rounded-xl text-slate-700 bg-white transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {/* Google icon */} 
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      fill="#EA4335"
                    />
                  </svg>
                  <span>{oauthLoading === 'google' ? t('auth.connecting') : 'Google'}</span>
                </button>
                <button
                  type="button"
                  disabled={oauthLoading !== null}
                  onClick={() => handleOAuth('github')}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-200 rounded-xl text-slate-700 bg-white transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {/* GitHub icon */}
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.604-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.48C19.137 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10z" />
                  </svg>
                  <span>{oauthLoading === 'github' ? t('auth.connecting') : 'GitHub'}</span>
                </button>
              </div>
            </div>

            <p className="text-center text-slate-500 text-sm">
              {t('auth.register.hasAccount')}{' '}
              <Link href="/login" className="text-primary font-bold hover:underline">
                {t('auth.register.signIn')}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
