package com.weathercast.service;

import com.weathercast.dto.ChangePasswordRequest;
import com.weathercast.dto.UpdateProfileRequest;
import com.weathercast.dto.UpdateProfileResponse;
import com.weathercast.dto.UserProfileDto;
import com.weathercast.model.User;
import com.weathercast.repository.UserRepository;
import com.weathercast.security.JwtTokenProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service for user profile and settings operations
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    /**
     * Get user profile by username
     */
    public UserProfileDto getProfile(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));
        return toProfileDto(user);
    }

    /**
     * Update user profile
     */
    @Transactional
    public UpdateProfileResponse updateProfile(String username, UpdateProfileRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));

        boolean usernameChanged = false;
        String newUsername = username;

        if (request.getUsername() != null && !request.getUsername().isBlank()) {
            // Check if new username is already taken by another user
            if (!request.getUsername().equals(username)) {
                if (userRepository.existsByUsername(request.getUsername())) {
                    throw new RuntimeException("Username already taken");
                }
                user.setUsername(request.getUsername());
                newUsername = request.getUsername();
                usernameChanged = true;
            }
        }

        if (request.getAvatarUrl() != null) {
            user.setAvatarUrl(request.getAvatarUrl());
        }

        user = userRepository.save(user);
        log.info("Updated profile for user: {}", user.getUsername());

        // Generate new token if username changed
        String newToken = null;
        if (usernameChanged) {
            newToken = jwtTokenProvider.generateTokenForUsername(newUsername);
            log.info("Generated new token for changed username: {}", newUsername);
        }

        return toUpdateProfileResponse(user, newToken);
    }

    /**
     * Change user password
     */
    @Transactional
    public void changePassword(String username, ChangePasswordRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));

        // Verify current password
        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new RuntimeException("Current password is incorrect");
        }

        // Update password
        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
        log.info("Password changed for user: {}", username);
    }

    /**
     * Logout from all devices by incrementing token version
     */
    @Transactional
    public void logoutAllDevices(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));

        user.setTokenVersion(user.getTokenVersion() + 1);
        userRepository.save(user);
        log.info("Logged out all devices for user: {}", username);
    }

    /**
     * Get current token version for a user
     */
    public Integer getTokenVersion(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));
        return user.getTokenVersion();
    }

    /**
     * Delete user account
     */
    @Transactional
    public void deleteAccount(String username, String password) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("User not found: " + username));

        // Verify password before deletion
        if (!passwordEncoder.matches(password, user.getPassword())) {
            throw new RuntimeException("Password is incorrect");
        }

        userRepository.delete(user);
        log.info("Deleted account for user: {}", username);
    }

    /**
     * Convert User entity to UserProfileDto
     */
    private UserProfileDto toProfileDto(User user) {
        return UserProfileDto.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .build();
    }

    /**
     * Convert User entity to UpdateProfileResponse with optional token
     */
    private UpdateProfileResponse toUpdateProfileResponse(User user, String token) {
        return UpdateProfileResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .token(token)
                .build();
    }
}
