package com.weathercast.repository;

import com.weathercast.model.FavouriteLocation;
import com.weathercast.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface FavouriteLocationRepository extends JpaRepository<FavouriteLocation, Long> {

    /**
     * Find all favourites for a user, ordered by display order
     */
    List<FavouriteLocation> findByUserOrderByDisplayOrderAsc(User user);

    /**
     * Find all favourites for a user by user ID
     */
    List<FavouriteLocation> findByUserIdOrderByDisplayOrderAsc(Long userId);

    /**
     * Find a specific favourite by user and city
     */
    Optional<FavouriteLocation> findByUserAndCityAndCountryCode(User user, String city, String countryCode);

    /**
     * Find a specific favourite by user ID and city
     */
    Optional<FavouriteLocation> findByUserIdAndCityAndCountryCode(Long userId, String city, String countryCode);

    /**
     * Check if a favourite exists for user and city
     */
    boolean existsByUserIdAndCityAndCountryCode(Long userId, String city, String countryCode);

    /**
     * Count favourites for a user
     */
    long countByUserId(Long userId);

    /**
     * Delete all favourites for a user
     */
    @Modifying
    @Query("DELETE FROM FavouriteLocation f WHERE f.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

    /**
     * Find favourite by ID and user ID (for security - ensure user owns the favourite)
     */
    Optional<FavouriteLocation> findByIdAndUserId(Long id, Long userId);

    /**
     * Get max display order for a user
     */
    @Query("SELECT COALESCE(MAX(f.displayOrder), 0) FROM FavouriteLocation f WHERE f.user.id = :userId")
    int getMaxDisplayOrder(@Param("userId") Long userId);
}
