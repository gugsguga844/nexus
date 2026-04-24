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
    (key: string, value: string | boolean) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: { ...n.data, [key]: value } } : n
        )
      );
    },
    [nodeId, setNodes]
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

        {/* Subtle dot indicator */}
        <div className="flex items-center gap-2">
          <div
            className="size-1.5 rounded-full shrink-0"
            style={{ backgroundColor: (d as LeafNodeData).branchColor || '#cbd5e1' }}
          />
          <EditableText
            value={d.label}
            className={`text-xs font-medium ${textClass} inline leading-relaxed`}
            onCommit={(v) => update('label', v)}
          />
        </div>

        <Handle id="source-right" type="source" position={Position.Right} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="target-right" type="target" position={Position.Right} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="source-bottom" type="source" position={Position.Bottom} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
        <Handle id="target-bottom" type="target" position={Position.Bottom} className="!bg-slate-300 !w-2 !h-2 !border-2 !border-white !opacity-0 !pointer-events-none" />
      </div>
    </div>
  );
});

/* ─── Export node types map ─── */

export const nodeTypes = {
  core: CoreNode,
  sub: SubNode,
  leaf: LeafNode,
};
