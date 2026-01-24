package com.weathercast.repository;

import com.weathercast.model.User;
import com.weathercast.model.UserPreferences;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * Repository for UserPreferences entity
 */
@Repository
public interface UserPreferencesRepository extends JpaRepository<UserPreferences, Long> {

    /**
     * Find preferences by user
     */
    Optional<UserPreferences> findByUser(User user);

    /**
     * Find preferences by user ID
     */
    Optional<UserPreferences> findByUserId(Long userId);

    /**
     * Check if preferences exist for a user
     */
    boolean existsByUserId(Long userId);

    /**
     * Delete preferences by user ID
     */
    void deleteByUserId(Long userId);
}
