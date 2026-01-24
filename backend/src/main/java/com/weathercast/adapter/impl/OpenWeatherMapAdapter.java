package com.weathercast.adapter.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.weathercast.adapter.WeatherApiAdapter;
import com.weathercast.dto.WeatherResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

/**
 * OpenWeatherMap API Adapter implementation
 * Adapts OpenWeatherMap API responses to our unified WeatherResponse format
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OpenWeatherMapAdapter implements WeatherApiAdapter {

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    @Value("${weather.api.key:demo}")
    private String apiKey;

    @Value("${weather.api.base-url:https://api.openweathermap.org}")
    private String baseUrl;

    private static final String CURRENT_WEATHER_ENDPOINT = "/data/2.5/weather";
    private static final String FORECAST_ENDPOINT = "/data/2.5/forecast";
    private static final String GEO_ENDPOINT = "/geo/1.0/direct";

    @Override
    public WeatherResponse getCurrentWeather(String city, String countryCode) {
        try {
            String geoUrl = String.format(
                    "%s%s?q=%s%s&limit=1&appid=%s",
                    baseUrl,
                    GEO_ENDPOINT,
                    city,
                    countryCode != null ? "," + countryCode : "",
                    apiKey
            );

            JsonNode geoResponse = objectMapper.readTree(
                    restTemplate.getForObject(geoUrl, String.class)
            );

            if (geoResponse.isArray() && geoResponse.size() > 0) {
                JsonNode location = geoResponse.get(0);
                double latitude = location.get("lat").asDouble();
                double longitude = location.get("lon").asDouble();

                String weatherUrl = String.format(
                        "%s%s?lat=%f&lon=%f&units=metric&appid=%s",
                        baseUrl,
                        CURRENT_WEATHER_ENDPOINT,
                        latitude,
                        longitude,
                        apiKey
                );

                JsonNode weatherData = objectMapper.readTree(
                        restTemplate.getForObject(weatherUrl, String.class)
                );

                String forecastUrl = String.format(
                        "%s%s?lat=%f&lon=%f&units=metric&appid=%s",
                        baseUrl,
                        FORECAST_ENDPOINT,
                        latitude,
                        longitude,
                        apiKey
                );

                JsonNode forecastData = objectMapper.readTree(
                        restTemplate.getForObject(forecastUrl, String.class)
                );

                return buildWeatherResponse(weatherData, forecastData, location);
            } else {
                throw new RuntimeException("City not found: " + city);
            }
        } catch (Exception e) {
            log.error("Error fetching weather for city: {}", city, e);
            throw new RuntimeException("Failed to fetch weather data", e);
        }
    }

    @Override
    public List<WeatherResponse> searchCities(String query) {
        try {
            String url = String.format(
                    "%s%s?q=%s&limit=5&appid=%s",
                    baseUrl,
                    GEO_ENDPOINT,
                    query,
                    apiKey
            );

            JsonNode response = objectMapper.readTree(
                    restTemplate.getForObject(url, String.class)
            );

            List<WeatherResponse> results = new ArrayList<>();
            if (response.isArray()) {
                for (JsonNode node : response) {
                    results.add(WeatherResponse.builder()
                            .city(node.get("name").asText())
                            .country(node.get("country").asText())
                            .latitude(node.get("lat").asDouble())
                            .longitude(node.get("lon").asDouble())
                            .build());
                }
            }
            return results;
        } catch (Exception e) {
            log.error("Error searching cities: {}", query, e);
            throw new RuntimeException("Failed to search cities", e);
        }
    }

    @Override
    public WeatherResponse getWeatherByCoords(double latitude, double longitude) {
        try {
            // First get the location name via reverse geocoding
            String reverseGeoUrl = String.format(
                    "%s/geo/1.0/reverse?lat=%f&lon=%f&limit=1&appid=%s",
                    baseUrl,
                    latitude,
                    longitude,
                    apiKey
            );

            JsonNode geoResponse = objectMapper.readTree(
                    restTemplate.getForObject(reverseGeoUrl, String.class)
            );

            JsonNode location;
            if (geoResponse.isArray() && geoResponse.size() > 0) {
                location = geoResponse.get(0);
            } else {
                // Fallback - create a basic location node
                location = objectMapper.createObjectNode()
                        .put("name", "Unknown Location")
                        .put("country", "")
                        .put("lat", latitude)
                        .put("lon", longitude);
            }

            // Get weather data
            String weatherUrl = String.format(
                    "%s%s?lat=%f&lon=%f&units=metric&appid=%s",
                    baseUrl,
                    CURRENT_WEATHER_ENDPOINT,
                    latitude,
                    longitude,
                    apiKey
            );

            JsonNode weatherData = objectMapper.readTree(
                    restTemplate.getForObject(weatherUrl, String.class)
            );

            // Get forecast data
            String forecastUrl = String.format(
                    "%s%s?lat=%f&lon=%f&units=metric&appid=%s",
                    baseUrl,
                    FORECAST_ENDPOINT,
                    latitude,
                    longitude,
                    apiKey
            );

            JsonNode forecastData = objectMapper.readTree(
                    restTemplate.getForObject(forecastUrl, String.class)
            );

            return buildWeatherResponse(weatherData, forecastData, location);
        } catch (Exception e) {
            log.error("Error fetching weather for coordinates: {}, {}", latitude, longitude, e);
            throw new RuntimeException("Failed to fetch weather data", e);
        }
    }

    private WeatherResponse buildWeatherResponse(JsonNode weatherData, JsonNode forecastData, JsonNode location) {
        try {
            JsonNode main = weatherData.get("main");
            JsonNode weather = weatherData.get("weather").get(0);
            JsonNode wind = weatherData.get("wind");

            List<WeatherResponse.ForecastDay> forecastDays = parseForecast(forecastData);

            return WeatherResponse.builder()
                    .city(location.get("name").asText())
                    .country(location.get("country").asText())
                    .latitude(location.get("lat").asDouble())
                    .longitude(location.get("lon").asDouble())
                    .temperature(main.get("temp").asDouble())
                    .feelsLike(main.get("feels_like").asDouble())
                    .humidity(main.get("humidity").asInt())
                    .pressure(main.get("pressure").asInt())
                    .windSpeed(wind.get("speed").asDouble())
                    .description(weather.get("description").asText())
                    .main(weather.get("main").asText())
                    .icon(weather.get("icon").asText())
                    .forecast(forecastDays)
                    .build();
        } catch (Exception e) {
            log.error("Error building weather response", e);
            throw new RuntimeException("Failed to parse weather data", e);
        }
    }

    private List<WeatherResponse.ForecastDay> parseForecast(JsonNode forecastData) {
        Map<String, WeatherResponse.ForecastDay> dailyForecasts = new LinkedHashMap<>();

        JsonNode list = forecastData.get("list");
        for (JsonNode item : list) {
            long dt = item.get("dt").asLong();
            LocalDate forecastDate = Instant.ofEpochSecond(dt)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDate();
            String dateStr = forecastDate.toString();

            JsonNode main = item.get("main");
            JsonNode weather = item.get("weather").get(0);
            JsonNode wind = item.get("wind");

            WeatherResponse.ForecastDay day = WeatherResponse.ForecastDay.builder()
                    .date(dateStr)
                    .tempMax(main.get("temp_max").asDouble())
                    .tempMin(main.get("temp_min").asDouble())
                    .description(weather.get("description").asText())
                    .main(weather.get("main").asText())
                    .icon(weather.get("icon").asText())
                    .windSpeed(wind.get("speed").asDouble())
                    .humidity(main.get("humidity").asInt())
                    .build();

            // Keep the first forecast for each day (morning)
            if (!dailyForecasts.containsKey(dateStr)) {
                dailyForecasts.put(dateStr, day);
            }

            // Return only 5 days
            if (dailyForecasts.size() >= 5) {
                break;
            }
        }

        return new ArrayList<>(dailyForecasts.values());
    }
}
