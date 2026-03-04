'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';

interface CoreNodeData {
  label: string;
  subtitle?: string;
  icon?: string;
  [key: string]: unknown;
}

export const CoreNode = memo(function CoreNode({ data }: NodeProps) {
  const d = data as CoreNodeData;
  return (
    <div className="w-64 bg-white rounded-xl shadow-xl border-2 border-primary p-4 flex items-center gap-3 cursor-pointer hover:shadow-2xl transition-shadow">
      <Handle type="target" position={Position.Left} className="!bg-primary !w-2 !h-2" />
      <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
        <span className="material-symbols-outlined">{d.icon || 'rocket_launch'}</span>
      </div>
      <div>
        <h3 className="font-bold text-slate-900 text-sm">{d.label}</h3>
        <p className="text-xs text-slate-500">{d.subtitle || 'Core Topic'}</p>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-primary !w-2 !h-2" />
    </div>
  );
});

interface SubNodeData {
  label: string;
  subtitle?: string;
  icon?: string;
  iconColor?: string;
  [key: string]: unknown;
}

export const SubNode = memo(function SubNode({ data }: NodeProps) {
  const d = data as SubNodeData;
  return (
    <div className="w-56 bg-white rounded-lg shadow-md border border-slate-200 p-3 hover:border-primary transition-colors cursor-pointer group">
      <Handle type="target" position={Position.Left} className="!bg-slate-400 !w-2 !h-2" />
      <div className="flex items-start gap-2">
        <span className={`material-symbols-outlined ${d.iconColor || 'text-purple-500'} mt-0.5 text-[20px]`}>
          {d.icon || 'category'}
        </span>
        <div>
          <h4 className="font-semibold text-slate-800 text-sm group-hover:text-primary">{d.label}</h4>
          <p className="text-[10px] text-slate-500 mt-1">{d.subtitle || ''}</p>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-slate-400 !w-2 !h-2" />
    </div>
  );
});

interface LeafNodeData {
  label: string;
  [key: string]: unknown;
}

export const LeafNode = memo(function LeafNode({ data }: NodeProps) {
  const d = data as LeafNodeData;
  return (
    <div className="bg-white rounded-full shadow-sm border border-slate-200 px-4 py-2 hover:border-purple-400 transition-colors cursor-pointer text-xs font-medium text-slate-700">
      <Handle type="target" position={Position.Left} className="!bg-slate-300 !w-1.5 !h-1.5" />
      {d.label}
    </div>
  );
});

export const nodeTypes = {
  core: CoreNode,
  sub: SubNode,
  leaf: LeafNode,
};
