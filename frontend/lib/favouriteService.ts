import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

export interface FavouriteLocation {
  id: number;
  city: string;
  countryCode: string;
  displayName: string;
  latitude?: number;
  longitude?: number;
  displayOrder: number;
}

export interface AddFavouriteRequest {
  city: string;
  countryCode?: string;
  displayName?: string;
  latitude?: number;
  longitude?: number;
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

export const favouriteService = {
  /**
   * Get all favourites for the authenticated user
   */
  async getFavourites(token: string): Promise<FavouriteLocation[]> {
    const api = createAuthApi(token);
    const response = await api.get<FavouriteLocation[]>('/favourites');
    return response.data;
  },

  /**
   * Add a new favourite location
   */
  async addFavourite(token: string, favourite: AddFavouriteRequest): Promise<FavouriteLocation> {
    const api = createAuthApi(token);
    const response = await api.post<FavouriteLocation>('/favourites', favourite);
    return response.data;
  },

  /**
   * Update a favourite location
   */
  async updateFavourite(token: string, id: number, updates: Partial<FavouriteLocation>): Promise<FavouriteLocation> {
    const api = createAuthApi(token);
    const response = await api.put<FavouriteLocation>(`/favourites/${id}`, updates);
    return response.data;
  },

  /**
   * Delete a favourite location by ID
   */
  async deleteFavourite(token: string, id: number): Promise<void> {
    const api = createAuthApi(token);
    await api.delete(`/favourites/${id}`);
  },

  /**
   * Delete a favourite by city and country
   */
  async deleteFavouriteByCity(token: string, city: string, countryCode?: string): Promise<void> {
    const api = createAuthApi(token);
    await api.delete('/favourites/city', {
      params: { city, countryCode },
    });
  },

  /**
   * Check if a location is a favourite
   */
  async checkFavourite(token: string, city: string, countryCode?: string): Promise<boolean> {
    const api = createAuthApi(token);
    const response = await api.get<{ isFavourite: boolean }>('/favourites/check', {
      params: { city, countryCode },
    });
    return response.data.isFavourite;
  },

  /**
   * Reorder favourites
   */
  async reorderFavourites(token: string, orderedIds: number[]): Promise<FavouriteLocation[]> {
    const api = createAuthApi(token);
    const response = await api.put<FavouriteLocation[]>('/favourites/reorder', orderedIds);
    return response.data;
  },
};
