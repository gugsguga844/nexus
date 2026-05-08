import type { Node, Edge } from '@xyflow/react';

export interface DetailedInsight {
  title: string;
  description: string;
  timestamp: string;
}

export interface TimestampedActionItem {
  text: string;
  timestamp: string;
}

export interface NexusDocument {
  id: string;
  title: string;
  duration: string;
  pageCount?: number;
  source: string;
  createdAt: Date;
  summary: string;
  detailedInsights?: DetailedInsight[];
  actionItems: string[];
  actionItemsData?: TimestampedActionItem[];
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

export type SupportRequestType = 'support' | 'suggestion';
export type SupportRequestStatus = 'open' | 'reviewing' | 'resolved' | 'closed';

export interface SupportRequest {
  id: string;
  userId: string;
  type: SupportRequestType;
  category: string;
  subject: string;
  message: string;
  status: SupportRequestStatus;
  createdAt: Date;
  adminReply?: string | null;
  repliedAt?: Date | null;
  attachments?: SupportRequestAttachment[];
}

export interface SupportRequestAttachment {
  id: string;
  requestId: string;
  userId: string;
  fileName: string;
  fileSize: number;
  contentType: string;
  storagePath: string;
  createdAt: Date;
}

export type InsightTab = 'summary' | 'actions' | 'transcript';
