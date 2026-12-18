import React, { useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { HABITAT_MAP, RARITY_LABELS, TYPE_STYLES } from '../data/constants';
import { POKEMON_LIST, getPokemonById, getSpriteUrl } from '../data/pokemonData';
import { useGame } from '../store/gameStore';
import type { PokemonSpecies } from '../types/pokemon';
import { TypeBadge } from './TypeBadge';

type FilterMode = 'all' | 'caught' | 'uncaught' | 'shiny';

export const PokedexView: React.FC = () => {
  const { state } = useGame();
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedSpecies, setSelectedSpecies] = useState<PokemonSpecies | null>(null);
  const [previewShiny, setPreviewShiny] = useState(false);

  const summary = useMemo(() => {
    let caughtUnique = 0;
    let shinyUnique = 0;
    for (const sp of POKEMON_LIST) {
      const e = state.pokedex[sp.id];
      if (e && e.caught > 0) caughtUnique++;
      if (e && e.shinyCaught > 0) shinyUnique++;
    }
    return { caughtUnique, shinyUnique };
  }, [state.pokedex]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return POKEMON_LIST.filter((sp) => {
      const entry = state.pokedex[sp.id];
      const isCaught = Boolean(entry && entry.caught > 0);
      const isShiny = Boolean(entry && entry.shinyCaught > 0);

      if (filterMode === 'caught' && !isCaught) return false;
      if (filterMode === 'uncaught' && isCaught) return false;
      if (filterMode === 'shiny' && !isShiny) return false;
      if (typeFilter !== 'all' && !sp.types.includes(typeFilter)) return false;

      if (q) {
        const idStr = String(sp.id).padStart(3, '0');
        const matches =
          sp.nameZh.toLowerCase().includes(q) ||
          sp.nameEn.toLowerCase().includes(q) ||
          idStr.includes(q) ||
          String(sp.id) === q;
        if (!matches) return false;
      }
      return true;
    });
  }, [search, filterMode, typeFilter, state.pokedex]);

  const typeKeys = useMemo(() => {
    const set = new Set<string>();
    POKEMON_LIST.forEach((p) => p.types.forEach((t) => set.add(t)));
    return Array.from(set);
  }, []);

  return (
    <div className="flex flex-col h-full w-full px-3 pt-2 pb-1 overflow-hidden">
      {/* Header Progress */}
      <div className="bg-white/90 rounded-2xl p-3.5 shadow-sm border border-white mb-2.5 shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-800">关都地区图鉴</h2>
            <p className="text-xs text-slate-500">收集全 151 只经典宝可梦</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-100 text-xs font-extrabold text-emerald-700">
              {summary.caughtUnique} / 151
            </div>
            <div className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-100 text-xs font-extrabold text-amber-700 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> {summary.shinyUnique}
            </div>
          </div>
        </div>

        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2.5">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 to-sky-500 rounded-full transition-all duration-500"
            style={{ width: `${Math.round((summary.caughtUnique / 151) * 100)}%` }}
          />
        </div>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-2 mb-2.5 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索中文名 / 英文名 / 图鉴编号..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/90 border border-white shadow-sm text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              ['all', '全部'],
              ['caught', '已收服'],
              ['uncaught', '未收服'],
              ['shiny', '★ 闪光'],
            ] as Array<[FilterMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setFilterMode(id);
              }}
              className={`shrink-0 px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                filterMode === id
                  ? 'bg-slate-800 text-white'
                  : 'bg-white/85 text-slate-600 border border-white'
              }`}
            >
              {label}
            </button>
          ))}

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="shrink-0 px-2.5 py-1 rounded-full text-xs font-bold bg-white/90 text-slate-600 border border-white focus:outline-none cursor-pointer"
          >
            <option value="all">全部属性</option>
            {typeKeys.map((t) => (
              <option key={t} value={t}>
                {TYPE_STYLES[t]?.label || t}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 151 Grid */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-3">
        {filteredList.length === 0 ? (
          <div className="text-center py-12 text-xs text-slate-400">
            没有符合条件的宝可梦～
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {filteredList.map((sp) => {
              const entry = state.pokedex[sp.id];
              const isCaught = Boolean(entry && entry.caught > 0);
              const isSeen = Boolean(entry && entry.seen > 0);
              const hasShiny = Boolean(entry && entry.shinyCaught > 0);

              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setPreviewShiny(false);
                    setSelectedSpecies(sp);
                  }}
                  className={`rounded-2xl p-2 flex flex-col items-center relative border transition-all active:scale-95 cursor-pointer ${
                    isCaught
                      ? 'bg-white/95 border-white shadow-sm'
                      : 'bg-white/50 border-white/60'
                  }`}
                >
                  <span className="self-start text-[10px] font-bold text-slate-400">
                    #{String(sp.id).padStart(3, '0')}
                  </span>
                  {hasShiny && (
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 absolute top-2 right-2" />
                  )}
                  <img
                    src={getSpriteUrl(sp.id, false)}
                    alt={isCaught || isSeen ? sp.nameZh : '未知'}
                    loading="lazy"
                    className={`w-16 h-16 object-contain my-0.5 transition-all ${
                      isCaught
                        ? ''
                        : isSeen
                          ? 'opacity-45 grayscale'
                          : 'brightness-0 opacity-20'
                    }`}
                  />
                  <span className="text-xs font-bold text-slate-700 truncate w-full text-center">
                    {isCaught || isSeen ? sp.nameZh : '???'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Modal */}
      {selectedSpecies && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-[380px] bg-[#FFFDF7] rounded-[32px] p-5 shadow-2xl border-2 border-white relative max-h-[88dvh] overflow-y-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedSpecies(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {(() => {
              const entry = state.pokedex[selectedSpecies.id];
              const isCaught = Boolean(entry && entry.caught > 0);
              const rarity = RARITY_LABELS[selectedSpecies.rarity];
              const rootSpecies = getPokemonById(selectedSpecies.familyId);
              const familyCandy = state.candies[selectedSpecies.familyId] ?? 0;

              return (
                <div className="flex flex-col items-center text-center">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-400">
                      #{String(selectedSpecies.id).padStart(3, '0')}
                    </span>
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: rarity.bg, color: rarity.color }}
                    >
                      {rarity.label}
                    </span>
                  </div>

                  <div className="relative my-2 w-full rounded-3xl bg-gradient-to-b from-sky-50 to-amber-50/60 p-4 flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setPreviewShiny((s) => !s);
                      }}
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                        previewShiny
                          ? 'bg-amber-300 text-amber-950'
                          : 'bg-white/90 text-slate-500 border border-slate-100'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{previewShiny ? '闪光形态' : '查看闪光'}</span>
                    </button>

                    <img
                      src={getSpriteUrl(selectedSpecies.id, previewShiny)}
                      alt={selectedSpecies.nameZh}
                      className={`w-32 h-32 object-contain drop-shadow-md ${
                        !isCaught && !entry?.seen ? 'brightness-0 opacity-25' : ''
                      }`}
                    />
                  </div>

                  <h3 className="text-xl font-extrabold text-slate-800">
                    {isCaught || entry?.seen ? selectedSpecies.nameZh : '尚未遇见的宝可梦'}
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {selectedSpecies.nameEn} · {selectedSpecies.genusZh}
                  </p>

                  <div className="flex items-center gap-1.5 mt-2">
                    {selectedSpecies.types.map((t) => (
                      <TypeBadge key={t} type={t} size="sm" />
                    ))}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed mt-3 bg-white rounded-2xl p-3 border border-slate-100 w-full">
                    {selectedSpecies.flavorTextZh}
                  </p>

                  <div className="grid grid-cols-3 gap-2 w-full mt-3 text-xs">
                    <div className="bg-white rounded-xl p-2 border border-slate-100">
                      <div className="text-slate-400 text-[10px]">身高 / 体重</div>
                      <div className="font-bold text-slate-700 mt-0.5">
                        {selectedSpecies.height}m / {selectedSpecies.weight}kg
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-100">
                      <div className="text-slate-400 text-[10px]">遭遇 / 收服</div>
                      <div className="font-bold text-slate-700 mt-0.5">
                        {entry?.seen ?? 0} / {entry?.caught ?? 0}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-slate-100">
                      <div className="text-slate-400 text-[10px]">{rootSpecies.nameZh}糖果</div>
                      <div className="font-bold text-amber-600 mt-0.5">{familyCandy} 颗</div>
                    </div>
                  </div>

                  {/* Habitats */}
                  <div className="w-full mt-3 text-left">
                    <div className="text-[11px] font-bold text-slate-500 mb-1.5">出没栖息地</div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedSpecies.habitats.map((hId) => {
                        const h = HABITAT_MAP[hId];
                        return (
                          <span
                            key={hId}
                            className="px-2.5 py-1 rounded-full bg-white border border-slate-100 text-xs font-semibold text-slate-700"
                          >
                            {h.emoji} {h.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* Evolutions */}
                  {selectedSpecies.evolvesTo.length > 0 && (
                    <div className="w-full mt-3 text-left">
                      <div className="text-[11px] font-bold text-slate-500 mb-1.5">进化方向</div>
                      <div className="flex flex-wrap gap-2">
                        {selectedSpecies.evolvesTo.map((evo) => {
                          const target = getPokemonById(evo.id);
                          return (
                            <div
                              key={evo.id}
                              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-100"
                            >
                              <img
                                src={getSpriteUrl(target.id, previewShiny)}
                                alt={target.nameZh}
                                className="w-8 h-8 object-contain"
                              />
                              <div className="text-xs">
                                <div className="font-bold text-slate-800">{target.nameZh}</div>
                                <div className="text-[10px] text-amber-600 font-semibold">
                                  需要 {evo.candyCost} 糖果
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
