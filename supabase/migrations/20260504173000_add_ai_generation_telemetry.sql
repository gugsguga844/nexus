create table if not exists public.ai_generation_attempts (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  provider text not null default 'gemini',
  model text not null,
  requested_model text not null,
  source_type text not null,
  route text,
  status text not null check (status in ('success', 'sparse', 'provider_busy', 'api_error', 'invalid_json', 'truncated_response', 'missing_response')),
  selected boolean not null default false,
  attempt integer not null default 0,
  provider_retry_count integer not null default 0,
  latency_ms integer,
  input_tokens integer,
  output_tokens integer,
  thinking_tokens integer,
  total_tokens integer,
  estimated_cost_usd numeric(12, 6),
  node_total integer,
  node_core integer,
  node_sub integer,
  node_leaf integer,
  finish_reason text,
  error_code text,
  error_message text,
  validation_reasons jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.ai_generation_attempts enable row level security;

create index if not exists idx_ai_generation_attempts_created_at
  on public.ai_generation_attempts(created_at desc);

create index if not exists idx_ai_generation_attempts_user_id_created_at
  on public.ai_generation_attempts(user_id, created_at desc);

create index if not exists idx_ai_generation_attempts_model_created_at
  on public.ai_generation_attempts(model, created_at desc);

create index if not exists idx_ai_generation_attempts_generation_id
  on public.ai_generation_attempts(generation_id);

create index if not exists idx_ai_generation_attempts_selected_created_at
  on public.ai_generation_attempts(selected, created_at desc);
