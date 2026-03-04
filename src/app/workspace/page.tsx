'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getUserNexusList, deleteNexus } from '@/lib/database';
import NexusCard from '@/components/workspace/NexusCard';
import type { NexusDocument } from '@/types';

const demoData: NexusDocument[] = [
  {
    id: 'demo-1',
    title: 'Q4 Marketing Strategy.mp3',
    duration: '12:45',
    source: 'Zoom Audio',
    createdAt: new Date('2023-10-12'),
    summary: 'Marketing strategy discussion for Q4.',
    actionItems: ['Review budget', 'Approve campaigns'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
  {
    id: 'demo-2',
    title: 'Product Sync Call.zoom',
    duration: '45:20',
    source: 'Uploaded',
    createdAt: new Date('2023-10-11'),
    summary: 'Product sync call notes.',
    actionItems: ['Fix bugs', 'Ship v2'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
  {
    id: 'demo-3',
    title: 'Investor Pitch Draft.mp3',
    duration: '08:15',
    source: 'Uploaded',
    createdAt: new Date('2023-10-10'),
    summary: 'Investor pitch rehearsal.',
    actionItems: ['Update slides'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
  {
    id: 'demo-4',
    title: 'Team Brainstorm.mp3',
    duration: '22:10',
    source: 'Zoom Audio',
    createdAt: new Date('2023-10-09'),
    summary: 'Team brainstorm session.',
    actionItems: ['Create prototype'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
  {
    id: 'demo-5',
    title: 'Q4 Planning Session.zoom',
    duration: '55:00',
    source: 'Zoom Audio',
    createdAt: new Date('2023-10-08'),
    summary: 'Q4 planning.',
    actionItems: ['Set goals'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
  {
    id: 'demo-6',
    title: 'Workshop Audio Note.mp3',
    duration: '31:15',
    source: 'Uploaded',
    createdAt: new Date('2023-10-07'),
    summary: 'Workshop notes.',
    actionItems: ['Follow up'],
    transcript: '',
    reactFlowData: { nodes: [], edges: [] },
    status: 'completed',
  },
];

export default function WorkspaceLibrary() {
  const { user } = useAuth();
  const [nexusList, setNexusList] = useState<NexusDocument[]>(demoData);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    getUserNexusList(user.id)
      .then((list) => {
        if (list.length > 0) {
          setNexusList(list);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const handleDelete = async (id: string) => {
    if (!user) return;
    if (id.startsWith('demo-')) {
      setNexusList((prev) => prev.filter((n) => n.id !== id));
      return;
    }
    try {
      await deleteNexus(user.id, id);
      setNexusList((prev) => prev.filter((n) => n.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="p-8">
      <div className="mb-8">
        <h3 className="text-3xl font-black text-slate-900 tracking-tight">Recent Conversions</h3>
        <p className="text-slate-500 mt-1">
          Manage and explore your generated visual mind maps and transcripts.
        </p>
      </div>

      <div className="flex flex-wrap gap-3 mb-8">
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium cursor-pointer hover:border-primary-workspace transition-colors">
          <span>All Dates</span>
          <span className="material-symbols-outlined text-[18px]">expand_more</span>
        </div>
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium cursor-pointer hover:border-primary-workspace transition-colors">
          <span>Source: All</span>
          <span className="material-symbols-outlined text-[18px]">expand_more</span>
        </div>
        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-sm font-medium cursor-pointer hover:border-primary-workspace transition-colors">
          <span>Status: Completed</span>
          <span className="material-symbols-outlined text-[18px]">expand_more</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button className="p-2 bg-slate-100 rounded-lg text-primary-workspace">
            <span className="material-symbols-outlined">grid_view</span>
          </button>
          <button className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg">
            <span className="material-symbols-outlined">format_list_bulleted</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="size-10 border-4 border-primary-workspace border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
          {nexusList.map((nexus) => (
            <NexusCard key={nexus.id} nexus={nexus} onDelete={handleDelete} />
          ))}
        </div>
      )}

      <div className="mt-12 flex justify-center pb-12">
        <button className="px-8 py-3 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-600 hover:border-primary-workspace hover:text-primary-workspace transition-all shadow-sm">
          Load More Conversions
        </button>
      </div>
    </div>
  );
}
