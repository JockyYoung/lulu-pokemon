import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';

interface EvolutionModalProps {
  fromSpeciesId: number;
  toSpeciesId: number;
  isShiny: boolean;
  newCp: number;
  onDone: () => void;
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  fromSpeciesId,
  toSpeciesId,
  isShiny,
  newCp,
  onDone,
}) => {
  const fromSpecies = getPokemonById(fromSpeciesId);
  const toSpecies = getPokemonById(toSpeciesId);
  const [stage, setStage] = useState<'glowing' | 'revealed'>('glowing');

  useEffect(() => {
    soundEngine.playEvolve();
    const t = window.setTimeout(() => {
      setStage('revealed');
    }, 1800);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 backdrop-blur-md p-4">
      <div className="w-full max-w-[360px] bg-[#FFFDF7] rounded-[32px] p-6 shadow-2xl border-2 border-white text-center flex flex-col items-center relative overflow-hidden">
        <div
          className={`w-48 h-48 rounded-full flex items-center justify-center my-3 transition-all duration-700 ${
            stage === 'glowing'
              ? 'bg-gradient-to-br from-sky-200 via-amber-100 to-purple-200 animate-pulse scale-105'
              : 'bg-gradient-to-b from-amber-50 to-emerald-50'
          }`}
        >
          <img
            src={getSpriteUrl(stage === 'glowing' ? fromSpeciesId : toSpeciesId, isShiny)}
            alt={stage === 'glowing' ? fromSpecies.nameZh : toSpecies.nameZh}
            className={`w-36 h-36 object-contain transition-all duration-500 ${
              stage === 'glowing' ? 'brightness-200 contrast-50 scale-110' : 'drop-shadow-xl animate-float-slow'
            }`}
          />
        </div>

        {stage === 'glowing' ? (
          <>
            <h3 className="text-lg font-extrabold text-slate-800">
              {fromSpecies.nameZh} 正在进化中...
            </h3>
            <p className="text-xs text-slate-500 mt-1">耀眼的光芒包围了它！</p>
          </>
        ) : (
          <>
            <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold mb-1">
              <Sparkles className="w-3.5 h-3.5" /> 进化成功！
            </div>
            <h3 className="text-xl font-extrabold text-slate-800">
              {fromSpecies.nameZh} 进化成了 {toSpecies.nameZh}！
            </h3>
            <p className="text-sm font-bold text-amber-600 mt-1">CP 提升至 {newCp}</p>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onDone();
              }}
              className="w-full mt-5 py-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 text-white font-bold text-sm shadow-lg cursor-pointer"
            >
              太厉害了！
            </button>
          </>
        )}
      </div>
    </div>
  );
};
