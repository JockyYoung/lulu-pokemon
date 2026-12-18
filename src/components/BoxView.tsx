import React, { useMemo, useState } from 'react';
import { Heart, Sparkles, Star, Trash2, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { BALL_CONFIGS, HABITAT_MAP } from '../data/constants';
import { getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { useGame } from '../store/gameStore';
import type { CaughtPokemon } from '../types/pokemon';
import { EvolutionModal } from './EvolutionModal';
import { PokeballIcon } from './PokeballIcon';
import { TypeBadge } from './TypeBadge';

type SortMode = 'recent' | 'cp' | 'id' | 'favorite';

export const BoxView: React.FC = () => {
  const {
    state,
    toggleFavorite,
    setBuddy,
    transferPokemon,
    evolvePokemon,
    renamePokemon,
  } = useGame();

  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [evoBanner, setEvoBanner] = useState<{
    fromId: number;
    toId: number;
    isShiny: boolean;
    newCp: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const sortedList = useMemo(() => {
    const arr = state.caughtList.slice();
    arr.sort((a, b) => {
      if (sortMode === 'cp') return b.cp - a.cp;
      if (sortMode === 'id') return a.speciesId - b.speciesId || b.cp - a.cp;
      if (sortMode === 'favorite') {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return b.cp - a.cp;
      }
      return b.caughtAt - a.caughtAt;
    });
    return arr;
  }, [state.caughtList, sortMode]);

  const selected: CaughtPokemon | null = useMemo(
    () => state.caughtList.find((p) => p.uid === selectedUid) ?? null,
    [state.caughtList, selectedUid]
  );

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2200);
  };

  return (
    <div className="flex flex-col h-full w-full px-3 pt-2 pb-1 overflow-hidden">
      {/* Header */}
      <div className="bg-white/90 rounded-2xl p-3.5 shadow-sm border border-white mb-2.5 shrink-0 flex items-center justify-between">
        <div>
          <h2 className="text-base font-extrabold text-slate-800">我的宝可梦盒</h2>
          <p className="text-xs text-slate-500">
            共收服 {state.caughtList.length} 只 · 点击可设为伙伴或进化
          </p>
        </div>
        <select
          value={sortMode}
          onChange={(e) => {
            soundEngine.playTap();
            setSortMode(e.target.value as SortMode);
          }}
          className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-700 text-xs font-bold border border-sky-100 focus:outline-none cursor-pointer"
        >
          <option value="recent">最新抓到</option>
          <option value="cp">CP 最高</option>
          <option value="id">图鉴编号</option>
          <option value="favorite">星标优先</option>
        </select>
      </div>

      {feedback && (
        <div className="mb-2 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-semibold text-center shrink-0">
          {feedback}
        </div>
      )}

      {/* Caught Grid */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-3">
        {sortedList.length === 0 ? (
          <div className="text-center py-14 text-xs text-slate-400">
            盒子里还没有宝可梦，快去探索地图抓捕吧！
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {sortedList.map((poke) => {
              const sp = getPokemonById(poke.speciesId);
              const isBuddy = state.buddyUid === poke.uid;
              return (
                <button
                  key={poke.uid}
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setSelectedUid(poke.uid);
                    setEditingName(poke.nickname || '');
                  }}
                  className={`rounded-2xl p-2 bg-white/95 border shadow-sm flex flex-col items-center relative active:scale-95 transition-transform cursor-pointer ${
                    isBuddy ? 'border-emerald-400 ring-2 ring-emerald-200/70' : 'border-white'
                  }`}
                >
                  <div className="w-full flex items-center justify-between text-[10px] font-extrabold">
                    <span className="text-amber-600">CP {poke.cp}</span>
                    <div className="flex items-center gap-0.5">
                      {poke.isShiny && <Sparkles className="w-3 h-3 text-amber-500" />}
                      {poke.favorite && <Star className="w-3 h-3 text-rose-400 fill-rose-400" />}
                    </div>
                  </div>
                  <img
                    src={getSpriteUrl(poke.speciesId, poke.isShiny)}
                    alt={sp.nameZh}
                    loading="lazy"
                    className="w-16 h-16 object-contain my-0.5"
                  />
                  <span className="text-xs font-bold text-slate-800 truncate w-full text-center">
                    {poke.nickname || sp.nameZh}
                  </span>
                  {isBuddy && (
                    <span className="mt-0.5 px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-bold">
                      伙伴中
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Pokémon Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-[380px] bg-[#FFFDF7] rounded-[32px] p-5 shadow-2xl border-2 border-white relative max-h-[90dvh] overflow-y-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedUid(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {(() => {
              const sp = getPokemonById(selected.speciesId);
              const rootSp = getPokemonById(sp.familyId);
              const familyCandy = state.candies[sp.familyId] ?? 0;
              const isBuddy = state.buddyUid === selected.uid;
              const ballCfg = BALL_CONFIGS[selected.caughtWith];
              const habCfg = HABITAT_MAP[selected.habitat];

              return (
                <div className="flex flex-col items-center text-center">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-amber-600">
                      CP {selected.cp}
                    </span>
                    {selected.isShiny && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-300/80 text-amber-950 text-[10px] font-bold">
                        ★ 闪光异色
                      </span>
                    )}
                  </div>

                  <div className="my-2 w-full rounded-3xl bg-gradient-to-b from-sky-50 to-emerald-50/70 p-4 flex flex-col items-center relative">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        toggleFavorite(selected.uid);
                      }}
                      className="absolute top-3 left-3 w-9 h-9 rounded-full bg-white shadow-sm flex items-center justify-center cursor-pointer"
                      aria-label="收藏"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          selected.favorite ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                        }`}
                      />
                    </button>

                    <img
                      src={getSpriteUrl(selected.speciesId, selected.isShiny)}
                      alt={sp.nameZh}
                      className="w-32 h-32 object-contain drop-shadow-md animate-float-slow"
                    />
                  </div>

                  {/* Nickname edit */}
                  <div className="flex items-center gap-1.5 mt-1">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      onBlur={() => renamePokemon(selected.uid, editingName)}
                      placeholder={sp.nameZh}
                      maxLength={12}
                      className="text-center text-lg font-extrabold text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-sky-400 focus:outline-none w-36"
                    />
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {sp.nameZh} · #{String(sp.id).padStart(3, '0')}
                  </div>

                  <div className="flex items-center gap-1.5 mt-2">
                    {sp.types.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                  </div>

                  {/* Meta */}
                  <div className="w-full grid grid-cols-2 gap-2 mt-3 text-xs">
                    <div className="bg-white rounded-xl p-2.5 border border-slate-100 flex items-center justify-center gap-1.5">
                      <PokeballIcon type={selected.caughtWith} size={18} />
                      <span className="font-semibold text-slate-600">
                        {ballCfg.name} · {habCfg.name}
                      </span>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-slate-100 font-bold text-amber-600">
                      🍬 {rootSp.nameZh}糖果：{familyCandy}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="w-full flex flex-col gap-2 mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playPetHeart();
                        setBuddy(selected.uid);
                        showToast(`已将 ${selected.nickname || sp.nameZh} 设为冒险伙伴！`);
                      }}
                      disabled={isBuddy}
                      className={`w-full py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                        isBuddy
                          ? 'bg-emerald-100 text-emerald-700 cursor-default'
                          : 'bg-emerald-500 text-white shadow-md cursor-pointer active:scale-[0.98]'
                      }`}
                    >
                      <Heart className="w-4 h-4" />
                      <span>{isBuddy ? '已是当前冒险伙伴' : '设为冒险伙伴'}</span>
                    </button>

                    {/* Evolutions */}
                    {sp.evolvesTo.map((evo) => {
                      const target = getPokemonById(evo.id);
                      const canEvolve = familyCandy >= evo.candyCost;
                      return (
                        <button
                          key={evo.id}
                          type="button"
                          disabled={!canEvolve}
                          onClick={() => {
                            const updated = evolvePokemon(selected.uid, evo.id, evo.candyCost);
                            if (updated) {
                              setEvoBanner({
                                fromId: sp.id,
                                toId: evo.id,
                                isShiny: selected.isShiny,
                                newCp: updated.cp,
                              });
                            }
                          }}
                          className={`w-full py-3 px-4 rounded-2xl font-bold text-xs flex items-center justify-between transition-all ${
                            canEvolve
                              ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md cursor-pointer active:scale-[0.98]'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <img
                              src={getSpriteUrl(target.id, selected.isShiny)}
                              alt={target.nameZh}
                              className="w-6 h-6 object-contain"
                            />
                            <span>进化为 {target.nameZh}</span>
                          </div>
                          <span>🍬 {familyCandy} / {evo.candyCost}</span>
                        </button>
                      );
                    })}

                    {/* Transfer */}
                    <button
                      type="button"
                      onClick={() => {
                        if (selected.favorite) {
                          showToast('已星标收藏的宝可梦不能传送，请先取消星标');
                          return;
                        }
                        if (state.caughtList.length <= 1) {
                          showToast('至少要保留最后一只宝可梦陪伴你哦');
                          return;
                        }
                        soundEngine.playTap();
                        const ok = transferPokemon(selected.uid);
                        if (ok) {
                          setSelectedUid(null);
                          showToast(`已传送给大木博士，获得了 1 颗${rootSp.nameZh}糖果！`);
                        }
                      }}
                      className="w-full py-2.5 rounded-2xl bg-rose-50 text-rose-600 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>传送给博士 (+1 糖果)</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Evolution Cinematic Modal */}
      {evoBanner && (
        <EvolutionModal
          fromSpeciesId={evoBanner.fromId}
          toSpeciesId={evoBanner.toId}
          isShiny={evoBanner.isShiny}
          newCp={evoBanner.newCp}
          onDone={() => setEvoBanner(null)}
        />
      )}
    </div>
  );
};
