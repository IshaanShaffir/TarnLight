-- Add profile photo and token version for logout all devices
ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500);
ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0;
