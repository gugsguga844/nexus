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
  created_at timestamptz not null default now()
);

-- 2. Nexus documents (mind maps)
create table if not exists public.nexus (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  duration text,
  source text default 'Uploaded',
  summary text default '',
  action_items text[] default '{}',
  transcript text default '',
  react_flow_data jsonb default '{"nodes":[],"edges":[]}',
  thumbnail_url text,
  status text default 'completed',
  created_at timestamptz not null default now()
);

-- 3. Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.nexus enable row level security;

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

-- 6. Index for fast listing by user
create index if not exists idx_nexus_user_id on public.nexus(user_id);
create index if not exists idx_nexus_created_at on public.nexus(created_at desc);
