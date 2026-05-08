-- ============================================
-- NexusMap — Supabase Database Schema
-- ============================================
-- Run this in: Supabase Dashboard > SQL Editor > New Query
-- ============================================

-- 1. Profiles table (extends auth.users)
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  display_name text,
  email text,
  avatar_url text,
  credits integer not null default 5,
  identity_verified boolean default false,
  verification_bonus_claimed boolean default false,
  cpf text,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists identity_verified boolean default false;

alter table public.profiles
  add column if not exists verification_bonus_claimed boolean default false;

alter table public.profiles
  add column if not exists cpf text;

-- 2. Nexus documents (mind maps)
create table if not exists public.nexus (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  duration text,
  page_count integer,
  source text default 'Uploaded',
  summary text default '',
  detailed_insights jsonb not null default '[]'::jsonb,
  action_items text[] default '{}',
  action_items_data jsonb not null default '[]'::jsonb,
  transcript text default '',
  react_flow_data jsonb default '{"nodes":[],"edges":[]}',
  thumbnail_url text,
  status text default 'completed',
  created_at timestamptz not null default now()
);

create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('support', 'suggestion')),
  category text not null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'closed')),
  admin_reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.support_requests
  add column if not exists admin_reply text;

alter table public.support_requests
  add column if not exists replied_at timestamptz;

create table if not exists public.support_request_attachments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.support_requests(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  file_size bigint not null,
  content_type text not null,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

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

alter table public.nexus
  add column if not exists page_count integer;

alter table public.nexus
  add column if not exists detailed_insights jsonb not null default '[]'::jsonb;

alter table public.nexus
  add column if not exists action_items_data jsonb not null default '[]'::jsonb;

-- 3. Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.nexus enable row level security;
alter table public.support_requests enable row level security;
alter table public.support_request_attachments enable row level security;
alter table public.ai_generation_attempts enable row level security;

-- 4. RLS Policies — Profiles
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 5. RLS Policies — Nexus
create policy "Users can view own nexus"
  on public.nexus for select
  using (auth.uid() = user_id);

create policy "Users can insert own nexus"
  on public.nexus for insert
  with check (auth.uid() = user_id);

create policy "Users can update own nexus"
  on public.nexus for update
  using (auth.uid() = user_id);

create policy "Users can delete own nexus"
  on public.nexus for delete
  using (auth.uid() = user_id);

create policy "Users can view own support requests"
  on public.support_requests for select
  to authenticated
  using (auth.uid() is not null and auth.uid() = user_id);

create policy "Users can insert own support requests"
  on public.support_requests for insert
  to authenticated
  with check (auth.uid() is not null and auth.uid() = user_id);

create policy "Users can view own support attachments"
  on public.support_request_attachments for select
  to authenticated
  using (auth.uid() is not null and auth.uid() = user_id);

create policy "Users can insert own support attachments"
  on public.support_request_attachments for insert
  to authenticated
  with check (auth.uid() is not null and auth.uid() = user_id);

-- 6. Index for fast listing by user
create index if not exists idx_nexus_user_id on public.nexus(user_id);
create index if not exists idx_nexus_created_at on public.nexus(created_at desc);
create index if not exists idx_support_requests_user_id_created_at on public.support_requests(user_id, created_at desc);
create index if not exists idx_support_request_attachments_request_id on public.support_request_attachments(request_id, created_at asc);
create index if not exists idx_ai_generation_attempts_created_at on public.ai_generation_attempts(created_at desc);
create index if not exists idx_ai_generation_attempts_user_id_created_at on public.ai_generation_attempts(user_id, created_at desc);
create index if not exists idx_ai_generation_attempts_model_created_at on public.ai_generation_attempts(model, created_at desc);
create index if not exists idx_ai_generation_attempts_generation_id on public.ai_generation_attempts(generation_id);
create index if not exists idx_ai_generation_attempts_selected_created_at on public.ai_generation_attempts(selected, created_at desc);
