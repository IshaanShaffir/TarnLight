package com.weathercast.dto;

import com.weathercast.model.SharePermission;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Response DTO for shared location information
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SharedLocationDto {
    
    /**
     * ID of the share record
     */
    private Long id;
    
    /**
     * The shared location details
     */
    private FavouriteLocationDto location;
    
    /**
     * Username of the location owner
     */
    private String ownerUsername;
    
    /**
     * User ID of the owner
     */
    private Long ownerId;
    
    /**
     * Username of the user the location is shared with
     */
    private String sharedWithUsername;
    
    /**
     * User ID of the user shared with
     */
    private Long sharedWithUserId;
    
    /**
     * Permission level
     */
    private SharePermission permission;
    
    /**
     * When the share was created
     */
    private LocalDateTime createdAt;
    
    /**
     * Whether the current user is the owner (for UI display)
     */
    private Boolean isOwner;
}
