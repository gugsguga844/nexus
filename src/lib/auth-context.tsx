'use client';

import { createContext, useContext, useEffect, useState, ReactNode, useMemo, useRef, useCallback } from 'react';
import { createClient } from './supabase';
import type { User } from '@supabase/supabase-js';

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
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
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
  signInWithEmail: async () => { },
  signUpWithEmail: async () => { },
  signOut: async () => { },
});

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

  const markJustSignedUp = useCallback((userId: string) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`nexusmap:just_signed_up:${userId}`, '1');
    } catch {
      // ignore
    }
  }, []);

  async function ensureProfile(supaUser: User) {
    const mapped = mapUser(supaUser);
    setUser(mapped);

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('credits, identity_verified, verification_bonus_claimed')
      .eq('id', supaUser.id)
      .single();

    if (profile && !profileError) {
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
          credits?: number;
          identity_verified?: boolean;
          verification_bonus_claimed?: boolean;
        };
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
      .select('credits, identity_verified, verification_bonus_claimed')
      .eq('id', user.id)
      .single();
    if (data) {
      setCredits(data.credits ?? 0);
      setIdentityVerified(data.identity_verified ?? false);
      setVerificationBonusClaimed(data.verification_bonus_claimed ?? false);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        ensureProfile(session.user);
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        ensureProfile(session.user);
      } else {
        setUser(null);
        setCredits(0);
        setIdentityVerified(false);
        setVerificationBonusClaimed(false);
        setIsNewUser(false);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (data.user) await ensureProfile(data.user);
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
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
    if (data.user) await ensureProfile(data.user);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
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
        signInWithEmail,
        signUpWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
