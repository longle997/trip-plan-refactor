-- Ordered private photos attached to check-in locations.
begin;

create table trip_plan.check_in_photos (
  trip_id uuid not null,
  check_in_id uuid not null,
  asset_id uuid not null,
  position integer not null check (position >= 0),
  primary key (check_in_id, asset_id),
  foreign key (trip_id, check_in_id) references trip_plan.check_ins(trip_id, id) on delete cascade,
  foreign key (trip_id, asset_id) references trip_plan.assets(trip_id, id),
  unique (check_in_id, position) deferrable initially immediate
);

alter table trip_plan.check_in_photos enable row level security;
revoke all on trip_plan.check_in_photos from public, anon, authenticated;
grant select, insert, update, delete on trip_plan.check_in_photos to service_role;

commit;
