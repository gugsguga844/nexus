'use client';

import { createContext, useContext, useEffect, useState, ReactNode, useMemo } from 'react';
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
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  credits: 0,
  signInWithEmail: async () => {},
  signUpWithEmail: async () => {},
  signOut: async () => {},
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

  async function ensureProfile(supaUser: User) {
    const mapped = mapUser(supaUser);
    setUser(mapped);

    const { data: profile } = await supabase
      .from('profiles')
      .select('credits')
      .eq('id', supaUser.id)
      .single();

    if (profile) {
      setCredits(profile.credits ?? 0);
    } else {
      const { error } = await supabase.from('profiles').insert({
        id: supaUser.id,
        display_name: mapped.displayName,
        email: mapped.email,
        avatar_url: mapped.photoURL,
        credits: 5,
      });
      if (!error) setCredits(5);
    }
  }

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
  };

  return (
    <AuthContext.Provider value={{ user, loading, credits, signInWithEmail, signUpWithEmail, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
