-- =========================================================
-- Crush Counter — Supabase schema
-- Run this in the Supabase SQL Editor (SQL Editor > New query)
-- =========================================================

-- ---------------------------------------------------------
-- Tables
-- ---------------------------------------------------------

create table if not exists profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null check (username = lower(username)),
  display_name text,
  avatar_url text,
  gender text,
  relationship_status text,
  age integer check (age is null or (age >= 13 and age <= 120)),
  location text,
  bio text check (bio is null or char_length(bio) <= 300),
  created_at timestamptz not null default now()
);

-- If you're running this on a project that already has a profiles
-- table from an earlier version of this schema, these fill in the gaps:
alter table profiles add column if not exists avatar_url text;
alter table profiles add column if not exists gender text;
alter table profiles add column if not exists relationship_status text;
alter table profiles add column if not exists age integer;
alter table profiles add column if not exists location text;
alter table profiles add column if not exists bio text;
alter table profiles add column if not exists last_seen timestamptz;

create table if not exists crushes (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references auth.users (id) on delete cascade not null unique,
  target_username text not null check (target_username = lower(target_username)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists crushes_target_username_idx on crushes (target_username);
create index if not exists crushes_sender_id_idx on crushes (sender_id);

-- ---------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------
-- profiles: usernames are public (needed to check if a username exists
-- and to show display names on matches). Only the owner can write.
alter table profiles enable row level security;

create policy "Profiles are publicly readable"
  on profiles for select
  using (true);

create policy "Users can insert their own profile"
  on profiles for insert
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on profiles for update
  using (auth.uid() = id);

-- ---------------------------------------------------------
-- Storage: avatars bucket for profile pictures
-- ---------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Avatar images are publicly accessible"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "Users can upload their own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can update their own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users can delete their own avatar"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- crushes: nobody can read this table directly except their own sent
-- rows. All anonymity-preserving reads (admirer count, matches) go
-- through SECURITY DEFINER functions below, which never leak an
-- unmatched sender's identity to the client.
alter table crushes enable row level security;

create policy "Users can view hearts they personally sent"
  on crushes for select
  using (auth.uid() = sender_id);

-- No insert/update/delete policies are defined on purpose — all writes
-- go through the send_heart() function so business rules (self-heart
-- blocking, normalization) are always enforced.
revoke insert, update, delete on crushes from authenticated, anon;
revoke insert, update, delete on profiles from anon;

-- ---------------------------------------------------------
-- Base table grants
-- ---------------------------------------------------------
-- RLS policies only decide which ROWS a role can see/change — the role
-- also needs a baseline GRANT on the table itself, or every query fails
-- with "permission denied for table X" before RLS is even evaluated.
grant usage on schema public to anon, authenticated;

grant select on profiles to anon, authenticated;
grant insert, update on profiles to authenticated;

grant select on crushes to authenticated;

-- ---------------------------------------------------------
-- Announcements (creator/admin posts, visible to everyone)
-- ---------------------------------------------------------

alter table profiles add column if not exists is_admin boolean not null default false;

create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table announcements enable row level security;

create policy "Announcements are publicly readable"
  on announcements for select
  using (true);

create policy "Only admins can post announcements"
  on announcements for insert
  with check (
    exists (
      select 1 from profiles
      where id = auth.uid() and is_admin = true
    )
  );

-- No update/delete policy on purpose — edit by deleting via the SQL
-- editor directly if you ever need to correct a post.
grant select on announcements to anon, authenticated;
grant insert on announcements to authenticated;

-- After creating your account, make yourself admin by running:
--   update profiles set is_admin = true where username = 'your_username';

-- ---------------------------------------------------------
-- Functions (SECURITY DEFINER — bypass RLS deliberately, but
-- each one filters strictly by auth.uid() internally)
-- ---------------------------------------------------------

-- Set (or change) the caller's single crush. Calling this again with a
-- new username replaces the previous one outright — there is only ever
-- one active crush per account, but it's freely changeable.
create or replace function set_crush(p_target_username text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
  clean_target text := lower(trim(p_target_username));
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;

  select p.username into my_username from profiles p where p.id = me;
  if my_username is null then
    raise exception 'Profile not found for current user';
  end if;

  if clean_target = '' then
    raise exception 'Username required';
  end if;

  if clean_target = my_username then
    raise exception 'You cannot send a heart to yourself';
  end if;

  insert into crushes (sender_id, target_username, updated_at)
  values (me, clean_target, now())
  on conflict (sender_id)
  do update set target_username = excluded.target_username, updated_at = now();
end;
$$;

-- The caller's current crush (0 or 1 row) with computed status:
--   'yellow'  -> target username isn't registered yet
--   'purple'  -> mutual match (target's crush is also the caller)
--   'green'   -> someone else's current crush is also this target
--   'pending' -> set, no match/competition signal yet
create or replace function get_my_crush()
returns table(target_username text, status text, updated_at timestamptz, target_last_seen timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select p.username into my_username from profiles p where p.id = me;

  return query
  select
    c.target_username,
    case
      when target_profile.id is null then 'yellow'
      when exists (
        select 1 from crushes back
        where back.sender_id = target_profile.id
          and back.target_username = my_username
      ) then 'purple'
      when exists (
        select 1 from crushes other
        where other.target_username = c.target_username
          and other.sender_id <> me
      ) then 'green'
      else 'pending'
    end as status,
    c.updated_at,
    target_profile.last_seen as target_last_seen
  from crushes c
  left join profiles target_profile on target_profile.username = c.target_username
  where c.sender_id = me;
end;
$$;

-- Total number of accounts whose current crush is the caller — the
-- headline stat for the profile page. Reveals a count only, never who.
create or replace function get_my_received_count()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
  cnt integer;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select p.username into my_username from profiles p where p.id = me;

  select count(*) into cnt from crushes where target_username = my_username;
  return coalesce(cnt, 0);
end;
$$;

-- Anonymous count of people who have sent the current user a heart,
-- excluding senders who are already revealed via a mutual match.
create or replace function get_my_admirer_status()
returns table(has_admirer boolean, admirer_count int)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
  cnt int;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select username into my_username from profiles where id = me;

  select count(*) into cnt
  from crushes received
  join profiles sender on sender.id = received.sender_id
  where received.target_username = my_username
    and received.sender_id <> me
    and not exists (
      select 1 from crushes mine
      where mine.sender_id = me
        and mine.target_username = sender.username
    );

  return query select (cnt > 0), cnt;
end;
$$;

-- Anonymized clues about each secret admirer, so the app stays fun to
-- check back on without ever fully identifying anyone. Excludes
-- already-revealed mutual matches (handled by get_my_matches instead).
-- masked_username always shows exactly the first letter + 3 dots, so
-- the true username length is never leaked either.
create or replace function get_my_admirer_hints()
returns table(
  masked_username text,
  gender text,
  age integer,
  location text,
  set_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select p.username into my_username from profiles p where p.id = me;

  return query
  select
    left(sender.username, 1) || '•••' as masked_username,
    sender.gender,
    sender.age,
    sender.location,
    received.updated_at as set_at
  from crushes received
  join profiles sender on sender.id = received.sender_id
  where received.target_username = my_username
    and received.sender_id <> me
    and not exists (
      select 1 from crushes mine
      where mine.sender_id = me
        and mine.target_username = sender.username
    )
  order by received.updated_at desc;
end;
$$;

-- Usernames of mutual matches. This is the ONLY place a sender's
-- identity is ever revealed, and only once both sides have sent
-- a heart to each other.
create or replace function get_my_matches()
returns table(username text, last_seen timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select p.username into my_username from profiles p where p.id = me;

  return query
  select distinct sender.username, sender.last_seen
  from crushes received
  join profiles sender on sender.id = received.sender_id
  where received.target_username = my_username
    and exists (
      select 1 from crushes mine
      where mine.sender_id = me
        and mine.target_username = sender.username
    );
end;
$$;

grant execute on function set_crush(text) to authenticated;
grant execute on function get_my_crush() to authenticated;
grant execute on function get_my_received_count() to authenticated;
grant execute on function get_my_admirer_status() to authenticated;
grant execute on function get_my_admirer_hints() to authenticated;
grant execute on function get_my_matches() to authenticated;

-- ---------------------------------------------------------
-- Messages: an admirer can message their current crush.
-- Anonymous to the recipient unless it's a mutual match — same rule
-- as everywhere else in the app.
-- ---------------------------------------------------------

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid references auth.users (id) on delete cascade not null,
  target_username text not null check (target_username = lower(target_username)),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists messages_target_username_idx on messages (target_username);
create index if not exists messages_sender_id_idx on messages (sender_id);

alter table messages enable row level security;

-- Senders can see their own sent messages directly (no anonymity
-- concern there — they know who they sent them to).
create policy "Users can view messages they personally sent"
  on messages for select
  using (auth.uid() = sender_id);

-- No insert policy — sending always goes through send_message() so it
-- can enforce "you can only message your current crush".
revoke insert, update, delete on messages from authenticated, anon;

grant select on messages to authenticated;

-- Send a message to the caller's current crush. Fails if the caller
-- hasn't set a crush yet.
create or replace function send_message(p_body text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
  my_target text;
  clean_body text := trim(p_body);
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;

  select p.username into my_username from profiles p where p.id = me;
  if my_username is null then
    raise exception 'Profile not found for current user';
  end if;

  if clean_body = '' then
    raise exception 'Message cannot be empty';
  end if;
  if char_length(clean_body) > 500 then
    raise exception 'Message is too long (max 500 characters)';
  end if;

  select target_username into my_target from crushes where sender_id = me;
  if my_target is null then
    raise exception 'Set a crush before sending them a message';
  end if;

  insert into messages (sender_id, target_username, body)
  values (me, my_target, clean_body);
end;
$$;

-- Messages received by the caller. from_username is only populated
-- when it's a current mutual match — otherwise the sender stays
-- anonymous, same as the heart-sending logic above.
create or replace function get_my_messages()
returns table(id uuid, body text, created_at timestamptz, from_username text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_username text;
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  select p.username into my_username from profiles p where p.id = me;

  return query
  select
    m.id,
    m.body,
    m.created_at,
    case
      when
        exists (
          select 1 from crushes their_crush
          where their_crush.sender_id = m.sender_id
            and their_crush.target_username = my_username
        )
        and exists (
          select 1 from crushes my_crush
          where my_crush.sender_id = me
            and my_crush.target_username = sender_p.username
        )
      then sender_p.username
      else null
    end as from_username
  from messages m
  join profiles sender_p on sender_p.id = m.sender_id
  where m.target_username = my_username
  order by m.created_at desc;
end;
$$;

grant execute on function send_message(text) to authenticated;
grant execute on function get_my_messages() to authenticated;
