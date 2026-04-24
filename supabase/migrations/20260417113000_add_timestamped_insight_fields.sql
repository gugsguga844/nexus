alter table public.nexus
  add column if not exists detailed_insights jsonb not null default '[]'::jsonb;

alter table public.nexus
  add column if not exists action_items_data jsonb not null default '[]'::jsonb;
