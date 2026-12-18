import { BALL_CONFIGS, BERRY_CONFIGS, RARITY_LABELS } from '../data/constants';
import type { BallType, BerryType, PokemonSpecies } from '../types/pokemon';

export function calculateCp(species: PokemonSpecies, trainerLevel: number): number {
  const { hp, atk, def, spd } = species.baseStats;
  const statSum = atk * 1.15 + def * 0.9 + hp * 0.95 + spd * 0.6;
  const levelScale = 0.65 + Math.min(trainerLevel, 30) * 0.045;
  const ivFactor = 0.85 + Math.random() * 0.3;
  return Math.max(10, Math.round(statSum * levelScale * ivFactor));
}

export function getXpForLevel(level: number): number {
  return 200 + (level - 1) * 150;
}

export function getLevelFromXp(totalXp: number): { level: number; currentLevelXp: number; nextLevelXp: number } {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= getXpForLevel(level) && level < 50) {
    remaining -= getXpForLevel(level);
    level++;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: getXpForLevel(level),
  };
}

export type ThrowQuality = 'normal' | 'nice' | 'great' | 'excellent';

/**
 * Friendly catch rate formula:
 * - Scales PokeAPI captureRate (3..255) into a relaxed, rewarding range (0.28..0.88 base)
 * - Ball multiplier, Razz Berry (+50%), Throw Quality, and Curveball stack up to 0.98 (or 1.0 for Master Ball)
 */
export function computeCatchProbability(params: {
  species: PokemonSpecies;
  ball: BallType;
  activeBerry: BerryType | null;
  quality: ThrowQuality;
  isCurve: boolean;
}): number {
  const { species, ball, activeBerry, quality, isCurve } = params;
  if (ball === 'masterball') return 1;

  // Map PokeAPI captureRate (3..255) -> generous baseline (0.26 .. 0.86)
  const normalized = Math.pow(Math.max(3, Math.min(255, species.captureRate)) / 255, 0.45);
  const baseRate = 0.24 + normalized * 0.62;

  const ballMult = BALL_CONFIGS[ball].multiplier;
  const berryMult = activeBerry === 'razz' ? 1.45 : 1.0;
  const qualityMult =
    quality === 'excellent'
      ? 1.55
      : quality === 'great'
        ? 1.32
        : quality === 'nice'
          ? 1.15
          : 1.0;
  const curveMult = isCurve ? 1.18 : 1.0;

  const prob = 1 - Math.pow(1 - Math.min(0.95, baseRate), ballMult * berryMult * qualityMult * curveMult);
  return Math.max(0.2, Math.min(0.98, prob));
}

export function getRingColor(probability: number): string {
  if (probability >= 0.72) return '#22C55E'; // Green - Easy
  if (probability >= 0.5) return '#84CC16';  // Lime
  if (probability >= 0.35) return '#F59E0B'; // Amber
  return '#EF4444';                          // Red-Orange
}

export function computeFleeChance(species: PokemonSpecies): number {
  // Very friendly flee rate so Lulu rarely feels frustrated
  switch (species.rarity) {
    case 'common':
    case 'uncommon':
      return 0;
    case 'rare':
      return 0.03;
    case 'epic':
      return 0.05;
    case 'legendary':
      return 0.08;
  }
}

export function getRarityInfo(species: PokemonSpecies) {
  return RARITY_LABELS[species.rarity];
}

export function getBerryInfo(berry: BerryType) {
  return BERRY_CONFIGS[berry];
}
