package com.weathercast.service;

import com.weathercast.exception.ApiException;
import com.weathercast.dto.FavouriteLocationDto;
import com.weathercast.dto.ShareLocationRequest;
import com.weathercast.dto.SharedLocationDto;
import com.weathercast.dto.UpdatePermissionRequest;
import com.weathercast.model.FavouriteLocation;
import com.weathercast.model.SharePermission;
import com.weathercast.model.SharedLocation;
import com.weathercast.model.User;
import com.weathercast.repository.FavouriteLocationRepository;
import com.weathercast.repository.SharedLocationRepository;
import com.weathercast.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Service for managing location sharing between users
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SharingService {

    private final SharedLocationRepository sharedLocationRepository;
    private final FavouriteLocationRepository favouriteLocationRepository;
    private final UserRepository userRepository;

    /**
     * Share a location with another user
     */
    @Transactional
    public SharedLocationDto shareLocation(String ownerUsername, ShareLocationRequest request) {
        User owner = findUserByUsername(ownerUsername);
        User sharedWithUser = findUserByUsername(request.getShareWithUsername());
        
        // Cannot share with yourself
        if (owner.getId().equals(sharedWithUser.getId())) {
            throw ApiException.badRequest("You cannot share a location with yourself");
        }

        // Find the location and verify ownership
        FavouriteLocation location = favouriteLocationRepository.findById(request.getLocationId())
                .orElseThrow(() -> ApiException.notFound("Location not found"));

        if (!location.getUser().getId().equals(owner.getId())) {
            throw ApiException.forbidden("You can only share locations that you own");
        }

        // Check if already shared
        if (sharedLocationRepository.existsByLocationIdAndSharedWithUserId(
                location.getId(), sharedWithUser.getId())) {
            throw ApiException.conflict("This location is already shared with " + request.getShareWithUsername());
        }

        // Create the share
        SharedLocation sharedLocation = SharedLocation.builder()
                .location(location)
                .owner(owner)
                .sharedWithUser(sharedWithUser)
                .permission(request.getPermission() != null ? request.getPermission() : SharePermission.VIEW)
                .build();

        sharedLocation = sharedLocationRepository.save(sharedLocation);
        log.info("User '{}' shared location '{}' with user '{}' (permission: {})",
                ownerUsername, location.getCity(), request.getShareWithUsername(), sharedLocation.getPermission());

        return toDto(sharedLocation, owner.getUsername());
    }

    /**
     * Get all locations shared with the current user
     */
    @Transactional(readOnly = true)
    public List<SharedLocationDto> getLocationsSharedWithMe(String username) {
        User user = findUserByUsername(username);
        List<SharedLocation> sharedLocations = sharedLocationRepository.findBySharedWithUserIdOrderByCreatedAtDesc(user.getId());
        
        return sharedLocations.stream()
                .map(sl -> toDto(sl, username))
                .collect(Collectors.toList());
    }

    /**
     * Get all locations the current user has shared with others
     */
    @Transactional(readOnly = true)
    public List<SharedLocationDto> getLocationsSharedByMe(String username) {
        User user = findUserByUsername(username);
        List<SharedLocation> sharedLocations = sharedLocationRepository.findByOwnerIdOrderByCreatedAtDesc(user.getId());
        
        return sharedLocations.stream()
                .map(sl -> toDto(sl, username))
                .collect(Collectors.toList());
    }

    /**
     * Get all shares for a specific location (owner only)
     */
    @Transactional(readOnly = true)
    public List<SharedLocationDto> getSharesForLocation(String username, Long locationId) {
        User user = findUserByUsername(username);
        FavouriteLocation location = favouriteLocationRepository.findById(locationId)
                .orElseThrow(() -> ApiException.notFound("Location not found"));

        // Verify ownership
        if (!location.getUser().getId().equals(user.getId())) {
            throw ApiException.forbidden("You can only view shares for locations you own");
        }

        List<SharedLocation> shares = sharedLocationRepository.findByLocationIdOrderByCreatedAtDesc(locationId);
        return shares.stream()
                .map(sl -> toDto(sl, username))
                .collect(Collectors.toList());
    }

    /**
     * Update permission for a shared location
     */
    @Transactional
    public SharedLocationDto updatePermission(String username, Long shareId, UpdatePermissionRequest request) {
        User user = findUserByUsername(username);
        SharedLocation sharedLocation = sharedLocationRepository.findById(shareId)
                .orElseThrow(() -> ApiException.notFound("Share not found"));

        // Only owner can update permissions
        if (!sharedLocation.getOwner().getId().equals(user.getId())) {
            throw ApiException.forbidden("Only the owner can update sharing permissions");
        }

        sharedLocation.setPermission(request.getPermission());
        sharedLocation = sharedLocationRepository.save(sharedLocation);
        
        log.info("User '{}' updated permission for share {} to {}",
                username, shareId, request.getPermission());

        return toDto(sharedLocation, username);
    }

    /**
     * Revoke sharing (unshare a location)
     */
    @Transactional
    public void revokeShare(String username, Long shareId) {
        User user = findUserByUsername(username);
        SharedLocation sharedLocation = sharedLocationRepository.findById(shareId)
                .orElseThrow(() -> ApiException.notFound("Share not found"));

        // Owner can revoke, or the recipient can remove themselves
        if (!sharedLocation.getOwner().getId().equals(user.getId()) &&
            !sharedLocation.getSharedWithUser().getId().equals(user.getId())) {
            throw ApiException.forbidden("You do not have permission to revoke this share");
        }

        sharedLocationRepository.delete(sharedLocation);
        log.info("User '{}' revoked share {}", username, shareId);
    }

    /**
     * Check if a user has permission to access a location
     */
    @Transactional(readOnly = true)
    public boolean hasAccess(String username, Long locationId, SharePermission requiredPermission) {
        User user = findUserByUsername(username);
        FavouriteLocation location = favouriteLocationRepository.findById(locationId)
                .orElseThrow(() -> ApiException.notFound("Location not found"));

        // Owner always has access
        if (location.getUser().getId().equals(user.getId())) {
            return true;
        }

        // Check shared access
        return sharedLocationRepository.findByLocationIdAndSharedWithUserId(locationId, user.getId())
                .map(share -> {
                    if (requiredPermission == SharePermission.VIEW) {
                        return true; // Both VIEW and EDIT can view
                    }
                    return share.getPermission() == SharePermission.EDIT;
                })
                .orElse(false);
    }

    /**
     * Get the permission level a user has for a location
     */
    @Transactional(readOnly = true)
    public SharePermission getPermissionLevel(String username, Long locationId) {
        User user = findUserByUsername(username);
        FavouriteLocation location = favouriteLocationRepository.findById(locationId)
                .orElseThrow(() -> ApiException.notFound("Location not found"));

        // Owner has full edit rights
        if (location.getUser().getId().equals(user.getId())) {
            return SharePermission.EDIT;
        }

        // Check shared access
        return sharedLocationRepository.findByLocationIdAndSharedWithUserId(locationId, user.getId())
                .map(SharedLocation::getPermission)
                .orElse(null);
    }

    // Helper methods
    private User findUserByUsername(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("No user called \"" + username + "\""));
    }

    private SharedLocationDto toDto(SharedLocation sharedLocation, String currentUsername) {
        FavouriteLocation loc = sharedLocation.getLocation();
        
        FavouriteLocationDto locationDto = FavouriteLocationDto.builder()
                .id(loc.getId())
                .city(loc.getCity())
                .countryCode(loc.getCountryCode())
                .displayName(loc.getDisplayName())
                .latitude(loc.getLatitude())
                .longitude(loc.getLongitude())
                .displayOrder(loc.getDisplayOrder())
                .build();

        return SharedLocationDto.builder()
                .id(sharedLocation.getId())
                .location(locationDto)
                .ownerUsername(sharedLocation.getOwner().getUsername())
                .ownerId(sharedLocation.getOwner().getId())
                .sharedWithUsername(sharedLocation.getSharedWithUser().getUsername())
                .sharedWithUserId(sharedLocation.getSharedWithUser().getId())
                .permission(sharedLocation.getPermission())
                .createdAt(sharedLocation.getCreatedAt())
                .isOwner(sharedLocation.getOwner().getUsername().equals(currentUsername))
                .build();
    }
}
