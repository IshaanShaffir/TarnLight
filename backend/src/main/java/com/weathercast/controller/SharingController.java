package com.weathercast.controller;

import com.weathercast.dto.ShareLocationRequest;
import com.weathercast.dto.SharedLocationDto;
import com.weathercast.dto.UpdatePermissionRequest;
import com.weathercast.model.SharePermission;
import com.weathercast.service.SharingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * REST Controller for managing location sharing between users
 */
@Slf4j
@RestController
@RequestMapping("/sharing")
@RequiredArgsConstructor
@Tag(name = "Sharing", description = "Share locations with other users")
public class SharingController {

    private final SharingService sharingService;

    /**
     * Share a location with another user
     */
    @PostMapping
    @Operation(summary = "Share a location", description = "Share one of your favourite locations with another user")
    public ResponseEntity<SharedLocationDto> shareLocation(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody ShareLocationRequest request) {
        log.debug("User '{}' sharing location {} with '{}'",
                userDetails.getUsername(), request.getLocationId(), request.getShareWithUsername());
        SharedLocationDto shared = sharingService.shareLocation(userDetails.getUsername(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(shared);
    }

    /**
     * Get all locations shared with the current user
     */
    @GetMapping("/shared-with-me")
    @Operation(summary = "Get shared with me", description = "Get all locations other users have shared with you")
    public ResponseEntity<List<SharedLocationDto>> getLocationsSharedWithMe(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting locations shared with user: {}", userDetails.getUsername());
        List<SharedLocationDto> locations = sharingService.getLocationsSharedWithMe(userDetails.getUsername());
        return ResponseEntity.ok(locations);
    }

    /**
     * Get all locations the current user has shared with others
     */
    @GetMapping("/shared-by-me")
    @Operation(summary = "Get shared by me", description = "Get all locations you have shared with other users")
    public ResponseEntity<List<SharedLocationDto>> getLocationsSharedByMe(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting locations shared by user: {}", userDetails.getUsername());
        List<SharedLocationDto> locations = sharingService.getLocationsSharedByMe(userDetails.getUsername());
        return ResponseEntity.ok(locations);
    }

    /**
     * Get all shares for a specific location
     */
    @GetMapping("/location/{locationId}")
    @Operation(summary = "Get shares for location", description = "Get all users a specific location is shared with (owner only)")
    public ResponseEntity<List<SharedLocationDto>> getSharesForLocation(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long locationId) {
        log.debug("Getting shares for location {} by user: {}", locationId, userDetails.getUsername());
        List<SharedLocationDto> shares = sharingService.getSharesForLocation(userDetails.getUsername(), locationId);
        return ResponseEntity.ok(shares);
    }

    /**
     * Update permission for a shared location
     */
    @PutMapping("/{shareId}/permission")
    @Operation(summary = "Update permission", description = "Update the permission level for a shared location (owner only)")
    public ResponseEntity<SharedLocationDto> updatePermission(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long shareId,
            @Valid @RequestBody UpdatePermissionRequest request) {
        log.debug("Updating permission for share {} by user: {}", shareId, userDetails.getUsername());
        SharedLocationDto updated = sharingService.updatePermission(userDetails.getUsername(), shareId, request);
        return ResponseEntity.ok(updated);
    }

    /**
     * Revoke a share (unshare)
     */
    @DeleteMapping("/{shareId}")
    @Operation(summary = "Revoke share", description = "Revoke sharing for a location (owner can revoke, recipient can remove themselves)")
    public ResponseEntity<Void> revokeShare(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long shareId) {
        log.debug("Revoking share {} by user: {}", shareId, userDetails.getUsername());
        sharingService.revokeShare(userDetails.getUsername(), shareId);
        return ResponseEntity.noContent().build();
    }

    /**
     * Check access permission for a location
     */
    @GetMapping("/check-access/{locationId}")
    @Operation(summary = "Check access", description = "Check if you have access to a specific location")
    public ResponseEntity<Map<String, Object>> checkAccess(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long locationId) {
        log.debug("Checking access for location {} by user: {}", locationId, userDetails.getUsername());
        
        boolean hasViewAccess = sharingService.hasAccess(userDetails.getUsername(), locationId, SharePermission.VIEW);
        boolean hasEditAccess = sharingService.hasAccess(userDetails.getUsername(), locationId, SharePermission.EDIT);
        SharePermission permissionLevel = sharingService.getPermissionLevel(userDetails.getUsername(), locationId);
        
        return ResponseEntity.ok(Map.of(
                "hasViewAccess", hasViewAccess,
                "hasEditAccess", hasEditAccess,
                "permissionLevel", permissionLevel != null ? permissionLevel.toString() : "NONE"
        ));
    }
}
