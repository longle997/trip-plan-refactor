-- Server-only optimistic concurrency primitive. The backend must authorize the
-- caller and run this function and all related writes in one transaction.
begin;
create function trip_plan.claim_trip_revision(p_trip_id uuid, p_expected_revision bigint)
returns bigint
language plpgsql
security invoker
set search_path = pg_catalog, trip_plan
as $$
declare next_revision bigint;
begin
  update trip_plan.trips
  set revision = revision + 1, updated_at = now()
  where id = p_trip_id and revision = p_expected_revision
  returning revision into next_revision;
  if not found then
    raise exception 'trip revision conflict or trip not found' using errcode = 'P0001';
  end if;
  return next_revision;
end;
$$;
revoke all on function trip_plan.claim_trip_revision(uuid, bigint) from public, anon, authenticated;
grant execute on function trip_plan.claim_trip_revision(uuid, bigint) to service_role;
commit;
