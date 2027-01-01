-- Lock down public.profiles and move privileged fields to server-managed RPCs.
--
-- Fixes reported vulnerabilities:
--   1. Public read leak: drops all permissive SELECT policies (e.g. USING (true))
--      and restricts SELECT strictly to the authenticated owner (auth.uid() = id).
--   2. Protected column tampering (house, is_bit): revokes direct INSERT/UPDATE/DELETE
--      from anon and authenticated, removes write policies, and adds a defense-in-depth
--      BEFORE INSERT/UPDATE trigger blocking anon/authenticated changes to id, house,
--      is_bit, and created_at.
--   3. Preserves app functionality safely via two narrow SECURITY DEFINER RPCs:
--      - public.ensure_own_profile(): creates/repairs ONLY the caller's own row,
--        computes is_bit strictly from verified auth.users.email (never from client
--        payloads or user_metadata), and assigns a balanced random house once.
--      - public.get_common_room_members(p_page): returns ONLY (full_name, house) for
--        the caller's own assigned house (no phone, college, email, id, or is_bit).
--
-- IMPORTANT:
--   - Also audit existing rows before/after running (queries at bottom of this file).
--   - Keep public.is_bit_patna_email() aligned with src/lib/bit-email.ts if you ever
--     add entries to BIT_EMAIL_ALLOWLIST.
--   - External event/delegate backends must ALSO derive BIT eligibility from the
--     verified user email (not from a user-writable field).

create table if not exists public.profiles (
  id uuid references auth.users (id) on delete cascade primary key,
  full_name text,
  college text,
  phone text,
  house text,
  is_bit boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

-- Ensure expected columns exist on older deployments.
alter table public.profiles
  add column if not exists house text,
  add column if not exists is_bit boolean not null default false,
  add column if not exists created_at timestamptz not null default timezone('utc', now()),
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

create index if not exists idx_profiles_house on public.profiles (house);

-- Canonical BIT Patna student email check (kept in sync with src/lib/bit-email.ts).
create or replace function public.is_bit_patna_email(p_email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    lower(btrim(p_email)) ~ '^[a-z]*15[0-9]{3}\.2[0-9]@bitmesra\.ac\.in$',
    false
  );
$$;

-- Normalize legacy house values (matches houseFromValue in src/lib/houses.ts).
create or replace function public.normalize_house(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when v in ('gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff') then v
    else null
  end
  from (
    select regexp_replace(
      regexp_replace(lower(btrim(coalesce(p_value, ''))), '^house\s+', ''),
      '\s+',
      '_',
      'g'
    ) as v
  ) s;
$$;

-- Defense-in-depth trigger: keep updated_at fresh and prevent anon/authenticated
-- callers from mutating protected fields even if a table grant is added later.
create or replace function public.profiles_protect_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.is_bit is distinct from false and new.is_bit is not null then
        raise exception 'is_bit is managed by the server' using errcode = '42501';
      end if;
      if new.house is not null then
        raise exception 'house is assigned by the server' using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.id is distinct from old.id
         or new.is_bit is distinct from old.is_bit
         or new.house is distinct from old.house
         or new.created_at is distinct from old.created_at then
        raise exception 'Protected profile fields cannot be modified directly' using errcode = '42501';
      end if;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := timezone('utc', now());
  end if;

  return new;
end;
$$;

drop trigger if exists trigger_profiles_protect_fields on public.profiles;
create trigger trigger_profiles_protect_fields
  before insert or update on public.profiles
  for each row execute function public.profiles_protect_fields();

-- Enable RLS and drop EVERY existing policy on public.profiles so no stale
-- permissive policy (OR-combined in Postgres) can remain active.
alter table public.profiles enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy if exists %I on public.profiles', pol.policyname);
  end loop;
end;
$$;

-- Only signed-in users may read their own row. No anon access and no direct writes.
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;

-- Retire legacy assign_balanced_house(uuid), which accepted an arbitrary user id.
do $$
begin
  if to_regprocedure('public.assign_balanced_house(uuid)') is not null then
    revoke all on function public.assign_balanced_house(uuid) from public, anon, authenticated;
    drop function public.assign_balanced_house(uuid);
  end if;
end;
$$;

-- Safely create or repair ONLY the caller's own profile row.
-- Accepts NO client-supplied user_id, house, or is_bit arguments.
create or replace function public.ensure_own_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_confirmed_at timestamptz;
  v_meta jsonb;
  v_is_bit boolean;
  v_profile public.profiles%rowtype;
  v_result public.profiles%rowtype;
  v_has_profile boolean := false;
  v_house text;
  v_full_name text;
  v_college text;
  v_phone text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select u.email, u.email_confirmed_at, coalesce(u.raw_user_meta_data, '{}'::jsonb)
    into v_email, v_confirmed_at, v_meta
  from auth.users u
  where u.id = v_user_id;

  if not found or v_confirmed_at is null then
    raise exception 'Verified account required' using errcode = '42501';
  end if;

  v_is_bit := public.is_bit_patna_email(v_email);

  select * into v_profile
  from public.profiles p
  where p.id = v_user_id
  for update;
  v_has_profile := found;

  if v_has_profile then
    v_house := public.normalize_house(v_profile.house);
  end if;

  -- Serialize balanced assignment across concurrent first-time logins.
  if v_house is null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('technika:house_assignment'));

    with canonical_houses as (
      select unnest(array['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) as house_name
    ),
    house_counts as (
      select ch.house_name, count(p.id) as total_members
      from canonical_houses ch
      left join public.profiles p
        on public.normalize_house(p.house) = ch.house_name
      group by ch.house_name
    ),
    min_stat as (
      select min(total_members) as min_count from house_counts
    )
    select hc.house_name
      into v_house
    from house_counts hc
    cross join min_stat ms
    where hc.total_members = ms.min_count
    order by random()
    limit 1;

    if v_house is null then
      v_house := (array['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'])[floor(random() * 4 + 1)];
    end if;
  end if;

  v_full_name := left(
    coalesce(
      nullif(btrim(case when v_has_profile then v_profile.full_name else null end), ''),
      nullif(btrim(coalesce(v_meta->>'full_name', v_meta->>'display_name', v_meta->>'name', '')), ''),
      nullif(btrim(split_part(coalesce(v_email, ''), '@', 1)), ''),
      'Wizard'
    ),
    120
  );
  v_college := left(
    coalesce(
      nullif(btrim(case when v_has_profile then v_profile.college else null end), ''),
      nullif(btrim(coalesce(v_meta->>'college', '')), ''),
      ''
    ),
    120
  );
  v_phone := left(
    coalesce(
      nullif(btrim(case when v_has_profile then v_profile.phone else null end), ''),
      nullif(btrim(coalesce(v_meta->>'phone', '')), ''),
      ''
    ),
    20
  );

  insert into public.profiles as p (
    id,
    full_name,
    college,
    phone,
    house,
    is_bit,
    updated_at
  )
  values (
    v_user_id,
    v_full_name,
    v_college,
    v_phone,
    v_house,
    v_is_bit,
    timezone('utc', now())
  )
  on conflict (id) do update
  set
    full_name = coalesce(nullif(btrim(p.full_name), ''), excluded.full_name),
    college = coalesce(nullif(btrim(p.college), ''), excluded.college),
    phone = coalesce(nullif(btrim(p.phone), ''), excluded.phone),
    house = coalesce(public.normalize_house(p.house), excluded.house),
    is_bit = excluded.is_bit,
    updated_at = timezone('utc', now())
  returning p.*
  into v_result;

  return jsonb_build_object(
    'id', v_result.id,
    'full_name', v_result.full_name,
    'college', v_result.college,
    'phone', v_result.phone,
    'house', v_result.house,
    'is_bit', v_result.is_bit,
    'created_at', v_result.created_at
  );
end;
$$;

-- Safe house directory RPC for the Common Room.
-- Returns ONLY non-PII (full_name, house) for the caller's own assigned house.
create or replace function public.get_common_room_members(p_page integer default 0)
returns table (
  full_name text,
  house text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_house text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_page is null or p_page < 0 or p_page > 1000 then
    raise exception 'Invalid directory page' using errcode = '22023';
  end if;

  select public.normalize_house(p.house)
    into v_house
  from public.profiles p
  where p.id = v_user_id;

  if v_house is null then
    raise exception 'No house assigned' using errcode = '42501';
  end if;

  return query
  select
    coalesce(nullif(btrim(p.full_name), ''), 'House member') as full_name,
    v_house as house
  from public.profiles p
  where public.normalize_house(p.house) = v_house
  order by p.full_name asc nulls last, p.id asc
  limit 25 offset (p_page * 24);
end;
$$;

-- Lock down function execute grants strictly.
revoke all on function public.is_bit_patna_email(text) from public, anon, authenticated;
revoke all on function public.normalize_house(text) from public, anon, authenticated;
revoke all on function public.profiles_protect_fields() from public, anon, authenticated;

revoke all on function public.ensure_own_profile() from public, anon;
grant execute on function public.ensure_own_profile() to authenticated;

revoke all on function public.get_common_room_members(integer) from public, anon;
grant execute on function public.get_common_room_members(integer) to authenticated;

-- Audit & optional repair queries (run manually in Supabase SQL Editor after review):
--
-- 1) Find accounts where is_bit is true without a matching BIT Patna email:
--    select p.id, u.email, p.full_name, p.college, p.house, p.is_bit, p.updated_at
--    from public.profiles p
--    join auth.users u on u.id = p.id
--    where p.is_bit = true
--      and not public.is_bit_patna_email(u.email);
--
-- 2) Reset all profiles.is_bit values to match verified auth.users.email:
--    update public.profiles p
--    set is_bit = (u.email_confirmed_at is not null and public.is_bit_patna_email(u.email)),
--        updated_at = timezone('utc', now())
--    from auth.users u
--    where u.id = p.id
--      and p.is_bit is distinct from (u.email_confirmed_at is not null and public.is_bit_patna_email(u.email));
