'use client';

import { useCallback, useEffect, useRef, useImperativeHandle, forwardRef, useState, useMemo, type FormEvent } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  type Node,
  type Edge,
  type OnConnect,
  addEdge,
  BackgroundVariant,
  Panel,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { nodeTypes } from './CustomNodes';
import NodeToolbarMenu from './NodeToolbarMenu';
import StylePanel from './StylePanel';
import { getLayoutedElements } from '@/lib/dagre-layout';
import { useMapTheme } from '@/lib/display-settings-context';
import { applyBranchColors } from '@/lib/gemini-engine';
import { type MapTheme, buildEdgeStyle, EDGE_ROUTING_TO_RF_TYPE, FONT_STACKS } from '@/lib/map-theme';

export interface MindMapCanvasHandle {
  getNodesAndEdges: () => { nodes: Node[]; edges: Edge[]; theme: MapTheme };
  getViewportElement: () => HTMLElement | null;
}

interface MindMapCanvasProps {
  initialNodes: Node[];
  initialEdges: Edge[];
  onDirty?: () => void;
  stylePanelOpen?: boolean;
  onToggleStylePanel?: () => void;
}

interface ContextMenu {
  nodeId: string;
  nodeType: string;
  x: number;
  y: number;
}

/** Enhance edges with routing type, handle IDs, and themed styles. */
function enhanceEdges(edges: Edge[], theme?: MapTheme): Edge[] {
  const defaultStyle = theme
    ? { stroke: theme.edgeColor, strokeWidth: theme.edgeWidth, strokeDasharray: theme.edgeStyle === 'dashed' ? '8 4' : undefined }
    : { stroke: '#94a3b8', strokeWidth: 2 };
  const edgeType = theme ? (EDGE_ROUTING_TO_RF_TYPE[theme.edgeRouting] || 'default') : 'default';
  return edges.map((edge) => ({
    ...edge,
    type: edgeType,
    animated: false,
    style: { ...defaultStyle, ...(edge.style || {}) },
    sourceHandle: edge.sourceHandle || 'source-right',
    targetHandle: edge.targetHandle || 'target-left',
  }));
}

/* ─── Animated Layout Transition ─── */

const ANIMATION_DURATION = 500; // ms

function animateNodePositions(
  currentNodes: Node[],
  targetNodes: Node[],
  setNodes: (updater: (nodes: Node[]) => Node[]) => void
) {
  const startPositions = new Map(
    currentNodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );
  const targetPositions = new Map(
    targetNodes.map((n) => [n.id, { x: n.position.x, y: n.position.y }])
  );

  const startTime = performance.now();

  function easeOutCubic(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  function frame(now: number) {
    const elapsed = now - startTime;
    const rawProgress = Math.min(elapsed / ANIMATION_DURATION, 1);
    const progress = easeOutCubic(rawProgress);

    setNodes((nds) =>
      nds.map((node) => {
        const start = startPositions.get(node.id);
        const target = targetPositions.get(node.id);
        if (!start || !target) return node;

        return {
          ...node,
          position: {
            x: start.x + (target.x - start.x) * progress,
            y: start.y + (target.y - start.y) * progress,
          },
        };
      })
    );

    if (rawProgress < 1) {
      requestAnimationFrame(frame);
    }
  }

  requestAnimationFrame(frame);
}

/* ─── Canvas Inner ─── */

const MindMapCanvasInner = forwardRef<MindMapCanvasHandle, MindMapCanvasProps>(
  function MindMapCanvasInner({ initialNodes, initialEdges, onDirty, stylePanelOpen, onToggleStylePanel }, ref) {
    const { theme, colorfulBranches } = useMapTheme();
    const themeRef = useRef(theme);
    useEffect(() => { themeRef.current = theme; }, [theme]);

    const enhancedInitialEdges = useMemo(
      () => enhanceEdges(initialEdges, themeRef.current),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [initialEdges]
    );

    const [nodes, setNodes, handleNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, handleEdgesChange] = useEdgesState(enhancedInitialEdges);
    const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
    const [askAI, setAskAI] = useState<{
      nodeId: string;
      value: string;
      loading: boolean;
      answer?: string;
      suggestions?: Array<{ label: string; subtitle: string; icon: string; iconColor: string }>;
      stage?: 'asking' | 'answered';
    } | null>(null);
    const [toast, setToast] = useState<{ message: string; actionLabel?: string; actionHref?: string } | null>(null);
    const askAIInputRef = useRef<HTMLInputElement>(null);
    const contextMenuElRef = useRef<HTMLDivElement>(null);
    const initializedRef = useRef(false);
    const onDirtyRef = useRef(onDirty);
    const nodesRef = useRef(nodes);
    const edgesRef = useRef(edges);
    const reactFlowWrapper = useRef<HTMLDivElement>(null);
    const layoutTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const { fitView, getNode, getNodes, getEdges } = useReactFlow();
    onDirtyRef.current = onDirty;

    const notify = useCallback(
      (payload: { message: string; actionLabel?: string; actionHref?: string }) => {
        setToast(payload);
        setTimeout(() => setToast(null), 6000);
      },
      []
    );

    // Keep latest state available for debounced callbacks (prevents stale layouts wiping edges)
    useEffect(() => {
      nodesRef.current = nodes;
    }, [nodes]);

    useEffect(() => {
      edgesRef.current = edges;
    }, [edges]);

    const askAIClampKeyRef = useRef<string | null>(null);

    const clampContextMenuIntoView = useCallback(() => {
      if (!contextMenu) return;
      const wrapper = reactFlowWrapper.current;
      const el = contextMenuElRef.current;
      if (!wrapper || !el) return;

      const wrapperRect = wrapper.getBoundingClientRect();
      const menuRect = el.getBoundingClientRect();

      const margin = 8;
      const maxX = Math.max(margin, wrapperRect.width - menuRect.width - margin);
      const maxY = Math.max(margin, wrapperRect.height - menuRect.height - margin);

      const nextX = Math.round(Math.min(Math.max(contextMenu.x, margin), maxX));
      const nextY = Math.round(Math.min(Math.max(contextMenu.y, margin), maxY));

      const EPS = 2;

      if (Math.abs(nextX - contextMenu.x) >= EPS || Math.abs(nextY - contextMenu.y) >= EPS) {
        setContextMenu((prev) => (prev ? { ...prev, x: nextX, y: nextY } : prev));
      }
    }, [contextMenu]);

    useImperativeHandle(ref, () => ({
      getNodesAndEdges: () => ({ nodes, edges, theme: themeRef.current }),
      getViewportElement: () => {
        return reactFlowWrapper.current?.querySelector('.react-flow__viewport') as HTMLElement | null;
      },
    }), [nodes, edges]);

    // --- Auto Layout Function ---
    const runAutoLayout = useCallback(
      (currentNodes: Node[], currentEdges: Edge[], animated = true) => {
        const layoutDirection =
          themeRef.current.layoutDirection === 'down'
            ? 'TB'
            : themeRef.current.layoutDirection === 'right'
              ? 'LR'
              : 'radial';
        const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
          currentNodes,
          currentEdges,
          { direction: layoutDirection, nodeSpacing: 50, rankSpacing: 200 }
        );

        const enhancedLayoutedEdges = enhanceEdges(layoutedEdges, themeRef.current);
        if (colorfulBranches) {
          applyBranchColors({ nodes: layoutedNodes as any[], edges: enhancedLayoutedEdges as any[] }, themeRef.current.branchPalette);
        }

        if (animated) {
          const targetById = new Map(layoutedNodes.map((n) => [n.id, n] as const));
          // Ensure non-position properties (like branchColor) propagate immediately.
          setNodes((nds) =>
            nds.map((n) => {
              const target = targetById.get(n.id);
              if (!target) return n;
              return {
                ...n,
                type: target.type ?? n.type,
                data: target.data,
              };
            })
          );
          animateNodePositions(currentNodes, layoutedNodes, setNodes);
        } else {
          setNodes(layoutedNodes);
        }
        setEdges(enhancedLayoutedEdges);

        // Fit view after animation
        setTimeout(() => {
          fitView({ padding: 0.15, duration: 300 });
        }, animated ? ANIMATION_DURATION + 50 : 50);
      },
      [setNodes, setEdges, fitView, colorfulBranches]
    );

    // Schedule layout (debounced) — only called explicitly
    const scheduleLayout = useCallback(
      (nodesOverride?: Node[], edgesOverride?: Edge[]) => {
        if (layoutTimeoutRef.current) clearTimeout(layoutTimeoutRef.current);
        layoutTimeoutRef.current = setTimeout(() => {
          const n = nodesOverride ?? nodesRef.current;
          const e = edgesOverride ?? edgesRef.current;
          runAutoLayout(n, e, true);
        }, 100);
      },
      [runAutoLayout]
    );

    // Load initial data WITH auto-layout and branch colors applied
    useEffect(() => {
      if ((initialNodes.length > 0 || initialEdges.length > 0) && !initializedRef.current) {
        initializedRef.current = true;

        // Run auto-layout immediately (no animation on first load for instant display)
        runAutoLayout(initialNodes, enhanceEdges(initialEdges), false);
      }
    }, [initialNodes, initialEdges, runAutoLayout]);

    useEffect(() => {
      if (!initializedRef.current || !nodesRef.current.length) return;
      runAutoLayout(nodesRef.current, edgesRef.current, true);
    }, [theme.layoutDirection, runAutoLayout]);

    // Cleanup
    useEffect(() => {
      return () => {
        if (layoutTimeoutRef.current) clearTimeout(layoutTimeoutRef.current);
      };
    }, []);

    // Detect node data changes (text edits, colors) that onNodesChange doesn't cover
    const prevDataHashRef = useRef<string>('');
    useEffect(() => {
      if (!initializedRef.current) return;
      // Build a lightweight fingerprint of node data
      const hash = nodes.map((n) => `${n.id}:${JSON.stringify(n.data)}`).join('|');
      if (prevDataHashRef.current && hash !== prevDataHashRef.current) {
        onDirtyRef.current?.();
      }
      prevDataHashRef.current = hash;
    }, [nodes]);

    // Close context menu
    useEffect(() => {
      if (!contextMenu) return;
      const handleClick = () => setContextMenu(null);
      window.addEventListener('click', handleClick);
      return () => window.removeEventListener('click', handleClick);
    }, [contextMenu]);



    useEffect(() => {
      if (!contextMenu) return;
      const handleKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setContextMenu(null);
      };
      window.addEventListener('keydown', handleKey);
      return () => window.removeEventListener('keydown', handleKey);
    }, [contextMenu]);

    // Focus Ask AI input when it opens
    useEffect(() => {
      if (askAI && !askAI.loading) {
        setTimeout(() => askAIInputRef.current?.focus(), 50);
      }
    }, [askAI]);

    /* ─── Ask AI: open inline input ─── */
    const openAskAI = useCallback((targetNodeId: string) => {
      setAskAI({ nodeId: targetNodeId, value: '', loading: false, stage: 'asking' });
    }, []);

    /* ─── Ask AI: submit prompt ─── */
    const handleAskAISubmit = useCallback(async (e?: FormEvent) => {
      e?.preventDefault();
      if (!askAI || !askAI.value.trim() || askAI.loading) return;

      const node = getNode(askAI.nodeId);
      if (!node) { setAskAI(null); return; }

      setAskAI((prev) => prev ? { ...prev, loading: true } : prev);

      // Pulse the node
      setNodes((nds) =>
        nds.map((n) =>
          n.id === askAI.nodeId ? { ...n, data: { ...n.data, aiLoading: true } } : n
        )
      );

      try {
        const allEdges = getEdges();
        const parentEdge = allEdges.find((ed: Edge) => ed.target === askAI.nodeId);
        const parentNode = parentEdge ? getNode(parentEdge.source) : null;

        const allNodes = getNodes();
        const coreNode = allNodes.find((n) => n.type === 'core');
        const rootLabel = coreNode ? String(coreNode.data?.label || '') : '';
        const topicLabels = allNodes
          .filter((n) => n.id !== askAI.nodeId)
          .map((n) => String(n.data?.label || '').trim())
          .filter(Boolean)
          .slice(0, 12);

        const response = await fetch('/api/ask-node', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nodeLabel: String(node.data?.label || ''),
            parentLabel: parentNode ? String(parentNode.data?.label || '') : undefined,
            question: askAI.value.trim(),
            rootLabel,
            topicLabels,
          }),
        });

        if (response.status === 401) {
          notify({ message: 'You are not logged in. Please sign in again.' });
          throw new Error('UNAUTHORIZED');
        }

        if (response.status === 402) {
          notify({
            message: 'Not enough credits! This action costs 1 credit. Please upgrade your plan.',
            actionLabel: 'Go to Credits',
            actionHref: '/workspace/credits',
          });
          throw new Error('INSUFFICIENT_CREDITS');
        }

        if (!response.ok) throw new Error('AI failed');
        const json = await response.json();
        const answer = typeof json?.answer === 'string' ? json.answer : '';
        const children = Array.isArray(json?.children) ? json.children : [];

        setNodes((nds) =>
          nds.map((n) =>
            n.id === askAI.nodeId ? { ...n, data: { ...n.data, aiLoading: false } } : n
          )
        );

        setAskAI((prev) =>
          prev
            ? {
              ...prev,
              loading: false,
              answer,
              suggestions: children,
              stage: 'answered',
            }
            : prev
        );
      } catch (err) {
        if (!(err instanceof Error && (err.message === 'UNAUTHORIZED' || err.message === 'INSUFFICIENT_CREDITS'))) {
          console.error('Ask AI error:', err);
        }
        setNodes((nds) =>
          nds.map((n) =>
            n.id === askAI.nodeId ? { ...n, data: { ...n.data, aiLoading: false } } : n
          )
        );
      }

    }, [askAI, getNode, getNodes, getEdges, setNodes, setEdges, scheduleLayout, notify]);

    const handleAskAIConfirmGenerate = useCallback(() => {
      if (!askAI || askAI.loading || askAI.stage !== 'answered') return;
      const node = getNode(askAI.nodeId);
      if (!node) {
        setAskAI(null);
        return;
      }

      const suggestions = askAI.suggestions ?? [];
      if (suggestions.length === 0) {
        setAskAI(null);
        return;
      }

      const nodeType = node.type || 'sub';
      const childType = nodeType === 'leaf' ? 'leaf' : nodeType === 'core' ? 'sub' : 'leaf';
      const ts = Date.now();

      const newNodes: Node[] = suggestions.map((child: any, i: number) => ({
        id: `ask-${ts}-${i}`,
        type: childType,
        position: { x: node.position.x + 400, y: node.position.y + (i - 1) * 100 },
        data: {
          label: String(child.label || '').replace(/^[\s•\-\*]+/, '').slice(0, 40),
          subtitle: child.subtitle || undefined,
          icon: childType === 'sub' ? (child.icon || 'auto_awesome') : undefined,
          iconColor: childType === 'sub' ? (child.iconColor || 'text-purple-500') : undefined,
        },
      }));

      const newEdges: Edge[] = newNodes.map((n) => ({
        id: `e-${askAI.nodeId}-${n.id}`,
        source: askAI.nodeId,
        target: n.id,
        type: 'default' as const,
        animated: false,
        style: { stroke: '#94a3b8', strokeWidth: 2 },
        sourceHandle: 'source-right',
        targetHandle: 'target-left',
      }));

      const existingNodes = getNodes();
      const existingEdges = getEdges();
      setNodes([...existingNodes, ...newNodes]);
      setEdges([...existingEdges, ...newEdges]);
      scheduleLayout();
      onDirtyRef.current?.();
      setAskAI(null);
    }, [askAI, getNode, getNodes, getEdges, setNodes, setEdges, scheduleLayout]);

    /* ─── Global keyboard shortcuts when a node is selected ─── */
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        // Don't intercept if user is typing in an input, textarea, or contentEditable
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
        // Don't intercept if context menu is open
        if (contextMenu) return;

        // Find the currently selected node(s)
        const selectedNodes = nodes.filter((n) => n.selected);
        if (selectedNodes.length !== 1) return;
        const selectedNode = selectedNodes[0];

        // ⌘J / Ctrl+J → Ask AI
        if ((e.metaKey || e.ctrlKey) && e.key === 'j') {
          e.preventDefault();
          openAskAI(selectedNode.id);
          return;
        }

        // Tab → Add Child (prevent default tab navigation)
        if (e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          // Dispatch child addition via the same logic
          const childId = `node-${Date.now()}`;
          const childType = selectedNode.type === 'core' ? 'sub' : 'leaf';
          const newNode: Node = {
            id: childId,
            type: childType,
            position: { x: selectedNode.position.x + 400, y: selectedNode.position.y + (Math.random() - 0.5) * 200 },
            data: {
              label: childType === 'sub' ? 'New Topic' : 'New Detail',
              icon: childType === 'sub' ? 'lightbulb' : undefined,
              iconColor: childType === 'sub' ? 'text-blue-500' : undefined,
            },
          };
          const newEdge: Edge = {
            id: `e-${selectedNode.id}-${childId}`,
            source: selectedNode.id,
            target: childId,
            type: 'default',
            animated: false,
            style: { stroke: '#94a3b8', strokeWidth: 2 },
            sourceHandle: 'source-right',
            targetHandle: 'target-left',
          };
          setNodes((nds) => [...nds, newNode]);
          setEdges((eds) => [...eds, newEdge]);
          scheduleLayout();
          onDirtyRef.current?.();
          return;
        }

        // Enter → Add Sibling
        if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          const incomingEdge = edges.find((ed) => ed.target === selectedNode.id);
          if (!incomingEdge) return; // root node, no sibling
          const parentId = incomingEdge.source;
          const siblingId = `node-${Date.now()}`;
          const sibType = selectedNode.type || 'leaf';
          const newNode: Node = {
            id: siblingId,
            type: sibType,
            position: { x: selectedNode.position.x, y: selectedNode.position.y + 120 },
            data: {
              label: sibType === 'sub' ? 'New Topic' : 'New Detail',
              icon: sibType === 'sub' ? 'lightbulb' : undefined,
              iconColor: sibType === 'sub' ? 'text-blue-500' : undefined,
            },
          };
          const newEdge: Edge = {
            id: `e-${parentId}-${siblingId}`,
            source: parentId,
            target: siblingId,
            type: 'default',
            animated: false,
            style: { stroke: '#94a3b8', strokeWidth: 2 },
            sourceHandle: incomingEdge.sourceHandle || 'source-right',
            targetHandle: incomingEdge.targetHandle || 'target-left',
          };
          setNodes((nds) => [...nds, newNode]);
          setEdges((eds) => [...eds, newEdge]);
          scheduleLayout();
          onDirtyRef.current?.();
          return;
        }
      };

      window.addEventListener('keydown', handler);
      return () => window.removeEventListener('keydown', handler);
    }, [nodes, edges, contextMenu, openAskAI, setNodes, setEdges, scheduleLayout]);

    const onNodesChangeWrapped = useCallback(
      (changes: any) => {
        handleNodesChange(changes);
        // Detect meaningful changes: add, remove, reset, position, AND data updates
        const hasMeaningful = changes.some(
          (c: any) => c.type === 'remove' || c.type === 'add' || c.type === 'reset'
        );
        // Also detect position drag ends
        const hasDrag = changes.some(
          (c: any) => c.type === 'position' && c.dragging === false
        );
        if ((hasMeaningful || hasDrag) && initializedRef.current) {
          onDirtyRef.current?.();
        }
      },
      [handleNodesChange]
    );

    const onEdgesChangeWrapped = useCallback(
      (changes: any) => {
        handleEdgesChange(changes);
        const hasMeaningful = changes.some(
          (c: any) => c.type === 'remove' || c.type === 'add' || c.type === 'reset'
        );
        if (hasMeaningful && initializedRef.current) {
          onDirtyRef.current?.();
        }
      },
      [handleEdgesChange]
    );

    const onConnect: OnConnect = useCallback(
      (params) => {
        setEdges((eds) =>
          addEdge(
            {
              ...params,
              type: 'default',
              style: buildEdgeStyle(themeRef.current),
              sourceHandle: params.sourceHandle || 'source-right',
              targetHandle: params.targetHandle || 'target-left',
            },
            eds
          )
        );
        onDirtyRef.current?.();
      },
      [setEdges]
    );

    const onNodeContextMenu = useCallback(
      (event: React.MouseEvent, node: Node) => {
        event.preventDefault();
        event.stopPropagation();
        const bounds = reactFlowWrapper.current?.getBoundingClientRect();
        const x = event.clientX - (bounds?.left ?? 0);
        const y = event.clientY - (bounds?.top ?? 0);
        setContextMenu({ nodeId: node.id, nodeType: node.type || 'sub', x, y });
      },
      []
    );

    useEffect(() => {
      if (!contextMenu) return;
      const raf = requestAnimationFrame(() => clampContextMenuIntoView());
      return () => cancelAnimationFrame(raf);
    }, [contextMenu, clampContextMenuIntoView]);

    useEffect(() => {
      if (!contextMenu) return;
      if (!askAI || askAI.nodeId !== contextMenu.nodeId || askAI.stage !== 'answered') return;

      const clampKey = `${askAI.nodeId}:${askAI.answer ?? ''}`;
      if (askAIClampKeyRef.current === clampKey) return;
      askAIClampKeyRef.current = clampKey;

      const t = window.setTimeout(() => {
        clampContextMenuIntoView();
      }, 0);

      return () => window.clearTimeout(t);
    }, [askAI, contextMenu, clampContextMenuIntoView]);

    const onPaneContextMenu = useCallback((event: MouseEvent | React.MouseEvent) => {
      event.preventDefault();
      setContextMenu(null);
    }, []);

    const addNewNode = useCallback(() => {
      const id = `node-${Date.now()}`;
      const newNode: Node = {
        id,
        type: 'sub',
        position: { x: 400 + Math.random() * 200, y: 200 + Math.random() * 200 },
        data: { label: 'New Topic', icon: 'lightbulb', iconColor: 'text-blue-500' },
      };
      setNodes((nds) => [...nds, newNode]);
      onDirtyRef.current?.();
    }, [setNodes]);

    // Layout button for manual trigger
    const handleManualLayout = useCallback(() => {
      runAutoLayout(nodes, edges, true);
    }, [nodes, edges, runAutoLayout]);

    const defaultEdgeStyle = useMemo(() => buildEdgeStyle(theme), [theme]);
    const connectionLineStyle = useMemo(() => ({ ...defaultEdgeStyle, strokeDasharray: '8 4' }), [defaultEdgeStyle]);
    const edgeType = EDGE_ROUTING_TO_RF_TYPE[theme.edgeRouting] || 'default';
    const canvasFontFamily = FONT_STACKS[theme.fontFamily] || FONT_STACKS.sans;

    return (
      <div
        ref={reactFlowWrapper}
        className="w-full h-full relative"
        style={{ background: theme.canvasBg, fontFamily: canvasFontFamily }}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChangeWrapped}
          onEdgesChange={onEdgesChangeWrapped}
          onConnect={onConnect}
          onNodeContextMenu={onNodeContextMenu}
          onPaneContextMenu={onPaneContextMenu}
          onPaneClick={() => setContextMenu(null)}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.2}
          maxZoom={2.5}
          defaultViewport={{ x: 0, y: 0, zoom: 0.85 }}
          proOptions={{ hideAttribution: true }}
          deleteKeyCode={['Backspace', 'Delete']}
          connectionLineStyle={connectionLineStyle}
          defaultEdgeOptions={{
            type: edgeType,
            style: defaultEdgeStyle as React.CSSProperties,
          }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color={theme.dotColor} />
          <Controls
            showInteractive={false}
            className="!bg-white/90 !backdrop-blur-md !shadow-xl !rounded-2xl !border !border-slate-200/60 [&>button]:!border-slate-200/60 [&>button]:!rounded-xl [&>button]:!text-slate-500 [&>button:hover]:!text-primary [&>button:hover]:!bg-slate-50"
          />
          <MiniMap
            position="bottom-left"
            nodeColor={(node) => {
              if (node.type === 'core') return '#6366f1';
              if (node.type === 'sub') return '#94a3b8';
              return '#cbd5e1';
            }}
            maskColor="rgba(248, 250, 252, 0.7)"
            className="!bg-white/80 !backdrop-blur-sm !rounded-2xl !border !border-slate-200/60 !shadow-xl !overflow-hidden"
            pannable
            zoomable
          />

          {/* Bottom-right buttons */}
          <Panel position="bottom-right" className="!mb-2 !mr-2 flex gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleStylePanel?.();
              }}
              className={`flex items-center gap-2 bg-white/90 backdrop-blur-md shadow-xl border rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-300 ${
                stylePanelOpen
                  ? 'border-primary/40 text-primary bg-primary/5 shadow-primary/10'
                  : 'border-slate-200/60 text-slate-600 hover:bg-white hover:text-primary hover:border-primary/30 hover:shadow-2xl'
              }`}
              title="Style settings"
            >
              <span className="material-symbols-outlined text-primary text-[20px]">palette</span>
              Style
            </button>

            <button
              onClick={handleManualLayout}
              className="flex items-center gap-2 bg-white/90 backdrop-blur-md shadow-xl border border-slate-200/60 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-white hover:text-primary hover:border-primary/30 hover:shadow-2xl transition-all duration-300"
              title="Auto-arrange nodes"
            >
              <span className="material-symbols-outlined text-primary text-[20px]">account_tree</span>
              Auto Layout
            </button>
            <button
              onClick={addNewNode}
              className="flex items-center gap-2 bg-white/90 backdrop-blur-md shadow-xl border border-slate-200/60 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-white hover:text-primary hover:border-primary/30 hover:shadow-2xl transition-all duration-300"
              title="Add a new node"
            >
              <span className="material-symbols-outlined text-primary text-[20px]">add_circle</span>
              Add Node
            </button>
          </Panel>
        </ReactFlow>

        {/* Style Panel — inside ReactFlowProvider for direct state access */}
        <StylePanel
          isOpen={!!stylePanelOpen}
          onClose={() => onToggleStylePanel?.()}
          onDirty={() => onDirtyRef.current?.()}
        />

        {/* Right-click context menu */}
        {contextMenu && (
          <div
            ref={contextMenuElRef}
            className="absolute z-50 animate-in fade-in zoom-in-95 duration-150"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <NodeToolbarMenu
              nodeId={contextMenu.nodeId}
              nodeType={contextMenu.nodeType}
              onClose={() => setContextMenu(null)}
              onLayoutNeeded={scheduleLayout}
              onDirty={() => onDirtyRef.current?.()}
              onAskAI={openAskAI}
              onNotify={notify}
            />

            {askAI && askAI.nodeId === contextMenu.nodeId && (
              <div className="mt-2 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAISubmit(e);
                  }}
                  className="flex items-center gap-2 px-2"
                >
                  <div className="flex items-center gap-2 pl-2 text-slate-400">
                    {askAI.loading ? (
                      <div className="size-5 border-2 border-violet-200 border-t-violet-600 rounded-full animate-spin" />
                    ) : (
                      <span className="material-symbols-outlined text-[20px] text-violet-500">chat</span>
                    )}
                  </div>
                  <input
                    ref={askAIInputRef}
                    type="text"
                    value={askAI.value}
                    onChange={(e) =>
                      setAskAI((prev) => (prev ? { ...prev, value: e.target.value } : prev))
                    }
                    disabled={askAI.loading}
                    placeholder="Ask AI about this topic..."
                    className="flex-1 bg-transparent border-none focus:ring-0 text-sm text-slate-800 placeholder-slate-400 py-3 px-2 disabled:opacity-50"
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setAskAI(null);
                        e.preventDefault();
                      }
                    }}
                  />
                  <button
                    type="submit"
                    disabled={askAI.loading || !askAI.value.trim()}
                    className="bg-violet-500 hover:bg-violet-600 text-white rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                  >
                    {askAI.loading ? 'Thinking...' : 'Ask'}
                    {!askAI.loading && (
                      <span className="material-symbols-outlined text-[16px]">send</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAskAI(null)}
                    className="text-slate-400 hover:text-slate-600 p-2 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </form>

                {askAI.stage === 'answered' && (
                  <div className="border-t border-slate-100 px-4 py-3 space-y-3">
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Answer</div>
                    <div className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{askAI.answer || '—'}</div>

                    {(askAI.suggestions?.length ?? 0) > 0 && (
                      <div className="pt-1">
                        <div className="text-xs font-semibold text-slate-500">Generate suggested nodes from this answer?</div>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={handleAskAIConfirmGenerate}
                            className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
                          >
                            Yes, add nodes
                          </button>
                          <button
                            type="button"
                            onClick={() => setAskAI(null)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg px-3 py-2 text-xs font-semibold transition-colors"
                          >
                            No thanks
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {toast && (
          toast.actionHref?.includes('credits') ? (
            /* ── Credit-error centered modal ── */
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-white rounded-2xl shadow-2xl border border-red-100 p-6 max-w-sm w-full mx-4 animate-in zoom-in-95 duration-200">
                <div className="flex items-center gap-3 mb-3">
                  <div className="size-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-red-600 text-[22px]">credit_card_off</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Credits Exhausted</h3>
                    <p className="text-xs text-slate-500">You need credits to continue</p>
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed mb-4">{toast.message}</p>
                <div className="flex gap-2">
                  {toast.actionHref && (
                    <button
                      type="button"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors"
                      onClick={() => { window.location.href = toast.actionHref!; }}
                    >
                      {toast.actionLabel || 'Get Credits'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200 transition-colors"
                    onClick={() => setToast(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ── Standard bottom-right toast ── */
            <div className="absolute bottom-5 right-5 z-50">
              <div className="bg-slate-900 text-white rounded-xl shadow-2xl border border-white/10 px-4 py-3 max-w-sm">
                <div className="text-sm font-semibold">{toast.message}</div>
                <div className="mt-2 flex gap-2">
                  {toast.actionHref && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-bold hover:bg-slate-100"
                      onClick={() => {
                        window.location.href = toast.actionHref!;
                      }}
                    >
                      {toast.actionLabel || 'Open'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-xs font-bold hover:bg-white/15"
                    onClick={() => setToast(null)}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )
        )}
      </div>
    );
  }
);

const MindMapCanvas = forwardRef<MindMapCanvasHandle, MindMapCanvasProps>(
  function MindMapCanvas(props, ref) {
    return (
      <ReactFlowProvider>
        <MindMapCanvasInner {...props} ref={ref} />
      </ReactFlowProvider>
    );
  }
);

export default MindMapCanvas;
