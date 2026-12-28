package com.weathercast.facade;

import com.weathercast.exception.ApiException;
import com.weathercast.dto.DashboardResponse;
import com.weathercast.dto.DashboardResponse.UnitLabels;
import com.weathercast.dto.DashboardResponse.UserInfo;
import com.weathercast.dto.UserPreferencesDto;
import com.weathercast.dto.WeatherResponse;
import com.weathercast.model.User;
import com.weathercast.model.UserPreferences.DateFormat;
import com.weathercast.model.UserPreferences.TemperatureUnit;
import com.weathercast.model.UserPreferences.WindSpeedUnit;
import com.weathercast.repository.UserRepository;
import com.weathercast.service.UserPreferencesService;
import com.weathercast.service.WeatherService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Dashboard Facade
 * 
 * Simplifies dashboard operations by combining:
 * - User data
 * - User preferences
 * - Weather data (converted according to preferences)
 * 
 * This facade hides the complexity of coordinating multiple services
 * and provides a unified interface for the dashboard controller.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class DashboardFacade {

    private final UserRepository userRepository;
    private final UserPreferencesService preferencesService;
    private final WeatherService weatherService;

    /**
     * Get complete dashboard data for a user
     * 
     * @param username The authenticated user's username
     * @return DashboardResponse with user info, preferences, and weather data
     */
    public DashboardResponse getDashboard(String username) {
        log.info("Building dashboard for user: {}", username);

        // Get user
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));

        // Get preferences (creates defaults if none exist)
        UserPreferencesDto preferences = preferencesService.getPreferences(user.getId());

        // Get weather for default city
        WeatherResponse weather = weatherService.getWeatherByCity(
                preferences.getDefaultCity(),
                preferences.getDefaultCountryCode()
        );

        // Convert weather data based on preferences
        WeatherResponse convertedWeather = convertWeatherData(weather, preferences);

        // Build response
        return DashboardResponse.builder()
                .user(buildUserInfo(user))
                .preferences(preferences)
                .weather(convertedWeather)
                .units(buildUnitLabels(preferences))
                .build();
    }

    /**
     * Get dashboard with weather for a specific city
     */
    public DashboardResponse getDashboardWithCity(String username, String city, String countryCode) {
        log.info("Building dashboard for user: {} with city: {}", username, city);

        // Get user
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));

        // Get preferences
        UserPreferencesDto preferences = preferencesService.getPreferences(user.getId());

        // Get weather for specified city
        WeatherResponse weather = weatherService.getWeatherByCity(city, countryCode);

        // Convert weather data based on preferences
        WeatherResponse convertedWeather = convertWeatherData(weather, preferences);

        // Build response
        return DashboardResponse.builder()
                .user(buildUserInfo(user))
                .preferences(preferences)
                .weather(convertedWeather)
                .units(buildUnitLabels(preferences))
                .build();
    }

    /**
     * Search cities and return results with user context
     */
    public List<WeatherResponse> searchCities(String username, String query) {
        log.info("Searching cities for user: {} with query: {}", username, query);

        // Get user preferences
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));
        UserPreferencesDto preferences = preferencesService.getPreferences(user.getId());

        // Search cities
        List<WeatherResponse> results = weatherService.searchCities(query);

        // Convert weather data in results
        return results.stream()
                .map(weather -> convertWeatherData(weather, preferences))
                .collect(Collectors.toList());
    }

    /**
     * Get dashboard with weather for specific coordinates (geolocation)
     */
    public DashboardResponse getDashboardWithCoords(String username, double latitude, double longitude) {
        log.info("Building dashboard for user: {} with coordinates: {}, {}", username, latitude, longitude);

        // Get user
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));

        // Get preferences
        UserPreferencesDto preferences = preferencesService.getPreferences(user.getId());

        // Get weather for coordinates
        WeatherResponse weather = weatherService.getWeatherByCoords(latitude, longitude);

        // Convert weather data based on preferences
        WeatherResponse convertedWeather = convertWeatherData(weather, preferences);

        // Build response
        return DashboardResponse.builder()
                .user(buildUserInfo(user))
                .preferences(preferences)
                .weather(convertedWeather)
                .units(buildUnitLabels(preferences))
                .build();
    }

    /**
     * Convert weather data according to user preferences
     */
    private WeatherResponse convertWeatherData(WeatherResponse weather, UserPreferencesDto preferences) {
        if (weather == null) {
            return null;
        }

        TemperatureUnit tempUnit = preferences.getTemperatureUnit();
        WindSpeedUnit windUnit = preferences.getWindSpeedUnit();
        DateFormat dateFormat = preferences.getDateFormat();
        int forecastDays = preferences.getForecastDays();

        // Convert main weather data
        WeatherResponse converted = WeatherResponse.builder()
                .city(weather.getCity())
                .country(weather.getCountry())
                .latitude(weather.getLatitude())
                .longitude(weather.getLongitude())
                .temperature(Math.round(preferencesService.convertTemperature(weather.getTemperature(), tempUnit)))
                .feelsLike(Math.round(preferencesService.convertTemperature(weather.getFeelsLike(), tempUnit)))
                .humidity(weather.getHumidity())
                .pressure(weather.getPressure())
                .windSpeed(Math.round(preferencesService.convertWindSpeed(weather.getWindSpeed(), windUnit)))
                .description(weather.getDescription())
                .main(weather.getMain())
                .icon(weather.getIcon())
                .build();

        // Convert forecast data
        if (weather.getForecast() != null) {
            List<WeatherResponse.ForecastDay> convertedForecast = weather.getForecast().stream()
                    .limit(forecastDays)
                    .map(day -> WeatherResponse.ForecastDay.builder()
                            .date(preferencesService.formatDate(day.getDate(), dateFormat))
                            .tempMax(Math.round(preferencesService.convertTemperature(day.getTempMax(), tempUnit)))
                            .tempMin(Math.round(preferencesService.convertTemperature(day.getTempMin(), tempUnit)))
                            .description(day.getDescription())
                            .main(day.getMain())
                            .icon(day.getIcon())
                            .windSpeed(Math.round(preferencesService.convertWindSpeed(day.getWindSpeed(), windUnit)))
                            .humidity(day.getHumidity())
                            .build())
                    .collect(Collectors.toList());
            converted.setForecast(convertedForecast);
        }

        return converted;
    }

    /**
     * Build user info from User entity
     */
    private UserInfo buildUserInfo(User user) {
        return UserInfo.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .build();
    }

    /**
     * Build unit labels for display
     */
    private UnitLabels buildUnitLabels(UserPreferencesDto preferences) {
        String tempLabel = preferences.getTemperatureUnit() == TemperatureUnit.CELSIUS ? "°C" : "°F";
        
        String windLabel = switch (preferences.getWindSpeedUnit()) {
            case KMH -> "km/h";
            case MPH -> "mph";
            case MS -> "m/s";
        };

        String dateLabel = switch (preferences.getDateFormat()) {
            case MDY -> "MM/DD/YYYY";
            case YMD -> "YYYY-MM-DD";
            case DMY -> "DD/MM/YYYY";
        };

        return UnitLabels.builder()
                .temperature(tempLabel)
                .windSpeed(windLabel)
                .dateFormat(dateLabel)
                .build();
    }
}
