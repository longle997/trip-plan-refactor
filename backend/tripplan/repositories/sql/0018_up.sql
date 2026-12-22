-- With no policies, only the role that owns these tables can read or write them.
-- A later migration that creates a table must enable row-level security on it.
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE local_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_builtin_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_custom_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_editor_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expense_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_funds ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_poll_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_section_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_workbook_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tripplan_schema_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
