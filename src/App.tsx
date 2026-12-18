import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Heart, Package, User, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { BoxView } from './components/BoxView';
import { BuddyView } from './components/BuddyView';
import { CatchScene } from './components/CatchScene';
import { ExploreView } from './components/ExploreView';
import { OnboardingModal } from './components/OnboardingModal';
import { PokeballIcon } from './components/PokeballIcon';
import { PokedexView } from './components/PokedexView';
import { PokestopModal } from './components/PokestopModal';
import { ProfileView } from './components/ProfileView';
import { RADAR_REFRESH_COOLDOWN_MS } from './data/constants';
import { POKEMON_LIST } from './data/pokemonData';
import { GameProvider, useGame } from './store/gameStore';
import type { StreetPokestop, WildSpawn } from './types/pokemon';
import {
  DEFAULT_CENTER,
  generateStreetPokestops,
  generateStreetSpawns,
  haversineDistanceMeters,
} from './utils/geo';

type NavTab = 'explore' | 'pokedex' | 'box' | 'buddy';

const GameShell: React.FC = () => {
  const {
    state,
    levelInfo,
    completeOnboarding,
    setAudioSettings,
  } = useGame();

  const [activeTab, setActiveTab] = useState<NavTab>('explore');
  const [playerPos, setPlayerPos] = useState<[number, number]>(DEFAULT_CENTER);
  const spawnCenterRef = useRef<[number, number]>(DEFAULT_CENTER);

  const [spawns, setSpawns] = useState<WildSpawn[]>(() =>
    generateStreetSpawns(POKEMON_LIST, DEFAULT_CENTER, 1, 7)
  );
  const [pokestops, setPokestops] = useState<StreetPokestop[]>(() =>
    generateStreetPokestops(DEFAULT_CENTER, 3)
  );
  const [lastRefreshAt, setLastRefreshAt] = useState<number>(0);
  const [activeEncounter, setActiveEncounter] = useState<WildSpawn | null>(null);
  const [activePokestop, setActivePokestop] = useState<StreetPokestop | null>(null);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);

  // Auto-respawn nearby Pokémon & PokéStops when trainer walks >140m from last spawn center
  const handlePlayerMove = useCallback(
    (nextPos: [number, number]) => {
      setPlayerPos(nextPos);
      if (haversineDistanceMeters(spawnCenterRef.current, nextPos) > 140) {
        spawnCenterRef.current = nextPos;
        setSpawns(generateStreetSpawns(POKEMON_LIST, nextPos, levelInfo.level, 7));
        setPokestops(generateStreetPokestops(nextPos, 3));
      }
    },
    [levelInfo.level]
  );

  // Periodic gentle ambient spawn refresh every 60s if low
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSpawns((prev) => {
        if (prev.length >= 5) return prev;
        spawnCenterRef.current = playerPos;
        return generateStreetSpawns(POKEMON_LIST, playerPos, levelInfo.level, 7);
      });
    }, 60_000);
    return () => clearInterval(timer);
  }, [playerPos, levelInfo.level]);

  const handleManualRefresh = useCallback(() => {
    const now = Date.now();
    if (now < lastRefreshAt + RADAR_REFRESH_COOLDOWN_MS) return;
    setLastRefreshAt(now);
    spawnCenterRef.current = playerPos;
    setSpawns(generateStreetSpawns(POKEMON_LIST, playerPos, levelInfo.level, 7));
  }, [lastRefreshAt, playerPos, levelInfo.level]);

  const handleEncounterExit = useCallback(
    (removeSpawn: boolean) => {
      if (removeSpawn && activeEncounter) {
        setSpawns((prev) => {
          const filtered = prev.filter((s) => s.uid !== activeEncounter.uid);
          if (filtered.length <= 2) {
            spawnCenterRef.current = playerPos;
            return generateStreetSpawns(POKEMON_LIST, playerPos, levelInfo.level, 7);
          }
          return filtered;
        });
      }
      setActiveEncounter(null);
    },
    [activeEncounter, playerPos, levelInfo.level]
  );

  return (
    <div className="w-full h-[100dvh] flex items-center justify-center bg-[#DCEEFF]">
      <div className="w-full max-w-[430px] h-[100dvh] bg-[#FFFDF7] sm:rounded-[36px] sm:h-[94dvh] sm:max-h-[880px] sm:shadow-2xl sm:border-4 sm:border-white flex flex-col overflow-hidden relative">
        {/* Top Bar */}
        <header className="px-3.5 pt-3 pb-1.5 flex items-center justify-between shrink-0 bg-[#FFFDF7]">
          <div className="flex items-center gap-2 min-w-0">
            <PokeballIcon size={24} />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-800 tracking-tight truncate">
                Lulu 的宝可梦
              </div>
              <div className="text-[10px] font-bold text-slate-400">
                Lv.{levelInfo.level} {state.trainerName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                setAudioSettings(!state.settings.sfxEnabled, state.settings.bgmEnabled);
              }}
              className="w-9 h-9 rounded-full bg-white border border-slate-100 shadow-sm flex items-center justify-center text-slate-600 cursor-pointer active:scale-95"
              aria-label="音效开关"
            >
              {state.settings.sfxEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-500" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playTap();
                setProfileOpen(true);
              }}
              className="flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-white border border-slate-100 shadow-sm text-xs font-bold text-slate-700 cursor-pointer active:scale-95"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-rose-400 to-amber-400 text-white flex items-center justify-center text-[11px] font-black">
                <User className="w-3.5 h-3.5" />
              </div>
              <span>档案</span>
            </button>
          </div>
        </header>

        {/* Active Tab Viewport */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {activeTab === 'explore' && (
            <ExploreView
              playerPos={playerPos}
              onPlayerMove={handlePlayerMove}
              spawns={spawns}
              pokestops={pokestops}
              onRefreshSpawns={handleManualRefresh}
              lastRefreshAt={lastRefreshAt}
              onEncounter={(spawn) => setActiveEncounter(spawn)}
              onOpenPokestop={(stop) => setActivePokestop(stop)}
            />
          )}
          {activeTab === 'pokedex' && <PokedexView />}
          {activeTab === 'box' && <BoxView />}
          {activeTab === 'buddy' && <BuddyView />}
        </main>

        {/* Bottom Navigation Bar */}
        <nav className="px-3 pb-3 pt-1.5 bg-[#FFFDF7] border-t border-slate-100 shrink-0">
          <div className="grid grid-cols-4 gap-1 bg-slate-100/80 p-1 rounded-2xl">
            {(
              [
                { id: 'explore', label: '探索', icon: Compass },
                { id: 'pokedex', label: '图鉴', icon: BookOpen },
                { id: 'box', label: '宝可梦', icon: Package },
                { id: 'buddy', label: '伙伴', icon: Heart },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playTap();
                    setActiveTab(item.id);
                  }}
                  className={`flex flex-col items-center justify-center py-2 rounded-xl transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-sky-600 shadow-sm font-extrabold'
                      : 'text-slate-500 font-semibold hover:text-slate-700'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'stroke-[2.5]' : ''}`} />
                  <span className="text-[11px] mt-0.5">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Modals & Fullscreen Catch Scene */}
        {!state.onboarded && <OnboardingModal onSelectStarter={completeOnboarding} />}

        {activePokestop && (
          <PokestopModal
            habitatId={activePokestop.habitatId}
            stopName={activePokestop.name}
            onClose={() => setActivePokestop(null)}
          />
        )}

        {profileOpen && <ProfileView onClose={() => setProfileOpen(false)} />}

        {activeEncounter && (
          <CatchScene
            spawn={activeEncounter}
            habitatId={state.currentHabitat}
            onExit={handleEncounterExit}
            onOpenPokestopShortcut={() => {
              setActiveEncounter(null);
              if (pokestops[0]) setActivePokestop(pokestops[0]);
            }}
          />
        )}
      </div>
    </div>
  );
};

export function App() {
  return (
    <GameProvider>
      <GameShell />
    </GameProvider>
  );
}

export default App;
