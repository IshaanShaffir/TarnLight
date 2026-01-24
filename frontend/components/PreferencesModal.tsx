"use client";

import React, { useState, useEffect } from "react";
import {
  UserPreferences,
  TemperatureUnit,
  WindSpeedUnit,
  DateFormat,
  dashboardService,
} from "@/lib/dashboardService";

interface PreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: string;
  preferences: UserPreferences | null;
  onPreferencesUpdated: (preferences: UserPreferences) => void;
}

const temperatureOptions: { value: TemperatureUnit; label: string }[] = [
  { value: "CELSIUS", label: "°C (Celsius)" },
  { value: "FAHRENHEIT", label: "°F (Fahrenheit)" },
];

const windSpeedOptions: { value: WindSpeedUnit; label: string }[] = [
  { value: "MS", label: "m/s (Meters per second)" },
  { value: "KMH", label: "km/h (Kilometers per hour)" },
  { value: "MPH", label: "mph (Miles per hour)" },
];

const dateFormatOptions: { value: DateFormat; label: string }[] = [
  { value: "DMY", label: "DD/MM/YYYY" },
  { value: "MDY", label: "MM/DD/YYYY" },
  { value: "YMD", label: "YYYY-MM-DD" },
];

export default function PreferencesModal({
  isOpen,
  onClose,
  token,
  preferences,
  onPreferencesUpdated,
}: PreferencesModalProps) {
  const [formData, setFormData] = useState({
    temperatureUnit: "CELSIUS" as TemperatureUnit,
    windSpeedUnit: "MS" as WindSpeedUnit,
    dateFormat: "DMY" as DateFormat,
    defaultCity: "London",
    defaultCountryCode: "GB",
    forecastDays: 5,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (preferences) {
      setFormData({
        temperatureUnit: preferences.temperatureUnit,
        windSpeedUnit: preferences.windSpeedUnit,
        dateFormat: preferences.dateFormat,
        defaultCity: preferences.defaultCity,
        defaultCountryCode: preferences.defaultCountryCode,
        forecastDays: preferences.forecastDays,
      });
    }
  }, [preferences]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const updated = await dashboardService.updatePreferences(token, formData);
      onPreferencesUpdated(updated);
      setSuccess("Preferences saved successfully!");
      setTimeout(() => {
        setSuccess("");
        onClose();
      }, 1500);
    } catch (err: any) {
      setError(err.response?.data?.message || "Failed to save preferences");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const reset = await dashboardService.resetPreferences(token);
      setFormData({
        temperatureUnit: reset.temperatureUnit,
        windSpeedUnit: reset.windSpeedUnit,
        dateFormat: reset.dateFormat,
        defaultCity: reset.defaultCity,
        defaultCountryCode: reset.defaultCountryCode,
        forecastDays: reset.forecastDays,
      });
      onPreferencesUpdated(reset);
      setSuccess("Preferences reset to defaults!");
    } catch (err: any) {
      setError(err.response?.data?.message || "Failed to reset preferences");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-semibold text-white">Preferences</h2>
            <button
              onClick={onClose}
              className="text-white hover:text-gray-200 transition-colors"
            >
              <svg
                className="w-6 h-6"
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
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-2 rounded text-sm">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-2 rounded text-sm">
              {success}
            </div>
          )}

          {/* Temperature Unit */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Temperature Unit
            </label>
            <select
              value={formData.temperatureUnit}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  temperatureUnit: e.target.value as TemperatureUnit,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {temperatureOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Wind Speed Unit */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Wind Speed Unit
            </label>
            <select
              value={formData.windSpeedUnit}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  windSpeedUnit: e.target.value as WindSpeedUnit,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {windSpeedOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Date Format */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date Format
            </label>
            <select
              value={formData.dateFormat}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  dateFormat: e.target.value as DateFormat,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {dateFormatOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Default City */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Default City
              </label>
              <input
                type="text"
                value={formData.defaultCity}
                onChange={(e) =>
                  setFormData({ ...formData, defaultCity: e.target.value })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="London"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Country Code
              </label>
              <input
                type="text"
                value={formData.defaultCountryCode}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    defaultCountryCode: e.target.value.toUpperCase(),
                  })
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="GB"
                maxLength={2}
              />
            </div>
          </div>

          {/* Forecast Days */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Forecast Days (1-7)
            </label>
            <input
              type="number"
              min={1}
              max={7}
              value={formData.forecastDays}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  forecastDays: parseInt(e.target.value) || 5,
                })
              }
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleReset}
              disabled={loading}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 disabled:opacity-50 transition-colors"
            >
              {loading ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
