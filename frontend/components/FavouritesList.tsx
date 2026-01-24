"use client";

import { useState, useEffect } from "react";
import { favouriteService, FavouriteLocation } from "@/lib/favouriteService";

interface FavouritesListProps {
  token: string;
  currentCity?: string;
  onSelectCity: (city: string, countryCode: string) => void;
  refreshTrigger?: number; // increment to refresh the list
}

export default function FavouritesList({
  token,
  currentCity,
  onSelectCity,
  refreshTrigger,
}: FavouritesListProps) {
  const [favourites, setFavourites] = useState<FavouriteLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchFavourites = async () => {
    try {
      const data = await favouriteService.getFavourites(token);
      setFavourites(data);
      setError(null);
    } catch (err) {
      setError("Failed to load favourites");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFavourites();
  }, [token, refreshTrigger]);

  const handleDelete = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingId(id);
    try {
      await favouriteService.deleteFavourite(token, id);
      setFavourites((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      console.error("Failed to delete favourite:", err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-4">
        <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
          <svg
            className="w-5 h-5 text-yellow-400"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
          </svg>
          Favourite Locations
        </h3>
        <p className="text-gray-500 text-sm">Loading...</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
        <svg
          className="w-5 h-5 text-yellow-400"
          fill="currentColor"
          viewBox="0 0 24 24"
        >
          <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
        </svg>
        Favourite Locations
      </h3>

      {error && <p className="text-red-500 text-sm mb-2">{error}</p>}

      {favourites.length === 0 ? (
        <p className="text-gray-500 text-sm">
          No favourites yet. Click the star icon on a city to add it!
        </p>
      ) : (
        <div className="space-y-2">
          {favourites.map((fav) => (
            <div
              key={fav.id}
              className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
                currentCity?.toLowerCase() === fav.city.toLowerCase()
                  ? "bg-blue-100 border border-blue-300"
                  : "hover:bg-gray-100 border border-transparent"
              }`}
              onClick={() => onSelectCity(fav.city, fav.countryCode)}
            >
              <div className="flex items-center gap-2">
                <svg
                  className="w-4 h-4 text-yellow-400"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                </svg>
                <span className="text-gray-800 font-medium">
                  {fav.displayName || `${fav.city}, ${fav.countryCode}`}
                </span>
              </div>
              <button
                onClick={(e) => handleDelete(fav.id, e)}
                disabled={deletingId === fav.id}
                className={`p-1 rounded-full text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors ${
                  deletingId === fav.id ? "opacity-50" : ""
                }`}
                title="Remove from favourites"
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
      )}

      <p className="text-gray-400 text-xs mt-3">
        {favourites.length}/10 favourites
      </p>
    </div>
  );
}
