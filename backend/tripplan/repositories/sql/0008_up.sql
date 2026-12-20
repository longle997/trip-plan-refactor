ALTER TABLE trips ADD COLUMN itinerary_columns jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(itinerary_columns) = 'array' AND jsonb_array_length(itinerary_columns) <= 12);
ALTER TABLE activities ADD COLUMN custom_values jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(custom_values) = 'object');
