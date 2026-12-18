import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { PokeballIcon } from './PokeballIcon';
import { TypeBadge } from './TypeBadge';

interface OnboardingModalProps {
  onSelectStarter: (starterId: number) => void;
}

const CLASSIC_STARTERS = [1, 4, 7];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onSelectStarter }) => {
  const [selectedId, setSelectedId] = useState<number>(1);
  const [walkAwayCount, setWalkAwayCount] = useState<number>(0);
  const [pikachuUnlocked, setPikachuUnlocked] = useState<boolean>(false);

  const starterIds = pikachuUnlocked ? [...CLASSIC_STARTERS, 25] : CLASSIC_STARTERS;
  const currentSpecies = getPokemonById(selectedId);

  const handleWalkAway = () => {
    soundEngine.unlock();
    const next = walkAwayCount + 1;
    setWalkAwayCount(next);
    if (next >= 3 && !pikachuUnlocked) {
      setPikachuUnlocked(true);
      setSelectedId(25);
      soundEngine.playShinySparkle();
    } else {
      soundEngine.playTap();
    }
  };

  const handleConfirm = () => {
    soundEngine.unlock();
    soundEngine.playCatchSuccess();
    onSelectStarter(selectedId);
  };

  const walkAwayHint =
    walkAwayCount === 0
      ? '再逛逛看...'
      : walkAwayCount === 1
        ? '草丛里好像有电火花... 再走几步？'
        : '皮卡丘似乎正悄悄跟着你！再走一步！';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-100 p-4">
      <div className="w-full max-w-[400px] bg-[#FFFDF7] rounded-[32px] shadow-2xl border-2 border-white/90 p-6 flex flex-col items-center text-center relative overflow-hidden">
        {/* Decorative top glow */}
        <div className="absolute -top-16 -right-16 w-44 h-44 rounded-full bg-amber-200/40 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-44 h-44 rounded-full bg-sky-200/40 blur-2xl pointer-events-none" />

        <div className="flex items-center gap-2 mb-2 relative">
          <PokeballIcon size={30} className="animate-bounce" />
          <span className="text-xs font-bold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700">
            关都冒险启程
          </span>
        </div>

        <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight">
          Lulu 的宝可梦
        </h1>
        <p className="text-xs text-slate-500 mt-1.5 leading-relaxed max-w-[300px]">
          大木博士准备了精灵球和 3 只初始宝可梦！挑一只成为你的第一位伙伴吧～
        </p>

        {/* Selected Showcase */}
        <div className="w-full mt-4 rounded-3xl bg-gradient-to-b from-amber-50/90 to-emerald-50/70 border border-amber-100 p-4 flex flex-col items-center relative">
          {selectedId === 25 && (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-300/80 text-amber-950 shadow-sm">
              <Sparkles className="w-3 h-3" /> 隐藏伙伴
            </span>
          )}
          <img
            src={getSpriteUrl(selectedId, false)}
            alt={currentSpecies.nameZh}
            className="w-32 h-32 object-contain drop-shadow-lg animate-float-slow"
          />
          <div className="flex items-center gap-2 mt-1">
            <span className="text-lg font-bold text-slate-800">{currentSpecies.nameZh}</span>
            {currentSpecies.types.map((t) => (
              <TypeBadge key={t} type={t} />
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-1 line-clamp-2 max-w-[280px]">
            {currentSpecies.flavorTextZh}
          </p>
        </div>

        {/* Starter Grid */}
        <div
          className={`grid gap-2.5 w-full mt-4 ${
            pikachuUnlocked ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {starterIds.map((id) => {
            const sp = getPokemonById(id);
            const active = selectedId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playTap();
                  setSelectedId(id);
                }}
                className={`flex flex-col items-center p-2 rounded-2xl border-2 transition-all active:scale-95 ${
                  active
                    ? 'bg-sky-50 border-sky-400 shadow-md scale-[1.03]'
                    : 'bg-white border-slate-100 hover:border-slate-200'
                }`}
              >
                <img
                  src={getSpriteUrl(id, false)}
                  alt={sp.nameZh}
                  className="w-12 h-12 object-contain"
                />
                <span className="text-[11px] font-bold text-slate-700 mt-1 truncate w-full">
                  {sp.nameZh}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleConfirm}
          className="w-full mt-5 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 text-white font-bold text-base shadow-lg shadow-sky-200 active:scale-[0.98] transition-transform cursor-pointer"
        >
          就决定是你了，{currentSpecies.nameZh}！
        </button>

        {!pikachuUnlocked && (
          <button
            type="button"
            onClick={handleWalkAway}
            className="mt-3 text-xs font-medium text-slate-400 hover:text-amber-600 transition-colors py-1 px-3 cursor-pointer"
          >
            {walkAwayHint}
          </button>
        )}
      </div>
    </div>
  );
};
