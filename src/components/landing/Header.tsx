'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useRouter } from 'next/navigation';

export default function LandingHeader() {
  const { user } = useAuth();
  const router = useRouter();

  const handleStart = () => {
    if (user) {
      router.push('/workspace');
    } else {
      router.push('/login');
    }
  };

  return (
    <header className="fixed top-0 z-[100] w-full bg-white/80 backdrop-blur-xl border-b border-slate-200/60">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-12">
        <div className="flex items-center justify-between h-16 md:h-20">
          <div className="flex items-center gap-2">
            <div className="size-8 bg-primary flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-xl">account_tree</span>
            </div>
            <span className="text-xl font-black tracking-tighter uppercase italic">NexusMap</span>
          </div>
          <nav className="hidden lg:flex items-center gap-12">
            <a className="text-[11px] font-bold uppercase tracking-widest text-slate-500 hover:text-primary transition-colors" href="#demo">The Experience</a>
            <a className="text-[11px] font-bold uppercase tracking-widest text-slate-500 hover:text-primary transition-colors" href="#features">Components</a>
            <a className="text-[11px] font-bold uppercase tracking-widest text-slate-500 hover:text-primary transition-colors" href="#pricing">Access</a>
          </nav>
          <div className="flex items-center gap-8">
            {user ? (
              <Link href="/workspace" className="text-[11px] font-bold uppercase tracking-widest text-slate-900">
                Workspace
              </Link>
            ) : (
              <button onClick={handleStart} className="text-[11px] font-bold uppercase tracking-widest text-slate-900">
                Log In
              </button>
            )}
            <button
              onClick={handleStart}
              className="bg-primary text-white px-6 py-2.5 text-[11px] font-black uppercase tracking-widest hover:bg-black transition-all"
            >
              Start Mapping
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
