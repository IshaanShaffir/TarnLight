-- V4: Create favourite_locations table
-- Sprint 4: Favourite Locations feature

CREATE TABLE favourite_locations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    city VARCHAR(100) NOT NULL,
    country_code VARCHAR(2),
    display_name VARCHAR(100),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Ensure user can't add same city twice
    CONSTRAINT uk_user_city_country UNIQUE (user_id, city, country_code)
);

-- Index for faster lookups by user
CREATE INDEX idx_favourite_locations_user_id ON favourite_locations(user_id);

-- Index for ordering
CREATE INDEX idx_favourite_locations_order ON favourite_locations(user_id, display_order);
