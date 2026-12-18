import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { BALL_ORDER, POKESTOP_COOLDOWN_MS } from '../data/constants';
import { getPokemonById } from '../data/pokemonData';
import type {
  BallType,
  BerryType,
  CaughtPokemon,
  GameState,
  HabitatId,
} from '../types/pokemon';
import { calculateCp, getLevelFromXp, type ThrowQuality } from '../utils/gameMath';

const SAVE_KEY = 'lulu_pokemon_save_v1';

export function createInitialGameState(): GameState {
  return {
    version: 1,
    onboarded: false,
    trainerName: 'Lulu',
    xp: 0,
    stardust: 500,
    inventory: {
      balls: {
        pokeball: 30,
        greatball: 8,
        ultraball: 3,
        masterball: 1,
      },
      berries: {
        razz: 10,
        nanab: 6,
        pinap: 6,
      },
    },
    pokedex: {},
    caughtList: [],
    candies: {},
    buddyUid: null,
    buddyAffection: 0,
    buddyLastGiftAt: 0,
    currentHabitat: 'meadow',
    pokestopCooldowns: {
      meadow: 0,
      beach: 0,
      forest: 0,
      mountain: 0,
      starlight: 0,
    },
    pokestopSpins: 0,
    settings: {
      sfxEnabled: true,
      bgmEnabled: false,
    },
    stats: {
      totalCaught: 0,
      totalThrows: 0,
      niceThrows: 0,
      greatThrows: 0,
      excellentThrows: 0,
      curveThrows: 0,
      shinyCaught: 0,
      evolvedCount: 0,
    },
  };
}

function validateAndMigrateSave(raw: unknown): GameState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<GameState>;
  if (obj.version !== 1 || typeof obj.onboarded !== 'boolean') return null;
  if (!obj.inventory?.balls || !obj.inventory?.berries || !Array.isArray(obj.caughtList)) {
    return null;
  }

  const defaults = createInitialGameState();
  return {
    ...defaults,
    ...obj,
    inventory: {
      balls: { ...defaults.inventory.balls, ...obj.inventory.balls },
      berries: { ...defaults.inventory.berries, ...obj.inventory.berries },
    },
    pokestopCooldowns: {
      ...defaults.pokestopCooldowns,
      ...(obj.pokestopCooldowns || {}),
    },
    settings: {
      ...defaults.settings,
      ...(obj.settings || {}),
    },
    stats: {
      ...defaults.stats,
      ...(obj.stats || {}),
    },
  };
}

function loadSavedState(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialGameState();
    const parsed = JSON.parse(raw);
    return validateAndMigrateSave(parsed) ?? createInitialGameState();
  } catch {
    return createInitialGameState();
  }
}

export interface CatchRecordInput {
  speciesId: number;
  isShiny: boolean;
  cp: number;
  ball: BallType;
  habitat: HabitatId;
  quality: ThrowQuality;
  isCurve: boolean;
  usedPinap: boolean;
}

export interface CatchRewardSummary {
  caught: CaughtPokemon;
  isNewPokedex: boolean;
  xpEarned: number;
  candiesEarned: number;
  stardustEarned: number;
}

interface GameContextValue {
  state: GameState;
  levelInfo: ReturnType<typeof getLevelFromXp>;
  buddyPokemon: CaughtPokemon | null;
  completeOnboarding: (starterId: number) => void;
  setHabitat: (habitat: HabitatId) => void;
  markSeen: (speciesId: number) => void;
  consumeBall: (ball: BallType) => boolean;
  consumeBerry: (berry: BerryType) => boolean;
  recordThrowStat: (quality: ThrowQuality, isCurve: boolean) => void;
  recordCatch: (input: CatchRecordInput) => CatchRewardSummary;
  claimPokestopRewards: (
    habitat: HabitatId,
    drops: Array<{ kind: 'ball' | 'berry'; id: BallType | BerryType; amount: number }>
  ) => void;
  toggleFavorite: (uid: string) => void;
  setBuddy: (uid: string) => void;
  petBuddy: () => { gift?: string };
  transferPokemon: (uid: string) => boolean;
  evolvePokemon: (uid: string, targetSpeciesId: number, candyCost: number) => CaughtPokemon | null;
  renamePokemon: (uid: string, nickname: string) => void;
  setTrainerName: (name: string) => void;
  setAudioSettings: (sfx: boolean, bgm: boolean) => void;
  exportSaveCode: () => string;
  importSaveCode: (code: string) => { ok: boolean; error?: string };
  resetSave: () => void;
  getBestAvailableBall: (preferred?: BallType) => BallType | null;
}

const GameContext = createContext<GameContextValue | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<GameState>(() => loadSavedState());

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    soundEngine.setSettings(state.settings.sfxEnabled, state.settings.bgmEnabled);
  }, [state.settings.sfxEnabled, state.settings.bgmEnabled]);

  const levelInfo = getLevelFromXp(state.xp);
  const buddyPokemon =
    state.caughtList.find((p) => p.uid === state.buddyUid) ?? state.caughtList[0] ?? null;

  const completeOnboarding = useCallback((starterId: number) => {
    const species = getPokemonById(starterId);
    const now = Date.now();
    const uid = `caught_${now}_starter`;
    const starter: CaughtPokemon = {
      uid,
      speciesId: species.id,
      isShiny: false,
      cp: Math.max(120, calculateCp(species, 1)),
      caughtAt: now,
      caughtWith: 'pokeball',
      habitat: 'meadow',
      favorite: true,
    };

    setState((prev) => ({
      ...prev,
      onboarded: true,
      xp: prev.xp + 150,
      caughtList: [starter, ...prev.caughtList],
      buddyUid: uid,
      candies: {
        ...prev.candies,
        [species.familyId]: (prev.candies[species.familyId] ?? 0) + 12,
      },
      pokedex: {
        ...prev.pokedex,
        [species.id]: {
          seen: 1,
          caught: 1,
          shinyCaught: 0,
          firstCaughtAt: now,
        },
      },
      stats: {
        ...prev.stats,
        totalCaught: prev.stats.totalCaught + 1,
      },
    }));
  }, []);

  const setHabitat = useCallback((habitat: HabitatId) => {
    setState((prev) => ({ ...prev, currentHabitat: habitat }));
  }, []);

  const markSeen = useCallback((speciesId: number) => {
    setState((prev) => {
      const existing = prev.pokedex[speciesId] ?? { seen: 0, caught: 0, shinyCaught: 0 };
      return {
        ...prev,
        pokedex: {
          ...prev.pokedex,
          [speciesId]: { ...existing, seen: existing.seen + 1 },
        },
      };
    });
  }, []);

  const consumeBall = useCallback((ball: BallType) => {
    let success = false;
    setState((prev) => {
      if ((prev.inventory.balls[ball] ?? 0) <= 0) return prev;
      success = true;
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          balls: {
            ...prev.inventory.balls,
            [ball]: prev.inventory.balls[ball] - 1,
          },
        },
      };
    });
    return success;
  }, []);

  const consumeBerry = useCallback((berry: BerryType) => {
    let success = false;
    setState((prev) => {
      if ((prev.inventory.berries[berry] ?? 0) <= 0) return prev;
      success = true;
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          berries: {
            ...prev.inventory.berries,
            [berry]: prev.inventory.berries[berry] - 1,
          },
        },
      };
    });
    return success;
  }, []);

  const recordThrowStat = useCallback((quality: ThrowQuality, isCurve: boolean) => {
    setState((prev) => ({
      ...prev,
      stats: {
        ...prev.stats,
        totalThrows: prev.stats.totalThrows + 1,
        niceThrows: prev.stats.niceThrows + (quality === 'nice' ? 1 : 0),
        greatThrows: prev.stats.greatThrows + (quality === 'great' ? 1 : 0),
        excellentThrows: prev.stats.excellentThrows + (quality === 'excellent' ? 1 : 0),
        curveThrows: prev.stats.curveThrows + (isCurve ? 1 : 0),
      },
    }));
  }, []);

  const recordCatch = useCallback((input: CatchRecordInput): CatchRewardSummary => {
    const species = getPokemonById(input.speciesId);
    const now = Date.now();
    const uid = `caught_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const caught: CaughtPokemon = {
      uid,
      speciesId: input.speciesId,
      isShiny: input.isShiny,
      cp: input.cp,
      caughtAt: now,
      caughtWith: input.ball,
      habitat: input.habitat,
      favorite: input.isShiny || species.isLegendary,
    };

    const existingEntry = state.pokedex[input.speciesId];
    const isNewPokedex = !existingEntry || existingEntry.caught === 0;

    const qualityXp =
      input.quality === 'excellent'
        ? 100
        : input.quality === 'great'
          ? 50
          : input.quality === 'nice'
            ? 20
            : 0;
    const xpEarned = 100 + (isNewPokedex ? 250 : 0) + qualityXp + (input.isCurve ? 20 : 0);
    const baseCandy = species.rarity === 'legendary' ? 6 : 3;
    const candiesEarned = baseCandy * (input.usedPinap ? 2 : 1);
    const stardustEarned = 100 + (species.rarity === 'rare' || species.rarity === 'epic' ? 50 : 0);

    setState((prev) => {
      const entry = prev.pokedex[input.speciesId] ?? { seen: 1, caught: 0, shinyCaught: 0 };
      const nextIsNew = entry.caught === 0;
      const nextXp =
        100 + (nextIsNew ? 250 : 0) + qualityXp + (input.isCurve ? 20 : 0);
      return {
        ...prev,
        xp: prev.xp + nextXp,
        stardust: prev.stardust + stardustEarned,
        caughtList: [caught, ...prev.caughtList],
        buddyUid: prev.buddyUid ?? uid,
        candies: {
          ...prev.candies,
          [species.familyId]: (prev.candies[species.familyId] ?? 0) + candiesEarned,
        },
        pokedex: {
          ...prev.pokedex,
          [input.speciesId]: {
            seen: Math.max(entry.seen, 1),
            caught: entry.caught + 1,
            shinyCaught: entry.shinyCaught + (input.isShiny ? 1 : 0),
            firstCaughtAt: entry.firstCaughtAt ?? now,
          },
        },
        stats: {
          ...prev.stats,
          totalCaught: prev.stats.totalCaught + 1,
          shinyCaught: prev.stats.shinyCaught + (input.isShiny ? 1 : 0),
        },
      };
    });

    return {
      caught,
      isNewPokedex,
      xpEarned,
      candiesEarned,
      stardustEarned,
    };
  }, [state.pokedex]);

  const claimPokestopRewards = useCallback(
    (
      habitat: HabitatId,
      drops: Array<{ kind: 'ball' | 'berry'; id: BallType | BerryType; amount: number }>
    ) => {
      const now = Date.now();
      setState((prev) => {
        const nextBalls = { ...prev.inventory.balls };
        const nextBerries = { ...prev.inventory.berries };
        for (const drop of drops) {
          if (drop.kind === 'ball') {
            const b = drop.id as BallType;
            nextBalls[b] = (nextBalls[b] ?? 0) + drop.amount;
          } else {
            const br = drop.id as BerryType;
            nextBerries[br] = (nextBerries[br] ?? 0) + drop.amount;
          }
        }
        return {
          ...prev,
          xp: prev.xp + 50,
          pokestopSpins: prev.pokestopSpins + 1,
          pokestopCooldowns: {
            ...prev.pokestopCooldowns,
            [habitat]: now + POKESTOP_COOLDOWN_MS,
          },
          inventory: {
            balls: nextBalls,
            berries: nextBerries,
          },
        };
      });
    },
    []
  );

  const toggleFavorite = useCallback((uid: string) => {
    setState((prev) => ({
      ...prev,
      caughtList: prev.caughtList.map((p) =>
        p.uid === uid ? { ...p, favorite: !p.favorite } : p
      ),
    }));
  }, []);

  const setBuddy = useCallback((uid: string) => {
    setState((prev) => ({
      ...prev,
      buddyUid: uid,
    }));
  }, []);

  const petBuddy = useCallback((): { gift?: string } => {
    const now = Date.now();
    let giftMsg: string | undefined;
    const canGift = now - state.buddyLastGiftAt > 45_000 && Math.random() < 0.28;

    setState((prev) => {
      const activeBuddy =
        prev.caughtList.find((p) => p.uid === prev.buddyUid) ?? prev.caughtList[0];
      if (!activeBuddy) return prev;

      const sp = getPokemonById(activeBuddy.speciesId);
      const nextAffection = prev.buddyAffection + 1;
      const nextBalls = { ...prev.inventory.balls };
      const nextCandies = { ...prev.candies };
      let nextGiftAt = prev.buddyLastGiftAt;

      if (canGift) {
        nextGiftAt = now;
        if (Math.random() < 0.55) {
          nextBalls.pokeball += 3;
          giftMsg = `${sp.nameZh} 开心极了，捡到了 3 个精灵球送给你！`;
        } else {
          nextCandies[sp.familyId] = (nextCandies[sp.familyId] ?? 0) + 2;
          giftMsg = `${sp.nameZh} 送给你 2 颗专属糖果！`;
        }
      }

      return {
        ...prev,
        buddyAffection: nextAffection,
        buddyLastGiftAt: nextGiftAt,
        inventory: {
          ...prev.inventory,
          balls: nextBalls,
        },
        candies: nextCandies,
      };
    });

    return { gift: giftMsg };
  }, [state.buddyLastGiftAt]);

  const transferPokemon = useCallback((uid: string) => {
    let transferred = false;
    setState((prev) => {
      if (prev.caughtList.length <= 1) return prev;
      const target = prev.caughtList.find((p) => p.uid === uid);
      if (!target || target.favorite) return prev;

      transferred = true;
      const species = getPokemonById(target.speciesId);
      const remaining = prev.caughtList.filter((p) => p.uid !== uid);
      const nextBuddy = prev.buddyUid === uid ? remaining[0]?.uid ?? null : prev.buddyUid;

      return {
        ...prev,
        caughtList: remaining,
        buddyUid: nextBuddy,
        candies: {
          ...prev.candies,
          [species.familyId]: (prev.candies[species.familyId] ?? 0) + 1,
        },
      };
    });
    return transferred;
  }, []);

  const evolvePokemon = useCallback(
    (uid: string, targetSpeciesId: number, candyCost: number): CaughtPokemon | null => {
      let evolvedResult: CaughtPokemon | null = null;
      const now = Date.now();

      setState((prev) => {
        const target = prev.caughtList.find((p) => p.uid === uid);
        if (!target) return prev;

        const oldSpecies = getPokemonById(target.speciesId);
        const newSpecies = getPokemonById(targetSpeciesId);
        const availableCandy = prev.candies[oldSpecies.familyId] ?? 0;
        if (availableCandy < candyCost) return prev;

        const level = getLevelFromXp(prev.xp).level;
        const boostedCp = Math.max(
          Math.round(target.cp * 1.48),
          calculateCp(newSpecies, level)
        );

        const updated: CaughtPokemon = {
          ...target,
          speciesId: newSpecies.id,
          cp: boostedCp,
        };
        evolvedResult = updated;

        const oldEntry = prev.pokedex[newSpecies.id] ?? { seen: 0, caught: 0, shinyCaught: 0 };
        const isNewEntry = oldEntry.caught === 0;

        return {
          ...prev,
          xp: prev.xp + (isNewEntry ? 450 : 250),
          caughtList: prev.caughtList.map((p) => (p.uid === uid ? updated : p)),
          candies: {
            ...prev.candies,
            [oldSpecies.familyId]: availableCandy - candyCost,
          },
          pokedex: {
            ...prev.pokedex,
            [newSpecies.id]: {
              seen: oldEntry.seen + 1,
              caught: oldEntry.caught + 1,
              shinyCaught: oldEntry.shinyCaught + (target.isShiny ? 1 : 0),
              firstCaughtAt: oldEntry.firstCaughtAt ?? now,
            },
          },
          stats: {
            ...prev.stats,
            evolvedCount: prev.stats.evolvedCount + 1,
          },
        };
      });

      return evolvedResult;
    },
    []
  );

  const renamePokemon = useCallback((uid: string, nickname: string) => {
    const clean = nickname.trim().slice(0, 12);
    setState((prev) => ({
      ...prev,
      caughtList: prev.caughtList.map((p) =>
        p.uid === uid ? { ...p, nickname: clean || undefined } : p
      ),
    }));
  }, []);

  const setTrainerName = useCallback((name: string) => {
    const clean = name.trim().slice(0, 16) || 'Lulu';
    setState((prev) => ({ ...prev, trainerName: clean }));
  }, []);

  const setAudioSettings = useCallback((sfx: boolean, bgm: boolean) => {
    setState((prev) => ({
      ...prev,
      settings: { sfxEnabled: sfx, bgmEnabled: bgm },
    }));
  }, []);

  const exportSaveCode = useCallback(() => {
    const json = JSON.stringify(state);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }, [state]);

  const importSaveCode = useCallback((code: string): { ok: boolean; error?: string } => {
    try {
      const trimmed = code.trim();
      if (!trimmed) return { ok: false, error: '请先粘贴存档码' };
      const binary = atob(trimmed);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(json);
      const validated = validateAndMigrateSave(parsed);
      if (!validated) {
        return { ok: false, error: '存档码格式无效或不完整' };
      }
      setState(validated);
      return { ok: true };
    } catch {
      return { ok: false, error: '存档码解析失败，请检查是否复制完整' };
    }
  }, []);

  const resetSave = useCallback(() => {
    const fresh = createInitialGameState();
    setState(fresh);
  }, []);

  const getBestAvailableBall = useCallback(
    (preferred?: BallType): BallType | null => {
      if (preferred && (state.inventory.balls[preferred] ?? 0) > 0) {
        return preferred;
      }
      for (const b of BALL_ORDER) {
        if ((state.inventory.balls[b] ?? 0) > 0) return b;
      }
      return null;
    },
    [state.inventory.balls]
  );

  return (
    <GameContext.Provider
      value={{
        state,
        levelInfo,
        buddyPokemon,
        completeOnboarding,
        setHabitat,
        markSeen,
        consumeBall,
        consumeBerry,
        recordThrowStat,
        recordCatch,
        claimPokestopRewards,
        toggleFavorite,
        setBuddy,
        petBuddy,
        transferPokemon,
        evolvePokemon,
        renamePokemon,
        setTrainerName,
        setAudioSettings,
        exportSaveCode,
        importSaveCode,
        resetSave,
        getBestAvailableBall,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
