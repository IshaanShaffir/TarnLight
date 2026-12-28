package com.weathercast.controller;

import jakarta.validation.Valid;
import com.weathercast.dto.FavouriteLocationDto;
import com.weathercast.service.FavouriteLocationService;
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
 * REST Controller for managing favourite locations
 */
@Slf4j
@RestController
@RequestMapping("/favourites")
@RequiredArgsConstructor
public class FavouriteLocationController {

    private final FavouriteLocationService favouriteService;

    /**
     * Get all favourites for the authenticated user
     */
    @GetMapping
    public ResponseEntity<List<FavouriteLocationDto>> getFavourites(
            @AuthenticationPrincipal UserDetails userDetails) {
        log.debug("Getting favourites for user: {}", userDetails.getUsername());
        List<FavouriteLocationDto> favourites = favouriteService.getFavourites(userDetails.getUsername());
        return ResponseEntity.ok(favourites);
    }

    /**
     * Add a new favourite location
     */
    @PostMapping
    public ResponseEntity<FavouriteLocationDto> addFavourite(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody FavouriteLocationDto dto) {
        log.debug("Adding favourite for user: {} - city: {}", userDetails.getUsername(), dto.getCity());
        FavouriteLocationDto favourite = favouriteService.addFavourite(userDetails.getUsername(), dto);
        return ResponseEntity.status(HttpStatus.CREATED).body(favourite);
    }

    /**
     * Update a favourite location
     */
    @PutMapping("/{id}")
    public ResponseEntity<FavouriteLocationDto> updateFavourite(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody FavouriteLocationDto dto) {
        log.debug("Updating favourite {} for user: {}", id, userDetails.getUsername());
        FavouriteLocationDto favourite = favouriteService.updateFavourite(userDetails.getUsername(), id, dto);
        return ResponseEntity.ok(favourite);
    }

    /**
     * Delete a favourite location by ID
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFavourite(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long id) {
        log.debug("Deleting favourite {} for user: {}", id, userDetails.getUsername());
        favouriteService.deleteFavourite(userDetails.getUsername(), id);
        return ResponseEntity.noContent().build();
    }

    /**
     * Delete a favourite by city and country
     */
    @DeleteMapping("/city")
    public ResponseEntity<Void> deleteFavouriteByCity(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam String city,
            @RequestParam(required = false) String countryCode) {
        log.debug("Deleting favourite city {} for user: {}", city, userDetails.getUsername());
        favouriteService.deleteFavouriteByCity(userDetails.getUsername(), city, countryCode);
        return ResponseEntity.noContent().build();
    }

    /**
     * Check if a location is a favourite
     */
    @GetMapping("/check")
    public ResponseEntity<Map<String, Boolean>> checkFavourite(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam String city,
            @RequestParam(required = false) String countryCode) {
        log.debug("Checking favourite status for city {} for user: {}", city, userDetails.getUsername());
        boolean isFavourite = favouriteService.isFavourite(userDetails.getUsername(), city, countryCode);
        return ResponseEntity.ok(Map.of("isFavourite", isFavourite));
    }

    /**
     * Reorder favourites
     */
    @PutMapping("/reorder")
    public ResponseEntity<List<FavouriteLocationDto>> reorderFavourites(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestBody List<Long> orderedIds) {
        log.debug("Reordering favourites for user: {}", userDetails.getUsername());
        List<FavouriteLocationDto> favourites = favouriteService.reorderFavourites(
                userDetails.getUsername(), orderedIds);
        return ResponseEntity.ok(favourites);
    }
}
