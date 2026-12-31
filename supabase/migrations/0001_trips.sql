create schema private;
grant usage on schema private to authenticated;

create table public.trips (
  id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  destination text not null default '' check (char_length(destination) <= 120),
  start_date date not null,
  end_date date not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  deleted_at timestamptz,
  rev bigint not null default 0,
  check (end_date >= start_date and end_date - start_date <= 60)
);

create table public.people (
  id uuid primary key,
  trip_id uuid not null references public.trips on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  user_id uuid references auth.users on delete set null,
  deleted_at timestamptz,
  rev bigint not null default 0
);
create unique index people_one_per_user on public.people (trip_id, user_id)
  where user_id is not null and deleted_at is null;
create index people_user on public.people (user_id);

create table public.stops (
  id uuid primary key,
  trip_id uuid not null references public.trips on delete cascade,
  day int check (day between 1 and 61),
  position double precision not null,
  name text not null check (char_length(name) between 1 and 120),
  note text not null default '' check (char_length(note) <= 1000),
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  deleted_at timestamptz,
  rev bigint not null default 0,
  check ((lat is null) = (lng is null))
);

create table public.expenses (
  id uuid primary key,
  trip_id uuid not null references public.trips on delete cascade,
  kind text not null check (kind in ('expense', 'payment')),
  title text not null check (char_length(title) between 1 and 80),
  amount bigint not null check (amount between 1 and 1000000000000),
  paid_by uuid not null,
  split jsonb not null check (jsonb_typeof(split) = 'object'),
  spent_on date not null,
  deleted_at timestamptz,
  rev bigint not null default 0
);

create index people_changes on public.people (trip_id, rev);
create index stops_changes on public.stops (trip_id, rev);
create index expenses_changes on public.expenses (trip_id, rev);

-- One counter per trip. Its row lock makes writes to a trip wait for each
-- other, so a phone that has seen rev 40 can never miss a later-arriving 39.
create table public.trip_clock (
  trip_id uuid primary key references public.trips on delete cascade
    deferrable initially deferred,
  rev bigint not null
);

create table public.trip_invites (
  trip_id uuid primary key references public.trips on delete cascade,
  code text not null unique,
  expires_at timestamptz not null
);

-- Who may open a trip -------------------------------------------------------

create function private.is_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips
    where id = target and owner_id = (select auth.uid())
  ) or exists (
    select 1 from public.people
    where trip_id = target and user_id = (select auth.uid()) and deleted_at is null
  );
$$;

-- Runs first on every write (triggers run in name order) --------------------

create function private.stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if tg_table_name = 'trips' then
    target := new.id;
    if tg_op = 'INSERT' then
      insert into public.trip_clock values (target, 1);
      new.rev := 1;
      return new;
    end if;
    if new.id <> old.id or new.owner_id <> old.owner_id then
      raise exception 'fixed_column';
    end if;
  else
    target := new.trip_id;
    if tg_op = 'UPDATE' and (new.id <> old.id or new.trip_id <> old.trip_id) then
      raise exception 'fixed_column';
    end if;
  end if;
  update public.trip_clock set rev = rev + 1 where trip_id = target
    returning rev into new.rev;
  if new.rev is null then raise exception 'trip_missing'; end if;
  return new;
end;
$$;

create trigger a_stamp before insert or update on public.trips
  for each row execute function private.stamp();
create trigger a_stamp before insert or update on public.people
  for each row execute function private.stamp();
create trigger a_stamp before insert or update on public.stops
  for each row execute function private.stamp();
create trigger a_stamp before insert or update on public.expenses
  for each row execute function private.stamp();

create function private.check_person() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if me is null then return new; end if; -- the database itself, not an app user
  select owner_id into owner from public.trips where id = new.trip_id;
  if new.user_id is not null and new.user_id <> me
     and (tg_op = 'INSERT' or new.user_id is distinct from old.user_id) then
    raise exception 'not_your_account';
  end if;
  if tg_op = 'UPDATE' and old.user_id is not null and old.user_id <> me and me <> owner
     and (new.user_id is distinct from old.user_id or new.deleted_at is distinct from old.deleted_at) then
    raise exception 'owner_only';
  end if;
  if tg_op = 'UPDATE' and new.deleted_at is not null and old.deleted_at is null then
    if old.user_id = owner then raise exception 'owner_stays'; end if;
    if exists (
      select 1 from public.expenses
      where trip_id = new.trip_id and deleted_at is null
        and (paid_by = new.id or split ? new.id::text)
    ) then raise exception 'person_in_use'; end if;
    delete from public.trip_invites where trip_id = new.trip_id;
  end if;
  return new;
end;
$$;
create trigger b_check before insert or update on public.people
  for each row execute function private.check_person();

create function private.check_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is not null then return new; end if;
  if exists (
    select 1 from jsonb_each(new.split) as part
    where jsonb_typeof(part.value) <> 'number' or part.value::text !~ '^[0-9]{1,13}$'
  ) then raise exception 'bad_split'; end if;
  if (select coalesce(sum(value::bigint), 0) from jsonb_each_text(new.split)) <> new.amount then
    raise exception 'bad_split';
  end if;
  if exists (
    select 1 from (
      select jsonb_object_keys(new.split) as id union select new.paid_by::text
    ) as used
    where not exists (
      select 1 from public.people as p
      where p.id::text = used.id and p.trip_id = new.trip_id and p.deleted_at is null
    )
  ) then raise exception 'unknown_person'; end if;
  return new;
end;
$$;
create trigger b_check before insert or update on public.expenses
  for each row execute function private.check_expense();

-- Row-level security --------------------------------------------------------

alter table public.trips enable row level security;
alter table public.people enable row level security;
alter table public.stops enable row level security;
alter table public.expenses enable row level security;
alter table public.trip_clock enable row level security;
alter table public.trip_invites enable row level security;

create policy "members read" on public.trips for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_member(id));
create policy "owner adds" on public.trips for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "owner edits" on public.trips for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "members read" on public.people for select to authenticated
  using (private.is_member(trip_id));
create policy "members add" on public.people for insert to authenticated
  with check (private.is_member(trip_id));
create policy "members edit" on public.people for update to authenticated
  using (private.is_member(trip_id));

create policy "members read" on public.stops for select to authenticated
  using (private.is_member(trip_id));
create policy "members add" on public.stops for insert to authenticated
  with check (private.is_member(trip_id));
create policy "members edit" on public.stops for update to authenticated
  using (private.is_member(trip_id));

create policy "members read" on public.expenses for select to authenticated
  using (private.is_member(trip_id));
create policy "members add" on public.expenses for insert to authenticated
  with check (private.is_member(trip_id));
create policy "members edit" on public.expenses for update to authenticated
  using (private.is_member(trip_id));

create policy "members read" on public.trip_clock for select to authenticated
  using (private.is_member(trip_id));

-- Supabase no longer opens new tables to the app by itself. Nothing is granted
-- to anon, and nobody gets DELETE: deleting means setting deleted_at.
revoke all on public.trips, public.people, public.stops, public.expenses,
  public.trip_clock, public.trip_invites from anon, authenticated;
grant select, insert, update on public.trips, public.people, public.stops,
  public.expenses to authenticated;
grant select on public.trip_clock to authenticated;

-- Invites -------------------------------------------------------------------

create function public.create_invite(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  new_code text := '';
  bytes bytea := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
  letters constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
begin
  if not exists (
    select 1 from public.trips
    where id = target and owner_id = auth.uid() and deleted_at is null
  ) then raise exception 'owner_only'; end if;
  -- Bytes 0-5 and 9-12 of a random uuid carry no fixed version bits.
  for i in 0..4 loop
    new_code := new_code
      || substr(letters, get_byte(bytes, i) % 32 + 1, 1)
      || substr(letters, get_byte(bytes, i + 16) % 32 + 1, 1);
  end loop;
  insert into public.trip_invites values (target, new_code, now() + interval '7 days')
    on conflict (trip_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return new_code;
end;
$$;

-- What someone holding the code sees before joining: no expenses, no places.
create function public.get_invite(invite text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'trip_id', t.id, 'name', t.name, 'start_date', t.start_date, 'end_date', t.end_date,
    'joined', private.is_member(t.id),
    'free_people', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
      from public.people as p
      where p.trip_id = t.id and p.user_id is null and p.deleted_at is null
    ), '[]'::jsonb))
  from public.trip_invites as i join public.trips as t on t.id = i.trip_id
  where i.code = upper(invite) and i.expires_at > now() and t.deleted_at is null;
$$;

-- Take over a name already in the trip (person), or add a new one (new_name).
create function public.join_trip(invite text, person uuid, new_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  if auth.uid() is null then raise exception 'sign_in_first'; end if;
  select i.trip_id into target
  from public.trip_invites as i join public.trips as t on t.id = i.trip_id
  where i.code = upper(invite) and i.expires_at > now() and t.deleted_at is null;
  if target is null then raise exception 'invite_invalid'; end if;
  if private.is_member(target) then return target; end if;
  if person is null then
    insert into public.people (id, trip_id, name, user_id)
      values (gen_random_uuid(), target, trim(new_name), auth.uid());
  else
    update public.people set user_id = auth.uid()
      where id = person and trip_id = target and user_id is null and deleted_at is null;
    if not found then raise exception 'name_taken'; end if;
  end if;
  return target;
end;
$$;

create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_member(uuid), public.create_invite(uuid),
  public.get_invite(text), public.join_trip(text, uuid, text),
  public.delete_my_account() to authenticated;

-- Phones listen to this one table, then fetch what changed.
alter publication supabase_realtime add table public.trip_clock;
