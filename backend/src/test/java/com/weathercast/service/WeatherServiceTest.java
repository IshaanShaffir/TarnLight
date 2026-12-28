package com.weathercast.service;

import com.weathercast.client.WeatherApiClient;
import com.weathercast.dto.WeatherResponse;
import com.weathercast.exception.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WeatherServiceTest {

    @Mock
    private WeatherApiClient weatherApiClient;

    private WeatherService weatherService;

    @BeforeEach
    void setUp() {
        weatherService = new WeatherService(weatherApiClient);
    }

    @Test
    void testGetWeatherByCity() {
        WeatherResponse mockWeather = WeatherResponse.builder()
                .city("London")
                .country("GB")
                .temperature(10.0)
                .humidity(80)
                .build();

        when(weatherApiClient.getWeather("London", "GB")).thenReturn(mockWeather);

        // Test
        WeatherResponse response = weatherService.getWeatherByCity("London", "GB");

        // Assertions
        assertNotNull(response);
        assertEquals("London", response.getCity());
        assertEquals(10.0, response.getTemperature());
    }

    @Test
    void testGetWeatherByCityWithoutCountryCode() {
        WeatherResponse mockWeather = WeatherResponse.builder()
                .city("Paris")
                .country("FR")
                .temperature(12.0)
                .humidity(75)
                .build();

        when(weatherApiClient.getWeather("Paris")).thenReturn(mockWeather);

        // Test
        WeatherResponse response = weatherService.getWeatherByCity("Paris");

        // Assertions
        assertNotNull(response);
        assertEquals("Paris", response.getCity());
    }

    @Test
    void testSearchCitiesSuccess() {
        List<WeatherResponse> mockResults = new ArrayList<>();
        mockResults.add(WeatherResponse.builder().city("New York").country("US").build());
        mockResults.add(WeatherResponse.builder().city("New Orleans").country("US").build());

        when(weatherApiClient.searchCities("New")).thenReturn(mockResults);

        // Test
        List<WeatherResponse> results = weatherService.searchCities("New");

        // Assertions
        assertNotNull(results);
        assertEquals(2, results.size());
    }

    @Test
    void testSearchCitiesEmptyQuery() {
        // Test & Assertions
        assertThrows(ApiException.class, () -> weatherService.searchCities(""));
        assertThrows(ApiException.class, () -> weatherService.searchCities(null));
    }

    @Test
    void testSearchCitiesTrimmed() {
        List<WeatherResponse> mockResults = new ArrayList<>();
        mockResults.add(WeatherResponse.builder().city("Tokyo").country("JP").build());

        when(weatherApiClient.searchCities("Tokyo")).thenReturn(mockResults);

        // Test
        List<WeatherResponse> results = weatherService.searchCities("  Tokyo  ");

        // Assertions
        assertNotNull(results);
        assertEquals(1, results.size());
    }
}
