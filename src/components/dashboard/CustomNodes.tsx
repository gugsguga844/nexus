'use client';

import { memo, useState, useCallback, useRef, useEffect } from 'react';
import { Handle, Position, type NodeProps, useReactFlow, useEdges } from '@xyflow/react';
import { useMapTheme } from '@/lib/display-settings-context';
import type { NodeShape } from '@/lib/map-theme';
import { useTranslation } from '@/lib/i18n';

/* ─── Utility: strip bullet markers ─── */

function stripBullets(text: string): string {
  return text.replace(/^[\s]*[•\-\*▸▹►◦‣⁃]\s*/gm, '').trim();
}

function getShapeClass(shape: NodeShape, roundedClass: string) {
  if (shape === 'rounded') return roundedClass;
  return 'rounded-none';
}

/* ─── Inline Editable Text ─── */

interface EditableTextProps {
  value: string;
  placeholder?: string;
  className?: string;
  hideWhenEmptyOnExport?: boolean;
  onCommit: (newValue: string) => void;
}

function EditableText({ value, placeholder, className, hideWhenEmptyOnExport, onCommit }: EditableTextProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  const commit = useCallback(() => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) {
      onCommit(trimmed);
    } else {
      setDraft(value);
    }
  }, [draft, value, onCommit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      }
      if (e.key === 'Escape') {
        setDraft(value);
        setEditing(false);
      }
      e.stopPropagation();
    },
    [commit, value]
  );

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        className={`${className} !bg-white/80 border border-primary/30 rounded-md px-1.5 py-0.5 outline-none focus:ring-2 focus:ring-primary/40 w-full backdrop-blur-sm`}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      />
    );
  }

  return (
    <span
      data-export-hide={hideWhenEmptyOnExport && !stripBullets(value) ? 'true' : undefined}
      className={`${className} cursor-text hover:bg-black/[0.03] rounded-md px-0.5 transition-colors duration-200`}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setEditing(true);
      }}
      title={t('nodes.doubleClickToEdit')}
    >
      {stripBullets(value) ? (
        stripBullets(value)
      ) : placeholder ? (
        <span data-export-hide="true">{placeholder}</span>
      ) : (
        '—'
      )}
    </span>
  );
}

/* ─── Helper: update node data via React Flow ─── */

function useUpdateNodeData(nodeId: string) {
  const { setNodes } = useReactFlow();
  return useCallback(
    (key: string, value: string | boolean | number | undefined) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, [key]: value } } : n
        )
      );
    },
    [nodeId, setNodes]
  );
}

function SourceAnchorChip({ value }: { value?: unknown }) {
  if (typeof value !== 'string' || !value.trim()) return null;

  return (
    <div className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/80 px-2 py-1 text-[10px] font-semibold text-blue-600">
      <span className="material-symbols-outlined text-[13px]">link</span>
      <span className="truncate">{value.trim()}</span>
    </div>
  );
}

/* ─── Collapse Toggle Button ─── */

interface CollapseToggleProps {
  nodeId: string;
  collapsed: boolean;
  side?: 'left' | 'right';
}

function CollapseToggle({ nodeId, collapsed, side = 'right' }: CollapseToggleProps) {
  const { t } = useTranslation();
  const { setNodes, setEdges, getNodes, getEdges } = useReactFlow();

  const animateDurationMs = 180;

  const getDescendantIds = useCallback(
    (parentId: string): string[] => {
      const edges = getEdges();
      const childIds = edges.filter((e) => e.source === parentId).map((e) => e.target);
      const allDescendants: string[] = [...childIds];
      childIds.forEach((childId) => {
        allDescendants.push(...getDescendantIds(childId));
      });
      return allDescendants;
    },
    [getEdges]
  );

  const toggle = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const newCollapsed = !collapsed;
      const descendantIds = getDescendantIds(nodeId);

      // Collapse: animate out, then hide
      if (newCollapsed) {
        setNodes((nds) =>
          nds.map((n) => {
            if (n.id === nodeId) {
              return { ...n, data: { ...n.data, collapsed: true } };
            }
            if (descendantIds.includes(n.id)) {
              return { ...n, data: { ...n.data, __anim: 'out' } };
            }
            return n;
          })
        );

        setEdges((eds) =>
          eds.map((edge) => {
            const affects = descendantIds.includes(edge.target) || descendantIds.includes(edge.source) || (edge.source === nodeId && descendantIds.includes(edge.target));
            if (!affects) return edge;
            return {
              ...edge,
              style: { ...(edge.style || {}), opacity: 0, transition: `opacity ${animateDurationMs}ms` },
            };
          })
        );

        window.setTimeout(() => {
          setNodes((nds) =>
            nds.map((n) => {
              if (descendantIds.includes(n.id)) {
                const { __anim, ...rest } = (n.data as any) || {};
                return { ...n, hidden: true, data: rest };
              }
              return n;
            })
          );

          setEdges((eds) =>
            eds.map((edge) => {
              const affects = descendantIds.includes(edge.target) || descendantIds.includes(edge.source) || (edge.source === nodeId && descendantIds.includes(edge.target));
              if (!affects) return edge;
              return { ...edge, hidden: true };
            })
          );
        }, animateDurationMs);

        return;
      }

      // Expand: unhide first, animate in
      setNodes((nds) =>
        nds.map((n) => {
          if (n.id === nodeId) {
            return { ...n, data: { ...n.data, collapsed: false } };
          }
          if (descendantIds.includes(n.id)) {
            return { ...n, hidden: false, data: { ...n.data, __anim: 'in' } };
          }
          return n;
        })
      );

      setEdges((eds) =>
        eds.map((edge) => {
          const affects = descendantIds.includes(edge.target) || descendantIds.includes(edge.source) || (edge.source === nodeId && descendantIds.includes(edge.target));
          if (!affects) return edge;
          return {
            ...edge,
            hidden: false,
            style: { ...(edge.style || {}), opacity: 0, transition: `opacity ${animateDurationMs}ms` },
          };
        })
      );

      requestAnimationFrame(() => {
        setNodes((nds) =>
          nds.map((n) => {
            if (!descendantIds.includes(n.id)) return n;
            if ((n.data as any)?.__anim !== 'in') return n;
            const { __anim, ...rest } = (n.data as any) || {};
            return { ...n, data: rest };
          })
        );
        setEdges((eds) =>
          eds.map((edge) => {
            const affects = descendantIds.includes(edge.target) || descendantIds.includes(edge.source) || (edge.source === nodeId && descendantIds.includes(edge.target));
            if (!affects) return edge;
            return {
              ...edge,
              style: { ...(edge.style || {}), opacity: 1, transition: `opacity ${animateDurationMs}ms` },
            };
          })
        );
      });
    },
    [nodeId, collapsed, getDescendantIds, setNodes, setEdges, animateDurationMs]
  );

  return (
    <button
      data-export-hide="true"
      onClick={toggle}
      onMouseDown={(e) => e.stopPropagation()}
      className={`absolute ${side === 'left' ? '-left-3' : '-right-3'} top-1/2 -translate-y-1/2 z-10 size-6 rounded-full bg-white border-2 border-slate-200 shadow-md flex items-center justify-center text-slate-500 hover:border-primary hover:text-primary hover:shadow-lg transition-all duration-200 hover:scale-110`}
      title={collapsed ? t('nodes.expandBranch') : t('nodes.collapseBranch')}
    >
      <span className="material-symbols-outlined text-[14px] font-bold">
        {collapsed ? 'add' : 'remove'}
      </span>
    </button>
  );
}

/* ─── Check if node has children ─── */

function useHasChildren(nodeId: string) {
  const edges = useEdges();
  return edges.some((e) => e.source === nodeId && !e.hidden);
}

function useHasAnyChildren(nodeId: string) {
  const edges = useEdges();
  return edges.some((e) => e.source === nodeId);
}

/* ─── Core Node ─── */

interface CoreNodeData {
  label: string;
  subtitle?: string;
  icon?: string;
  bgColor?: string;
  textColor?: string;
  collapsed?: boolean;
  aiLoading?: boolean;
  subtitleLoading?: boolean;
  [key: string]: unknown;
}

export const CoreNode = memo(function CoreNode({ id, data, selected }: NodeProps) {
  const d = data as CoreNodeData;
  const { t } = useTranslation();
  const { theme, showNodeIcons } = useMapTheme();
  const update = useUpdateNodeData(id);
  const hasChildren = useHasAnyChildren(id);
  const hasSubtitle = !!stripBullets(d.subtitle || '');
  const shape = theme.nodeShape;
  const bgClass = d.bgColor || theme.coreNodeFill;
  const textClass = d.textColor || theme.coreNodeText;
  const anim = (d as any)?.__anim as 'in' | 'out' | undefined;

  return (
    <div className={`relative group transition-all duration-200 ${anim === 'out' ? 'opacity-0 scale-95 pointer-events-none' : anim === 'in' ? 'opacity-0 scale-95' : ''}`}>
      {/* Collapse toggle */}
      {hasChildren && <CollapseToggle nodeId={id} collapsed={!!d.collapsed} side="right" />}

      <div
        className={`w-72 ${shape !== 'underline' ? bgClass : ''} ${shape === 'underline' ? 'border-b-[3px] border-x-0 border-t-0 px-2 py-3 shadow-none hover:shadow-none' : `${getShapeClass(shape, 'rounded-2xl')} border-2 p-5`} flex items-center transition-all duration-300 ${d.aiLoading
          ? 'border-violet-400 ring-4 ring-violet-400/20 animate-pulse shadow-xl shadow-violet-200/40'
          : selected
            ? 'border-primary ring-4 ring-primary/15 shadow-xl shadow-primary/10'
            : 'shadow-lg shadow-slate-200/60 hover:shadow-xl hover:shadow-slate-300/50'
          } ${showNodeIcons ? 'gap-4' : 'justify-center'}`}
        style={{
          ...(shape === 'underline'
            ? (!d.aiLoading && !selected
              ? { backgroundColor: 'transparent', borderColor: 'transparent', borderBottomColor: theme.coreNodeBorder }
              : { backgroundColor: 'transparent' })
            : (!d.aiLoading && !selected ? { borderColor: theme.coreNodeBorder } : {})),
        }}
      >
        <Handle id="target-top" type="target" position={Position.Top} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="source-top" type="source" position={Position.Top} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="target-left" type="target" position={Position.Left} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm" />
        <Handle id="source-left" type="source" position={Position.Left} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />

        {/* Icon badge */}
        {showNodeIcons && (
          <div className="size-12 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center text-primary shrink-0 shadow-inner">
            <span className="material-symbols-outlined text-[26px]">{d.icon || 'rocket_launch'}</span>
          </div>
        )}

        <div
          data-node-text-stack="true"
          data-has-subtitle={hasSubtitle ? 'true' : 'false'}
          className={`min-w-0 ${showNodeIcons ? 'flex-1' : 'text-center'}`}
        >
          <EditableText
            value={d.label}
            className={`font-bold ${textClass} text-[15px] leading-tight block`}
            onCommit={(v) => update('label', v)}
          />
          {d.subtitleLoading ? (
            <div className="h-3 w-24 bg-slate-200 rounded-full mt-1.5 animate-pulse" />
          ) : hasSubtitle ? (
            <EditableText
              value={d.subtitle || ''}
              placeholder={t('nodes.addSubtitle')}
              className="text-xs text-slate-400 block mt-1 leading-relaxed"
              hideWhenEmptyOnExport
              onCommit={(v) => update('subtitle', v)}
            />
          ) : selected ? (
            <EditableText
              value=""
              placeholder={t('nodes.addDetails')}
              className="text-xs text-slate-400/80 block mt-1 leading-relaxed"
              hideWhenEmptyOnExport
              onCommit={(v) => update('subtitle', v)}
            />
          ) : null}
          <SourceAnchorChip value={d.sourceAnchor} />
        </div>

        <Handle id="source-right" type="source" position={Position.Right} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm" />
        <Handle id="target-right" type="target" position={Position.Right} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="source-bottom" type="source" position={Position.Bottom} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="target-bottom" type="target" position={Position.Bottom} className="!bg-primary !w-3 !h-3 !border-2 !border-white !shadow-sm !opacity-0" />
      </div>
    </div>
  );
});

/* ─── Sub Node ─── */

interface SubNodeData {
  label: string;
  subtitle?: string;
  icon?: string;
  iconColor?: string;
  bgColor?: string;
  textColor?: string;
  collapsed?: boolean;
  aiLoading?: boolean;
  subtitleLoading?: boolean;
  branchColor?: string;
  [key: string]: unknown;
}

export const SubNode = memo(function SubNode({ id, data, selected }: NodeProps) {
  const d = data as SubNodeData;
  const { t } = useTranslation();
  const { theme, showNodeIcons, filledNodes } = useMapTheme();
  const update = useUpdateNodeData(id);
  const hasChildren = useHasAnyChildren(id);
  const hasSubtitle = !!stripBullets(d.subtitle || '');
  const shape = theme.nodeShape;
  const bgClass = d.bgColor || theme.nodeFill;
  const textClass = d.textColor || theme.nodeText;
  const iconColor = d.iconColor || 'text-purple-500';
  const anim = (d as any)?.__anim as 'in' | 'out' | undefined;
  const branch = d.branchColor; // hex color or undefined
  const fillColor = branch || theme.nodeBorder; // fallback tint for filled mode
  const isFilled = filledNodes;

  const { getNodes } = useReactFlow();
  const coreX = getNodes().find((n) => n.type === 'core')?.position?.x;
  const toggleSide: 'left' | 'right' = typeof coreX === 'number' && (getNodes().find((n) => n.id === id)?.position?.x ?? 0) < coreX ? 'left' : 'right';

  // Fallback accent border for when no branchColor is set
  const accentBorderClass = !branch
    ? (iconColor.includes('purple') ? 'border-l-purple-400'
      : iconColor.includes('orange') ? 'border-l-orange-400'
        : iconColor.includes('emerald') ? 'border-l-emerald-400'
          : iconColor.includes('blue') ? 'border-l-blue-400'
            : iconColor.includes('rose') ? 'border-l-rose-400'
              : iconColor.includes('amber') ? 'border-l-amber-400'
                : 'border-l-primary')
    : ''; // when branchColor is set, inline style is used

  return (
    <div className={`relative group transition-all duration-200 ${anim === 'out' ? 'opacity-0 scale-95 pointer-events-none' : anim === 'in' ? 'opacity-0 scale-95' : ''}`}>
      {hasChildren && <CollapseToggle nodeId={id} collapsed={!!d.collapsed} side={toggleSide} />}

      <div
        className={`w-60 ${shape === 'underline' ? 'rounded-none border-b-[3px] border-x-0 border-t-0 px-1 py-2.5 shadow-none hover:shadow-none' : `${getShapeClass(shape, 'rounded-xl')} border border-l-[3px] ${accentBorderClass} p-3.5`} transition-all duration-300 ${shape !== 'underline' && !isFilled ? bgClass : ''} ${d.aiLoading
          ? 'border-violet-400 ring-4 ring-violet-400/20 animate-pulse shadow-lg shadow-violet-200/40'
          : selected
            ? 'border-primary ring-4 ring-primary/10 shadow-lg shadow-primary/5'
            : 'shadow-md shadow-slate-200/50 hover:shadow-lg hover:shadow-slate-300/40'
          }`}
        style={{
          ...(shape === 'underline'
            ? {
                backgroundColor: 'transparent',
                borderColor: 'transparent',
                borderBottomColor: branch || theme.nodeBorder,
              }
            : {
                ...(branch ? { borderLeftColor: branch } : {}),
                ...(isFilled ? { backgroundColor: fillColor + '1A' } : {}),
                ...(!d.aiLoading && !selected && !branch ? { borderColor: theme.nodeBorder } : {}),
              }),
        }}
      >
        <Handle id="target-top" type="target" position={Position.Top} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="source-top" type="source" position={Position.Top} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="target-left" type="target" position={Position.Left} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm" />
        <Handle id="source-left" type="source" position={Position.Left} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />

        <div
          data-node-row="true"
          data-has-subtitle={hasSubtitle ? 'true' : 'false'}
          className={`flex items-start ${showNodeIcons ? 'gap-2.5' : 'gap-0'}`}
        >
          {/* Icon with soft background */}
          {showNodeIcons && (
            <div
              className={`size-8 rounded-lg flex items-center justify-center shrink-0 ${!branch ? iconColor.replace('text-', 'bg-').replace('500', '50') : ''}`}
              style={branch ? { backgroundColor: branch + '1A' } : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${!branch ? iconColor : ''}`}
                style={branch ? { color: branch } : undefined}
              >
                {d.icon || 'category'}
              </span>
            </div>
          )}

          <div
            data-node-text-stack="true"
            data-has-subtitle={hasSubtitle ? 'true' : 'false'}
            className={`min-w-0 ${showNodeIcons ? 'flex-1' : 'w-full'}`}
          >
            <EditableText
              value={d.label}
              className={`font-semibold ${textClass} text-sm leading-tight block`}
              onCommit={(v) => update('label', v)}
            />
            {d.subtitleLoading ? (
              <div className="h-2.5 w-20 bg-slate-200 rounded-full mt-1.5 animate-pulse" />
            ) : hasSubtitle ? (
              <EditableText
                value={d.subtitle || ''}
                placeholder={t('nodes.addDetails')}
                className="text-[11px] text-slate-400 block mt-1 leading-relaxed"
                hideWhenEmptyOnExport
                onCommit={(v) => update('subtitle', v)}
              />
            ) : selected ? (
              <EditableText
                value=""
                placeholder={t('nodes.addDetails')}
                className="text-[11px] text-slate-400/80 block mt-1 leading-relaxed"
                hideWhenEmptyOnExport
                onCommit={(v) => update('subtitle', v)}
              />
            ) : null}
            <SourceAnchorChip value={d.sourceAnchor} />
          </div>
        </div>

        <Handle id="source-right" type="source" position={Position.Right} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm" />
        <Handle id="target-right" type="target" position={Position.Right} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="source-bottom" type="source" position={Position.Bottom} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />
        <Handle id="target-bottom" type="target" position={Position.Bottom} className="!bg-slate-400 !w-2.5 !h-2.5 !border-2 !border-white !shadow-sm !opacity-0" />
      </div>
    </div>
  );
});

/* ─── Leaf Node ─── */

interface LeafNodeData {
  label: string;
  bgColor?: string;
  textColor?: string;
  branchColor?: string;
  [key: string]: unknown;
}

export const LeafNode = memo(function LeafNode({ id, data, selected }: NodeProps) {
  const d = data as LeafNodeData;
  const { theme, filledNodes } = useMapTheme();
  const update = useUpdateNodeData(id);
  const shape = theme.nodeShape;
  const bgClass = d.bgColor || theme.nodeFill;
  const textClass = d.textColor || (theme.nodeText === 'text-slate-800' ? 'text-slate-600' : theme.nodeText);
  const anim = (d as any)?.__anim as 'in' | 'out' | undefined;
  const branch = d.branchColor;
  const fillColor = branch || theme.nodeBorder;
  const isFilled = filledNodes;

  return (
    <div className={`relative transition-all duration-200 ${anim === 'out' ? 'opacity-0 scale-95 pointer-events-none' : anim === 'in' ? 'opacity-0 scale-95' : ''}`}>
      <div
        className={`${shape === 'underline' ? 'rounded-none border-b-[3px] border-x-0 border-t-0 px-1 py-2 shadow-none hover:shadow-none' : `${getShapeClass(shape, 'rounded-xl')} border px-4 py-2.5`} transition-all duration-300 text-xs font-medium ${shape !== 'underline' && !isFilled ? bgClass : ''} ${selected
          ? 'border-primary ring-4 ring-primary/10 shadow-md shadow-primary/5'
          : 'shadow-sm shadow-slate-100/80 hover:shadow-md'
          }`}
        style={{
          ...(shape === 'underline'
            ? { backgroundColor: 'transparent', borderColor: 'transparent', borderBottomColor: branch || theme.nodeBorder }
            : {
                ...(isFilled ? { backgroundColor: fillColor + '15' } : {}),
                ...(!selected ? { borderColor: theme.nodeBorder } : {}),
              }),
        }}
      >
        <Handle id="target-top" type="target" position={Position.Top} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="source-top" type="source" position={Position.Top} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="target-left" type="target" position={Position.Left} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="source-left" type="source" position={Position.Left} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />

        <div className="flex items-center gap-2">
          {theme.showLeafDots && (
            <div
              className="size-1.5 rounded-full shrink-0"
              style={{ backgroundColor: (d as LeafNodeData).branchColor || '#cbd5e1' }}
            />
          )}
          <EditableText
            value={d.label}
            className={`text-xs font-medium ${textClass} inline leading-relaxed`}
            onCommit={(v) => update('label', v)}
          />
        </div>
        <SourceAnchorChip value={d.sourceAnchor} />

        <Handle id="source-right" type="source" position={Position.Right} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="target-right" type="target" position={Position.Right} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="source-bottom" type="source" position={Position.Bottom} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="target-bottom" type="target" position={Position.Bottom} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
      </div>
    </div>
  );
});

/* ─── Sticky Note ─── */

const STICKY_COLORS = [
  '#fff3a3', // Yellow
  '#c9f0a4', // Green
  '#aecbfa', // Blue
  '#f6abb6', // Pink
  '#ffc470', // Orange
  '#d7aefb', // Purple
  '#e8eaed', // Gray
];

const STICKY_FONT_SIZES = {
  sm: 'text-sm leading-6',
  md: 'text-base leading-7',
  lg: 'text-lg leading-8',
} as const;

type StickyFontSize = keyof typeof STICKY_FONT_SIZES;
type StickyResizeDirection = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const STICKY_RESIZE_HANDLES: Array<{ direction: StickyResizeDirection; className: string }> = [
  { direction: 'nw', className: '-left-2 -top-2 size-3 cursor-nwse-resize rounded-full' },
  { direction: 'n', className: 'left-1/2 -top-2 h-3 w-7 -translate-x-1/2 cursor-ns-resize rounded-full' },
  { direction: 'ne', className: '-right-2 -top-2 size-3 cursor-nesw-resize rounded-full' },
  { direction: 'e', className: '-right-2 top-1/2 h-7 w-3 -translate-y-1/2 cursor-ew-resize rounded-full' },
  { direction: 'se', className: '-bottom-2 -right-2 size-3 cursor-nwse-resize rounded-full' },
  { direction: 's', className: '-bottom-2 left-1/2 h-3 w-7 -translate-x-1/2 cursor-ns-resize rounded-full' },
  { direction: 'sw', className: '-bottom-2 -left-2 size-3 cursor-nesw-resize rounded-full' },
  { direction: 'w', className: '-left-2 top-1/2 h-7 w-3 -translate-y-1/2 cursor-ew-resize rounded-full' },
];

interface StickyNoteData {
  body?: string;
  bodyHtml?: string;
  color?: string;
  fontSize?: StickyFontSize;
  textAlign?: 'left' | 'center';
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export const StickyNoteNode = memo(function StickyNoteNode({ id, data, selected }: NodeProps) {
  const d = data as StickyNoteData;
  const { t } = useTranslation();
  const update = useUpdateNodeData(id);
  const noteRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const resizeStateRef = useRef<{
    pointerId: number;
    direction: string;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
  } | null>(null);
  const bg = d.color || '#fff3a3';
  const fontSize: StickyFontSize = d.fontSize || 'md';
  const textAlign = d.textAlign || 'left';

  useEffect(() => {
    if (!editorRef.current) return;
    const nextHtml = d.bodyHtml || d.body || '';
    if (editorRef.current.innerHTML !== nextHtml) {
      editorRef.current.innerHTML = nextHtml;
    }
  }, [d.body, d.bodyHtml]);

  const saveBody = useCallback(() => {
    update('bodyHtml', editorRef.current?.innerHTML || '');
  }, [update]);

  const format = useCallback((command: 'bold' | 'italic' | 'insertUnorderedList') => {
    document.execCommand(command);
    editorRef.current?.focus();
    saveBody();
  }, [saveBody]);

  const startResize = useCallback((event: React.PointerEvent, direction: StickyResizeDirection) => {
    event.preventDefault();
    event.stopPropagation();
    const el = noteRef.current;
    if (!el) return;

    resizeStateRef.current = {
      pointerId: event.pointerId,
      direction,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: el.offsetWidth,
      startHeight: el.offsetHeight,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const moveResize = useCallback((event: React.PointerEvent) => {
    const state = resizeStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    const nextWidth = state.direction.includes('e')
      ? state.startWidth + dx
      : state.direction.includes('w')
        ? state.startWidth - dx
        : state.startWidth;
    const nextHeight = state.direction.includes('s')
      ? state.startHeight + dy
      : state.direction.includes('n')
        ? state.startHeight - dy
        : state.startHeight;

    update('width', Math.max(160, Math.round(nextWidth)));
    update('height', Math.max(120, Math.round(nextHeight)));
  }, [update]);

  const endResize = useCallback((event: React.PointerEvent) => {
    if (resizeStateRef.current?.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    resizeStateRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  return (
    <div className="relative group">
      {/* ── Floating Toolbar (Miro-style) — only when selected ── */}
      {selected && (
        <div
          data-export-hide="true"
          className="nodrag absolute -top-[52px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-0.5 rounded-xl border border-slate-200/80 bg-white px-2 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95 duration-150"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Color palette */}
          <div className="flex items-center gap-1 px-0.5">
            {STICKY_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => update('color', color)}
                className={`size-[18px] rounded-full border-2 transition-all hover:scale-125 ${
                  bg === color ? 'border-slate-600 scale-110 ring-1 ring-slate-400/30' : 'border-transparent shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>

          <div className="mx-1.5 h-5 w-px bg-slate-200" />

          {/* Text formatting */}
          <button type="button" onClick={() => format('bold')} className="rounded-lg px-2 py-1 text-xs font-black text-slate-600 hover:bg-slate-100 transition-colors" title="Bold">
            B
          </button>
          <button type="button" onClick={() => format('italic')} className="rounded-lg px-2 py-1 text-xs italic text-slate-600 hover:bg-slate-100 transition-colors" title="Italic">
            I
          </button>
          <button type="button" onClick={() => format('insertUnorderedList')} className="rounded-lg p-1 text-slate-600 hover:bg-slate-100 transition-colors" title="Bullet list">
            <span className="material-symbols-outlined text-[16px]">format_list_bulleted</span>
          </button>

          <div className="mx-1.5 h-5 w-px bg-slate-200" />

          {/* Text alignment */}
          <button
            type="button"
            onClick={() => update('textAlign', textAlign === 'center' ? 'left' : 'center')}
            className={`rounded-lg p-1 text-slate-600 hover:bg-slate-100 transition-colors ${textAlign === 'center' ? 'bg-slate-100' : ''}`}
            title={textAlign === 'center' ? 'Align left' : 'Align center'}
          >
            <span className="material-symbols-outlined text-[16px]">
              {textAlign === 'center' ? 'format_align_center' : 'format_align_left'}
            </span>
          </button>

          <div className="mx-1.5 h-5 w-px bg-slate-200" />

          {/* Font size */}
          {(['sm', 'md', 'lg'] as const).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => update('fontSize', size)}
              className={`rounded-lg px-1.5 py-1 text-slate-600 hover:bg-slate-100 transition-colors ${
                fontSize === size ? 'bg-slate-100 font-bold' : ''
              }`}
              style={{ fontSize: size === 'sm' ? 10 : size === 'md' ? 12 : 15, lineHeight: 1 }}
              title={`Size ${size.toUpperCase()}`}
            >
              A
            </button>
          ))}
        </div>
      )}

      {/* ── Note Card ── */}
      <div
        ref={noteRef}
        className={`nowheel min-h-[120px] min-w-[160px] overflow-hidden rounded-[2px] px-5 py-4 transition-shadow ${
          selected
            ? 'outline outline-2 outline-blue-500 shadow-[0_10px_18px_rgba(15,23,42,0.14)]'
            : 'shadow-[0_8px_14px_rgba(15,23,42,0.13)] hover:shadow-[0_10px_18px_rgba(15,23,42,0.16)]'
        }`}
        style={{
          background: bg,
          width: d.width || 240,
          height: d.height || 200,
          borderWidth: 1,
          borderColor: `color-mix(in srgb, ${bg} 70%, #000)`,
          textAlign,
        }}
      >
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          className={`nodrag nowheel h-full overflow-auto outline-none text-slate-950/85 empty:before:content-[attr(data-placeholder)] empty:before:text-slate-900/25 [&_ul]:list-disc [&_ul]:pl-5 ${STICKY_FONT_SIZES[fontSize]}`}
          data-placeholder={t('dashboard.stickyNote.defaultBody')}
          onBlur={saveBody}
          onInput={saveBody}
          onKeyDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
        />
      </div>

      {selected && (
        <>
          {STICKY_RESIZE_HANDLES.map(({ direction, className }) => (
            <button
              key={direction}
              type="button"
              aria-label={`Resize ${direction}`}
              className={`nodrag nopan absolute z-20 bg-white shadow-[0_1px_4px_rgba(15,23,42,0.24)] ring-1 ring-slate-300 ${className}`}
              onPointerDown={(event) => startResize(event, direction)}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={endResize}
            />
          ))}
        </>
      )}
    </div>
  );
});

/* ─── Frame / Group ─── */

interface FrameNodeData {
  label?: string;
  width?: number;
  height?: number;
  [key: string]: unknown;
}

export const FrameNode = memo(function FrameNode({ id, data, selected }: NodeProps) {
  const d = data as FrameNodeData;
  const { t } = useTranslation();
  const update = useUpdateNodeData(id);

  return (
    <div
      className={`rounded-[28px] border-2 border-dashed bg-white/[0.035] px-5 py-4 backdrop-blur-[1px] transition-colors ${
        selected ? 'border-orange-400/80 ring-4 ring-orange-300/20' : 'border-slate-300/60'
      }`}
      style={{
        width: d.width || 520,
        height: d.height || 320,
      }}
    >
      <div className="inline-flex rounded-full border border-white/70 bg-white/80 px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-500 shadow-sm">
        <EditableText
          value={d.label || ''}
          placeholder={t('dashboard.frames.defaultLabel')}
          className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500"
          onCommit={(v) => update('label', v)}
        />
      </div>
    </div>
  );
});

/* ─── Export node types map ─── */

export const nodeTypes = {
  core: CoreNode,
  sub: SubNode,
  leaf: LeafNode,
  sticky: StickyNoteNode,
  frame: FrameNode,
};
