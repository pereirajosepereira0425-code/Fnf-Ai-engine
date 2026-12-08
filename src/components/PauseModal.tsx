import { resolveYourMixKeySpec } from '../engine/inputUtils';
import type { EngineSettings, KeyCount } from '../engine/types';
import { Play, RotateCcw, Music2, Grid3X3, SlidersHorizontal, LogOut } from 'lucide-react';

interface PauseModalProps {
  songName: string;
  difficulty: string;
  yourMixDisplayKeys?: string;
  settings: EngineSettings;
  onUpdateSettings: (next: EngineSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenFreeplay: () => void;
  onOpenEditor: () => void;
  onOpenSettings: () => void;
  onExitToTitle: () => void;
}

export function PauseModal({
  songName,
  difficulty,
  yourMixDisplayKeys,
  settings,
  onUpdateSettings,
  onResume,
  onRestart,
  onOpenFreeplay,
  onOpenEditor,
  onOpenSettings,
  onExitToTitle,
}: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/85 p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-[#161224] border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4 sm:space-y-5">
        <div>
          <p className="text-xs font-semibold text-[#31b0d1] uppercase tracking-wider">Paused</p>
          <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
            {songName}
          </h2>
          <p className="text-xs text-slate-400 capitalize">
            {difficulty} · {yourMixDisplayKeys ? `${resolveYourMixKeySpec(yourMixDisplayKeys).compactBadgeStr}K` : `${settings.keyCount}K`} · {settings.playbackRate.toFixed(2)}x
          </p>
        </div>

        {/* Quick Toggles */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, downscroll: !settings.downscroll })}
            className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              settings.downscroll
                ? 'bg-[#31b0d1] text-[#0b0914]'
                : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
            }`}
          >
            Down: {settings.downscroll ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, botplay: !settings.botplay })}
            className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              settings.botplay
                ? 'bg-[#f9cf51] text-[#0b0914]'
                : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
            }`}
          >
            Bot: {settings.botplay ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ ...settings, noFail: !settings.noFail })}
            className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              settings.noFail
                ? 'bg-[#28d07d] text-[#0b0914]'
                : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
            }`}
          >
            No-Fail: {settings.noFail ? 'On' : 'Off'}
          </button>
        </div>

        {/* Quick Key-Count Switch (hidden during unlocked Your Mix hyper-key mode) */}
        {!yourMixDisplayKeys && (
          <div className="grid grid-cols-6 gap-1.5">
            {([4, 6, 7, 9, 12, 20] as KeyCount[]).map((kc) => (
              <button
                key={kc}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, keyCount: kc })}
                className={`min-h-[40px] rounded-lg text-xs font-extrabold cursor-pointer ${
                  settings.keyCount === kc
                    ? 'bg-[#ff2a6d] text-white'
                    : 'bg-[#1f1833] text-slate-300 hover:bg-[#2a2144]'
                }`}
              >
                {kc}K
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2a6d] py-3 px-4 font-display text-base font-extrabold text-white shadow-[0_4px_0_#9e0b3a] hover:bg-[#ff427e] transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#31b0d1]" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={onOpenFreeplay}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <Music2 className="w-4 h-4 text-[#f9cf51]" />
              <span>Freeplay</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenEditor}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <Grid3X3 className="w-4 h-4 text-slate-300" />
              <span>Song Maker</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-300" />
              <span>Settings</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onExitToTitle}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-transparent py-2.5 px-4 text-sm font-semibold text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Back to Title</span>
          </button>
        </div>
      </div>
    </div>
  );
}
