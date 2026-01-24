import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

// Types for Dashboard API
export type TemperatureUnit = 'CELSIUS' | 'FAHRENHEIT';
export type WindSpeedUnit = 'MS' | 'KMH' | 'MPH';
export type DateFormat = 'DMY' | 'MDY' | 'YMD';

export interface UserPreferences {
  id: number;
  temperatureUnit: TemperatureUnit;
  windSpeedUnit: WindSpeedUnit;
  dateFormat: DateFormat;
  defaultCity: string;
  defaultCountryCode: string;
  forecastDays: number;
  use24Hour: boolean;
}

export interface UserInfo {
  id: number;
  username: string;
  email: string;
}

export interface UnitLabels {
  temperature: string;
  windSpeed: string;
  dateFormat: string;
}

export interface ForecastDay {
  date: string;
  tempMax: number;
  tempMin: number;
  description: string;
  main: string;
  icon: string;
  windSpeed: number;
  humidity: number;
}

export interface WeatherData {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  temperature: number;
  feelsLike: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  description: string;
  main: string;
  icon: string;
  forecast: ForecastDay[];
}

export interface DashboardData {
  user: UserInfo;
  preferences: UserPreferences;
  weather: WeatherData;
  units: UnitLabels;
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

export const dashboardService = {
  /**
   * Get complete dashboard data (user, preferences, weather)
   */
  async getDashboard(token: string): Promise<DashboardData> {
    const api = createAuthApi(token);
    const response = await api.get<DashboardData>('/dashboard');
    return response.data;
  },

  /**
   * Get dashboard with weather for a specific city
   */
  async getDashboardWithCity(token: string, city: string, countryCode?: string): Promise<DashboardData> {
    const api = createAuthApi(token);
    const params: any = { city };
    if (countryCode) {
      params.countryCode = countryCode;
    }
    const response = await api.get<DashboardData>('/dashboard/city', { params });
    return response.data;
  },

  /**
   * Get dashboard with weather for coordinates (geolocation)
   */
  async getDashboardByCoords(token: string, latitude: number, longitude: number): Promise<DashboardData> {
    const api = createAuthApi(token);
    const response = await api.get<DashboardData>('/dashboard/coords', {
      params: { lat: latitude, lon: longitude },
    });
    return response.data;
  },

  /**
   * Search cities
   */
  async searchCities(token: string, query: string): Promise<WeatherData[]> {
    const api = createAuthApi(token);
    const response = await api.get<WeatherData[]>('/dashboard/search', {
      params: { q: query },
    });
    return response.data;
  },

  /**
   * Get user preferences
   */
  async getPreferences(token: string): Promise<UserPreferences> {
    const api = createAuthApi(token);
    const response = await api.get<UserPreferences>('/dashboard/preferences');
    return response.data;
  },

  /**
   * Update user preferences
   */
  async updatePreferences(token: string, preferences: Partial<UserPreferences>): Promise<UserPreferences> {
    const api = createAuthApi(token);
    const response = await api.put<UserPreferences>('/dashboard/preferences', preferences);
    return response.data;
  },

  /**
   * Reset preferences to defaults
   */
  async resetPreferences(token: string): Promise<UserPreferences> {
    const api = createAuthApi(token);
    const response = await api.post<UserPreferences>('/dashboard/preferences/reset');
    return response.data;
  },
};
