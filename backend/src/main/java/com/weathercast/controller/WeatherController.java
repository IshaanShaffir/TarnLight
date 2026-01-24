package com.weathercast.controller;

import com.weathercast.dto.WeatherResponse;
import com.weathercast.service.WeatherService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Weather API Controller
 * Endpoints for weather operations
 */
@RestController
@RequestMapping("/weather")
@RequiredArgsConstructor
public class WeatherController {

    private final WeatherService weatherService;

    /**
     * Get weather for a specific city
     * @param city City name
     * @param countryCode Optional ISO 3166 country code
     * @return Weather data with current conditions and 5-day forecast
     */
    @GetMapping("/city")
    public ResponseEntity<WeatherResponse> getWeatherByCity(
            @RequestParam String city,
            @RequestParam(required = false) String countryCode) {
        WeatherResponse weather = weatherService.getWeatherByCity(city, countryCode);
        return ResponseEntity.ok(weather);
    }

    /**
     * Search for cities by name
     * @param q Search query
     * @return List of matching cities
     */
    @GetMapping("/search")
    public ResponseEntity<List<WeatherResponse>> searchCities(
            @RequestParam(name = "q") String query) {
        List<WeatherResponse> results = weatherService.searchCities(query);
        return ResponseEntity.ok(results);
    }
}
