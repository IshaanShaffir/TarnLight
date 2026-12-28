package com.weathercast.service;

import com.weathercast.exception.ApiException;
import com.weathercast.client.WeatherApiClient;
import com.weathercast.dto.WeatherResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Weather Service
 * Business logic for weather operations
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WeatherService {

    private final WeatherApiClient weatherApiClient;

    /**
     * Get weather for a city
     */
    public WeatherResponse getWeatherByCity(String city, String countryCode) {
        return weatherApiClient.getWeather(city, countryCode);
    }

    /**
     * Get weather for a city (without country code)
     */
    public WeatherResponse getWeatherByCity(String city) {
        return weatherApiClient.getWeather(city);
    }

    /**
     * Search for cities
     */
    public List<WeatherResponse> searchCities(String query) {
        if (query == null || query.trim().isEmpty()) {
            throw ApiException.badRequest("Search query cannot be empty");
        }
        return weatherApiClient.searchCities(query.trim());
    }

    /**
     * Get weather by coordinates
     */
    public WeatherResponse getWeatherByCoords(double latitude, double longitude) {
        return weatherApiClient.getWeatherByCoords(latitude, longitude);
    }
}
