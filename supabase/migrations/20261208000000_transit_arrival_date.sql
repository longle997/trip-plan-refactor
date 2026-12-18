-- Existing journeys retain an unknown arrival date until an editor supplies one.
alter table trip_plan.transit add column arrival_date date;
