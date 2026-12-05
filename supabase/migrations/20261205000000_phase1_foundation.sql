-- PricePact Phase 1: profiles, businesses, jobs and invites.
-- Every table has row-level security (RLS) on. Nothing is readable unless a policy allows it.

create type public.user_role as enum ('contractor', 'customer');
create type public.job_status as enum (
  'draft', 'invited', 'scoping', 'pricing', 'negotiating', 'signing', 'active', 'completed', 'cancelled'
);

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on sign-up.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.user_role,
  phone text,
  created_at timestamptz not null default now(),
  constraint full_name_length check (char_length(full_name) <= 120)
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A user may pick their role once. After that it is fixed, so a customer can't
-- quietly turn into a contractor on an existing job.
create or replace function public.lock_role()
returns trigger
language plpgsql
as $$
begin
  if old.role is not null and new.role is distinct from old.role then
    raise exception 'Role cannot be changed once set';
  end if;
  return new;
end;
$$;

create trigger profiles_lock_role
  before update on public.profiles
  for each row execute function public.lock_role();

-- ---------------------------------------------------------------------------
-- businesses: a contractor's business. One owner, crew names stored as text.
-- ---------------------------------------------------------------------------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  trade text not null,
  service_area text not null default '',
  license_number text,
  insurance_provider text,
  crew text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- jobs: one renovation job between a business and (once invited) a customer.
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  contractor_id uuid not null references public.profiles (id) on delete cascade,
  customer_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  address text not null default '' check (char_length(address) <= 300),
  trade text not null,
  status public.job_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_is_not_contractor check (customer_id is null or customer_id <> contractor_id)
);

create index jobs_contractor_idx on public.jobs (contractor_id);
create index jobs_customer_idx on public.jobs (customer_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger jobs_touch before update on public.jobs
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- invites: a link the contractor sends to the customer.
-- ---------------------------------------------------------------------------
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  customer_email text,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index invites_job_idx on public.invites (job_id);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;
alter table public.jobs enable row level security;
alter table public.invites enable row level security;

-- Helper: is the caller one of the two people on a job?
create or replace function public.is_job_party(p_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id and auth.uid() in (j.contractor_id, j.customer_id)
  );
$$;

-- profiles
create policy "read own profile" on public.profiles
  for select using (id = auth.uid());
create policy "read profiles of people I share a job with" on public.profiles
  for select using (
    exists (
      select 1 from public.jobs j
      where (j.contractor_id = auth.uid() and j.customer_id = profiles.id)
         or (j.customer_id = auth.uid() and j.contractor_id = profiles.id)
    )
  );
create policy "update own profile" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- businesses
create policy "owner manages business" on public.businesses
  for all using (owner_id = auth.uid()) with check (
    owner_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'contractor')
  );
create policy "customers read businesses they hired" on public.businesses
  for select using (
    exists (select 1 from public.jobs j where j.business_id = businesses.id and j.customer_id = auth.uid())
  );

-- jobs
create policy "contractor reads own jobs" on public.jobs
  for select using (contractor_id = auth.uid());
create policy "customer reads own jobs" on public.jobs
  for select using (customer_id = auth.uid());
create policy "contractor creates jobs for own business" on public.jobs
  for insert with check (
    contractor_id = auth.uid()
    and customer_id is null
    and exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid())
  );
-- Contractors edit details only before a customer joins. Later changes go through
-- the agreement and change-order flow (Phase 3), never a direct edit.
create policy "contractor edits draft jobs" on public.jobs
  for update using (contractor_id = auth.uid() and customer_id is null)
  with check (contractor_id = auth.uid() and customer_id is null);
create policy "contractor deletes draft jobs" on public.jobs
  for delete using (contractor_id = auth.uid() and customer_id is null);

-- invites
create policy "contractor manages invites for own jobs" on public.invites
  for all using (
    exists (select 1 from public.jobs j where j.id = invites.job_id and j.contractor_id = auth.uid())
  ) with check (
    exists (select 1 from public.jobs j where j.id = invites.job_id and j.contractor_id = auth.uid() and j.customer_id is null)
  );

-- ---------------------------------------------------------------------------
-- RPCs for the invite flow. The customer can't read the job before joining,
-- so these run as security definer and return only what the landing page needs.
-- ---------------------------------------------------------------------------
create or replace function public.get_invite(p_token text)
returns table (
  job_title text,
  job_trade text,
  job_address text,
  business_name text,
  contractor_name text,
  license_number text,
  insurance_provider text,
  state text
)
language sql
stable
security definer
set search_path = public
as $$
  select j.title, j.trade, j.address, b.name, p.full_name, b.license_number, b.insurance_provider,
    case
      when i.accepted_at is not null then 'accepted'
      when i.expires_at < now() then 'expired'
      when j.status = 'cancelled' then 'cancelled'
      else 'open'
    end
  from public.invites i
  join public.jobs j on j.id = i.job_id
  join public.businesses b on b.id = j.business_id
  join public.profiles p on p.id = j.contractor_id
  where i.token = p_token;
$$;

create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites;
  v_job public.jobs;
  v_role public.user_role;
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept this invite';
  end if;

  select * into v_invite from public.invites where token = p_token for update;
  if not found then
    raise exception 'This invite link is not valid';
  end if;
  if v_invite.accepted_at is not null then
    if v_invite.accepted_by = auth.uid() then
      return v_invite.job_id; -- already joined, just open it
    end if;
    raise exception 'This invite was already used';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'This invite has expired. Ask the contractor for a new link';
  end if;

  select * into v_job from public.jobs where id = v_invite.job_id for update;
  if v_job.contractor_id = auth.uid() then
    raise exception 'You cannot accept an invite to your own job';
  end if;
  if v_job.customer_id is not null or v_job.status = 'cancelled' then
    raise exception 'This job is no longer open';
  end if;

  select role into v_role from public.profiles where id = auth.uid();
  if v_role is null then
    update public.profiles set role = 'customer' where id = auth.uid();
  elsif v_role <> 'customer' then
    raise exception 'Only customer accounts can accept a job invite';
  end if;

  update public.jobs set customer_id = auth.uid(), status = 'scoping' where id = v_job.id;
  update public.invites set accepted_at = now(), accepted_by = auth.uid() where id = v_invite.id;
  -- Other unused invites for the same job stop working.
  update public.invites set expires_at = now()
    where job_id = v_job.id and id <> v_invite.id and accepted_at is null;

  return v_job.id;
end;
$$;

-- Creating an invite moves a draft job to "invited".
create or replace function public.mark_job_invited()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.jobs set status = 'invited' where id = new.job_id and status = 'draft';
  return new;
end;
$$;

create trigger invites_mark_job after insert on public.invites
  for each row execute function public.mark_job_invited();

revoke all on function public.get_invite(text) from public;
revoke all on function public.accept_invite(text) from public;
grant execute on function public.get_invite(text) to anon, authenticated;
grant execute on function public.accept_invite(text) to authenticated;
