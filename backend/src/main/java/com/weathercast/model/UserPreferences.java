package com.weathercast.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * User Preferences Entity
 * Stores user-specific settings for weather display
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "user_preferences")
public class UserPreferences {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    /**
     * Temperature unit: CELSIUS or FAHRENHEIT
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "temperature_unit", nullable = false)
    @Builder.Default
    private TemperatureUnit temperatureUnit = TemperatureUnit.CELSIUS;

    /**
     * Wind speed unit: MS (m/s), KMH (km/h), or MPH (mph)
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "wind_speed_unit", nullable = false)
    @Builder.Default
    private WindSpeedUnit windSpeedUnit = WindSpeedUnit.MS;

    /**
     * Date format: DMY (dd/MM/yyyy), MDY (MM/dd/yyyy), or YMD (yyyy-MM-dd)
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "date_format", nullable = false)
    @Builder.Default
    private DateFormat dateFormat = DateFormat.DMY;

    /**
     * Default city for weather display
     */
    @Column(name = "default_city", length = 100)
    @Builder.Default
    private String defaultCity = "London";

    /**
     * Default country code for weather display
     */
    @Column(name = "default_country_code", length = 2)
    @Builder.Default
    private String defaultCountryCode = "GB";

    /**
     * Number of forecast days to display (1-7)
     */
    @Column(name = "forecast_days")
    @Builder.Default
    private Integer forecastDays = 5;

    /**
     * Use 24-hour time format
     */
    @Column(name = "use_24_hour", nullable = false)
    @Builder.Default
    private Boolean use24Hour = true;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    /**
     * Temperature unit options
     */
    public enum TemperatureUnit {
        CELSIUS,
        FAHRENHEIT
    }

    /**
     * Wind speed unit options
     */
    public enum WindSpeedUnit {
        MS,    // meters per second
        KMH,   // kilometers per hour
        MPH    // miles per hour
    }

    /**
     * Date format options
     */
    public enum DateFormat {
        DMY,   // dd/MM/yyyy
        MDY,   // MM/dd/yyyy
        YMD    // yyyy-MM-dd
    }
}
