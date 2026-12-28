/** Mountains to start from, and a well-known walk at each. */
import { LAYERS, SAMPLES, type Skyline, type Spot } from "./skyline.ts";

export interface FamousTrail extends Spot {
  mountain: string;
  where: string;
  trail: string;
  id: string;
}

/** In the same order as the ridges in public/skylines.bin. */
export const FAMOUS: FamousTrail[] = [
  {
    mountain: "Half Dome",
    where: "California",
    trail: "Half Dome Trail",
    id: "r16315186",
    latitude: 37.7461,
    longitude: -119.5332,
  },
  {
    mountain: "Matterhorn",
    where: "Switzerland",
    trail: "Matterhorn Trail",
    id: "r19448726",
    latitude: 45.9766,
    longitude: 7.6586,
  },
  {
    mountain: "Mount Fuji",
    where: "Japan",
    trail: "Yoshida route",
    id: "r19354640",
    latitude: 35.3606,
    longitude: 138.7274,
  },
  {
    mountain: "Mont Blanc",
    where: "The Alps",
    trail: "Tour du Mont Blanc",
    id: "r124456",
    latitude: 45.8326,
    longitude: 6.8652,
  },
  {
    mountain: "Grand Teton",
    where: "Wyoming",
    trail: "Teton Crest Trail",
    id: "r3895101",
    latitude: 43.7412,
    longitude: -110.8024,
  },
  {
    mountain: "Fitz Roy",
    where: "Patagonia",
    trail: "Laguna de los Tres",
    id: "r4485261",
    latitude: -49.2713,
    longitude: -73.0431,
  },
  {
    mountain: "Aoraki / Mount Cook",
    where: "New Zealand",
    trail: "Hooker Valley Track",
    id: "r6204716",
    latitude: -43.595,
    longitude: 170.1418,
  },
  {
    mountain: "Table Mountain",
    where: "South Africa",
    trail: "Platteklip Gorge",
    id: "r2934380",
    latitude: -33.9628,
    longitude: 18.4098,
  },
];

export async function loadSkylines(signal?: AbortSignal): Promise<Skyline[]> {
  const response = await fetch("/skylines.bin", { signal });
  if (!response.ok) throw new Error(`Skylines ${response.status}`);
  const all = new Uint16Array(await response.arrayBuffer());
  const size = SAMPLES * LAYERS;
  return FAMOUS.map((_, i) => all.subarray(i * size, (i + 1) * size));
}
