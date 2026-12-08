import { useEffect, useRef, useState } from 'react';
import { SONGS_CATALOG } from '../engine/songsCatalog';
import { loadGameplayIcon } from '../engine/assetLoader';
import { parseLegacyFNFChart, parseVSliceChart } from '../engine/chartParser';
import {
  clampKeyCount,
  clampYourMixDisplayKeys,
  MAX_KEY_COUNT,
  MIN_KEY_COUNT,
  resolveYourMixKeySpec,
  YOUR_MIX_777_DIGITS,
  YOUR_MIX_MAX_DISPLAY_KEYS,
  YOUR_MIX_MIN_DISPLAY_KEYS,
  YOUR_MIX_QUINTILLION_STR,
  YOUR_MIX_ULTRA_NINES_DIGITS,
  YOUR_MIX_ULTRA_NINES_STR,
} from '../engine/inputUtils';
import type { DifficultyId, KeyCount, ParsedChart, SongCatalogEntry } from '../engine/types';
import { Minus, Play, Plus, Upload, X } from 'lucide-react';

interface FreeplayModalProps {
  selectedSong: SongCatalogEntry;
  selectedDifficulty: DifficultyId;
  selectedVariation: string;
  keyCount: KeyCount;
  yourMixKeys?: number | string;
  onChangeKeyCount: (kc: KeyCount) => void;
  onChangeYourMixKeys?: (keys: number | string) => void;
  onSelectSong: (song: SongCatalogEntry, difficulty: DifficultyId, variation: string) => void;
  onPlaySong: (song: SongCatalogEntry, difficulty: DifficultyId, variation: string) => void;
  onPlayCustomChart: (chart: ParsedChart, audioFiles: { inst?: File; voices?: File }) => void;
  onStartRandomizer: () => void;
  onClose: () => void;
}

function SongIconCanvas({ song }: { song: SongCatalogEntry }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '180px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    loadGameplayIcon(song.opponentId, song.iconConfig, song.iconId).then((icon) => {
      if (!alive || !icon) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, 40, 40);
      const halfW = icon.width >= icon.height * 1.6 ? icon.width / 2 : icon.width;
      const sc = Math.min(36 / halfW, 36 / icon.height);
      const dw = halfW * sc;
      const dh = icon.height * sc;
      ctx.drawImage(icon, 0, 0, halfW, icon.height, (40 - dw) / 2, (40 - dh) / 2, dw, dh);
    });
    return () => {
      alive = false;
    };
  }, [song.iconConfig, song.iconId, song.opponentId, visible]);

  return (
    <canvas
      ref={canvasRef}
      width={40}
      height={40}
      aria-hidden="true"
      className="w-10 h-10 block"
    />
  );
}

function formatDiffLabel(diff: DifficultyId): string {
  if (diff === 'nightmare') return 'NIGHT';
  return diff.toUpperCase();
}

function formatVariationLabel(v: string): string {
  if (v === 'pico') return '🎯 Pico Mix';
  if (v === 'erect') return '⚡ Erect';
  if (v === 'bf') return '🎤 BF Mix';
  if (v === 'your') return '👁️ Your Mix';
  return 'Default';
}

function formatFilterTabLabel(tab: string): string {
  if (tab === 'all') return 'All';
  if (tab === 'collab') return '🔥 Spaghetti Collab';
  if (tab === 'mods') return '🧩 All Mods';
  if (tab === 'mod-indiecross') return '😈 Indie Cross';
  if (tab === 'mod-cruelwhispers') return '🌀 Cruel Whispers';
  if (tab === 'mod-davebambi') return '🌽 Dave & Bambi';
  if (tab === 'mod-babs') return '🐴 Babs Seed';
  if (tab === 'mod-sonic') return '🦔 Carlos Sonic.exe';
  if (tab === 'mod-whitty') return '💣 Whitty';
  if (tab === 'mod-shaggy') return '⚡ Shaggy';
  if (tab === 'mod-tricky') return '🤡 Tricky';
  if (tab === 'mod-garcello') return '💨 Garcello';
  if (tab === 'weekend1') return '🔥 Weekend 1';
  return tab;
}

export function FreeplayModal({
  selectedSong,
  selectedDifficulty,
  selectedVariation,
  keyCount,
  yourMixKeys = YOUR_MIX_MAX_DISPLAY_KEYS,
  onChangeKeyCount,
  onChangeYourMixKeys,
  onSelectSong,
  onPlaySong,
  onPlayCustomChart,
  onStartRandomizer,
  onClose,
}: FreeplayModalProps) {
  const [activeSong, setActiveSong] = useState<SongCatalogEntry>(selectedSong);
  const [difficulty, setDifficulty] = useState<DifficultyId>(selectedDifficulty);
  const [variation, setVariation] = useState<string>(selectedVariation);
  const [weekFilter, setWeekFilter] = useState<string>('all');
  const [importError, setImportError] = useState<string | null>(null);
  const [customJsonFile, setCustomJsonFile] = useState<File | null>(null);
  const [customInstFile, setCustomInstFile] = useState<File | null>(null);
  const [customVoicesFile, setCustomVoicesFile] = useState<File | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const rawWeeks = Array.from(new Set(SONGS_CATALOG.map((s) => s.weekId)));
  const filterTabs = ['all', 'collab', 'mods', ...rawWeeks.filter((w) => w !== 'collab')];

  const filteredSongs = SONGS_CATALOG.filter((s) => {
    if (weekFilter === 'all') return true;
    if (weekFilter === 'collab') return s.category === 'collab';
    if (weekFilter === 'mods') return s.category === 'mod';
    return s.weekId === weekFilter;
  });

  const handleSelectDifficulty = (diff: DifficultyId) => {
    let nextVar = variation;
    if (diff === 'erect' || diff === 'nightmare') {
      nextVar = activeSong.variations.includes('erect') ? 'erect' : variation;
    } else if (nextVar === 'erect') {
      nextVar = 'default';
    }
    setDifficulty(diff);
    setVariation(nextVar);
    onSelectSong(activeSong, diff, nextVar);
  };

  const handleSelectVariation = (v: string) => {
    let nextDiff = difficulty;
    if (v === 'erect') {
      if (nextDiff !== 'erect' && nextDiff !== 'nightmare') {
        nextDiff = activeSong.difficulties.includes('nightmare') ? 'nightmare' : 'erect';
      }
    } else if (nextDiff === 'erect' || nextDiff === 'nightmare') {
      nextDiff = activeSong.difficulties.includes('hard')
        ? 'hard'
        : activeSong.difficulties.includes('normal')
          ? 'normal'
          : activeSong.difficulties[0];
    }
    setVariation(v);
    setDifficulty(nextDiff);
    if (activeSong.id === 'sonibuild36' && v === 'your' && onChangeYourMixKeys) {
      onChangeYourMixKeys(resolveYourMixKeySpec(yourMixKeys).isUltraNines ? YOUR_MIX_ULTRA_NINES_STR : clampYourMixDisplayKeys(yourMixKeys));
    }
    onSelectSong(activeSong, nextDiff, v);
  };

  const handleSelectSong = (song: SongCatalogEntry) => {
    const nextVar = song.variations.includes(variation) ? variation : 'default';
    const nextDiff = song.difficulties.includes(difficulty)
      ? difficulty
      : song.difficulties.includes('normal')
        ? 'normal'
        : song.difficulties[0];
    setActiveSong(song);
    setVariation(nextVar);
    setDifficulty(nextDiff);
    if (song.githubMod?.keyCountOverride) {
      onChangeKeyCount(song.githubMod.keyCountOverride);
    }
    onSelectSong(song, nextDiff, nextVar);
  };

  const handleImportSubmit = async () => {
    if (!customJsonFile) {
      setImportError('Select a .json chart file first.');
      return;
    }
    try {
      const text = await customJsonFile.text();
      const raw = JSON.parse(text);
      let parsed: ParsedChart;
      if (raw.song && Array.isArray(raw.song.notes)) {
        parsed = parseLegacyFNFChart(raw, difficulty);
      } else if (raw.notes) {
        parsed = parseVSliceChart(
          customJsonFile.name.replace(/\.json$/i, ''),
          { songName: customJsonFile.name.replace(/\.json$/i, '') },
          raw,
          difficulty
        );
      } else {
        setImportError('Unrecognized chart JSON format. Expected V-Slice or Psych/Base FNF JSON.');
        return;
      }
      setImportError(null);
      onPlayCustomChart(parsed, {
        inst: customInstFile || undefined,
        voices: customVoicesFile || undefined,
      });
    } catch {
      setImportError('Could not parse JSON file.');
    }
  };

  const isSoniYourMix = activeSong.id === 'sonibuild36' && variation === 'your';
  const yourMixSpec = resolveYourMixKeySpec(yourMixKeys);
  const safeYourMixKeys = yourMixSpec.numericClamp;
  const activeModeKeys = activeSong.githubMod?.keyCountOverride || keyCount;
  const displayKeyLabel = isSoniYourMix
    ? `${yourMixSpec.compactBadgeStr}K`
    : `${activeModeKeys}K`;

  const minYourLog = Math.log(YOUR_MIX_MIN_DISPLAY_KEYS);
  const maxYourLog = Math.log(YOUR_MIX_MAX_DISPLAY_KEYS);
  const yourMixSliderPos = yourMixSpec.isQuintillion
    ? 1002
    : yourMixSpec.isUltraNines
      ? 1001
      : safeYourMixKeys >= YOUR_MIX_MAX_DISPLAY_KEYS
        ? 1000
        : safeYourMixKeys <= YOUR_MIX_MIN_DISPLAY_KEYS
          ? 0
          : Math.round(((Math.log(safeYourMixKeys) - minYourLog) / (maxYourLog - minYourLog)) * 1000);
  const sliderPosToYourMixKeys = (pos: number): number | string => {
    if (pos >= 1002) return YOUR_MIX_QUINTILLION_STR;
    if (pos >= 1001) return YOUR_MIX_ULTRA_NINES_STR;
    if (pos >= 1000) return YOUR_MIX_MAX_DISPLAY_KEYS;
    if (pos <= 0) return YOUR_MIX_MIN_DISPLAY_KEYS;
    return clampYourMixDisplayKeys(Math.round(Math.exp(minYourLog + (pos / 1000) * (maxYourLog - minYourLog))));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Freeplay Song Selector"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090710]/90 p-2.5 sm:p-4 md:p-8"
    >
      <div className="w-full max-w-5xl max-h-[92vh] md:max-h-[88vh] flex flex-col rounded-2xl bg-[#161224] border border-white/12 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white truncate">
              🎵 Freeplay Tracklist
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              Official FNF · NIGHT &amp; Pico Mixes · LE SSERAFIM Collab · GitHub Classic Mods
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="freeplay-randomizer-btn"
              onClick={onStartRandomizer}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#db2777] px-3 sm:px-4 py-2 text-xs font-extrabold text-white hover:brightness-110 transition-all whitespace-nowrap cursor-pointer"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="2.2" />
                <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
                <circle cx="15.5" cy="15.5" r="1.5" fill="currentColor" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
              </svg>
              <span>🎲 Randomize</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Freeplay"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category & Week Filter Tabs */}
        <div className="flex items-center gap-1.5 px-4 sm:px-6 py-2.5 border-b border-white/10 overflow-x-auto bg-[#120e1e]">
          {filterTabs.map((tab) => {
            const label = formatFilterTabLabel(tab);
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setWeekFilter(tab)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold capitalize whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  weekFilter === tab
                    ? 'bg-[#ff2a6d] text-white'
                    : 'bg-[#1e1830] text-slate-300 hover:bg-[#2a2242]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Body (scrollable on mobile, split pane on desktop) */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-y-auto md:overflow-hidden">
          {/* Song List */}
          <div className="md:col-span-7 md:overflow-y-auto p-3 sm:p-4 space-y-2 border-b md:border-b-0 md:border-r border-white/10">
            {filteredSongs.map((song) => {
              const isSelected = song.id === activeSong.id;
              const hasNight = song.difficulties.includes('nightmare');
              const hasPico = song.variations.includes('pico');
              return (
                <button
                  key={song.id}
                  type="button"
                  data-testid={`song-row-${song.id}`}
                  onClick={() => handleSelectSong(song)}
                  className={`min-h-[56px] w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#2a2042] border border-[#ff2a6d]'
                      : 'bg-[#1b162b] border border-transparent hover:bg-[#221c36]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-[#0e0b16]"
                      style={{ borderColor: song.opponentColor, borderWidth: 2 }}
                    >
                      <SongIconCanvas song={song} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-base font-bold text-white truncate">
                        {song.name}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {song.opponentName} · {song.bpm} BPM
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {song.category === 'collab' && (
                      <span className="px-2 py-0.5 rounded bg-[#ff477e]/20 text-[#ff70a6] text-[10px] font-extrabold">
                        COLLAB
                      </span>
                    )}
                    {song.category === 'mod' && (
                      <span className="px-2 py-0.5 rounded bg-[#f9cf51]/20 text-[#f9cf51] text-[10px] font-extrabold">
                        MOD
                      </span>
                    )}
                    {hasPico && (
                      <span className="px-1.5 py-0.5 rounded bg-[#b7d855]/20 text-[#b7d855] text-[10px] font-extrabold">
                        PICO
                      </span>
                    )}
                    {hasNight && (
                      <span className="px-1.5 py-0.5 rounded bg-[#a855f7]/25 text-[#d8b4fe] text-[10px] font-extrabold">
                        NIGHT
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Panel: Selected Song Controls & Custom Chart Import */}
          <div className="md:col-span-5 p-4 sm:p-6 flex flex-col justify-between gap-5 md:overflow-y-auto bg-[#130f20]">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-400 mb-0.5">
                  {activeSong.weekName}
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                  {activeSong.name}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  vs {activeSong.opponentName} · {activeSong.bpm} BPM · {activeSong.artist}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Difficulty (incl. ERECT &amp; NIGHT)
                </label>
                <div className="flex flex-wrap gap-2">
                  {activeSong.difficulties.map((diff) => {
                    const active = difficulty === diff;
                    const isNight = diff === 'nightmare';
                    const isErect = diff === 'erect';
                    return (
                      <button
                        key={diff}
                        type="button"
                        data-testid={`diff-${diff}`}
                        onClick={() => handleSelectDifficulty(diff)}
                        className={`min-h-[42px] flex-1 min-w-[78px] py-2 px-3 rounded-lg text-xs font-extrabold uppercase transition-colors cursor-pointer ${
                          active
                            ? isNight
                              ? 'bg-[#a855f7] text-white shadow-[0_0_12px_rgba(168,85,247,0.45)]'
                              : isErect
                                ? 'bg-[#ff2a6d] text-white'
                                : 'bg-[#31b0d1] text-[#0b0914]'
                            : isNight
                              ? 'bg-[#241638] text-[#d8b4fe] border border-[#a855f7]/35 hover:bg-[#321e4d]'
                              : 'bg-[#1e1830] text-slate-300 hover:bg-[#2a2242]'
                        }`}
                      >
                        {formatDiffLabel(diff)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeSong.variations.length > 1 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Remix / Character Mix Variation
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {activeSong.variations.map((v) => {
                      const active = variation === v;
                      const isPico = v === 'pico';
                      const isYour = v === 'your';
                      return (
                        <button
                          key={v}
                          type="button"
                          data-testid={`var-${v}`}
                          onClick={() => handleSelectVariation(v)}
                          className={`min-h-[40px] py-2 px-3.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                            active
                              ? isPico
                                ? 'bg-[#b7d855] text-[#0b0914]'
                                : isYour
                                  ? 'bg-[#dc2626] text-white shadow-[0_0_12px_rgba(220,38,38,0.5)]'
                                  : 'bg-[#f9cf51] text-[#0b0914]'
                              : isPico
                                ? 'bg-[#1e2816] text-[#b7d855] border border-[#b7d855]/30 hover:bg-[#27361d]'
                                : isYour
                                  ? 'bg-[#2a0c12] text-[#fca5a5] border border-[#dc2626]/40 hover:bg-[#3b111a]'
                                  : 'bg-[#1e1830] text-slate-300 hover:bg-[#2a2242]'
                          }`}
                        >
                          {formatVariationLabel(v)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {isSoniYourMix ? (
                <div
                  data-testid="yourmix-key-scroller"
                  className="space-y-2.5 rounded-xl border border-[#dc2626]/45 bg-[#1b0910]/90 p-3 shadow-[0_0_20px_rgba(220,38,38,0.2)]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="freeplay-yourmix-keycount-range"
                      className="font-extrabold text-[#fca5a5]"
                    >
                      👁️ Your Mix Hyper-Key Scroller (Unlocked)
                    </label>
                    <span
                      data-testid="yourmix-key-readout"
                      className="font-mono-num font-extrabold text-[#ff4d6d]"
                    >
                      {displayKeyLabel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {[128, 10_000, 100_000_000, YOUR_MIX_MAX_DISPLAY_KEYS].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`yourmix-preset-${preset}`}
                        onClick={() => onChangeYourMixKeys?.(preset)}
                        className={`min-h-[36px] py-1 px-2 rounded-lg text-[11px] font-extrabold font-mono-num transition-colors cursor-pointer ${
                          !yourMixSpec.isUltraNines && safeYourMixKeys === preset
                            ? 'bg-[#dc2626] text-white shadow-[0_0_10px_rgba(220,38,38,0.5)]'
                            : 'bg-[#2a1019] text-[#fca5a5] hover:bg-[#3d1623]'
                        }`}
                      >
                        {preset.toLocaleString('en-US')}K
                      </button>
                    ))}
                    <button
                      type="button"
                      data-testid="yourmix-preset-999max"
                      onClick={() => onChangeYourMixKeys?.(YOUR_MIX_ULTRA_NINES_STR)}
                      className={`min-h-[36px] py-1 px-2 rounded-lg text-[11px] font-extrabold font-mono-num transition-colors cursor-pointer ${
                        yourMixSpec.isUltraNines
                          ? 'bg-gradient-to-r from-[#dc2626] to-[#991b1b] text-white border border-[#ff8fa3] shadow-[0_0_14px_rgba(220,38,38,0.7)]'
                          : 'bg-[#360d18] text-[#ffd6de] border border-[#dc2626]/40 hover:bg-[#4d1323]'
                      }`}
                    >
                      999...9K ({YOUR_MIX_ULTRA_NINES_DIGITS}×9)
                    </button>
                    <button
                      type="button"
                      data-testid="yourmix-preset-959q"
                      onClick={() => onChangeYourMixKeys?.(YOUR_MIX_QUINTILLION_STR)}
                      className={`sm:col-span-2 min-h-[36px] py-1 px-2 rounded-lg text-[11px] font-extrabold font-mono-num transition-colors cursor-pointer ${
                        yourMixSpec.isQuintillion
                          ? 'bg-gradient-to-r from-[#b91c1c] via-[#9333ea] to-[#dc2626] text-white border border-[#fde047] shadow-[0_0_16px_rgba(244,63,94,0.8)]'
                          : 'bg-[#2e0c1f] text-[#fde68a] border border-[#f59e0b]/40 hover:bg-[#4a122e]'
                      }`}
                    >
                      ⚡ 777-Digit Keys · 3× Notes · 30× BPM · 80× Mech
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      id="freeplay-yourmix-keycount-range"
                      data-testid="yourmix-key-slider"
                      type="range"
                      min={0}
                      max={1002}
                      step={1}
                      value={yourMixSliderPos}
                      onChange={(e) =>
                        onChangeYourMixKeys?.(sliderPosToYourMixKeys(Number(e.target.value)))
                      }
                      className="w-full accent-[#dc2626]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-400">Exact Keys (21 – {YOUR_MIX_777_DIGITS} digits):</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      data-testid="yourmix-key-input"
                      aria-label="Your Mix Exact Key Count"
                      value={yourMixSpec.rawDigitsStr}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^\d]/g, '').slice(0, YOUR_MIX_777_DIGITS);
                        if (!clean) {
                          onChangeYourMixKeys?.(YOUR_MIX_MIN_DISPLAY_KEYS);
                        } else if (clean.length > 10) {
                          onChangeYourMixKeys?.(clean);
                        } else {
                          onChangeYourMixKeys?.(clampYourMixDisplayKeys(clean));
                        }
                      }}
                      className="w-44 rounded-lg bg-[#12060b] border border-[#dc2626]/40 px-2.5 py-1 text-right font-mono-num font-bold text-white outline-none focus:border-[#ff4d6d]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="freeplay-keycount-range" className="font-semibold text-slate-400">
                      🎹 Key Mode (1K – 20K Mania)
                    </label>
                    <span className="font-mono-num font-extrabold text-[#c24b99]">
                      {displayKeyLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                    {([4, 6, 7, 9, 12, 16, 20] as KeyCount[]).map((kc) => (
                      <button
                        key={kc}
                        type="button"
                        data-testid={`freeplay-key-${kc}`}
                        onClick={() => onChangeKeyCount(kc)}
                        className={`min-h-[38px] py-1 px-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                          activeModeKeys === kc
                            ? 'bg-[#c24b99] text-white'
                            : 'bg-[#1e1830] text-slate-300 hover:bg-[#2a2242]'
                        }`}
                      >
                        {kc}K
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease Key Mode"
                      onClick={() => onChangeKeyCount(clampKeyCount(activeModeKeys - 1))}
                      disabled={activeModeKeys <= MIN_KEY_COUNT}
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1e1830] text-white hover:bg-[#2a2242] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      id="freeplay-keycount-range"
                      type="range"
                      min={MIN_KEY_COUNT}
                      max={MAX_KEY_COUNT}
                      step={1}
                      value={activeModeKeys}
                      onChange={(e) => onChangeKeyCount(clampKeyCount(e.target.value))}
                      className="w-full accent-[#c24b99]"
                    />
                    <button
                      type="button"
                      aria-label="Increase Key Mode"
                      onClick={() => onChangeKeyCount(clampKeyCount(activeModeKeys + 1))}
                      disabled={activeModeKeys >= MAX_KEY_COUNT}
                      className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg bg-[#1e1830] text-white hover:bg-[#2a2242] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                data-testid="freeplay-play-btn"
                onClick={() => onPlaySong(activeSong, difficulty, variation)}
                className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2a6d] py-3.5 px-5 font-display text-base font-extrabold text-white shadow-[0_4px_0_#9e0b3a] hover:bg-[#ff427e] transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>
                  Play {activeSong.name} ({formatDiffLabel(difficulty)}
                  {variation !== 'default' ? ` · ${variation.toUpperCase()}` : ''} · {displayKeyLabel})
                </span>
              </button>
            </div>

            {/* Custom Chart Loader */}
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="text-xs font-bold text-slate-300">
                Import Custom Chart (.json + Audio)
              </div>
              <div className="space-y-2 text-xs">
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json"
                  onChange={(e) => setCustomJsonFile(e.target.files?.[0] || null)}
                  className="block w-full text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-[#261f3b] file:text-white file:font-semibold hover:file:bg-[#33294f]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-slate-400 block mb-1">Inst (.mp3/.ogg)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => setCustomInstFile(e.target.files?.[0] || null)}
                      className="block w-full text-[11px] text-slate-300"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-400 block mb-1">Voices (optional)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => setCustomVoicesFile(e.target.files?.[0] || null)}
                      className="block w-full text-[11px] text-slate-300"
                    />
                  </label>
                </div>
              </div>
              {importError && <p className="text-xs text-[#ff5c8a]">{importError}</p>}
              <button
                type="button"
                onClick={handleImportSubmit}
                className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#221c35] py-2.5 px-4 text-xs font-bold text-white border border-white/10 hover:bg-[#2e2647] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#31b0d1]" />
                <span>Load Custom Chart</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
