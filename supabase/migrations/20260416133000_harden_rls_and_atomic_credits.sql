-- Tighten RLS policies and add an atomic credit deduction function.

create or replace function public.deduct_credits_if_available(
  p_user_id uuid,
  p_credits integer
)
returns table (
  ok boolean,
  credits_remaining integer,
  error text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_balance integer;
  v_current_balance integer;
begin
  if p_credits is null or p_credits <= 0 then
    return query
    select true, null::integer, null::text;
    return;
  end if;

  update public.profiles
  set credits = credits - p_credits
  where id = p_user_id
    and credits >= p_credits
  returning credits into v_new_balance;

  if found then
    return query
    select true, v_new_balance, null::text;
    return;
  end if;

  select credits
  into v_current_balance
  from public.profiles
  where id = p_user_id;

  if v_current_balance is null then
    return query
    select false, null::integer, 'User profile not found'::text;
    return;
  end if;

  return query
  select false, v_current_balance, 'Insufficient credits'::text;
end;
$$;

revoke all on function public.deduct_credits_if_available(uuid, integer) from public;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles
for select
to authenticated
using (auth.uid() is not null and auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles
for update
to authenticated
using (auth.uid() is not null and auth.uid() = id)
with check (auth.uid() is not null and auth.uid() = id);

drop policy if exists "Users can view own nexus" on public.nexus;
create policy "Users can view own nexus"
on public.nexus
for select
to authenticated
using (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can insert own nexus" on public.nexus;
create policy "Users can insert own nexus"
on public.nexus
for insert
to authenticated
with check (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can update own nexus" on public.nexus;
create policy "Users can update own nexus"
on public.nexus
for update
to authenticated
using (auth.uid() is not null and auth.uid() = user_id)
with check (auth.uid() is not null and auth.uid() = user_id);

drop policy if exists "Users can delete own nexus" on public.nexus;
create policy "Users can delete own nexus"
on public.nexus
for delete
to authenticated
using (auth.uid() is not null and auth.uid() = user_id);
