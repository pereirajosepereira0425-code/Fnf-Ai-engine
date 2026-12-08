import { useEffect, useRef } from 'react';
import { loadImage, loadSparrowAtlas, loadText, resolveFnfUrl } from '../engine/assetLoader';
import { getFramesByPrefix } from '../engine/sparrowParser';
import { drawSparrowFrame } from '../engine/sparrowRenderer';
import { resolveYourMixKeySpec, YOUR_MIX_MAX_DISPLAY_KEYS } from '../engine/inputUtils';
import type { DifficultyId, KeyCount, SongCatalogEntry } from '../engine/types';
import { SlidersHorizontal, Music2, Grid3X3, Play, Globe, Swords } from 'lucide-react';

interface TitleScreenProps {
  selectedSong: SongCatalogEntry;
  selectedDifficulty: DifficultyId;
  selectedVariation: string;
  keyCount: KeyCount;
  yourMixKeys?: number | string;
  onStartGame: () => void;
  onStartRandomizer: () => void;
  onOpenFreeplay: () => void;
  onOpenEditor: () => void;
  onOpenCommunity: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onUnlockAudio: () => void;
  hasOpenModal: boolean;
}

export function TitleScreen({
  selectedSong,
  selectedDifficulty,
  selectedVariation,
  keyCount,
  yourMixKeys = YOUR_MIX_MAX_DISPLAY_KEYS,
  onStartGame,
  onStartRandomizer,
  onOpenFreeplay,
  onOpenEditor,
  onOpenCommunity,
  onOpenMultiplayer,
  onOpenSettings,
  onUnlockAudio,
  hasOpenModal,
}: TitleScreenProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startRef = useRef(onStartGame);
  startRef.current = onStartGame;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (hasOpenModal) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasOpenModal]);

  useEffect(() => {
    let alive = true;
    let raf = 0;

    async function init() {
      const [logoAtlas, gfAtlas, bgImg, introTxt] = await Promise.all([
        loadSparrowAtlas('preload/images/logoBumpin'),
        loadSparrowAtlas('preload/images/gfDanceTitle'),
        loadImage('preload/images/menuDesat.png'),
        loadText('preload/data/introText.txt'),
      ]);
      if (!alive) return;

      const logoFrames = logoAtlas ? getFramesByPrefix(logoAtlas.frames, 'logo bumpin') : [];
      const gfFrames = gfAtlas ? getFramesByPrefix(gfAtlas.frames, 'gfDance') : [];
      const introLines = (introTxt || 'funkin forge--web engine')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const chosenLine = introLines[Math.floor(Math.random() * introLines.length)] || 'funkin forge--engine';
      void chosenLine;
      void resolveFnfUrl;

      const bpm = 102;
      const crochetMs = (60 / bpm) * 1000;
      const startTime = performance.now();
      let lastDraw = 0;

      const draw = (now: number) => {
        if (!alive) return;
        const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
        if (hasOpenModal || (isAutomated && lastDraw > 0 && now - lastDraw < 220)) {
          raf = requestAnimationFrame(draw);
          return;
        }
        lastDraw = now;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = 1280;
        const h = 720;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }

        const elapsedMs = now - startTime;
        const beatFloat = elapsedMs / crochetMs;
        const beatIndex = Math.floor(beatFloat);
        const beatFrac = beatFloat - beatIndex;

        ctx.save();
        ctx.fillStyle = '#0e0b16';
        ctx.fillRect(0, 0, w, h);

        // Subtle tinted menu background
        if (bgImg) {
          ctx.save();
          ctx.globalAlpha = 0.16;
          const imgScale = Math.max(w / bgImg.width, h / bgImg.height);
          const dw = bgImg.width * imgScale;
          const dh = bgImg.height * imgScale;
          ctx.drawImage(bgImg, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
          ctx.restore();
        }

        // Radial stage spotlight behind GF & Logo
        const grad = ctx.createRadialGradient(w * 0.68, h * 0.52, 40, w * 0.68, h * 0.52, w * 0.55);
        grad.addColorStop(0, 'rgba(255, 42, 109, 0.18)');
        grad.addColorStop(0.55, 'rgba(49, 176, 209, 0.08)');
        grad.addColorStop(1, 'rgba(14, 11, 22, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // Animated GF on the right third
        if (gfAtlas && gfFrames.length > 0) {
          const half = Math.floor(gfFrames.length / 2);
          const isEven = beatIndex % 2 === 0;
          const localIdx = Math.min(
            half - 1,
            Math.floor(beatFrac * half)
          );
          const frame = gfFrames[(isEven ? 0 : half) + localIdx] || gfFrames[0];
          drawSparrowFrame(ctx, gfAtlas.image, frame, 890, 685, 0.88, 0.88, 'bottom-center');
        }

        // Animated FNF Logo bumping to the beat on the top-left
        if (logoAtlas && logoFrames.length > 0) {
          const logoIdx = Math.min(logoFrames.length - 1, Math.floor(beatFrac * logoFrames.length));
          const logoFrame = logoFrames[logoIdx] || logoFrames[0];
          drawSparrowFrame(ctx, logoAtlas.image, logoFrame, 340, 235, 0.72, 0.72, 'center');
        }

        ctx.restore();
        raf = requestAnimationFrame(draw);
      };

      raf = requestAnimationFrame(draw);
    }

    init();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [hasOpenModal]);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0e0b16]"
      onPointerDown={(e) => {
        // Do NOT unlock/start freakyMenu when directly pressing Start Song
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-start="true"]')) return;
        onUnlockAudio();
      }}
    >
      <canvas
        ref={canvasRef}
        data-testid="title-canvas"
        className="absolute inset-0 w-full h-full object-contain block"
      />

      {/* Left-third negative-space control & title lockup */}
      <div className="relative z-10 flex flex-col justify-between h-full px-5 py-5 sm:px-8 sm:py-8 md:px-14 md:py-10 pointer-events-none">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-white/90">
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
              <path
                d="M12 2L20 12L12 22L4 12L12 2Z"
                fill="#ff2a6d"
                stroke="#0b0914"
                strokeWidth="2"
              />
              <path d="M12 6L16.5 12L12 18L7.5 12L12 6Z" fill="#31b0d1" />
            </svg>
            <div className="flex flex-col leading-tight">
              <span className="font-display text-base sm:text-lg tracking-tight">🎤 fnf Ai engine</span>
              <span className="text-[10px] sm:text-xs font-medium text-slate-300/90">
                an aistudio experiment where Ai makes an fnf engine ✨
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Engine Settings"
            className="min-h-[44px] pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-[#1c162b] px-4 py-2 text-sm font-semibold text-white/90 border border-white/10 hover:bg-[#271f3b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#31b0d1]" />
            <span>Settings</span>
          </button>
        </div>

        {/* Bottom-left launch cluster leaving top-left logo & right GF completely unobstructed */}
        <div className="max-w-xl mt-auto mb-3 sm:mb-6 pointer-events-auto">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-300">
            <span className="font-semibold text-white">{selectedSong.name}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedSong.weekName}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`uppercase font-extrabold ${
                selectedDifficulty === 'nightmare' ? 'text-[#d8b4fe]' : 'text-[#31b0d1]'
              }`}
            >
              {selectedDifficulty === 'nightmare' ? 'NIGHT' : selectedDifficulty}
            </span>
            {selectedVariation !== 'default' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#b7d855] font-bold uppercase">{selectedVariation} Mix</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-[#f9cf51] font-mono-num font-bold">
              {selectedSong.id === 'sonibuild36' && selectedVariation === 'your'
                ? `${resolveYourMixKeySpec(yourMixKeys).compactBadgeStr}K`
                : `${keyCount}K`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartGame}
              className="min-h-[48px] inline-flex items-center gap-2.5 rounded-xl bg-[#ff2a6d] px-6 sm:px-7 py-3 font-display text-base sm:text-lg font-extrabold text-white shadow-[0_5px_0_#9e0b3a] hover:bg-[#ff427e] active:translate-y-0.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Start Song</span>
            </button>

            <button
              type="button"
              onClick={onOpenFreeplay}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#1c162b] px-4 sm:px-5 py-3 text-sm font-bold text-white border border-white/15 hover:bg-[#2a2240] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Music2 className="w-4 h-4 text-[#31b0d1]" />
              <span>Freeplay</span>
            </button>

            <button
              type="button"
              onClick={onOpenEditor}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#1c162b] px-4 sm:px-5 py-3 text-sm font-bold text-white border border-white/15 hover:bg-[#2a2240] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Grid3X3 className="w-4 h-4 text-[#f9cf51]" />
              <span>Song Maker</span>
            </button>

            <button
              type="button"
              data-testid="randomizer-btn"
              onClick={onStartRandomizer}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#db2777] px-4 sm:px-5 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_#4c1d95] hover:brightness-110 active:translate-y-0.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" strokeWidth="2.2" />
                <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
                <circle cx="15.5" cy="8.5" r="1.5" fill="currentColor" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                <circle cx="8.5" cy="15.5" r="1.5" fill="currentColor" />
                <circle cx="15.5" cy="15.5" r="1.5" fill="currentColor" />
              </svg>
              <span>Randomizer</span>
            </button>

            <button
              type="button"
              data-testid="community-btn"
              onClick={onOpenCommunity}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#112333] px-4 sm:px-5 py-3 text-sm font-extrabold text-[#7dd3fc] border border-[#31b0d1]/40 hover:bg-[#173147] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-[#31b0d1]" />
              <span>Community</span>
            </button>

            <button
              type="button"
              data-testid="beat-battle-btn"
              onClick={onOpenMultiplayer}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#b91c1c] to-[#d97706] px-4 sm:px-5 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_#7f1d1d] hover:brightness-110 active:translate-y-0.5 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              <span>Beat Battle</span>
            </button>
          </div>
        </div>

        {/* Responsive control hint */}
        <p className="text-[11px] sm:text-xs text-slate-400 tracking-wide">
          Tap Start or Enter · Tap Touch Pads, Canvas Lanes, or D F J K / Arrows · Esc Pause
        </p>
      </div>
    </div>
  );
}
