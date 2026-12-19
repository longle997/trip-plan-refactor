ALTER TABLE trips ADD COLUMN itinerary_mode text NOT NULL DEFAULT 'grouped'
    CHECK (itinerary_mode IN ('grouped', 'chronological'));
