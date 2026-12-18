-- Users cannot grant themselves admin.
create or replace function public.protect_profile_is_admin()
returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
    elsif new.is_admin is distinct from old.is_admin then
      raise exception 'is_admin cannot be changed from the app';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_is_admin on public.profiles;
create trigger protect_profile_is_admin before insert or update on public.profiles
  for each row execute function public.protect_profile_is_admin();

-- Rewards start paused.
alter table public.reward_payout_settings
  add column if not exists paused boolean not null default true;

-- Time spent in the app today (Manila day), measured with server time.
create table if not exists public.reward_activity (
  user_id uuid primary key references auth.users(id) on delete cascade,
  day date not null,
  seconds integer not null default 0,
  last_ping timestamptz not null default now()
);
alter table public.reward_activity enable row level security;
revoke all on table public.reward_activity from public, anon, authenticated;

create or replace function public.reward_heartbeat()
returns integer language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v_seconds integer;
begin
  if me is null then raise exception 'Not authenticated'; end if;
  insert into public.reward_activity as a (user_id, day)
  values (me, public.reward_day_manila())
  on conflict (user_id) do update set
    -- A gap over 45 seconds means the app was closed or hidden: not counted.
    seconds = case
      when a.day <> excluded.day then 0
      when now() - a.last_ping <= interval '45 seconds'
        then a.seconds + round(extract(epoch from now() - a.last_ping))::integer
      else a.seconds end,
    day = excluded.day,
    last_ping = now()
  returning seconds into v_seconds;
  return v_seconds;
end;
$$;

create or replace function public.get_reward_status()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'paused', (select paused from public.reward_payout_settings),
    'required_seconds', 180,
    'active_seconds', coalesce((select seconds from public.reward_activity
      where user_id = auth.uid() and day = public.reward_day_manila()), 0),
    'is_admin', public.is_admin());
$$;

create or replace function public.set_rewards_paused(p_paused boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Unauthorized'; end if;
  update public.reward_payout_settings set paused = p_paused where id;
end;
$$;

-- Every check-in and cash-out writes to the ledger, so the rules are enforced here.
create or replace function public.enforce_reward_rules()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source in ('daily_checkin', 'payout_request')
     and coalesce((select paused from public.reward_payout_settings), true) then
    raise exception 'Rewards are paused right now. Your Diamonds are kept.';
  end if;
  if new.source = 'daily_checkin' and coalesce((select seconds from public.reward_activity
       where user_id = new.user_id and day = public.reward_day_manila()), 0) < 180 then
    raise exception 'Stay in the app for 3 minutes before checking in.';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_reward_rules on public.diamond_ledger;
create trigger enforce_reward_rules before insert on public.diamond_ledger
  for each row execute function public.enforce_reward_rules();

revoke all on function public.reward_heartbeat() from public, anon;
revoke all on function public.get_reward_status() from public, anon;
revoke all on function public.set_rewards_paused(boolean) from public, anon;
grant execute on function public.reward_heartbeat() to authenticated;
grant execute on function public.get_reward_status() to authenticated;
grant execute on function public.set_rewards_paused(boolean) to authenticated;

-- Admin account (is_admin() reads this table).
insert into public.admins (user_id) values ('ec837249-b8e7-4811-aca1-48794fdd4026') on conflict do nothing;
