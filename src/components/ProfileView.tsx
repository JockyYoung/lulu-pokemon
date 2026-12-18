import React, { useState } from 'react';
import { Check, Copy, Download, RotateCcw, Upload, Volume2, VolumeX, Music, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { BALL_CONFIGS, BALL_ORDER, BERRY_CONFIGS, BERRY_ORDER } from '../data/constants';
import { useGame } from '../store/gameStore';
import { PokeballIcon } from './PokeballIcon';

interface ProfileViewProps {
  onClose: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onClose }) => {
  const {
    state,
    levelInfo,
    setTrainerName,
    setAudioSettings,
    exportSaveCode,
    importSaveCode,
    resetSave,
  } = useGame();

  const [nameInput, setNameInput] = useState(state.trainerName);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmResetStep, setConfirmResetStep] = useState<0 | 1>(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const pokedexCaughtCount = Object.values(state.pokedex).filter((e) => e.caught > 0).length;

  const notify = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleCopySave = async () => {
    soundEngine.playTap();
    const code = exportSaveCode();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      notify('存档码已复制到剪贴板，请妥善保存！');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setImportText(code);
      setShowImport(true);
      notify('已生成存档码，请手动全选复制上方文本');
    }
  };

  const handleImport = () => {
    soundEngine.playTap();
    const res = importSaveCode(importText);
    if (res.ok) {
      soundEngine.playCatchSuccess();
      setShowImport(false);
      setImportText('');
      notify('存档导入成功！欢迎回来～');
    } else {
      notify(res.error || '导入失败');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-[390px] bg-[#FFFDF7] rounded-[32px] p-5 shadow-2xl border-2 border-white relative max-h-[90dvh] overflow-y-auto no-scrollbar">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 className="text-lg font-extrabold text-slate-800">训练家档案与设置</h2>

        {statusMsg && (
          <div className="mt-2 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold text-center">
            {statusMsg}
          </div>
        )}

        {/* Trainer Card */}
        <div className="mt-3 bg-gradient-to-br from-sky-50 to-emerald-50 rounded-2xl p-4 border border-sky-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-rose-400 to-amber-400 border-2 border-white shadow flex items-center justify-center text-white font-black text-lg shrink-0">
              {state.trainerName.slice(0, 1).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={() => setTrainerName(nameInput)}
                  maxLength={16}
                  className="font-extrabold text-slate-800 text-base bg-white/75 px-2 py-0.5 rounded-lg border border-white focus:outline-none focus:ring-2 focus:ring-sky-300 w-36"
                />
                <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-sky-500 text-white">
                  Lv.{levelInfo.level}
                </span>
              </div>
              <div className="w-full h-2 bg-white rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((levelInfo.currentLevelXp / levelInfo.nextLevelXp) * 100)
                    )}%`,
                  }}
                />
              </div>
              <div className="text-[10px] text-slate-500 mt-1">
                XP {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} · 星尘 ✨ {state.stardust}
              </div>
            </div>
          </div>
        </div>

        {/* Bag Summary */}
        <div className="mt-3 bg-white rounded-2xl p-3.5 border border-slate-100">
          <div className="text-xs font-bold text-slate-700 mb-2">背包物品</div>
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {BALL_ORDER.map((b) => (
              <div key={b} className="bg-slate-50 rounded-xl p-1.5 flex flex-col items-center">
                <PokeballIcon type={b} size={20} />
                <span className="text-[10px] text-slate-500 mt-0.5">{BALL_CONFIGS[b].name}</span>
                <span className="text-xs font-extrabold text-slate-800">
                  {state.inventory.balls[b] ?? 0}
                </span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center mt-2">
            {BERRY_ORDER.map((br) => (
              <div key={br} className="bg-amber-50/60 rounded-xl p-1.5 flex items-center justify-center gap-1.5">
                <span className="text-sm">{BERRY_CONFIGS[br].emoji}</span>
                <span className="text-[11px] font-bold text-slate-700">
                  {BERRY_CONFIGS[br].name} ×{state.inventory.berries[br] ?? 0}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="bg-white rounded-2xl p-2.5 border border-slate-100">
            <div className="text-[10px] text-slate-400">图鉴点亮</div>
            <div className="text-sm font-extrabold text-emerald-600">{pokedexCaughtCount}/151</div>
          </div>
          <div className="bg-white rounded-2xl p-2.5 border border-slate-100">
            <div className="text-[10px] text-slate-400">累计收服</div>
            <div className="text-sm font-extrabold text-sky-600">{state.stats.totalCaught}</div>
          </div>
          <div className="bg-white rounded-2xl p-2.5 border border-slate-100">
            <div className="text-[10px] text-slate-400">闪光捕获</div>
            <div className="text-sm font-extrabold text-amber-500">{state.stats.shinyCaught}</div>
          </div>
        </div>

        {/* Audio Toggles */}
        <div className="mt-3 bg-white rounded-2xl p-3.5 border border-slate-100 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              {state.settings.sfxEnabled ? (
                <Volume2 className="w-4 h-4 text-sky-500" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>游戏音效</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                setAudioSettings(!state.settings.sfxEnabled, state.settings.bgmEnabled);
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                state.settings.sfxEnabled ? 'bg-sky-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {state.settings.sfxEnabled ? '已开启' : '已静音'}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Music className={`w-4 h-4 ${state.settings.bgmEnabled ? 'text-emerald-500' : 'text-slate-400'}`} />
              <span>轻快背景音乐</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                setAudioSettings(state.settings.sfxEnabled, !state.settings.bgmEnabled);
              }}
              className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                state.settings.bgmEnabled ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-500'
              }`}
            >
              {state.settings.bgmEnabled ? '已开启' : '已关闭'}
            </button>
          </div>
        </div>

        {/* Save Code Export / Import */}
        <div className="mt-3 bg-white rounded-2xl p-3.5 border border-slate-100">
          <div className="text-xs font-bold text-slate-700 mb-2">本地存档备份与迁移</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopySave}
              className="py-2.5 px-3 rounded-xl bg-sky-50 text-sky-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-sky-100"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>导出存档码</span>
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setShowImport((v) => !v);
              }}
              className="py-2.5 px-3 rounded-xl bg-amber-50 text-amber-700 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-100"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>导入存档码</span>
            </button>
          </div>

          {showImport && (
            <div className="mt-2.5 flex flex-col gap-2">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={3}
                placeholder="在此粘贴存档码..."
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-300"
              />
              <button
                type="button"
                onClick={handleImport}
                className="py-2 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>确认恢复存档</span>
              </button>
            </div>
          )}
        </div>

        {/* Reset Save (double confirmation) */}
        <div className="mt-3">
          {confirmResetStep === 0 ? (
            <button
              type="button"
              onClick={() => setConfirmResetStep(1)}
              className="w-full py-2.5 rounded-2xl bg-rose-50 text-rose-600 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置冒险进度</span>
            </button>
          ) : (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-center">
              <p className="text-xs font-bold text-rose-700">
                确定要清空全部图鉴和宝可梦重新开始吗？
              </p>
              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setConfirmResetStep(0)}
                  className="flex-1 py-2 rounded-xl bg-white text-slate-600 text-xs font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetSave();
                    setConfirmResetStep(0);
                    onClose();
                  }}
                  className="flex-1 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  确认重置
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
