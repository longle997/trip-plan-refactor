-- Polls are owned by trips and accessed only through the trusted backend.
-- Voter snapshots use account IDs without a cascading auth.users reference:
-- completed polls retain historical voters even when editor access is removed.
begin;

create table trip_plan.polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category text not null check (category in ('activity', 'hotel', 'transit', 'rentalVehicles')),
  completed boolean not null default false,
  options_locked boolean not null default false,
  created_at timestamptz not null default now(),
  unique (trip_id, id)
);
create index polls_trip_idx on trip_plan.polls(trip_id, created_at, id);

create table trip_plan.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references trip_plan.polls(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unique (poll_id, id),
  unique (poll_id, position) deferrable initially immediate
);

create table trip_plan.poll_members (
  poll_id uuid not null references trip_plan.polls(id) on delete cascade,
  user_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  email text not null check (char_length(btrim(email)) between 1 and 254),
  position integer not null check (position >= 0),
  primary key (poll_id, user_id),
  unique (poll_id, position) deferrable initially immediate
);

create table trip_plan.poll_ballots (
  poll_id uuid not null,
  user_id uuid not null,
  option_id uuid not null,
  primary key (poll_id, user_id),
  foreign key (poll_id, user_id) references trip_plan.poll_members(poll_id, user_id) on delete cascade,
  foreign key (poll_id, option_id) references trip_plan.poll_options(poll_id, id) on delete cascade
);

alter table trip_plan.polls enable row level security;
alter table trip_plan.poll_options enable row level security;
alter table trip_plan.poll_members enable row level security;
alter table trip_plan.poll_ballots enable row level security;
revoke all on trip_plan.polls, trip_plan.poll_options, trip_plan.poll_members, trip_plan.poll_ballots from public, anon, authenticated;
grant select, insert, update, delete on trip_plan.polls, trip_plan.poll_options, trip_plan.poll_members, trip_plan.poll_ballots to service_role;

commit;
