alter table public.ai_generation_attempts
  add column if not exists generation_id uuid;

alter table public.ai_generation_attempts
  add column if not exists selected boolean not null default false;

update public.ai_generation_attempts
set generation_id = id
where generation_id is null;

alter table public.ai_generation_attempts
  alter column generation_id set default gen_random_uuid();

alter table public.ai_generation_attempts
  alter column generation_id set not null;

create index if not exists idx_ai_generation_attempts_generation_id
  on public.ai_generation_attempts(generation_id);

create index if not exists idx_ai_generation_attempts_selected_created_at
  on public.ai_generation_attempts(selected, created_at desc);
