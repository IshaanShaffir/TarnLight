package com.weathercast.dto;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.DecimalMax;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO for favourite location
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FavouriteLocationDto {
    private Long id;

    @Size(max = 100, message = "That name is too long")
    private String city;

    @Size(max = 2, message = "Country codes have two letters")
    private String countryCode;

    @Size(max = 100, message = "That name is too long")
    private String displayName;

    // Shared places reach other people, whose forecasts would fail on an impossible position
    @DecimalMin(value = "-90", message = "That isn't a place on Earth")
    @DecimalMax(value = "90", message = "That isn't a place on Earth")
    private Double latitude;

    @DecimalMin(value = "-180", message = "That isn't a place on Earth")
    @DecimalMax(value = "180", message = "That isn't a place on Earth")
    private Double longitude;

    private Integer displayOrder;
}
