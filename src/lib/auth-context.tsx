'use client';

import { createContext, useContext, useEffect, useState, ReactNode, useMemo, useRef, useCallback } from 'react';
import { createClient } from './supabase';
import type { Provider, User } from '@supabase/supabase-js';

export interface AppUser {
  id: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}

interface AuthContextType {
  user: AppUser | null;
  loading: boolean;
  credits: number;
  identityVerified: boolean;
  verificationBonusClaimed: boolean;
  /** True only during the session where the user just registered (profile was created). */
  isNewUser: boolean;
  refreshCredits: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<void>;
  updateAvatar: (file: File) => Promise<void>;
  signInWithEmail: (email: string, password: string, options?: { rememberSession?: boolean }) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string, options?: { rememberSession?: boolean }) => Promise<void>;
  signInWithOAuth: (provider: Provider, options?: { nextPath?: string; rememberSession?: boolean }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  credits: 0,
  identityVerified: false,
  verificationBonusClaimed: false,
  isNewUser: false,
  refreshCredits: async () => { },
  refreshProfile: async () => { },
  updateDisplayName: async () => { },
  updateAvatar: async () => { },
  signInWithEmail: async () => { },
  signUpWithEmail: async () => { },
  signInWithOAuth: async () => { },
  requestPasswordReset: async () => { },
  updatePassword: async () => { },
  signOut: async () => { },
});

const SESSION_POLICY_KEY = 'nexusmap:session-policy';
const SESSION_LAST_ACTIVITY_KEY = 'nexusmap:last-activity';
const SESSION_STARTED_AT_KEY = 'nexusmap:session-started-at';
const SESSION_EXPIRED_NOTICE_KEY = 'nexusmap:session-expired';
const SESSION_IDLE_TIMEOUT_DEFAULT_MS = 12 * 60 * 60 * 1000;
const SESSION_IDLE_TIMEOUT_REMEMBERED_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_MAX_AGE_DEFAULT_MS = 24 * 60 * 60 * 1000;
const SESSION_MAX_AGE_REMEMBERED_MS = 30 * 24 * 60 * 60 * 1000;

type SessionPolicy = 'default' | 'remembered';

function mapUser(u: User): AppUser {
  const meta = u.user_metadata ?? {};
  return {
    id: u.id,
    displayName: meta.full_name ?? meta.name ?? meta.display_name ?? null,
    email: u.email ?? null,
    photoURL: meta.avatar_url ?? meta.picture ?? null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [credits, setCredits] = useState(0);
  const [identityVerified, setIdentityVerified] = useState(false);
  const [verificationBonusClaimed, setVerificationBonusClaimed] = useState(false);
  const [isNewUser, setIsNewUser] = useState(false);
  const newUserRef = useRef(false);
  const activityLastPersistedRef = useRef(0);
  const sessionCheckIntervalRef = useRef<number | null>(null);

  const markJustSignedUp = useCallback((userId: string) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`nexusmap:just_signed_up:${userId}`, '1');
    } catch {
      // ignore
    }
  }, []);

  const getBrowserOrigin = useCallback(() => {
    if (typeof window === 'undefined') {
      return process.env.NEXT_PUBLIC_APP_URL ?? '';
    }
    return window.location.origin;
  }, []);

  const setSessionPolicy = useCallback((policy: SessionPolicy) => {
    if (typeof window === 'undefined') return;
    const now = Date.now().toString();
    try {
      localStorage.setItem(SESSION_POLICY_KEY, policy);
      localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, now);
      localStorage.setItem(SESSION_STARTED_AT_KEY, now);
      localStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
      activityLastPersistedRef.current = Number(now);
    } catch {
      // ignore
    }
  }, []);

  const clearSessionPolicy = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(SESSION_POLICY_KEY);
      localStorage.removeItem(SESSION_LAST_ACTIVITY_KEY);
      localStorage.removeItem(SESSION_STARTED_AT_KEY);
    } catch {
      // ignore
    }
  }, []);

  const getSessionPolicy = useCallback((): SessionPolicy => {
    if (typeof window === 'undefined') return 'default';
    try {
      const stored = localStorage.getItem(SESSION_POLICY_KEY);
      return stored === 'remembered' ? 'remembered' : 'default';
    } catch {
      return 'default';
    }
  }, []);

  const getSessionLimits = useCallback((policy: SessionPolicy) => {
    return policy === 'remembered'
      ? {
          idleTimeoutMs: SESSION_IDLE_TIMEOUT_REMEMBERED_MS,
          maxAgeMs: SESSION_MAX_AGE_REMEMBERED_MS,
        }
      : {
          idleTimeoutMs: SESSION_IDLE_TIMEOUT_DEFAULT_MS,
          maxAgeMs: SESSION_MAX_AGE_DEFAULT_MS,
        };
  }, []);

  const markSessionActivity = useCallback((force = false) => {
    if (typeof window === 'undefined') return;
    const now = Date.now();
    if (!force && now - activityLastPersistedRef.current < 60 * 1000) return;

    try {
      localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(now));
      activityLastPersistedRef.current = now;
      if (!localStorage.getItem(SESSION_STARTED_AT_KEY)) {
        localStorage.setItem(SESSION_STARTED_AT_KEY, String(now));
      }
      if (!localStorage.getItem(SESSION_POLICY_KEY)) {
        localStorage.setItem(SESSION_POLICY_KEY, 'default');
      }
    } catch {
      // ignore
    }
  }, []);

  const isSessionExpired = useCallback(() => {
    if (typeof window === 'undefined') return false;

    try {
      const policy = getSessionPolicy();
      const { idleTimeoutMs, maxAgeMs } = getSessionLimits(policy);
      const now = Date.now();
      const lastActivity = Number(localStorage.getItem(SESSION_LAST_ACTIVITY_KEY) ?? 0);
      const startedAt = Number(localStorage.getItem(SESSION_STARTED_AT_KEY) ?? lastActivity ?? 0);

      if (!lastActivity || !startedAt) return false;
      if (now - lastActivity > idleTimeoutMs) return true;
      if (now - startedAt > maxAgeMs) return true;
      return false;
    } catch {
      return false;
    }
  }, [getSessionLimits, getSessionPolicy]);

  const expireCurrentSession = useCallback(async () => {
    clearSessionPolicy();

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SESSION_EXPIRED_NOTICE_KEY, '1');
      } catch {
        // ignore
      }
    }

    await supabase.auth.signOut();
    setUser(null);
    setCredits(0);
    setIdentityVerified(false);
    setVerificationBonusClaimed(false);
    setIsNewUser(false);
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login?session=expired';
    }
  }, [clearSessionPolicy, supabase]);

  async function ensureProfile(supaUser: User) {
    const mapped = mapUser(supaUser);
    setUser(mapped);

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('display_name, avatar_url, credits, identity_verified, verification_bonus_claimed')
      .eq('id', supaUser.id)
      .single();

    if (profile && !profileError) {
      setUser({
        ...mapped,
        displayName: profile.display_name ?? mapped.displayName,
        photoURL: profile.avatar_url ?? mapped.photoURL,
      });
      setCredits(profile.credits ?? 0);
      setIdentityVerified(profile.identity_verified ?? false);
      setVerificationBonusClaimed(profile.verification_bonus_claimed ?? false);
      setIsNewUser(false);
      return;
    }

    // If profile read failed (RLS, no rows, etc), fall back to server-side ensure.
    try {
      const ensured = await fetch('/api/ensure-profile', { method: 'POST' });
      const ensuredJson = await ensured.json().catch(() => null);
      if (ensured.ok && ensuredJson?.profile) {
        const ensuredProfile = ensuredJson.profile as {
          display_name?: string | null;
          avatar_url?: string | null;
          credits?: number;
          identity_verified?: boolean;
          verification_bonus_claimed?: boolean;
        };
        setUser({
          ...mapped,
          displayName: ensuredProfile.display_name ?? mapped.displayName,
          photoURL: ensuredProfile.avatar_url ?? mapped.photoURL,
        });
        setCredits(ensuredProfile.credits ?? 0);
        setIdentityVerified(ensuredProfile.identity_verified ?? false);
        setVerificationBonusClaimed(ensuredProfile.verification_bonus_claimed ?? false);

        if (ensuredJson?.created) {
          newUserRef.current = true;
          setIsNewUser(true);
          markJustSignedUp(supaUser.id);
        } else {
          setIsNewUser(false);
        }
        return;
      }
    } catch {
      // ignore and try client insert below
    }

    // Fallback: try to create profile client-side (may fail under RLS)
    if (!profile) {
      // Brand new user — create profile with 5 credits
      const { error } = await supabase.from('profiles').insert({
        id: supaUser.id,
        display_name: mapped.displayName,
        email: mapped.email,
        avatar_url: mapped.photoURL,
        credits: 5,
        identity_verified: false,
        verification_bonus_claimed: false,
      });
      if (!error) {
        setCredits(5);
        setIdentityVerified(false);
        setVerificationBonusClaimed(false);
        newUserRef.current = true;
        setIsNewUser(true);
        markJustSignedUp(supaUser.id);
      } else {
        // If even this fails, keep defaults; UI can show 0 until profile exists.
        setIsNewUser(false);
      }
    }
  }

  const refreshCredits = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', user.id)
      .single();
    if (data) setCredits(data.credits ?? 0);
  };

  const refreshProfile = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('display_name, avatar_url, credits, identity_verified, verification_bonus_claimed')
      .eq('id', user.id)
      .single();
    if (data) {
      setUser((prev) => prev ? {
        ...prev,
        displayName: data.display_name ?? prev.displayName,
        photoURL: data.avatar_url ?? prev.photoURL,
      } : prev);
      setCredits(data.credits ?? 0);
      setIdentityVerified(data.identity_verified ?? false);
      setVerificationBonusClaimed(data.verification_bonus_claimed ?? false);
    }
  };

  const updateDisplayName = async (displayName: string) => {
    if (!user) return;

    const trimmed = displayName.trim();
    const { error } = await supabase
      .from('profiles')
      .update({ display_name: trimmed || null })
      .eq('id', user.id);

    if (error) throw error;

    setUser((prev) => prev ? { ...prev, displayName: trimmed || null } : prev);
  };

  const updateAvatar = async (file: File) => {
    if (!user) return;

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedMimeTypes.includes(file.type)) {
      throw new Error('Please choose a JPG, PNG, or WEBP image.');
    }

    if (file.size > 2 * 1024 * 1024) {
      throw new Error('Avatar must be 2 MB or smaller.');
    }

    const filePath = `${user.id}/${Date.now()}-${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    const publicUrl = publicUrlData.publicUrl;

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', user.id);

    if (profileError) throw profileError;

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        avatar_url: publicUrl,
      },
    });

    if (authError) throw authError;

    setUser((prev) => prev ? { ...prev, photoURL: publicUrl } : prev);
  };

  useEffect(() => {
    if (!user) {
      if (sessionCheckIntervalRef.current) {
        window.clearInterval(sessionCheckIntervalRef.current);
        sessionCheckIntervalRef.current = null;
      }
      return;
    }

    markSessionActivity(true);

    const activityEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'focus', 'touchstart'];
    const handleActivity = () => markSessionActivity();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        markSessionActivity(true);
      }
    };

    activityEvents.forEach((eventName) => window.addEventListener(eventName, handleActivity, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibility);

    sessionCheckIntervalRef.current = window.setInterval(() => {
      if (isSessionExpired()) {
        expireCurrentSession().catch(() => undefined);
      }
    }, 60 * 1000);

    return () => {
      activityEvents.forEach((eventName) => window.removeEventListener(eventName, handleActivity));
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sessionCheckIntervalRef.current) {
        window.clearInterval(sessionCheckIntervalRef.current);
        sessionCheckIntervalRef.current = null;
      }
    };
  }, [expireCurrentSession, isSessionExpired, markSessionActivity, user]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        if (isSessionExpired()) {
          expireCurrentSession().finally(() => setLoading(false));
          return;
        }
        if (typeof window !== 'undefined' && !localStorage.getItem(SESSION_POLICY_KEY)) {
          setSessionPolicy('default');
        } else {
          markSessionActivity(true);
        }
        ensureProfile(session.user);
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          if (typeof window !== 'undefined' && !localStorage.getItem(SESSION_POLICY_KEY)) {
            setSessionPolicy('default');
          } else {
            markSessionActivity(true);
          }
        }
        ensureProfile(session.user);
      } else {
        setUser(null);
        setCredits(0);
        setIdentityVerified(false);
        setVerificationBonusClaimed(false);
        setIsNewUser(false);
        clearSessionPolicy();
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithEmail = async (email: string, password: string, options?: { rememberSession?: boolean }) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    setSessionPolicy(options?.rememberSession ? 'remembered' : 'default');
    if (data.user) await ensureProfile(data.user);
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string, options?: { rememberSession?: boolean }) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
      },
    });
    if (error) throw error;
    setSessionPolicy(options?.rememberSession ? 'remembered' : 'default');
    if (data.user) await ensureProfile(data.user);
  };

  const signInWithOAuth = async (provider: Provider, options?: { nextPath?: string; rememberSession?: boolean }) => {
    const nextPath = options?.nextPath && options.nextPath.startsWith('/') ? options.nextPath : '/workspace';
    setSessionPolicy(options?.rememberSession ? 'remembered' : 'default');

    const redirectTo = `${getBrowserOrigin()}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo,
      },
    });

    if (error) throw error;
    if (data.url) {
      window.location.href = data.url;
    }
  };

  const requestPasswordReset = async (email: string) => {
    const redirectTo = `${getBrowserOrigin()}/auth/callback?next=${encodeURIComponent('/auth/reset-password')}`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  };

  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    markSessionActivity(true);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    clearSessionPolicy();
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
      } catch {
        // ignore
      }
    }
    setUser(null);
    setCredits(0);
    setIdentityVerified(false);
    setVerificationBonusClaimed(false);
    setIsNewUser(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        credits,
        identityVerified,
        verificationBonusClaimed,
        isNewUser,
        refreshCredits,
        refreshProfile,
        updateDisplayName,
        updateAvatar,
        signInWithEmail,
        signUpWithEmail,
        signInWithOAuth,
        requestPasswordReset,
        updatePassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
