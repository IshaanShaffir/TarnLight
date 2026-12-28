import axios, { isAxiosError } from "axios";
import { type Session, session, type User } from "./session";
import type { Preferences } from "./units";
import { type Place, searchPlaces } from "./weather";

const baseURL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api";
const api = axios.create({ baseURL });

/** The free server sleeps when nobody visits. Any request starts it, and nothing waits for this one. */
export const wakeServer = () => {
  fetch(`${baseURL}/health`).catch(() => {});
};

api.interceptors.request.use((config) => {
  const token = session.get()?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// An expired or revoked token drops you back to guest mode. Sign-in failures are
// also 401s, but those carry no session, so their message reaches the form.
api.interceptors.response.use(undefined, (error) => {
  if (isAxiosError(error) && error.response?.status === 401) session.set(null);
  return Promise.reject(error);
});

export function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response)
      return "Can't reach the server. It may be waking up, so try again in a minute.";
    const message = error.response.data?.message;
    if (typeof message === "string") return message;
  }
  return "Something went wrong. Try again in a moment.";
}

export function fieldErrors(error: unknown): Record<string, string> {
  return (isAxiosError(error) && error.response?.data?.errors) || {};
}

// --- Account ---

type AuthResponse = User & { token: string };

const toSession = ({ token, id, username, email }: AuthResponse): Session => ({
  token,
  user: { id, username, email },
});

export async function signIn(usernameOrEmail: string, password: string) {
  const { data } = await api.post<AuthResponse>("/auth/login", {
    usernameOrEmail,
    password,
  });
  session.set(toSession(data));
}

export async function register(
  form: { username: string; email: string; password: string },
  preferences: Preferences,
) {
  const { data } = await api.post<AuthResponse>("/auth/register", form);
  // Carry over the units picked as a guest, before anything loads the account's own.
  // Not worth failing sign-up over.
  await api
    .put("/dashboard/preferences", preferences, {
      headers: { Authorization: `Bearer ${data.token}` },
    })
    .catch(() => {});
  session.set(toSession(data));
}

export interface Profile extends User {
  avatarUrl: string | null;
  createdAt: string;
}

export const getProfile = async () =>
  (await api.get<Profile>("/user/profile")).data;

export const saveAvatar = (avatarUrl: string) =>
  api.put("/user/profile", { avatarUrl });

export async function rename(username: string) {
  const { data } = await api.put<User & { token: string | null }>(
    "/user/profile",
    { username },
  );
  const current = session.get();
  if (current) {
    session.set({
      token: data.token ?? current.token,
      user: { ...current.user, username: data.username },
    });
  }
}

/** Signs out every other device, and gives this one a new token. */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
) {
  const { data } = await api.post<{ token?: string }>("/user/change-password", {
    currentPassword,
    newPassword,
  });
  const current = session.get();
  if (current && data.token) session.set({ ...current, token: data.token });
}

export const signOutEverywhere = () => api.post("/user/logout-all");

export const deleteAccount = (password: string) =>
  api.delete("/user/account", { data: { password } });

// --- Preferences ---

export const getPreferences = async () =>
  (await api.get<Preferences>("/dashboard/preferences")).data;

export const savePreferences = async (preferences: Partial<Preferences>) =>
  (await api.put<Preferences>("/dashboard/preferences", preferences)).data;

// --- Saved and shared places ---

interface LocationDto {
  id: number;
  city: string;
  countryCode: string | null;
  displayName: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface SavedPlace extends Place {
  id: number;
}

export interface SharedPlace extends SavedPlace {
  shareId: number;
  owner: string;
}

export interface Share {
  id: number;
  sharedWithUsername: string;
}

/** Places saved by older versions have no coordinates, so look them up by name. */
async function withCoordinates(dto: LocationDto): Promise<SavedPlace | null> {
  const place = {
    id: dto.id,
    name: dto.city,
    countryCode: dto.countryCode ?? "",
  };
  if (dto.latitude !== null && dto.longitude !== null)
    return { ...place, latitude: dto.latitude, longitude: dto.longitude };
  const [match] = await searchPlaces(
    dto.city,
    undefined,
    dto.countryCode ?? undefined,
  );
  if (!match) return null;
  return { ...place, latitude: match.latitude, longitude: match.longitude };
}

export async function getSavedPlaces(): Promise<SavedPlace[]> {
  const { data } = await api.get<LocationDto[]>("/favourites");
  const places = await Promise.all(
    data.map(async (dto) => {
      const place = await withCoordinates(dto);
      if (place && dto.latitude === null) {
        api
          .put(`/favourites/${dto.id}`, {
            latitude: place.latitude,
            longitude: place.longitude,
          })
          .catch(() => {});
      }
      return place;
    }),
  );
  return places.filter((place) => place !== null);
}

export const savePlace = (place: Place) =>
  api.post("/favourites", {
    city: place.name,
    countryCode: place.countryCode || null,
    displayName: [place.name, place.region].filter(Boolean).join(", "),
    latitude: place.latitude,
    longitude: place.longitude,
  });

export const removePlace = (id: number) => api.delete(`/favourites/${id}`);

export async function getSharedPlaces(): Promise<SharedPlace[]> {
  const { data } = await api.get<
    { id: number; ownerUsername: string; location: LocationDto }[]
  >("/sharing/shared-with-me");
  const places = await Promise.all(
    data.map(async (share) => {
      const place = await withCoordinates(share.location);
      return (
        place && { ...place, shareId: share.id, owner: share.ownerUsername }
      );
    }),
  );
  return places.filter((place) => place !== null);
}

export const getShares = async (locationId: number) =>
  (await api.get<Share[]>(`/sharing/location/${locationId}`)).data;

export const sharePlace = (locationId: number, shareWithUsername: string) =>
  api.post("/sharing", { locationId, shareWithUsername });

export const revokeShare = (shareId: number) =>
  api.delete(`/sharing/${shareId}`);
