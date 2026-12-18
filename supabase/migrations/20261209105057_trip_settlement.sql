-- Settlement data is owned by a trip and is read/written only by the backend.
-- It has no foreign keys to people or expenses because trip saves rebuild those rows.
create table trip_plan.trip_settlement (
  trip_id uuid primary key references trip_plan.trips(id) on delete cascade,
  content jsonb not null check (jsonb_typeof(content) = 'object')
);

alter table trip_plan.trip_settlement enable row level security;
revoke all on trip_plan.trip_settlement from public, anon, authenticated;
grant select, insert, update, delete on trip_plan.trip_settlement to service_role;
