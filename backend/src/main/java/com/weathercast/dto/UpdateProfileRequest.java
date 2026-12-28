package com.weathercast.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * DTO for updating user profile
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateProfileRequest {
    
    @Size(min = 3, max = 50, message = "Username must be between 3 and 50 characters")
    @Pattern(regexp = "[^@]*", message = "Usernames can't contain @")
    private String username;
    
    @Size(max = 500, message = "Avatar URL must not exceed 500 characters")
    @Pattern(regexp = "(https://.*)?", message = "Use a link that starts with https://")
    private String avatarUrl;
}
