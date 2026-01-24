package com.weathercast.dto;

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
    private String city;
    private String countryCode;
    private String displayName;
    private Double latitude;
    private Double longitude;
    private Integer displayOrder;
}
