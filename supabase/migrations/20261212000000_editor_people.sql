-- Keep the chosen participant across invitation activation and trip saves.
create table trip_plan.editor_people (
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  person_id uuid not null,
  primary key (trip_id, email),
  unique (trip_id, person_id)
);
alter table trip_plan.editor_people enable row level security;
revoke all on table trip_plan.editor_people from public, anon, authenticated;
grant select, insert, update, delete on table trip_plan.editor_people to service_role;
