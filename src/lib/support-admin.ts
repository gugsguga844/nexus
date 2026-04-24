const SUPPORT_ADMIN_EMAILS = [
  'gustavo.schneider@grupo-3c.com',
  'jonhcena.guga@gmail.com',
] as const;

export function isSupportAdminEmail(email: string | null | undefined) {
  if (!email) return false;
  return SUPPORT_ADMIN_EMAILS.includes(email.toLowerCase() as (typeof SUPPORT_ADMIN_EMAILS)[number]);
}

export function getSupportAdminEmails() {
  return [...SUPPORT_ADMIN_EMAILS];
}
