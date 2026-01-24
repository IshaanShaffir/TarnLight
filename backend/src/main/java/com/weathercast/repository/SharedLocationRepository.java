package com.weathercast.repository;

import com.weathercast.model.FavouriteLocation;
import com.weathercast.model.SharedLocation;
import com.weathercast.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SharedLocationRepository extends JpaRepository<SharedLocation, Long> {

    /**
     * Find all locations shared with a specific user
     */
    List<SharedLocation> findBySharedWithUserOrderByCreatedAtDesc(User sharedWithUser);

    /**
     * Find all locations shared with a user by user ID
     */
    List<SharedLocation> findBySharedWithUserIdOrderByCreatedAtDesc(Long sharedWithUserId);

    /**
     * Find all locations shared by an owner
     */
    List<SharedLocation> findByOwnerOrderByCreatedAtDesc(User owner);

    /**
     * Find all locations shared by owner ID
     */
    List<SharedLocation> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);

    /**
     * Find a specific share by location and shared user
     */
    Optional<SharedLocation> findByLocationAndSharedWithUser(FavouriteLocation location, User sharedWithUser);

    /**
     * Find a specific share by location ID and shared user ID
     */
    Optional<SharedLocation> findByLocationIdAndSharedWithUserId(Long locationId, Long sharedWithUserId);

    /**
     * Check if a location is already shared with a user
     */
    boolean existsByLocationIdAndSharedWithUserId(Long locationId, Long sharedWithUserId);

    /**
     * Find all shares for a specific location
     */
    List<SharedLocation> findByLocationIdOrderByCreatedAtDesc(Long locationId);

    /**
     * Find all shares for a location
     */
    List<SharedLocation> findByLocation(FavouriteLocation location);

    /**
     * Delete all shares for a location
     */
    @Modifying
    @Query("DELETE FROM SharedLocation s WHERE s.location.id = :locationId")
    void deleteByLocationId(@Param("locationId") Long locationId);

    /**
     * Delete all shares owned by a user
     */
    @Modifying
    @Query("DELETE FROM SharedLocation s WHERE s.owner.id = :ownerId")
    void deleteByOwnerId(@Param("ownerId") Long ownerId);

    /**
     * Delete all shares where user is the recipient
     */
    @Modifying
    @Query("DELETE FROM SharedLocation s WHERE s.sharedWithUser.id = :userId")
    void deleteBySharedWithUserId(@Param("userId") Long userId);

    /**
     * Count shares for a location
     */
    long countByLocationId(Long locationId);

    /**
     * Count locations shared with a user
     */
    long countBySharedWithUserId(Long userId);

    /**
     * Count locations shared by owner
     */
    long countByOwnerId(Long ownerId);
}
