package com.weathercast.service;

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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SharingServiceTest {

    @Mock
    private SharedLocationRepository sharedLocationRepository;

    @Mock
    private FavouriteLocationRepository favouriteLocationRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private SharingService sharingService;

    private User owner;
    private User recipient;
    private FavouriteLocation location;
    private SharedLocation sharedLocation;

    @BeforeEach
    void setUp() {
        owner = User.builder()
                .id(1L)
                .username("owner")
                .email("owner@example.com")
                .build();

        recipient = User.builder()
                .id(2L)
                .username("recipient")
                .email("recipient@example.com")
                .build();

        location = FavouriteLocation.builder()
                .id(100L)
                .user(owner)
                .city("London")
                .countryCode("GB")
                .displayName("London, UK")
                .latitude(51.5074)
                .longitude(-0.1278)
                .displayOrder(0)
                .build();

        sharedLocation = SharedLocation.builder()
                .id(1000L)
                .location(location)
                .owner(owner)
                .sharedWithUser(recipient)
                .permission(SharePermission.VIEW)
                .createdAt(LocalDateTime.now())
                .build();
    }

    @Nested
    @DisplayName("Share Location Tests")
    class ShareLocationTests {

        @Test
        @DisplayName("Should successfully share a location with VIEW permission")
        void shareLocation_Success_ViewPermission() {
            // Arrange
            ShareLocationRequest request = ShareLocationRequest.builder()
                    .locationId(100L)
                    .shareWithUsername("recipient")
                    .permission(SharePermission.VIEW)
                    .build();

            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.existsByLocationIdAndSharedWithUserId(100L, 2L)).thenReturn(false);
            when(sharedLocationRepository.save(any(SharedLocation.class))).thenAnswer(invocation -> {
                SharedLocation sl = invocation.getArgument(0);
                sl.setId(1000L);
                sl.setCreatedAt(LocalDateTime.now());
                return sl;
            });

            // Act
            SharedLocationDto result = sharingService.shareLocation("owner", request);

            // Assert
            assertNotNull(result);
            assertEquals(1000L, result.getId());
            assertEquals("London", result.getLocation().getCity());
            assertEquals("owner", result.getOwnerUsername());
            assertEquals("recipient", result.getSharedWithUsername());
            assertEquals(SharePermission.VIEW, result.getPermission());
            assertTrue(result.getIsOwner());

            verify(sharedLocationRepository).save(any(SharedLocation.class));
        }

        @Test
        @DisplayName("Should successfully share a location with EDIT permission")
        void shareLocation_Success_EditPermission() {
            // Arrange
            ShareLocationRequest request = ShareLocationRequest.builder()
                    .locationId(100L)
                    .shareWithUsername("recipient")
                    .permission(SharePermission.EDIT)
                    .build();

            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.existsByLocationIdAndSharedWithUserId(100L, 2L)).thenReturn(false);
            when(sharedLocationRepository.save(any(SharedLocation.class))).thenAnswer(invocation -> {
                SharedLocation sl = invocation.getArgument(0);
                sl.setId(1000L);
                sl.setCreatedAt(LocalDateTime.now());
                return sl;
            });

            // Act
            SharedLocationDto result = sharingService.shareLocation("owner", request);

            // Assert
            assertNotNull(result);
            assertEquals(SharePermission.EDIT, result.getPermission());
        }

        @Test
        @DisplayName("Should fail when trying to share with yourself")
        void shareLocation_FailWhenSharingWithSelf() {
            // Arrange
            ShareLocationRequest request = ShareLocationRequest.builder()
                    .locationId(100L)
                    .shareWithUsername("owner")
                    .permission(SharePermission.VIEW)
                    .build();

            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));

            // Act & Assert
            RuntimeException exception = assertThrows(RuntimeException.class,
                    () -> sharingService.shareLocation("owner", request));
            assertEquals("You cannot share a location with yourself", exception.getMessage());
        }

        @Test
        @DisplayName("Should fail when location doesn't belong to user")
        void shareLocation_FailWhenNotOwner() {
            // Arrange
            User thirdParty = User.builder().id(3L).username("thirdparty").build();
            ShareLocationRequest request = ShareLocationRequest.builder()
                    .locationId(100L)
                    .shareWithUsername("recipient")
                    .permission(SharePermission.VIEW)
                    .build();

            // Location belongs to "owner", but we're trying to share as "thirdparty"
            when(userRepository.findByUsername("thirdparty")).thenReturn(Optional.of(thirdParty));
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));

            // Act & Assert
            RuntimeException exception = assertThrows(RuntimeException.class,
                    () -> sharingService.shareLocation("thirdparty", request));
            assertEquals("You can only share locations that you own", exception.getMessage());
        }

        @Test
        @DisplayName("Should fail when location already shared with user")
        void shareLocation_FailWhenAlreadyShared() {
            // Arrange
            ShareLocationRequest request = ShareLocationRequest.builder()
                    .locationId(100L)
                    .shareWithUsername("recipient")
                    .permission(SharePermission.VIEW)
                    .build();

            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.existsByLocationIdAndSharedWithUserId(100L, 2L)).thenReturn(true);

            // Act & Assert
            RuntimeException exception = assertThrows(RuntimeException.class,
                    () -> sharingService.shareLocation("owner", request));
            assertTrue(exception.getMessage().contains("already shared"));
        }
    }

    @Nested
    @DisplayName("Get Shared Locations Tests")
    class GetSharedLocationsTests {

        @Test
        @DisplayName("Should return locations shared with user")
        void getLocationsSharedWithMe_Success() {
            // Arrange
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(sharedLocationRepository.findBySharedWithUserIdOrderByCreatedAtDesc(2L))
                    .thenReturn(Arrays.asList(sharedLocation));

            // Act
            List<SharedLocationDto> result = sharingService.getLocationsSharedWithMe("recipient");

            // Assert
            assertEquals(1, result.size());
            assertEquals("London", result.get(0).getLocation().getCity());
            assertEquals("owner", result.get(0).getOwnerUsername());
            assertFalse(result.get(0).getIsOwner()); // recipient is not the owner
        }

        @Test
        @DisplayName("Should return locations shared by user")
        void getLocationsSharedByMe_Success() {
            // Arrange
            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(sharedLocationRepository.findByOwnerIdOrderByCreatedAtDesc(1L))
                    .thenReturn(Arrays.asList(sharedLocation));

            // Act
            List<SharedLocationDto> result = sharingService.getLocationsSharedByMe("owner");

            // Assert
            assertEquals(1, result.size());
            assertEquals("London", result.get(0).getLocation().getCity());
            assertEquals("recipient", result.get(0).getSharedWithUsername());
            assertTrue(result.get(0).getIsOwner()); // owner is the owner
        }
    }

    @Nested
    @DisplayName("Update Permission Tests")
    class UpdatePermissionTests {

        @Test
        @DisplayName("Should update permission successfully")
        void updatePermission_Success() {
            // Arrange
            UpdatePermissionRequest request = UpdatePermissionRequest.builder()
                    .permission(SharePermission.EDIT)
                    .build();

            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(sharedLocationRepository.findById(1000L)).thenReturn(Optional.of(sharedLocation));
            when(sharedLocationRepository.save(any(SharedLocation.class))).thenReturn(sharedLocation);

            // Act
            SharedLocationDto result = sharingService.updatePermission("owner", 1000L, request);

            // Assert
            assertNotNull(result);
            verify(sharedLocationRepository).save(argThat(sl -> sl.getPermission() == SharePermission.EDIT));
        }

        @Test
        @DisplayName("Should fail when non-owner tries to update permission")
        void updatePermission_FailWhenNotOwner() {
            // Arrange
            UpdatePermissionRequest request = UpdatePermissionRequest.builder()
                    .permission(SharePermission.EDIT)
                    .build();

            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(sharedLocationRepository.findById(1000L)).thenReturn(Optional.of(sharedLocation));

            // Act & Assert
            RuntimeException exception = assertThrows(RuntimeException.class,
                    () -> sharingService.updatePermission("recipient", 1000L, request));
            assertEquals("Only the owner can update sharing permissions", exception.getMessage());
        }
    }

    @Nested
    @DisplayName("Revoke Share Tests")
    class RevokeShareTests {

        @Test
        @DisplayName("Owner should be able to revoke share")
        void revokeShare_OwnerSuccess() {
            // Arrange
            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(sharedLocationRepository.findById(1000L)).thenReturn(Optional.of(sharedLocation));

            // Act
            sharingService.revokeShare("owner", 1000L);

            // Assert
            verify(sharedLocationRepository).delete(sharedLocation);
        }

        @Test
        @DisplayName("Recipient should be able to remove themselves")
        void revokeShare_RecipientSuccess() {
            // Arrange
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(sharedLocationRepository.findById(1000L)).thenReturn(Optional.of(sharedLocation));

            // Act
            sharingService.revokeShare("recipient", 1000L);

            // Assert
            verify(sharedLocationRepository).delete(sharedLocation);
        }

        @Test
        @DisplayName("Third party should not be able to revoke share")
        void revokeShare_FailWhenThirdParty() {
            // Arrange
            User thirdParty = User.builder().id(3L).username("thirdparty").build();
            when(userRepository.findByUsername("thirdparty")).thenReturn(Optional.of(thirdParty));
            when(sharedLocationRepository.findById(1000L)).thenReturn(Optional.of(sharedLocation));

            // Act & Assert
            RuntimeException exception = assertThrows(RuntimeException.class,
                    () -> sharingService.revokeShare("thirdparty", 1000L));
            assertEquals("You do not have permission to revoke this share", exception.getMessage());
        }
    }

    @Nested
    @DisplayName("Access Check Tests")
    class AccessCheckTests {

        @Test
        @DisplayName("Owner should always have access")
        void hasAccess_OwnerAlwaysHasAccess() {
            // Arrange
            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));

            // Act
            boolean hasViewAccess = sharingService.hasAccess("owner", 100L, SharePermission.VIEW);
            boolean hasEditAccess = sharingService.hasAccess("owner", 100L, SharePermission.EDIT);

            // Assert
            assertTrue(hasViewAccess);
            assertTrue(hasEditAccess);
        }

        @Test
        @DisplayName("User with VIEW permission should only have view access")
        void hasAccess_ViewPermission() {
            // Arrange
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.findByLocationIdAndSharedWithUserId(100L, 2L))
                    .thenReturn(Optional.of(sharedLocation)); // VIEW permission

            // Act
            boolean hasViewAccess = sharingService.hasAccess("recipient", 100L, SharePermission.VIEW);
            boolean hasEditAccess = sharingService.hasAccess("recipient", 100L, SharePermission.EDIT);

            // Assert
            assertTrue(hasViewAccess);
            assertFalse(hasEditAccess);
        }

        @Test
        @DisplayName("User with EDIT permission should have both view and edit access")
        void hasAccess_EditPermission() {
            // Arrange
            sharedLocation.setPermission(SharePermission.EDIT);
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.findByLocationIdAndSharedWithUserId(100L, 2L))
                    .thenReturn(Optional.of(sharedLocation));

            // Act
            boolean hasViewAccess = sharingService.hasAccess("recipient", 100L, SharePermission.VIEW);
            boolean hasEditAccess = sharingService.hasAccess("recipient", 100L, SharePermission.EDIT);

            // Assert
            assertTrue(hasViewAccess);
            assertTrue(hasEditAccess);
        }

        @Test
        @DisplayName("User without share should not have access")
        void hasAccess_NoShare() {
            // Arrange
            User thirdParty = User.builder().id(3L).username("thirdparty").build();
            when(userRepository.findByUsername("thirdparty")).thenReturn(Optional.of(thirdParty));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.findByLocationIdAndSharedWithUserId(100L, 3L))
                    .thenReturn(Optional.empty());

            // Act
            boolean hasViewAccess = sharingService.hasAccess("thirdparty", 100L, SharePermission.VIEW);
            boolean hasEditAccess = sharingService.hasAccess("thirdparty", 100L, SharePermission.EDIT);

            // Assert
            assertFalse(hasViewAccess);
            assertFalse(hasEditAccess);
        }
    }

    @Nested
    @DisplayName("Get Permission Level Tests")
    class GetPermissionLevelTests {

        @Test
        @DisplayName("Owner should have EDIT permission level")
        void getPermissionLevel_Owner() {
            // Arrange
            when(userRepository.findByUsername("owner")).thenReturn(Optional.of(owner));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));

            // Act
            SharePermission permission = sharingService.getPermissionLevel("owner", 100L);

            // Assert
            assertEquals(SharePermission.EDIT, permission);
        }

        @Test
        @DisplayName("Shared user should get their permission level")
        void getPermissionLevel_SharedUser() {
            // Arrange
            when(userRepository.findByUsername("recipient")).thenReturn(Optional.of(recipient));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.findByLocationIdAndSharedWithUserId(100L, 2L))
                    .thenReturn(Optional.of(sharedLocation));

            // Act
            SharePermission permission = sharingService.getPermissionLevel("recipient", 100L);

            // Assert
            assertEquals(SharePermission.VIEW, permission);
        }

        @Test
        @DisplayName("User without access should get null permission")
        void getPermissionLevel_NoAccess() {
            // Arrange
            User thirdParty = User.builder().id(3L).username("thirdparty").build();
            when(userRepository.findByUsername("thirdparty")).thenReturn(Optional.of(thirdParty));
            when(favouriteLocationRepository.findById(100L)).thenReturn(Optional.of(location));
            when(sharedLocationRepository.findByLocationIdAndSharedWithUserId(100L, 3L))
                    .thenReturn(Optional.empty());

            // Act
            SharePermission permission = sharingService.getPermissionLevel("thirdparty", 100L);

            // Assert
            assertNull(permission);
        }
    }
}
