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
import { useTranslation } from '@/lib/i18n';

const AUTO_SAVE_DELAY_MS = 12000;

type CanvasData = ReturnType<MindMapCanvasHandle['getNodesAndEdges']>;

function sanitizeNodeData(data: unknown) {
  if (!data || typeof data !== 'object') return data;
  const persisted = { ...(data as Record<string, unknown>) };
  delete persisted.aiLoading;
  delete persisted.__anim;
  return persisted;
}

function getPersistableMapData(canvasData: CanvasData) {
  return {
    nodes: canvasData.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: sanitizeNodeData(node.data),
      hidden: node.hidden ?? false,
      zIndex: node.zIndex,
    })),
    edges: canvasData.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle,
      type: edge.type,
      animated: edge.animated ?? false,
      style: edge.style,
      hidden: edge.hidden ?? false,
    })),
    _theme: canvasData.theme,
  };
}

function getMapSnapshot(canvasData: CanvasData) {
  return JSON.stringify(getPersistableMapData(canvasData));
}

export default function NexusDashboard() {
  const params = useParams();
  const nexusId = params.id as string;
  const { user, loading: authLoading, refreshCredits } = useAuth();
  const { t } = useTranslation();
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
  const lastSavedSnapshotRef = useRef<string | null>(null);
  const pendingSnapshotRef = useRef<string | null>(null);
  const saveAgainAfterCurrentRef = useRef(false);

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

  useEffect(() => {
    if (!nexus?.id) return;

    const timer = setTimeout(() => {
      const canvasData = canvasRef.current?.getNodesAndEdges();
      if (!canvasData) return;

      const snapshot = getMapSnapshot(canvasData);
      lastSavedSnapshotRef.current = snapshot;
      pendingSnapshotRef.current = snapshot;
      setHasUnsavedChanges(false);
    }, 0);

    return () => clearTimeout(timer);
  }, [nexus?.id]);

  // Save: reads current state from canvas ref
  const saveMap = useCallback(async (options?: { manual?: boolean }) => {
    if (options?.manual && autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    if (!user || !nexusId) return;

    if (isSavingRef.current) {
      saveAgainAfterCurrentRef.current = true;
      return;
    }

    const canvasData = canvasRef.current?.getNodesAndEdges();
    if (!canvasData) return;

    const snapshot = getMapSnapshot(canvasData);
    if (snapshot === lastSavedSnapshotRef.current) {
      pendingSnapshotRef.current = snapshot;
      setHasUnsavedChanges(false);
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    try {
      const payload = getPersistableMapData(canvasData);
      await updateNexusReactFlowData(user.id, nexusId, payload);
      lastSavedSnapshotRef.current = snapshot;
      pendingSnapshotRef.current = snapshot;
      setHasUnsavedChanges(false);
    } catch (err) {
      console.error('Failed to save map:', err);
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);

      if (saveAgainAfterCurrentRef.current) {
        saveAgainAfterCurrentRef.current = false;
        autoSaveTimerRef.current = setTimeout(() => {
          saveMap();
        }, AUTO_SAVE_DELAY_MS);
      }
    }
  }, [user, nexusId]);

  // Called when canvas detects a meaningful change
  const handleDirty = useCallback(() => {
    const canvasData = canvasRef.current?.getNodesAndEdges();
    if (!canvasData) return;

    const snapshot = getMapSnapshot(canvasData);
    if (snapshot === lastSavedSnapshotRef.current) {
      pendingSnapshotRef.current = snapshot;
      setHasUnsavedChanges(false);
      return;
    }

    if (snapshot === pendingSnapshotRef.current && autoSaveTimerRef.current) return;

    pendingSnapshotRef.current = snapshot;
    setHasUnsavedChanges(true);
    // Debounced auto-save: keep the editor calm while users are actively arranging nodes.
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveMap();
    }, AUTO_SAVE_DELAY_MS);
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
          <p className="text-slate-500 font-medium">{t('editor.loadingMindMap')}</p>
        </div>
      </div>
    );
  }

  const title = nexus?.title || 'Untitled Nexus';
  const nodes = nexus?.reactFlowData?.nodes || [];
  const edges = nexus?.reactFlowData?.edges || [];
  const initialTheme =
    nexus?.reactFlowData && '_theme' in nexus.reactFlowData
      ? (nexus.reactFlowData as { _theme?: unknown })._theme
      : undefined;

  return (
    <div className="font-display text-slate-900 overflow-hidden h-screen flex flex-col bg-[linear-gradient(180deg,#fffdfb_0%,#fff8f1_100%)]">
      <DashboardHeader
        title={title}
        onToggleInsights={() => setInsightsOpen(!insightsOpen)}
        onSave={() => saveMap({ manual: true })}
        onExport={handleExport}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
      />

      <main className="flex flex-1 overflow-hidden relative">
        <section className="flex-1 relative flex flex-col overflow-hidden">
          <MapThemeProvider initialTheme={initialTheme}>
            <MindMapCanvas
              ref={canvasRef}
              initialNodes={nodes}
              initialEdges={edges}
              onDirty={handleDirty}
              stylePanelOpen={stylePanelOpen}
              onToggleStylePanel={() => setStylePanelOpen((v) => !v)}
            />
          </MapThemeProvider>

          <div className="absolute bottom-4 left-4 rounded-lg border border-orange-100 bg-white/90 px-4 py-2 text-xs text-slate-500 backdrop-blur-sm z-10 shadow-[0_10px_24px_rgba(15,23,42,0.05)]">
            {t('editor.helperPill', { count: nodes.length || 0 })}
          </div>
        </section>

        <InsightsPanel
          isOpen={insightsOpen}
          onClose={() => setInsightsOpen(false)}
          nexusId={nexus?.id}
          source={nexus?.source}
          summary={nexus?.summary || ''}
          detailedInsights={nexus?.detailedInsights || []}
          actionItems={nexus?.actionItems || []}
          actionItemsData={nexus?.actionItemsData || []}
          transcript={nexus?.transcript || ''}
        />

        {showToast && (
          <div className="absolute bottom-6 right-6 z-20 animate-bounce">
            <div className="flex items-center gap-3 rounded-lg border border-orange-200 bg-[linear-gradient(135deg,#1f2937,#0f172a)] px-4 py-3 text-white shadow-[0_20px_40px_rgba(15,23,42,0.24)]">
              <span className="material-symbols-outlined text-orange-300">auto_awesome</span>
              <div className="text-sm font-medium">{t('editor.mapUpdated')}</div>
              <button
                onClick={() => setShowToast(false)}
                className="ml-2 text-slate-400 hover:text-orange-100"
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
