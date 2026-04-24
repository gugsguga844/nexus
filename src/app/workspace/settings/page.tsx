'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Area } from 'react-easy-crop';
import Cropper from 'react-easy-crop';
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useTranslation } from '@/lib/i18n';
import OnboardingVerificationModal from '@/components/OnboardingVerificationModal';
import { createCroppedAvatar } from '@/lib/avatar-crop';

const AVATAR_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const AVATAR_MAX_SIZE_BYTES = 2 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read selected image.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read selected image.'));
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const {
    user,
    signOut,
    credits,
    identityVerified,
    verificationBonusClaimed,
    updateDisplayName,
    updateAvatar,
    refreshProfile,
    loading,
  } = useAuth();
  const { locale } = useTranslation();

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showVerification, setShowVerification] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [avatarCropSrc, setAvatarCropSrc] = useState<string | null>(null);
  const [avatarOriginalFileName, setAvatarOriginalFileName] = useState('avatar');
  const [avatarMimeType, setAvatarMimeType] = useState('image/jpeg');
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDisplayName(user?.displayName ?? '');
  }, [user?.displayName]);

  const initials = useMemo(() => {
    const name = displayName.trim() || user?.displayName || user?.email || 'User';
    return name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }, [displayName, user?.displayName, user?.email]);

  const hasChanges = displayName.trim() !== (user?.displayName ?? '').trim();

  const closeAvatarModal = useCallback(() => {
    if (avatarUploading) return;
    setAvatarCropSrc(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
  }, [avatarUploading]);

  const handleAvatarCropComplete = useCallback((_croppedArea: Area, croppedAreaPixelsValue: Area) => {
    setCroppedAreaPixels(croppedAreaPixelsValue);
  }, []);

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setFeedback(null);

    try {
      if (!AVATAR_ALLOWED_TYPES.includes(file.type)) {
        throw new Error(locale === 'pt' ? 'Escolha uma imagem JPG, PNG ou WEBP.' : 'Please choose a JPG, PNG, or WEBP image.');
      }

      if (file.size > AVATAR_MAX_SIZE_BYTES) {
        throw new Error(locale === 'pt' ? 'O avatar deve ter no máximo 2 MB.' : 'Avatar must be 2 MB or smaller.');
      }

      const imageDataUrl = await readFileAsDataUrl(file);
      setAvatarOriginalFileName(file.name);
      setAvatarMimeType(file.type);
      setAvatarCropSrc(imageDataUrl);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    } catch (err) {
      const message = err instanceof Error ? err.message : null;
      setError(
        message ??
          (locale === 'pt' ? 'Não foi possível atualizar o avatar agora.' : 'We could not update your avatar right now.')
      );
    }
  };

  const handleSaveAvatar = async () => {
    if (!avatarCropSrc || !croppedAreaPixels) return;

    setAvatarUploading(true);
    setError(null);
    setFeedback(null);

    try {
      const croppedFile = await createCroppedAvatar({
        imageSrc: avatarCropSrc,
        crop: {
          x: Math.round(croppedAreaPixels.x),
          y: Math.round(croppedAreaPixels.y),
          width: Math.round(croppedAreaPixels.width),
          height: Math.round(croppedAreaPixels.height),
        },
        mimeType: avatarMimeType,
        fileName: avatarOriginalFileName,
      });

      await updateAvatar(croppedFile);
      await refreshProfile();
      closeAvatarModal();
      setFeedback(locale === 'pt' ? 'Avatar atualizado com sucesso.' : 'Avatar updated successfully.');
    } catch (err) {
      const message = err instanceof Error ? err.message : null;
      setError(
        message ??
        (locale === 'pt' ? 'Não foi possível salvar o avatar agora.' : 'We could not save the avatar right now.')
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSave = async () => {
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError(locale === 'pt' ? 'Informe um nome para o seu perfil.' : 'Please enter a name for your profile.');
      setFeedback(null);
      return;
    }

    setSaving(true);
    setError(null);
    setFeedback(null);

    try {
      await updateDisplayName(trimmed);
      await refreshProfile();
      setFeedback(locale === 'pt' ? 'Perfil atualizado com sucesso.' : 'Profile updated successfully.');
    } catch {
      setError(locale === 'pt' ? 'Não foi possível salvar agora.' : 'We could not save your changes right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmation !== 'DELETE') {
      setDeleteError(
        locale === 'pt'
          ? 'Digite DELETE para confirmar a exclusão da conta.'
          : 'Type DELETE to confirm account deletion.'
      );
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: 'DELETE' }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || 'Failed to delete account.');
      }

      try {
        await signOut();
      } catch {
        // ignore, account is already gone server-side
      }

      window.location.href = '/';
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : locale === 'pt'
            ? 'Não foi possível excluir sua conta agora.'
            : 'We could not delete your account right now.'
      );
      setDeleting(false);
    }
  };

  return (
    <>
      <div className="p-6 lg:p-8">
        <div className="mb-8 flex flex-col gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-orange-700/70">
            {locale === 'pt' ? 'Configurações' : 'Settings'}
          </span>
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.05em] text-slate-950">
              {locale === 'pt' ? 'Uma conta mais honesta e mais útil.' : 'A more honest, more useful account center.'}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              {locale === 'pt'
                ? 'Esta área foi reorganizada para refletir o produto como ele existe hoje: perfil real, verificação real, saldo real e atalhos para o que de fato está disponível.'
                : 'This area has been reorganized to reflect the product as it exists today: real profile data, real verification state, real balance, and shortcuts to what is actually available.'}
            </p>
          </div>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="rounded-[32px] border border-orange-100 bg-white p-6 shadow-[0_22px_55px_rgba(146,64,14,0.06)]">
            <div className="flex flex-col gap-6 border-b border-orange-100 pb-6 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative">
                  {user?.photoURL ? (
                    <Image
                      src={user.photoURL}
                      alt={user.displayName || 'User avatar'}
                      width={80}
                      height={80}
                      unoptimized
                      className="size-20 rounded-[28px] object-cover shadow-[0_18px_40px_rgba(146,64,14,0.10)]"
                    />
                  ) : (
                    <div className="flex size-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-orange-200 via-amber-100 to-rose-100 text-2xl font-semibold text-slate-950 shadow-[0_18px_40px_rgba(146,64,14,0.10)]">
                      {initials}
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={locale === 'pt' ? 'Atualizar avatar' : 'Update avatar'}
                    onClick={() => fileInputRef.current?.click()}
                    disabled={avatarUploading || loading}
                    className="absolute -bottom-1 -right-1 inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-[0_10px_24px_rgba(15,23,42,0.12)] transition-all hover:-translate-y-0.5 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {avatarUploading
                      ? <span className="size-4 rounded-full border-2 border-slate-300 border-t-slate-700 animate-spin" />
                      : locale === 'pt'
                        ? <span className="material-symbols-outlined text-[18px]">photo_camera</span>
                        : <span className="material-symbols-outlined text-[18px]">photo_camera</span>}
                  </button>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleAvatarChange}
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                    {locale === 'pt' ? 'Perfil' : 'Profile'}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em] text-slate-950">
                    {user?.displayName || user?.email || (locale === 'pt' ? 'Sua conta' : 'Your account')}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {locale === 'pt'
                      ? 'Ajuste o nome exibido no workspace e no restante do produto.'
                      : 'Adjust the name shown across the workspace and the rest of the product.'}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {locale === 'pt'
                      ? 'Clique no badge da câmera para enviar PNG, JPG ou WEBP com até 2 MB.'
                      : 'Use the camera badge to upload a PNG, JPG, or WEBP up to 2 MB.'}
                  </p>
                </div>
              </div>

              <div className="rounded-[24px] border border-orange-100 bg-[#fff8f3] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/70">
                  {locale === 'pt' ? 'Saldo atual' : 'Current balance'}
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-[-0.05em] text-slate-950">{credits}</p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="display-name">
                  {locale === 'pt' ? 'Nome de exibição' : 'Display name'}
                </label>
                <input
                  id="display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-orange-300 focus:ring-4 focus:ring-orange-100"
                  placeholder={locale === 'pt' ? 'Como devemos te chamar?' : 'How should we refer to you?'}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700" htmlFor="email-address">
                  {locale === 'pt' ? 'Email' : 'Email'}
                </label>
                <input
                  id="email-address"
                  type="email"
                  readOnly
                  value={user?.email ?? ''}
                  className="w-full cursor-default rounded-2xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm text-slate-500 outline-none"
                />
                <p className="text-xs leading-5 text-slate-400">
                  {locale === 'pt'
                    ? 'O email é gerenciado pelo seu login atual. Ainda não temos edição direta por aqui.'
                    : 'Your email is managed by your current login. Direct editing is not available here yet.'}
                </p>
              </div>
            </div>

            {(feedback || error) && (
              <div className={`mt-5 rounded-2xl px-4 py-3 text-sm ${error ? 'border border-red-200 bg-red-50 text-red-700' : 'border border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                {error || feedback}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleSave}
                disabled={!hasChanges || saving}
                className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? locale === 'pt'
                    ? 'Salvando...'
                    : 'Saving...'
                  : locale === 'pt'
                    ? 'Salvar perfil'
                    : 'Save profile'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDisplayName(user?.displayName ?? '');
                  setFeedback(null);
                  setError(null);
                }}
                disabled={!hasChanges || saving}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {locale === 'pt' ? 'Descartar' : 'Discard'}
              </button>
            </div>
          </section>

          <section className="rounded-[32px] border border-orange-100 bg-[linear-gradient(135deg,#fffaf6_0%,#ffffff_60%,#fff4eb_100%)] p-6 shadow-[0_22px_55px_rgba(146,64,14,0.08)]">
            <div className="flex items-start gap-3">
              <div className={`flex size-12 items-center justify-center rounded-2xl ${identityVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-orange-100 text-orange-700'}`}>
                <span className="material-symbols-outlined text-[24px]">{identityVerified ? 'verified' : 'workspace_premium'}</span>
              </div>
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                  {locale === 'pt' ? 'Verificação e confiança' : 'Verification and trust'}
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {identityVerified
                    ? locale === 'pt'
                      ? 'Sua conta já está verificada. Esse passo ajudou a proteger o sistema contra abuso e já rendeu seu bônus.'
                      : 'Your account is already verified. It helped protect the system from abuse and your bonus has already been applied.'
                    : locale === 'pt'
                      ? 'Esse é o principal ajuste que faltava nesta área: dar visibilidade real ao status da verificação e ao bônus associado.'
                      : 'This was the biggest missing piece here: making your verification status and associated bonus visible and actionable.'}
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              <div className="rounded-[22px] border border-white bg-white/85 px-4 py-4 shadow-[0_16px_36px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {locale === 'pt' ? 'Status' : 'Status'}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-950">
                  {identityVerified
                    ? locale === 'pt'
                      ? 'Verificado'
                      : 'Verified'
                    : locale === 'pt'
                      ? 'Ainda não verificado'
                      : 'Not verified yet'}
                </p>
              </div>
              <div className="rounded-[22px] border border-white bg-white/85 px-4 py-4 shadow-[0_16px_36px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {locale === 'pt' ? 'Bônus' : 'Bonus'}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-950">
                  {verificationBonusClaimed
                    ? locale === 'pt'
                      ? '10 créditos já adicionados'
                      : '10 credits already added'
                    : locale === 'pt'
                      ? '10 créditos disponíveis após verificar'
                      : '10 credits available after verification'}
                </p>
              </div>
            </div>

            {!identityVerified && (
              <button
                type="button"
                onClick={() => setShowVerification(true)}
                className="mt-5 inline-flex w-full items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-slate-800"
              >
                {locale === 'pt' ? 'Verificar conta' : 'Verify account'}
              </button>
            )}
          </section>
        </div>

        <div className="mt-8 grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          <section className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
              {locale === 'pt' ? 'Preferências do workspace' : 'Workspace preferences'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {locale === 'pt'
                ? 'Aqui vale mais a pena ser claro do que fingir profundidade: hoje o NexusMap ainda não tem uma central completa de preferências por usuário.'
                : 'Clarity matters more than pretending depth here: NexusMap does not yet have a full per-user preference center.'}
            </p>

            <div className="mt-5 space-y-3">
              <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-sm font-semibold text-slate-950">
                  {locale === 'pt' ? 'Idioma do produto' : 'Product language'}
                </p>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {locale === 'pt'
                    ? 'No momento, a interface acompanha automaticamente o idioma do navegador. Quando adicionarmos uma preferência persistida, ela deve aparecer aqui.'
                    : 'Right now the interface follows your browser language automatically. Once we add a persisted preference, it should live here.'}
                </p>
              </div>

              <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-sm font-semibold text-slate-950">
                  {locale === 'pt' ? 'Notificações e segurança avançada' : 'Notifications and advanced security'}
                </p>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {locale === 'pt'
                    ? 'Esses controles antigos eram apenas visuais. Eles foram removidos até termos persistência e comportamento real para suportá-los.'
                    : 'The old controls here were only visual. They were removed until we have real persistence and behavior to support them.'}
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-[30px] border border-orange-100 bg-white p-6 shadow-[0_20px_50px_rgba(146,64,14,0.06)]">
            <h2 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
              {locale === 'pt' ? 'Conta e faturamento' : 'Account and billing'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {locale === 'pt'
                ? 'Juntamos aqui o que faz sentido manter sempre acessível: créditos, histórico financeiro e a saída segura da sessão.'
                : 'This keeps the things that should always be close at hand: credits, billing history, and a clean way to leave your session.'}
            </p>

            <div className="mt-5 grid gap-3 lg:grid-cols-3">
              <Link
                href="/workspace/credits"
                className="rounded-[22px] border border-orange-100 bg-[#fff8f3] px-4 py-4 transition-transform hover:-translate-y-0.5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/70">
                  {locale === 'pt' ? 'Créditos' : 'Credits'}
                </p>
                <p className="mt-2 text-lg font-semibold tracking-[-0.03em] text-slate-950">{credits}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {locale === 'pt' ? 'Ver saldo, pacotes e histórico de consumo.' : 'Review your balance, packages, and activity ledger.'}
                </p>
              </Link>

              <Link
                href="/workspace/support"
                className="rounded-[22px] border border-orange-100 bg-[#fff8f3] px-4 py-4 transition-transform hover:-translate-y-0.5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/70">
                  {locale === 'pt' ? 'Suporte' : 'Support'}
                </p>
                <p className="mt-2 text-lg font-semibold tracking-[-0.03em] text-slate-950">
                  {locale === 'pt' ? 'Ajuda e sugestões' : 'Help and suggestions'}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {locale === 'pt'
                    ? 'Relate bugs, problemas com créditos e ideias para o produto.'
                    : 'Report bugs, credit issues, and ideas for the product.'}
                </p>
              </Link>

              <div className="rounded-[22px] border border-slate-200 bg-slate-50 px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {locale === 'pt' ? 'Sessão' : 'Session'}
                </p>
                <p className="mt-2 text-lg font-semibold tracking-[-0.03em] text-slate-950">
                  {locale === 'pt' ? 'Ativa neste navegador' : 'Active in this browser'}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {locale === 'pt' ? 'Saia com segurança sempre que estiver em um dispositivo compartilhado.' : 'Sign out whenever you are on a shared device.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={signingOut}
                onClick={async () => {
                  if (signingOut) return;
                  setSigningOut(true);
                  try {
                    await signOut();
                    window.location.href = '/';
                  } finally {
                    setSigningOut(false);
                  }
                }}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {signingOut
                  ? locale === 'pt'
                    ? 'Saindo...'
                    : 'Signing out...'
                  : locale === 'pt'
                    ? 'Sair da conta'
                    : 'Sign out'}
              </button>
            </div>
          </section>
        </div>

        <section className="mt-8 rounded-[30px] border border-red-200 bg-[linear-gradient(180deg,#fff5f5_0%,#ffffff_100%)] p-6 shadow-[0_20px_50px_rgba(239,68,68,0.06)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-600/80">
                {locale === 'pt' ? 'Zona de perigo' : 'Danger zone'}
              </p>
              <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-slate-950">
                {locale === 'pt' ? 'Excluir conta permanentemente' : 'Permanently delete your account'}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {locale === 'pt'
                  ? 'Esta é uma exigência importante de conformidade. Ao excluir sua conta, todos os seus mapas, créditos e dados pessoais serão removidos permanentemente.'
                  : 'This is an important compliance requirement. Deleting your account permanently removes your maps, credits, and personal data.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowDeleteModal(true);
                setDeleteConfirmation('');
                setDeleteError(null);
              }}
              className="inline-flex items-center justify-center rounded-2xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700"
            >
              {locale === 'pt' ? 'Excluir conta' : 'Delete account'}
            </button>
          </div>
        </section>
      </div>

      <OnboardingVerificationModal
        open={showVerification}
        onClose={() => {
          setShowVerification(false);
          refreshProfile();
        }}
      />

      {avatarCropSrc && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-md"
            onClick={closeAvatarModal}
          />

          <div className="relative w-full max-w-2xl overflow-hidden rounded-[32px] border border-orange-100 bg-white shadow-[0_32px_90px_rgba(15,23,42,0.18)]">
            <div className="border-b border-orange-100 bg-[linear-gradient(180deg,#fffaf6_0%,#ffffff_100%)] px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700/70">
                {locale === 'pt' ? 'Ajustar avatar' : 'Adjust avatar'}
              </p>
              <h3 className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-slate-950">
                {locale === 'pt' ? 'Escolha o enquadramento perfeito.' : 'Choose the perfect framing.'}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {locale === 'pt'
                  ? 'Use o recorte circular para ver exatamente como o avatar ficará no produto.'
                  : 'Use the round crop preview to see exactly how the avatar will look in the product.'}
              </p>
            </div>

            <div className="p-6">
              <div className="rounded-[28px] border border-slate-200 bg-[#fff8f3] p-4">
                <div className="relative h-[320px] overflow-hidden rounded-[24px] bg-slate-950">
                  <Cropper
                    image={avatarCropSrc}
                    crop={crop}
                    zoom={zoom}
                    aspect={1}
                    cropShape="round"
                    showGrid={false}
                    onCropChange={setCrop}
                    onCropComplete={handleAvatarCropComplete}
                    onZoomChange={setZoom}
                  />
                </div>

                <div className="mt-5 rounded-[22px] border border-white bg-white/85 px-4 py-4 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
                  <div className="flex items-center justify-between gap-4">
                    <label htmlFor="avatar-zoom" className="text-sm font-medium text-slate-700">
                      {locale === 'pt' ? 'Zoom' : 'Zoom'}
                    </label>
                    <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                  <input
                    id="avatar-zoom"
                    type="range"
                    min={1}
                    max={3}
                    step={0.01}
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.target.value))}
                    className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-orange-100 accent-slate-900"
                  />
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeAvatarModal}
                  disabled={avatarUploading}
                  className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {locale === 'pt' ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleSaveAvatar}
                  disabled={avatarUploading || !croppedAreaPixels}
                  className="inline-flex items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {avatarUploading
                    ? locale === 'pt'
                      ? 'Salvando...'
                      : 'Saving...'
                    : locale === 'pt'
                      ? 'Salvar avatar'
                      : 'Save avatar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={() => {
              if (deleting) return;
              setShowDeleteModal(false);
            }}
          />

          <div className="relative w-full max-w-xl rounded-[32px] border border-red-200 bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.18)]">
            <div className="flex items-start gap-4">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <span className="material-symbols-outlined text-[24px]">warning</span>
              </div>
              <div>
                <h3 className="text-xl font-semibold tracking-[-0.03em] text-slate-950">
                  {locale === 'pt' ? 'Tem certeza?' : 'Are you sure?'}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {locale === 'pt'
                    ? 'Isso excluirá permanentemente todos os seus mapas mentais, créditos e dados pessoais. Esta ação não pode ser desfeita.'
                    : 'This will permanently delete all your mind maps, credits, and personal data. This action cannot be undone.'}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-[24px] border border-red-100 bg-red-50/70 px-4 py-4">
              <label className="text-sm font-medium text-slate-700" htmlFor="delete-confirmation">
                {locale === 'pt'
                  ? 'Digite DELETE para confirmar.'
                  : 'Type DELETE to confirm.'}
              </label>
              <input
                id="delete-confirmation"
                type="text"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                className="mt-3 w-full rounded-2xl border border-red-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-red-300 focus:ring-4 focus:ring-red-100"
                placeholder="DELETE"
                disabled={deleting}
              />
            </div>

            {deleteError && (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  if (deleting) return;
                  setShowDeleteModal(false);
                }}
                className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                disabled={deleting}
              >
                {locale === 'pt' ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="inline-flex items-center justify-center rounded-2xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deleting
                  ? locale === 'pt'
                    ? 'Excluindo...'
                    : 'Deleting...'
                  : locale === 'pt'
                    ? 'Excluir conta permanentemente'
                    : 'Delete account permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
