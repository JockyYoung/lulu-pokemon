import rawList from './pokemonGen1.json';
import spriteConfig from './spriteConfig.json';
import type { PokemonSpecies } from '../types/pokemon';

export const POKEMON_LIST: PokemonSpecies[] = rawList as PokemonSpecies[];

export const POKEMON_MAP: Map<number, PokemonSpecies> = new Map(
  POKEMON_LIST.map((p) => [p.id, p])
);

export function getPokemonById(id: number): PokemonSpecies {
  return POKEMON_MAP.get(id) ?? POKEMON_LIST[0];
}

export function getSpriteUrl(id: number, isShiny = false): string {
  const folder = isShiny ? 'shiny' : 'normal';
  const ext = spriteConfig.ext || 'webp';
  return `${import.meta.env.BASE_URL}sprites/${folder}/${id}.${ext}`;
}
