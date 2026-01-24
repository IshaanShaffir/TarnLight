package com.weathercast.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Dashboard response DTO
 * Combines weather data with user preferences for unified dashboard rendering
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardResponse {
    
    /**
     * User information
     */
    private UserInfo user;
    
    /**
     * User preferences
     */
    private UserPreferencesDto preferences;
    
    /**
     * Weather data (already converted based on preferences)
     */
    private WeatherResponse weather;
    
    /**
     * Unit labels for display
     */
    private UnitLabels units;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserInfo {
        private Long id;
        private String username;
        private String email;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UnitLabels {
        private String temperature;  // "°C" or "°F"
        private String windSpeed;    // "m/s", "km/h", or "mph"
        private String dateFormat;   // "DD/MM/YYYY", "MM/DD/YYYY", or "YYYY-MM-DD"
    }
}
