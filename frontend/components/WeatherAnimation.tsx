"use client";

import React, { useMemo } from "react";

interface WeatherAnimationProps {
  weatherMain: string; // e.g., "Clear", "Clouds", "Rain", "Snow", "Thunderstorm", "Mist", "Fog"
  icon?: string; // e.g., "01d", "01n" - 'd' for day, 'n' for night
  sunrise?: string; // e.g., "6:30 AM" or unix timestamp
  sunset?: string; // e.g., "7:45 PM" or unix timestamp
  localTime?: Date; // Current time at the location
  className?: string;
}

// Helper to parse time string to minutes since midnight
const parseTimeToMinutes = (timeStr: string): number => {
  if (!timeStr) return -1;

  // Try parsing as "HH:MM AM/PM" format
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    const period = match[3]?.toUpperCase();

    if (period === "PM" && hours !== 12) hours += 12;
    if (period === "AM" && hours === 12) hours = 0;

    return hours * 60 + minutes;
  }

  return -1;
};

// Determine if it's currently night at the location
const isNightTime = (
  sunrise?: string,
  sunset?: string,
  localTime?: Date,
  icon?: string,
): boolean => {
  // First priority: Use icon if available (most reliable from API)
  if (icon) {
    return icon.includes("n");
  }

  // Second priority: Calculate based on sunrise/sunset and local time
  if (sunrise && sunset && localTime) {
    const sunriseMinutes = parseTimeToMinutes(sunrise);
    const sunsetMinutes = parseTimeToMinutes(sunset);
    const currentMinutes = localTime.getHours() * 60 + localTime.getMinutes();

    if (sunriseMinutes >= 0 && sunsetMinutes >= 0) {
      // It's night if current time is before sunrise or after sunset
      return currentMinutes < sunriseMinutes || currentMinutes > sunsetMinutes;
    }
  }

  // Fallback: Use local system time (assume 6 AM - 8 PM is day)
  const now = localTime || new Date();
  const hour = now.getHours();
  return hour < 6 || hour >= 20;
};

// Map weather conditions to animation types
const getWeatherType = (
  main: string,
  isNight: boolean,
  icon?: string,
): string => {
  const weatherLower = main.toLowerCase();

  if (weatherLower.includes("thunder") || weatherLower.includes("storm")) {
    return "thunderstorm";
  }
  if (
    weatherLower.includes("rain") ||
    weatherLower.includes("drizzle") ||
    weatherLower.includes("shower")
  ) {
    return "rain";
  }
  if (weatherLower.includes("snow") || weatherLower.includes("sleet")) {
    return "snow";
  }
  if (
    weatherLower.includes("mist") ||
    weatherLower.includes("fog") ||
    weatherLower.includes("haze") ||
    weatherLower.includes("smoke")
  ) {
    return "fog";
  }
  if (weatherLower.includes("cloud") || weatherLower.includes("overcast")) {
    return isNight ? "cloudy-night" : "cloudy";
  }
  if (weatherLower.includes("clear") || weatherLower.includes("sunny")) {
    return isNight ? "clear-night" : "sunny";
  }
  if (weatherLower.includes("wind")) {
    return "windy";
  }

  // Default based on icon
  if (icon) {
    if (icon.startsWith("01")) return isNight ? "clear-night" : "sunny";
    if (icon.startsWith("02") || icon.startsWith("03") || icon.startsWith("04"))
      return isNight ? "cloudy-night" : "cloudy";
    if (icon.startsWith("09") || icon.startsWith("10")) return "rain";
    if (icon.startsWith("11")) return "thunderstorm";
    if (icon.startsWith("13")) return "snow";
    if (icon.startsWith("50")) return "fog";
  }

  return "sunny";
};

// Sunny Animation - Sun with animated rays
const SunnyAnimation: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Sky gradient */}
    <div className="absolute inset-0 bg-gradient-to-b from-sky-400 via-sky-300 to-amber-100" />

    {/* Sun */}
    <div className="absolute top-8 right-12 w-24 h-24">
      <div className="absolute inset-0 bg-yellow-300 rounded-full animate-pulse-slow shadow-[0_0_60px_30px_rgba(253,224,71,0.5)]" />
      {/* Sun rays */}
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className="absolute top-1/2 left-1/2 w-1 h-16 bg-gradient-to-t from-yellow-300 to-transparent origin-bottom animate-spin-slow"
          style={{
            transform: `translate(-50%, -100%) rotate(${i * 30}deg)`,
            animationDelay: `${i * 0.1}s`,
          }}
        />
      ))}
    </div>

    {/* Floating clouds */}
    <div className="absolute top-20 left-[5%] w-20 h-10 animate-float-slow">
      <Cloud className="opacity-30" />
    </div>
    <div className="absolute top-32 left-[60%] w-16 h-8 animate-float-medium">
      <Cloud className="opacity-20" />
    </div>
  </div>
);

// Clear Night Animation - Stars and moon
const ClearNightAnimation: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Night sky */}
    <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-indigo-900 to-slate-800" />

    {/* Moon */}
    <div className="absolute top-8 right-12 w-20 h-20">
      <div className="absolute inset-0 bg-gray-100 rounded-full shadow-[0_0_40px_15px_rgba(255,255,255,0.2)]" />
      <div className="absolute top-2 left-3 w-4 h-4 bg-gray-200 rounded-full opacity-50" />
      <div className="absolute top-8 left-6 w-3 h-3 bg-gray-200 rounded-full opacity-40" />
      <div className="absolute top-4 right-4 w-2 h-2 bg-gray-200 rounded-full opacity-30" />
    </div>

    {/* Twinkling stars */}
    {[...Array(30)].map((_, i) => (
      <div
        key={i}
        className="absolute w-1 h-1 bg-white rounded-full animate-twinkle"
        style={{
          top: `${Math.random() * 70}%`,
          left: `${Math.random() * 100}%`,
          animationDelay: `${Math.random() * 3}s`,
          animationDuration: `${1 + Math.random() * 2}s`,
        }}
      />
    ))}

    {/* Shooting star */}
    <div className="absolute top-10 left-20 animate-shooting-star">
      <div className="w-1 h-1 bg-white rounded-full shadow-[0_0_3px_1px_rgba(255,255,255,0.5)]" />
      <div className="w-16 h-[1px] bg-gradient-to-r from-white to-transparent -mt-0.5" />
    </div>
  </div>
);

// Cloudy Animation - Floating grey clouds
const CloudyAnimation: React.FC<{ isNight?: boolean }> = ({ isNight }) => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Sky gradient */}
    <div
      className={`absolute inset-0 ${
        isNight
          ? "bg-gradient-to-b from-slate-700 via-slate-600 to-slate-500"
          : "bg-gradient-to-b from-gray-400 via-gray-300 to-gray-200"
      }`}
    />

    {/* Multiple cloud layers */}
    <div className="absolute top-6 left-[-10%] animate-cloud-slow">
      <Cloud size="large" color={isNight ? "dark" : "light"} />
    </div>
    <div
      className="absolute top-16 left-[20%] animate-cloud-medium"
      style={{ animationDelay: "-5s" }}
    >
      <Cloud size="medium" color={isNight ? "dark" : "light"} />
    </div>
    <div
      className="absolute top-4 left-[50%] animate-cloud-fast"
      style={{ animationDelay: "-10s" }}
    >
      <Cloud size="large" color={isNight ? "dark" : "light"} />
    </div>
    <div
      className="absolute top-24 left-[70%] animate-cloud-slow"
      style={{ animationDelay: "-8s" }}
    >
      <Cloud size="medium" color={isNight ? "dark" : "light"} />
    </div>
    <div
      className="absolute top-12 left-[85%] animate-cloud-medium"
      style={{ animationDelay: "-3s" }}
    >
      <Cloud size="small" color={isNight ? "dark" : "light"} />
    </div>
  </div>
);

// Rain Animation - Rain drops falling
const RainAnimation: React.FC<{ isNight?: boolean }> = ({ isNight }) => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Dark sky */}
    <div
      className={`absolute inset-0 ${isNight ? "bg-gradient-to-b from-slate-800 via-slate-700 to-slate-600" : "bg-gradient-to-b from-slate-600 via-slate-500 to-slate-400"}`}
    />

    {/* Rain clouds */}
    <div className="absolute top-0 left-[-5%] animate-cloud-slow">
      <Cloud size="large" color="dark" />
    </div>
    <div className="absolute top-2 left-[40%] animate-cloud-medium">
      <Cloud size="large" color="dark" />
    </div>
    <div
      className="absolute top-4 left-[75%] animate-cloud-slow"
      style={{ animationDelay: "-5s" }}
    >
      <Cloud size="medium" color="dark" />
    </div>

    {/* Rain drops */}
    {[...Array(50)].map((_, i) => (
      <div
        key={i}
        className="absolute w-[2px] bg-gradient-to-b from-blue-300 to-blue-100 rounded-full animate-rain"
        style={{
          left: `${Math.random() * 100}%`,
          top: "-20px",
          height: `${15 + Math.random() * 20}px`,
          animationDelay: `${Math.random() * 2}s`,
          animationDuration: `${0.5 + Math.random() * 0.5}s`,
          opacity: 0.4 + Math.random() * 0.4,
        }}
      />
    ))}
  </div>
);

// Snow Animation - Snowflakes falling
const SnowAnimation: React.FC<{ isNight?: boolean }> = ({ isNight }) => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Winter sky */}
    <div
      className={`absolute inset-0 ${isNight ? "bg-gradient-to-b from-slate-800 via-slate-600 to-slate-500" : "bg-gradient-to-b from-slate-400 via-slate-300 to-white"}`}
    />

    {/* Snow clouds */}
    <div className="absolute top-0 left-[10%] animate-cloud-slow">
      <Cloud size="large" color="snow" />
    </div>
    <div className="absolute top-4 left-[50%] animate-cloud-medium">
      <Cloud size="medium" color="snow" />
    </div>

    {/* Snowflakes */}
    {[...Array(40)].map((_, i) => (
      <div
        key={i}
        className="absolute text-white animate-snow"
        style={{
          left: `${Math.random() * 100}%`,
          top: "-20px",
          fontSize: `${8 + Math.random() * 12}px`,
          animationDelay: `${Math.random() * 5}s`,
          animationDuration: `${3 + Math.random() * 4}s`,
          opacity: 0.5 + Math.random() * 0.5,
        }}
      >
        ❄
      </div>
    ))}
  </div>
);

// Thunderstorm Animation - Lightning flashes
const ThunderstormAnimation: React.FC = () => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Dark stormy sky */}
    <div className="absolute inset-0 bg-gradient-to-b from-slate-800 via-slate-700 to-slate-600 animate-lightning-flash" />

    {/* Storm clouds */}
    <div className="absolute top-0 left-[-5%] animate-cloud-medium">
      <Cloud size="large" color="storm" />
    </div>
    <div className="absolute top-0 left-[30%] animate-cloud-slow">
      <Cloud size="large" color="storm" />
    </div>
    <div
      className="absolute top-2 left-[65%] animate-cloud-medium"
      style={{ animationDelay: "-3s" }}
    >
      <Cloud size="large" color="storm" />
    </div>

    {/* Lightning bolt */}
    <div className="absolute top-20 left-[30%] animate-lightning">
      <svg
        width="40"
        height="80"
        viewBox="0 0 40 80"
        className="fill-yellow-200 drop-shadow-[0_0_10px_rgba(255,255,0,0.8)]"
      >
        <polygon points="20,0 25,30 35,30 15,55 20,40 8,40" />
      </svg>
    </div>

    {/* Rain drops */}
    {[...Array(60)].map((_, i) => (
      <div
        key={i}
        className="absolute w-[2px] bg-gradient-to-b from-blue-400 to-blue-200 rounded-full animate-rain-fast"
        style={{
          left: `${Math.random() * 100}%`,
          top: "-20px",
          height: `${20 + Math.random() * 25}px`,
          animationDelay: `${Math.random() * 1}s`,
          animationDuration: `${0.3 + Math.random() * 0.3}s`,
          opacity: 0.3 + Math.random() * 0.4,
        }}
      />
    ))}
  </div>
);

// Fog Animation - Misty layers
const FogAnimation: React.FC<{ isNight?: boolean }> = ({ isNight }) => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Foggy sky */}
    <div
      className={`absolute inset-0 ${isNight ? "bg-gradient-to-b from-gray-700 via-gray-600 to-gray-500" : "bg-gradient-to-b from-gray-300 via-gray-200 to-gray-100"}`}
    />

    {/* Fog layers */}
    <div className="absolute top-0 inset-x-0 h-full">
      {[...Array(5)].map((_, i) => (
        <div
          key={i}
          className="absolute inset-x-0 h-24 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-fog"
          style={{
            top: `${i * 25}%`,
            animationDelay: `${i * 2}s`,
            animationDuration: `${8 + i * 2}s`,
          }}
        />
      ))}
    </div>
  </div>
);

// Windy Animation
const WindyAnimation: React.FC<{ isNight?: boolean }> = ({ isNight }) => (
  <div className="absolute inset-0 overflow-hidden">
    {/* Sky */}
    <div
      className={`absolute inset-0 ${isNight ? "bg-gradient-to-b from-slate-800 via-slate-600 to-slate-500" : "bg-gradient-to-b from-sky-300 via-sky-200 to-gray-100"}`}
    />

    {/* Fast moving clouds */}
    <div className="absolute top-8 left-[-20%] animate-cloud-fast">
      <Cloud size="medium" />
    </div>
    <div
      className="absolute top-16 left-[-30%] animate-cloud-fast"
      style={{ animationDelay: "-2s" }}
    >
      <Cloud size="small" />
    </div>
    <div
      className="absolute top-24 left-[-25%] animate-cloud-fast"
      style={{ animationDelay: "-4s" }}
    >
      <Cloud size="medium" />
    </div>

    {/* Wind lines */}
    {[...Array(8)].map((_, i) => (
      <div
        key={i}
        className="absolute h-[2px] bg-gradient-to-r from-transparent via-white/50 to-transparent animate-wind-line"
        style={{
          top: `${20 + i * 10}%`,
          left: "-100%",
          width: `${60 + Math.random() * 40}%`,
          animationDelay: `${i * 0.3}s`,
        }}
      />
    ))}
  </div>
);

// Cloud Component
const Cloud: React.FC<{
  size?: "small" | "medium" | "large";
  color?: "light" | "dark" | "snow" | "storm";
  className?: string;
}> = ({ size = "medium", color = "light", className = "" }) => {
  const sizeClasses = {
    small: "w-16 h-10",
    medium: "w-24 h-14",
    large: "w-36 h-20",
  };

  const colorClasses = {
    light: "bg-white/80",
    dark: "bg-gray-500/80",
    snow: "bg-gray-200/90",
    storm: "bg-gray-700/90",
  };

  return (
    <div className={`${sizeClasses[size]} relative ${className}`}>
      <div
        className={`absolute bottom-0 left-[10%] w-[40%] h-[70%] rounded-full ${colorClasses[color]}`}
      />
      <div
        className={`absolute bottom-0 left-[25%] w-[50%] h-full rounded-full ${colorClasses[color]}`}
      />
      <div
        className={`absolute bottom-0 right-[10%] w-[45%] h-[60%] rounded-full ${colorClasses[color]}`}
      />
    </div>
  );
};

// Main Weather Animation Component
export const WeatherAnimation: React.FC<WeatherAnimationProps> = ({
  weatherMain,
  icon,
  sunrise,
  sunset,
  localTime,
  className = "",
}) => {
  // Determine if it's night based on sunrise/sunset times
  const isNight = useMemo(
    () => isNightTime(sunrise, sunset, localTime, icon),
    [sunrise, sunset, localTime, icon],
  );

  const weatherType = useMemo(
    () => getWeatherType(weatherMain, isNight, icon),
    [weatherMain, isNight, icon],
  );

  const renderAnimation = () => {
    switch (weatherType) {
      case "sunny":
        return <SunnyAnimation />;
      case "clear-night":
        return <ClearNightAnimation />;
      case "cloudy":
        return <CloudyAnimation />;
      case "cloudy-night":
        return <CloudyAnimation isNight />;
      case "rain":
        return <RainAnimation isNight={isNight} />;
      case "snow":
        return <SnowAnimation isNight={isNight} />;
      case "thunderstorm":
        return <ThunderstormAnimation />;
      case "fog":
        return <FogAnimation isNight={isNight} />;
      case "windy":
        return <WindyAnimation isNight={isNight} />;
      default:
        return isNight ? <ClearNightAnimation /> : <SunnyAnimation />;
    }
  };

  return (
    <div className={`absolute inset-0 ${className}`}>{renderAnimation()}</div>
  );
};

export default WeatherAnimation;
