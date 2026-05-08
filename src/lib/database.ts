import { createClient } from './supabase';
import type { NexusDocument } from '@/types';

function getClient() {
  return createClient();
}

interface NexusListOptions {
  limit?: number;
  offset?: number;
}

export async function getUserNexusList(userId: string, options: NexusListOptions = {}): Promise<NexusDocument[]> {
  const supabase = getClient();
  const limit = options.limit ?? 12;
  const offset = options.offset ?? 0;

  const query = supabase
    .from('nexus')
    .select('id,title,duration,page_count,source,action_items,react_flow_data,thumbnail_url,status,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  const { data, error } = await query;

  if (error) throw error;

  return (data ?? []).map(mapRow);
}

export async function getUserNexusCount(userId: string): Promise<number> {
  const supabase = getClient();
  const { count, error } = await supabase
    .from('nexus')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) throw error;
  return count ?? 0;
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
      page_count: payload.pageCount ?? null,
      source: payload.source,
      summary: payload.summary,
      detailed_insights: payload.detailedInsights ?? [],
      action_items: payload.actionItems,
      action_items_data: payload.actionItemsData ?? [],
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
    pageCount: typeof row.page_count === 'number' ? row.page_count : undefined,
    source: row.source ?? 'Uploaded',
    createdAt: new Date(row.created_at),
    summary: row.summary ?? '',
    detailedInsights: row.detailed_insights ?? [],
    actionItems: row.action_items ?? [],
    actionItemsData: row.action_items_data ?? [],
    transcript: row.transcript ?? '',
    reactFlowData: row.react_flow_data ?? { nodes: [], edges: [] },
    thumbnailUrl: row.thumbnail_url ?? '',
    status: row.status ?? 'completed',
  };
}
