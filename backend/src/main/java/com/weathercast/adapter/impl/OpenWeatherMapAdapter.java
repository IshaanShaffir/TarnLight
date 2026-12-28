package com.weathercast.adapter.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.weathercast.adapter.WeatherApiAdapter;
import com.weathercast.dto.WeatherResponse;
import com.weathercast.exception.ApiException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * OpenWeatherMap API Adapter implementation
 * Adapts OpenWeatherMap API responses to our unified WeatherResponse format
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OpenWeatherMapAdapter implements WeatherApiAdapter {

    private static final String CURRENT_WEATHER_ENDPOINT = "/data/2.5/weather";
    private static final String FORECAST_ENDPOINT = "/data/2.5/forecast";
    private static final String GEO_ENDPOINT = "/geo/1.0/direct";
    private static final String REVERSE_GEO_ENDPOINT = "/geo/1.0/reverse";
    private static final int FORECAST_DAYS = 5;

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper;

    @Value("${weather.api.key:}")
    private String apiKey;

    @Value("${weather.api.base-url:https://api.openweathermap.org}")
    private String baseUrl;

    @Override
    public WeatherResponse getCurrentWeather(String city, String countryCode) {
        String query = countryCode != null && !countryCode.isBlank() ? city + "," + countryCode : city;
        JsonNode matches = get(GEO_ENDPOINT, Map.of("q", query, "limit", 1));
        if (matches.isEmpty()) {
            throw ApiException.notFound("City not found: " + city);
        }
        JsonNode location = matches.get(0);
        return fetchWeather(location, location.path("lat").asDouble(), location.path("lon").asDouble());
    }

    @Override
    public List<WeatherResponse> searchCities(String query) {
        List<WeatherResponse> results = new ArrayList<>();
        for (JsonNode node : get(GEO_ENDPOINT, Map.of("q", query, "limit", 5))) {
            results.add(WeatherResponse.builder()
                    .city(node.path("name").asText())
                    .country(node.path("country").asText())
                    .latitude(node.path("lat").asDouble())
                    .longitude(node.path("lon").asDouble())
                    .build());
        }
        return results;
    }

    @Override
    public WeatherResponse getWeatherByCoords(double latitude, double longitude) {
        JsonNode matches = get(REVERSE_GEO_ENDPOINT, Map.of("lat", latitude, "lon", longitude, "limit", 1));
        JsonNode location = matches.isEmpty()
                ? objectMapper.createObjectNode().put("name", "Unknown location").put("country", "")
                : matches.get(0);
        return fetchWeather(location, latitude, longitude);
    }

    private WeatherResponse fetchWeather(JsonNode location, double latitude, double longitude) {
        Map<String, Object> params = Map.of("lat", latitude, "lon", longitude, "units", "metric");
        JsonNode current = get(CURRENT_WEATHER_ENDPOINT, params);
        JsonNode forecast = get(FORECAST_ENDPOINT, params);

        JsonNode main = current.path("main");
        JsonNode weather = current.path("weather").path(0);

        return WeatherResponse.builder()
                .city(location.path("name").asText())
                .country(location.path("country").asText())
                .latitude(latitude)
                .longitude(longitude)
                .temperature(main.path("temp").asDouble())
                .feelsLike(main.path("feels_like").asDouble())
                .humidity(main.path("humidity").asInt())
                .pressure(main.path("pressure").asInt())
                .windSpeed(current.path("wind").path("speed").asDouble())
                .description(weather.path("description").asText())
                .main(weather.path("main").asText())
                .icon(weather.path("icon").asText())
                .forecast(parseForecast(forecast))
                .build();
    }

    /**
     * The API returns 3-hour slots. Group them by the city's own calendar day, take the high and low
     * across the whole day, and describe the day by its slot closest to early afternoon.
     */
    private List<WeatherResponse.ForecastDay> parseForecast(JsonNode forecast) {
        ZoneOffset cityOffset = ZoneOffset.ofTotalSeconds(forecast.path("city").path("timezone").asInt(0));

        Map<LocalDate, List<JsonNode>> slotsByDay = new LinkedHashMap<>();
        for (JsonNode slot : forecast.path("list")) {
            slotsByDay.computeIfAbsent(localTime(slot, cityOffset).toLocalDate(), day -> new ArrayList<>()).add(slot);
        }

        return slotsByDay.entrySet().stream()
                .limit(FORECAST_DAYS)
                .map(entry -> summariseDay(entry.getKey(), entry.getValue(), cityOffset))
                .toList();
    }

    private WeatherResponse.ForecastDay summariseDay(LocalDate date, List<JsonNode> slots, ZoneOffset cityOffset) {
        JsonNode midday = slots.stream()
                .min(Comparator.comparingInt(slot -> Math.abs(localTime(slot, cityOffset).getHour() - 13)))
                .orElseThrow();
        JsonNode weather = midday.path("weather").path(0);

        return WeatherResponse.ForecastDay.builder()
                .date(date.toString())
                .tempMax(slots.stream().mapToDouble(s -> s.path("main").path("temp_max").asDouble()).max().orElseThrow())
                .tempMin(slots.stream().mapToDouble(s -> s.path("main").path("temp_min").asDouble()).min().orElseThrow())
                .description(weather.path("description").asText())
                .main(weather.path("main").asText())
                .icon(weather.path("icon").asText())
                .windSpeed(midday.path("wind").path("speed").asDouble())
                .humidity(midday.path("main").path("humidity").asInt())
                .build();
    }

    private static OffsetDateTime localTime(JsonNode slot, ZoneOffset offset) {
        return Instant.ofEpochSecond(slot.path("dt").asLong()).atOffset(offset);
    }

    private JsonNode get(String endpoint, Map<String, Object> params) {
        if (apiKey.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Weather lookups are off: OPENWEATHER_API_KEY is not set on the server");
        }

        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(baseUrl).path(endpoint);
        Map<String, Object> variables = new LinkedHashMap<>(params);
        variables.put("appid", apiKey);
        variables.keySet().forEach(name -> builder.queryParam(name, "{" + name + "}"));
        URI uri = builder.encode().buildAndExpand(variables).toUri();

        try {
            return objectMapper.readTree(restTemplate.getForObject(uri, String.class));
        } catch (RestClientResponseException e) {
            log.error("OpenWeatherMap {} returned {}", endpoint, e.getStatusCode());
        } catch (RestClientException e) {
            // Don't log the exception itself: its message contains the full URL, API key included.
            log.error("OpenWeatherMap {} failed: {}", endpoint, e.getClass().getSimpleName());
        } catch (JsonProcessingException e) {
            log.error("OpenWeatherMap {} returned unreadable JSON", endpoint, e);
        }
        throw new ApiException(HttpStatus.BAD_GATEWAY, "The weather service isn't responding. Try again in a moment.");
    }
}
