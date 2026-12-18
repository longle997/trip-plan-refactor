-- TripPlan schema, designed for a trusted server. Browser roles have no access.
-- Apply on a new Supabase project after reviewing supabase/README.md.
begin;

create schema if not exists trip_plan;
revoke all on schema trip_plan from public, anon, authenticated;
grant usage on schema trip_plan to service_role;

create table trip_plan.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  schedule_mode text not null check (schedule_mode in ('parts', 'hourly')),
  revision bigint not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trips_owner_idx on trip_plan.trips(owner_id);

create table trip_plan.trip_editors (
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (trip_id, user_id)
);
create index trip_editors_user_idx on trip_plan.trip_editors(user_id);

-- Hash a CSPRNG-generated token in the backend; never insert the token itself.
create table trip_plan.view_links (
  trip_id uuid primary key references trip_plan.trips(id) on delete cascade,
  token_sha256 bytea not null check (octet_length(token_sha256) = 32),
  rotated_at timestamptz not null default now()
);

-- Store only metadata and object keys; image bytes live in private object storage.
create table trip_plan.assets (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  object_key text not null unique check (length(btrim(object_key)) > 0),
  original_name text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/gif')),
  size_bytes bigint not null check (size_bytes between 1 and 8388608),
  created_at timestamptz not null default now(),
  unique (trip_id, id)
);
-- Durable outbox survives trip deletion. A trusted worker deletes objects and
-- removes processed rows; object keys must never be reused across uploads.
create table trip_plan.storage_cleanup_queue (
  id bigint generated always as identity primary key,
  object_key text not null unique,
  enqueued_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text
);
create function trip_plan.enqueue_asset_cleanup()
returns trigger language plpgsql security invoker set search_path = pg_catalog, trip_plan as $$
begin
  insert into trip_plan.storage_cleanup_queue(object_key) values (old.object_key)
  on conflict (object_key) do nothing;
  return old;
end;
$$;
revoke all on function trip_plan.enqueue_asset_cleanup() from public, anon, authenticated;
create trigger queue_removed_asset after delete on trip_plan.assets
for each row execute function trip_plan.enqueue_asset_cleanup();

create table trip_plan.trip_covers (
  trip_id uuid primary key references trip_plan.trips(id) on delete cascade,
  asset_id uuid not null,
  foreign key (trip_id, asset_id) references trip_plan.assets(trip_id, id)
);

create table trip_plan.days (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  day_date date,
  unique (trip_id, id),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.activities (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  day_id uuid not null,
  position integer not null check (position >= 0),
  part text not null check (part in ('Morning', 'Afternoon', 'Night')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  detail text not null default '' check (char_length(detail) <= 160),
  location text not null default '' check (char_length(location) <= 160),
  map_url text not null default '',
  start_time time,
  note text not null default '',
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  foreign key (trip_id, day_id) references trip_plan.days(trip_id, id) on delete cascade,
  unique (trip_id, id),
  unique (day_id, position) deferrable initially immediate
);

-- section_key is 'itinerary', 'people', 'expenses', 'hotel', 'transit',
-- 'rentalVehicles', or a stable custom-section identifier chosen by the backend.
create table trip_plan.sections (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  section_key text not null check (length(btrim(section_key)) > 0),
  name text not null default '',
  position integer not null check (position >= 0),
  is_custom boolean not null default false,
  unique (trip_id, id),
  unique (trip_id, section_key),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.custom_columns (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  section_id uuid not null,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  kind text not null check (kind in ('text', 'time', 'selection', 'location')),
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array'),
  foreign key (trip_id, section_id) references trip_plan.sections(trip_id, id) on delete cascade,
  unique (section_id, position) deferrable initially immediate
);
create table trip_plan.custom_rows (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  section_id uuid not null,
  position integer not null check (position >= 0),
  name text not null default '',
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  foreign key (trip_id, section_id) references trip_plan.sections(trip_id, id) on delete cascade,
  unique (section_id, position) deferrable initially immediate
);

create table trip_plan.people (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 40),
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  amount bigint not null check (amount between 1 and 9007199254740991),
  payer text not null check (char_length(btrim(payer)) between 1 and 120),
  expense_date date,
  notes text not null default '' check (char_length(notes) <= 500),
  receipt_asset_id uuid,
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  foreign key (trip_id, receipt_asset_id) references trip_plan.assets(trip_id, id),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.hotels (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  location text not null check (char_length(btrim(location)) between 1 and 160),
  phone text not null default '' check (char_length(phone) <= 40),
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  unique (trip_id, id),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.hotel_photos (
  trip_id uuid not null,
  hotel_id uuid not null,
  asset_id uuid not null,
  position integer not null check (position >= 0),
  primary key (hotel_id, asset_id),
  foreign key (trip_id, hotel_id) references trip_plan.hotels(trip_id, id) on delete cascade,
  foreign key (trip_id, asset_id) references trip_plan.assets(trip_id, id),
  unique (hotel_id, position) deferrable initially immediate
);
create table trip_plan.hotel_votes (
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  voter_id uuid not null references auth.users(id) on delete cascade,
  hotel_id uuid not null,
  primary key (trip_id, voter_id),
  foreign key (trip_id, hotel_id) references trip_plan.hotels(trip_id, id) on delete cascade
);
create table trip_plan.transit (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  mode text not null check (mode in ('Plane', 'Car')),
  start_time time not null,
  arrival_time time,
  pickup text not null check (char_length(btrim(pickup)) between 1 and 160),
  phone text not null default '' check (char_length(phone) <= 40),
  transit_date date,
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.rental_vehicles (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 40),
  location text not null default '' check (char_length(location) <= 160),
  pickup_date date,
  return_date date,
  custom_values jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_values) = 'object'),
  unique (trip_id, position) deferrable initially immediate
);
create table trip_plan.funds (
  trip_id uuid primary key references trip_plan.trips(id) on delete cascade,
  initial_amount bigint not null check (initial_amount between 0 and 9007199254740991)
);
create function trip_plan.prevent_fund_initial_change()
returns trigger language plpgsql security invoker set search_path = pg_catalog, trip_plan as $$
begin
  if new.initial_amount is distinct from old.initial_amount then
    raise exception 'initial fund amount cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function trip_plan.prevent_fund_initial_change() from public, anon, authenticated;
create trigger immutable_initial_fund before update of initial_amount on trip_plan.funds
for each row execute function trip_plan.prevent_fund_initial_change();
create table trip_plan.fund_additions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.funds(trip_id) on delete cascade,
  position integer not null check (position >= 0),
  amount bigint not null check (amount between 1 and 9007199254740991),
  unique (trip_id, position) deferrable initially immediate
);
-- numeric sums avoid bigint aggregate overflow; serialize totals as decimal strings.
create view trip_plan.fund_balances as
select f.trip_id, f.initial_amount,
  coalesce(a.total, 0::numeric) as additions,
  coalesce(e.total, 0::numeric) as spending,
  f.initial_amount::numeric + coalesce(a.total, 0::numeric) - coalesce(e.total, 0::numeric) as balance
from trip_plan.funds f
left join lateral (select sum(amount::numeric) as total from trip_plan.fund_additions where trip_id = f.trip_id) a on true
left join lateral (select sum(amount::numeric) as total from trip_plan.expenses where trip_id = f.trip_id) e on true;

-- Defense in depth: no client policies; service_role is server-only and bypasses RLS.
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'trip_plan' and c.relkind in ('r', 'p') loop
    execute format('alter table trip_plan.%I enable row level security', r.relname);
  end loop;
end $$;
revoke all on all tables in schema trip_plan from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema trip_plan to service_role;
revoke all on all sequences in schema trip_plan from public, anon, authenticated;
grant usage, select on all sequences in schema trip_plan to service_role;

commit;
