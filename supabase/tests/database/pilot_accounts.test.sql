-- Pilot accounts: only platform admins set pilot and real_ai; a coach reads
-- his own settings but cannot change them.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

create schema tests;
grant usage on schema tests to authenticated;
create function tests.create_user(p_email text) returns uuid language sql as $$
  insert into auth.users (id, email) values (gen_random_uuid(), p_email) returning id;
$$;
create function tests.id(p_email text) returns uuid language sql stable security definer as $$
  select id from auth.users where email = p_email;
$$;
create function tests.login(p_email text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', tests.id(p_email), 'role', 'authenticated')::text, true);
end;
$$;
create function tests.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;
grant execute on all functions in schema tests to authenticated;

select tests.create_user('admin@test.local');
select tests.create_user('pilot@test.local');
insert into public.platform_admins (coach_id) values (tests.id('admin@test.local'));

select tests.login('pilot@test.local');
select is((select pilot::text || ' ' || real_ai::text from public.coaches where id = tests.id('pilot@test.local')),
  'false false', 'a new account is no pilot and uses no real AI');
select throws_ok($$update public.coaches set pilot = true where id = tests.id('pilot@test.local')$$,
  '42501', null, 'a coach cannot make himself a pilot');
select throws_ok($$update public.coaches set real_ai = true where id = tests.id('pilot@test.local')$$,
  '42501', null, 'a coach cannot turn on the real AI for himself');
select throws_ok($$select public.admin_set_account_pilot(tests.id('pilot@test.local'), true, true)$$,
  '42501', null, 'a coach cannot use the admin function');
select tests.logout();

select tests.login('admin@test.local');
select lives_ok($$select public.admin_set_account_pilot(tests.id('pilot@test.local'), true, true)$$,
  'an admin sets the pilot settings');
select is((select pilot::text || ' ' || real_ai::text from public.admin_accounts() where email = 'pilot@test.local'),
  'true true', 'admin_accounts returns the pilot settings');
select throws_ok($$select public.admin_set_account_pilot(gen_random_uuid(), true, false)$$,
  'P0002', null, 'an unknown account is refused');
select lives_ok($$select public.admin_set_account_pilot(tests.id('pilot@test.local'), true, false)$$,
  'an admin turns the real AI off again');
select tests.logout();

select tests.login('pilot@test.local');
select is((select pilot::text || ' ' || real_ai::text from public.coaches where id = tests.id('pilot@test.local')),
  'true false', 'the pilot reads his own settings');
select tests.logout();

set local role anon;
select throws_ok($$select * from public.admin_accounts()$$, '42501', null, 'anon cannot list the accounts');

select * from finish();
rollback;
