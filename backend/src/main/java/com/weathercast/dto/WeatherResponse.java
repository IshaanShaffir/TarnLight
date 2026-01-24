package com.weathercast.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WeatherResponse {
    private String city;
    private String country;
    private double latitude;
    private double longitude;
    private double temperature;
    private double feelsLike;
    private int humidity;
    private int pressure;
    private double windSpeed;
    private String description;
    private String main;
    private String icon;
    private List<ForecastDay> forecast;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class ForecastDay {
        private String date;
        private double tempMax;
        private double tempMin;
        private String description;
        private String main;
        private String icon;
        private double windSpeed;
        private int humidity;
    }
}
