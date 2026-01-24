"use client";

import { useState } from "react";
import { favouriteService, FavouriteLocation } from "@/lib/favouriteService";

interface FavouriteButtonProps {
  token: string;
  city: string;
  countryCode: string;
  isFavourite: boolean;
  onFavouriteChange: (isFavourite: boolean) => void;
}

export default function FavouriteButton({
  token,
  city,
  countryCode,
  isFavourite,
  onFavouriteChange,
}: FavouriteButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleToggle = async () => {
    setLoading(true);
    try {
      if (isFavourite) {
        await favouriteService.deleteFavouriteByCity(token, city, countryCode);
        onFavouriteChange(false);
      } else {
        await favouriteService.addFavourite(token, {
          city,
          countryCode,
          displayName: `${city}, ${countryCode}`,
        });
        onFavouriteChange(true);
      }
    } catch (error) {
      console.error("Failed to toggle favourite:", error);
      // Could add toast notification here
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handleToggle}
      disabled={loading}
      className={`p-2 rounded-full transition-all ${
        loading ? "opacity-50 cursor-not-allowed" : "hover:scale-110"
      } ${
        isFavourite
          ? "text-yellow-400 hover:text-yellow-500"
          : "text-white/60 hover:text-white"
      }`}
      title={isFavourite ? "Remove from favourites" : "Add to favourites"}
    >
      <svg
        className="w-8 h-8"
        fill={isFavourite ? "currentColor" : "none"}
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
        />
      </svg>
    </button>
  );
}
