import { SHINY_BASE_RATE } from '../data/constants';
import type { HabitatId, PokemonSpecies, StreetPokestop, WildSpawn } from '../types/pokemon';
import { calculateCp } from './gameMath';

// Default start location: Shanghai People's Square / Nanjing Rd area (pleasant dense street grid)
export const DEFAULT_CENTER: [number, number] = [121.4737, 31.2304];

export const INTERACT_RADIUS_METERS = 65;

const EARTH_RADIUS = 6378137;
const EE = 0.00669342162296594323;

function outOfChina(lng: number, lat: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

/**
 * Convert raw browser GPS (WGS-84) to China GCJ-02 so markers match Gaode street tiles.
 */
export function wgs84ToGcj02(lng: number, lat: number): [number, number] {
  if (outOfChina(lng, lat)) return [lng, lat];
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = (lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((EARTH_RADIUS * (1 - EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((EARTH_RADIUS / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return [lng + dLng, lat + dLat];
}

export function haversineDistanceMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function offsetLngLat(
  center: [number, number],
  eastMeters: number,
  northMeters: number
): [number, number] {
  const latRad = (center[1] * Math.PI) / 180;
  const dLat = (northMeters / EARTH_RADIUS) * (180 / Math.PI);
  const dLng = (eastMeters / (EARTH_RADIUS * Math.cos(latRad))) * (180 / Math.PI);
  return [center[0] + dLng, center[1] + dLat];
}

export function generateStreetSpawns(
  allSpecies: PokemonSpecies[],
  center: [number, number],
  trainerLevel: number,
  count = 7
): WildSpawn[] {
  const rarityWeight: Record<string, number> = {
    common: 44,
    uncommon: 28,
    rare: 17,
    epic: 8.5,
    legendary: 2.5,
  };

  let totalWeight = 0;
  const weighted = allSpecies.map((s) => {
    const w = rarityWeight[s.rarity] ?? 15;
    totalWeight += w;
    return { species: s, cumWeight: totalWeight };
  });

  const pickOne = (): PokemonSpecies => {
    const r = Math.random() * totalWeight;
    for (const item of weighted) {
      if (r <= item.cumWeight) return item.species;
    }
    return allSpecies[0];
  };

  const now = Date.now();
  const spawns: WildSpawn[] = [];

  for (let i = 0; i < count; i++) {
    const species = pickOne();
    // Place at least 2 nearby (22m-45m) so players can immediately tap & catch, others 55m-150m down the block
    const dist = i < 2 ? 22 + Math.random() * 23 : 52 + Math.random() * 98;
    const angle = ((Math.PI * 2 * i) / count) + (Math.random() - 0.5) * 0.6;
    const [lng, lat] = offsetLngLat(center, Math.cos(angle) * dist, Math.sin(angle) * dist);

    spawns.push({
      uid: `spawn_${now}_${i}_${Math.random().toString(36).slice(2, 7)}`,
      speciesId: species.id,
      isShiny: Math.random() < SHINY_BASE_RATE,
      cp: calculateCp(species, trainerLevel),
      lng,
      lat,
      xPct: 50,
      yPct: 50,
      spawnedAt: now,
    });
  }

  return spawns;
}

const STREET_POKESTOP_NAMES: Array<{ name: string; habitatId: HabitatId }> = [
  { name: '街角咖啡屋补给站', habitatId: 'meadow' },
  { name: '喷泉广场钟楼补给站', habitatId: 'beach' },
  { name: '林荫大道雕塑补给站', habitatId: 'forest' },
  { name: '街心口袋公园补给站', habitatId: 'mountain' },
  { name: '星光地铁口地标站', habitatId: 'starlight' },
];

export function generateStreetPokestops(center: [number, number], count = 3): StreetPokestop[] {
  const shuffled = STREET_POKESTOP_NAMES.slice().sort(() => Math.random() - 0.5);
  const stops: StreetPokestop[] = [];

  for (let i = 0; i < count; i++) {
    // First PokéStop nearby (~32m) so user can spin right away, others 70m-145m away
    const dist = i === 0 ? 32 : 72 + Math.random() * 72;
    const angle = ((Math.PI * 2 * i) / count) + 0.55;
    const [lng, lat] = offsetLngLat(center, Math.cos(angle) * dist, Math.sin(angle) * dist);
    const info = shuffled[i % shuffled.length];
    stops.push({
      id: `stop_${i}_${info.habitatId}`,
      name: info.name,
      lng,
      lat,
      habitatId: info.habitatId,
    });
  }

  return stops;
}
