-- Fund amounts may be corrected without replacing fund records.
begin;
drop trigger immutable_initial_fund on trip_plan.funds;
drop function trip_plan.prevent_fund_initial_change();
commit;
