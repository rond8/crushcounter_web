-- Maya-only cash-out with a hard monthly budget. Diamonds are earned from the
-- daily check-in only: AdMob does not allow cash rewards for watching ads.

create table if not exists public.reward_payout_settings (
  id boolean primary key default true check (id),
  monthly_budget_php numeric(12, 2) not null default 0 check (monthly_budget_php >= 0)
);
insert into public.reward_payout_settings (id) values (true) on conflict (id) do nothing;
alter table public.reward_payout_settings enable row level security;
revoke all on table public.reward_payout_settings from public, anon, authenticated;

-- No ad-earned Diamonds.
revoke execute on function public.apply_admob_reward(uuid, text, text) from service_role;

create or replace function public.create_payout_request(
  p_diamonds integer,
  p_method text,
  p_account_name text,
  p_account_number text,
  p_age_confirmed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  v_balance integer;
  v_php numeric(12, 2);
  v_budget numeric(12, 2);
  v_used numeric(12, 2);
  v_name text := btrim(coalesce(p_account_name, ''));
  v_number text := regexp_replace(coalesce(p_account_number, ''), '[^0-9]', '', 'g');
  v_id uuid := gen_random_uuid();
begin
  if me is null then
    raise exception 'Not authenticated';
  end if;
  if p_age_confirmed is not true then
    raise exception 'You must confirm that you are 18 or older and accept the Rewards Terms of Service.';
  end if;
  if p_method is distinct from 'Maya' then
    raise exception 'Cash-out is available through Maya only.';
  end if;
  if p_diamonds is null or p_diamonds < 5000 or p_diamonds % 1000 <> 0 then
    raise exception 'Cash-out starts at 5,000 Reward Diamonds and uses 1,000-Diamond increments.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Enter the full account name.';
  end if;
  if v_number ~ '^639[0-9]{9}$' then
    v_number := '0' || substr(v_number, 3);
  end if;
  if v_number !~ '^09[0-9]{9}$' then
    raise exception 'Enter a valid Maya mobile number (09XXXXXXXXX).';
  end if;

  -- One cash-out at a time across all users, so the budget cannot be overrun.
  perform pg_advisory_xact_lock(hashtextextended('reward_payout_budget', 0));
  perform pg_advisory_xact_lock(hashtextextended('reward_wallet:' || me::text, 0));

  select reward_diamonds into v_balance
  from public.user_wallets where user_id = me for update;
  if coalesce(v_balance, 0) < p_diamonds then
    raise exception 'Not enough Reward Diamonds for this cash-out.';
  end if;
  if exists (select 1 from public.payout_requests
             where user_id = me and status in ('pending', 'processing')) then
    raise exception 'You already have a cash-out in progress.';
  end if;
  if exists (select 1 from public.payout_requests
             where account_number = v_number and user_id <> me) then
    raise exception 'This Maya number is already used by another account.';
  end if;

  v_php := round(p_diamonds::numeric / 100.0, 2);
  select monthly_budget_php into v_budget from public.reward_payout_settings;
  select coalesce(sum(php_amount), 0) into v_used
  from public.payout_requests
  where status <> 'rejected'
    and date_trunc('month', created_at at time zone 'Asia/Manila')
      = date_trunc('month', now() at time zone 'Asia/Manila');
  if v_used + v_php > coalesce(v_budget, 0) then
    raise exception 'The cash-out budget for this month is used up. Your Diamonds are kept.';
  end if;

  insert into public.payout_requests
    (id, user_id, diamonds_deducted, php_amount, method, account_name, account_number, status)
  values (v_id, me, p_diamonds, v_php, 'Maya', v_name, v_number, 'pending');

  insert into public.diamond_ledger (user_id, amount, source, reference_id)
  values (me, -p_diamonds, 'payout_request', 'payout:' || v_id::text);

  update public.user_wallets
     set reward_diamonds = reward_diamonds - p_diamonds
   where user_id = me
  returning reward_diamonds into v_balance;

  return jsonb_build_object('id', v_id, 'status', 'pending', 'diamonds_deducted', p_diamonds,
    'php_amount', v_php, 'method', 'Maya', 'new_balance', v_balance, 'created_at', now());
end;
$$;

revoke all on function public.create_payout_request(integer, text, text, text, boolean) from public, anon;
grant execute on function public.create_payout_request(integer, text, text, text, boolean) to authenticated;
