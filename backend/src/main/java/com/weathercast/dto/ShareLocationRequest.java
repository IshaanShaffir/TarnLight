package com.weathercast.dto;

import com.weathercast.model.SharePermission;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request DTO for sharing a location with another user
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ShareLocationRequest {
    
    /**
     * ID of the favourite location to share
     */
    @NotNull(message = "Location ID is required")
    private Long locationId;
    
    /**
     * Username of the user to share with
     */
    @NotNull(message = "Username to share with is required")
    private String shareWithUsername;
    
    /**
     * Permission level (VIEW or EDIT)
     */
    @Builder.Default
    private SharePermission permission = SharePermission.VIEW;
}
