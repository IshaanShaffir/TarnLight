package com.weathercast.dto;

import com.weathercast.model.SharePermission;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request DTO for updating permission on a shared location
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdatePermissionRequest {
    
    /**
     * New permission level
     */
    @NotNull(message = "Permission is required")
    private SharePermission permission;
}
