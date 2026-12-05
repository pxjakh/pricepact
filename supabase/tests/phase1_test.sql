-- Run with scripts/test-db.sh. Any failed assertion raises and stops the run.
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'casey@example.com', '{"full_name":"Casey Contractor"}'),
  ('00000000-0000-0000-0000-00000000000b', 'hana@example.com', '{"full_name":"Hana Homeowner"}'),
  ('00000000-0000-0000-0000-00000000000c', 'mallory@example.com', '{"full_name":"Mallory Stranger"}');

create or replace function pg_temp.act_as(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;

create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- Contractor sets role and creates a business and a job.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update profiles set role = 'contractor' where id = auth.uid();
insert into businesses (owner_id, name, trade, service_area) values (auth.uid(), 'Casey Renovations', 'Kitchen', 'Austin, TX');
insert into jobs (business_id, contractor_id, title, trade, address)
  select id, auth.uid(), 'Kitchen remodel', 'Kitchen', '12 Oak St' from businesses where owner_id = auth.uid();
insert into invites (job_id) select id from jobs;
select pg_temp.check((select status from jobs) = 'invited', 'creating an invite marks the job invited');
select pg_temp.check((select count(*) from profiles) = 1, 'contractor sees only own profile before anyone joins');
reset role;

-- A stranger can't see the job or the invite.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from jobs) = 0, 'stranger sees no jobs');
select pg_temp.check((select count(*) from invites) = 0, 'stranger sees no invites');
select pg_temp.check((select count(*) from businesses) = 0, 'stranger sees no businesses');
reset role;

-- The homeowner opens the invite and accepts it.
select set_config('pp.token', (select token from invites limit 1), false);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select state from get_invite(current_setting('pp.token'))) = 'open', 'invite preview shows open');
select pg_temp.check((select business_name from get_invite(current_setting('pp.token'))) = 'Casey Renovations', 'invite preview shows the business');
select accept_invite(current_setting('pp.token'));
select pg_temp.check((select status from jobs) = 'scoping', 'accepted job moves to scoping');
select pg_temp.check((select role from profiles where id = auth.uid()) = 'customer', 'homeowner became a customer');
select pg_temp.check((select count(*) from businesses) = 1, 'customer can read the hired business');
select pg_temp.check((select count(*) from profiles) = 2, 'customer can read the contractor profile');
reset role;

-- The stranger can't reuse the link.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform accept_invite(current_setting('pp.token'));
  raise exception 'FAILED: reused invite was accepted';
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok: reused invite rejected (%)', sqlerrm;
end $$;
reset role;

-- The contractor can no longer edit the job directly.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
update jobs set title = 'Changed after customer joined';
select pg_temp.check((select title from jobs) = 'Kitchen remodel', 'job is locked once the customer joins');
-- Role can't be switched.
do $$ begin
  update profiles set role = 'customer' where id = auth.uid();
  raise exception 'FAILED: role changed';
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok: role is locked (%)', sqlerrm;
end $$;
reset role;

-- A customer can't create a business.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
do $$ begin
  insert into businesses (owner_id, name, trade) values (auth.uid(), 'Fake Co', 'Other');
  raise exception 'FAILED: customer created a business';
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok: customer cannot create a business';
end $$;
reset role;

\echo 'All Phase 1 database checks passed.'
