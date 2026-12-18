-- Existing transport entries have no name until an editor supplies one.
alter table trip_plan.transit add column name text not null default '' check (char_length(name) <= 120);
