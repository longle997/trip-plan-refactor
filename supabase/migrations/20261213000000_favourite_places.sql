-- Yêu thích: check-in rows, food rows, and ordered menu images.
-- Existing trips gain an empty favourite section after transit when that
-- section exists, otherwise at the end. Other section rows keep their data.

begin;

create table trip_plan.check_ins (
  id uuid primary key,
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  place text not null check (char_length(btrim(place)) between 1 and 160),
  fee text not null default '' check (char_length(fee) <= 160),
  unique (trip_id, id),
  unique (trip_id, position) deferrable initially immediate
);

create table trip_plan.food_places (
  id uuid primary key,
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  location text not null default '' check (char_length(location) <= 160),
  price_text text not null default '' check (char_length(price_text) <= 160),
  hours text not null default '' check (char_length(hours) <= 160),
  eaten boolean not null default false,
  unique (trip_id, id),
  unique (trip_id, position) deferrable initially immediate
);

create table trip_plan.food_place_photos (
  trip_id uuid not null,
  food_place_id uuid not null,
  asset_id uuid not null,
  position integer not null check (position >= 0),
  primary key (food_place_id, asset_id),
  foreign key (trip_id, food_place_id) references trip_plan.food_places(trip_id, id) on delete cascade,
  foreign key (trip_id, asset_id) references trip_plan.assets(trip_id, id),
  unique (food_place_id, position) deferrable initially immediate
);

update trip_plan.sections as later
set position = later.position + 1
from trip_plan.sections as transit
where transit.trip_id = later.trip_id
  and transit.section_key = 'transit'
  and later.position > transit.position
  and not exists (
    select 1 from trip_plan.sections as favourite
    where favourite.trip_id = later.trip_id and favourite.section_key = 'favourite'
  );

insert into trip_plan.sections (trip_id, section_key, name, position, is_custom)
select transit.trip_id, 'favourite', '', transit.position + 1, false
from trip_plan.sections as transit
where transit.section_key = 'transit'
  and not exists (
    select 1 from trip_plan.sections as favourite
    where favourite.trip_id = transit.trip_id and favourite.section_key = 'favourite'
  );

insert into trip_plan.sections (trip_id, section_key, name, position, is_custom)
select trips.id, 'favourite', '', coalesce(max(sections.position) + 1, 0), false
from trip_plan.trips as trips
left join trip_plan.sections as sections on sections.trip_id = trips.id
where not exists (
  select 1 from trip_plan.sections as favourite
  where favourite.trip_id = trips.id and favourite.section_key = 'favourite'
)
group by trips.id;

alter table trip_plan.check_ins enable row level security;
alter table trip_plan.food_places enable row level security;
alter table trip_plan.food_place_photos enable row level security;
revoke all on trip_plan.check_ins, trip_plan.food_places, trip_plan.food_place_photos from public, anon, authenticated;
grant select, insert, update, delete on trip_plan.check_ins, trip_plan.food_places, trip_plan.food_place_photos to service_role;

commit;
