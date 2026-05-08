import type { Locale } from '@/lib/i18n';
import type {
  SupportRequest,
  SupportRequestAttachment,
  SupportRequestStatus,
  SupportRequestType,
} from '@/types';

export const SUPPORT_ATTACHMENT_MAX_FILES = 5;
export const SUPPORT_ATTACHMENT_MAX_SIZE_BYTES = 10 * 1024 * 1024;
export const SUPPORT_ATTACHMENT_ALLOWED_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
] as const;

export type SupportRequestAttachmentRow = {
  id: string;
  request_id: string;
  user_id: string;
  file_name: string;
  file_size: number;
  content_type: string;
  storage_path: string;
  created_at: string;
};

export type SupportRequestRow = {
  id: string;
  user_id: string;
  type: SupportRequestType;
  category: string;
  subject: string;
  message: string;
  status: SupportRequestStatus;
  created_at: string;
  admin_reply?: string | null;
  replied_at?: string | null;
  support_request_attachments?: SupportRequestAttachmentRow[];
};

export function mapSupportAttachmentRow(row: SupportRequestAttachmentRow): SupportRequestAttachment {
  return {
    id: row.id,
    requestId: row.request_id,
    userId: row.user_id,
    fileName: row.file_name,
    fileSize: row.file_size,
    contentType: row.content_type,
    storagePath: row.storage_path,
    createdAt: new Date(row.created_at),
  };
}

export function mapSupportRequestRow(row: SupportRequestRow): SupportRequest {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    category: row.category,
    subject: row.subject,
    message: row.message,
    status: row.status,
    createdAt: new Date(row.created_at),
    adminReply: row.admin_reply ?? null,
    repliedAt: row.replied_at ? new Date(row.replied_at) : null,
    attachments: (row.support_request_attachments ?? []).map(mapSupportAttachmentRow),
  };
}

export function getSupportTypeLabel(type: SupportRequestType, locale: Locale) {
  if (type === 'support') {
    return locale === 'pt' ? 'Suporte' : 'Support';
  }
  return locale === 'pt' ? 'Sugestão' : 'Suggestion';
}

export function getSupportStatusLabel(status: SupportRequestStatus, locale: Locale) {
  const labels: Record<SupportRequestStatus, { pt: string; en: string }> = {
    open: { pt: 'Aberto', en: 'Open' },
    reviewing: { pt: 'Em análise', en: 'Reviewing' },
    resolved: { pt: 'Resolvido', en: 'Resolved' },
    closed: { pt: 'Fechado', en: 'Closed' },
  };

  return labels[status][locale];
}

export function getSupportStatusClasses(status: SupportRequestStatus) {
  switch (status) {
    case 'resolved':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'reviewing':
      return 'border-orange-200 bg-orange-50 text-orange-700';
    case 'closed':
      return 'border-slate-200 bg-slate-100 text-slate-600';
    case 'open':
    default:
      return 'border-sky-200 bg-sky-50 text-sky-700';
  }
}

export function formatSupportRequestDate(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatSupportReplyDate(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatSupportAttachmentSize(bytes: number, locale: Locale) {
  const units = locale === 'pt'
    ? ['B', 'KB', 'MB', 'GB']
    : ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const digits = value >= 10 || unitIndex === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

export function isSupportAttachmentAllowed(file: File) {
  return SUPPORT_ATTACHMENT_ALLOWED_TYPES.includes(file.type as (typeof SUPPORT_ATTACHMENT_ALLOWED_TYPES)[number]);
}
