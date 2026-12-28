package com.weathercast.service;

import com.weathercast.exception.ApiException;
import com.weathercast.dto.UserPreferencesDto;
import com.weathercast.model.User;
import com.weathercast.model.UserPreferences;
import com.weathercast.model.UserPreferences.DateFormat;
import com.weathercast.model.UserPreferences.TemperatureUnit;
import com.weathercast.model.UserPreferences.WindSpeedUnit;
import com.weathercast.repository.UserPreferencesRepository;
import com.weathercast.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service for managing user preferences
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UserPreferencesService {

    private final UserPreferencesRepository preferencesRepository;
    private final UserRepository userRepository;

    /**
     * Get preferences for a user, creating defaults if none exist
     */
    @Transactional
    public UserPreferencesDto getPreferences(Long userId) {
        UserPreferences preferences = preferencesRepository.findByUserId(userId)
                .orElseGet(() -> createDefaultPreferences(userId));
        return toDto(preferences);
    }

    /**
     * Get preferences for a user by username
     */
    @Transactional
    public UserPreferencesDto getPreferencesByUsername(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));
        return getPreferences(user.getId());
    }

    /**
     * Update preferences for a user
     */
    @Transactional
    public UserPreferencesDto updatePreferences(Long userId, UserPreferencesDto dto) {
        UserPreferences preferences = preferencesRepository.findByUserId(userId)
                .orElseGet(() -> createDefaultPreferences(userId));

        // Update fields if provided
        if (dto.getTemperatureUnit() != null) {
            preferences.setTemperatureUnit(dto.getTemperatureUnit());
        }
        if (dto.getWindSpeedUnit() != null) {
            preferences.setWindSpeedUnit(dto.getWindSpeedUnit());
        }
        if (dto.getDateFormat() != null) {
            preferences.setDateFormat(dto.getDateFormat());
        }
        if (dto.getDefaultCity() != null) {
            preferences.setDefaultCity(dto.getDefaultCity());
        }
        if (dto.getDefaultCountryCode() != null) {
            preferences.setDefaultCountryCode(dto.getDefaultCountryCode());
        }
        if (dto.getForecastDays() != null) {
            // Validate range
            int days = Math.max(1, Math.min(7, dto.getForecastDays()));
            preferences.setForecastDays(days);
        }
        if (dto.getUse24Hour() != null) {
            preferences.setUse24Hour(dto.getUse24Hour());
        }

        preferences = preferencesRepository.save(preferences);
        log.info("Updated preferences for user {}", userId);
        return toDto(preferences);
    }

    /**
     * Update preferences by username
     */
    @Transactional
    public UserPreferencesDto updatePreferencesByUsername(String username, UserPreferencesDto dto) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));
        return updatePreferences(user.getId(), dto);
    }

    /**
     * Create default preferences for a user
     */
    private UserPreferences createDefaultPreferences(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User not found: " + userId));

        UserPreferences preferences = UserPreferences.builder()
                .user(user)
                .temperatureUnit(TemperatureUnit.CELSIUS)
                .windSpeedUnit(WindSpeedUnit.MS)
                .dateFormat(DateFormat.DMY)
                .defaultCity("London")
                .defaultCountryCode("GB")
                .forecastDays(5)
                .use24Hour(true)
                .build();

        preferences = preferencesRepository.save(preferences);
        log.info("Created default preferences for user {}", userId);
        return preferences;
    }

    /**
     * Convert entity to DTO
     */
    private UserPreferencesDto toDto(UserPreferences entity) {
        return UserPreferencesDto.builder()
                .id(entity.getId())
                .temperatureUnit(entity.getTemperatureUnit())
                .windSpeedUnit(entity.getWindSpeedUnit())
                .dateFormat(entity.getDateFormat())
                .defaultCity(entity.getDefaultCity())
                .defaultCountryCode(entity.getDefaultCountryCode())
                .forecastDays(entity.getForecastDays())
                .use24Hour(entity.getUse24Hour())
                .build();
    }

    /**
     * Convert temperature based on user preference
     */
    public double convertTemperature(double celsius, TemperatureUnit unit) {
        if (unit == TemperatureUnit.FAHRENHEIT) {
            return celsius * 9 / 5 + 32;
        }
        return celsius;
    }

    /**
     * Convert wind speed based on user preference
     */
    public double convertWindSpeed(double metersPerSecond, WindSpeedUnit unit) {
        return switch (unit) {
            case KMH -> metersPerSecond * 3.6;
            case MPH -> metersPerSecond * 2.237;
            default -> metersPerSecond;
        };
    }

    /**
     * Format date based on user preference
     */
    public String formatDate(String isoDate, DateFormat format) {
        if (isoDate == null || isoDate.length() < 10) {
            return isoDate;
        }
        // Input format: yyyy-MM-dd
        String year = isoDate.substring(0, 4);
        String month = isoDate.substring(5, 7);
        String day = isoDate.substring(8, 10);

        return switch (format) {
            case DMY -> day + "/" + month + "/" + year;
            case MDY -> month + "/" + day + "/" + year;
            case YMD -> isoDate; // Already in yyyy-MM-dd format
        };
    }
}
