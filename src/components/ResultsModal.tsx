import { useEffect, useRef } from 'react';
import { loadCharacter, loadGameplayIcon } from '../engine/assetLoader';
import { getFramesByPrefix } from '../engine/sparrowParser';
import { drawSparrowFrame } from '../engine/sparrowRenderer';
import { drawAnimateAtlasFrame } from '../engine/animateAtlas';
import type { PlayStats } from '../engine/types';
import { ArrowRight, Download, Home, Music2, RotateCcw, Sparkles, Trophy, Video } from 'lucide-react';

interface ResultsModalProps {
  songName: string;
  difficulty: string;
  playerId?: string;
  stats: PlayStats;
  weekProgressLabel?: string;
  isRecording?: boolean;
  recordedVideoUrl?: string | null;
  onStopAndSaveRecording?: () => void;
  onDownloadRecording?: () => void;
  onRetry: () => void;
  onNextSong?: () => void;
  onOpenFreeplay: () => void;
  onExitToTitle: () => void;
}

function getVSliceRankLabel(perfectPct: number, victory: boolean): { label: string; color: string } {
  if (!victory) return { label: 'LOSS', color: '#ff2a6d' };
  if (perfectPct >= 99.5) return { label: 'PERFECT!!', color: '#f9cf51' };
  if (perfectPct >= 92) return { label: 'EXCELLENT!', color: '#31b0d1' };
  if (perfectPct >= 80) return { label: 'GREAT!', color: '#28d07d' };
  if (perfectPct >= 60) return { label: 'GOOD', color: '#a78bfa' };
  return { label: 'CLEAR', color: '#fb923c' };
}

function ResultCharacterCanvas({ playerId, victory }: { playerId: string; victory: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPico = (playerId || '').toLowerCase().includes('pico');

  useEffect(() => {
    let alive = true;
    let raf = 0;

    async function run() {
      const targetId = isPico ? 'pico-playable' : 'bf';
      const [char, icon] = await Promise.all([
        loadCharacter(targetId),
        loadGameplayIcon(targetId, undefined, isPico ? 'pico' : 'bf'),
      ]);
      if (!alive) return;

      const t0 = performance.now();
      let lastDraw = 0;

      const draw = (now: number) => {
        if (!alive) return;
        const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
        if (isAutomated && lastDraw > 0 && now - lastDraw < 220) {
          raf = requestAnimationFrame(draw);
          return;
        }
        lastDraw = now;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = 160;
        const h = 160;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        ctx.clearRect(0, 0, w, h);

        // Background spotlight ring
        const grad = ctx.createRadialGradient(w / 2, h * 0.55, 8, w / 2, h * 0.55, 76);
        grad.addColorStop(0, victory ? 'rgba(49, 176, 209, 0.32)' : 'rgba(255, 42, 109, 0.28)');
        grad.addColorStop(1, 'rgba(14, 11, 22, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const elapsed = now - t0;
        let drewChar = false;

        if (char) {
          const animPriority = victory
            ? ['hey', 'singUP', 'idle']
            : ['firstDeath', 'deathLoop', 'singDOWNmiss', 'singLEFTmiss', 'idle'];
          const animDef =
            animPriority
              .map((name) => char.config.animations.find((a) => a.name === name))
              .find(Boolean) || char.config.animations[0];

          if (char.type === 'animateatlas' && char.animateAtlas && animDef) {
            const clip = char.animateAtlas.clips.get(animDef.prefix);
            if (clip && clip.duration > 0) {
              const localIdx = Math.floor(
                (elapsed / (1000 / (animDef.frameRate || 24))) % Math.max(1, clip.duration)
              );
              const timelineFrame = clip.startFrame + localIdx;
              const b = char.animateAtlas.bounds;
              const targetScale = Math.min(115 / Math.max(80, b.width), 125 / Math.max(80, b.height));
              const groundX = (b.minX + b.maxX) * 0.5;
              const groundY = b.maxY;
              ctx.save();
              ctx.translate(w / 2, h - 14);
              if (char.config.flipX) {
                ctx.scale(-1, 1);
              }
              ctx.scale(targetScale, targetScale);
              ctx.translate(-groundX, -groundY);
              drawAnimateAtlasFrame(ctx, char.animateAtlas, timelineFrame);
              ctx.restore();
              drewChar = true;
            }
          } else if (char.type === 'sparrow' && char.sparrowAtlas && animDef) {
            const frames = getFramesByPrefix(char.sparrowAtlas.frames, animDef.prefix);
            if (frames.length > 0) {
              const idx = Math.floor((elapsed / (1000 / (animDef.frameRate || 24))) % frames.length);
              const f = frames[idx] || frames[0];
              const fw = (f.frameWidth || f.width) * char.sparrowAtlas.sheetScale;
              const fh = (f.frameHeight || f.height) * char.sparrowAtlas.sheetScale;
              const sc = Math.min(115 / Math.max(60, fw), 125 / Math.max(60, fh));
              ctx.save();
              if (char.config.flipX) {
                ctx.translate(w, 0);
                ctx.scale(-1, 1);
              }
              drawSparrowFrame(
                ctx,
                char.sparrowAtlas.image,
                f,
                w / 2,
                h - 14,
                sc,
                sc,
                'bottom-center',
                char.sparrowAtlas.sheetScale
              );
              ctx.restore();
              drewChar = true;
            }
          }
        }

        if (!drewChar && icon) {
          const halfW = icon.width >= icon.height * 1.6 ? icon.width / 2 : icon.width;
          const sx = victory ? 0 : icon.width >= icon.height * 1.6 ? halfW : 0;
          ctx.drawImage(icon, sx, 0, halfW, icon.height, 25, 25, 110, 110);
        }

        raf = requestAnimationFrame(draw);
      };

      raf = requestAnimationFrame(draw);
    }

    run();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [isPico, victory]);

  const reactionLine = isPico
    ? victory
      ? 'Locked & loaded. Clean clear! 🎯'
      : 'Tch... jammed at the finish.'
    : victory
      ? 'Beep boop! Nailed it! 🎤'
      : 'Bep... blueballed! 💔';

  return (
    <div className="flex flex-col items-center shrink-0">
      <div className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-2xl bg-[#0e0b16] border border-white/15 overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} className="w-full h-full object-contain block" />
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#161224]/90 text-[10px] font-extrabold text-white border border-white/10">
          {isPico ? '🎯 Pico' : '🎤 BF'}
        </span>
      </div>
      <span className="mt-1.5 text-[11px] font-semibold text-slate-300 text-center max-w-[160px]">
        {reactionLine}
      </span>
    </div>
  );
}

export function ResultsModal({
  songName,
  difficulty,
  playerId = 'bf',
  stats,
  weekProgressLabel,
  isRecording = false,
  recordedVideoUrl = null,
  onStopAndSaveRecording,
  onDownloadRecording,
  onRetry,
  onNextSong,
  onOpenFreeplay,
  onExitToTitle,
}: ResultsModalProps) {
  const totalNotes = stats.sick + stats.good + stats.bad + stats.shit + stats.misses;
  const perfectness =
    totalNotes > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((stats.sick + stats.good * 0.75 + stats.bad * 0.35 + stats.shit * 0.1) / totalNotes) *
              100
          )
        )
      : stats.accuracy;

  const vsliceRank = getVSliceRankLabel(perfectness, stats.victory);
  const rankColor =
    stats.rank === 'S+' || stats.rank === 'S'
      ? '#f9cf51'
      : stats.rank === 'A'
        ? '#28d07d'
        : stats.rank === 'B'
          ? '#31b0d1'
          : '#ff5c8a';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={stats.victory ? 'Song Clear Results' : 'Game Over'}
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#090710]/90 p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#161224] border border-white/15 p-5 sm:p-7 shadow-2xl space-y-5">
        {/* Top Banner + Live Character Reaction */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-5">
          <div className="flex-1 min-w-0 space-y-3 w-full">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                    stats.victory ? 'text-[#28d07d]' : 'text-[#ff2a6d]'
                  }`}
                >
                  {stats.victory ? (
                    <>
                      <Trophy className="w-3.5 h-3.5" />
                      <span>🏆 Results · Stage Clear</span>
                    </>
                  ) : (
                    <span>💔 Blueballed · Game Over</span>
                  )}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-1 truncate">
                  {songName}
                </h2>
                <p className="text-xs text-slate-400 capitalize mt-0.5">
                  {difficulty === 'nightmare' ? 'NIGHT' : difficulty} Difficulty
                  {weekProgressLabel ? ` · ${weekProgressLabel}` : ''}
                </p>
              </div>

              <div
                className="flex flex-col items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#0e0b16] border-2 shrink-0"
                style={{ borderColor: rankColor }}
              >
                <span className="font-display text-2xl sm:text-3xl font-extrabold" style={{ color: rankColor }}>
                  {stats.victory ? stats.rank : 'F'}
                </span>
                <span className="text-[10px] font-bold" style={{ color: vsliceRank.color }}>
                  {vsliceRank.label}
                </span>
              </div>
            </div>

            {/* V-Slice Percent of Perfectness Bar */}
            <div className="rounded-xl bg-[#110d1c] border border-white/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#f9cf51]" />
                  <span>Percent of Perfectness</span>
                </span>
                <span
                  data-testid="perfectness-pct"
                  className="font-mono-num text-base font-extrabold"
                  style={{ color: vsliceRank.color }}
                >
                  {perfectness.toFixed(1)}%
                </span>
              </div>
              <div className="h-3 rounded-full bg-[#090710] overflow-hidden border border-white/10">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(2, perfectness)}%`,
                    background: `linear-gradient(90deg, #ff2a6d, #f9cf51, ${vsliceRank.color})`,
                  }}
                />
              </div>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#1e1830] p-3">
                <div className="text-xs text-slate-400">Score</div>
                <div className="font-mono-num text-lg sm:text-xl font-bold text-white mt-0.5">
                  {Math.round(stats.score).toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl bg-[#1e1830] p-3">
                <div className="text-xs text-slate-400">Accuracy</div>
                <div className="font-mono-num text-lg sm:text-xl font-bold text-[#31b0d1] mt-0.5">
                  {stats.accuracy.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl bg-[#1e1830] p-3">
                <div className="text-xs text-slate-400">Max Combo</div>
                <div className="font-mono-num text-sm sm:text-lg font-bold text-[#f9cf51] mt-0.5 break-all">
                  {stats.maxCombo.toLocaleString('en-US')}
                </div>
              </div>
            </div>
          </div>

          {/* Live BF / Pico Reaction Canvas */}
          <ResultCharacterCanvas playerId={playerId} victory={stats.victory} />
        </div>

        {/* Judgement Breakdown */}
        <div
          className={`grid ${
            stats.sick >= 1_000_000 ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-5'
          } gap-2 text-center rounded-xl bg-[#120e1e] p-3 border border-white/5`}
        >
          <div className={stats.sick >= 1_000_000 ? 'col-span-2 sm:col-span-2' : ''}>
            <div className="text-[11px] font-bold text-[#31b0d1]">SICK</div>
            <div
              className={`font-mono-num font-bold text-white break-all ${
                stats.sick >= 1_000_000 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
              }`}
            >
              {stats.sick.toLocaleString('en-US')}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#28d07d]">GOOD</div>
            <div className="font-mono-num text-xs sm:text-sm font-bold text-white break-all">
              {stats.good.toLocaleString('en-US')}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#f9cf51]">BAD</div>
            <div className="font-mono-num text-xs sm:text-sm font-bold text-white break-all">
              {stats.bad.toLocaleString('en-US')}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold text-orange-400">SHIT</div>
            <div className="font-mono-num text-xs sm:text-sm font-bold text-white break-all">
              {stats.shit.toLocaleString('en-US')}
            </div>
          </div>
          <div className={stats.sick >= 1_000_000 ? 'col-span-2 sm:col-span-1' : ''}>
            <div className="text-[11px] font-bold text-[#ff2a6d]">MISS</div>
            <div className="font-mono-num text-xs sm:text-sm font-bold text-white break-all">
              {stats.misses.toLocaleString('en-US')}
            </div>
          </div>
        </div>

        {/* Adaptive Opponent Skill Match Summary */}
        {stats.opponentMatchActive && stats.opponentStats && (
          <div
            data-testid="matched-ai-results"
            className="rounded-xl bg-[#181228] border border-[#a855f7]/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="font-bold text-[#e9d5ff]">
              🎯 Adaptive Opponent (Matched Your Level)
            </div>
            <div className="font-mono-num flex flex-wrap items-center gap-3 text-slate-200">
              <span>Score: {stats.opponentStats.score.toLocaleString()}</span>
              <span>Acc: {stats.opponentStats.accuracy.toFixed(1)}%</span>
              <span>Miss: {stats.opponentStats.misses}</span>
              <span className="font-extrabold text-[#c084fc]">Rank {stats.opponentStats.rank}</span>
            </div>
          </div>
        )}

        {/* Active Recording / Saved Video Controls */}
        {(isRecording || recordedVideoUrl) && (
          <div className="rounded-xl bg-[#111926] border border-[#31b0d1]/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-bold text-slate-200">
              <Video className="w-4 h-4 text-[#ff4d6d]" />
              {isRecording
                ? '🎬 Week Recording Active — click Next Song to keep recording continuously or Stop & Save (.mp4)!'
                : '🎬 Your gameplay video (.mp4) is ready!'}
            </span>
            <div className="flex items-center gap-2">
              {isRecording && onStopAndSaveRecording && (
                <button
                  type="button"
                  onClick={onStopAndSaveRecording}
                  className="rounded-lg bg-[#dc2626] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#ef4444] cursor-pointer"
                >
                  ⏹ Stop & Save .mp4
                </button>
              )}
              {recordedVideoUrl && onDownloadRecording && (
                <button
                  type="button"
                  onClick={onDownloadRecording}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#10b981] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .mp4</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <div className="flex gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff2a6d] py-3 px-4 font-display text-base font-extrabold text-white shadow-[0_4px_0_#9e0b3a] hover:bg-[#ff427e] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{stats.victory ? 'Play Again' : 'Try Again'}</span>
            </button>

            {stats.victory && onNextSong && (
              <button
                type="button"
                onClick={onNextSong}
                className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#31b0d1] py-3 px-4 font-display text-base font-extrabold text-[#0b0914] hover:bg-[#49c6e7] transition-colors cursor-pointer"
              >
                <span>Next Song</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenFreeplay}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <Music2 className="w-4 h-4 text-[#f9cf51]" />
              <span>Freeplay</span>
            </button>
            <button
              type="button"
              onClick={onExitToTitle}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#211b34] py-2.5 px-4 text-sm font-bold text-white hover:bg-[#2d2547] transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4 text-slate-300" />
              <span>Title Screen</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
