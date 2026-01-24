import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

export interface WeatherDay {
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
  forecast: WeatherDay[];
}

export interface CityResult {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

const api = axios.create({
  baseURL: API_URL,
});

export const weatherService = {
  async getWeather(city: string, countryCode?: string): Promise<WeatherData> {
    try {
      const params: any = { city };
      if (countryCode) {
        params.countryCode = countryCode;
      }
      const response = await api.get<WeatherData>('/weather/city', { params });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || error.message;
    }
  },

  async searchCities(query: string): Promise<CityResult[]> {
    try {
      const response = await api.get<CityResult[]>('/weather/search', {
        params: { q: query },
      });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || error.message;
    }
  },
};
