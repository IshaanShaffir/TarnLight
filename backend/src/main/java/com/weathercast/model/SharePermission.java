package com.weathercast.model;

/**
 * Share Permission Enum
 * Defines the permission levels for shared locations
 */
public enum SharePermission {
    /**
     * View only - user can see the location but not modify it
     */
    VIEW,
    
    /**
     * Edit - user can modify the shared location (e.g., change display name)
     */
    EDIT
}
