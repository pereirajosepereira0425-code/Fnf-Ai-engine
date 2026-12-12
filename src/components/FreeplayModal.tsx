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
  YOUR_MIX_5252_DIGITS,
  YOUR_MIX_5252_STR,
  YOUR_MIX_MAX_DISPLAY_KEYS,
  YOUR_MIX_MIN_DISPLAY_KEYS,
  YOUR_MIX_QUINTILLION_STR,
  YOUR_MIX_ULTRA_NINES_DIGITS,
  YOUR_MIX_ULTRA_NINES_STR,
} from '../engine/inputUtils';
import type { DifficultyId, KeyCount, ParsedChart, SongCatalogEntry } from '../engine/types';
import { auth, subscribeToAuth } from '../firebase';
import { downloadRecordingUrl, type RecordingResult, type RecordQualityPreset } from '../engine/recorder';
import {
  formatFileSizeMb,
  type PreRecordedVaultStatusItem,
} from '../engine/ownerVaultCatalog';
import {
  isOwnerVaultUser,
  renderYourMix5252OfflineMp4,
  YOUR_MIX_VAULT_CLIPS,
  YOUR_MIX_VAULT_QUALITIES,
  type VaultAspectFormat,
  type VaultClipPresetId,
  type VaultRenderProgress,
} from '../engine/yourMixOfflineExporter';
import { Download, Eye, Lock, Minus, Play, Plus, Upload, X } from 'lucide-react';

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
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [vaultFormat, setVaultFormat] = useState<VaultAspectFormat>('youtube');
  const [vaultClipId, setVaultClipId] = useState<VaultClipPresetId>('drop');
  const [vaultQuality, setVaultQuality] = useState<RecordQualityPreset>('max-12k-240');
  const [vaultProgress, setVaultProgress] = useState<VaultRenderProgress | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultResult, setVaultResult] = useState<RecordingResult | null>(null);
  const [vaultFiles, setVaultFiles] = useState<PreRecordedVaultStatusItem[]>([]);
  const [vaultLoadingList, setVaultLoadingList] = useState(false);
  const [vaultBusyId, setVaultBusyId] = useState<string | null>(null);
  const [vaultPreview, setVaultPreview] = useState<{ label: string; url: string } | null>(null);
  const [showCustomExporter, setShowCustomExporter] = useState(false);
  const vaultAbortRef = useRef<AbortController | null>(null);
  const vaultPreviewUrlRef = useRef<string | null>(null);
  const isOwnerVault = isOwnerVaultUser(authEmail);

  useEffect(() => {
    return subscribeToAuth((st) => {
      setAuthEmail(st.user?.email ?? null);
    });
  }, []);

  useEffect(() => {
    if (!isOwnerVault || !auth.currentUser) {
      setVaultFiles([]);
      return;
    }
    let cancelled = false;
    setVaultLoadingList(true);
    setVaultError(null);
    auth.currentUser
      .getIdToken()
      .then((token) =>
        fetch('/api/owner-vault/list', {
          headers: { Authorization: `Bearer ${token}` },
        })
      )
      .then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || `Vault request failed (${res.status})`);
        }
        return (await res.json()) as { items: PreRecordedVaultStatusItem[] };
      })
      .then((data) => {
        if (!cancelled) setVaultFiles(data.items.filter((i) => i.available));
      })
      .catch((err) => {
        if (!cancelled) {
          setVaultError(err instanceof Error ? err.message : 'Unable to load pre-recorded vault.');
        }
      })
      .finally(() => {
        if (!cancelled) setVaultLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOwnerVault, authEmail]);

  useEffect(() => {
    return () => {
      vaultAbortRef.current?.abort();
      if (vaultPreviewUrlRef.current) {
        URL.revokeObjectURL(vaultPreviewUrlRef.current);
        vaultPreviewUrlRef.current = null;
      }
    };
  }, []);

  const handleFetchPreRecorded = async (item: PreRecordedVaultStatusItem, mode: 'download' | 'preview') => {
    if (!isOwnerVault || !auth.currentUser || vaultBusyId) return;
    setVaultError(null);
    setVaultBusyId(`${mode}:${item.id}`);
    try {
      const token = await auth.currentUser.getIdToken();
      const qs = mode === 'download' ? '?download=1' : '';
      const res = await fetch(`/api/owner-vault/download/${encodeURIComponent(item.id)}${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (mode === 'download') {
        downloadRecordingUrl(url, item.filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } else {
        if (vaultPreviewUrlRef.current) URL.revokeObjectURL(vaultPreviewUrlRef.current);
        vaultPreviewUrlRef.current = url;
        setVaultPreview({ label: `${item.clipLabel} · ${item.qualityLabel}`, url });
      }
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Could not fetch pre-recorded MP4.');
    } finally {
      setVaultBusyId(null);
    }
  };

  const handleVaultExport = async () => {
    if (!isOwnerVault || vaultProgress) return;
    setVaultError(null);
    const ac = new AbortController();
    vaultAbortRef.current = ac;
    setVaultProgress({ phase: 'loading', percent: 1, detail: 'Preparing private 60fps exporter…' });
    try {
      const res = await renderYourMix5252OfflineMp4({
        userEmail: authEmail,
        format: vaultFormat,
        clipId: vaultClipId,
        quality: vaultQuality,
        onProgress: setVaultProgress,
        signal: ac.signal,
      });
      if (vaultResult?.url) URL.revokeObjectURL(vaultResult.url);
      setVaultResult(res);
      downloadRecordingUrl(res.url, res.filename);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setVaultError(err instanceof Error ? err.message : 'Export failed. Please try Chrome or Edge.');
      }
    } finally {
      vaultAbortRef.current = null;
      setVaultProgress(null);
    }
  };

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
  const yourMixSliderPos = yourMixSpec.isHyper5252
    ? 1003
    : yourMixSpec.isQuintillion
      ? 1002
      : yourMixSpec.isUltraNines
        ? 1001
        : safeYourMixKeys >= YOUR_MIX_MAX_DISPLAY_KEYS
          ? 1000
          : safeYourMixKeys <= YOUR_MIX_MIN_DISPLAY_KEYS
            ? 0
            : Math.round(((Math.log(safeYourMixKeys) - minYourLog) / (maxYourLog - minYourLog)) * 1000);
  const sliderPosToYourMixKeys = (pos: number): number | string => {
    if (pos >= 1003) return YOUR_MIX_5252_STR;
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
                          !yourMixSpec.isUltraNines && !yourMixSpec.isQuintillion && !yourMixSpec.isHyper5252 && safeYourMixKeys === preset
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
                      className={`min-h-[36px] py-1 px-2 rounded-lg text-[11px] font-extrabold font-mono-num transition-colors cursor-pointer ${
                        yourMixSpec.isQuintillion
                          ? 'bg-gradient-to-r from-[#b91c1c] via-[#9333ea] to-[#dc2626] text-white border border-[#fde047] shadow-[0_0_16px_rgba(244,63,94,0.8)]'
                          : 'bg-[#2e0c1f] text-[#fde68a] border border-[#f59e0b]/40 hover:bg-[#4a122e]'
                      }`}
                    >
                      ⚡ 777d · 3×N · 30×BPM
                    </button>
                    <button
                      type="button"
                      data-testid="yourmix-preset-5252"
                      onClick={() => onChangeYourMixKeys?.(YOUR_MIX_5252_STR)}
                      className={`col-span-2 sm:col-span-3 min-h-[38px] py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold font-mono-num transition-colors cursor-pointer ${
                        yourMixSpec.isHyper5252
                          ? 'bg-gradient-to-r from-[#dc2626] via-[#ec4899] to-[#7c3aed] text-white border border-[#67e8f9] shadow-[0_0_18px_rgba(236,72,153,0.85)]'
                          : 'bg-[#2a0a24] text-[#f5d0fe] border border-[#ec4899]/45 hover:bg-[#421039]'
                      }`}
                    >
                      🌌 5,252-Digit Keys (5 &amp; 2s) · 20× BPM · 180 Mod Mechanics
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      id="freeplay-yourmix-keycount-range"
                      data-testid="yourmix-key-slider"
                      type="range"
                      min={0}
                      max={1003}
                      step={1}
                      value={yourMixSliderPos}
                      onChange={(e) =>
                        onChangeYourMixKeys?.(sliderPosToYourMixKeys(Number(e.target.value)))
                      }
                      className="w-full accent-[#dc2626]"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-400">
                      Exact Keys (21 – {YOUR_MIX_5252_DIGITS.toLocaleString('en-US')} digits):
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      data-testid="yourmix-key-input"
                      aria-label="Your Mix Exact Key Count"
                      value={yourMixSpec.rawDigitsStr}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^\d]/g, '').slice(0, YOUR_MIX_5252_DIGITS);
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

                  {isOwnerVault && (
                    <div
                      data-testid="owner-yourmix-vault"
                      className="mt-2.5 rounded-xl border border-[#38bdf8]/45 bg-gradient-to-br from-[#0e1022]/95 via-[#1c0c29]/95 to-[#290917]/95 p-3 space-y-2.5 shadow-[0_0_20px_rgba(56,189,248,0.2)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#7dd3fc] tracking-wide">
                          <Lock className="w-3.5 h-3.5 text-[#f472b6]" />
                          Private Pre-Recorded Vault · 5,252d Botplay
                        </span>
                        <span className="text-[10px] font-mono-num font-bold text-[#f9a8d4]">OWNER ONLY</span>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setVaultFormat('youtube')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                            vaultFormat === 'youtube'
                              ? 'bg-[#dc2626] text-white border border-[#fca5a5]'
                              : 'bg-black/40 text-slate-300 border border-white/10 hover:bg-white/10'
                          }`}
                        >
                          📺 YouTube 16:9 ({vaultFiles.filter((f) => f.format === 'youtube').length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setVaultFormat('tiktok')}
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                            vaultFormat === 'tiktok'
                              ? 'bg-[#ec4899] text-white border border-[#67e8f9]'
                              : 'bg-black/40 text-slate-300 border border-white/10 hover:bg-white/10'
                          }`}
                        >
                          📱 TikTok 9:16 ({vaultFiles.filter((f) => f.format === 'tiktok').length})
                        </button>
                      </div>

                      {vaultPreview && (
                        <div className="rounded-lg overflow-hidden border border-[#38bdf8]/50 bg-black space-y-1 p-1.5">
                          <div className="flex items-center justify-between text-[10px] font-bold text-[#7dd3fc] px-1">
                            <span className="truncate">🎬 {vaultPreview.label}</span>
                            <button
                              type="button"
                              onClick={() => {
                                if (vaultPreviewUrlRef.current) {
                                  URL.revokeObjectURL(vaultPreviewUrlRef.current);
                                  vaultPreviewUrlRef.current = null;
                                }
                                setVaultPreview(null);
                              }}
                              className="text-slate-300 hover:text-white cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <video
                            src={vaultPreview.url}
                            controls
                            autoPlay
                            playsInline
                            className="w-full max-h-52 rounded bg-black object-contain"
                          />
                        </div>
                      )}

                      <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                        {vaultLoadingList ? (
                          <p className="text-[10px] font-mono-num text-slate-300 py-2 text-center">
                            Unlocking private MP4 vault…
                          </p>
                        ) : (
                          vaultFiles
                            .filter((item) => item.format === vaultFormat)
                            .map((item) => {
                              const isDl = vaultBusyId === `download:${item.id}`;
                              const isPv = vaultBusyId === `preview:${item.id}`;
                              return (
                                <div
                                  key={item.id}
                                  title={item.description}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-black/45 border border-white/10 px-2 py-1.5"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[10.5px] font-extrabold text-white truncate">
                                        {item.clipLabel}
                                      </span>
                                      <span className="text-[9.5px] font-mono-num font-bold text-[#67e8f9] shrink-0">
                                        {item.qualityLabel}
                                      </span>
                                    </div>
                                    <div className="text-[9.5px] font-mono-num text-slate-400">
                                      {item.badge} · {formatFileSizeMb(item.sizeBytes)} · 0ms sync MP4
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={Boolean(vaultBusyId)}
                                      onClick={() => void handleFetchPreRecorded(item, 'preview')}
                                      title="Preview MP4"
                                      className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 text-slate-100 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Eye className="w-3 h-3" />
                                      {isPv ? '…' : 'Play'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(vaultBusyId)}
                                      onClick={() => void handleFetchPreRecorded(item, 'download')}
                                      className="px-2.5 py-1 rounded-md bg-gradient-to-r from-[#0284c7] to-[#db2777] hover:brightness-110 disabled:opacity-50 text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Download className="w-3 h-3" />
                                      {isDl ? 'Saving…' : 'MP4'}
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                        )}
                      </div>

                      <div className="pt-1 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => setShowCustomExporter((v) => !v)}
                          className="w-full text-left text-[10px] font-bold text-slate-300 hover:text-[#7dd3fc] cursor-pointer"
                        >
                          {showCustomExporter ? '▾' : '▸'} Custom browser renderer (Full 2:56 song / auto max up to 12K 240)
                        </button>
                        {showCustomExporter && (
                          <div className="mt-2 space-y-1.5">
                            <div className="grid grid-cols-3 gap-1">
                              {YOUR_MIX_VAULT_CLIPS.map((clip) => (
                                <button
                                  key={clip.id}
                                  type="button"
                                  disabled={Boolean(vaultProgress)}
                                  title={clip.description}
                                  onClick={() => setVaultClipId(clip.id)}
                                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer truncate ${
                                    vaultClipId === clip.id
                                      ? 'bg-[#38bdf8]/25 text-[#e0f2fe] border border-[#38bdf8]'
                                      : 'bg-black/35 text-slate-300 border border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  {clip.label}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-4 gap-1">
                              {YOUR_MIX_VAULT_QUALITIES.map((q) => (
                                <button
                                  key={q.id}
                                  type="button"
                                  disabled={Boolean(vaultProgress)}
                                  onClick={() => setVaultQuality(q.id)}
                                  className={`py-1 px-1 rounded-lg text-[9.5px] font-extrabold font-mono-num transition-colors cursor-pointer truncate ${
                                    vaultQuality === q.id
                                      ? 'bg-[#f472b6]/30 text-white border border-[#f472b6]'
                                      : 'bg-black/35 text-slate-300 border border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  {q.label}
                                </button>
                              ))}
                            </div>

                            {vaultProgress ? (
                              <div className="space-y-1.5">
                                <div className="w-full h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
                                  <div
                                    className="h-full bg-gradient-to-r from-[#38bdf8] via-[#ec4899] to-[#facc15] transition-all duration-150"
                                    style={{ width: `${vaultProgress.percent}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num text-slate-200">
                                  <span className="truncate">{vaultProgress.detail}</span>
                                  <button
                                    type="button"
                                    onClick={() => vaultAbortRef.current?.abort()}
                                    className="px-2 py-0.5 rounded bg-red-600/80 hover:bg-red-500 text-white font-bold shrink-0 cursor-pointer"
                                  >
                                    Cancel ({vaultProgress.percent}%)
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid="owner-vault-export-btn"
                                  onClick={handleVaultExport}
                                  className="flex-1 min-h-[32px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10.5px] font-extrabold px-3 py-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Render Custom MP4 Locally
                                </button>
                                {vaultResult && (
                                  <button
                                    type="button"
                                    onClick={() => downloadRecordingUrl(vaultResult.url, vaultResult.filename)}
                                    title={`Re-download ${vaultResult.filename}`}
                                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-extrabold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {vaultError && (
                        <p className="text-[10px] font-semibold text-rose-300">{vaultError}</p>
                      )}
                    </div>
                  )}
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
