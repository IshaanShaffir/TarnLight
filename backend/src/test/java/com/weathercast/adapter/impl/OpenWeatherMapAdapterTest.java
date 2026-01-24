package com.weathercast.adapter.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.weathercast.dto.WeatherResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OpenWeatherMapAdapterTest {

    @Mock
    private RestTemplate restTemplate;

    private OpenWeatherMapAdapter adapter;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        adapter = new OpenWeatherMapAdapter(restTemplate, objectMapper);
        ReflectionTestUtils.setField(adapter, "apiKey", "test-key");
        ReflectionTestUtils.setField(adapter, "baseUrl", "https://api.openweathermap.org");
    }

    @Test
    void testGetCurrentWeatherSuccess() {
        // Mock response data
        String geoResponse = "[{\"name\":\"London\",\"country\":\"GB\",\"lat\":51.5085,\"lon\":-0.1257}]";
        String weatherResponse = "{\"main\":{\"temp\":10.0,\"feels_like\":8.5,\"humidity\":80,\"pressure\":1013}," +
                "\"weather\":[{\"main\":\"Clouds\",\"description\":\"overcast clouds\",\"icon\":\"04d\"}]," +
                "\"wind\":{\"speed\":4.5}}";
        String forecastResponse = "{\"list\":[{\"dt\":1705540800,\"main\":{\"temp_max\":12.0,\"temp_min\":9.0," +
                "\"humidity\":75},\"weather\":[{\"main\":\"Clouds\",\"description\":\"cloudy\",\"icon\":\"04d\"}]," +
                "\"wind\":{\"speed\":3.5}}]}";

        when(restTemplate.getForObject(contains("geo/1.0/direct"), eq(String.class)))
                .thenReturn(geoResponse);
        when(restTemplate.getForObject(contains("data/2.5/weather"), eq(String.class)))
                .thenReturn(weatherResponse);
        when(restTemplate.getForObject(contains("data/2.5/forecast"), eq(String.class)))
                .thenReturn(forecastResponse);

        // Test
        WeatherResponse response = adapter.getCurrentWeather("London", "GB");

        // Assertions
        assertNotNull(response);
        assertEquals("London", response.getCity());
        assertEquals("GB", response.getCountry());
        assertEquals(10.0, response.getTemperature());
        assertEquals(80, response.getHumidity());
        assertEquals("Clouds", response.getMain());
        assertNotNull(response.getForecast());
    }

    @Test
    void testSearchCitiesSuccess() {
        String searchResponse = "[{\"name\":\"New York\",\"country\":\"US\",\"lat\":40.7128,\"lon\":-74.0060}," +
                "{\"name\":\"New Orleans\",\"country\":\"US\",\"lat\":29.9511,\"lon\":-90.2623}]";

        when(restTemplate.getForObject(contains("geo/1.0/direct"), eq(String.class)))
                .thenReturn(searchResponse);

        // Test
        java.util.List<WeatherResponse> results = adapter.searchCities("New");

        // Assertions
        assertNotNull(results);
        assertEquals(2, results.size());
        assertEquals("New York", results.get(0).getCity());
        assertEquals("New Orleans", results.get(1).getCity());
    }

    @Test
    void testSearchCitiesNotFound() {
        String emptyResponse = "[]";

        when(restTemplate.getForObject(contains("geo/1.0/direct"), eq(String.class)))
                .thenReturn(emptyResponse);

        // Test
        java.util.List<WeatherResponse> results = adapter.searchCities("NonExistentCity");

        // Assertions
        assertNotNull(results);
        assertTrue(results.isEmpty());
    }
}
