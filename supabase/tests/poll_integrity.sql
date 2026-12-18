-- Run only on an isolated test database after applying all migrations.
begin;
insert into auth.users(id) values
 ('01000000-0000-0000-0000-000000000001'),
 ('01000000-0000-0000-0000-000000000002');
insert into trip_plan.trips(id, owner_id, title, schedule_mode) values
 ('11000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000001','Poll test','parts');
insert into trip_plan.polls(id, trip_id, title, category) values
 ('21000000-0000-0000-0000-000000000001','11000000-0000-0000-0000-000000000001','First','activity'),
 ('21000000-0000-0000-0000-000000000002','11000000-0000-0000-0000-000000000001','Second','hotel');
insert into trip_plan.poll_options(id, poll_id, position, name) values
 ('31000000-0000-0000-0000-000000000001','21000000-0000-0000-0000-000000000001',0,'Choice A'),
 ('31000000-0000-0000-0000-000000000002','21000000-0000-0000-0000-000000000002',0,'Choice B');
-- Identical display names are separate voters when their account IDs differ.
insert into trip_plan.poll_members(poll_id, user_id, name, email, position) values
 ('21000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000001','Alex','owner@example.test',0),
 ('21000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000002','Alex','editor@example.test',1);
insert into trip_plan.poll_ballots(poll_id,user_id,option_id) values
 ('21000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000001','31000000-0000-0000-0000-000000000001'),
 ('21000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000002','31000000-0000-0000-0000-000000000001');
-- Completed voter snapshots and ballots survive account removal.
delete from auth.users where id='01000000-0000-0000-0000-000000000002';
do $$
begin
  if not exists(select 1 from trip_plan.poll_members where user_id='01000000-0000-0000-0000-000000000002')
     or not exists(select 1 from trip_plan.poll_ballots where user_id='01000000-0000-0000-0000-000000000002') then
    raise exception 'historical voter snapshot lost after account removal';
  end if;
  begin
    insert into trip_plan.poll_ballots(poll_id,user_id,option_id) values
      ('21000000-0000-0000-0000-000000000001','01000000-0000-0000-0000-000000000001','31000000-0000-0000-0000-000000000001');
    raise exception 'duplicate poll vote accepted';
  exception when unique_violation then null; end;
  begin
    update trip_plan.poll_ballots set option_id='31000000-0000-0000-0000-000000000002'
      where poll_id='21000000-0000-0000-0000-000000000001';
    raise exception 'cross-poll option accepted';
  exception when foreign_key_violation then null; end;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
             where n.nspname='trip_plan' and c.relname in ('polls','poll_options','poll_members','poll_ballots') and not c.relrowsecurity) then
    raise exception 'RLS disabled for a poll table';
  end if;
  if has_table_privilege('anon','trip_plan.poll_ballots','INSERT') or has_table_privilege('authenticated','trip_plan.poll_ballots','INSERT') then
    raise exception 'browser role can write ballots directly';
  end if;
  if has_table_privilege('anon','trip_plan.poll_members','SELECT') or has_table_privilege('authenticated','trip_plan.poll_members','SELECT') then
    raise exception 'browser role can read voter email snapshots directly';
  end if;
end $$;
delete from trip_plan.trips where id='11000000-0000-0000-0000-000000000001';
do $$ begin
  if exists (select 1 from trip_plan.polls where trip_id='11000000-0000-0000-0000-000000000001') then
    raise exception 'poll survived trip deletion';
  end if;
  if exists (select 1 from trip_plan.poll_ballots where poll_id='21000000-0000-0000-0000-000000000001') then
    raise exception 'ballot survived trip deletion';
  end if;
end $$;
rollback;
