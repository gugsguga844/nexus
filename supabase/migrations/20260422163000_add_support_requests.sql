create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('support', 'suggestion')),
  category text not null,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'closed')),
  created_at timestamptz not null default now()
);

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

alter table public.support_requests enable row level security;
alter table public.support_request_attachments enable row level security;

create index if not exists idx_support_requests_user_id_created_at
  on public.support_requests(user_id, created_at desc);

create index if not exists idx_support_request_attachments_request_id
  on public.support_request_attachments(request_id, created_at asc);

drop policy if exists "Users can view own support requests" on public.support_requests;
create policy "Users can view own support requests"
  on public.support_requests
  for select
  to authenticated
  using (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can insert own support requests" on public.support_requests;
create policy "Users can insert own support requests"
  on public.support_requests
  for insert
  to authenticated
  with check (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can view own support attachments" on public.support_request_attachments;
create policy "Users can view own support attachments"
  on public.support_request_attachments
  for select
  to authenticated
  using (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can insert own support attachments" on public.support_request_attachments;
create policy "Users can insert own support attachments"
  on public.support_request_attachments
  for insert
  to authenticated
  with check (auth.uid() is not null and auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('support-attachments', 'support-attachments', false)
on conflict (id) do update
set public = excluded.public;

drop policy if exists "Users can view own support attachment objects" on storage.objects;
create policy "Users can view own support attachment objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can upload own support attachment objects" on storage.objects;
create policy "Users can upload own support attachment objects"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'support-attachments'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own support attachment objects" on storage.objects;
create policy "Users can delete own support attachment objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'support-attachments'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );
