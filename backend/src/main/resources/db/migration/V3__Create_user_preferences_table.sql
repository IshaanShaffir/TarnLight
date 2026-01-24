-- Create user_preferences table
CREATE TABLE user_preferences (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    temperature_unit VARCHAR(20) NOT NULL DEFAULT 'CELSIUS',
    wind_speed_unit VARCHAR(20) NOT NULL DEFAULT 'MS',
    date_format VARCHAR(20) NOT NULL DEFAULT 'DMY',
    default_city VARCHAR(100) DEFAULT 'London',
    default_country_code VARCHAR(2) DEFAULT 'GB',
    forecast_days INTEGER DEFAULT 5,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index on user_id for fast lookups
CREATE INDEX idx_user_preferences_user_id ON user_preferences(user_id);

-- Add constraint for forecast_days range
ALTER TABLE user_preferences ADD CONSTRAINT chk_forecast_days CHECK (forecast_days >= 1 AND forecast_days <= 7);
