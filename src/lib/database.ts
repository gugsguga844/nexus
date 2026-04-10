import { createClient } from './supabase';
import type { NexusDocument } from '@/types';

function getClient() {
  return createClient();
}

export async function getUserNexusList(userId: string): Promise<NexusDocument[]> {
  const supabase = getClient();
  const { data, error } = await supabase
    .from('nexus')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map(mapRow);
}

export async function getNexusById(userId: string, nexusId: string): Promise<NexusDocument | null> {
  const supabase = getClient();
  const { data, error } = await supabase
    .from('nexus')
    .select('*')
    .eq('id', nexusId)
    .eq('user_id', userId)
    .single();

  if (error || !data) return null;
  return mapRow(data);
}

export async function createNexus(
  userId: string,
  payload: Omit<NexusDocument, 'id' | 'createdAt'>
): Promise<string> {
  const supabase = getClient();
  const { data, error } = await supabase
    .from('nexus')
    .insert({
      user_id: userId,
      title: payload.title,
      duration: payload.duration,
      source: payload.source,
      summary: payload.summary,
      action_items: payload.actionItems,
      transcript: payload.transcript,
      react_flow_data: payload.reactFlowData,
      thumbnail_url: payload.thumbnailUrl ?? null,
      status: payload.status ?? 'completed',
    })
    .select('id')
    .single();

  if (error || !data) throw error ?? new Error('Insert failed');
  return data.id;
}

export async function deleteNexus(userId: string, nexusId: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase
    .from('nexus')
    .delete()
    .eq('id', nexusId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function updateNexusReactFlowData(
  userId: string,
  nexusId: string,
  reactFlowData: { nodes: object[]; edges: object[]; _theme?: unknown }
): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase
    .from('nexus')
    .update({ react_flow_data: reactFlowData })
    .eq('id', nexusId)
    .eq('user_id', userId);

  if (error) throw error;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRow(row: any): NexusDocument {
  return {
    id: row.id,
    title: row.title,
    duration: row.duration ?? '00:00',
    source: row.source ?? 'Uploaded',
    createdAt: new Date(row.created_at),
    summary: row.summary ?? '',
    actionItems: row.action_items ?? [],
    transcript: row.transcript ?? '',
    reactFlowData: row.react_flow_data ?? { nodes: [], edges: [] },
    thumbnailUrl: row.thumbnail_url ?? '',
    status: row.status ?? 'completed',
  };
}
