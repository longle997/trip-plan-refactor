-- Existing contributions have an unknown date; do not invent one.
alter table trip_plan.fund_additions add column contribution_date date;
