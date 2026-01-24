"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { authService } from "@/lib/authService";
import {
  dashboardService,
  DashboardData,
  UserPreferences,
  WeatherData,
  UnitLabels,
  ForecastDay,
} from "@/lib/dashboardService";
import { favouriteService, FavouriteLocation } from "@/lib/favouriteService";
import {
  sharingService,
  SharedLocation,
  SharePermission,
} from "@/lib/sharingService";
import WeatherAnimation from "@/components/WeatherAnimation";

// Country flag emoji helper
const getCountryFlag = (countryCode: string): string => {
  try {
    const codePoints = countryCode
      .toUpperCase()
      .split("")
      .map((char) => 127397 + char.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  } catch {
    return "🌍";
  }
};

// Day name helper - handles the forecast day index
const getDayName = (dateStr: string, index: number): string => {
  // If dateStr is valid, use it; otherwise calculate from today
  const today = new Date();
  const targetDate = new Date(today);
  targetDate.setDate(today.getDate() + index);
  return targetDate.toLocaleDateString("en-US", { weekday: "short" });
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [units, setUnits] = useState<UnitLabels | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<WeatherData[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isFavourite, setIsFavourite] = useState(false);
  const [favourites, setFavourites] = useState<FavouriteLocation[]>([]);

  // Sharing state
  const [sharedWithMe, setSharedWithMe] = useState<SharedLocation[]>([]);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareLocationId, setShareLocationId] = useState<number | null>(null);
  const [shareUsername, setShareUsername] = useState("");
  const [sharePermission, setSharePermission] =
    useState<SharePermission>("VIEW");
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharesForLocation, setSharesForLocation] = useState<SharedLocation[]>(
    [],
  );

  // User profile dropdown state
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);

  // Login prompt notification state
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [loginPromptMessage, setLoginPromptMessage] = useState("");

  // Clock state
  const [currentTime, setCurrentTime] = useState(new Date());
  const [use24Hour, setUse24Hour] = useState(true);
  const [timezone, setTimezone] = useState<string | null>(null);

  // Unit states for quick toggle
  const [tempUnit, setTempUnit] = useState<"CELSIUS" | "FAHRENHEIT">("CELSIUS");

  // Fetch time from internet and update clock
  useEffect(() => {
    let timer: NodeJS.Timeout;
    let serverTimeOffset = 0; // Difference between server time and local time

    const fetchInternetTime = async () => {
      try {
        // Use WorldTimeAPI to get accurate time based on IP
        const response = await fetch("http://worldtimeapi.org/api/ip");
        const data = await response.json();

        if (data.datetime && data.timezone) {
          const serverTime = new Date(data.datetime);
          serverTimeOffset = serverTime.getTime() - Date.now();
          setTimezone(data.timezone);
          setCurrentTime(serverTime);
        }
      } catch (error) {
        console.log("Failed to fetch internet time, using local time");
        serverTimeOffset = 0;
      }
    };

    // Fetch internet time on load
    fetchInternetTime();

    // Update time every second using the offset
    timer = setInterval(() => {
      setCurrentTime(new Date(Date.now() + serverTimeOffset));
    }, 1000);

    // Refresh internet time every 5 minutes to stay accurate
    const syncTimer = setInterval(fetchInternetTime, 5 * 60 * 1000);

    return () => {
      clearInterval(timer);
      clearInterval(syncTimer);
    };
  }, []);

  // Format time based on 24-hour preference
  const formatTime = (date: Date): string => {
    if (use24Hour) {
      return date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    } else {
      return date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    }
  };

  // Get user's location via IP-based geolocation (no permission needed)
  const fetchWeatherByGeolocation = useCallback(async (authToken: string) => {
    console.log("fetchWeatherByGeolocation called");
    try {
      // Try IP-based geolocation first (no permission required)
      // Using ipapi.co which supports HTTPS (required for production)
      const ipResponse = await fetch("https://ipapi.co/json/");
      const ipData = await ipResponse.json();

      if (!ipData.error && ipData.latitude && ipData.longitude) {
        console.log(
          "IP geolocation success, fetching weather for coords:",
          ipData.latitude,
          ipData.longitude,
        );
        const data = await dashboardService.getDashboardByCoords(
          authToken,
          ipData.latitude,
          ipData.longitude,
        );
        setDashboard(data);
        setWeather(data.weather);
        setUnits(data.units);
        setPreferences(data.preferences);
        setTempUnit(data.preferences?.temperatureUnit || "CELSIUS");
        setUse24Hour(data.preferences?.use24Hour ?? true);
        checkIfFavourite(authToken, data.weather.city, data.weather.country);
        return;
      }
    } catch (error) {
      console.log("IP geolocation failed, trying browser geolocation");
    }

    // Fallback to browser geolocation if IP-based fails
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const data = await dashboardService.getDashboardByCoords(
              authToken,
              latitude,
              longitude,
            );
            setDashboard(data);
            setWeather(data.weather);
            setUnits(data.units);
            setPreferences(data.preferences);
            setTempUnit(data.preferences?.temperatureUnit || "CELSIUS");
            setUse24Hour(data.preferences?.use24Hour ?? true);
            checkIfFavourite(
              authToken,
              data.weather.city,
              data.weather.country,
            );
          } catch (error) {
            fetchDashboard(authToken);
          }
        },
        () => {
          fetchDashboard(authToken);
        },
        { timeout: 5000 },
      );
    } else {
      fetchDashboard(authToken);
    }
  }, []);

  useEffect(() => {
    const currentUser = authService.getCurrentUser();
    const currentToken = authService.getToken();

    // Allow guest access - don't redirect to login
    if (currentUser && currentToken) {
      setUser(currentUser);
      setToken(currentToken);
      fetchWeatherByGeolocation(currentToken);
      fetchFavourites(currentToken);
      fetchSharedWithMe(currentToken);
    } else {
      // Guest mode - fetch weather by geolocation without auth
      fetchWeatherForGuest();
      // Load 24-hour preference from localStorage for guests
      const savedUse24Hour = localStorage.getItem("guestUse24Hour");
      if (savedUse24Hour !== null) {
        setUse24Hour(savedUse24Hour === "true");
      }
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch weather for guest users without authentication
  const fetchWeatherForGuest = async () => {
    setWeatherLoading(true);
    try {
      // Try IP-based geolocation first (using HTTPS ipapi.co for production)
      const ipResponse = await fetch("https://ipapi.co/json/");
      const ipData = await ipResponse.json();

      if (!ipData.error && ipData.latitude && ipData.longitude) {
        // Fetch current weather and forecast in parallel
        const [weatherResponse, forecastResponse] = await Promise.all([
          fetch(
            `https://api.openweathermap.org/data/2.5/weather?lat=${ipData.latitude}&lon=${ipData.longitude}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`,
          ),
          fetch(
            `https://api.openweathermap.org/data/2.5/forecast?lat=${ipData.latitude}&lon=${ipData.longitude}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`,
          ),
        ]);

        const data = await weatherResponse.json();
        const forecastData = await forecastResponse.json();

        // Process forecast data - get daily forecasts (one per day at noon)
        const dailyForecasts: ForecastDay[] = [];
        if (forecastData.list) {
          const seenDates = new Set<string>();
          for (const item of forecastData.list) {
            const date = item.dt_txt.split(" ")[0];
            // Skip today and get one forecast per day (preferably around noon)
            const hour = parseInt(item.dt_txt.split(" ")[1].split(":")[0]);
            if (!seenDates.has(date) && (hour === 12 || hour === 15)) {
              seenDates.add(date);
              dailyForecasts.push({
                date: date,
                tempMax: Math.round(item.main.temp_max),
                tempMin: Math.round(item.main.temp_min),
                description: item.weather[0]?.description || "",
                main: item.weather[0]?.main || "",
                icon: item.weather[0]?.icon || "01d",
                windSpeed: item.wind?.speed || 0,
                humidity: item.main.humidity,
              });
              if (dailyForecasts.length >= 5) break;
            }
          }
        }

        if (data.main && data.weather) {
          // Create a basic weather object for guests matching WeatherData interface
          const guestWeather: WeatherData = {
            city: data.name || ipData.city || "Unknown",
            country: data.sys?.country || "",
            latitude: ipData.latitude,
            longitude: ipData.longitude,
            temperature: Math.round(data.main.temp),
            feelsLike: Math.round(data.main.feels_like),
            humidity: data.main.humidity,
            windSpeed: data.wind?.speed || 0,
            description: data.weather[0]?.description || "",
            main: data.weather[0]?.main || "",
            icon: data.weather[0]?.icon || "01d",
            pressure: data.main.pressure,
            forecast: dailyForecasts,
          };
          setWeather(guestWeather);
          setUnits({
            temperature: "°C",
            windSpeed: "m/s",
            dateFormat: "DMY",
          });
        }
      }
    } catch (error) {
      console.error("Failed to fetch weather for guest:", error);
      setWeatherError("Failed to fetch weather data");
    } finally {
      setWeatherLoading(false);
    }
  };

  // Show login prompt for restricted features
  const requireLogin = (feature: string) => {
    setLoginPromptMessage(`Please login to ${feature}`);
    setShowLoginPrompt(true);
    setTimeout(() => setShowLoginPrompt(false), 4000);
  };

  const fetchDashboard = async (authToken: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const data = await dashboardService.getDashboard(authToken);
      setDashboard(data);
      setWeather(data.weather);
      setUnits(data.units);
      setPreferences(data.preferences);
      setTempUnit(data.preferences?.temperatureUnit || "CELSIUS");
      setUse24Hour(data.preferences?.use24Hour ?? true);
      setShowSearchResults(false);
      checkIfFavourite(authToken, data.weather.city, data.weather.country);
    } catch (error) {
      setWeatherError(
        error instanceof Error
          ? error.message
          : "Failed to fetch dashboard data",
      );
    } finally {
      setWeatherLoading(false);
    }
  };

  const fetchFavourites = async (authToken: string) => {
    try {
      const data = await favouriteService.getFavourites(authToken);
      setFavourites(data);
    } catch (error) {
      console.error("Failed to fetch favourites:", error);
    }
  };

  const fetchSharedWithMe = async (authToken: string) => {
    try {
      const data = await sharingService.getLocationsSharedWithMe(authToken);
      setSharedWithMe(data);
    } catch (error) {
      console.error("Failed to fetch shared locations:", error);
    }
  };

  const fetchSharesForLocation = async (locationId: number) => {
    if (!token) return;
    try {
      const data = await sharingService.getSharesForLocation(token, locationId);
      setSharesForLocation(data);
    } catch (error) {
      console.error("Failed to fetch shares for location:", error);
      setSharesForLocation([]);
    }
  };

  const handleOpenShareModal = (locationId: number) => {
    setShareLocationId(locationId);
    setShareUsername("");
    setSharePermission("VIEW");
    setShareError(null);
    setShowShareModal(true);
    fetchSharesForLocation(locationId);
  };

  const handleShare = async () => {
    if (!token || !shareLocationId || !shareUsername.trim()) {
      setShareError("Please enter a username to share with");
      return;
    }
    setShareError(null);
    try {
      await sharingService.shareLocation(token, {
        locationId: shareLocationId,
        shareWithUsername: shareUsername.trim(),
        permission: sharePermission,
      });
      setShareUsername("");
      fetchSharesForLocation(shareLocationId);
    } catch (error: any) {
      setShareError(
        error.response?.data?.message ||
          error.message ||
          "Failed to share location",
      );
    }
  };

  const handleRevokeShare = async (shareId: number) => {
    if (!token) return;
    try {
      await sharingService.revokeShare(token, shareId);
      if (shareLocationId) {
        fetchSharesForLocation(shareLocationId);
      }
      fetchSharedWithMe(token);
    } catch (error) {
      console.error("Failed to revoke share:", error);
    }
  };

  const handleUpdatePermission = async (
    shareId: number,
    newPermission: SharePermission,
  ) => {
    if (!token) return;
    try {
      await sharingService.updatePermission(token, shareId, {
        permission: newPermission,
      });
      if (shareLocationId) {
        fetchSharesForLocation(shareLocationId);
      }
    } catch (error) {
      console.error("Failed to update permission:", error);
    }
  };

  const checkIfFavourite = async (
    authToken: string,
    city: string,
    countryCode: string,
  ) => {
    try {
      const result = await favouriteService.checkFavourite(
        authToken,
        city,
        countryCode,
      );
      setIsFavourite(result);
    } catch (error) {
      console.error("Failed to check favourite status:", error);
      setIsFavourite(false);
    }
  };

  const fetchWeatherForCity = async (
    city: string,
    countryCode?: string,
    lat?: number,
    lon?: number,
  ) => {
    console.log(
      "fetchWeatherForCity called with:",
      city,
      countryCode,
      lat,
      lon,
    );
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      if (token) {
        // Authenticated fetch
        console.log(
          "Fetching weather for city (authenticated):",
          city,
          countryCode,
        );
        const data = await dashboardService.getDashboardWithCity(
          token,
          city,
          countryCode,
        );
        console.log("Got weather data:", data.weather.city);
        setDashboard(data);
        setWeather(data.weather);
        setUnits(data.units);
        setShowSearchResults(false);
        checkIfFavourite(token, city, countryCode || data.weather.country);
      } else {
        // Guest fetch using OpenWeatherMap API
        // Use coordinates if available (more reliable), otherwise fall back to city name
        let weatherUrl: string;
        let forecastUrl: string;

        if (lat && lon) {
          // Use coordinates - more reliable for cities like "North Paravur"
          weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`;
          forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`;
        } else {
          // Fall back to city name query
          const query = countryCode ? `${city},${countryCode}` : city;
          weatherUrl = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(query)}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`;
          forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(query)}&units=metric&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`;
        }

        const [weatherResponse, forecastResponse] = await Promise.all([
          fetch(weatherUrl),
          fetch(forecastUrl),
        ]);

        const data = await weatherResponse.json();
        const forecastData = await forecastResponse.json();

        // Process forecast data
        const dailyForecasts: ForecastDay[] = [];
        if (forecastData.list) {
          const seenDates = new Set<string>();
          for (const item of forecastData.list) {
            const date = item.dt_txt.split(" ")[0];
            const hour = parseInt(item.dt_txt.split(" ")[1].split(":")[0]);
            if (!seenDates.has(date) && (hour === 12 || hour === 15)) {
              seenDates.add(date);
              dailyForecasts.push({
                date: date,
                tempMax: Math.round(item.main.temp_max),
                tempMin: Math.round(item.main.temp_min),
                description: item.weather[0]?.description || "",
                main: item.weather[0]?.main || "",
                icon: item.weather[0]?.icon || "01d",
                windSpeed: item.wind?.speed || 0,
                humidity: item.main.humidity,
              });
              if (dailyForecasts.length >= 5) break;
            }
          }
        }

        if (data.main && data.weather) {
          const guestWeather: WeatherData = {
            // Use original city name if we searched by coordinates (more accurate for display)
            city: lat && lon ? city : data.name || city,
            country: data.sys?.country || countryCode || "",
            latitude: data.coord?.lat || lat || 0,
            longitude: data.coord?.lon || lon || 0,
            temperature: Math.round(data.main.temp),
            feelsLike: Math.round(data.main.feels_like),
            humidity: data.main.humidity,
            windSpeed: data.wind?.speed || 0,
            description: data.weather[0]?.description || "",
            main: data.weather[0]?.main || "",
            icon: data.weather[0]?.icon || "01d",
            pressure: data.main.pressure,
            forecast: dailyForecasts,
          };
          setWeather(guestWeather);
          setShowSearchResults(false);
        }
      }
    } catch (error) {
      setWeatherError(
        error instanceof Error ? error.message : "Failed to fetch weather data",
      );
    } finally {
      setWeatherLoading(false);
    }
  };

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length === 0) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }
    try {
      if (token) {
        // Authenticated search
        const results = await dashboardService.searchCities(token, query);
        setSearchResults(results);
        setShowSearchResults(true);
      } else {
        // Guest search using OpenWeatherMap Geocoding API
        const response = await fetch(
          `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${process.env.NEXT_PUBLIC_OPENWEATHER_API_KEY}`,
        );
        const geoData = await response.json();

        if (geoData && geoData.length > 0) {
          const results: WeatherData[] = geoData.map(
            (loc: {
              name: string;
              country: string;
              lat: number;
              lon: number;
            }) => ({
              city: loc.name,
              country: loc.country,
              latitude: loc.lat,
              longitude: loc.lon,
              temperature: 0,
              feelsLike: 0,
              humidity: 0,
              pressure: 0,
              windSpeed: 0,
              description: "",
              main: "",
              icon: "01d",
              forecast: [],
            }),
          );
          setSearchResults(results);
          setShowSearchResults(true);
        } else {
          setSearchResults([]);
        }
      }
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
    }
  };

  const selectCity = (cityResult: WeatherData) => {
    console.log(
      "selectCity called with:",
      cityResult.city,
      cityResult.country,
      cityResult.latitude,
      cityResult.longitude,
    );
    setSearchQuery("");
    setShowSearchResults(false);
    setSearchResults([]);
    // Pass coordinates for guest users since some cities aren't found by name in OpenWeatherMap
    fetchWeatherForCity(
      cityResult.city,
      cityResult.country,
      cityResult.latitude,
      cityResult.longitude,
    );
  };

  const handleAddToFavourites = async () => {
    if (!token || !weather) return;
    try {
      await favouriteService.addFavourite(token, {
        city: weather.city,
        countryCode: weather.country,
        displayName: `${weather.city}, ${weather.country}`,
      });
      setIsFavourite(true);
      fetchFavourites(token);
    } catch (error) {
      console.error("Failed to add favourite:", error);
    }
  };

  const handleRemoveFromFavourites = async () => {
    if (!token || !weather) return;
    try {
      await favouriteService.deleteFavouriteByCity(
        token,
        weather.city,
        weather.country,
      );
      setIsFavourite(false);
      fetchFavourites(token);
    } catch (error) {
      console.error("Failed to remove favourite:", error);
    }
  };

  // Toggle temperature unit and refresh dashboard
  const toggleTemperatureUnit = async () => {
    if (!token) return;
    const newUnit = tempUnit === "CELSIUS" ? "FAHRENHEIT" : "CELSIUS";
    setTempUnit(newUnit);

    try {
      await dashboardService.updatePreferences(token, {
        ...preferences,
        temperatureUnit: newUnit,
      });
      // Refresh to get converted temperatures
      if (weather) {
        const data = await dashboardService.getDashboardWithCity(
          token,
          weather.city,
          weather.country,
        );
        setWeather(data.weather);
        setUnits(data.units);
        setPreferences(data.preferences);
      }
    } catch (error) {
      console.error("Failed to update unit:", error);
      setTempUnit(tempUnit); // Revert on error
    }
  };

  const handleLogout = () => {
    authService.logout();
    router.push("/");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-sky-100 to-blue-200">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-fixed flex items-center justify-center"
      style={{
        backgroundImage: `linear-gradient(to bottom, rgba(255,255,255,0.1), rgba(255,255,255,0.3)), url('https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=1920&q=80')`,
      }}
    >
      {/* Centered Glass Card Container */}
      <div className="w-full max-w-6xl mx-4 my-8 bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-8 py-5 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <h1 className="text-2xl font-semibold text-gray-800">
              {user ? `Welcome, ${user.username}!` : "WeatherCast"}
            </h1>
            {/* Clock Widget */}
            <div className="flex items-center gap-3 bg-gray-100 rounded-full px-4 py-2">
              <svg
                className="w-5 h-5 text-gray-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="font-mono text-lg text-gray-700 font-medium">
                {formatTime(currentTime)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {/* Search Bar */}
            <div className="relative">
              <div className="flex items-center bg-gray-50 rounded-full px-4 py-2 border border-gray-200">
                <svg
                  className="w-5 h-5 text-gray-400 mr-2"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Search for a city..."
                  className="bg-transparent outline-none text-gray-700 w-48 placeholder-gray-400"
                />
              </div>
              {showSearchResults && searchResults.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-lg z-50 max-h-64 overflow-y-auto border border-gray-100">
                  {searchResults.map((cityResult, index) => (
                    <button
                      key={index}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        selectCity(cityResult);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-blue-50 text-gray-700 border-b border-gray-50 last:border-b-0 flex items-center gap-2"
                    >
                      <span>{getCountryFlag(cityResult.country)}</span>
                      <span>
                        {cityResult.city}, {cityResult.country}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* User Profile Dropdown / Login Button */}
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setShowProfileDropdown(!showProfileDropdown)}
                  className="flex items-center gap-2 hover:bg-gray-100 rounded-full p-1 pr-3 transition-colors"
                >
                  {/* Circular Avatar */}
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-semibold text-sm shadow-md">
                    {user.username?.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-gray-700 font-medium hidden sm:block">
                    {user.username}
                  </span>
                  <svg
                    className={`w-4 h-4 text-gray-500 transition-transform ${showProfileDropdown ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>

                {/* Dropdown Menu */}
                {showProfileDropdown && (
                  <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-lg z-50 border border-gray-100 overflow-hidden">
                    <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
                      <p className="text-sm font-medium text-gray-800">
                        {user.username}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {user.email}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setShowProfileDropdown(false);
                        router.push("/profile");
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                      </svg>
                      Profile
                    </button>
                    <button
                      onClick={() => {
                        setShowProfileDropdown(false);
                        router.push("/settings");
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                      Settings
                    </button>
                    <div className="border-t border-gray-100">
                      <button
                        onClick={() => {
                          setShowProfileDropdown(false);
                          handleLogout();
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                      >
                        <svg
                          className="w-4 h-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                          />
                        </svg>
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Login/Register Buttons for Guests */
              <div className="flex items-center gap-2">
                <button
                  onClick={() => router.push("/auth/login")}
                  className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-full transition-colors"
                >
                  Login
                </button>
                <button
                  onClick={() => router.push("/auth/register")}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-500 hover:bg-blue-600 rounded-full shadow-md transition-colors"
                >
                  Register
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Login Prompt Notification */}
        {showLoginPrompt && (
          <div className="fixed top-4 right-4 bg-blue-500 text-white px-6 py-3 rounded-xl shadow-lg z-50 flex items-center gap-3 animate-slide-in">
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>{loginPromptMessage}</span>
            <button
              onClick={() => router.push("/auth/login")}
              className="bg-white/20 hover:bg-white/30 px-3 py-1 rounded-lg text-sm font-medium transition-colors"
            >
              Login
            </button>
          </div>
        )}

        {/* Main Content */}
        <div className="flex">
          {/* Left Sidebar - Favorites */}
          <div className="w-56 border-r border-gray-100 p-5 bg-gray-50/50">
            {/* Scenic Image */}
            <div className="rounded-xl overflow-hidden mb-5 shadow-md">
              <img
                src="https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=400&q=80"
                alt="Mountains"
                className="w-full h-28 object-cover"
              />
            </div>

            {user ? (
              <>
                {/* Favorite Locations - Only for logged in users */}
                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                  Favorite Locations
                </h3>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {favourites.length === 0 ? (
                    <p className="text-gray-400 text-sm">No favorites yet</p>
                  ) : (
                    favourites.map((fav) => (
                      <div
                        key={fav.id}
                        className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-all ${
                          weather?.city.toLowerCase() === fav.city.toLowerCase()
                            ? "bg-blue-100"
                            : "hover:bg-gray-100"
                        }`}
                      >
                        <button
                          onClick={() =>
                            fetchWeatherForCity(fav.city, fav.countryCode)
                          }
                          className={`flex-1 flex items-center gap-2 text-left ${
                            weather?.city.toLowerCase() ===
                            fav.city.toLowerCase()
                              ? "text-blue-700"
                              : "text-gray-700"
                          }`}
                        >
                          <span className="text-base">
                            {getCountryFlag(fav.countryCode)}
                          </span>
                          <span className="font-medium text-sm truncate">
                            {fav.displayName ||
                              `${fav.city}, ${fav.countryCode}`}
                          </span>
                        </button>
                        {/* Share button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenShareModal(fav.id);
                          }}
                          className="p-1 text-gray-400 hover:text-blue-500 transition-colors"
                          title="Share this location"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
                            />
                          </svg>
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Shared With Me Section */}
                {sharedWithMe.length > 0 && (
                  <>
                    <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 mt-5">
                      Shared With Me
                    </h3>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {sharedWithMe.map((shared) => (
                        <div
                          key={shared.id}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100 transition-all"
                        >
                          <button
                            onClick={() =>
                              fetchWeatherForCity(
                                shared.location.city,
                                shared.location.countryCode,
                              )
                            }
                            className="flex-1 flex items-center gap-2 text-left text-gray-700"
                          >
                            <span className="text-base">
                              {getCountryFlag(shared.location.countryCode)}
                            </span>
                            <div className="flex-1 min-w-0">
                              <span className="font-medium text-sm truncate block">
                                {shared.location.displayName ||
                                  shared.location.city}
                              </span>
                              <span className="text-xs text-gray-400 truncate block">
                                from {shared.ownerUsername}
                              </span>
                            </div>
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {/* Add Favorite Button */}
                <button
                  onClick={
                    isFavourite
                      ? handleRemoveFromFavourites
                      : handleAddToFavourites
                  }
                  disabled={!weather}
                  className={`w-full mt-4 py-2 px-3 rounded-lg border-2 border-dashed transition-all text-sm font-medium ${
                    isFavourite
                      ? "border-red-300 text-red-500 hover:bg-red-50"
                      : "border-gray-300 text-gray-500 hover:border-blue-400 hover:text-blue-500 hover:bg-blue-50"
                  }`}
                >
                  {isFavourite ? "Remove Favorite" : "Add Favorite"}
                </button>

                {/* Favorites Count */}
                <p className="text-xs text-gray-400 mt-2 text-center">
                  {favourites.length}/10 favorites
                </p>
              </>
            ) : (
              /* Guest View - Login Prompt */
              <div className="text-center py-4">
                <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <svg
                    className="w-6 h-6 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                    />
                  </svg>
                </div>
                <h3 className="text-sm font-medium text-gray-700 mb-1">
                  Save Favorites
                </h3>
                <p className="text-xs text-gray-500 mb-3">
                  Login to save and share your favorite locations
                </p>
                <button
                  onClick={() => router.push("/auth/login")}
                  className="w-full py-2 px-3 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium transition-colors shadow-md"
                >
                  Login to Access
                </button>
              </div>
            )}
          </div>

          {/* Center - Weather Content */}
          <div className="flex-1 p-6">
            {weatherError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4 text-red-700">
                {weatherError}
              </div>
            )}

            {weatherLoading ? (
              <div className="flex items-center justify-center h-64">
                <div className="text-gray-500">Loading weather data...</div>
              </div>
            ) : weather ? (
              <>
                {/* City Header with Unit Toggle */}
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-bold text-gray-800">
                    {weather.city}, {weather.country}
                  </h2>
                  {/* Unit Toggle Buttons */}
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-500 mr-2">Units:</span>
                    <button
                      onClick={toggleTemperatureUnit}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        tempUnit === "CELSIUS"
                          ? "bg-blue-500 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      °C
                    </button>
                    <button
                      onClick={toggleTemperatureUnit}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        tempUnit === "FAHRENHEIT"
                          ? "bg-blue-500 text-white"
                          : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                      }`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                {/* Current Weather Card with Animation */}
                <div className="relative rounded-2xl overflow-hidden mb-6 shadow-lg">
                  {/* Animated Weather Background */}
                  <WeatherAnimation
                    weatherMain={weather.main || weather.description}
                    icon={weather.icon}
                  />

                  {/* Content Overlay */}
                  <div className="relative z-10 p-5 bg-gradient-to-b from-black/20 via-black/10 to-black/30">
                    <p className="text-sm text-white/80 mb-3 font-medium drop-shadow">
                      Currently
                    </p>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        {weather.icon && (
                          <img
                            src={`https://openweathermap.org/img/wn/${weather.icon}@4x.png`}
                            alt={weather.description}
                            className="w-24 h-24 -my-2 drop-shadow-lg"
                          />
                        )}
                        <div>
                          <div className="text-5xl font-light text-white drop-shadow-lg">
                            {weather.temperature}
                            <span className="text-2xl">
                              °{tempUnit === "FAHRENHEIT" ? "F" : "C"}
                            </span>
                          </div>
                          <p className="text-lg text-white/90 capitalize mt-1 drop-shadow">
                            {weather.description}
                          </p>
                        </div>
                      </div>
                      <div className="text-right space-y-1.5 bg-white/20 backdrop-blur-sm rounded-xl p-3">
                        <p className="text-white/90 text-sm">
                          <span className="text-white/70">Feels like: </span>
                          <span className="font-semibold">
                            {weather.feelsLike}°
                            {tempUnit === "FAHRENHEIT" ? "F" : "C"}
                          </span>
                        </p>
                        <p className="text-white/90 text-sm">
                          <span className="text-white/70">Wind: </span>
                          <span className="font-semibold">
                            {weather.windSpeed} {units?.windSpeed || "m/s"}
                          </span>
                        </p>
                        <p className="text-white/90 text-sm">
                          <span className="text-white/70">Humidity: </span>
                          <span className="font-semibold">
                            {weather.humidity}%
                          </span>
                        </p>
                        <p className="text-white/90 text-sm">
                          <span className="text-white/70">Pressure: </span>
                          <span className="font-semibold">
                            {weather.pressure} hPa
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 5-Day Forecast */}
                {weather.forecast && weather.forecast.length > 0 && (
                  <div>
                    <h3 className="text-base font-semibold text-gray-700 mb-3">
                      {preferences?.forecastDays || 5}-Day Forecast
                    </h3>
                    <div className="grid grid-cols-5 gap-3">
                      {weather.forecast
                        .slice(0, preferences?.forecastDays || 5)
                        .map((day, index) => (
                          <div
                            key={index}
                            className="bg-gradient-to-br from-sky-400 to-blue-500 rounded-xl p-3 text-white text-center shadow-lg"
                          >
                            <p className="font-semibold text-sm mb-1">
                              {getDayName(day.date, index)}
                            </p>
                            {day.icon && (
                              <img
                                src={`https://openweathermap.org/img/wn/${day.icon}@2x.png`}
                                alt={day.description}
                                className="w-10 h-10 mx-auto"
                              />
                            )}
                            <p className="text-xl font-bold mt-1">
                              {day.tempMax}°
                              <span className="text-sm font-normal opacity-75">
                                /{day.tempMin}°
                              </span>
                            </p>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Right Sidebar - Weather Details */}
          <div className="w-56 border-l border-gray-100 p-5 bg-gray-50/50">
            {/* Quick Stats */}
            <div className="bg-white rounded-xl p-4 shadow-sm">
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Weather Details
              </h4>
              {weather && (
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-sm">Pressure</span>
                    <span className="font-medium text-gray-700 text-sm">
                      {weather.pressure} hPa
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-sm">Humidity</span>
                    <span className="font-medium text-gray-700 text-sm">
                      {weather.humidity}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-sm">Wind</span>
                    <span className="font-medium text-gray-700 text-sm">
                      {weather.windSpeed} {units?.windSpeed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500 text-sm">Visibility</span>
                    <span className="font-medium text-gray-700 text-sm">
                      Good
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Time Format Toggle */}
            <div className="bg-white rounded-xl p-4 shadow-sm mt-4">
              <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
                Time Format
              </h4>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">24-Hour</span>
                <button
                  onClick={async () => {
                    const newValue = !use24Hour;
                    setUse24Hour(newValue);
                    if (token) {
                      // Save to user preferences
                      try {
                        await dashboardService.updatePreferences(token, {
                          use24Hour: newValue,
                        });
                      } catch (error) {
                        console.error(
                          "Failed to save 24-hour preference:",
                          error,
                        );
                      }
                    } else {
                      // Save to localStorage for guests
                      localStorage.setItem("guestUse24Hour", String(newValue));
                    }
                  }}
                  className={`w-12 h-6 rounded-full relative transition-colors ${
                    use24Hour ? "bg-teal-500" : "bg-gray-300"
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                      use24Hour ? "right-1" : "left-1"
                    }`}
                  ></div>
                </button>
              </div>
            </div>

            {/* Current Location Button */}
            <button
              onClick={() =>
                token
                  ? fetchWeatherByGeolocation(token)
                  : fetchWeatherForGuest()
              }
              className="w-full mt-4 py-2 px-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              My Location
            </button>
          </div>
        </div>
      </div>

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">
                Share Location
              </h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <div className="p-6">
              {/* Share form */}
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Share with username
                  </label>
                  <input
                    type="text"
                    value={shareUsername}
                    onChange={(e) => setShareUsername(e.target.value)}
                    placeholder="Enter username..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-gray-900 placeholder-gray-500"
                  />
                </div>

                {shareError && (
                  <div className="text-red-500 text-sm bg-red-50 p-2 rounded-lg">
                    {shareError}
                  </div>
                )}

                <button
                  onClick={handleShare}
                  className="w-full py-2 px-4 bg-blue-500 hover:bg-blue-600 text-white rounded-lg font-medium transition-colors"
                >
                  Share
                </button>
              </div>

              {/* Existing shares */}
              {sharesForLocation.length > 0 && (
                <div className="mt-6 pt-4 border-t border-gray-100">
                  <h4 className="text-sm font-medium text-gray-700 mb-3">
                    Currently shared with
                  </h4>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {sharesForLocation.map((share) => (
                      <div
                        key={share.id}
                        className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg"
                      >
                        <span className="text-sm font-medium text-gray-700">
                          {share.sharedWithUsername}
                        </span>
                        <button
                          onClick={() => handleRevokeShare(share.id)}
                          className="text-red-400 hover:text-red-600 p-1"
                          title="Revoke share"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
