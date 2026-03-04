'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { getNexusById } from '@/lib/database';
import DashboardHeader from '@/components/dashboard/DashboardHeader';
import MindMapCanvas from '@/components/dashboard/MindMapCanvas';
import InsightsPanel from '@/components/dashboard/InsightsPanel';
import type { NexusDocument } from '@/types';

export default function NexusDashboard() {
  const params = useParams();
  const nexusId = params.id as string;
  const { user, loading: authLoading } = useAuth();
  const [nexus, setNexus] = useState<NexusDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [showToast, setShowToast] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    getNexusById(user.id, nexusId)
      .then((data) => {
        setNexus(data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user, nexusId, authLoading]);

  useEffect(() => {
    const timer = setTimeout(() => setShowToast(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 font-display">
        <div className="text-center">
          <div className="size-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-500 font-medium">Loading mind map...</p>
        </div>
      </div>
    );
  }

  const title = nexus?.title || 'Q3_Strategy_Meeting_Audio_vFinal.mp3';
  const nodes = nexus?.reactFlowData?.nodes || [];
  const edges = nexus?.reactFlowData?.edges || [];

  return (
    <div className="font-display text-slate-900 overflow-hidden h-screen flex flex-col bg-slate-50">
      <DashboardHeader title={title} onToggleInsights={() => setInsightsOpen(!insightsOpen)} />

      <main className="flex flex-1 overflow-hidden relative">
        <section className="flex-1 relative flex flex-col overflow-hidden">
          <MindMapCanvas initialNodes={nodes} initialEdges={edges} />

          <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-sm px-4 py-2 rounded-lg border border-slate-200 text-xs text-slate-500 z-10">
            Map generated in 12s · {nodes.length || 7} nodes
          </div>
        </section>

        <InsightsPanel
          isOpen={insightsOpen}
          onClose={() => setInsightsOpen(false)}
          summary={nexus?.summary || ''}
          actionItems={nexus?.actionItems || []}
          transcript={nexus?.transcript || ''}
        />

        {showToast && (
          <div className="absolute bottom-6 right-6 z-20 animate-bounce">
            <div className="flex items-center gap-3 bg-slate-800 text-white px-4 py-3 rounded-lg shadow-lg">
              <span className="material-symbols-outlined text-green-400">auto_awesome</span>
              <div className="text-sm font-medium">Map updated with new context</div>
              <button
                onClick={() => setShowToast(false)}
                className="text-slate-400 hover:text-white ml-2"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
