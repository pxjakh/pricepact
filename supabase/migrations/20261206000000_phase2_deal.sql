-- PricePact Phase 2: scope, fair price range, private limits and negotiation.
-- AI agents run in Edge Functions with the service role. People only change
-- data through RLS-checked edits and the RPCs below.

-- ---------------------------------------------------------------------------
-- scopes: the agreed list of work. One per job.
-- ---------------------------------------------------------------------------
create table public.scopes (
  job_id uuid primary key references public.jobs (id) on delete cascade,
  customer_request text not null default '' check (char_length(customer_request) <= 6000),
  timeline text not null default '' check (char_length(timeline) <= 300),
  summary text not null default '' check (char_length(summary) <= 2000),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  exclusions jsonb not null default '[]'::jsonb check (jsonb_typeof(exclusions) = 'array' and jsonb_array_length(exclusions) <= 30),
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  contractor_confirmed_at timestamptz,
  customer_confirmed_at timestamptz,
  version integer not null default 1,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Any change to the content clears both confirmations, so nobody confirms
-- a scope the other side has since changed. People can't set confirmations
-- directly; only confirm_scope() (running as the owner) can.
create or replace function public.scopes_guard()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.contractor_confirmed_at is distinct from old.contractor_confirmed_at
       or new.customer_confirmed_at is distinct from old.customer_confirmed_at
       or new.job_id is distinct from old.job_id
       or new.customer_request is distinct from old.customer_request then
      raise exception 'Use the confirm button to confirm the scope';
    end if;
    new.updated_by = auth.uid();
  end if;
  if (new.items, new.exclusions, new.summary, new.timeline)
     is distinct from (old.items, old.exclusions, old.summary, old.timeline) then
    new.contractor_confirmed_at = null;
    new.customer_confirmed_at = null;
    new.version = old.version + 1;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger scopes_guard before update on public.scopes
  for each row execute function public.scopes_guard();

-- ---------------------------------------------------------------------------
-- price_ranges: the Price Advisor's fair range, shown to both sides.
-- ---------------------------------------------------------------------------
create table public.price_ranges (
  job_id uuid primary key references public.jobs (id) on delete cascade,
  low_cents bigint not null check (low_cents > 0),
  high_cents bigint not null,
  breakdown jsonb not null default '[]'::jsonb,
  rationale text not null default '',
  assumptions jsonb not null default '[]'::jsonb,
  scope_version integer not null,
  created_at timestamptz not null default now(),
  constraint range_order check (high_cents >= low_cents)
);

-- ---------------------------------------------------------------------------
-- private_limits: each side's secret number. Only its owner (and the server)
-- can ever read it.
-- ---------------------------------------------------------------------------
create table public.private_limits (
  job_id uuid not null references public.jobs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  side public.user_role not null,
  limit_cents bigint not null check (limit_cents between 100 and 100000000),
  updated_at timestamptz not null default now(),
  primary key (job_id, user_id),
  unique (job_id, side)
);

-- ---------------------------------------------------------------------------
-- negotiations and offers: the agent-to-agent negotiation both people watch.
-- ---------------------------------------------------------------------------
create type public.negotiation_status as enum ('running', 'agreed', 'no_overlap', 'failed', 'approved', 'declined');

create table public.negotiations (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  status public.negotiation_status not null default 'running',
  final_cents bigint,
  summary text not null default '',
  contractor_approved_at timestamptz,
  customer_approved_at timestamptz,
  declined_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create unique index negotiations_one_open_per_job on public.negotiations (job_id)
  where status in ('running', 'agreed', 'approved');
create index negotiations_job_idx on public.negotiations (job_id, created_at desc);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references public.negotiations (id) on delete cascade,
  round integer not null,
  side public.user_role not null,
  amount_cents bigint not null check (amount_cents > 0),
  message text not null default '' check (char_length(message) <= 600),
  automatic boolean not null default false,
  created_at timestamptz not null default now()
);

create index offers_negotiation_idx on public.offers (negotiation_id, created_at);

-- ---------------------------------------------------------------------------
-- ai_runs: one row per AI call, used for rate limits and cost tracking.
-- ---------------------------------------------------------------------------
create table public.ai_runs (
  id bigint generated always as identity primary key,
  job_id uuid references public.jobs (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  agent text not null,
  input_tokens integer,
  output_tokens integer,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);

create index ai_runs_user_idx on public.ai_runs (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.scopes enable row level security;
alter table public.price_ranges enable row level security;
alter table public.private_limits enable row level security;
alter table public.negotiations enable row level security;
alter table public.offers enable row level security;
alter table public.ai_runs enable row level security;

create policy "parties read scope" on public.scopes
  for select using (public.is_job_party(job_id));
create policy "parties edit scope while scoping" on public.scopes
  for update using (
    public.is_job_party(job_id)
    and exists (select 1 from public.jobs j where j.id = scopes.job_id and j.status = 'scoping')
  ) with check (public.is_job_party(job_id));

create policy "parties read price range" on public.price_ranges
  for select using (public.is_job_party(job_id));

create policy "owner reads own limit" on public.private_limits
  for select using (user_id = auth.uid());

create policy "parties read negotiations" on public.negotiations
  for select using (public.is_job_party(job_id));

create policy "parties read offers" on public.offers
  for select using (
    exists (select 1 from public.negotiations n where n.id = offers.negotiation_id and public.is_job_party(n.job_id))
  );
-- ai_runs: no policies, so only the server can read or write it.

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.my_side(p_job public.jobs)
returns public.user_role
language sql
stable
as $$
  select case
    when auth.uid() = p_job.contractor_id then 'contractor'::public.user_role
    when auth.uid() = p_job.customer_id then 'customer'::public.user_role
  end;
$$;

-- Confirm the scope as it stands. When both have confirmed, pricing starts.
create or replace function public.confirm_scope(p_job_id uuid, p_version integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_scope public.scopes;
  v_side public.user_role;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  v_side := public.my_side(v_job);
  if v_side is null then raise exception 'You are not part of this job'; end if;
  if v_job.status <> 'scoping' then raise exception 'The scope is already settled'; end if;

  select * into v_scope from public.scopes where job_id = p_job_id for update;
  if not found or jsonb_array_length(v_scope.items) = 0 then
    raise exception 'There is no scope to confirm yet';
  end if;
  if v_scope.version <> p_version then
    raise exception 'The scope changed while you were reading it. Please review it again';
  end if;

  if v_side = 'contractor' then
    update public.scopes set contractor_confirmed_at = now() where job_id = p_job_id
      returning * into v_scope;
  else
    update public.scopes set customer_confirmed_at = now() where job_id = p_job_id
      returning * into v_scope;
  end if;

  if v_scope.contractor_confirmed_at is not null and v_scope.customer_confirmed_at is not null then
    update public.jobs set status = 'pricing' where id = p_job_id;
    return 'pricing';
  end if;
  return 'waiting';
end;
$$;

-- Set or change your private limit. Returns true when both sides have one.
create or replace function public.set_private_limit(p_job_id uuid, p_limit_cents bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_side public.user_role;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  v_side := public.my_side(v_job);
  if v_side is null then raise exception 'You are not part of this job'; end if;
  if v_job.status <> 'pricing' then
    raise exception 'Limits can only be changed before the negotiation starts';
  end if;
  if not exists (select 1 from public.price_ranges where job_id = p_job_id) then
    raise exception 'Wait for the fair price range first';
  end if;

  insert into public.private_limits (job_id, user_id, side, limit_cents)
  values (p_job_id, auth.uid(), v_side, p_limit_cents)
  on conflict (job_id, user_id) do update set limit_cents = excluded.limit_cents, updated_at = now();

  return (select count(*) = 2 from public.private_limits where job_id = p_job_id);
end;
$$;

-- Approve the deal the agents reached. When both approve, the job moves to signing.
create or replace function public.approve_deal(p_negotiation_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_neg public.negotiations;
  v_job public.jobs;
  v_side public.user_role;
begin
  select * into v_neg from public.negotiations where id = p_negotiation_id for update;
  if not found then raise exception 'Negotiation not found'; end if;
  select * into v_job from public.jobs where id = v_neg.job_id for update;
  v_side := public.my_side(v_job);
  if v_side is null then raise exception 'You are not part of this job'; end if;
  if v_neg.status <> 'agreed' then raise exception 'There is no deal waiting for approval'; end if;

  if v_side = 'contractor' then
    update public.negotiations set contractor_approved_at = now() where id = v_neg.id returning * into v_neg;
  else
    update public.negotiations set customer_approved_at = now() where id = v_neg.id returning * into v_neg;
  end if;

  if v_neg.contractor_approved_at is not null and v_neg.customer_approved_at is not null then
    update public.negotiations set status = 'approved' where id = v_neg.id;
    update public.jobs set status = 'signing' where id = v_job.id;
    return 'approved';
  end if;
  return 'waiting';
end;
$$;

-- Turn down the deal. The job goes back to pricing so either side can change
-- their limit and negotiate again.
create or replace function public.decline_deal(p_negotiation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_neg public.negotiations;
  v_job public.jobs;
begin
  select * into v_neg from public.negotiations where id = p_negotiation_id for update;
  if not found then raise exception 'Negotiation not found'; end if;
  select * into v_job from public.jobs where id = v_neg.job_id for update;
  if public.my_side(v_job) is null then raise exception 'You are not part of this job'; end if;
  if v_neg.status <> 'agreed' then raise exception 'There is no deal waiting for approval'; end if;

  update public.negotiations
    set status = 'declined', declined_by = auth.uid(), completed_at = coalesce(completed_at, now())
    where id = v_neg.id;
  update public.jobs set status = 'pricing' where id = v_job.id;
end;
$$;

revoke all on function public.confirm_scope(uuid, integer) from public;
revoke all on function public.set_private_limit(uuid, bigint) from public;
revoke all on function public.approve_deal(uuid) from public;
revoke all on function public.decline_deal(uuid) from public;
grant execute on function public.confirm_scope(uuid, integer) to authenticated;
grant execute on function public.set_private_limit(uuid, bigint) to authenticated;
grant execute on function public.approve_deal(uuid) to authenticated;
grant execute on function public.decline_deal(uuid) to authenticated;
