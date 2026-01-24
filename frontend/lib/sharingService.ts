import axios from 'axios';
import { FavouriteLocation } from './favouriteService';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

export type SharePermission = 'VIEW' | 'EDIT';

export interface SharedLocation {
  id: number;
  location: FavouriteLocation;
  ownerUsername: string;
  ownerId: number;
  sharedWithUsername: string;
  sharedWithUserId: number;
  permission: SharePermission;
  createdAt: string;
  isOwner: boolean;
}

export interface ShareLocationRequest {
  locationId: number;
  shareWithUsername: string;
  permission?: SharePermission;
}

export interface UpdatePermissionRequest {
  permission: SharePermission;
}

export interface AccessCheckResult {
  hasViewAccess: boolean;
  hasEditAccess: boolean;
  permissionLevel: string;
}

// Create axios instance with auth header
const createAuthApi = (token: string) => {
  return axios.create({
    baseURL: API_URL,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
};

export const sharingService = {
  /**
   * Share a location with another user
   */
  async shareLocation(token: string, request: ShareLocationRequest): Promise<SharedLocation> {
    const api = createAuthApi(token);
    const response = await api.post<SharedLocation>('/sharing', request);
    return response.data;
  },

  /**
   * Get all locations shared with the current user
   */
  async getLocationsSharedWithMe(token: string): Promise<SharedLocation[]> {
    const api = createAuthApi(token);
    const response = await api.get<SharedLocation[]>('/sharing/shared-with-me');
    return response.data;
  },

  /**
   * Get all locations the current user has shared with others
   */
  async getLocationsSharedByMe(token: string): Promise<SharedLocation[]> {
    const api = createAuthApi(token);
    const response = await api.get<SharedLocation[]>('/sharing/shared-by-me');
    return response.data;
  },

  /**
   * Get all shares for a specific location (owner only)
   */
  async getSharesForLocation(token: string, locationId: number): Promise<SharedLocation[]> {
    const api = createAuthApi(token);
    const response = await api.get<SharedLocation[]>(`/sharing/location/${locationId}`);
    return response.data;
  },

  /**
   * Update permission for a shared location
   */
  async updatePermission(token: string, shareId: number, request: UpdatePermissionRequest): Promise<SharedLocation> {
    const api = createAuthApi(token);
    const response = await api.put<SharedLocation>(`/sharing/${shareId}/permission`, request);
    return response.data;
  },

  /**
   * Revoke a share (unshare)
   */
  async revokeShare(token: string, shareId: number): Promise<void> {
    const api = createAuthApi(token);
    await api.delete(`/sharing/${shareId}`);
  },

  /**
   * Check access permission for a location
   */
  async checkAccess(token: string, locationId: number): Promise<AccessCheckResult> {
    const api = createAuthApi(token);
    const response = await api.get<AccessCheckResult>(`/sharing/check-access/${locationId}`);
    return response.data;
  },
};
