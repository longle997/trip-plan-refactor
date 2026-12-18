-- Only trusted server provisioning can grant cross-trip administration.
begin;
create table trip_plan.global_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table trip_plan.global_admins enable row level security;
revoke all on table trip_plan.global_admins from public, anon, authenticated;
grant select, insert, delete on table trip_plan.global_admins to service_role;
commit;
