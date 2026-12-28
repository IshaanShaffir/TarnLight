package com.weathercast.controller;

import com.weathercast.dto.DashboardResponse;
import com.weathercast.dto.UserPreferencesDto;
import com.weathercast.dto.WeatherResponse;
import com.weathercast.facade.DashboardFacade;
import com.weathercast.service.UserPreferencesService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Dashboard Controller
 * 
 * Provides unified endpoints for dashboard operations using the Facade pattern.
 * All endpoints require authentication.
 */
@Slf4j
@RestController
@RequestMapping("/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardFacade dashboardFacade;
    private final UserPreferencesService preferencesService;

    /**
     * Get complete dashboard data
     * Returns user info, preferences, and weather for default city
     */
    @GetMapping
    public ResponseEntity<DashboardResponse> getDashboard(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting dashboard for user: {}", userDetails.getUsername());
        DashboardResponse response = dashboardFacade.getDashboard(userDetails.getUsername());
        return ResponseEntity.ok(response);
    }

    /**
     * Get dashboard with weather for a specific city
     */
    @GetMapping("/city")
    public ResponseEntity<DashboardResponse> getDashboardWithCity(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam String city,
            @RequestParam(required = false) String countryCode) {
        log.debug("Getting dashboard for user: {} with city: {}", userDetails.getUsername(), city);
        DashboardResponse response = dashboardFacade.getDashboardWithCity(
                userDetails.getUsername(), city, countryCode);
        return ResponseEntity.ok(response);
    }

    /**
     * Get dashboard with weather for coordinates (geolocation)
     */
    @GetMapping("/coords")
    public ResponseEntity<DashboardResponse> getDashboardWithCoords(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam double lat,
            @RequestParam double lon) {
        log.debug("Getting dashboard for user: {} with coords: {}, {}", userDetails.getUsername(), lat, lon);
        DashboardResponse response = dashboardFacade.getDashboardWithCoords(
                userDetails.getUsername(), lat, lon);
        return ResponseEntity.ok(response);
    }

    /**
     * Search cities with user context
     */
    @GetMapping("/search")
    public ResponseEntity<List<WeatherResponse>> searchCities(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam(name = "q") String query) {
        log.debug("Searching cities for user: {} with query: {}", userDetails.getUsername(), query);
        List<WeatherResponse> results = dashboardFacade.searchCities(userDetails.getUsername(), query);
        return ResponseEntity.ok(results);
    }

    /**
     * Get user preferences
     */
    @GetMapping("/preferences")
    public ResponseEntity<UserPreferencesDto> getPreferences(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting preferences for user: {}", userDetails.getUsername());
        UserPreferencesDto preferences = preferencesService.getPreferencesByUsername(userDetails.getUsername());
        return ResponseEntity.ok(preferences);
    }

    /**
     * Update user preferences
     */
    @PutMapping("/preferences")
    public ResponseEntity<UserPreferencesDto> updatePreferences(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody UserPreferencesDto preferencesDto) {
        log.debug("Updating preferences for user: {}", userDetails.getUsername());
        UserPreferencesDto updated = preferencesService.updatePreferencesByUsername(
                userDetails.getUsername(), preferencesDto);
        return ResponseEntity.ok(updated);
    }

    /**
     * Reset preferences to defaults
     */
    @PostMapping("/preferences/reset")
    public ResponseEntity<UserPreferencesDto> resetPreferences(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Resetting preferences for user: {}", userDetails.getUsername());
        // Update with all defaults
        UserPreferencesDto defaults = UserPreferencesDto.builder()
                .temperatureUnit(com.weathercast.model.UserPreferences.TemperatureUnit.CELSIUS)
                .windSpeedUnit(com.weathercast.model.UserPreferences.WindSpeedUnit.MS)
                .dateFormat(com.weathercast.model.UserPreferences.DateFormat.DMY)
                .defaultCity("London")
                .defaultCountryCode("GB")
                .forecastDays(5)
                .use24Hour(true)
                .build();
        UserPreferencesDto reset = preferencesService.updatePreferencesByUsername(
                userDetails.getUsername(), defaults);
        return ResponseEntity.ok(reset);
    }
}
