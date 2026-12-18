-- Keep the existing place and free-text fee for backward compatibility.
alter table trip_plan.check_ins
  add column location text not null default '' check (char_length(location) <= 160);
