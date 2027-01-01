-- Let a signed-in member change ONLY their own phone number.
--
-- Direct writes to public.profiles stay revoked (see 20270101000001). This RPC
-- takes no user id and touches no other field, so house and is_bit stay
-- server-managed. Idempotent: safe to run more than once.
create or replace function public.update_own_phone(p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_phone text;
begin
  if v_user_id is null or not exists (
    select 1 from auth.users u
    where u.id = v_user_id and u.email_confirmed_at is not null
  ) then
    raise exception 'Verified account required' using errcode = '42501';
  end if;

  -- Same rule as isValidPhone in src/lib/input-safety.ts.
  if p_phone is null or p_phone !~ '^\+?[0-9]{10,15}$' then
    raise exception 'Invalid phone number' using errcode = '22023';
  end if;

  update public.profiles
  set phone = p_phone, updated_at = timezone('utc', now())
  where id = v_user_id
  returning phone into v_phone;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  return v_phone;
end;
$$;

revoke all on function public.update_own_phone(text) from public, anon;
grant execute on function public.update_own_phone(text) to authenticated;
