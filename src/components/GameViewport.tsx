import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getKeyLaneSpecs,
  mapStripXToLane,
  resolveYourMixKeySpec,
  YOUR_MIX_MAX_ENGINE_LANES,
} from '../engine/inputUtils';
import type {
  KeybindPreset,
  KeyCount,
  NoteDirection,
  PlayStats,
  TouchControlsMode,
  TouchLayoutMode,
} from '../engine/types';
import { Pause, RotateCcw, Volume2, VolumeX, Download } from 'lucide-react';
import { BEAT_BATTLE_EMOTES } from '../engine/multiplayerTypes';
import { formatRecDuration } from '../engine/recorder';

interface GameViewportProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  songName: string;
  difficulty: string;
  stats: PlayStats;
  muted: boolean;
  botplay: boolean;
  noFail: boolean;
  playbackRate: number;
  keyCount: KeyCount;
  keybindPreset: KeybindPreset;
  touchControls: TouchControlsMode;
  touchLayout: TouchLayoutMode;
  judgementCounter: boolean;
  isVorexStage?: boolean;
  isRecording?: boolean;
  recElapsedMs?: number;
  recordedVideoUrl?: string | null;
  onToggleRecord?: () => void;
  onDownloadRecording?: () => void;
  onSendEmote?: (emoteId: number) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onPressLane: (laneIdx: number) => void;
  onReleaseLane: (laneIdx: number) => void;
  onTriggerDodge?: () => void;
  onTriggerAttack?: () => void;
  onVorexAction?: (action: 'jump' | 'duck', held: boolean) => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function ArrowIcon({ dir, color, diamond }: { dir: NoteDirection; color: string; diamond?: boolean }) {
  if (diamond) {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2L22 12L12 22L2 12Z" fill={color} stroke="#0b0914" strokeWidth="2" />
      </svg>
    );
  }
  const rotate = dir === 0 ? 180 : dir === 1 ? 90 : dir === 2 ? -90 : 0;
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <path
        d="M4 9H13V4L21 12L13 20V15H4V9Z"
        fill={color}
        stroke="#0b0914"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GameViewport({
  canvasRef,
  songName,
  difficulty,
  stats,
  muted,
  botplay,
  noFail,
  playbackRate,
  keyCount,
  keybindPreset,
  touchControls,
  touchLayout,
  judgementCounter,
  isVorexStage = false,
  isRecording = false,
  recElapsedMs = 0,
  recordedVideoUrl = null,
  onToggleRecord,
  onDownloadRecording,
  onSendEmote,
  onToggleMute,
  onPause,
  onRestart,
  onPressLane,
  onReleaseLane,
  onTriggerDodge,
  onTriggerAttack,
  onVorexAction,
}: GameViewportProps) {
  const progressPct =
    stats.durationMs > 0 ? Math.min(100, Math.max(0, (stats.songTimeMs / stats.durationMs) * 100)) : 0;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const padStripRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, number>>(new Map());
  const [pressedLanes, setPressedLanes] = useState<boolean[]>(() => new Array(YOUR_MIX_MAX_ENGINE_LANES).fill(false));
  const [isAutoTouchEnv, setIsAutoTouchEnv] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 900 ||
      window.matchMedia('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0
    );
  });

  useEffect(() => {
    const check = () => {
      setIsAutoTouchEnv(
        window.innerWidth < 900 ||
          window.matchMedia('(pointer: coarse)').matches ||
          navigator.maxTouchPoints > 0
      );
    };
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    canvasRef.current?.focus();
  }, [canvasRef]);

  const showTouchPads =
    touchControls === 'always' || (touchControls === 'auto' && isAutoTouchEnv);

  const touchPadCount = Math.min(20, Math.max(1, keyCount));
  const laneSpecs = useMemo(() => {
    const all = getKeyLaneSpecs(keyCount, keybindPreset);
    if (all.length <= 20) return all;
    return Array.from({ length: 20 }, (_, idx) => all[Math.floor((idx / 20) * all.length)]);
  }, [keyCount, keybindPreset]);

  const syncPressedLanes = () => {
    const next = new Array(YOUR_MIX_MAX_ENGINE_LANES).fill(false);
    for (const lane of activePointersRef.current.values()) {
      if (lane >= 0 && lane < keyCount) next[lane] = true;
    }
    setPressedLanes(next);
  };

  const handleStripPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = padStripRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const lane = mapStripXToLane(e.clientX, rect.left, rect.width, keyCount);
    if (lane === null) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    activePointersRef.current.set(e.pointerId, lane);
    syncPressedLanes();
    onPressLane(lane);
  };

  const handleStripPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    const el = padStripRef.current;
    if (!el) return;
    const prevLane = activePointersRef.current.get(e.pointerId);
    const rect = el.getBoundingClientRect();
    const nextLane = mapStripXToLane(e.clientX, rect.left, rect.width, keyCount);
    if (nextLane !== prevLane) {
      if (nextLane === null) {
        activePointersRef.current.delete(e.pointerId);
      } else {
        activePointersRef.current.set(e.pointerId, nextLane);
      }
      if (prevLane !== undefined && prevLane >= 0) {
        const stillHeld = Array.from(activePointersRef.current.values()).includes(prevLane);
        if (!stillHeld) onReleaseLane(prevLane);
      }
      if (nextLane !== null) {
        onPressLane(nextLane);
      }
      syncPressedLanes();
    }
  };

  const handleStripPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    const prevLane = activePointersRef.current.get(e.pointerId);
    activePointersRef.current.delete(e.pointerId);
    if (prevLane !== undefined && prevLane >= 0) {
      const stillHeld = Array.from(activePointersRef.current.values()).includes(prevLane);
      if (!stillHeld) onReleaseLane(prevLane);
    }
    syncPressedLanes();
  };

  return (
    <div
      ref={rootRef}
      className="relative w-full h-full bg-[#0e0b16] overflow-hidden select-none touch-none"
    >
      {/* Isolated Canvas (supports direct tap/slide on notes & receptors too!) */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="w-full h-full object-contain block outline-none touch-none"
      />

      {/* Pointer-transparent HUD Overlay */}
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-3 sm:p-4 md:p-5">
        {/* Top Row: Compact Song Progress (top-left) + Utility Icons (top-right) */}
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            {(!isVorexStage || stats.beatBattleStats) && (
              <>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold text-white hud-stroke-sm">
                  <span className="truncate max-w-[140px] sm:max-w-none">{songName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize text-[#31b0d1]">{difficulty}</span>
                  {(keyCount !== 4 || stats.yourMixDisplay?.keys) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#c24b99]">
                        {stats.yourMixDisplay?.keys
                          ? `${resolveYourMixKeySpec(stats.yourMixDisplay.keys).compactBadgeStr}K`
                          : `${keyCount}K`}
                      </span>
                    </>
                  )}
                  {Math.abs(playbackRate - 1) > 0.01 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#f9cf51]">{playbackRate.toFixed(2)}x</span>
                    </>
                  )}
                  {botplay && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#f9cf51]">BOT</span>
                    </>
                  )}
                  {noFail && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#28d07d]">NO-FAIL</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-24 sm:w-36 h-1.5 rounded-full bg-black/70 overflow-hidden border border-white/15">
                    <div
                      className="w-full h-full bg-[#ff2a6d] origin-left"
                      style={{ transform: `scaleX(${progressPct / 100})` }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] sm:text-[11px] font-bold text-slate-200 hud-stroke-sm">
                    {formatTime(stats.songTimeMs)} / {formatTime(stats.durationMs)}
                  </span>
                </div>
              </>
            )}
            {stats.yourMixDisplay && (
              <div className="flex flex-col gap-0.5">
                <div
                  data-testid="your-mix-hud"
                  className="font-mono-num text-[10px] font-extrabold text-[#ff4d6d] hud-stroke-sm truncate max-w-[360px] sm:max-w-[680px]"
                >
                  👁️ {resolveYourMixKeySpec(stats.yourMixDisplay.keys || '5484094245').compactBadgeStr} KEYS · {stats.yourMixDisplay.notes} NOTES · SPD {stats.yourMixDisplay.speed}
                </div>
                <div
                  data-testid="your-mix-sick-hud"
                  className="font-mono-num text-[11px] font-extrabold text-[#38bdf8] hud-stroke-sm whitespace-nowrap overflow-visible pointer-events-none"
                >
                  🔥 SICK: {stats.sickStr ?? stats.sick.toLocaleString('en-US')}
                </div>
                {stats.yourMixActiveMechanic && (
                  <div
                    data-testid="your-mix-mechanic-hud"
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#120616]/85 border px-2 py-0.5 text-[10px] font-extrabold font-mono-num w-fit max-w-[360px] sm:max-w-[540px]"
                    style={{
                      borderColor: stats.yourMixActiveMechanic.color,
                      color: stats.yourMixActiveMechanic.color,
                    }}
                  >
                    <span>{stats.yourMixActiveMechanic.emoji}</span>
                    <span className="truncate">
                      #{stats.yourMixActiveMechanic.id}/{stats.yourMixActiveMechanic.total}{' '}
                      {stats.yourMixActiveMechanic.name}
                    </span>
                    <span className="text-slate-300 font-semibold truncate hidden sm:inline">
                      · {stats.yourMixActiveMechanic.mod} ({stats.yourMixActiveMechanic.platform})
                    </span>
                  </div>
                )}
              </div>
            )}
            {stats.beatBattleStats && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#120e1e]/85 border border-white/10 px-2.5 py-1 text-[11px] font-mono-num pointer-events-auto">
                <span className="font-extrabold text-[#31b0d1]">
                  YOU: {Math.round(stats.score).toLocaleString()} ({stats.beatBattleStats.myAvgMs}ms)
                </span>
                <span className="text-slate-400">VS</span>
                <span
                  className="font-extrabold"
                  style={{
                    color: stats.beatBattleStats.opponentColor,
                    fontFamily: stats.beatBattleStats.opponentFont,
                  }}
                >
                  {stats.beatBattleStats.opponentName}: {stats.beatBattleStats.opponentScore.toLocaleString()} ({stats.beatBattleStats.opponentAvgMs}ms)
                </span>
                {onSendEmote && (
                  <div className="flex items-center gap-1 ml-1">
                    {BEAT_BATTLE_EMOTES.map((em) => (
                      <button
                        key={em.id}
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSendEmote(em.id);
                        }}
                        title={`${em.label} [${em.id}]`}
                        className="rounded px-1.5 py-0.5 bg-[#201933] hover:bg-[#31264d] text-xs cursor-pointer"
                      >
                        {em.emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
            {onToggleRecord && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="rec-toggle-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleRecord();
                }}
                aria-label={isRecording ? 'Stop Gameplay Recording' : 'Start Gameplay Recording'}
                title={isRecording ? 'Stop Recording & Save (Max 12K 240fps .mp4)' : 'Record Song / Full Week (Auto up to 12K 240fps .mp4)'}
                className={`h-11 md:h-9 px-2.5 sm:px-3 rounded-lg border flex items-center gap-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                  isRecording
                    ? 'bg-[#dc2626] border-[#fca5a5] text-white shadow-[0_0_16px_rgba(220,38,38,0.65)]'
                    : 'bg-[#161224]/90 border-white/15 text-slate-200 hover:bg-[#251e3a]'
                }`}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
                  <rect x="2" y="6" width="14" height="12" rx="2.5" fill="currentColor" opacity="0.25" stroke="currentColor" strokeWidth="2" />
                  <path d="M16 10l6-3.5v11L16 14z" fill="currentColor" />
                  <circle cx="9" cy="12" r="2.8" fill={isRecording ? '#ffffff' : '#ff2a6d'} />
                </svg>
                <span className="font-mono-num">
                  {isRecording ? `REC ${formatRecDuration(recElapsedMs)}` : 'REC .mp4'}
                </span>
              </button>
            )}

            {recordedVideoUrl && !isRecording && onDownloadRecording && (
              <button
                type="button"
                tabIndex={-1}
                data-testid="rec-download-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onDownloadRecording();
                }}
                aria-label="Download Last MP4 Recording"
                title="Download Recorded .mp4"
                className="h-11 md:h-9 px-2.5 rounded-lg bg-[#059669]/90 border border-[#6ee7b7]/50 text-white text-xs font-extrabold flex items-center gap-1 hover:bg-[#10b981] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Save .mp4</span>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              title="Mute [M]"
              className="w-11 h-11 md:w-9 md:h-9 rounded-lg bg-[#161224]/90 border border-white/15 flex items-center justify-center text-white hover:bg-[#251e3a] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#ff5c8a]" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart Song"
              title="Restart [R]"
              className="w-11 h-11 md:w-9 md:h-9 rounded-lg bg-[#161224]/90 border border-white/15 flex items-center justify-center text-white hover:bg-[#251e3a] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause Game"
              title="Pause [Esc / P]"
              className="w-11 h-11 md:w-9 md:h-9 rounded-lg bg-[#161224]/90 border border-white/15 flex items-center justify-center text-white hover:bg-[#251e3a] transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional P-Slice / Universe Judgement Counter */}
        {judgementCounter && (
          <div
            data-testid="judgement-counter"
            className="hidden sm:flex flex-col gap-0.5 self-start my-auto font-mono-num text-[11px] font-bold hud-stroke-sm whitespace-nowrap overflow-visible pointer-events-none"
          >
            <span className="text-[#31b0d1]">SICK: {stats.sickStr ?? stats.sick.toLocaleString('en-US')}</span>
            <span className="text-[#28d07d]">GOOD: {stats.goodStr ?? stats.good.toLocaleString('en-US')}</span>
            <span className="text-[#f9cf51]">BAD: {stats.badStr ?? stats.bad.toLocaleString('en-US')}</span>
            <span className="text-orange-400">SHIT: {stats.shitStr ?? stats.shit.toLocaleString('en-US')}</span>
            <span className="text-[#ff2a6d]">MISS: {stats.misses.toLocaleString('en-US')}</span>
          </div>
        )}

        {/* Sans Blue/Orange Bone Alert, Cuphead Attack Button & UT Heart Mode Banner */}
        <div className="self-center my-auto flex flex-col items-center gap-2 pointer-events-auto">
          {stats.utModeActive && (
            <div className="px-3.5 py-1.5 rounded-lg bg-black/80 border border-white/40 text-white font-display text-xs font-extrabold tracking-wide shadow-lg">
              ❤️ UT BATTLE MODE · {botplay ? 'AUTO-EVADE' : 'WASD / ARROWS'}
            </div>
          )}

          {stats.sansDodgeActive && onTriggerDodge && (
            stats.sansDodgeKind === 'blue' ? (
              <div
                data-testid="sans-blue-warning"
                className="px-5 py-2.5 rounded-2xl border-2 border-[#38bdf8] bg-[#082f49]/95 text-[#bae6fd] font-display text-sm sm:text-base font-extrabold shadow-[0_0_24px_rgba(56,189,248,0.65)]"
              >
                🧊 BLUE BONE — STAND STILL!
              </div>
            ) : (
              <button
                type="button"
                data-testid="sans-dodge-btn"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTriggerDodge();
                }}
                onClick={onTriggerDodge}
                className={`px-6 py-3 rounded-2xl border-2 font-display text-sm sm:text-base font-extrabold text-white hover:scale-105 active:scale-95 transition-transform cursor-pointer ${
                  stats.sansDodgeKind === 'orange'
                    ? 'border-[#fdba74] bg-[#ea580c]/95 shadow-[0_0_25px_rgba(249,115,22,0.75)]'
                    : 'border-[#f9cf51] bg-[#ff2a6d]/90 shadow-[0_0_25px_rgba(255,42,109,0.75)]'
                }`}
              >
                {stats.sansDodgeKind === 'orange'
                  ? '🟠 ORANGE BONE — DODGE! [SPACE]'
                  : stats.sansDodgeKind === 'hadoken' || stats.sansDodgeKind === 'roundabout'
                    ? '☕ CUPHEAD BLAST — DODGE! [SPACE]'
                    : '⚡ DODGE! [SPACE]'}
              </button>
            )
          )}

          {stats.cupAttackActive && onTriggerAttack && (
            <button
              type="button"
              data-testid="cup-attack-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                onTriggerAttack();
              }}
              onClick={onTriggerAttack}
              className="px-5 py-2.5 rounded-2xl border-2 border-[#facc15] bg-[#1d4ed8]/95 text-white font-display text-xs sm:text-sm font-extrabold shadow-[0_0_20px_rgba(59,130,246,0.7)] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
            >
              🃏 PARRY ATTACK! [SHIFT / E]
            </button>
          )}

          {!isVorexStage && stats.vorexHazardActive && (
            <div
              data-testid="vorex-hazard-banner"
              className={`px-4 py-1.5 rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold text-white shadow-xl ${
                stats.vorexHazardAction === 'jump'
                  ? 'border-[#fbbf24] bg-[#b45309]/95 shadow-[0_0_22px_rgba(251,191,36,0.7)]'
                  : 'border-[#c084fc] bg-[#581c87]/95 shadow-[0_0_22px_rgba(192,132,252,0.7)]'
              }`}
            >
              {stats.vorexHazardAction === 'jump'
                ? '🔥 LOW HAZARD — JUMP NOW! [SPACE]'
                : '🖐️ HIGH SWEEP — CROUCH NOW! [SHIFT / C]'}
            </div>
          )}

          {!isVorexStage && stats.vorexQteMode && (
            <div
              data-testid="vorex-qte-banner"
              className="w-64 sm:w-72 rounded-2xl border-2 border-[#38bdf8] bg-[#0b1120]/95 p-3 text-center shadow-[0_0_24px_rgba(56,189,248,0.6)]"
            >
              <div className="font-display text-xs sm:text-sm font-extrabold text-[#bae6fd] mb-1.5">
                {stats.vorexQteMode === 'hold'
                  ? '🌌 HOLD SPACE / JUMP!'
                  : '💥 MASH SPACE / JUMP!'}
              </div>
              <div className="w-full h-2.5 rounded-full bg-black/70 overflow-hidden border border-white/20">
                <div
                  className="h-full bg-gradient-to-r from-[#38bdf8] to-[#a855f7] transition-all duration-75"
                  style={{ width: `${Math.min(100, Math.max(0, stats.vorexQteProgress || 0))}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom HUD Score Strip + Oblivion Jump & Crouch Controls + Classic Mobile Touch Hit Pads */}
        <div className="flex flex-col items-center gap-2 pb-0.5">
          {showTouchPads && (stats.vorexControlsVisible || stats.vorexHazardActive || stats.vorexQteMode) && onVorexAction && (
            <div
              data-testid="vorex-action-controls"
              className="pointer-events-auto flex items-center justify-center gap-3 mb-1"
            >
              <button
                type="button"
                data-testid="vorex-jump-btn"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.blur();
                  onVorexAction('jump', true);
                }}
                onPointerUp={() => onVorexAction('jump', false)}
                onPointerCancel={() => onVorexAction('jump', false)}
                onPointerLeave={() => onVorexAction('jump', false)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onVorexAction('jump', true);
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onVorexAction('jump', false);
                  }
                }}
                className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold text-white transition-transform active:scale-95 cursor-pointer ${
                  stats.vorexHazardActive && stats.vorexHazardAction === 'jump'
                    ? 'border-[#fde047] bg-[#d97706] shadow-[0_0_18px_rgba(250,204,21,0.75)] scale-105'
                    : 'border-[#fbbf24]/70 bg-[#1e1533]/95 hover:bg-[#2c1f4a]'
                }`}
              >
                🦘 JUMP [SPACE]
              </button>
              <button
                type="button"
                data-testid="vorex-crouch-btn"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.blur();
                  onVorexAction('duck', true);
                }}
                onPointerUp={() => onVorexAction('duck', false)}
                onPointerCancel={() => onVorexAction('duck', false)}
                onPointerLeave={() => onVorexAction('duck', false)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onVorexAction('duck', true);
                  }
                }}
                onKeyUp={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    onVorexAction('duck', false);
                  }
                }}
                className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-xl border-2 font-display text-xs sm:text-sm font-extrabold text-white transition-transform active:scale-95 cursor-pointer ${
                  stats.vorexHazardActive && stats.vorexHazardAction === 'duck'
                    ? 'border-[#e879f9] bg-[#7e22ce] shadow-[0_0_18px_rgba(217,70,239,0.75)] scale-105'
                    : 'border-[#c084fc]/70 bg-[#1e1533]/95 hover:bg-[#2c1f4a]'
                }`}
              >
                🧎 CROUCH [SHIFT / C]
              </button>
            </div>
          )}
          {!isVorexStage && (
            <div
              data-testid="hud-score-bar"
              className={`flex flex-wrap items-center justify-center gap-x-2.5 sm:gap-x-4 gap-y-0.5 text-[11px] sm:text-xs md:text-sm font-bold text-white hud-stroke-sm font-mono-num ${
                showTouchPads && touchLayout === 'funkyfriday' ? 'mb-16 sm:mb-20' : ''
              }`}
            >
              <span>Score: {Math.round(stats.score).toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>Misses: {stats.misses}</span>
              <span aria-hidden="true">·</span>
              <span>Acc: {stats.accuracy.toFixed(1)}%</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#f9cf51]">Rank: {stats.rank}</span>
            </div>
          )}

          {showTouchPads && touchLayout === 'pads' && (
            <div
              ref={padStripRef}
              data-testid="mobile-touch-pads"
              onPointerDown={handleStripPointerDown}
              onPointerMove={handleStripPointerMove}
              onPointerUp={handleStripPointerUp}
              onPointerCancel={handleStripPointerUp}
              className={`pointer-events-auto w-full ${touchPadCount > 9 ? 'max-w-3xl gap-0.5' : 'max-w-xl gap-1.5 sm:gap-2'} grid px-1 pb-1 touch-none select-none`}
              style={{ gridTemplateColumns: `repeat(${touchPadCount}, minmax(0, 1fr))` }}
            >
              {laneSpecs.map((spec) => {
                const isPressed = Boolean(pressedLanes[spec.laneIdx]);
                const dense = touchPadCount > 9;
                const ultraDense = touchPadCount > 14;
                return (
                  <button
                    key={spec.laneIdx}
                    type="button"
                    data-testid={`touch-lane-${spec.laneIdx}`}
                    aria-label={`Hit Lane ${spec.laneIdx + 1} (${spec.label})`}
                    className={`${
                      dense ? 'min-h-[52px] rounded-md border' : 'min-h-[64px] sm:min-h-[72px] rounded-xl border-2'
                    } min-w-0 overflow-hidden flex flex-col items-center justify-center gap-0.5 transition-transform touch-none select-none cursor-pointer ${
                      isPressed ? 'scale-95' : 'scale-100'
                    }`}
                    style={{
                      borderColor: isPressed ? '#ffffff' : spec.color,
                      backgroundColor: isPressed ? `${spec.color}66` : '#161224cc',
                    }}
                  >
                    {!ultraDense && (
                      <div className={dense ? 'scale-75 origin-center -my-1' : ''}>
                        <ArrowIcon
                          dir={spec.direction}
                          color={isPressed ? '#ffffff' : spec.color}
                          diamond={spec.isCenterDiamond}
                        />
                      </div>
                    )}
                    <span
                      className={`${
                        dense ? 'text-[8px]' : 'text-[10px]'
                      } font-mono-num font-bold text-slate-300 leading-none truncate max-w-full`}
                      style={ultraDense ? { color: isPressed ? '#ffffff' : spec.color } : undefined}
                    >
                      {spec.keyHint}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Funky Friday Full-Screen Vertical Tap Columns Mode */}
      {showTouchPads && touchLayout === 'funkyfriday' && (
        <div
          ref={padStripRef}
          data-testid="funky-friday-columns"
          onPointerDown={handleStripPointerDown}
          onPointerMove={handleStripPointerMove}
          onPointerUp={handleStripPointerUp}
          onPointerCancel={handleStripPointerUp}
          className="fixed inset-x-0 top-14 bottom-0 z-20 grid touch-none select-none pointer-events-auto"
          style={{ gridTemplateColumns: `repeat(${touchPadCount}, minmax(0, 1fr))` }}
        >
          {laneSpecs.map((spec) => {
            const isPressed = Boolean(pressedLanes[spec.laneIdx]);
            const dense = touchPadCount > 9;
            return (
              <div
                key={spec.laneIdx}
                data-testid={`ff-lane-${spec.laneIdx}`}
                aria-label={`Funky Friday Lane ${spec.laneIdx + 1} (${spec.label})`}
                className="relative h-full min-w-0 border-r last:border-r-0 border-white/10 flex flex-col justify-end items-center pb-3 transition-colors"
                style={{
                  background: isPressed
                    ? `linear-gradient(to top, ${spec.color}66, ${spec.color}18 65%, transparent)`
                    : 'linear-gradient(to top, rgba(16,12,28,0.34), rgba(16,12,28,0.04) 45%, transparent)',
                }}
              >
                <div
                  className={`${
                    dense ? 'w-full max-w-[34px] h-10 rounded-lg border' : 'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2'
                  } flex flex-col items-center justify-center gap-0.5 transition-transform overflow-hidden ${
                    isPressed ? 'scale-95' : 'scale-100'
                  }`}
                  style={{
                    borderColor: isPressed ? '#ffffff' : `${spec.color}cc`,
                    backgroundColor: isPressed ? `${spec.color}99` : '#110d1ccc',
                  }}
                >
                  {touchPadCount <= 14 && (
                    <div className={dense ? 'scale-75 -my-1' : ''}>
                      <ArrowIcon
                        dir={spec.direction}
                        color={isPressed ? '#ffffff' : spec.color}
                        diamond={spec.isCenterDiamond}
                      />
                    </div>
                  )}
                  <span className={`${dense ? 'text-[8px]' : 'text-[9px]'} font-mono-num font-bold text-slate-200 leading-none`}>
                    {spec.keyHint}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
