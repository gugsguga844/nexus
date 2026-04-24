'use client';

import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import Sidebar from '@/components/workspace/Sidebar';
import WorkspaceHeader from '@/components/workspace/WorkspaceHeader';

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push('/');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fffaf6] font-workspace">
        <div className="text-center">
          <div className="mx-auto mb-4 size-12 rounded-full border-4 border-primary-workspace border-t-transparent animate-spin" />
          <p className="font-medium text-slate-500">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen bg-[#fffaf6] font-workspace text-slate-900">
      <Sidebar />
      <main className="flex h-screen flex-1 flex-col overflow-y-auto">
        <WorkspaceHeader />
        {children}
      </main>
    </div>
  );
}
