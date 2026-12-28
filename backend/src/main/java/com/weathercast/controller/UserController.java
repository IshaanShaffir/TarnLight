package com.weathercast.controller;

import com.weathercast.dto.ChangePasswordRequest;
import com.weathercast.dto.UpdateProfileRequest;
import com.weathercast.dto.UpdateProfileResponse;
import com.weathercast.dto.UserProfileDto;
import com.weathercast.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Controller for user profile and settings
 */
@Slf4j
@RestController
@RequestMapping("/user")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    /**
     * Get current user's profile
     */
    @GetMapping("/profile")
    public ResponseEntity<UserProfileDto> getProfile(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting profile for user: {}", userDetails.getUsername());
        UserProfileDto profile = userService.getProfile(userDetails.getUsername());
        return ResponseEntity.ok(profile);
    }

    /**
     * Update user profile (username and/or avatar)
     * Returns new JWT token if username was changed
     */
    @PutMapping("/profile")
    public ResponseEntity<UpdateProfileResponse> updateProfile(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody UpdateProfileRequest request) {
        log.debug("Updating profile for user: {}", userDetails.getUsername());
        UpdateProfileResponse response = userService.updateProfile(userDetails.getUsername(), request);
        return ResponseEntity.ok(response);
    }

    /**
     * Change password
     */
    @PostMapping("/change-password")
    public ResponseEntity<Map<String, String>> changePassword(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody ChangePasswordRequest request) {
        log.debug("Changing password for user: {}", userDetails.getUsername());
        String token = userService.changePassword(userDetails.getUsername(), request);
        return ResponseEntity.ok(Map.of("message", "Password changed successfully", "token", token));
    }

    /**
     * Logout from all devices
     */
    @PostMapping("/logout-all")
    public ResponseEntity<Map<String, String>> logoutAllDevices(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Logging out all devices for user: {}", userDetails.getUsername());
        userService.logoutAllDevices(userDetails.getUsername());
        return ResponseEntity.ok(Map.of("message", "Logged out from all devices"));
    }

    /**
     * Delete account
     */
    @DeleteMapping("/account")
    public ResponseEntity<Map<String, String>> deleteAccount(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody Map<String, String> request) {
        log.debug("Deleting account for user: {}", userDetails.getUsername());
        String password = request.get("password");
        if (password == null || password.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Password is required"));
        }
        userService.deleteAccount(userDetails.getUsername(), password);
        return ResponseEntity.ok(Map.of("message", "Account deleted successfully"));
    }
}
