import React, { useState } from 'react';
import { Gift, Heart, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { useGame } from '../store/gameStore';
import { TypeBadge } from './TypeBadge';

interface HeartParticle {
  id: number;
  x: number;
  y: number;
}

export const BuddyView: React.FC = () => {
  const { state, buddyPokemon, petBuddy } = useGame();
  const [hearts, setHearts] = useState<HeartParticle[]>([]);
  const [bouncing, setBouncing] = useState(false);
  const [giftBanner, setGiftBanner] = useState<string | null>(null);

  if (!buddyPokemon) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-6 text-center">
        <p className="text-sm font-bold text-slate-600">还没有伙伴宝可梦哦，先去抓一只吧！</p>
      </div>
    );
  }

  const species = getPokemonById(buddyPokemon.speciesId);
  const rootSpecies = getPokemonById(species.familyId);
  const candyCount = state.candies[species.familyId] ?? 0;

  const affectionTier =
    state.buddyAffection >= 60
      ? '挚友伙伴 👑'
      : state.buddyAffection >= 25
        ? '亲密伙伴 💖'
        : state.buddyAffection >= 8
          ? '好朋友 🌟'
          : '初识伙伴 🌱';

  const handlePet = (e: React.PointerEvent<HTMLDivElement>) => {
    soundEngine.unlock();
    soundEngine.playPetHeart();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const pid = Date.now() + Math.random();
    setHearts((prev) => [...prev.slice(-10), { id: pid, x, y }]);
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((h) => h.id !== pid));
    }, 1150);

    setBouncing(true);
    window.setTimeout(() => setBouncing(false), 320);

    const { gift } = petBuddy();
    if (gift) {
      soundEngine.playCatchSuccess();
      setGiftBanner(gift);
      window.setTimeout(() => setGiftBanner(null), 4000);
    }
  };

  return (
    <div className="flex flex-col h-full w-full px-3 pt-2 pb-2 overflow-hidden">
      <div className="flex-1 rounded-[28px] bg-gradient-to-b from-amber-100/80 via-rose-50/70 to-emerald-100/75 border-2 border-white shadow-inner p-5 flex flex-col items-center justify-between relative overflow-hidden">
        {/* Top Buddy Info */}
        <div className="w-full flex items-center justify-between z-10">
          <div className="px-3 py-1.5 rounded-2xl bg-white/85 backdrop-blur-md shadow-sm">
            <div className="text-xs font-extrabold text-slate-800">{affectionTier}</div>
            <div className="text-[11px] text-rose-500 font-bold flex items-center gap-1 mt-0.5">
              <Heart className="w-3 h-3 fill-rose-500" />
              <span>亲密度 {state.buddyAffection}</span>
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-2xl bg-white/85 backdrop-blur-md shadow-sm text-right">
            <div className="text-[10px] text-slate-400 font-semibold">{rootSpecies.nameZh}糖果</div>
            <div className="text-xs font-extrabold text-amber-600">🍬 {candyCount}</div>
          </div>
        </div>

        {/* Gift Toast */}
        {giftBanner && (
          <div className="z-20 px-4 py-2.5 rounded-2xl bg-white/95 border border-amber-200 shadow-lg flex items-center gap-2 text-xs font-bold text-amber-800 animate-bounce">
            <Gift className="w-4 h-4 text-rose-500 shrink-0" />
            <span>{giftBanner}</span>
          </div>
        )}

        {/* Interactive Petting Area */}
        <div
          onPointerDown={handlePet}
          className="relative w-full flex-1 flex flex-col items-center justify-center cursor-pointer select-none touch-none"
        >
          {/* Ground aura */}
          <div className="w-44 h-12 rounded-full bg-emerald-500/20 blur-sm absolute bottom-10 pointer-events-none" />

          <div
            className={`relative transition-transform duration-200 ${
              bouncing ? 'scale-110 -translate-y-4' : 'animate-float-slow'
            }`}
          >
            {buddyPokemon.isShiny && (
              <Sparkles className="w-6 h-6 text-amber-400 absolute -top-2 right-0 animate-pulse" />
            )}
            <img
              src={getSpriteUrl(buddyPokemon.speciesId, buddyPokemon.isShiny)}
              alt={species.nameZh}
              className="w-48 h-48 object-contain drop-shadow-[0_14px_16px_rgba(0,0,0,0.2)] pointer-events-none"
            />
          </div>

          {hearts.map((h) => (
            <div
              key={h.id}
              style={{ left: h.x - 12, top: h.y - 12 }}
              className="absolute pointer-events-none animate-float-up text-2xl"
            >
              💖
            </div>
          ))}
        </div>

        {/* Bottom Buddy Card */}
        <div className="w-full bg-white/90 backdrop-blur-md rounded-2xl p-4 shadow-sm border border-white text-center z-10">
          <div className="flex items-center justify-center gap-2">
            <h3 className="text-lg font-extrabold text-slate-800">
              {buddyPokemon.nickname || species.nameZh}
            </h3>
            <span className="text-xs font-bold text-amber-600">CP {buddyPokemon.cp}</span>
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-1.5">
            {species.types.map((t) => (
              <TypeBadge key={t} type={t} />
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            💡 轻轻摸摸它提高亲密度，开心时还会送你精灵球或糖果哦～
          </p>
        </div>
      </div>
    </div>
  );
};
