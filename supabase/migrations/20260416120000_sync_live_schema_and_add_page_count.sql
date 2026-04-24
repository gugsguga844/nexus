-- Sync local schema with the current live Supabase project
-- and add page_count support for PDF-derived Nexus documents.

alter table public.profiles
  add column if not exists identity_verified boolean default false;

alter table public.profiles
  add column if not exists verification_bonus_claimed boolean default false;

alter table public.profiles
  add column if not exists cpf text;

alter table public.nexus
  add column if not exists page_count integer;
