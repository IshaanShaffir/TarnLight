package com.weathercast.adapter.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.weathercast.dto.WeatherResponse;
import com.weathercast.exception.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.net.URI;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OpenWeatherMapAdapterTest {

    private static final String LONDON = "[{\"name\":\"London\",\"country\":\"GB\",\"lat\":51.5085,\"lon\":-0.1257}]";
    private static final String CURRENT = "{\"main\":{\"temp\":10.0,\"feels_like\":8.5,\"humidity\":80,\"pressure\":1013},"
            + "\"weather\":[{\"main\":\"Clouds\",\"description\":\"overcast clouds\",\"icon\":\"04d\"}],\"wind\":{\"speed\":4.5}}";

    @Mock
    private RestTemplate restTemplate;

    private OpenWeatherMapAdapter adapter;

    @BeforeEach
    void setUp() {
        adapter = new OpenWeatherMapAdapter(restTemplate, new ObjectMapper());
        ReflectionTestUtils.setField(adapter, "apiKey", "test-key");
        ReflectionTestUtils.setField(adapter, "baseUrl", "https://api.openweathermap.org");
    }

    private void respond(String path, String body) {
        when(restTemplate.getForObject(argThat((URI uri) -> uri != null && uri.getPath().equals(path)), eq(String.class)))
                .thenReturn(body);
    }

    private static String slot(long dt, double max, double min, String main) {
        return String.format(java.util.Locale.ROOT, "{\"dt\":%d,\"main\":{\"temp_max\":%f,\"temp_min\":%f,\"humidity\":75},"
                + "\"weather\":[{\"main\":\"%s\",\"description\":\"x\",\"icon\":\"04d\"}],\"wind\":{\"speed\":3.5}}", dt, max, min, main);
    }

    @Test
    void returnsCurrentConditions() {
        respond("/geo/1.0/direct", LONDON);
        respond("/data/2.5/weather", CURRENT);
        respond("/data/2.5/forecast", "{\"city\":{\"timezone\":0},\"list\":[]}");

        WeatherResponse response = adapter.getCurrentWeather("London", "GB");

        assertEquals("London", response.getCity());
        assertEquals(10.0, response.getTemperature());
        assertEquals(80, response.getHumidity());
        assertEquals("Clouds", response.getMain());
    }

    @Test
    void dailyHighAndLowSpanTheWholeDay() {
        long midnight = 1705536000L; // 2024-01-18T00:00Z
        respond("/geo/1.0/direct", LONDON);
        respond("/data/2.5/weather", CURRENT);
        respond("/data/2.5/forecast", "{\"city\":{\"timezone\":0},\"list\":["
                + slot(midnight, 2, 2, "Snow") + "," + slot(midnight + 12 * 3600, 9, 8, "Clear") + ","
                + slot(midnight + 21 * 3600, 1, -3, "Snow") + "]}");

        List<WeatherResponse.ForecastDay> days = adapter.getCurrentWeather("London", "GB").getForecast();

        assertEquals(1, days.size());
        assertEquals("2024-01-18", days.get(0).getDate());
        assertEquals(9, days.get(0).getTempMax());
        assertEquals(-3, days.get(0).getTempMin());
        assertEquals("Clear", days.get(0).getMain());
    }

    @Test
    void daysFollowTheCitysOwnCalendar() {
        long lateEveningUtc = 1705532400L; // 2024-01-17T23:00Z, already the 18th in Tokyo
        respond("/geo/1.0/direct", LONDON);
        respond("/data/2.5/weather", CURRENT);
        respond("/data/2.5/forecast", "{\"city\":{\"timezone\":32400},\"list\":[" + slot(lateEveningUtc, 5, 5, "Clear") + "]}");

        assertEquals("2024-01-18", adapter.getCurrentWeather("Tokyo", "JP").getForecast().get(0).getDate());
    }

    @Test
    void encodesUserInputInTheQuery() {
        respond("/geo/1.0/direct", "[]");

        assertTrue(adapter.searchCities("São Paulo&limit=50").isEmpty());

        ArgumentCaptor<URI> uri = ArgumentCaptor.forClass(URI.class);
        verify(restTemplate).getForObject(uri.capture(), eq(String.class));
        assertTrue(uri.getValue().getRawQuery().contains("q=S%C3%A3o%20Paulo%26limit%3D50"), uri.getValue().getRawQuery());
    }

    @Test
    void unknownCityIsNotFound() {
        respond("/geo/1.0/direct", "[]");

        ApiException e = assertThrows(ApiException.class, () -> adapter.getCurrentWeather("Nowhere", null));
        assertEquals(HttpStatus.NOT_FOUND, e.getStatus());
    }

    @Test
    void upstreamFailureIsReportedWithoutLeakingTheKey() {
        when(restTemplate.getForObject(any(URI.class), eq(String.class)))
                .thenThrow(new ResourceAccessException("I/O error on GET https://x?appid=test-key"));

        ApiException e = assertThrows(ApiException.class, () -> adapter.searchCities("London"));
        assertEquals(HttpStatus.BAD_GATEWAY, e.getStatus());
        assertFalse(e.getMessage().contains("test-key"));
    }
}
