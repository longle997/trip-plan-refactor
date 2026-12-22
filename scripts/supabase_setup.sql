-- Run once in the SQL Editor of a NEW Supabase project, before the first migration.
-- Replace CHANGE_ME with a long password of letters and digits only.
-- TripPlan's tables live in a schema the Data API does not serve, owned by a role
-- that only the backend uses. Never add tripplan_v2 to the exposed schemas.

create role tripplan_app login password 'CHANGE_ME';
grant tripplan_app to postgres;
create schema tripplan_v2 authorization tripplan_app;
revoke all on schema tripplan_v2 from public;
alter role tripplan_app set search_path = tripplan_v2;

-- Every column must read false.
select rolsuper as superuser,
       rolbypassrls as bypasses_rls,
       has_schema_privilege('anon', 'tripplan_v2', 'USAGE') as anon_can_use_schema,
       has_schema_privilege('authenticated', 'tripplan_v2', 'USAGE') as signed_in_can_use_schema,
       has_schema_privilege('tripplan_app', 'auth', 'USAGE') as app_can_use_auth_schema
  from pg_roles
 where rolname = 'tripplan_app';
