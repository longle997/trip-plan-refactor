-- Pending editor grants bind to an Auth user only after confirmed-email sign-in.
begin;
create table trip_plan.pending_editors (
  trip_id uuid not null references trip_plan.trips(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and length(email) between 3 and 254),
  created_at timestamptz not null default now(),
  primary key (trip_id, email)
);
create index pending_editors_email_idx on trip_plan.pending_editors(email);
alter table trip_plan.pending_editors enable row level security;
revoke all on table trip_plan.pending_editors from public, anon, authenticated;
grant select, insert, update, delete on table trip_plan.pending_editors to service_role;
commit;
