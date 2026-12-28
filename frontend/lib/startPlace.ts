import { createStored } from "./session";
import { type Place, searchPlaces } from "./weather";

/** The place on screen, remembered between visits. */
export const currentPlace = createStored<Place>("weathercast.place");

const LONDON: Place = {
  name: "London",
  region: "England",
  countryCode: "GB",
  latitude: 51.5085,
  longitude: -0.1257,
};

async function fromIpAddress(): Promise<Place> {
  const response = await fetch("https://ipapi.co/json/", {
    signal: AbortSignal.timeout(4000),
  });
  const data = await response.json();
  if (!data.city || typeof data.latitude !== "number")
    throw new Error("No location for this address");
  return {
    name: data.city,
    region: data.region,
    countryCode: data.country_code ?? "",
    latitude: data.latitude,
    longitude: data.longitude,
  };
}

/** "America/Vancouver" is a decent guess at Vancouver, and needs no lookup service. */
async function fromTimeZone(): Promise<Place> {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const city = zone.split("/").pop()?.replaceAll("_", " ") ?? "";
  const matches = zone.includes("/") ? await searchPlaces(city) : [];
  if (!matches[0]) throw new Error("No city for this time zone");
  return matches[0];
}

/** Best guess at where a first-time visitor is, without a permission prompt. */
export const guessPlace = (): Promise<Place> =>
  fromIpAddress()
    .catch(fromTimeZone)
    .catch(() => LONDON);

/** Exact position, which makes the browser ask for permission. */
export async function locate(): Promise<Place> {
  const { coords } = await new Promise<GeolocationPosition>(
    (resolve, reject) => {
      if (!navigator.geolocation) reject(new Error("Unsupported"));
      else
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 10_000,
        });
    },
  );
  const { latitude, longitude } = coords;
  const name = await fetch(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
  )
    .then((response) => response.json())
    .catch(() => ({}));
  return {
    name: name.city || name.locality || "Your location",
    region: name.principalSubdivision || undefined,
    countryCode: name.countryCode ?? "",
    latitude,
    longitude,
  };
}
