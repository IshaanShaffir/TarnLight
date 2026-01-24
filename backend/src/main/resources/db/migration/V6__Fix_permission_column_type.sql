-- V6: Fix permission column type for JPA compatibility
-- Change from PostgreSQL ENUM to VARCHAR for JPA EnumType.STRING compatibility

-- Alter the permission column from enum to varchar
ALTER TABLE shared_locations 
ALTER COLUMN permission TYPE VARCHAR(10) 
USING permission::text;

-- Add a check constraint to ensure only valid values
ALTER TABLE shared_locations 
ADD CONSTRAINT chk_valid_permission 
CHECK (permission IN ('VIEW', 'EDIT'));

-- Drop the custom enum type (no longer used after column conversion)
DROP TYPE IF EXISTS share_permission CASCADE;
