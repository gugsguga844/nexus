'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { getNexusById, updateNexusReactFlowData } from '@/lib/database';
import { downloadMap, type ExportFormat } from '@/lib/export-map';
import { MapThemeProvider } from '@/lib/display-settings-context';
import DashboardHeader from '@/components/dashboard/DashboardHeader';
import MindMapCanvas, { type MindMapCanvasHandle } from '@/components/dashboard/MindMapCanvas';
import InsightsPanel from '@/components/dashboard/InsightsPanel';
import type { NexusDocument } from '@/types';

export default function NexusDashboard() {
  const params = useParams();
  const nexusId = params.id as string;
  const { user, loading: authLoading, refreshCredits } = useAuth();
  const [nexus, setNexus] = useState<NexusDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [stylePanelOpen, setStylePanelOpen] = useState(false);
  const [showToast, setShowToast] = useState(true);

  // Save state
  const canvasRef = useRef<MindMapCanvasHandle>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }

    getNexusById(user.id, nexusId)
      .then((data) => setNexus(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user, nexusId, authLoading]);

  useEffect(() => {
    const timer = setTimeout(() => setShowToast(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  // Save: reads current state from canvas ref
  const saveMap = useCallback(async () => {
    if (!user || !nexusId || isSavingRef.current) return;
    const canvasData = canvasRef.current?.getNodesAndEdges();
    if (!canvasData) return;

    isSavingRef.current = true;
    setIsSaving(true);
    try {
      await updateNexusReactFlowData(user.id, nexusId, {
        nodes: canvasData.nodes,
        edges: canvasData.edges,
        _theme: canvasData.theme,
      });
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error('Failed to save map:', err);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }
  }, [user, nexusId]);

  // Called when canvas detects a meaningful change
  const handleDirty = useCallback(() => {
    setHasUnsavedChanges(true);
    // Debounced auto-save: 5s after last meaningful edit
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveMap();
    }, 5000);
  }, [saveMap]);

  // Export handler
  const handleExport = useCallback(async (format: ExportFormat) => {
    if ((format === 'svg' || format === 'pdf') && user) {
      const chargeRes = await fetch('/api/export-charge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ format }),
      });

      if (!chargeRes.ok) {
        const errBody = await chargeRes.json().catch(() => ({}));
        console.error('Export charge failed:', errBody);
        return;
      }

      await refreshCredits();
    }

    const viewportEl = canvasRef.current?.getViewportElement();
    const canvasData = canvasRef.current?.getNodesAndEdges();
    if (!viewportEl || !canvasData) return;
    const filename = nexus?.title || 'Untitled Nexus';
    await downloadMap(viewportEl, canvasData.nodes, filename, format, canvasData.theme?.canvasBg);
  }, [nexus?.title, refreshCredits, user]);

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

  const title = nexus?.title || 'Untitled Nexus';
  const nodes = nexus?.reactFlowData?.nodes || [];
  const edges = nexus?.reactFlowData?.edges || [];

  return (
    <div className="font-display text-slate-900 overflow-hidden h-screen flex flex-col bg-slate-50">
      <DashboardHeader
        title={title}
        onToggleInsights={() => setInsightsOpen(!insightsOpen)}
        onSave={saveMap}
        onExport={handleExport}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      <main className="flex flex-1 overflow-hidden relative">
        <section className="flex-1 relative flex flex-col overflow-hidden">
          <MapThemeProvider initialTheme={(nexus?.reactFlowData as any)?._theme}>
            <MindMapCanvas
              ref={canvasRef}
              initialNodes={nodes}
              initialEdges={edges}
              onDirty={handleDirty}
              stylePanelOpen={stylePanelOpen}
              onToggleStylePanel={() => setStylePanelOpen((v) => !v)}
            />
          </MapThemeProvider>

          <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-sm px-4 py-2 rounded-lg border border-slate-200 text-xs text-slate-500 z-10">
            {nodes.length || 0} nodes · Double-click to edit · Select node for toolbar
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
