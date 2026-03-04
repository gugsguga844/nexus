import type { Node, Edge } from '@xyflow/react';

export interface NexusDocument {
  id: string;
  title: string;
  duration: string;
  source: string;
  createdAt: Date;
  summary: string;
  actionItems: string[];
  transcript: string;
  reactFlowData: {
    nodes: Node[];
    edges: Edge[];
  };
  thumbnailUrl?: string;
  status?: 'processing' | 'completed' | 'failed';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  credits: number;
  createdAt: Date;
}

export interface TransactionRecord {
  id: string;
  type: 'purchase' | 'usage';
  description: string;
  date: Date;
  amount: number;
  creditsDelta: number;
  balance: number;
  status: 'completed' | 'pending' | 'failed';
}

export type InsightTab = 'summary' | 'actions' | 'transcript';
