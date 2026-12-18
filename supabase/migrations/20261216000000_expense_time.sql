-- Existing expenses have no known time; leave them null.
alter table trip_plan.expenses add column expense_time time without time zone;
