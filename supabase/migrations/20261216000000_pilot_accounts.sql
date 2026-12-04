-- Pilot accounts: a platform admin gives one account a reduced platform (only
-- the pilot modules are visible) and/or the real AI while the rest of the
-- platform stays in test mode. Both are set by admins only; a coach can read
-- his own row but never change these columns (only full_name is updatable).

alter table public.coaches
  add column pilot boolean not null default false,
  add column real_ai boolean not null default false;

comment on column public.coaches.pilot is 'Pilot account: the app shows only the pilot modules (set by a platform admin).';
comment on column public.coaches.real_ai is 'The AI staff uses the real AI for this account, also when the platform is in test mode (set by a platform admin).';

-- admin_accounts() also returns the pilot settings (new return type).
drop function public.admin_accounts();
create function public.admin_accounts()
returns table (id uuid, email text, full_name text, plan_id uuid, pilot boolean, real_ai boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not a platform admin' using errcode = '42501';
  end if;
  return query
    select c.id, c.email, c.full_name, c.plan_id, c.pilot, c.real_ai
    from public.coaches c
    order by c.email;
end;
$$;

-- Set the pilot settings of an account.
create function public.admin_set_account_pilot(p_coach uuid, p_pilot boolean, p_real_ai boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'not a platform admin' using errcode = '42501';
  end if;
  update public.coaches
     set pilot = coalesce(p_pilot, false), real_ai = coalesce(p_real_ai, false)
   where id = p_coach;
  if not found then
    raise exception 'account not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.admin_accounts() from anon, public;
revoke execute on function public.admin_set_account_pilot(uuid, boolean, boolean) from anon, public;
grant execute on function public.admin_accounts() to authenticated;
grant execute on function public.admin_set_account_pilot(uuid, boolean, boolean) to authenticated;
