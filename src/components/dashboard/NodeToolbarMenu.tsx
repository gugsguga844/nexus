'use client';

import { useCallback, useState, useRef, useEffect } from 'react';
import { useReactFlow, type Node, type Edge } from '@xyflow/react';
import { useMapTheme } from '@/lib/display-settings-context';
import { buildEdgeStyle, EDGE_ROUTING_TO_RF_TYPE } from '@/lib/map-theme';
import { useTranslation } from '@/lib/i18n';

/* ─── Utility: strip bullets/list markers from text ─── */
function stripBullets(text: string): string {
  return text.replace(/^[\s]*[•\-\*▸▹►◦‣⁃]\s*/gm, '').trim();
}

/* ─── Types ─── */
interface NodeToolbarMenuProps {
  nodeId: string;
  nodeType: string;
  onClose: () => void;
  onLayoutNeeded?: (nodesOverride?: Node[], edgesOverride?: Edge[]) => void;
  onDirty?: () => void;
  onAskAI?: (nodeId: string) => void;
  onNotify?: (payload: { message: string; actionLabel?: string; actionHref?: string }) => void;
}

interface ExpandLeafPayload {
  label?: string;
}

interface ExpandChildPayload {
  label?: string;
  icon?: string;
  iconColor?: string;
  leaves?: ExpandLeafPayload[];
}

/* ─── Menu Item Component ─── */
function MenuItem({
  icon, label, shortcut, danger, disabled, loading, onClick,
}: {
  icon: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left text-[13px] transition-colors duration-100 disabled:opacity-50 disabled:cursor-not-allowed ${danger
          ? 'text-red-600 hover:bg-red-50'
          : 'text-slate-700 hover:bg-slate-50'
        }`}
    >
      {loading ? (
        <div className="size-4 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin shrink-0" />
      ) : (
        <span className={`material-symbols-outlined text-[18px] shrink-0 ${danger ? 'text-red-500' : 'text-slate-400'}`}>
          {icon}
        </span>
      )}
      <span className="flex-1 font-medium">{label}</span>
      {shortcut && (
        <span className="text-[11px] text-slate-400 font-mono shrink-0">{shortcut}</span>
      )}
    </button>
  );
}

/* ─── Helper: Build a new edge that inherits branch styling from the theme ─── */
function buildNewEdge(
  sourceId: string,
  targetId: string,
  sourceNode: Node | undefined,
  theme: ReturnType<typeof useMapTheme>['theme'],
  handleOverride?: { sourceHandle?: string; targetHandle?: string }
): Edge {
  // Inherit branchColor from the source node
  const branchColor = (sourceNode?.data as Record<string, unknown>)?.branchColor as string | undefined;
  const style = buildEdgeStyle(theme, branchColor);

  return {
    id: `e-${sourceId}-${targetId}`,
    source: sourceId,
    target: targetId,
    type: EDGE_ROUTING_TO_RF_TYPE[theme.edgeRouting] || 'default',
    animated: false,
    style: style as Record<string, unknown>,
    sourceHandle: handleOverride?.sourceHandle || 'source-right',
    targetHandle: handleOverride?.targetHandle || 'target-left',
  };
}

/* ─── Main Component ─── */
export default function NodeToolbarMenu({
  nodeId, nodeType, onClose, onLayoutNeeded, onDirty, onAskAI, onNotify,
}: NodeToolbarMenuProps) {
  const { setNodes, setEdges, getNode, getEdges, getNodes } = useReactFlow();
  const { theme } = useMapTheme();
  const { t } = useTranslation();
  const [aiLoading, setAiLoading] = useState(false);
  const [subtitleLoading, setSubtitleLoading] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  /* ─── Add Child Node ─── */
  const addChildNode = useCallback(() => {
    const parent = getNode(nodeId);
    if (!parent) return;

    const childId = `node-${Date.now()}`;
    const childType = nodeType === 'core' ? 'sub' : 'leaf';
    const offsetX = 400;
    const offsetY = (Math.random() - 0.5) * 200;

    // Inherit branchColor from parent
    const parentBranchColor = (parent.data as Record<string, unknown>)?.branchColor as string | undefined;

    const newNode: Node = {
      id: childId,
      type: childType,
      position: { x: parent.position.x + offsetX, y: parent.position.y + offsetY },
        data: {
        label: childType === 'sub' ? t('nodeMenu.newTopic') : t('nodeMenu.newDetail'),
        icon: childType === 'sub' ? 'lightbulb' : undefined,
        iconColor: childType === 'sub' ? 'text-blue-500' : undefined,
        ...(parentBranchColor ? { branchColor: parentBranchColor } : {}),
      },
    };

    const newEdge = buildNewEdge(nodeId, childId, parent, theme);

    setNodes((nds) => [...nds, newNode]);
    setEdges((eds) => [...eds, newEdge]);
    onLayoutNeeded?.();
    onDirty?.();
    onClose();
  }, [nodeId, nodeType, getNode, setNodes, setEdges, onClose, onLayoutNeeded, onDirty, theme, t]);

  /* ─── Add Sibling Node ─── */
  const addSiblingNode = useCallback(() => {
    const allEdges = getEdges();
    // Find the parent of the current node
    const incomingEdge = allEdges.find((e: Edge) => e.target === nodeId);

    if (!incomingEdge) {
      // This is a root/orphan node — cannot add sibling, add child instead
      addChildNode();
      return;
    }

    const parentId = incomingEdge.source;
    const parentNode = getNode(parentId);
    const currentNode = getNode(nodeId);
    if (!parentNode || !currentNode) return;

    const siblingId = `node-${Date.now()}`;
    // Match the type of the current node
    const siblingType = currentNode.type || 'leaf';

    // Inherit branchColor from the current node (same branch)
    const currentBranchColor = (currentNode.data as Record<string, unknown>)?.branchColor as string | undefined;

    const newNode: Node = {
      id: siblingId,
      type: siblingType,
      position: {
        x: currentNode.position.x,
        y: currentNode.position.y + 120,
      },
        data: {
        label: siblingType === 'sub' ? t('nodeMenu.newTopic') : t('nodeMenu.newDetail'),
        icon: siblingType === 'sub' ? 'lightbulb' : undefined,
        iconColor: siblingType === 'sub' ? 'text-blue-500' : undefined,
        ...(currentBranchColor ? { branchColor: currentBranchColor } : {}),
      },
    };

    const newEdge = buildNewEdge(parentId, siblingId, parentNode, theme, {
      sourceHandle: incomingEdge.sourceHandle as string || 'source-right',
      targetHandle: incomingEdge.targetHandle as string || 'target-left',
    });

    setNodes((nds) => [...nds, newNode]);
    setEdges((eds) => [...eds, newEdge]);
    onLayoutNeeded?.();
    onDirty?.();
    onClose();
  }, [nodeId, getNode, getEdges, setNodes, setEdges, onClose, onLayoutNeeded, onDirty, addChildNode, theme, t]);

  /* ─── Delete Node ─── */
  const deleteNode = useCallback(() => {
    const edges = getEdges();

    const toDelete = new Set<string>();
    const queue: string[] = [nodeId];
    toDelete.add(nodeId);

    while (queue.length) {
      const current = queue.shift();
      if (!current) continue;
      const children = edges.filter((e: Edge) => e.source === current).map((e: Edge) => e.target);
      for (const childId of children) {
        if (!toDelete.has(childId)) {
          toDelete.add(childId);
          queue.push(childId);
        }
      }
    }

    setNodes((nds) => nds.filter((n) => !toDelete.has(n.id)));
    setEdges((eds) => eds.filter((e) => !toDelete.has(e.source) && !toDelete.has(e.target)));
    onLayoutNeeded?.();
    onDirty?.();
    onClose();
  }, [nodeId, getEdges, setNodes, setEdges, onClose, onLayoutNeeded, onDirty]);

  /* ─── AI Expand (Magic Wand) ─── */
  const handleAIExpand = useCallback(async () => {
    const node = getNode(nodeId);
    if (!node) return;

    setAiLoading(true);
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, aiLoading: true } } : n
      )
    );

    try {
      const allEdges = getEdges();
      const parentEdge = allEdges.find((e: Edge) => e.target === nodeId);
      const parentNode = parentEdge ? getNode(parentEdge.source) : null;

      // Gather existing children labels to prevent AI from generating duplicates
      const existingChildEdges = allEdges.filter((e: Edge) => e.source === nodeId);
      const existingChildLabels = existingChildEdges
        .map((e) => {
          const childNode = getNode(e.target);
          return childNode ? String((childNode.data as Record<string, unknown>)?.label || '') : '';
        })
        .filter(Boolean);

      const response = await fetch('/api/expand-node', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeLabel: String(node.data?.label || ''),
          nodeType,
          parentLabel: parentNode ? String(parentNode.data?.label || '') : undefined,
          existingChildren: existingChildLabels,
        }),
      });

      if (response.status === 401) {
        throw new Error('UNAUTHORIZED');
      }

      if (response.status === 402) {
        throw new Error('INSUFFICIENT_CREDITS');
      }

      if (response.status === 503) {
        throw new Error('HIGH_DEMAND');
      }

      if (!response.ok) throw new Error('AI expansion failed');

      const { children } = (await response.json()) as { children: ExpandChildPayload[] };
      if (!children || !Array.isArray(children)) throw new Error('Invalid response');

      const childType = nodeType === 'leaf' ? 'leaf' : nodeType === 'core' ? 'sub' : 'leaf';
      const timestamp = Date.now();

      // Inherit branchColor from parent node
      const branchColor = (node.data as Record<string, unknown>)?.branchColor as string | undefined;

      const newNodes: Node[] = children.map((child: ExpandChildPayload, i: number) => ({
        id: `ai-${timestamp}-${i}`,
        type: childType,
        position: { x: node.position.x + 400, y: node.position.y + (i - 1) * 100 },
        data: {
          label: stripBullets(String(child.label || '').slice(0, 40)),
          icon: childType === 'sub' ? (child.icon || 'auto_awesome') : undefined,
          iconColor: childType === 'sub' ? (child.iconColor || 'text-purple-500') : undefined,
          ...(branchColor ? { branchColor } : {}),
        },
      }));

      const newEdges: Edge[] = newNodes.map((n) =>
        buildNewEdge(nodeId, n.id, node, theme)
      );

      const grandchildNodes: Node[] = [];
      const grandchildEdges: Edge[] = [];

      if (nodeType === 'core') {
        children.forEach((child: ExpandChildPayload, i: number) => {
          const parentSubNode = newNodes[i];
          const childLeaves = Array.isArray(child?.leaves) ? child.leaves : [];

          childLeaves.forEach((leaf: ExpandLeafPayload, leafIndex: number) => {
            const leafId = `ai-${timestamp}-${i}-${leafIndex}`;
            grandchildNodes.push({
              id: leafId,
              type: 'leaf',
              position: {
                x: parentSubNode.position.x + 320,
                y: parentSubNode.position.y + (leafIndex - (childLeaves.length - 1) / 2) * 70,
              },
              data: {
                label: stripBullets(String(leaf?.label || '').slice(0, 40)),
                ...(branchColor ? { branchColor } : {}),
              },
            });

            grandchildEdges.push(
              buildNewEdge(parentSubNode.id, leafId, parentSubNode, theme)
            );
          });
        });
      }

      const existingNodes = getNodes();
      const existingEdgesAll = getEdges();

      setNodes([
        ...existingNodes.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, aiLoading: false } } : n
        ),
        ...newNodes,
        ...grandchildNodes,
      ]);
      setEdges([...existingEdgesAll, ...newEdges, ...grandchildEdges]);
      onLayoutNeeded?.();
      onDirty?.();
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_CREDITS') {
        onNotify?.({
          message: t('nodeMenu.notifications.insufficientCredits'),
          actionLabel: t('nodeMenu.notifications.goToCredits'),
          actionHref: '/workspace/credits',
        });
      } else if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        onNotify?.({ message: t('nodeMenu.notifications.unauthorized') });
      } else if (err instanceof Error && err.message === 'HIGH_DEMAND') {
        onNotify?.({ message: t('nodeMenu.notifications.highDemand') });
      } else {
        console.error('AI Expand error:', err);
        onNotify?.({ message: t('nodeMenu.notifications.aiExpandFailed') });
      }
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, aiLoading: false } } : n
        )
      );
    } finally {
      setAiLoading(false);
    }

    onClose();
  }, [nodeId, nodeType, getNode, getEdges, getNodes, setNodes, setEdges, onClose, onLayoutNeeded, onDirty, onNotify, theme, t]);


  /* ─── Ask AI (opens inline input via callback) ─── */
  const handleAskAI = useCallback(() => {
    onAskAI?.(nodeId);
  }, [nodeId, onAskAI]);

  const handleSourceAnchor = useCallback(() => {
    const current = String((getNode(nodeId)?.data as Record<string, unknown> | undefined)?.sourceAnchor || '');
    const value = window.prompt(t('nodeMenu.sourceAnchorPrompt'), current);
    if (value === null) return;

    setNodes((nds) =>
      nds.map((node) =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, sourceAnchor: value.trim() || undefined } }
          : node
      )
    );
    onDirty?.();
    onClose();
  }, [getNode, nodeId, onClose, onDirty, setNodes, t]);

  /* ─── Generate Subtitle ─── */
  const handleGenerateSubtitle = useCallback(async () => {
    const node = getNode(nodeId);
    if (!node) return;

    setSubtitleLoading(true);

    // Set subtle loading state on the node
    setNodes((nds) =>
      nds.map((n) =>
        n.id === nodeId ? { ...n, data: { ...n.data, subtitleLoading: true } } : n
      )
    );

    try {
      // Find root node for context
      const allNodes = getNodes();
      const rootNode = allNodes.find((n) => n.type === 'core');

      const response = await fetch('/api/generate/subtitle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nodeLabel: String(node.data?.label || ''),
          rootTitle: rootNode ? String(rootNode.data?.label || '') : undefined,
        }),
      });

      if (response.status === 401) {
        throw new Error('UNAUTHORIZED');
      }

      if (response.status === 402) {
        throw new Error('INSUFFICIENT_CREDITS');
      }

      if (response.status === 503) {
        throw new Error('HIGH_DEMAND');
      }

      if (!response.ok) throw new Error('Subtitle generation failed');
      const { subtitle } = await response.json();

      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId
            ? { ...n, data: { ...n.data, subtitle: subtitle || '', subtitleLoading: false } }
            : n
        )
      );
      onDirty?.();
      onLayoutNeeded?.();
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_CREDITS') {
        onNotify?.({
          message: t('nodeMenu.notifications.insufficientCredits'),
          actionLabel: t('nodeMenu.notifications.goToCredits'),
          actionHref: '/workspace/credits',
        });
      } else if (err instanceof Error && err.message === 'UNAUTHORIZED') {
        onNotify?.({ message: t('nodeMenu.notifications.unauthorized') });
      } else if (err instanceof Error && err.message === 'HIGH_DEMAND') {
        onNotify?.({ message: t('nodeMenu.notifications.highDemand') });
      } else {
        console.error('Generate subtitle error:', err);
      }
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, subtitleLoading: false } } : n
        )
      );
    } finally {
      setSubtitleLoading(false);
    }

    onClose();
  }, [nodeId, getNode, getNodes, setNodes, onClose, onDirty, onLayoutNeeded, onNotify, t]);

  /* ─── Keyboard shortcuts inside the menu ─── */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="z-50 w-56 bg-white rounded-lg shadow-xl border border-slate-200 text-sm overflow-hidden py-1"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Section 1: AI Actions */}
      <div className="px-1 py-0.5">
        <MenuItem
          icon="auto_awesome"
          label={t('nodeMenu.aiExpand')}
          loading={aiLoading}
          disabled={aiLoading}
          onClick={handleAIExpand}
        />
        <MenuItem
          icon="chat"
          label={t('nodeMenu.askAi')}
          shortcut="⌘J"
          onClick={handleAskAI}
        />
        <MenuItem
          icon="magic_button"
          label={t('nodeMenu.generateSubtitle')}
          loading={subtitleLoading}
          disabled={subtitleLoading || aiLoading}
          onClick={handleGenerateSubtitle}
        />
      </div>

      <div className="border-b border-slate-100 mx-2" />

      {/* Section 2: Structure */}
      <div className="px-1 py-0.5">
        <MenuItem icon="subdirectory_arrow_right" label={t('nodeMenu.addChild')} shortcut="Tab" onClick={addChildNode} />
        <MenuItem icon="unfold_more" label={t('nodeMenu.addSibling')} shortcut="Enter" onClick={addSiblingNode} />
        <MenuItem icon="link" label={t('nodeMenu.sourceAnchor')} onClick={handleSourceAnchor} />
      </div>

      <div className="border-b border-slate-100 mx-2" />

      {/* Section 3: Danger */}
      <div className="px-1 py-0.5">
        <MenuItem icon="delete" label={t('nodeMenu.deleteNode')} shortcut="⌫" danger onClick={deleteNode} />
      </div>
    </div>
  );
}
