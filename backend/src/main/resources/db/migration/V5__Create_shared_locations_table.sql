-- V5: Create shared_locations table
-- Sprint 5: Sharing & Permissions feature

-- Permission levels enum type
CREATE TYPE share_permission AS ENUM ('VIEW', 'EDIT');

CREATE TABLE shared_locations (
    id BIGSERIAL PRIMARY KEY,
    location_id BIGINT NOT NULL REFERENCES favourite_locations(id) ON DELETE CASCADE,
    owner_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shared_with_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission share_permission NOT NULL DEFAULT 'VIEW',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Ensure a location can only be shared once with the same user
    CONSTRAINT uk_location_shared_user UNIQUE (location_id, shared_with_user_id),
    
    -- Ensure owner can't share with themselves
    CONSTRAINT chk_not_self_share CHECK (owner_id != shared_with_user_id)
);

-- Index for finding locations shared with a user
CREATE INDEX idx_shared_locations_shared_with ON shared_locations(shared_with_user_id);

-- Index for finding locations shared by an owner
CREATE INDEX idx_shared_locations_owner ON shared_locations(owner_id);

-- Index for finding shares of a specific location
CREATE INDEX idx_shared_locations_location ON shared_locations(location_id);
