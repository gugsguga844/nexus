'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useReactFlow, type Node, type Edge } from '@xyflow/react';
import { useMapTheme } from '@/lib/display-settings-context';
import {
  type MapTheme,
  type FontFamily,
  type EdgeRouting,
  PRESET_ORDER,
  PRESETS,
  buildEdgeStyle,
  FONT_LABELS,
  EDGE_ROUTING_TO_RF_TYPE,
} from '@/lib/map-theme';

/* ─── Color swatches for pickers ─── */

const BG_COLOR_OPTIONS = [
  { label: 'White', value: 'bg-white', preview: 'bg-white border border-slate-200' },
  { label: 'Slate', value: 'bg-slate-50', preview: 'bg-slate-100' },
  { label: 'Purple', value: 'bg-purple-50', preview: 'bg-purple-200' },
  { label: 'Blue', value: 'bg-blue-50', preview: 'bg-blue-200' },
  { label: 'Emerald', value: 'bg-emerald-50', preview: 'bg-emerald-200' },
  { label: 'Amber', value: 'bg-amber-50', preview: 'bg-amber-200' },
  { label: 'Rose', value: 'bg-rose-50', preview: 'bg-rose-200' },
  { label: 'Dark', value: 'bg-slate-800', preview: 'bg-slate-800' },
];

const TEXT_COLOR_OPTIONS = [
  { label: 'Dark', value: 'text-slate-900', bg: 'bg-slate-900' },
  { label: 'Medium', value: 'text-slate-600', bg: 'bg-slate-500' },
  { label: 'White', value: 'text-white', bg: 'bg-white border border-slate-300' },
  { label: 'Purple', value: 'text-purple-700', bg: 'bg-purple-600' },
  { label: 'Blue', value: 'text-blue-700', bg: 'bg-blue-600' },
  { label: 'Emerald', value: 'text-emerald-700', bg: 'bg-emerald-600' },
];

const ICON_COLOR_OPTIONS = [
  { label: 'Purple', value: 'text-purple-500', bg: 'bg-purple-500' },
  { label: 'Orange', value: 'text-orange-500', bg: 'bg-orange-500' },
  { label: 'Emerald', value: 'text-emerald-500', bg: 'bg-emerald-500' },
  { label: 'Blue', value: 'text-blue-500', bg: 'bg-blue-500' },
  { label: 'Rose', value: 'text-rose-500', bg: 'bg-rose-500' },
  { label: 'Amber', value: 'text-amber-500', bg: 'bg-amber-500' },
];

const ICON_OPTIONS = [
  'lightbulb', 'campaign', 'engineering', 'security',
  'analytics', 'payments', 'trending_up', 'groups',
  'category', 'psychology', 'code', 'science',
  'school', 'build', 'design_services', 'rocket_launch',
];

const BRANCH_SWATCH_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#06b6d4', '#f97316', '#ec4899',
  '#6366f1', '#14b8a6', '#eab308', '#f43f5e',
];

const EDGE_WIDTH_OPTIONS = [
  { label: 'Thin', value: 1 },
  { label: 'Medium', value: 2 },
  { label: 'Thick', value: 3 },
];

const FONT_OPTIONS: { id: FontFamily; icon: string }[] = [
  { id: 'sans', icon: 'format_size' },
  { id: 'serif', icon: 'menu_book' },
  { id: 'creative', icon: 'draw' },
  { id: 'mono', icon: 'code' },
];

const EDGE_ROUTING_OPTIONS: { id: EdgeRouting; label: string; svg: React.ReactNode }[] = [
  {
    id: 'bezier',
    label: 'Curve',
    svg: (
      <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
        <path d="M2 12C6 12 6 2 12 2C18 2 18 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'smoothstep',
    label: 'Step',
    svg: (
      <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
        <path d="M2 12H8C10 12 10 2 12 2H16C18 2 18 12 22 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    ),
  },
  {
    id: 'straight',
    label: 'Line',
    svg: (
      <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
        <line x1="2" y1="7" x2="22" y2="7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
];

/* ─── Types ─── */

interface StylePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onDirty?: () => void;
}

type TabId = 'theme' | 'branch' | 'node';

/* ─── Component ─── */

export default function StylePanel({ isOpen, onClose, onDirty }: StylePanelProps) {
  const { theme, setTheme, applyPreset, updateTheme } = useMapTheme();
  const { getNodes, getEdges, setNodes, setEdges } = useReactFlow();

  // Track selected node via a state that updates when panel opens or nodes change
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const prevIsOpenRef = useRef(isOpen);

  // Update selection when panel opens or when user clicks a node
  useEffect(() => {
    if (!isOpen) return;
    const check = () => {
      const nodes = getNodes();
      const selected = nodes.filter((n) => n.selected);
      const newId = selected.length === 1 ? selected[0].id : null;
      setSelectedNodeId(newId);
    };
    check();
    // Poll for selection changes while panel is open (lightweight alternative to a subscription)
    const interval = setInterval(check, 500);
    return () => clearInterval(interval);
  }, [isOpen, getNodes]);

  const selectedNode = selectedNodeId ? getNodes().find((n) => n.id === selectedNodeId) ?? null : null;
  const selectedNodeType = selectedNode?.type || null;
  const canShowBranchTab = selectedNodeType === 'sub' || selectedNodeType === 'core';
  const canShowNodeTab = !!selectedNode;

  const [activeTab, setActiveTab] = useState<TabId>('theme');

  // Reset tab if selected node goes away
  if (!canShowBranchTab && activeTab === 'branch') setActiveTab('theme');
  if (!canShowNodeTab && activeTab === 'node') setActiveTab('theme');

  const markDirty = useCallback(() => onDirty?.(), [onDirty]);

  /* ─── Preset apply ─── */
  const handleApplyPreset = useCallback(
    (presetId: string) => {
      applyPreset(presetId);
      const preset = PRESETS[presetId];
      if (!preset) return;

      // Re-apply branch colors and edge styles based on new preset
      const nodes = getNodes();
      const edges = getEdges();

      // Update edge types based on new routing
      setEdges((eds) =>
        eds.map((e) => ({
          ...e,
          type: EDGE_ROUTING_TO_RF_TYPE[preset.edgeRouting] || 'default',
        }))
      );

      applyThemeToEdges(edges, nodes, preset, setEdges);

      if (!preset.colorfulBranches) {
        setNodes((nds) =>
          nds.map((n) => {
            if (n.data?.branchColor) {
              const { branchColor, ...rest } = n.data as Record<string, unknown>;
              return { ...n, data: rest };
            }
            return n;
          })
        );
      } else {
        reapplyBranchColors(nodes, edges, preset.branchPalette, setNodes, setEdges);
      }

      markDirty();
    },
    [applyPreset, getNodes, getEdges, setNodes, setEdges, markDirty]
  );

  /* ─── Theme field update ─── */
  const handleThemeUpdate = useCallback(
    (field: keyof MapTheme, value: unknown) => {
      const newTheme = { ...theme, [field]: value };
      updateTheme({ [field]: value } as Partial<MapTheme>);

      // Live-update edges when edge props change
      if (field === 'edgeColor' || field === 'edgeWidth' || field === 'edgeStyle') {
        const edges = getEdges();
        const nodes = getNodes();
        applyThemeToEdges(edges, nodes, newTheme as MapTheme, setEdges);
      }

      // Update edge routing type
      if (field === 'edgeRouting') {
        const rfType = EDGE_ROUTING_TO_RF_TYPE[value as EdgeRouting] || 'default';
        setEdges((eds) =>
          eds.map((e) => ({ ...e, type: rfType }))
        );
      }

      // Toggle colorful branches
      if (field === 'colorfulBranches') {
        const nodes = getNodes();
        const edges = getEdges();
        if (value) {
          reapplyBranchColors(nodes, edges, theme.branchPalette, setNodes, setEdges);
        } else {
          setNodes((nds) =>
            nds.map((n) => {
              if (n.data?.branchColor) {
                const { branchColor, ...rest } = n.data as Record<string, unknown>;
                return { ...n, data: rest };
              }
              return n;
            })
          );
          applyThemeToEdges(edges, nodes, { ...theme, colorfulBranches: false } as MapTheme, setEdges);
        }
      }

      markDirty();
    },
    [theme, updateTheme, getNodes, getEdges, setNodes, setEdges, markDirty]
  );

  /* ─── Branch tab: update branch color ─── */
  const handleBranchColorChange = useCallback(
    (color: string) => {
      if (!selectedNode) return;
      const edges = getEdges();

      // Get all descendants of this node
      const descendants = getDescendantIds(selectedNode.id, edges);
      const affectedIds = new Set([selectedNode.id, ...descendants]);

      // Update node branchColor
      setNodes((nds) =>
        nds.map((n) => {
          if (affectedIds.has(n.id)) {
            return { ...n, data: { ...n.data, branchColor: color } };
          }
          return n;
        })
      );

      // Update edge colors for this branch
      setEdges((eds) =>
        eds.map((e) => {
          if (affectedIds.has(e.target) || (e.source === selectedNode.id && affectedIds.has(e.target))) {
            return {
              ...e,
              style: {
                ...(e.style || {}),
                stroke: color,
                strokeWidth: theme.edgeWidth,
                strokeDasharray: theme.edgeStyle === 'dashed' ? '8 4' : undefined,
              },
            };
          }
          return e;
        })
      );

      markDirty();
    },
    [selectedNode, getEdges, setNodes, setEdges, theme, markDirty]
  );

  /* ─── Node tab: update node data ─── */
  const handleNodeDataUpdate = useCallback(
    (key: string, value: string) => {
      if (!selectedNode) return;
      setNodes((nds) =>
        nds.map((n) =>
          n.id === selectedNode.id ? { ...n, data: { ...n.data, [key]: value } } : n
        )
      );
      markDirty();
    },
    [selectedNode, setNodes, markDirty]
  );

  const handleResetNodeStyle = useCallback(() => {
    if (!selectedNode) return;
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== selectedNode.id) return n;
        const { bgColor, textColor, ...rest } = n.data as Record<string, unknown>;
        return { ...n, data: rest };
      })
    );
    markDirty();
  }, [selectedNode, setNodes, markDirty]);

  /* ─── Tabs definition ─── */

  const tabs: { id: TabId; label: string; icon: string; visible: boolean }[] = [
    { id: 'theme', label: 'Theme', icon: 'palette', visible: true },
    { id: 'branch', label: 'Branch', icon: 'account_tree', visible: canShowBranchTab },
    { id: 'node', label: 'Node', icon: 'crop_square', visible: canShowNodeTab },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] z-30 transition-all"
          onClick={onClose}
        />
      )}

      {/* Panel */}
      <aside
        className={`fixed top-0 right-0 h-full w-full max-w-[340px] bg-white/95 backdrop-blur-xl border-l border-slate-200 flex flex-col shadow-2xl z-40 transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-primary text-[22px]">palette</span>
            <span className="font-bold text-slate-900 text-[15px]">Style</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer text-slate-500 transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 px-2 bg-slate-50/50">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 pb-3 pt-3 border-b-2 font-semibold text-xs uppercase tracking-wider transition-colors ${
                activeTab === tab.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-slate-400 hover:text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {activeTab === 'theme' && (
            <ThemeTab
              theme={theme}
              onApplyPreset={handleApplyPreset}
              onUpdate={handleThemeUpdate}
            />
          )}
          {activeTab === 'branch' && selectedNode && (
            <BranchTab
              node={selectedNode}
              theme={theme}
              onBranchColorChange={handleBranchColorChange}
            />
          )}
          {activeTab === 'node' && selectedNode && (
            <NodeTab
              node={selectedNode}
              onUpdate={handleNodeDataUpdate}
              onReset={handleResetNodeStyle}
            />
          )}
        </div>
      </aside>
    </>
  );
}

/* ─────────────────────────────────────── */
/* ─── Theme Tab                       ─── */
/* ─────────────────────────────────────── */

function ThemeTab({
  theme,
  onApplyPreset,
  onUpdate,
}: {
  theme: MapTheme;
  onApplyPreset: (id: string) => void;
  onUpdate: (field: keyof MapTheme, value: unknown) => void;
}) {
  return (
    <div className="p-5 space-y-6">
      {/* Presets */}
      <div>
        <SectionLabel>Presets</SectionLabel>
        <div className="grid grid-cols-4 gap-2">
          {PRESET_ORDER.map((id) => {
            const preset = PRESETS[id];
            const isActive = theme.id === id;
            return (
              <button
                key={id}
                onClick={() => onApplyPreset(id)}
                className={`relative rounded-xl p-2 border-2 transition-all duration-200 text-center group ${
                  isActive
                    ? 'border-primary ring-2 ring-primary/20 shadow-md'
                    : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                {/* Mini preview */}
                <div
                  className="w-full aspect-[4/3] rounded-lg mb-1.5 overflow-hidden relative border border-slate-100"
                  style={{ backgroundColor: preset.canvasBg }}
                >
                  {/* Simulated nodes */}
                  <div className="absolute inset-0 flex items-center justify-center gap-0.5 p-1">
                    <div
                      className="w-2.5 h-1.5 rounded-sm"
                      style={{ backgroundColor: preset.coreNodeBorder, opacity: 0.8 }}
                    />
                    <div className="flex flex-col gap-px">
                      {preset.branchPalette.slice(0, 3).map((c, i) => (
                        <div
                          key={i}
                          className="w-3 h-0.5 rounded-full"
                          style={{
                            backgroundColor: preset.colorfulBranches ? c : preset.edgeColor,
                            opacity: 0.7,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <span className="text-[9px] font-bold text-slate-600 group-hover:text-slate-900 transition-colors leading-tight">
                  {preset.name}
                </span>
                {isActive && (
                  <span className="absolute -top-1 -right-1 size-4 bg-primary rounded-full flex items-center justify-center shadow-sm">
                    <span className="material-symbols-outlined text-white text-[10px]">check</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <Divider />

      {/* Typography */}
      <div>
        <SectionLabel>Typography</SectionLabel>
        <div className="flex rounded-lg border border-slate-200 overflow-hidden">
          {FONT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => onUpdate('fontFamily', opt.id)}
              className={`flex-1 flex flex-col items-center gap-0.5 px-2 py-2 text-[9px] font-medium transition-colors ${
                theme.fontFamily === opt.id
                  ? 'bg-primary text-white'
                  : 'bg-white text-slate-500 hover:bg-slate-50'
              }`}
              title={FONT_LABELS[opt.id]}
            >
              <span className="material-symbols-outlined text-[16px]">{opt.icon}</span>
              {FONT_LABELS[opt.id]}
            </button>
          ))}
        </div>
      </div>

      <Divider />

      {/* Edge Styling */}
      <div>
        <SectionLabel>Edge Style</SectionLabel>

        {/* Color */}
        <div className={`mb-3 transition-opacity ${theme.colorfulBranches ? 'opacity-40 pointer-events-none' : ''}`}>
          <SubLabel>Color</SubLabel>
          <div className="flex gap-1.5">
            {['#94a3b8', '#475569', '#000000', '#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#c4b5fd'].map(
              (c) => (
                <button
                  key={c}
                  onClick={() => onUpdate('edgeColor', c)}
                  className={`size-6 rounded-full transition-all ${
                    theme.edgeColor === c ? 'ring-2 ring-offset-1 ring-primary/40 scale-110' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                />
              )
            )}
          </div>
          {theme.colorfulBranches && (
            <p className="text-[10px] text-slate-400 mt-1.5 italic">Colors managed by branches</p>
          )}
        </div>

        {/* Path Style */}
        <div className="mb-3">
          <SubLabel>Path Shape</SubLabel>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden">
            {EDGE_ROUTING_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => onUpdate('edgeRouting', opt.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium transition-colors ${
                  theme.edgeRouting === opt.id
                    ? 'bg-primary text-white'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
                title={opt.label}
              >
                {opt.svg}
                <span className="text-[10px]">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Width */}
        <div className="mb-3">
          <SubLabel>Thickness</SubLabel>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden">
            {EDGE_WIDTH_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => onUpdate('edgeWidth', opt.value)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium transition-colors ${
                  theme.edgeWidth === opt.value
                    ? 'bg-primary text-white'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Style */}
        <div>
          <SubLabel>Line Style</SubLabel>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden">
            {(['solid', 'dashed'] as const).map((style) => (
              <button
                key={style}
                onClick={() => onUpdate('edgeStyle', style)}
                className={`flex-1 px-3 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-2 ${
                  theme.edgeStyle === style
                    ? 'bg-primary text-white'
                    : 'bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                <svg width="24" height="2" className="shrink-0">
                  <line
                    x1="0"
                    y1="1"
                    x2="24"
                    y2="1"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={style === 'dashed' ? '4 3' : undefined}
                  />
                </svg>
                {style.charAt(0).toUpperCase() + style.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Divider />

      {/* Display Toggles */}
      <div>
        <SectionLabel>Display</SectionLabel>
        <div className="space-y-3">
          <ToggleRow
            label="Show Icons"
            checked={theme.showNodeIcons}
            onChange={(v) => onUpdate('showNodeIcons', v)}
          />
          <ToggleRow
            label="Colorful Branches"
            checked={theme.colorfulBranches}
            onChange={(v) => onUpdate('colorfulBranches', v)}
          />
          <ToggleRow
            label="Filled Nodes"
            checked={theme.filledNodes}
            onChange={(v) => onUpdate('filledNodes', v)}
          />
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────── */
/* ─── Branch Tab                      ─── */
/* ─────────────────────────────────────── */

function BranchTab({
  node,
  theme,
  onBranchColorChange,
}: {
  node: Node;
  theme: MapTheme;
  onBranchColorChange: (color: string) => void;
}) {
  const currentBranchColor = (node.data as Record<string, unknown>)?.branchColor as string | undefined;

  return (
    <div className="p-5 space-y-6">
      {/* Current node indicator */}
      <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
        <div
          className="size-3 rounded-full shrink-0"
          style={{ backgroundColor: currentBranchColor || theme.edgeColor }}
        />
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 truncate">
            {String((node.data as Record<string, unknown>)?.label || 'Selected Node')}
          </p>
          <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
            Branch · {node.type}
          </p>
        </div>
      </div>

      {/* Branch Color */}
      <div>
        <SectionLabel>Branch Color</SectionLabel>
        <p className="text-[11px] text-slate-400 mb-3 -mt-1">
          Applies to this node and all its descendants.
        </p>
        <div className="flex flex-wrap gap-2">
          {BRANCH_SWATCH_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => onBranchColorChange(c)}
              className={`size-8 rounded-lg transition-all shadow-sm ${
                currentBranchColor === c
                  ? 'ring-2 ring-offset-2 ring-primary/40 scale-110'
                  : 'hover:scale-105 hover:shadow-md'
              }`}
              style={{ backgroundColor: c }}
              title={c}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────── */
/* ─── Node Tab                        ─── */
/* ─────────────────────────────────────── */

function NodeTab({
  node,
  onUpdate,
  onReset,
}: {
  node: Node;
  onUpdate: (key: string, value: string) => void;
  onReset: () => void;
}) {
  const nodeData = node.data as Record<string, unknown>;
  const nodeType = node.type || 'sub';
  const showIconControls = nodeType !== 'leaf';

  return (
    <div className="p-5 space-y-6">
      {/* Current node indicator */}
      <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
        <span className="material-symbols-outlined text-slate-400 text-[18px]">
          {nodeType === 'core' ? 'hub' : nodeType === 'sub' ? 'category' : 'circle'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-900 truncate">
            {String(nodeData?.label || 'Selected Node')}
          </p>
          <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
            {nodeType} node
          </p>
        </div>
        <button
          onClick={onReset}
          className="text-[10px] text-slate-400 hover:text-primary font-bold uppercase tracking-wider transition-colors flex items-center gap-1"
          title="Reset to theme defaults"
        >
          <span className="material-symbols-outlined text-[12px]">restart_alt</span>
          Reset
        </button>
      </div>

      {/* Background */}
      <div>
        <SectionLabel>Background</SectionLabel>
        <div className="flex gap-1.5 flex-wrap">
          {BG_COLOR_OPTIONS.map((c) => (
            <button
              key={c.value}
              onClick={() => onUpdate('bgColor', c.value)}
              className={`size-7 rounded-full ${c.preview} hover:ring-2 hover:ring-offset-1 hover:ring-primary/40 transition-all ${
                nodeData?.bgColor === c.value ? 'ring-2 ring-offset-1 ring-primary/40' : ''
              }`}
              title={c.label}
            />
          ))}
        </div>
      </div>

      <Divider />

      {/* Text Color */}
      <div>
        <SectionLabel>Text Color</SectionLabel>
        <div className="flex gap-1.5">
          {TEXT_COLOR_OPTIONS.map((c) => (
            <button
              key={c.value}
              onClick={() => onUpdate('textColor', c.value)}
              className={`size-7 rounded-full ${c.bg} hover:ring-2 hover:ring-offset-1 hover:ring-primary/40 transition-all ${
                nodeData?.textColor === c.value ? 'ring-2 ring-offset-1 ring-primary/40' : ''
              }`}
              title={c.label}
            />
          ))}
        </div>
      </div>

      {/* Icon controls (core + sub only) */}
      {showIconControls && (
        <>
          <Divider />

          {/* Accent / Icon Color */}
          <div>
            <SectionLabel>Accent Color</SectionLabel>
            <div className="flex gap-1.5">
              {ICON_COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => onUpdate('iconColor', c.value)}
                  className={`size-7 rounded-full ${c.bg} hover:ring-2 hover:ring-offset-1 hover:ring-primary/40 transition-all ${
                    nodeData?.iconColor === c.value ? 'ring-2 ring-offset-1 ring-primary/40' : ''
                  }`}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <Divider />

          {/* Icon */}
          <div>
            <SectionLabel>Icon</SectionLabel>
            <div className="grid grid-cols-8 gap-0.5">
              {ICON_OPTIONS.map((icon) => (
                <button
                  key={icon}
                  onClick={() => onUpdate('icon', icon)}
                  className={`size-8 rounded-lg flex items-center justify-center transition-colors ${
                    nodeData?.icon === icon
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-slate-100 text-slate-500'
                  }`}
                  title={icon}
                >
                  <span className="material-symbols-outlined text-[16px]">{icon}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ─────────────────────────────────────── */
/* ─── Shared UI pieces                ─── */
/* ─────────────────────────────────────── */

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase text-slate-400 mb-2.5 tracking-[0.08em]">
      {children}
    </p>
  );
}

function SubLabel({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-semibold text-slate-400 mb-1.5">{children}</p>;
}

function Divider() {
  return <div className="h-px bg-slate-100" />;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between cursor-pointer group">
      <span className="text-sm font-medium text-slate-700 group-hover:text-slate-900 transition-colors">
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-primary' : 'bg-slate-200'
        }`}
      >
        <span
          className={`inline-block size-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </label>
  );
}

/* ─────────────────────────────────────── */
/* ─── Helper functions                ─── */
/* ─────────────────────────────────────── */

function getDescendantIds(nodeId: string, edges: Edge[]): string[] {
  const descendants: string[] = [];
  const queue = [nodeId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    edges.forEach((e) => {
      if (e.source === current && !descendants.includes(e.target)) {
        descendants.push(e.target);
        queue.push(e.target);
      }
    });
  }
  return descendants;
}

/** Re-apply branch colors to nodes and edges using BFS from root. */
function reapplyBranchColors(
  nodes: Node[],
  edges: Edge[],
  palette: string[],
  setNodes: (updater: (nds: Node[]) => Node[]) => void,
  setEdges: (updater: (eds: Edge[]) => Edge[]) => void
) {
  // Build adjacency
  const childrenOf = new Map<string, string[]>();
  const edgeMap = new Map<string, Edge[]>();
  for (const edge of edges) {
    if (!childrenOf.has(edge.source)) childrenOf.set(edge.source, []);
    childrenOf.get(edge.source)!.push(edge.target);
    if (!edgeMap.has(edge.source)) edgeMap.set(edge.source, []);
    edgeMap.get(edge.source)!.push(edge);
  }

  // Find root
  const targetsSet = new Set(edges.map((e) => e.target));
  const rootNode = nodes.find((n) => !targetsSet.has(n.id));
  if (!rootNode) return;

  const depth1Ids = childrenOf.get(rootNode.id) || [];
  if (!depth1Ids.length) return;

  const nodeMap = new Map<string, Node>();
  for (const node of nodes) nodeMap.set(node.id, node);

  // Assign colors via BFS
  const colorAssignment = new Map<string, string>();
  const edgeColorAssignment = new Map<string, string>(); // edgeId → color

  depth1Ids.forEach((d1Id, index) => {
    const color = palette[index % palette.length];
    const queue = [d1Id];
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      colorAssignment.set(currentId, color);
      const outEdges = edgeMap.get(currentId) || [];
      for (const edge of outEdges) {
        edgeColorAssignment.set(edge.id, color);
        queue.push(edge.target);
      }
    }
    // Color edge from root to this depth-1 node
    const rootEdges = edgeMap.get(rootNode.id) || [];
    for (const edge of rootEdges) {
      if (edge.target === d1Id) {
        edgeColorAssignment.set(edge.id, color);
      }
    }
  });

  setNodes((nds) =>
    nds.map((n) => {
      const c = colorAssignment.get(n.id);
      if (c) return { ...n, data: { ...n.data, branchColor: c } };
      return n;
    })
  );

  setEdges((eds) =>
    eds.map((e) => {
      const c = edgeColorAssignment.get(e.id);
      if (c) return { ...e, style: { ...(e.style || {}), stroke: c, strokeWidth: 2 } };
      return e;
    })
  );
}

/** Apply theme edge defaults to all edges, respecting branch colors. */
function applyThemeToEdges(
  edges: Edge[],
  nodes: Node[],
  theme: MapTheme,
  setEdges: (updater: (eds: Edge[]) => Edge[]) => void
) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  setEdges((eds) =>
    eds.map((e) => {
      const targetNode = nodeMap.get(e.target);
      const branchColor = (targetNode?.data as Record<string, unknown>)?.branchColor as string | undefined;

      const style = buildEdgeStyle(theme, branchColor);
      return {
        ...e,
        style: { ...(e.style || {}), ...style },
      };
    })
  );
}
