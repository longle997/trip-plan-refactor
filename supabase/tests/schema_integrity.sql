-- Run only against an isolated test database. All data is rolled back.
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into trip_plan.trips(id, owner_id, title, schedule_mode) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'First', 'parts'),
 ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'Second', 'hourly');
insert into trip_plan.days(id, trip_id, position) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 0);
insert into trip_plan.hotels(id, trip_id, position, name, location) values
 ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 0, 'Hotel', 'Address');
insert into trip_plan.expenses(trip_id, position, name, payer, amount) values
 ('10000000-0000-0000-0000-000000000001', 0, 'Dinner', 'A', 200);
insert into trip_plan.funds(trip_id, initial_amount) values ('10000000-0000-0000-0000-000000000001', 100);
insert into trip_plan.fund_additions(trip_id, position, amount) values ('10000000-0000-0000-0000-000000000001', 0, 50);
do $$
begin
  update trip_plan.funds set initial_amount = 120 where trip_id='10000000-0000-0000-0000-000000000001';
  update trip_plan.fund_additions set amount = 60 where trip_id='10000000-0000-0000-0000-000000000001';
  if (select balance from trip_plan.fund_balances where trip_id='10000000-0000-0000-0000-000000000001') <> -20 then
    raise exception 'fund balance is incorrect';
  end if;
  if has_schema_privilege('anon', 'trip_plan', 'usage') or has_schema_privilege('authenticated', 'trip_plan', 'usage') then
    raise exception 'browser roles have schema access';
  end if;
  if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='trip_plan' and c.relkind='r' and not c.relrowsecurity) then
    raise exception 'RLS is disabled on a trip table';
  end if;
  begin
    insert into trip_plan.hotel_votes(trip_id, voter_id, hotel_id) values
      ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001');
    raise exception 'cross-trip vote was accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into trip_plan.activities(trip_id, day_id, position, part, name) values
      ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 0, 'Morning', 'Wrong trip');
    raise exception 'cross-trip activity was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;
do $$
begin
  if trip_plan.claim_trip_revision('10000000-0000-0000-0000-000000000001', 1) <> 2 then
    raise exception 'revision did not advance';
  end if;
  begin
    perform trip_plan.claim_trip_revision('10000000-0000-0000-0000-000000000001', 1);
    raise exception 'stale revision accepted' using errcode = 'XX000';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
insert into trip_plan.hotel_votes(trip_id, voter_id, hotel_id) values
 ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001');
delete from trip_plan.hotels where id='30000000-0000-0000-0000-000000000001';
do $$ begin
 if exists(select 1 from trip_plan.hotel_votes) then raise exception 'hotel votes were not deleted'; end if;
end $$;
insert into trip_plan.food_places(id, trip_id, position, name) values
 ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 0, 'Quán');
insert into trip_plan.assets(id, trip_id, object_key, original_name, mime_type, size_bytes) values
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','other-menu','menu','image/png',2);
do $$
begin
  begin
    insert into trip_plan.food_place_photos(trip_id, food_place_id, asset_id, position) values
      ('10000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000002', 0);
    raise exception 'cross-trip menu image was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;
-- The cleanup outbox survives trip/asset deletion and transactional rollback.
insert into trip_plan.check_ins(id, trip_id, position, place) values
 ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',0,'First location');
do $$ begin
  if not (select relrowsecurity from pg_class where oid='trip_plan.check_in_photos'::regclass) then
    raise exception 'check-in photo RLS is disabled';
  end if;
  if has_table_privilege('anon', 'trip_plan.check_in_photos', 'SELECT') or has_table_privilege('authenticated', 'trip_plan.check_in_photos', 'SELECT') then
    raise exception 'check-in photos are directly accessible to clients';
  end if;
  begin
    insert into trip_plan.check_in_photos(trip_id,check_in_id,asset_id,position) values
      ('10000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002',0);
    raise exception 'cross-trip check-in image was accepted';
  exception when foreign_key_violation then null;
  end;
end $$;
insert into trip_plan.assets(id, trip_id, object_key, original_name, mime_type, size_bytes) values
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','test-unique-key','cover','image/png',2);
insert into trip_plan.trip_covers(trip_id, asset_id) values
 ('10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001');
delete from trip_plan.trips where id='10000000-0000-0000-0000-000000000001';
do $$ begin
 if not exists(select 1 from trip_plan.storage_cleanup_queue where object_key='test-unique-key') then
   raise exception 'asset deletion did not enqueue durable cleanup';
 end if;
end $$;
rollback;
