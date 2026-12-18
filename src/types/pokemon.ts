export type HabitatId = 'meadow' | 'beach' | 'forest' | 'mountain' | 'starlight';

export type BallType = 'pokeball' | 'greatball' | 'ultraball' | 'masterball';

export type BerryType = 'razz' | 'nanab' | 'pinap';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface EvolutionTarget {
  id: number;
  candyCost: number;
}

export interface PokemonSpecies {
  id: number;
  nameZh: string;
  nameEn: string;
  genusZh: string;
  flavorTextZh: string;
  types: string[];
  captureRate: number;
  baseStats: {
    hp: number;
    atk: number;
    def: number;
    spd: number;
  };
  height: number;
  weight: number;
  isLegendary: boolean;
  rarity: Rarity;
  familyId: number;
  evolvesTo: EvolutionTarget[];
  habitats: HabitatId[];
}

export interface CaughtPokemon {
  uid: string;
  speciesId: number;
  nickname?: string;
  isShiny: boolean;
  cp: number;
  caughtAt: number;
  caughtWith: BallType;
  habitat: HabitatId;
  favorite: boolean;
}

export interface PokedexEntry {
  seen: number;
  caught: number;
  shinyCaught: number;
  firstCaughtAt?: number;
}

export interface WildSpawn {
  uid: string;
  speciesId: number;
  isShiny: boolean;
  cp: number;
  lng: number;
  lat: number;
  xPct: number;
  yPct: number;
  spawnedAt: number;
}

export interface StreetPokestop {
  id: string;
  name: string;
  lng: number;
  lat: number;
  habitatId: HabitatId;
}

export interface Inventory {
  balls: Record<BallType, number>;
  berries: Record<BerryType, number>;
}

export interface GameSettings {
  sfxEnabled: boolean;
  bgmEnabled: boolean;
}

export interface GameState {
  version: 1;
  onboarded: boolean;
  trainerName: string;
  xp: number;
  stardust: number;
  inventory: Inventory;
  pokedex: Record<number, PokedexEntry>;
  caughtList: CaughtPokemon[];
  candies: Record<number, number>;
  buddyUid: string | null;
  buddyAffection: number;
  buddyLastGiftAt: number;
  currentHabitat: HabitatId;
  pokestopCooldowns: Record<HabitatId, number>;
  pokestopSpins: number;
  settings: GameSettings;
  stats: {
    totalCaught: number;
    totalThrows: number;
    niceThrows: number;
    greatThrows: number;
    excellentThrows: number;
    curveThrows: number;
    shinyCaught: number;
    evolvedCount: number;
  };
}
