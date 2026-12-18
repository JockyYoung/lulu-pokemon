import React, { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { BALL_CONFIGS, BERRY_CONFIGS, HABITAT_MAP } from '../data/constants';
import { useGame } from '../store/gameStore';
import type { BallType, BerryType, HabitatId } from '../types/pokemon';
import { PokeballIcon } from './PokeballIcon';

interface PokestopModalProps {
  habitatId: HabitatId;
  stopName?: string;
  onClose: () => void;
}

interface DropItem {
  kind: 'ball' | 'berry';
  id: BallType | BerryType;
  amount: number;
}

function rollDrops(nextSpinCount: number): DropItem[] {
  const drops: DropItem[] = [];
  const pokeballs = 2 + Math.floor(Math.random() * 3);
  drops.push({ kind: 'ball', id: 'pokeball', amount: pokeballs });

  if (Math.random() < 0.55) {
    drops.push({ kind: 'ball', id: 'greatball', amount: 1 + (Math.random() < 0.25 ? 1 : 0) });
  }
  if (Math.random() < 0.25) {
    drops.push({ kind: 'ball', id: 'ultraball', amount: 1 });
  }
  if (nextSpinCount % 10 === 0) {
    drops.push({ kind: 'ball', id: 'masterball', amount: 1 });
  }

  const berryTypes: BerryType[] = ['razz', 'nanab', 'pinap'];
  const b1 = berryTypes[Math.floor(Math.random() * berryTypes.length)];
  drops.push({ kind: 'berry', id: b1, amount: 1 + (Math.random() < 0.4 ? 1 : 0) });
  if (Math.random() < 0.5) {
    const b2 = berryTypes[Math.floor(Math.random() * berryTypes.length)];
    if (b2 !== b1) {
      drops.push({ kind: 'berry', id: b2, amount: 1 });
    }
  }
  return drops;
}

export const PokestopModal: React.FC<PokestopModalProps> = ({ habitatId, stopName, onClose }) => {
  const { state, claimPokestopRewards } = useGame();
  const habitat = HABITAT_MAP[habitatId];
  const [now, setNow] = useState(() => Date.now());
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [drops, setDrops] = useState<DropItem[] | null>(null);
  const dragStartX = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const cooldownUntil = state.pokestopCooldowns[habitatId] ?? 0;
  const remainingSec = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));
  const isReady = remainingSec === 0 && drops === null;

  const triggerSpin = (dir = 1) => {
    if (!isReady || spinning) return;
    soundEngine.unlock();
    soundEngine.playPokestopSpin();
    setSpinning(true);
    setRotation((r) => r + dir * 1080);

    const rolled = rollDrops(state.pokestopSpins + 1);
    window.setTimeout(() => {
      claimPokestopRewards(habitatId, rolled);
      setDrops(rolled);
      setSpinning(false);
    }, 680);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-[380px] bg-[#FFFDF7] rounded-[32px] shadow-2xl border-2 border-white p-6 relative flex flex-col items-center text-center">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
          aria-label="关闭"
        >
          <X className="w-5 h-5" />
        </button>

        <span className="text-xs font-bold px-3 py-1 rounded-full bg-sky-100 text-sky-700">
          {habitat.emoji} {habitat.name} 补给站
        </span>
        <h2 className="text-xl font-extrabold text-slate-800 mt-2">{stopName || habitat.pokestopName}</h2>
        <p className="text-xs text-slate-500 mt-1">
          {drops
            ? '补给已收入背包！还获得了 +50 XP'
            : isReady
              ? '左右滑动或点击圆盘转动，领取精灵球与树果！'
              : `补给站充能中，还需等待 ${remainingSec} 秒`}
        </p>

        {/* Photo Disc */}
        <div
          onPointerDown={(e) => {
            dragStartX.current = e.clientX;
          }}
          onPointerMove={(e) => {
            if (dragStartX.current === null) return;
            const dx = e.clientX - dragStartX.current;
            if (Math.abs(dx) > 28) {
              dragStartX.current = null;
              triggerSpin(dx > 0 ? 1 : -1);
            }
          }}
          onPointerUp={() => {
            if (dragStartX.current !== null) {
              dragStartX.current = null;
              triggerSpin(1);
            }
          }}
          className="my-6 relative cursor-pointer select-none touch-none"
        >
          <div
            style={{ transform: `rotateY(${rotation}deg)` }}
            className={`w-44 h-44 rounded-full border-8 border-white shadow-xl flex flex-col items-center justify-center transition-transform duration-700 ease-out ${
              drops || !isReady
                ? 'bg-gradient-to-br from-purple-400 via-fuchsia-400 to-indigo-500'
                : 'bg-gradient-to-br from-sky-400 via-cyan-400 to-blue-600'
            }`}
          >
            <div className="w-24 h-24 rounded-full border-4 border-white/80 flex items-center justify-center bg-white/15">
              {drops ? (
                <Gift className="w-10 h-10 text-white" />
              ) : (
                <PokeballIcon size={44} />
              )}
            </div>
          </div>
          {isReady && (
            <div className="mt-2 text-xs font-bold text-sky-600 animate-pulse">
              👆 点击或滑动旋转圆盘
            </div>
          )}
        </div>

        {/* Reward Bubbles */}
        {drops && (
          <div className="w-full bg-amber-50/80 border border-amber-100 rounded-2xl p-3 mb-4">
            <div className="text-xs font-bold text-amber-800 flex items-center justify-center gap-1 mb-2">
              <Sparkles className="w-3.5 h-3.5" /> 获得补给物品
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {drops.map((d, i) => {
                if (d.kind === 'ball') {
                  const b = BALL_CONFIGS[d.id as BallType];
                  return (
                    <div
                      key={i}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white shadow-sm border border-slate-100 text-xs font-bold text-slate-700"
                    >
                      <PokeballIcon type={b.id} size={18} />
                      <span>{b.name}</span>
                      <span className="text-sky-600">×{d.amount}</span>
                    </div>
                  );
                }
                const br = BERRY_CONFIGS[d.id as BerryType];
                return (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white shadow-sm border border-slate-100 text-xs font-bold text-slate-700"
                  >
                    <span>{br.emoji}</span>
                    <span>{br.name}</span>
                    <span className="text-emerald-600">×{d.amount}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-slate-800 text-white font-bold text-sm active:scale-[0.98] transition-transform cursor-pointer"
        >
          {drops ? '收进背包，继续探索' : '返回地图'}
        </button>
      </div>
    </div>
  );
};
