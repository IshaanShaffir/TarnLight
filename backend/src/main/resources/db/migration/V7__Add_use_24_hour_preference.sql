-- Add use_24_hour column to user_preferences table
ALTER TABLE user_preferences ADD COLUMN use_24_hour BOOLEAN NOT NULL DEFAULT TRUE;
