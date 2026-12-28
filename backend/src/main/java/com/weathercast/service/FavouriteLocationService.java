package com.weathercast.service;

import com.weathercast.exception.ApiException;
import com.weathercast.dto.FavouriteLocationDto;
import com.weathercast.model.FavouriteLocation;
import com.weathercast.model.User;
import com.weathercast.repository.FavouriteLocationRepository;
import com.weathercast.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/**
 * Service for managing favourite locations
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FavouriteLocationService {

    private final FavouriteLocationRepository favouriteRepository;
    private final UserRepository userRepository;

    private static final int MAX_FAVOURITES = 10;

    /**
     * Get all favourites for a user
     */
    @Transactional(readOnly = true)
    public List<FavouriteLocationDto> getFavourites(String username) {
        User user = findUserByUsername(username);
        List<FavouriteLocation> favourites = favouriteRepository.findByUserOrderByDisplayOrderAsc(user);
        return favourites.stream()
                .map(this::toDto)
                .collect(Collectors.toList());
    }

    /**
     * Add a new favourite location
     */
    @Transactional
    public FavouriteLocationDto addFavourite(String username, FavouriteLocationDto dto) {
        if (dto.getCity() == null || dto.getCity().isBlank()) {
            throw ApiException.badRequest("A place needs a city name");
        }
        User user = findUserByUsername(username);

        // Check max favourites limit
        long count = favouriteRepository.countByUserId(user.getId());
        if (count >= MAX_FAVOURITES) {
            throw ApiException.conflict("You can save up to " + MAX_FAVOURITES + " places. Remove one to add another.");
        }

        // Check if already exists
        if (favouriteRepository.existsByUserIdAndCityAndCountryCode(
                user.getId(), dto.getCity(), dto.getCountryCode())) {
            throw ApiException.conflict("This place is already saved");
        }

        // Get next display order
        int nextOrder = favouriteRepository.getMaxDisplayOrder(user.getId()) + 1;

        FavouriteLocation favourite = FavouriteLocation.builder()
                .user(user)
                .city(dto.getCity())
                .countryCode(dto.getCountryCode())
                .displayName(dto.getDisplayName() != null ? dto.getDisplayName() : dto.getCity())
                .latitude(dto.getLatitude())
                .longitude(dto.getLongitude())
                .displayOrder(nextOrder)
                .build();

        favourite = favouriteRepository.save(favourite);
        log.info("Added favourite location '{}' for user '{}'", dto.getCity(), username);
        return toDto(favourite);
    }

    /**
     * Update a favourite location
     */
    @Transactional
    public FavouriteLocationDto updateFavourite(String username, Long favouriteId, FavouriteLocationDto dto) {
        User user = findUserByUsername(username);
        FavouriteLocation favourite = favouriteRepository.findByIdAndUserId(favouriteId, user.getId())
                .orElseThrow(() -> ApiException.notFound("Saved place not found"));

        if (dto.getDisplayName() != null) {
            favourite.setDisplayName(dto.getDisplayName());
        }
        if (dto.getDisplayOrder() != null) {
            favourite.setDisplayOrder(dto.getDisplayOrder());
        }
        if (dto.getLatitude() != null && dto.getLongitude() != null) {
            favourite.setLatitude(dto.getLatitude());
            favourite.setLongitude(dto.getLongitude());
        }

        favourite = favouriteRepository.save(favourite);
        log.info("Updated favourite location '{}' for user '{}'", favourite.getCity(), username);
        return toDto(favourite);
    }

    /**
     * Delete a favourite location
     */
    @Transactional
    public void deleteFavourite(String username, Long favouriteId) {
        User user = findUserByUsername(username);
        FavouriteLocation favourite = favouriteRepository.findByIdAndUserId(favouriteId, user.getId())
                .orElseThrow(() -> ApiException.notFound("Saved place not found"));

        favouriteRepository.delete(favourite);
        log.info("Deleted favourite location '{}' for user '{}'", favourite.getCity(), username);
    }

    /**
     * Delete a favourite by city and country
     */
    @Transactional
    public void deleteFavouriteByCity(String username, String city, String countryCode) {
        User user = findUserByUsername(username);
        FavouriteLocation favourite = favouriteRepository.findByUserIdAndCityAndCountryCode(
                        user.getId(), city, countryCode)
                .orElseThrow(() -> ApiException.notFound("Saved place not found"));

        favouriteRepository.delete(favourite);
        log.info("Deleted favourite location '{}' for user '{}'", city, username);
    }

    /**
     * Check if a location is a favourite
     */
    @Transactional(readOnly = true)
    public boolean isFavourite(String username, String city, String countryCode) {
        User user = findUserByUsername(username);
        return favouriteRepository.existsByUserIdAndCityAndCountryCode(
                user.getId(), city, countryCode);
    }

    /**
     * Reorder favourites
     */
    @Transactional
    public List<FavouriteLocationDto> reorderFavourites(String username, List<Long> orderedIds) {
        User user = findUserByUsername(username);
        List<FavouriteLocation> favourites = favouriteRepository.findByUserOrderByDisplayOrderAsc(user);

        // Update display order based on the provided order
        for (int i = 0; i < orderedIds.size(); i++) {
            Long id = orderedIds.get(i);
            for (FavouriteLocation fav : favourites) {
                if (fav.getId().equals(id)) {
                    fav.setDisplayOrder(i);
                    favouriteRepository.save(fav);
                    break;
                }
            }
        }

        log.info("Reordered {} favourites for user '{}'", orderedIds.size(), username);
        return getFavourites(username);
    }

    private User findUserByUsername(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> ApiException.notFound("User not found: " + username));
    }

    private FavouriteLocationDto toDto(FavouriteLocation entity) {
        return FavouriteLocationDto.builder()
                .id(entity.getId())
                .city(entity.getCity())
                .countryCode(entity.getCountryCode())
                .displayName(entity.getDisplayName())
                .latitude(entity.getLatitude())
                .longitude(entity.getLongitude())
                .displayOrder(entity.getDisplayOrder())
                .build();
    }
}
