package com.weathercast.service;

import com.weathercast.dto.FavouriteLocationDto;
import com.weathercast.exception.ApiException;
import com.weathercast.model.FavouriteLocation;
import com.weathercast.model.User;
import com.weathercast.repository.FavouriteLocationRepository;
import com.weathercast.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.http.HttpStatus;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FavouriteLocationServiceTest {

    @Mock
    private FavouriteLocationRepository favouriteLocationRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private FavouriteLocationService favouriteLocationService;

    private User testUser;

    @BeforeEach
    void setUp() {
        testUser = User.builder()
                .id(1L)
                .username("testuser")
                .email("test@example.com")
                .build();
    }

    @Test
    void testGetFavourites_ReturnsOrderedList() {
        // Arrange
        FavouriteLocation fav1 = createFavouriteLocation(1L, "London", "GB", 0);
        FavouriteLocation fav2 = createFavouriteLocation(2L, "Paris", "FR", 1);
        FavouriteLocation fav3 = createFavouriteLocation(3L, "Tokyo", "JP", 2);

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByUserOrderByDisplayOrderAsc(testUser))
                .thenReturn(Arrays.asList(fav1, fav2, fav3));

        // Act
        List<FavouriteLocationDto> result = favouriteLocationService.getFavourites("testuser");

        // Assert
        assertEquals(3, result.size());
        assertEquals("London", result.get(0).getCity());
        assertEquals("Paris", result.get(1).getCity());
        assertEquals("Tokyo", result.get(2).getCity());
    }

    @Test
    void testGetFavourites_UserNotFound_ThrowsException() {
        when(userRepository.findByUsername("unknown")).thenReturn(Optional.empty());

        ApiException exception = assertThrows(ApiException.class, () ->
                favouriteLocationService.getFavourites("unknown"));

        assertEquals(HttpStatus.NOT_FOUND, exception.getStatus());
    }

    @Test
    void testAddFavourite_Success() {
        // Arrange
        FavouriteLocationDto dto = FavouriteLocationDto.builder()
                .city("New York")
                .countryCode("US")
                .displayName("New York, US")
                .build();

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.countByUserId(1L)).thenReturn(0L);
        when(favouriteLocationRepository.existsByUserIdAndCityAndCountryCode(1L, "New York", "US"))
                .thenReturn(false);
        when(favouriteLocationRepository.getMaxDisplayOrder(1L)).thenReturn(0);
        when(favouriteLocationRepository.save(any(FavouriteLocation.class)))
                .thenAnswer(invocation -> {
                    FavouriteLocation saved = invocation.getArgument(0);
                    return FavouriteLocation.builder()
                            .id(10L)
                            .user(saved.getUser())
                            .city(saved.getCity())
                            .countryCode(saved.getCountryCode())
                            .displayName(saved.getDisplayName())
                            .displayOrder(saved.getDisplayOrder())
                            .build();
                });

        // Act
        FavouriteLocationDto result = favouriteLocationService.addFavourite("testuser", dto);

        // Assert
        assertNotNull(result);
        assertEquals("New York", result.getCity());
        assertEquals("US", result.getCountryCode());

        ArgumentCaptor<FavouriteLocation> captor = ArgumentCaptor.forClass(FavouriteLocation.class);
        verify(favouriteLocationRepository).save(captor.capture());
        assertEquals(1, captor.getValue().getDisplayOrder());
    }

    @Test
    void testAddFavourite_MaxLimitReached_ThrowsException() {
        // Arrange
        FavouriteLocationDto dto = FavouriteLocationDto.builder()
                .city("Sydney")
                .countryCode("AU")
                .build();

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.countByUserId(1L)).thenReturn(10L); // Max limit

        // Act & Assert
        ApiException exception = assertThrows(ApiException.class, () -> 
                favouriteLocationService.addFavourite("testuser", dto));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertTrue(exception.getMessage().contains("up to 10"));
    }

    @Test
    void testAddFavourite_DuplicateLocation_ThrowsException() {
        // Arrange
        FavouriteLocationDto dto = FavouriteLocationDto.builder()
                .city("London")
                .countryCode("GB")
                .build();

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.countByUserId(1L)).thenReturn(5L);
        when(favouriteLocationRepository.existsByUserIdAndCityAndCountryCode(1L, "London", "GB"))
                .thenReturn(true); // Already exists

        // Act & Assert
        ApiException exception = assertThrows(ApiException.class, () -> 
                favouriteLocationService.addFavourite("testuser", dto));

        assertEquals(HttpStatus.CONFLICT, exception.getStatus());
        assertTrue(exception.getMessage().contains("already saved"));
    }

    @Test
    void testDeleteFavourite_Success() {
        // Arrange
        FavouriteLocation fav = createFavouriteLocation(5L, "Berlin", "DE", 2);
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByIdAndUserId(5L, 1L)).thenReturn(Optional.of(fav));

        // Act
        favouriteLocationService.deleteFavourite("testuser", 5L);

        // Assert
        verify(favouriteLocationRepository).delete(any(FavouriteLocation.class));
    }

    @Test
    void testDeleteFavourite_NotFound_ThrowsException() {
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByIdAndUserId(999L, 1L)).thenReturn(Optional.empty());

        ApiException exception = assertThrows(ApiException.class, () -> 
                favouriteLocationService.deleteFavourite("testuser", 999L));

        assertTrue(exception.getMessage().contains("not found"));
    }

    @Test
    void testDeleteFavouriteByCity_Success() {
        FavouriteLocation fav = createFavouriteLocation(3L, "Madrid", "ES", 1);
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByUserIdAndCityAndCountryCode(1L, "Madrid", "ES"))
                .thenReturn(Optional.of(fav));

        favouriteLocationService.deleteFavouriteByCity("testuser", "Madrid", "ES");

        verify(favouriteLocationRepository).delete(any(FavouriteLocation.class));
    }

    @Test
    void testIsFavourite_True() {
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.existsByUserIdAndCityAndCountryCode(1L, "Rome", "IT"))
                .thenReturn(true);

        boolean result = favouriteLocationService.isFavourite("testuser", "Rome", "IT");

        assertTrue(result);
    }

    @Test
    void testIsFavourite_False() {
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.existsByUserIdAndCityAndCountryCode(1L, "Unknown", "XX"))
                .thenReturn(false);

        boolean result = favouriteLocationService.isFavourite("testuser", "Unknown", "XX");

        assertFalse(result);
    }

    @Test
    void testReorderFavourites_Success() {
        // Arrange
        FavouriteLocation fav1 = createFavouriteLocation(1L, "London", "GB", 0);
        FavouriteLocation fav2 = createFavouriteLocation(2L, "Paris", "FR", 1);
        FavouriteLocation fav3 = createFavouriteLocation(3L, "Tokyo", "JP", 2);

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByUserOrderByDisplayOrderAsc(testUser))
                .thenReturn(Arrays.asList(fav3, fav1, fav2));

        // Act - Reorder to: Tokyo, London, Paris
        List<Long> newOrder = Arrays.asList(3L, 1L, 2L);
        List<FavouriteLocationDto> result = favouriteLocationService.reorderFavourites("testuser", newOrder);

        // Assert
        verify(favouriteLocationRepository, times(3)).save(any(FavouriteLocation.class));
        assertEquals(3, result.size());
        assertEquals(0, fav3.getDisplayOrder());
        assertEquals(1, fav1.getDisplayOrder());
        assertEquals(2, fav2.getDisplayOrder());
    }

    @Test
    void testUpdateFavourite_Success() {
        FavouriteLocation existing = createFavouriteLocation(5L, "Tokyo", "JP", 0);

        FavouriteLocationDto updates = FavouriteLocationDto.builder()
                .displayName("Tokyo - Updated")
                .latitude(35.6762)
                .longitude(139.6503)
                .build();

        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(testUser));
        when(favouriteLocationRepository.findByIdAndUserId(5L, 1L)).thenReturn(Optional.of(existing));
        when(favouriteLocationRepository.save(any(FavouriteLocation.class))).thenReturn(existing);

        FavouriteLocationDto result = favouriteLocationService.updateFavourite("testuser", 5L, updates);

        assertNotNull(result);
        assertEquals("Tokyo - Updated", existing.getDisplayName());
        assertEquals(35.6762, existing.getLatitude());
        assertEquals(139.6503, existing.getLongitude());
        verify(favouriteLocationRepository).save(any(FavouriteLocation.class));
    }

    private FavouriteLocation createFavouriteLocation(Long id, String city, String countryCode, int order) {
        return FavouriteLocation.builder()
                .id(id)
                .user(testUser)
                .city(city)
                .countryCode(countryCode)
                .displayName(city + ", " + countryCode)
                .displayOrder(order)
                .build();
    }
}
