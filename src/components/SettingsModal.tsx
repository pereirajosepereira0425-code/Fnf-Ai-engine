import { clampKeyCount, MAX_KEY_COUNT, MIN_KEY_COUNT } from '../engine/inputUtils';
import type {
  EngineSettings,
  KeybindPreset,
  KeyCount,
  ModchartPreset,
  TouchControlsMode,
  TouchLayoutMode,
} from '../engine/types';
import { Minus, Plus, X } from 'lucide-react';

interface SettingsModalProps {
  settings: EngineSettings;
  onChange: (next: EngineSettings) => void;
  onClose: () => void;
}

const KEYBIND_OPTIONS: Array<{ id: KeybindPreset; label: string }> = [
  { id: 'dfjk', label: 'D F J K (+ Arrows)' },
  { id: 'arrows', label: 'Arrows (+ DFJK)' },
  { id: 'wasd', label: 'W A S D (+ Arrows)' },
  { id: 'zxcv', label: 'Z X C V (+ Arrows)' },
];

const KEY_COUNT_OPTIONS: KeyCount[] = [1, 2, 3, 4, 6, 7, 9, 12, 16, 20];
const TOUCH_OPTIONS: Array<{ id: TouchControlsMode; label: string }> = [
  { id: 'auto', label: 'Auto (Mobile)' },
  { id: 'always', label: 'Always On' },
  { id: 'off', label: 'Off' },
];
const TOUCH_LAYOUT_OPTIONS: Array<{ id: TouchLayoutMode; label: string }> = [
  { id: 'pads', label: '🎮 Classic Pads' },
  { id: 'funkyfriday', label: '🎹 Funky Friday Columns' },
];
const MODCHART_OPTIONS: Array<{ id: ModchartPreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'wave', label: 'Wave' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'drunk', label: 'Drunk' },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Engine Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090710]/90 p-3 sm:p-4"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#161224] border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="font-display text-xl font-extrabold text-white">⚙️ Engine Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Leather / Shaggy Multi-Key Mode (1K - 20K) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="settings-keycount-range" className="font-semibold text-slate-300">
                🎹 Multi-Key Mode (1K – 20K)
              </label>
              <span data-testid="settings-keycount-value" className="font-mono-num font-extrabold text-[#ff2a6d]">
                {settings.keyCount}K
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {KEY_COUNT_OPTIONS.map((kc) => (
                <button
                  key={kc}
                  type="button"
                  data-testid={`settings-key-${kc}`}
                  onClick={() => onChange({ ...settings, keyCount: kc })}
                  className={`min-h-[38px] py-1.5 px-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    settings.keyCount === kc
                      ? 'bg-[#ff2a6d] text-white'
                      : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
                  }`}
                >
                  {kc}K
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Decrease Key Count"
                onClick={() =>
                  onChange({ ...settings, keyCount: clampKeyCount(settings.keyCount - 1) })
                }
                disabled={settings.keyCount <= MIN_KEY_COUNT}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg bg-[#211b34] text-white hover:bg-[#2c2445] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                id="settings-keycount-range"
                type="range"
                min={MIN_KEY_COUNT}
                max={MAX_KEY_COUNT}
                step={1}
                value={settings.keyCount}
                onChange={(e) => onChange({ ...settings, keyCount: clampKeyCount(e.target.value) })}
                className="w-full accent-[#ff2a6d]"
              />
              <button
                type="button"
                aria-label="Increase Key Count"
                onClick={() =>
                  onChange({ ...settings, keyCount: clampKeyCount(settings.keyCount + 1) })
                }
                disabled={settings.keyCount >= MAX_KEY_COUNT}
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg bg-[#211b34] text-white hover:bg-[#2c2445] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Touch Controls */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                📱 Touch Controls &amp; Hit Pads
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TOUCH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ ...settings, touchControls: opt.id })}
                    className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      settings.touchControls === opt.id
                        ? 'bg-[#31b0d1] text-[#0b0914]'
                        : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                🕹️ Mobile Touch Style (Classic vs Funky Friday)
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TOUCH_LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`touch-layout-${opt.id}`}
                    onClick={() => onChange({ ...settings, touchLayout: opt.id })}
                    className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      settings.touchLayout === opt.id
                        ? 'bg-[#ff2a6d] text-white'
                        : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 4K Keybinds */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              4K Keyboard Preset
            </label>
            <div className="grid grid-cols-2 gap-2">
              {KEYBIND_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...settings, keybindPreset: opt.id })}
                  className={`min-h-[44px] py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    settings.keybindPreset === opt.id
                      ? 'bg-[#31b0d1] text-[#0b0914]'
                      : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Modchart Preset */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-2">
              Strumline Modchart (Universe / V-Slice)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {MODCHART_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...settings, modchartPreset: opt.id })}
                  className={`min-h-[44px] py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    settings.modchartPreset === opt.id
                      ? 'bg-[#f9cf51] text-[#0b0914]'
                      : 'bg-[#211b34] text-slate-300 hover:bg-[#2c2445]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Gameplay & P-Slice / Universe Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                ['downscroll', 'Downscroll'],
                ['middlescroll', 'Middlescroll'],
                ['ghostTapping', 'Ghost Tapping'],
                ['noteSplashes', 'Note Splashes'],
                ['botplay', 'Botplay (Auto)'],
                ['noFail', 'Practice (No-Fail)'],
                ['playAsOpponent', 'Play Opponent Side'],
                ['matchPlayerSkill', '🎯 Match My Skill (AI)'],
                ['judgementCounter', 'Judgement HUD'],
                ['smoothHp', 'Smooth HP Bar'],
                ['muted', 'Mute Audio'],
              ] as Array<[keyof EngineSettings, string]>
            ).map(([key, label]) => {
              const active = Boolean(settings[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChange({ ...settings, [key]: !active })}
                  className={`min-h-[44px] flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2a2042] border-[#ff2a6d] text-white'
                      : 'bg-[#1c162b] border-white/10 text-slate-300 hover:bg-[#251e39]'
                  }`}
                >
                  <span>{label}</span>
                  <span className={active ? 'text-[#ff2a6d]' : 'text-slate-500'}>
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-300">Playback Rate (Universe / Kade)</span>
                <span className="font-mono-num font-bold text-[#f9cf51]">
                  {settings.playbackRate.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={settings.playbackRate}
                onChange={(e) =>
                  onChange({ ...settings, playbackRate: Number(e.target.value) })
                }
                className="w-full accent-[#f9cf51]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-300">Scroll Speed Override</span>
                <span className="font-mono-num font-bold text-[#31b0d1]">
                  {settings.scrollSpeedOverride === 0
                    ? 'Chart Default'
                    : `${settings.scrollSpeedOverride.toFixed(1)}x`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3.5}
                step={0.1}
                value={settings.scrollSpeedOverride}
                onChange={(e) =>
                  onChange({ ...settings, scrollSpeedOverride: Number(e.target.value) })
                }
                className="w-full accent-[#31b0d1]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-300">Audio Offset</span>
                <span className="font-mono-num font-bold text-[#f9cf51]">
                  {settings.audioOffsetMs} ms
                </span>
              </div>
              <input
                type="range"
                min={-200}
                max={200}
                step={5}
                value={settings.audioOffsetMs}
                onChange={(e) =>
                  onChange({ ...settings, audioOffsetMs: Number(e.target.value) })
                }
                className="w-full accent-[#f9cf51]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-300">Master Volume</span>
                <span className="font-mono-num font-bold text-white">
                  {Math.round(settings.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) =>
                  onChange({ ...settings, volume: Number(e.target.value), muted: false })
                }
                className="w-full accent-[#ff2a6d]"
              />
            </div>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-[#ff2a6d] px-6 py-2.5 font-display text-sm font-extrabold text-white hover:bg-[#ff427e] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
