ALTER TABLE activities ADD COLUMN day_part text
    CHECK (day_part IN ('morning', 'afternoon', 'evening'));
