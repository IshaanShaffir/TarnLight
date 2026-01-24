package com.weathercast.dto;

import com.weathercast.model.UserPreferences.DateFormat;
import com.weathercast.model.UserPreferences.TemperatureUnit;
import com.weathercast.model.UserPreferences.WindSpeedUnit;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO for user preferences
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserPreferencesDto {
    private Long id;
    private TemperatureUnit temperatureUnit;
    private WindSpeedUnit windSpeedUnit;
    private DateFormat dateFormat;
    private String defaultCity;
    private String defaultCountryCode;
    private Integer forecastDays;
    private Boolean use24Hour;
}
