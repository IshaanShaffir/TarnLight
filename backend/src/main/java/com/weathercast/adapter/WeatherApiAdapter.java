package com.weathercast.adapter;

import com.weathercast.dto.WeatherResponse;

/**
 * Adapter interface for weather API providers
 * Isolates external API details from the rest of the application
 */
public interface WeatherApiAdapter {
    /**
     * Get current weather for a city
     *
     * @param city City name
     * @param countryCode Optional ISO 3166 country code
     * @return WeatherResponse with current weather and 5-day forecast
     */
    WeatherResponse getCurrentWeather(String city, String countryCode);

    /**
     * Search for cities by name
     *
     * @param query City name or partial name
     * @return List of matching cities
     */
    java.util.List<WeatherResponse> searchCities(String query);

    /**
     * Get current weather for coordinates
     *
     * @param latitude Latitude
     * @param longitude Longitude
     * @return WeatherResponse with current weather and 5-day forecast
     */
    WeatherResponse getWeatherByCoords(double latitude, double longitude);
}
