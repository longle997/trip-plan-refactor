CREATE TABLE location_catalog (
    id text PRIMARY KEY CHECK (char_length(id) BETWEEN 1 AND 80),
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 160),
    category text NOT NULL CHECK (category IN (
        'cafe', 'food', 'attraction', 'lodging', 'market', 'nature', 'other'
    )),
    city text NOT NULL CHECK (char_length(city) BETWEEN 1 AND 80),
    lat double precision,
    lng double precision,
    map_url text CHECK (map_url IS NULL OR char_length(map_url) BETWEEN 1 AND 500),
    source_kind text NOT NULL CHECK (source_kind IN ('curated', 'vietmap', 'nominatim')),
    provider text,
    provider_id text,
    attribution text,
    verified_at date,
    estimated_price_vnd integer CHECK (estimated_price_vnd IS NULL OR estimated_price_vnd >= 0),
    opening_hours text CHECK (opening_hours IS NULL OR char_length(opening_hours) <= 200),
    tags text[] NOT NULL DEFAULT '{}',
    popularity_score double precision,
    popularity_basis text CHECK (popularity_basis IS NULL OR char_length(popularity_basis) <= 200),
    active boolean NOT NULL DEFAULT TRUE,
    CHECK ((lat IS NULL) = (lng IS NULL)),
    CHECK (
        lat IS NULL
        OR (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180)
    ),
    CHECK ((popularity_score IS NULL) = (popularity_basis IS NULL))
);

CREATE INDEX location_catalog_by_city ON location_catalog (city, category, active);

ALTER TABLE location_catalog ENABLE ROW LEVEL SECURITY;

INSERT INTO location_catalog (
    id, name, category, city, lat, lng, map_url, source_kind, attribution, tags, active
) VALUES
(
    'catalog-dalat-xuan-huong',
    'Hồ Xuân Hương',
    'nature',
    'Da Lat',
    11.9404,
    108.4380,
    'https://www.google.com/maps/search/?api=1&query=11.9404%2C108.4380',
    'curated',
    'Go-Mates editorial',
    ARRAY['scenic', 'family'],
    TRUE
),
(
    'catalog-dalat-market',
    'Chợ Đà Lạt',
    'market',
    'Da Lat',
    11.9417,
    108.4383,
    'https://www.google.com/maps/search/?api=1&query=11.9417%2C108.4383',
    'curated',
    'Go-Mates editorial',
    ARRAY['food', 'family'],
    TRUE
),
(
    'catalog-dalat-station',
    'Ga Đà Lạt',
    'attraction',
    'Da Lat',
    11.9420,
    108.4543,
    'https://www.google.com/maps/search/?api=1&query=11.9420%2C108.4543',
    'curated',
    'Go-Mates editorial',
    ARRAY['scenic'],
    TRUE
),
(
    'catalog-dalat-truc-lam',
    'Thiền Viện Trúc Lâm',
    'attraction',
    'Da Lat',
    11.8965,
    108.4389,
    'https://www.google.com/maps/search/?api=1&query=11.8965%2C108.4389',
    'curated',
    'Go-Mates editorial',
    ARRAY['quiet', 'scenic'],
    TRUE
),
(
    'catalog-dalat-example-cafe',
    'Example cafe',
    'cafe',
    'Da Lat',
    11.9404,
    108.4583,
    'https://www.google.com/maps/search/?api=1&query=11.9404%2C108.4583',
    'curated',
    'Go-Mates editorial',
    ARRAY['quiet', 'scenic'],
    TRUE
);
