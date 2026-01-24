package com.weathercast.model;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * Favourite Location Entity
 * Stores user's saved favourite cities for quick access
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "favourite_locations", 
       uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "city", "country_code"}))
public class FavouriteLocation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    /**
     * City name
     */
    @Column(name = "city", nullable = false, length = 100)
    private String city;

    /**
     * Country code (ISO 3166-1 alpha-2)
     */
    @Column(name = "country_code", length = 2)
    private String countryCode;

    /**
     * Optional display name (user-defined alias)
     */
    @Column(name = "display_name", length = 100)
    private String displayName;

    /**
     * Latitude for precise location
     */
    @Column(name = "latitude")
    private Double latitude;

    /**
     * Longitude for precise location
     */
    @Column(name = "longitude")
    private Double longitude;

    /**
     * Display order for sorting favourites
     */
    @Column(name = "display_order")
    @Builder.Default
    private Integer displayOrder = 0;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
