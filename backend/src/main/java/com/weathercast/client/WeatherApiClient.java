package com.weathercast.client;

import com.weathercast.adapter.WeatherApiAdapter;
import com.weathercast.dto.WeatherResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Singleton Weather API Client
 * Provides a single point of access for weather API operations
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class WeatherApiClient {

    private final WeatherApiAdapter weatherApiAdapter;

    /**
     * Get current weather and forecast for a city
     */
    public WeatherResponse getWeather(String city, String countryCode) {
        log.info("Fetching weather for city: {}, country: {}", city, countryCode);
        return weatherApiAdapter.getCurrentWeather(city, countryCode);
    }

    /**
     * Get current weather for a city (without country code)
     */
    public WeatherResponse getWeather(String city) {
        return getWeather(city, null);
    }

    /**
     * Search for cities by name
     */
    public List<WeatherResponse> searchCities(String query) {
        log.info("Searching cities with query: {}", query);
        return weatherApiAdapter.searchCities(query);
    }

    /**
     * Get weather by coordinates
     */
    public WeatherResponse getWeatherByCoords(double latitude, double longitude) {
        log.info("Fetching weather for coordinates: {}, {}", latitude, longitude);
        return weatherApiAdapter.getWeatherByCoords(latitude, longitude);
    }
}
