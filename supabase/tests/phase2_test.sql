-- Phase 2: scope, price range, private limits, negotiation.
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a2', 'cora@example.com', '{"full_name":"Cora Contractor"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'hugo@example.com', '{"full_name":"Hugo Homeowner"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'eve@example.com', '{"full_name":"Eve Outsider"}');
update profiles set role = 'contractor' where id = '00000000-0000-0000-0000-0000000000a2';
update profiles set role = 'customer' where id = '00000000-0000-0000-0000-0000000000b2';
insert into businesses (id, owner_id, name, trade) values
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'Cora Builds', 'Bathroom');
insert into jobs (id, business_id, contractor_id, customer_id, title, trade, status) values
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'Bathroom refresh', 'Bathroom', 'scoping');
-- The Scope Agent (server) writes the first scope.
insert into scopes (job_id, customer_request, summary, items) values
  ('20000000-0000-0000-0000-000000000002', 'New vanity and tile', 'Refresh the hall bathroom',
   '[{"area":"Bathroom","task":"Replace vanity","details":"36 inch"}]');

create or replace function pg_temp.act_as(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;
create or replace function pg_temp.expect_error(sql text, msg text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FAILED (no error): %', msg;
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok: % (%)', msg, sqlerrm;
end $$;

-- Customer confirms, then contractor edits: the confirmation is cleared.
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check(confirm_scope('20000000-0000-0000-0000-000000000002', 1) = 'waiting', 'customer confirms scope v1');
select pg_temp.expect_error($$update scopes set customer_confirmed_at = now()$$, 'people cannot set confirmations directly');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
update scopes set items = items || '[{"area":"Bathroom","task":"Retile floor","details":"40 sq ft"}]'::jsonb;
select pg_temp.check((select version from scopes) = 2, 'edit bumps the scope version');
select pg_temp.check((select customer_confirmed_at from scopes) is null, 'edit clears the earlier confirmation');
select pg_temp.expect_error($$select confirm_scope('20000000-0000-0000-0000-000000000002', 1)$$, 'confirming a stale version fails');
select pg_temp.check(confirm_scope('20000000-0000-0000-0000-000000000002', 2) = 'waiting', 'contractor confirms v2');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select pg_temp.check((select count(*) from scopes) = 0, 'outsider cannot read the scope');
select pg_temp.expect_error($$select confirm_scope('20000000-0000-0000-0000-000000000002', 2)$$, 'outsider cannot confirm');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_error($$select set_private_limit('20000000-0000-0000-0000-000000000002', 900000)$$, 'limits wait for pricing');
select pg_temp.check(confirm_scope('20000000-0000-0000-0000-000000000002', 2) = 'pricing', 'both confirmed starts pricing');
update scopes set summary = 'sneaky change';
select pg_temp.check((select summary from scopes) = 'Refresh the hall bathroom', 'summary unchanged after pricing');
select pg_temp.expect_error($$select set_private_limit('20000000-0000-0000-0000-000000000002', 900000)$$, 'limits wait for the price range');
reset role;

-- Server writes the price range.
insert into price_ranges (job_id, low_cents, high_cents, scope_version) values
  ('20000000-0000-0000-0000-000000000002', 700000, 1000000, 2);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check(set_private_limit('20000000-0000-0000-0000-000000000002', 950000) = false, 'customer sets a max; contractor has not yet');
select pg_temp.check((select count(*) from private_limits) = 1, 'customer sees own limit');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check((select count(*) from private_limits) = 0, 'contractor cannot see the customer limit');
select pg_temp.check(set_private_limit('20000000-0000-0000-0000-000000000002', 800000) = true, 'both limits set');
select pg_temp.check((select count(*) from private_limits) = 1, 'contractor sees only own limit');
select pg_temp.expect_error($$insert into negotiations (job_id) values ('20000000-0000-0000-0000-000000000002')$$, 'people cannot create negotiations');
reset role;

-- Server runs the negotiation and reaches a deal.
insert into negotiations (id, job_id, status, final_cents) values
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'agreed', 875000);
insert into offers (negotiation_id, round, side, amount_cents, message) values
  ('30000000-0000-0000-0000-000000000002', 1, 'contractor', 980000, 'Opening offer'),
  ('30000000-0000-0000-0000-000000000002', 1, 'customer', 780000, 'Counter');
update jobs set status = 'negotiating' where id = '20000000-0000-0000-0000-000000000002';

select pg_temp.act_as('00000000-0000-0000-0000-0000000000c2');
select pg_temp.check((select count(*) from offers) = 0, 'outsider cannot read offers');
select pg_temp.expect_error($$select approve_deal('30000000-0000-0000-0000-000000000002')$$, 'outsider cannot approve');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select pg_temp.check((select count(*) from offers) = 2, 'customer reads offers');
select pg_temp.check(approve_deal('30000000-0000-0000-0000-000000000002') = 'waiting', 'customer approves');
reset role;

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a2');
select pg_temp.check(approve_deal('30000000-0000-0000-0000-000000000002') = 'approved', 'contractor approves; deal approved');
select pg_temp.check((select status from jobs where id = '20000000-0000-0000-0000-000000000002') = 'signing', 'job moves to signing');
select pg_temp.expect_error($$select decline_deal('30000000-0000-0000-0000-000000000002')$$, 'approved deal cannot be declined');
reset role;

-- Decline path on a second job.
insert into jobs (id, business_id, contractor_id, customer_id, title, trade, status) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000b2', 'Deck repair', 'Decks and fences', 'negotiating');
insert into negotiations (id, job_id, status, final_cents) values
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000003', 'agreed', 400000);
select pg_temp.act_as('00000000-0000-0000-0000-0000000000b2');
select decline_deal('30000000-0000-0000-0000-000000000003');
select pg_temp.check((select status from jobs where id = '20000000-0000-0000-0000-000000000003') = 'pricing', 'decline returns the job to pricing');
reset role;

\echo 'All Phase 2 database checks passed.'
