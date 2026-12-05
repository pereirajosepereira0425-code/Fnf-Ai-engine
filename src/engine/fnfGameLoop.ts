import { drawAnimateAtlasFrame, type AnimateAtlasAsset, type AnimateMouthOverlay } from './animateAtlas';
import {
  loadCharacter,
  loadExtraKeysNotesAtlas,
  loadGameplayIcon,
  loadImage,
  loadRandomSpriteResource,
  loadSparrowAtlas,
  loadStage,
  resolveFnfUrl,
  resolveGithubModUrl,
  YOUR_MIX_BG_URLS,
  type LoadedCharacter,
  type LoadedStage,
  type RandomSpriteResource,
  type SparrowAtlasAsset,
} from './assetLoader';
import { RhythmAudioEngine } from './audioEngine';
import { resetChartNoteStates } from './chartParser';
import {
  clampHealth,
  computeAccuracy,
  computeRank,
  evaluateConductor,
  judgeNoteTiming,
  SAFE_ZONE_OFFSET_MS,
} from './conductor';
import {
  boostYourMixWithVocalPcm,
  buildKeyCodeMap,
  buildMultiKeyDirections,
  canTriggerCupAttack,
  computeCameraFocusTarget,
  computeParallaxScreenCoord,
  computeRenderCooldownMs,
  computeSeamlessHallwayScroll,
  computeStrumlineScrollSpeed,
  evaluateSansBoneDodgeResult,
  expandNotesToKeyCount,
  getContainedRect,
  getKeyLaneSpecs,
  getStrumlineMetrics,
  isHazardMineKind,
  mapCanvasXToLane,
  MULTI_KEY_DIRECTIONS,
  pickStagePropFrames,
  resolveActiveKeyCountForChart,
  resolveTargetKeyCount,
  selectDancerPropAnimName,
  shouldBotplayTriggerCupAttack,
  shouldDrawShaggySoloLegs,
  shouldFlipCharacter,
  YOUR_MIX_MAX_ENGINE_LANES,
} from './inputUtils';
import { getFramesByPrefix } from './sparrowParser';
import { drawSparrowFrame } from './sparrowRenderer';
import type {
  ChartNote,
  EngineSettings,
  GameState,
  JudgementRating,
  KeyCount,
  NoteDirection,
  ParsedChart,
  PlayStats,
  SongCatalogEntry,
} from './types';

export const VIRTUAL_WIDTH = 1280;
export const VIRTUAL_HEIGHT = 720;

const NOTE_PREFIXES: Record<NoteDirection, string> = {
  0: 'purple instance 1',
  1: 'blue instance 1',
  2: 'green instance 1',
  3: 'red instance 1',
};

const HOLD_PIECE_PREFIXES: Record<NoteDirection, string> = {
  0: 'purple hold piece instance 1',
  1: 'blue hold piece instance 1',
  2: 'green hold piece instance 1',
  3: 'red hold piece instance 1',
};

const HOLD_END_PREFIXES: Record<NoteDirection, string> = {
  0: 'pruple end hold instance 1',
  1: 'blue hold end instance 1',
  2: 'green hold end instance 1',
  3: 'red hold end instance 1',
};

const STRUM_STATIC_PREFIXES: Record<NoteDirection, string> = {
  0: 'arrow static instance 1',
  1: 'arrow static instance 2',
  2: 'arrow static instance 4',
  3: 'arrow static instance 3',
};

const STRUM_PRESS_PREFIXES: Record<NoteDirection, string> = {
  0: 'left press instance 1',
  1: 'down press instance 1',
  2: 'up press instance 1',
  3: 'right press instance 1',
};

const STRUM_CONFIRM_PREFIXES: Record<NoteDirection, string> = {
  0: 'left confirm instance 1',
  1: 'down confirm instance 1',
  2: 'up confirm instance 1',
  3: 'right confirm instance 1',
};

const SPLASH_PREFIXES: Record<NoteDirection, string> = {
  0: 'note impact 1 purple',
  1: 'note impact 1  blue',
  2: 'note impact 1 green',
  3: 'note impact 1 red',
};

const HOLD_COVER_NAMES: Record<NoteDirection, { atlas: string; prefix: string }> = {
  0: { atlas: 'holdCoverPurple', prefix: 'holdCoverPurple' },
  1: { atlas: 'holdCoverBlue', prefix: 'holdCoverBlue' },
  2: { atlas: 'holdCoverGreen', prefix: 'holdCoverGreen' },
  3: { atlas: 'holdCoverRed', prefix: 'holdCoverRed' },
};

const SING_ANIMS: Record<NoteDirection, string> = {
  0: 'singLEFT',
  1: 'singDOWN',
  2: 'singUP',
  3: 'singRIGHT',
};

const MISS_ANIMS: Record<NoteDirection, string> = {
  0: 'singLEFTmiss',
  1: 'singDOWNmiss',
  2: 'singUPmiss',
  3: 'singRIGHTmiss',
};

const MAX_KEYS = YOUR_MIX_MAX_ENGINE_LANES;

interface CharacterRuntime {
  loaded: LoadedCharacter | null;
  animName: string;
  animElapsedMs: number;
  holdTimerMs: number;
  danceToggle: boolean;
  specialAnimUntilMs: number;
}

interface SplashSlot {
  active: boolean;
  dir: NoteDirection;
  elapsedMs: number;
  x: number;
  y: number;
}

interface PopupSlot {
  active: boolean;
  rating: JudgementRating;
  combo: number;
  x: number;
  y: number;
  vy: number;
  vx: number;
  elapsedMs: number;
}

interface RunningTankman {
  x: number;
  y: number;
  vx: number;
  flipX: boolean;
  elapsedMs: number;
  shot: boolean;
}

interface FlyingSpraycan {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  state: 'flying' | 'shot' | 'exploded';
  elapsedMs: number;
}

interface SharedGameplayAssets {
  notesAtlas: SparrowAtlasAsset | null;
  ekNotesAtlas: SparrowAtlasAsset | null;
  splashesAtlas: SparrowAtlasAsset | null;
  holdCovers: Record<NoteDirection, SparrowAtlasAsset | null>;
  healthBarImg: HTMLImageElement | null;
  botplayImg: HTMLImageElement | null;
  bfIconImg: HTMLImageElement | HTMLCanvasElement | null;
  oppIconImg: HTMLImageElement | HTMLCanvasElement | null;
  countdownImgs: Record<'ready' | 'set' | 'go', HTMLImageElement | null>;
  judgementImgs: Record<'sick' | 'good' | 'bad' | 'shit', HTMLImageElement | null>;
  comboImg: HTMLImageElement | null;
  numImgs: Array<HTMLImageElement | null>;
}

const PHILLY_LIGHT_COLORS = ['#31a2fd', '#31fd8c', '#fb33f5', '#fd4531', '#fba633'];
const BIH_DODGE_STEPS = new Set([160, 232, 912, 936, 1029, 1100, 1431, 1543, 1577]);
const BIH_BLASTER_STEPS = new Set([405, 415, 430, 455, 481, 674, 684, 700, 710, 725, 735]);
const BAD_TIME_BONE_STEPS = new Set([
  32, 140, 268, 333, 528, 669, 720, 778, 832, 856, 941, 969, 1072, 1136, 1232, 1313, 1366, 1456,
]);
const BAD_TIME_BLUE_STEPS = new Set([140, 333, 669, 778, 856, 969, 1136, 1313, 1456]);
const CUP_PEW_TECH_STEPS = new Set([452, 833, 1215]);
const CUP_PEW_KNOCKOUT_STEPS = new Set([308, 465, 722, 820, 977, 1283, 1412]);
const CUP_HADOKEN_KNOCKOUT_STEPS = new Set([142, 398, 501, 647, 772, 1598]);
const CUP_ROUNDABOUT_STEPS = new Set([603, 912]);
const CUP_PEW_DEVIL_STEPS = new Set([40, 208, 448, 800, 1232]);

export class FnfGameLoop {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio: RhythmAudioEngine;
  private onStatsUpdate: (stats: PlayStats) => void;
  private onStateChange: (state: GameState, stats: PlayStats) => void;
  private onBeatPulse?: (beat: number) => void;

  private rafId: number | null = null;
  private lastPerfTime = 0;
  private gameState: GameState = 'title';
  private settings: EngineSettings;
  private catalogEntry: SongCatalogEntry | null = null;
  private chart: ParsedChart | null = null;
  private notes: ChartNote[] = [];

  private stage: LoadedStage | null = null;
  private bfChar: CharacterRuntime = { loaded: null, animName: 'idle', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };
  private oppChar: CharacterRuntime = { loaded: null, animName: 'idle', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };
  private gfChar: CharacterRuntime = { loaded: null, animName: 'danceRight', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };

  // Extra stage characters (SPAGHETTI LE SSERAFIM cast)
  private yunjinChar: CharacterRuntime = { loaded: null, animName: 'idle', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };
  private chaewonChar: CharacterRuntime = { loaded: null, animName: 'idle', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };
  private eunchaeChar: CharacterRuntime = { loaded: null, animName: 'idle', animElapsedMs: 0, holdTimerMs: 0, danceToggle: false, specialAnimUntilMs: 0 };
  private sserafimVisible: boolean[] = [true, false, false, false, false, true];
  private sserafimSinging: boolean[] = [false, false, false, false, false, false];
  private sserafimDarkAmt = 0;
  private sserafimCoverVisible = false;
  private sserafimDoorVisible = false;
  private sserafimDoorKickPending = false;
  private sserafimGfBeautiful = false;
  private sserafimFlashAlpha = 0;
  private sserafimLightsAlpha = 0;
  private sserafimPulseActive = false;

  // SoniBuild36 (Carlos Sonic.exe V-Slice mod) state
  private s1CardElapsedMs = -1;
  private healthBarHidden = false;
  private soniFade: {
    color: string;
    elapsedMs: number;
    durationMs: number;
    fadeIn: boolean;
    applyToHud: boolean;
  } | null = null;
  private soniFlash: {
    color: string;
    elapsedMs: number;
    durationMs: number;
    applyToHud: boolean;
  } | null = null;
  private soniJumpscareMs = -1;
  private brokenFlyingNotes = false;
  private gfBeatSpeed = 1;
  private iconBeatSpeed = 1;
  private playerScrollSpeed = 1.6;
  private opponentScrollSpeed = 1.6;
  private scrollTween: {
    target: 'player' | 'opponent' | 'both';
    startVal: number;
    endVal: number;
    elapsedMs: number;
    durationMs: number;
  } | null = null;
  private soniTransitionPauseMs = 0;
  private soniBlueReceptorsMs = 0;
  private gfScaredLoop = false;
  private bfScaredLoop = false;

  // Babs Sneed HARDPORT dynamics
  private tiaraVisible = false;
  private spoonVisible = false;
  private tiaraAnim = 'idle';
  private tiaraAnimElapsedMs = 0;
  private spoonAnim = 'idle';
  private spoonAnimElapsedMs = 0;
  private babsHidden = false;
  private babsGobackPending = false;

  // SoniBuild36 Your Mix pre-baked zero-lag visual buffers
  private yourMixBgFrames: HTMLCanvasElement[] = [];
  private yourMixBgCursor = 0;
  private yourMixRedNotes: HTMLCanvasElement[] = [];
  private yourMixHitCounter = 0;

  // Indie Cross Nightmare Run, Burning In Hell, Bad Time & Cuphead mechanics
  private nmHallwayLoopIdx = 0;
  private nmDarkMode = false;
  private nmStairsMode = false;
  private nmScrollOffset = 0;
  private sansBattleUI = false;
  private utModeActive = false;
  private utHeartX = 0;
  private utHeartY = 0;
  private utMoveKeys = { left: false, down: false, up: false, right: false };
  private sansDodgeWindow: {
    active: boolean;
    step: number;
    kind: 'sans' | 'orange' | 'blue' | 'hadoken' | 'roundabout';
    elapsedMs: number;
    deadlineMs: number;
    dodged: boolean;
  } | null = null;
  private sansDodgeAnimMs = 0;
  private sansBlasters: Array<{ elapsedMs: number; y: number; side: number }> = [];
  private cupCardPct = 0;
  private cupPewActive = false;
  private cupAttackCooldownMs = 0;
  private cupCardAnim: 'normal' | 'filled' | 'used' | 'parry' = 'normal';
  private cupCardAnimMs = 0;
  private cupProjectiles: Array<{
    type: 'pew' | 'hadoken' | 'roundabout' | 'laser' | 'greenShot';
    elapsedMs: number;
    x: number;
    y: number;
    returned: boolean;
  }> = [];

  private randomBgSprite: RandomSpriteResource | null = null;
  private randomNoteSprite: RandomSpriteResource | null = null;
  private randomCharSprites: {
    bf?: RandomSpriteResource | null;
    dad?: RandomSpriteResource | null;
    gf?: RandomSpriteResource | null;
  } = {};

  private assets: SharedGameplayAssets = {
    notesAtlas: null,
    ekNotesAtlas: null,
    splashesAtlas: null,
    holdCovers: { 0: null, 1: null, 2: null, 3: null },
    healthBarImg: null,
    botplayImg: null,
    bfIconImg: null,
    oppIconImg: null,
    countdownImgs: { ready: null, set: null, go: null },
    judgementImgs: { sick: null, good: null, bad: null, shit: null },
    comboImg: null,
    numImgs: new Array(10).fill(null),
  };

  private countdownActive = false;
  private countdownElapsedMs = 0;
  private countdownStage = -1;
  private songStarted = false;
  private songTimeMs = 0;
  private songDurationMs = 60000;
  private lastBeat = -999;
  private lastStep = -999;
  private processedEventIdx = 0;

  private camX = 660;
  private camY = 520;
  private camTargetX = 660;
  private camTargetY = 520;
  private camZoom = 0.9;
  private camBaseZoom = 0.9;
  private stageDefaultZoom = 0.9;
  private camBopIntensity = 1.0;
  private camBopRate = 4;
  private hudZoom = 1.0;
  private iconScale = 1.0;
  private visualHealth = 1.0;
  private activeKeyCount: KeyCount = 4;

  // Stage-specific dynamics
  private phillyLightIdx = 0;
  private phillyLightAlpha = 1;
  private trainMoving = false;
  private trainX = 2000;
  private trainCooldownBeats = 0;
  private fastCarActive = false;
  private fastCarX = -1200;
  private lightningFlashAlpha = 0;
  private lightningAnimRemainingMs = 0;
  private screenShakeTrauma = 0;
  private inkOverlayAlpha = 0;
  private runningTankmen: RunningTankman[] = [];
  private spraycan: FlyingSpraycan = { active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, state: 'flying', elapsedMs: 0 };
  private gfDemonFlashMs = 0;

  // Input state (supports up to 9K multi-key + independent keyboard & touch hold tracking)
  private keyboardHeldDirs: boolean[] = new Array(MAX_KEYS).fill(false);
  private touchHeldDirs: boolean[] = new Array(MAX_KEYS).fill(false);
  private heldDirs: boolean[] = new Array(MAX_KEYS).fill(false);
  private oppConfirmTimers: number[] = new Array(MAX_KEYS).fill(0);
  private playerConfirmTimers: number[] = new Array(MAX_KEYS).fill(0);
  private canvasPointers = new Map<number, number>();

  // Pooled FX buffers (zero GC in loop)
  private splashPool: SplashSlot[] = Array.from({ length: 16 }, () => ({
    active: false,
    dir: 0,
    elapsedMs: 0,
    x: 0,
    y: 0,
  }));
  private splashCursor = 0;

  private popupPool: PopupSlot[] = Array.from({ length: 12 }, () => ({
    active: false,
    rating: 'sick',
    combo: 0,
    x: 0,
    y: 0,
    vy: 0,
    vx: 0,
    elapsedMs: 0,
  }));
  private popupCursor = 0;

  private stats: PlayStats = {
    score: 0,
    misses: 0,
    combo: 0,
    maxCombo: 0,
    health: 1.0,
    sick: 0,
    good: 0,
    bad: 0,
    shit: 0,
    accuracy: 100,
    rank: 'S+',
    victory: false,
    songTimeMs: 0,
    durationMs: 60000,
  };

  private hudEmitAccMs = 0;
  private lastStatsEmitPerf = 0;
  private firstActiveNoteIdx = 0;
  private renderCooldownMs = 0;
  private disposed = false;

  private emitStatsThrottled(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastStatsEmitPerf < 80) return;
    this.lastStatsEmitPerf = now;
    this.hudEmitAccMs = 0;
    this.stats.songTimeMs = Math.max(0, this.songTimeMs);
    this.stats.durationMs = this.songDurationMs;
    this.onStatsUpdate({ ...this.stats });
  }

  constructor(
    canvas: HTMLCanvasElement,
    audio: RhythmAudioEngine,
    settings: EngineSettings,
    onStatsUpdate: (stats: PlayStats) => void,
    onStateChange: (state: GameState, stats: PlayStats) => void,
    onBeatPulse?: (beat: number) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas2D context unavailable');
    this.ctx = context;
    this.audio = audio;
    this.settings = settings;
    this.onStatsUpdate = onStatsUpdate;
    this.onStateChange = onStateChange;
    this.onBeatPulse = onBeatPulse;

    this.attachInputListeners();
  }

  updateSettings(next: EngineSettings): void {
    const prevKeyCount = this.settings.keyCount;
    const prevOppMode = this.settings.playAsOpponent;
    this.settings = next;
    this.audio.setVolume(next.volume, next.muted);
    this.audio.setPlaybackRate(next.playbackRate || 1);
    if (
      this.chart &&
      (prevOppMode !== next.playAsOpponent ||
        (!this.chart.yourMixMode && prevKeyCount !== next.keyCount))
    ) {
      this.rebuildNotesForActiveMode();
    }
  }

  getActiveKeyCount(): KeyCount {
    return this.activeKeyCount;
  }

  private rebuildNotesForActiveMode(): void {
    if (!this.chart) return;
    const targetKeys = resolveActiveKeyCountForChart(this.chart, this.settings.keyCount);
    this.activeKeyCount = targetKeys;
    const baseNotes = resetChartNoteStates(this.chart.notes).map((n) => {
      const flippedSide = this.settings.playAsOpponent ? !n.isPlayer : n.isPlayer;
      return {
        ...n,
        isPlayer: flippedSide,
      };
    });
    this.notes = expandNotesToKeyCount(baseNotes, targetKeys).filter(
      (n) => this.songDurationMs <= 5000 || n.timeMs <= this.songDurationMs + 300
    );
    this.notes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
    this.firstActiveNoteIdx = 0;
    const effectiveTimeMs = this.songTimeMs - this.settings.audioOffsetMs;
    for (const n of this.notes) {
      if (n.timeMs < effectiveTimeMs - SAFE_ZONE_OFFSET_MS) {
        n.hit = true;
        n.sustainCompleted = true;
      }
    }
  }

  async preloadSharedAssets(): Promise<void> {
    const [
      notesAtlas,
      ekNotesAtlas,
      splashesAtlas,
      hcPurple,
      hcBlue,
      hcGreen,
      hcRed,
      healthBarImg,
      botplayImg,
      bfIconImg,
      readyImg,
      setImg,
      goImg,
      sickImg,
      goodImg,
      badImg,
      shitImg,
      comboImg,
      ...numImgs
    ] = await Promise.all([
      loadSparrowAtlas('preload/images/NOTE_assets'),
      loadExtraKeysNotesAtlas(),
      loadSparrowAtlas('shared/images/noteSplashes'),
      loadSparrowAtlas('shared/images/holdCoverPurple'),
      loadSparrowAtlas('shared/images/holdCoverBlue'),
      loadSparrowAtlas('shared/images/holdCoverGreen'),
      loadSparrowAtlas('shared/images/holdCoverRed'),
      loadImage('shared/images/healthBar.png'),
      loadImage('/fnf/botplay.png'),
      loadImage('preload/images/icons/icon-bf.png'),
      loadImage('shared/images/ui/countdown/funkin/ready.png'),
      loadImage('shared/images/ui/countdown/funkin/set.png'),
      loadImage('shared/images/ui/countdown/funkin/go.png'),
      loadImage('preload/images/ui/popup/funkin/sick.png'),
      loadImage('preload/images/ui/popup/funkin/good.png'),
      loadImage('preload/images/ui/popup/funkin/bad.png'),
      loadImage('preload/images/ui/popup/funkin/shit.png'),
      loadImage('preload/images/ui/popup/funkin/combo.png'),
      ...Array.from({ length: 10 }, (_, i) => loadImage(`preload/images/ui/popup/funkin/num${i}.png`)),
    ]);

    this.assets.notesAtlas = notesAtlas;
    this.assets.ekNotesAtlas = ekNotesAtlas;
    this.assets.splashesAtlas = splashesAtlas;
    this.assets.holdCovers = { 0: hcPurple, 1: hcBlue, 2: hcGreen, 3: hcRed };
    this.assets.healthBarImg = healthBarImg;
    this.assets.botplayImg = botplayImg;
    this.assets.bfIconImg = bfIconImg;
    this.assets.countdownImgs = { ready: readyImg, set: setImg, go: goImg };
    this.assets.judgementImgs = { sick: sickImg, good: goodImg, bad: badImg, shit: shitImg };
    this.assets.comboImg = comboImg;
    this.assets.numImgs = numImgs;

    // Preload audio SFX (countdown, miss notes, Week 2 thunder, gameover)
    await Promise.all([
      this.audio.preloadSfx('introTHREE', resolveFnfUrl('shared/sounds/gameplay/countdown/funkin/introTHREE.mp3')),
      this.audio.preloadSfx('introTWO', resolveFnfUrl('shared/sounds/gameplay/countdown/funkin/introTWO.mp3')),
      this.audio.preloadSfx('introONE', resolveFnfUrl('shared/sounds/gameplay/countdown/funkin/introONE.mp3')),
      this.audio.preloadSfx('introGO', resolveFnfUrl('shared/sounds/gameplay/countdown/funkin/introGO.mp3')),
      this.audio.preloadSfx('miss1', resolveFnfUrl('shared/sounds/missnote1.mp3')),
      this.audio.preloadSfx('miss2', resolveFnfUrl('shared/sounds/missnote2.mp3')),
      this.audio.preloadSfx('miss3', resolveFnfUrl('shared/sounds/missnote3.mp3')),
      this.audio.preloadSfx('thunder1', resolveFnfUrl('week2/sounds/thunder_1.mp3')),
      this.audio.preloadSfx('thunder2', resolveFnfUrl('week2/sounds/thunder_2.mp3')),
      this.audio.preloadSfx('gameover', resolveFnfUrl('shared/sounds/gameplay/gameover/fnf_loss_sfx.mp3')),
    ]);
  }

  private buildVocalCandidates(vocalsId: string, suffix: string, explicitUrl?: string): string[] {
    if (explicitUrl) return [explicitUrl];
    const songId = this.chart?.songId || '';
    const stripped = vocalsId.replace(/-dark$/, '');
    const urls = [
      resolveFnfUrl(`songs/${songId}/Voices-${vocalsId}${suffix}.mp3`),
      resolveFnfUrl(`songs/${songId}/Voices-${stripped}${suffix}.mp3`),
    ];
    if (suffix) {
      urls.push(
        resolveFnfUrl(`songs/${songId}/Voices-${vocalsId}.mp3`),
        resolveFnfUrl(`songs/${songId}/Voices-${stripped}.mp3`)
      );
    }
    return Array.from(new Set(urls));
  }

  async loadAndStartSong(
    chart: ParsedChart,
    catalogEntry: SongCatalogEntry | null,
    skipCountdown = false
  ): Promise<void> {
    this.audio.stopMenuMusic();
    this.audio.stopSong();
    this.chart = chart;
    this.catalogEntry = catalogEntry;
    this.notes = resetChartNoteStates(chart.notes);

    const suffix =
      chart.instVariation !== undefined
        ? chart.instVariation
          ? `-${chart.instVariation}`
          : ''
        : chart.variation && chart.variation !== 'default'
          ? `-${chart.variation}`
          : '';
    const instUrls = chart.instUrl
      ? chart.songId === 'randomizer-mix'
        ? Array.from(new Set([chart.instUrl, resolveFnfUrl('songs/bopeebo/Inst.mp3')]))
        : [chart.instUrl]
      : Array.from(
          new Set([
            resolveFnfUrl(`songs/${chart.songId}/Inst${suffix}.mp3`),
            resolveFnfUrl(`songs/${chart.songId}/Inst.mp3`),
          ])
        );
    const bfVocalUrls = chart.playerVocalsUrl
      ? chart.songId === 'randomizer-mix'
        ? Array.from(new Set([chart.playerVocalsUrl, resolveFnfUrl('songs/bopeebo/Voices-bf.mp3')]))
        : [chart.playerVocalsUrl]
      : chart.songId === 'blazin'
        ? []
        : this.buildVocalCandidates(chart.playerVocalsId, suffix);
    const oppVocalUrls = chart.opponentVocalsUrl
      ? chart.songId === 'randomizer-mix'
        ? Array.from(new Set([chart.opponentVocalsUrl, resolveFnfUrl('songs/darnell/Voices-darnell.mp3')]))
        : [chart.opponentVocalsUrl]
      : chart.songId === 'spaghetti' || chart.songId === 'blazin'
        ? []
        : chart.opponentVocalsId === chart.playerVocalsId
          ? []
          : chart.instUrl
            ? []
            : this.buildVocalCandidates(chart.opponentVocalsId, suffix);

    const mechs = chart.randomMechanics || [];
    const wantSansSfx =
      chart.stageId === 'sansHall' || mechs.includes('bone_dodge') || mechs.includes('ut_battle');
    const wantCupSfx =
      chart.stageId === 'cupField' || chart.stageId === 'devilHall' || mechs.includes('cup_attacks');

    if (wantSansSfx) {
      Promise.all([
        this.audio.preloadSfx('sansNotice', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/sounds/notice.ogg')),
        this.audio.preloadSfx('sansAttack', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/sounds/sansattack.ogg')),
        this.audio.preloadSfx('sansDodge', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/sounds/dodge.ogg')),
        this.audio.preloadSfx('readyGas', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/sounds/readygas.ogg')),
        this.audio.preloadSfx('shootGas', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/sounds/shootgas.ogg')),
      ]).catch(() => {});
    }

    if (wantCupSfx) {
      Promise.all([
        this.audio.preloadSfx('cupPew0', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/attacks/pea0.ogg')),
        this.audio.preloadSfx('cupPew1', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/attacks/pea1.ogg')),
        this.audio.preloadSfx('cupPew2', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/attacks/pea2.ogg')),
        this.audio.preloadSfx('cupShoot', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/shoot.ogg')),
        this.audio.preloadSfx('cupPreShoot', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/pre_shoot.ogg')),
        this.audio.preloadSfx('cupDodge', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/dodge.ogg')),
        this.audio.preloadSfx('cupParry', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/parry.ogg')),
        this.audio.preloadSfx('cupHurt', resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/sounds/hurt.ogg')),
      ]).catch(() => {});
    }

    if (chart.songId === 'sonibuild36' || chart.stageId === 'fakehill') {
      this.audio.preloadSfx('soniscrimer', '/mods/sonibuild36/sounds/scrimer.ogg').catch(() => {});
    }

    this.randomBgSprite = null;
    this.randomNoteSprite = null;
    this.randomCharSprites = {};
    this.yourMixBgFrames = [];
    this.yourMixBgCursor = 0;
    this.yourMixRedNotes = [];

    const yourMixPoolPromise: Promise<Array<HTMLImageElement | null>> = chart.yourMixMode
      ? Promise.race([
          Promise.all(YOUR_MIX_BG_URLS.map((u) => loadImage(u).catch(() => null))),
          new Promise<Array<HTMLImageElement | null>>((resolve) =>
            setTimeout(() => resolve([]), 2800)
          ),
        ])
      : Promise.resolve([]);

    const [
      _,
      stage,
      bfLoaded,
      oppLoaded,
      gfLoaded,
      playerIconImg,
      oppIconImg,
      instBuf,
      bfBuf,
      oppBuf,
      rBg,
      rNote,
      rCharBf,
      rCharDad,
      rCharGf,
      yourMixLoadedImgs,
    ] = await Promise.all([
      this.assets.notesAtlas ? Promise.resolve() : this.preloadSharedAssets(),
      loadStage(chart.stageId),
      loadCharacter(chart.playerId),
      loadCharacter(chart.opponentId),
      loadCharacter(chart.girlfriendId),
      loadGameplayIcon(chart.playerId, undefined, 'bf'),
      loadGameplayIcon(chart.opponentId, catalogEntry?.iconConfig, catalogEntry?.iconId),
      this.audio.decodeFirstAvailableUrl(instUrls),
      bfVocalUrls.length > 0 ? this.audio.decodeFirstAvailableUrl(bfVocalUrls) : Promise.resolve(null),
      oppVocalUrls.length > 0 ? this.audio.decodeFirstAvailableUrl(oppVocalUrls) : Promise.resolve(null),
      chart.randomBgSpriteUrl ? loadRandomSpriteResource(chart.randomBgSpriteUrl) : Promise.resolve(null),
      chart.randomNoteSpriteUrl ? loadRandomSpriteResource(chart.randomNoteSpriteUrl) : Promise.resolve(null),
      chart.randomCharSprites?.bf ? loadRandomSpriteResource(chart.randomCharSprites.bf) : Promise.resolve(null),
      chart.randomCharSprites?.dad ? loadRandomSpriteResource(chart.randomCharSprites.dad) : Promise.resolve(null),
      chart.randomCharSprites?.gf ? loadRandomSpriteResource(chart.randomCharSprites.gf) : Promise.resolve(null),
      yourMixPoolPromise,
    ]);

    if (this.disposed) return;

    this.randomBgSprite = rBg;
    this.randomNoteSprite = rNote;
    this.randomCharSprites = { bf: rCharBf, dad: rCharDad, gf: rCharGf };

    if (chart.yourMixMode && typeof document !== 'undefined') {
      const validBgs: Array<HTMLImageElement | HTMLCanvasElement> = yourMixLoadedImgs.filter(
        (im): im is HTMLImageElement => Boolean(im && im.width > 0 && im.height > 0)
      );
      for (const im of stage.images.values()) {
        if (im && im.width > 0) validBgs.push(im);
      }
      for (const bgSrc of validBgs.slice(0, 18)) {
        const bgCanvas = document.createElement('canvas');
        bgCanvas.width = 640;
        bgCanvas.height = 360;
        const bctx = bgCanvas.getContext('2d');
        if (bctx) {
          bctx.drawImage(bgSrc, 0, 0, 640, 360);
          // 52% darker + scary blood-red hue pre-baked once so 0 per-frame filter cost
          bctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
          bctx.fillRect(0, 0, 640, 360);
          bctx.globalCompositeOperation = 'multiply';
          bctx.fillStyle = 'rgb(190, 24, 34)';
          bctx.fillRect(0, 0, 640, 360);
          bctx.globalCompositeOperation = 'source-over';
          bctx.fillStyle = 'rgba(130, 0, 14, 0.34)';
          bctx.fillRect(0, 0, 640, 360);
          this.yourMixBgFrames.push(bgCanvas);
        }
      }

      // Pre-bake 18 varied blood-red randomized note sprites (sampled from note frames & loaded sprites)
      const noteSprites: HTMLCanvasElement[] = [];
      const addRedNoteCanvas = (drawFn: (nctx: CanvasRenderingContext2D) => void) => {
        const nc = document.createElement('canvas');
        nc.width = 104;
        nc.height = 104;
        const nctx = nc.getContext('2d');
        if (!nctx) return;
        drawFn(nctx);
        nctx.globalCompositeOperation = 'source-atop';
        nctx.fillStyle = 'rgba(195, 8, 22, 0.62)';
        nctx.fillRect(0, 0, 104, 104);
        nctx.globalCompositeOperation = 'source-over';
        noteSprites.push(nc);
      };

      if (this.assets.notesAtlas) {
        const na = this.assets.notesAtlas;
        for (const prefix of Object.values(NOTE_PREFIXES)) {
          const fr = getFramesByPrefix(na.frames, prefix)[0];
          if (fr) {
            addRedNoteCanvas((nctx) => {
              drawSparrowFrame(nctx, na.image, fr, 52, 52, 0.64, 0.64, 'center', na.sheetScale);
            });
          }
        }
      }
      for (const bgSrc of validBgs.slice(0, 12)) {
        addRedNoteCanvas((nctx) => {
          nctx.save();
          nctx.beginPath();
          nctx.arc(52, 52, 44, 0, Math.PI * 2);
          nctx.clip();
          nctx.drawImage(bgSrc, 4, 4, 96, 96);
          nctx.restore();
          nctx.strokeStyle = '#ff2a4d';
          nctx.lineWidth = 4;
          nctx.beginPath();
          nctx.arc(52, 52, 44, 0, Math.PI * 2);
          nctx.stroke();
        });
      }
      if (oppLoaded?.type === 'image' && oppLoaded.staticImage) {
        const eyeImg = oppLoaded.staticImage;
        addRedNoteCanvas((nctx) => {
          nctx.drawImage(eyeImg, 8, 8, 88, 88);
        });
      }
      this.yourMixRedNotes = noteSprites;
    }

    const downscaleOversizedMap = (targetStage: LoadedStage) => {
      const scaledHolder = targetStage as unknown as {
        scaled?: Map<string, { canvas: HTMLCanvasElement; origW: number; origH: number }>;
      };
      const addEntry = (key: string, img: HTMLImageElement) => {
        if (img.width <= 2048 || typeof document === 'undefined') return;
        const sc = 2048 / img.width;
        const c = document.createElement('canvas');
        c.width = Math.max(2, Math.round(img.width * sc));
        c.height = Math.max(2, Math.round(img.height * sc));
        const cctx = c.getContext('2d');
        if (cctx) {
          cctx.drawImage(img, 0, 0, c.width, c.height);
          scaledHolder.scaled ??= new Map();
          scaledHolder.scaled.set(key, { canvas: c, origW: img.width, origH: img.height });
        }
      };
      for (const [k, img] of targetStage.images.entries()) {
        addEntry(k, img);
      }
      if (targetStage.extraImages) {
        const floorImg = targetStage.extraImages.get('floor');
        if (floorImg) addEntry('__extra_floor', floorImg);
      }
    };
    downscaleOversizedMap(stage);
    if (stage.extraStages) {
      for (const es of stage.extraStages.values()) {
        downscaleOversizedMap(es);
      }
    }

    this.stage = stage;
    this.assets.bfIconImg = playerIconImg || this.assets.bfIconImg;
    this.assets.oppIconImg = oppIconImg || this.assets.bfIconImg;
    this.bfChar = {
      loaded: bfLoaded,
      animName: bfLoaded?.config.animations.some((a) => a.name === 'danceRight') ? 'danceRight' : 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: 0,
    };
    this.oppChar = {
      loaded: oppLoaded,
      animName: oppLoaded?.config.animations.some((a) => a.name === 'danceRight') ? 'danceRight' : 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: 0,
    };
    this.gfChar = {
      loaded: gfLoaded,
      animName: gfLoaded?.config.animations.some((a) => a.name === 'danceRight') ? 'danceRight' : 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: 0,
    };
    const yunjinLoaded = stage.extraChars?.get('yunjin') || null;
    this.yunjinChar = {
      loaded: yunjinLoaded,
      animName: yunjinLoaded?.config.animations.some((a) => a.name === 'doorclosed') ? 'doorclosed' : 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: yunjinLoaded?.config.animations.some((a) => a.name === 'doorclosed') ? 1100 : 0,
    };
    this.chaewonChar = {
      loaded: stage.extraChars?.get('chaewon') || null,
      animName: 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: 0,
    };
    this.eunchaeChar = {
      loaded: stage.extraChars?.get('eunchae') || null,
      animName: 'idle',
      animElapsedMs: 0,
      holdTimerMs: 0,
      danceToggle: false,
      specialAnimUntilMs: 0,
    };

    this.audio.setSongBuffers(instBuf, bfBuf, oppBuf);
    if (chart.yourMixMode && bfBuf) {
      try {
        const vocalSamples = bfBuf.getChannelData(0);
        const targetKeys = resolveActiveKeyCountForChart(chart, this.settings.keyCount);
        this.chart = {
          ...chart,
          notes: boostYourMixWithVocalPcm(chart.notes, vocalSamples, bfBuf.sampleRate, targetKeys),
        };
      } catch {
        // Keep base vocal-synced chart if PCM read fails
      }
    }
    const audioDurMs = this.audio.getSongDurationMs();
    // If real audio decoded and chart has leftover post-audio template sections (like Garcello's Fading),
    // align song duration cleanly to the real decoded audio length.
    const hasExcessPostAudioNotes =
      audioDurMs > 5000 && chart.notes.some((n) => n.timeMs > audioDurMs + 2500);
    this.songDurationMs =
      audioDurMs > 5000 && hasExcessPostAudioNotes
        ? audioDurMs
        : Math.max(chart.durationMs, audioDurMs);

    // Stage-accurate camera setup (respects low-zoom stages like sserafim 0.5x while giving cramped stages breathing room)
    const rawZoom = stage.config.cameraZoom || 0.9;
    this.stageDefaultZoom = stage.id === 'babsBackyard' ? rawZoom : rawZoom > 0.92 ? 0.92 : Math.max(0.42, rawZoom);
    this.camBaseZoom = this.stageDefaultZoom;
    this.camZoom = this.camBaseZoom;
    this.camBopIntensity = 1.0;
    this.camBopRate = 4;

    const bfPos = stage.config.characters.bf.position;
    const dadPos = stage.config.characters.dad.position;
    const gfPos = stage.config.characters.gf.position;
    const initialCam = computeCameraFocusTarget({
      target: 'mid',
      stageId: stage.id,
      stageZoom: this.stageDefaultZoom,
      bfPos,
      dadPos,
      gfPos,
    });
    this.camTargetX = initialCam.x;
    this.camTargetY = initialCam.y;
    this.camX = this.camTargetX;
    this.camY = this.camTargetY;

    const effectiveSkipCountdown = skipCountdown || chart.songId === 'sonibuild36';
    this.resetRunState(effectiveSkipCountdown);
    this.setState('playing');
    this.startLoop();
  }

  private resetRunState(skipCountdown = false): void {
    const targetKeys = resolveActiveKeyCountForChart(this.chart, this.settings.keyCount);
    this.activeKeyCount = targetKeys;
    const rawNotes = resetChartNoteStates(this.chart?.notes || []).map((n) => ({
      ...n,
      isPlayer: this.settings.playAsOpponent ? !n.isPlayer : n.isPlayer,
    }));
    const expanded = expandNotesToKeyCount(rawNotes, targetKeys);
    this.notes =
      this.songDurationMs > 5000
        ? expanded.filter((n) => n.timeMs <= this.songDurationMs + 300)
        : expanded;
    this.notes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
    this.firstActiveNoteIdx = 0;

    this.processedEventIdx = 0;
    this.lastBeat = -999;
    this.lastStep = -999;
    this.keyboardHeldDirs.fill(false);
    this.touchHeldDirs.fill(false);
    this.heldDirs.fill(false);
    this.oppConfirmTimers.fill(0);
    this.playerConfirmTimers.fill(0);
    this.canvasPointers.clear();
    this.trainMoving = false;
    this.trainX = 2000;
    this.trainCooldownBeats = 0;
    this.fastCarActive = false;
    this.fastCarX = -1200;
    this.lightningFlashAlpha = 0;
    this.lightningAnimRemainingMs = 0;
    this.screenShakeTrauma = 0;
    this.inkOverlayAlpha = 0;
    this.runningTankmen = [];
    this.spraycan = { active: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, state: 'flying', elapsedMs: 0 };
    this.gfDemonFlashMs = 0;
    this.sserafimVisible = [true, false, false, false, false, true];
    this.sserafimSinging = [false, false, false, false, false, false];
    this.sserafimDarkAmt = 0;
    this.sserafimCoverVisible = false;
    this.sserafimDoorVisible = false;
    this.sserafimDoorKickPending = false;
    this.sserafimGfBeautiful = false;
    this.sserafimFlashAlpha = 0;
    this.sserafimLightsAlpha = 0;
    this.sserafimPulseActive = false;
    this.s1CardElapsedMs = this.chart?.songId === 'sonibuild36' ? 0 : -1;
    this.healthBarHidden = false;
    this.soniFade = null;
    this.soniFlash = null;
    this.soniJumpscareMs = -1;
    this.brokenFlyingNotes = false;
    this.gfBeatSpeed = 1;
    this.iconBeatSpeed = 1;
    const baseScroll = this.chart?.scrollSpeed || 1.6;
    this.playerScrollSpeed = baseScroll;
    this.opponentScrollSpeed = baseScroll;
    this.scrollTween = null;
    this.soniTransitionPauseMs = 0;
    this.soniBlueReceptorsMs = 0;
    this.gfScaredLoop = false;
    this.bfScaredLoop = false;
    this.tiaraVisible = false;
    this.spoonVisible = false;
    this.tiaraAnim = 'idle';
    this.tiaraAnimElapsedMs = 0;
    this.spoonAnim = 'idle';
    this.spoonAnimElapsedMs = 0;
    this.babsHidden = false;
    this.babsGobackPending = false;
    this.yourMixHitCounter = 0;
    this.nmHallwayLoopIdx = 0;
    this.nmDarkMode = false;
    this.nmStairsMode = false;
    this.nmScrollOffset = 0;
    this.sansBattleUI = false;
    this.utModeActive = false;
    this.utHeartX = 0;
    this.utHeartY = 0;
    this.utMoveKeys = { left: false, down: false, up: false, right: false };
    this.sansDodgeWindow = null;
    this.sansDodgeAnimMs = 0;
    this.sansBlasters = [];
    this.cupCardPct = 0;
    this.cupPewActive = false;
    this.cupAttackCooldownMs = 0;
    this.cupCardAnim = 'normal';
    this.cupCardAnimMs = 0;
    this.cupProjectiles = [];
    this.visualHealth = 1.0;
    this.audio.setPlaybackRate(this.settings.playbackRate || 1);

    for (const s of this.splashPool) s.active = false;
    for (const p of this.popupPool) p.active = false;

    this.stats = {
      score: 0,
      misses: 0,
      combo: 0,
      maxCombo: 0,
      health: 1.0,
      sick: 0,
      good: 0,
      bad: 0,
      shit: 0,
      accuracy: 100,
      rank: 'S+',
      victory: false,
      songTimeMs: 0,
      durationMs: this.songDurationMs,
      yourMixDisplay: this.chart?.yourMixMode
        ? {
            keys: this.chart.displayKeysCount || '5,484,094,245',
            bpm: this.chart.displayBpm || '5,484,094,245',
            speed: this.chart.displayScrollSpeed || '999999999999999999...',
            notes: this.chart.displayNotesCount || '700,000,000,000,000',
          }
        : undefined,
    };

    if (skipCountdown) {
      this.countdownActive = false;
      this.songStarted = true;
      this.songTimeMs = 0;
      this.audio.playSong(0);
    } else {
      const crochet = (60 / (this.chart?.bpm || 120)) * 1000;
      this.countdownActive = true;
      this.countdownElapsedMs = 0;
      this.countdownStage = -1;
      this.songStarted = false;
      this.songTimeMs = -crochet * 5;
    }

    this.onStatsUpdate({ ...this.stats });
  }

  restartSong(): void {
    if (!this.chart) return;
    this.audio.stopMenuMusic();
    this.audio.stopSong();
    this.resetRunState(this.chart.songId === 'sonibuild36');
    this.setState('playing');
    this.startLoop();
  }

  pause(): void {
    if (this.gameState !== 'playing') return;
    this.audio.pauseSong();
    this.releaseAllInputs();
    this.render();
    this.setState('paused');
  }

  resume(): void {
    if (this.gameState !== 'paused') return;
    if (this.songStarted && this.soniTransitionPauseMs <= 0) {
      this.audio.resumeSong();
    }
    this.lastPerfTime = performance.now();
    this.setState('playing');
    this.startLoop();
  }

  stop(): void {
    this.audio.stopSong();
    this.releaseAllInputs();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private setState(next: GameState): void {
    this.gameState = next;
    document.body.dataset.state = next;
    this.onStateChange(next, { ...this.stats });
  }

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.gameState !== 'playing') {
      this.rafId = null;
      return;
    }
    this.lastPerfTime = performance.now();
    this.renderCooldownMs = 0;
    const tick = (now: number) => {
      if (this.disposed || this.gameState !== 'playing') {
        this.rafId = null;
        return;
      }
      const rawDt = (now - this.lastPerfTime) / 1000;
      this.lastPerfTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.renderCooldownMs -= dt * 1000;
      if (this.renderCooldownMs <= 0) {
        const r0 = performance.now();
        this.render();
        const renderMs = performance.now() - r0;
        const isAutomated = typeof navigator !== 'undefined' && navigator.webdriver;
        this.renderCooldownMs = computeRenderCooldownMs(renderMs, isAutomated);
      }

      if (!this.disposed && this.gameState === 'playing') {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private isMineKind(kind?: string): boolean {
    return isHazardMineKind(kind);
  }

  private resolveFightAnimation(kind: string, side: 'player' | 'opp'): string | null {
    if (side === 'player') {
      if (kind.includes('blockhigh')) return 'block';
      if (kind.includes('blockspin')) return 'block';
      if (kind.includes('dodgehigh')) return 'dodge';
      if (kind.includes('dodgelow')) return 'dodge';
      if (kind.includes('punchhighblocked')) return 'block';
      if (kind.includes('punchlowdodged')) return 'dodge';
      if (kind.includes('punchhigh')) return 'punchHigh1';
      if (kind.includes('hithigh')) return 'hitHigh';
      if (kind.includes('uppercut')) return 'hitHigh';
      return 'punchHigh1';
    }
    if (kind.includes('block')) return 'block';
    if (kind.includes('dodge')) return 'dodge';
    if (kind.includes('uppercutprep')) return 'uppercutPrep';
    if (kind.includes('uppercut')) return 'uppercut';
    if (kind.includes('punch')) return 'punchHigh1';
    if (kind.includes('hit')) return 'hitHigh';
    return 'punchHigh1';
  }

  private update(dt: number): void {
    if (!this.chart) return;
    const rate = Math.max(0.5, Math.min(2.0, this.settings.playbackRate || 1));
    const dtMs = dt * 1000 * rate;
    const crochetMs = (60 / this.chart.bpm) * 1000;

    // Intentional non-blocking SoniBuild36 "blue pause" transition freeze
    if (this.soniTransitionPauseMs > 0) {
      this.soniTransitionPauseMs = Math.max(0, this.soniTransitionPauseMs - dt * 1000);
      if (this.soniTransitionPauseMs <= 0 && this.songStarted) {
        this.audio.resumeSong();
      }
      return;
    }

    if (this.scrollTween) {
      this.scrollTween.elapsedMs += dtMs;
      const t = Math.min(1, this.scrollTween.elapsedMs / Math.max(1, this.scrollTween.durationMs));
      const val = this.scrollTween.startVal + (this.scrollTween.endVal - this.scrollTween.startVal) * t;
      if (this.scrollTween.target === 'opponent' || this.scrollTween.target === 'both') {
        this.opponentScrollSpeed = val;
      }
      if (this.scrollTween.target === 'player' || this.scrollTween.target === 'both') {
        this.playerScrollSpeed = val;
      }
      if (t >= 1) this.scrollTween = null;
    }
    if (this.soniBlueReceptorsMs > 0) {
      this.soniBlueReceptorsMs = Math.max(0, this.soniBlueReceptorsMs - dtMs);
    }

    // 1. Countdown or Audio-synced Song Time
    if (this.countdownActive) {
      this.countdownElapsedMs += dtMs;
      this.songTimeMs = -crochetMs * 5 + this.countdownElapsedMs;

      const stage = Math.floor(this.countdownElapsedMs / crochetMs);
      if (stage !== this.countdownStage && stage >= 0 && stage <= 3) {
        this.countdownStage = stage;
        const sfxNames = ['introTHREE', 'introTWO', 'introONE', 'introGO'];
        this.audio.playSfx(sfxNames[stage], 0.75);
        this.onBeatHit(stage - 5);
      }

      if (this.countdownElapsedMs >= crochetMs * 5) {
        this.countdownActive = false;
        this.songStarted = true;
        this.songTimeMs = 0;
        this.audio.playSong(0);
      }
    } else if (this.songStarted) {
      if (this.audio.hasPlaybackStarted()) {
        this.songTimeMs = this.audio.getCurrentTimeMs();
      } else {
        this.songTimeMs = Math.max(0, this.songTimeMs + dtMs);
      }
    }

    const effectiveTimeMs = this.songTimeMs - this.settings.audioOffsetMs;

    // 2. Conductor Beat/Step Evaluation
    const cond = evaluateConductor(effectiveTimeMs, this.chart.timeChanges, this.chart.bpm);
    if (this.songStarted && cond.curBeat > this.lastBeat) {
      this.lastBeat = cond.curBeat;
      this.onBeatHit(cond.curBeat);
    }
    if (this.songStarted && cond.curStep > this.lastStep) {
      this.lastStep = cond.curStep;
      this.onStepHit(cond.curStep);
    }

    // 3. Process Chart Events (FocusCamera, ZoomCamera, SetCameraBop, PlayAnimation, ScreenShake, sserafim*, etc.)
    while (
      this.processedEventIdx < this.chart.events.length &&
      this.chart.events[this.processedEventIdx].t <= effectiveTimeMs
    ) {
      const ev = this.chart.events[this.processedEventIdx];
      this.handleChartEvent(ev.e, ev.v);
      this.processedEventIdx++;
    }

    // 4. Process Opponent Auto-Sing Notes & Botplay (cursor-indexed + sorted break beyond 500ms lookahead)
    while (
      this.firstActiveNoteIdx < this.notes.length &&
      (this.notes[this.firstActiveNoteIdx].hit || this.notes[this.firstActiveNoteIdx].missed) &&
      !this.notes[this.firstActiveNoteIdx].holding
    ) {
      this.firstActiveNoteIdx++;
    }
    for (let i = this.firstActiveNoteIdx; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.timeMs > effectiveTimeMs + 500) break;
      if (note.hit || note.missed) continue;

      const localLane = note.isPlayer ? note.lane : Math.max(0, note.lane - this.activeKeyCount);
      const isMine = this.isMineKind(note.kind);

      if (note.kind === 'non_scoreable' && effectiveTimeMs >= note.timeMs) {
        note.hit = true;
        continue;
      }

      if (!note.isPlayer && effectiveTimeMs >= note.timeMs) {
        note.hit = true;
        if (!isMine) {
          this.oppConfirmTimers[localLane] = 140;
          const actor = this.settings.playAsOpponent ? this.bfChar : this.oppChar;

          if (note.kind === 'weekend-1-lightcan') {
            this.triggerCharacterAnim(actor, 'lightCan', 550);
          } else if (note.kind === 'weekend-1-kickcan' || note.kind === 'spraycan') {
            this.triggerCharacterAnim(actor, 'kickCan', 550);
            this.launchSpraycan();
          } else if (note.kind && note.kind.startsWith('weekend-1-') && this.chart.songId === 'blazin') {
            const fightAnim = this.resolveFightAnimation(note.kind, 'opp') || SING_ANIMS[note.direction];
            this.triggerCharacterAnim(actor, fightAnim, 480);
          } else if (this.stage?.id === 'babsBackyard' && note.kind === 'Tiara') {
            this.tiaraVisible = true;
            this.tiaraAnim = SING_ANIMS[note.direction];
            this.tiaraAnimElapsedMs = 0;
          } else if (this.stage?.id === 'babsBackyard' && (note.kind === 'Blank1' || note.kind === 'Blank2')) {
            this.tiaraVisible = true;
            this.spoonVisible = true;
            const bAnim = note.kind === 'Blank1' ? 'blank1' : 'blank2';
            this.tiaraAnim = bAnim;
            this.tiaraAnimElapsedMs = 0;
            this.spoonAnim = bAnim;
            this.spoonAnimElapsedMs = 0;
          } else if (this.stage?.id === 'babsBackyard' && (note.kind === 'tiaraMine' || note.kind === 'spoonMine')) {
            if (note.kind === 'tiaraMine') {
              this.tiaraVisible = true;
              this.tiaraAnim = 'mine';
              this.tiaraAnimElapsedMs = 0;
            } else {
              this.spoonVisible = true;
              this.spoonAnim = 'mine';
              this.spoonAnimElapsedMs = 0;
            }
          } else if (this.stage?.id === 'sserafim') {
            const anim = SING_ANIMS[note.direction];
            if (this.sserafimSinging[0]) this.triggerCharacterAnim(this.yunjinChar, anim, 440);
            if (this.sserafimSinging[1]) this.triggerCharacterAnim(this.oppChar, anim, 440);
            if (this.sserafimSinging[2]) this.triggerCharacterAnim(this.chaewonChar, anim, 440);
            if (this.sserafimSinging[3]) this.triggerCharacterAnim(this.eunchaeChar, anim, 440);
            if (!this.sserafimSinging[0] && !this.sserafimSinging[1] && !this.sserafimSinging[2] && !this.sserafimSinging[3]) {
              this.triggerCharacterAnim(actor, anim, 440);
            }
          } else if (note.kind === 'alt') {
            const altName = `${SING_ANIMS[note.direction]}-alt`;
            const gfHasAlt = this.gfChar.loaded?.config.animations.some((a) => a.name === altName);
            const oppHasAlt = actor.loaded?.config.animations.some((a) => a.name === altName);
            if (gfHasAlt && (!oppHasAlt || this.stage?.id === 'babsBackyard')) {
              this.triggerCharacterAnim(this.gfChar, altName, 460);
            } else {
              this.triggerCharacterAnim(actor, oppHasAlt ? altName : SING_ANIMS[note.direction], 440);
            }
          } else if (note.kind === 'gf') {
            this.triggerCharacterAnim(this.gfChar, SING_ANIMS[note.direction], 460);
          } else {
            this.triggerCharacterAnim(actor, SING_ANIMS[note.direction], 440);
          }

          if (this.cupPewActive && this.isCupheadEnabled()) {
            this.cupProjectiles.push({
              type: 'pew',
              elapsedMs: 0,
              x: 420,
              y: 660,
              returned: false,
            });
            const pewKey = `cupPew${Math.floor(Math.random() * 3)}`;
            this.audio.playSfx(pewKey, 0.35);
          }

          if (note.sustainLengthMs > 0) {
            note.holding = true;
          }
        }
      } else if (note.isPlayer && this.settings.botplay && effectiveTimeMs >= note.timeMs) {
        if (isMine) {
          note.hit = true; // Botplay cleanly avoids hurt/blue_bone mines
        } else {
          this.registerPlayerHit(note, 0);
        }
      } else if (note.isPlayer && effectiveTimeMs > note.timeMs + SAFE_ZONE_OFFSET_MS) {
        if (isMine || note.kind === 'non_scoreable') {
          note.hit = true;
        } else {
          note.missed = true;
          if (note.kind === 'orange_bone') {
            this.stats.health = clampHealth(this.stats.health - 0.28);
            this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.35);
          } else if (note.kind === 'weekend-1-firegun' && this.spraycan.active && this.spraycan.state === 'flying') {
            this.spraycan.state = 'exploded';
            this.spraycan.elapsedMs = 0;
            this.stats.health = clampHealth(this.stats.health - 0.32);
            this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.5);
          }
          this.registerMiss(note.direction);
        }
      }
    }

    // 5. Update Active Sustain Holds
    for (let i = 0; i < this.notes.length; i++) {
      const note = this.notes[i];
      if (!note.holding || note.sustainCompleted) continue;

      const localLane = note.isPlayer ? note.lane : Math.max(0, note.lane - this.activeKeyCount);
      const endMs = note.timeMs + note.sustainLengthMs;

      if (!note.isPlayer) {
        this.oppConfirmTimers[localLane] = 90;
        const actor = this.settings.playAsOpponent ? this.bfChar : this.oppChar;
        actor.holdTimerMs = Math.max(actor.holdTimerMs, 180);
        if (effectiveTimeMs >= endMs) {
          note.holding = false;
          note.sustainCompleted = true;
        }
      } else {
        const keyHeld = this.settings.botplay || Boolean(this.heldDirs[localLane]);
        if (keyHeld) {
          note.sustainProgressMs = Math.min(note.sustainLengthMs, effectiveTimeMs - note.timeMs);
          this.playerConfirmTimers[localLane] = 90;
          const actor = this.settings.playAsOpponent ? this.oppChar : this.bfChar;
          actor.holdTimerMs = Math.max(actor.holdTimerMs, 180);
          this.stats.health = clampHealth(this.stats.health + dt * 0.22);
          this.stats.score += Math.round(dt * 250);
          if (effectiveTimeMs >= endMs) {
            note.holding = false;
            note.sustainCompleted = true;
          }
        } else {
          note.holding = false;
          if (endMs - effectiveTimeMs > 120) {
            this.stats.health = clampHealth(this.stats.health - 0.03);
          } else {
            note.sustainCompleted = true;
          }
        }
      }
    }

    // 6. Update Characters, Camera, Stage Props, Week 7 Tankmen, 2hot Spraycan, Sserafim & Indie Cross FX
    this.updateCharacterRuntime(this.bfChar, dtMs);
    this.updateCharacterRuntime(this.oppChar, dtMs);
    this.updateCharacterRuntime(this.gfChar, dtMs);
    this.updateCharacterRuntime(this.yunjinChar, dtMs);
    this.updateCharacterRuntime(this.chaewonChar, dtMs);
    this.updateCharacterRuntime(this.eunchaeChar, dtMs);
    this.tiaraAnimElapsedMs += dtMs;
    this.spoonAnimElapsedMs += dtMs;

    if (
      this.sserafimDoorKickPending &&
      this.yunjinChar.animName === 'kick2' &&
      this.yunjinChar.animElapsedMs >= 958
    ) {
      this.sserafimDoorVisible = true;
      this.sserafimDoorKickPending = false;
    }

    if (this.babsGobackPending && this.oppChar.animName === 'goback' && this.oppChar.holdTimerMs <= 0) {
      this.babsGobackPending = false;
      this.babsHidden = true;
    }

    if (this.s1CardElapsedMs >= 0) {
      this.s1CardElapsedMs += dtMs;
      if (this.s1CardElapsedMs >= 2650) {
        this.s1CardElapsedMs = -1;
      }
    }
    if (this.soniFade) {
      this.soniFade.elapsedMs += dtMs;
      if (this.soniFade.elapsedMs >= this.soniFade.durationMs) {
        if (this.soniFade.fadeIn) this.soniFade = null;
        else this.soniFade.elapsedMs = this.soniFade.durationMs;
      }
    }
    if (this.soniFlash) {
      this.soniFlash.elapsedMs += dtMs;
      if (this.soniFlash.elapsedMs >= this.soniFlash.durationMs) {
        this.soniFlash = null;
      }
    }
    if (this.soniJumpscareMs >= 0) {
      this.soniJumpscareMs += dtMs;
      const screamFrames = this.stage?.extraAtlases?.get('javiergrito')?.frames.length || 39;
      if (this.soniJumpscareMs >= (screamFrames / 50) * 1000) {
        this.soniJumpscareMs = -1;
      }
    }

    if (this.stage?.id === 'bendyChase') {
      const scrollRes = computeSeamlessHallwayScroll(this.nmScrollOffset, dt * 1150, 2400);
      this.nmScrollOffset = scrollRes.offset;
      if (scrollRes.wrapped) {
        this.nmHallwayLoopIdx = (this.nmHallwayLoopIdx + 1) % 5;
      }
    }

    // Update Indie Cross Sans / Blue & Orange Bone / Cuphead Hadoken & Roundabout dodge window
    if (this.sansDodgeWindow && this.sansDodgeWindow.active) {
      this.sansDodgeWindow.elapsedMs += dtMs;
      if (
        this.settings.botplay &&
        !this.sansDodgeWindow.dodged &&
        this.sansDodgeWindow.elapsedMs >= 140 &&
        this.sansDodgeWindow.kind !== 'blue'
      ) {
        this.triggerDodge();
      } else if (this.sansDodgeWindow.elapsedMs >= this.sansDodgeWindow.deadlineMs) {
        const res = evaluateSansBoneDodgeResult(this.sansDodgeWindow.kind, this.sansDodgeWindow.dodged);
        if (res === 'hit') {
          this.audio.playSfx(this.sansDodgeWindow.kind === 'hadoken' || this.sansDodgeWindow.kind === 'roundabout' ? 'cupHurt' : 'sansAttack', 0.85);
          this.stats.health = clampHealth(this.stats.health - 0.48);
          this.stats.misses++;
          this.stats.combo = 0;
          this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.52);
          this.triggerCharacterAnim(this.bfChar, 'singDOWNmiss', 450);
        } else if (res === 'safe') {
          this.stats.score += 250;
        }
        this.sansDodgeWindow = null;
        this.stats.sansDodgeActive = false;
        this.stats.sansDodgeKind = undefined;
      }
    } else {
      this.stats.sansDodgeActive = false;
      this.stats.sansDodgeKind = undefined;
    }

    // Undertale Heart Movement & Blaster Auto-Evade during UT Combat sections
    if (this.utModeActive) {
      const heartSpeed = 280 * dt;
      if (this.settings.botplay) {
        // Steer soul safely away from any active blaster row
        let dangerY = 0;
        for (const b of this.sansBlasters) {
          const blasterLocalY = ((b.y - 315) / 170) * 70;
          if (Math.abs(blasterLocalY - this.utHeartY) < 42) {
            dangerY += this.utHeartY >= blasterLocalY ? 1 : -1;
          }
        }
        const targetY = dangerY !== 0 ? (this.utHeartY > 0 ? -55 : 55) : Math.sin(this.songTimeMs * 0.003) * 28;
        const targetX = Math.cos(this.songTimeMs * 0.0022) * 85;
        this.utHeartX += (targetX - this.utHeartX) * Math.min(1, dt * 7);
        this.utHeartY += (targetY - this.utHeartY) * Math.min(1, dt * 8);
      } else {
        if (this.utMoveKeys.left) this.utHeartX -= heartSpeed;
        if (this.utMoveKeys.right) this.utHeartX += heartSpeed;
        if (this.utMoveKeys.up) this.utHeartY -= heartSpeed;
        if (this.utMoveKeys.down) this.utHeartY += heartSpeed;
      }
      this.utHeartX = Math.max(-210, Math.min(210, this.utHeartX));
      this.utHeartY = Math.max(-75, Math.min(75, this.utHeartY));
    }

    // Cuphead Pew Drain + Card Meter Anti-Spam Counter Attack (Botplay & Manual) & Projectile Update
    if (this.cupAttackCooldownMs > 0) {
      this.cupAttackCooldownMs = Math.max(0, this.cupAttackCooldownMs - dtMs);
    }
    this.cupCardAnimMs += dtMs;
    const cupActive = this.isCupheadEnabled();
    if (cupActive && this.cupPewActive) {
      this.stats.health = clampHealth(this.stats.health - dt * 0.045);
    }
    if (
      cupActive &&
      this.settings.botplay &&
      shouldBotplayTriggerCupAttack(this.cupPewActive, this.cupCardPct, this.cupAttackCooldownMs)
    ) {
      this.triggerCupAttack();
    }
    for (let i = this.cupProjectiles.length - 1; i >= 0; i--) {
      const pr = this.cupProjectiles[i];
      pr.elapsedMs += dtMs;
      if (pr.type === 'pew') {
        pr.x += dt * 1500;
        if (pr.x > 1350 || pr.elapsedMs > 900) this.cupProjectiles.splice(i, 1);
      } else if (pr.type === 'greenShot') {
        pr.x -= dt * 1550;
        if (pr.x < 160 || pr.elapsedMs > 800) this.cupProjectiles.splice(i, 1);
      } else if (pr.type === 'hadoken') {
        pr.x += dt * 1200;
        if (pr.x > 1400 || pr.elapsedMs > 1100) this.cupProjectiles.splice(i, 1);
      } else if (pr.type === 'roundabout') {
        const half = 680;
        if (pr.elapsedMs < half) {
          pr.x += dt * 1350;
        } else {
          pr.x -= dt * 1550;
          if (!pr.returned) {
            pr.returned = true;
            this.openDodgeWindow(0, 'roundabout', 620);
          }
        }
        if (pr.elapsedMs > 1550 || pr.x < -120) this.cupProjectiles.splice(i, 1);
      } else if (pr.elapsedMs > 850) {
        this.cupProjectiles.splice(i, 1);
      }
    }

    if (this.sansDodgeAnimMs > 0) {
      this.sansDodgeAnimMs = Math.max(0, this.sansDodgeAnimMs - dtMs);
    }
    for (let i = this.sansBlasters.length - 1; i >= 0; i--) {
      this.sansBlasters[i].elapsedMs += dtMs;
      if (this.sansBlasters[i].elapsedMs > 950) {
        this.sansBlasters.splice(i, 1);
      }
    }

    this.stats.cupCardPct = cupActive ? Math.min(100, Math.round(this.cupCardPct)) : 0;
    this.stats.cupAttackActive = cupActive && canTriggerCupAttack(this.cupCardPct, this.cupAttackCooldownMs);
    this.stats.utModeActive = this.utModeActive;

    const camLerp = 1 - Math.exp(-dt * 4.5);
    this.camX += (this.camTargetX - this.camX) * camLerp;
    this.camY += (this.camTargetY - this.camY) * camLerp;
    this.camZoom += (this.camBaseZoom - this.camZoom) * (1 - Math.exp(-dt * 5.0));
    this.hudZoom += (1.0 - this.hudZoom) * (1 - Math.exp(-dt * 6.0));
    this.iconScale += (1.0 - this.iconScale) * (1 - Math.exp(-dt * 9.0));

    if (this.settings.smoothHp) {
      this.visualHealth += (this.stats.health - this.visualHealth) * (1 - Math.exp(-dt * 14));
    } else {
      this.visualHealth = this.stats.health;
    }

    for (let d = 0; d < MAX_KEYS; d++) {
      if (this.oppConfirmTimers[d] > 0) this.oppConfirmTimers[d] = Math.max(0, this.oppConfirmTimers[d] - dtMs);
      if (this.playerConfirmTimers[d] > 0) this.playerConfirmTimers[d] = Math.max(0, this.playerConfirmTimers[d] - dtMs);
    }

    // Philly Train & Week 4 FastCar updates
    if (this.trainMoving) {
      this.trainX -= dt * 2600;
      if (this.trainX < -3200) {
        this.trainMoving = false;
        this.trainX = 2000;
      }
    }
    if (this.fastCarActive) {
      this.fastCarX += dt * 3100;
      if (this.fastCarX > 3200) {
        this.fastCarActive = false;
        this.fastCarX = -1200;
      }
    }

    // Week 7 Running Tankmen update
    for (let i = this.runningTankmen.length - 1; i >= 0; i--) {
      const tm = this.runningTankmen[i];
      tm.elapsedMs += dtMs;
      tm.x += tm.vx * dt;
      if (tm.elapsedMs > 2800 || tm.x < -800 || tm.x > 2600) {
        this.runningTankmen.splice(i, 1);
      }
    }

    // Weekend 1 2hot Spraycan update
    if (this.spraycan.active) {
      this.spraycan.elapsedMs += dtMs;
      if (this.spraycan.state === 'flying') {
        this.spraycan.x += this.spraycan.vx * dt;
        this.spraycan.y += this.spraycan.vy * dt;
        this.spraycan.vy += 880 * dt;
        this.spraycan.rot += dt * 9;
        if (this.spraycan.elapsedMs > 2200) this.spraycan.active = false;
      } else if (this.spraycan.elapsedMs > 520) {
        this.spraycan.active = false;
      }
    }

    if (this.phillyLightAlpha > 0.25) {
      this.phillyLightAlpha = Math.max(0.25, this.phillyLightAlpha - dt * 0.45);
    }
    if (this.lightningFlashAlpha > 0) {
      this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dt * 2.0);
    }
    if (this.lightningAnimRemainingMs > 0) {
      this.lightningAnimRemainingMs = Math.max(0, this.lightningAnimRemainingMs - dtMs);
    }
    if (this.screenShakeTrauma > 0) {
      this.screenShakeTrauma = Math.max(0, this.screenShakeTrauma - dt * 2.8);
    }
    if (this.inkOverlayAlpha > 0) {
      this.inkOverlayAlpha = Math.max(0, this.inkOverlayAlpha - dt * 0.35);
    }
    if (this.gfDemonFlashMs > 0) {
      this.gfDemonFlashMs = Math.max(0, this.gfDemonFlashMs - dtMs);
    }
    if (this.sserafimFlashAlpha > 0) {
      this.sserafimFlashAlpha = Math.max(0, this.sserafimFlashAlpha - dt * 1.1);
    }
    if (this.sserafimLightsAlpha > 0 && !this.sserafimPulseActive) {
      this.sserafimLightsAlpha = Math.max(0, this.sserafimLightsAlpha - dt * 0.9);
    }

    // Pooled splashes & popups
    for (const s of this.splashPool) {
      if (!s.active) continue;
      s.elapsedMs += dtMs;
      if (s.elapsedMs > 280) s.active = false;
    }
    for (const p of this.popupPool) {
      if (!p.active) continue;
      p.elapsedMs += dtMs;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 980 * dt;
      if (p.elapsedMs > 850) p.active = false;
    }

    // 7. Check Defeat or Victory
    if (this.stats.health <= 0) {
      if (this.settings.botplay || this.settings.noFail) {
        this.stats.health = 0.04;
      } else {
        this.stats.health = 0;
        this.stats.victory = false;
        this.audio.stopSong();
        this.audio.playSfx('gameover', 0.9);
        this.setState('gameover');
        return;
      }
    }

    if (this.songStarted && this.songTimeMs >= this.songDurationMs) {
      this.stats.victory = true;
      this.stats.songTimeMs = this.songDurationMs;
      this.audio.stopSong();
      this.setState('gameover');
      return;
    }

    // Throttled HUD stat sync (~12Hz)
    this.hudEmitAccMs += dtMs;
    if (this.hudEmitAccMs >= 100) {
      this.hudEmitAccMs = 0;
      this.lastStatsEmitPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.stats.songTimeMs = Math.max(0, this.songTimeMs);
      this.stats.durationMs = this.songDurationMs;
      this.onStatsUpdate({ ...this.stats });
    }
  }

  private launchSpraycan(): void {
    if (!this.stage) return;
    const dadPos = this.stage.config.characters.dad.position;
    this.spraycan = {
      active: true,
      x: dadPos[0] + 180,
      y: dadPos[1] - 210,
      vx: 720,
      vy: -560,
      rot: 0,
      state: 'flying',
      elapsedMs: 0,
    };
  }

  private getCharacterClipDurationMs(runtime: CharacterRuntime, animName: string): number {
    const loaded = runtime.loaded;
    if (!loaded) return 0;
    const animDef =
      loaded.config.animations.find((a) => a.name === animName) ||
      loaded.config.animations.find((a) => a.name === 'idle') ||
      loaded.config.animations[0];
    if (!animDef) return 0;
    const fps = animDef.frameRate || loaded.animateAtlas?.frameRate || 24;

    if (loaded.type === 'animateatlas' && loaded.animateAtlas) {
      const clip =
        loaded.animateAtlas.clips.get(animDef.prefix) ||
        [...loaded.animateAtlas.clips.values()][0];
      const count = animDef.frameIndices?.length || clip?.duration || 1;
      return (count / fps) * 1000;
    }
    if (loaded.type === 'sparrow' && loaded.sparrowAtlas) {
      const frames = getFramesByPrefix(loaded.sparrowAtlas.frames, animDef.prefix, animDef.frameIndices);
      return ((frames.length || 1) / fps) * 1000;
    }
    return 0;
  }

  private onBeatHit(beat: number): void {
    if (beat >= 0 && beat % Math.max(1, this.iconBeatSpeed || 1) === 0) {
      this.iconScale = 1.2;
    }
    this.onBeatPulse?.(beat);

    const bopRate = Math.max(1, this.camBopRate || 4);
    if (beat >= 0 && beat % bopRate === 0) {
      this.camZoom = Math.min(this.camBaseZoom + 0.24, this.camZoom + 0.025 * this.camBopIntensity);
      this.hudZoom = Math.min(1.18, this.hudZoom + 0.035 * this.camBopIntensity);
      this.phillyLightIdx = (this.phillyLightIdx + 1) % PHILLY_LIGHT_COLORS.length;
      this.phillyLightAlpha = 1.0;
    }

    const randMechs = this.chart?.randomMechanics || [];
    const hasSpookyFlash =
      this.stage?.id === 'spookyMansion' ||
      this.stage?.id === 'spookyMansionErect' ||
      randMechs.includes('spooky_flash');
    const hasPhillyTrain = this.stage?.id === 'phillyTrain' || randMechs.includes('philly_train');
    const hasLimoCar =
      this.stage?.id === 'limoRide' || this.stage?.id === 'limoRideErect' || randMechs.includes('limo_car');
    const hasStressTankmen =
      ((this.stage?.id === 'tankmanBattlefield' || this.stage?.id === 'tankmanBattlefieldErect') &&
        this.chart?.songId === 'stress') ||
      randMechs.includes('stress_tankmen');

    if (hasPhillyTrain && beat > 0 && beat % 8 === 0 && !this.trainMoving) {
      this.trainCooldownBeats++;
      if (this.trainCooldownBeats >= 1) {
        this.trainCooldownBeats = 0;
        this.trainMoving = true;
        this.trainX = 2000;
        this.screenShakeTrauma = 0.25;
      }
    }

    if (hasLimoCar && beat > 4 && beat % 14 === 0 && !this.fastCarActive) {
      this.fastCarActive = true;
      this.fastCarX = -1200;
      this.screenShakeTrauma = 0.22;
    }

    if (hasSpookyFlash && beat > 2 && beat % 10 === 0) {
      this.lightningFlashAlpha = 0.72;
      this.lightningAnimRemainingMs = 680;
      this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.34);
      this.audio.playSfx(beat % 20 === 0 ? 'thunder2' : 'thunder1', 0.65);
      this.triggerCharacterAnim(this.bfChar, 'scared', 650);
      this.triggerCharacterAnim(this.gfChar, 'scared', 650);
    }

    if (randMechs.includes('sserafim_fx') && beat > 0 && beat % 8 === 0) {
      this.sserafimFlashAlpha = Math.max(this.sserafimFlashAlpha, 0.45);
      this.sserafimLightsAlpha = 0.7;
    }

    if (randMechs.includes('weekend_spraycan') && beat > 4 && beat % 16 === 0 && !this.spraycan.active) {
      this.launchSpraycan();
      if (this.settings.botplay) {
        this.triggerCharacterAnim(this.bfChar, 'shoot', 460);
      }
    }

    // Week 7 Stress / Randomizer tankmen: GF speaker shooter & running tankman soldiers!
    if (hasStressTankmen && beat >= 4) {
      if (beat % 2 === 0 && this.runningTankmen.length < 4) {
        const fromRight = beat % 4 === 0;
        this.runningTankmen.push({
          x: fromRight ? 1850 : -150,
          y: 780 + (beat % 3) * 28,
          vx: fromRight ? -560 : 560,
          flipX: !fromRight,
          elapsedMs: 0,
          shot: false,
        });
        const shootAnim = `shoot${1 + (Math.abs(beat) % 4)}`;
        if (this.gfChar.loaded?.config.animations.some((a) => a.name === shootAnim)) {
          this.triggerCharacterAnim(this.gfChar, shootAnim, 380);
        }
      }
      if (beat >= 96 && beat <= 104) {
        this.gfDemonFlashMs = 380;
      }
    }

      // Babs Sneed HARDPORT beats: beat 208 Babs goback + Tiara/Spoon; beat 212/228 blanks; beat 301 Babs jumpin
      if (this.stage?.id === 'babsBackyard') {
        if (beat === 208) {
          if (this.oppChar.loaded?.config.animations.some((a) => a.name === 'goback')) {
            this.triggerCharacterAnim(this.oppChar, 'goback', 560);
            this.babsGobackPending = true;
          } else {
            this.babsHidden = true;
          }
        }
        if (beat >= 208) {
          this.tiaraVisible = true;
          this.spoonVisible = true;
        }
        if (beat === 212 || beat === 228) {
          this.tiaraAnim = 'blank1';
          this.tiaraAnimElapsedMs = 0;
          this.spoonAnim = 'blank1';
          this.spoonAnimElapsedMs = 0;
        } else if (beat >= 208 && this.tiaraAnim === 'idle') {
          this.tiaraAnimElapsedMs = 0;
          this.spoonAnimElapsedMs = 0;
        }
        if (beat === 267) {
          this.camBaseZoom = 1.0;
        }
        if (beat === 301) {
          this.babsHidden = false;
          this.babsGobackPending = false;
          this.triggerCharacterAnim(this.oppChar, 'jumpin', 650);
        }
      }

      // GF dances every gfBeatSpeed beats (unless locked in scared pose during Ballistic or Javier phase)
      this.gfChar.danceToggle = !this.gfChar.danceToggle;
      if (this.gfChar.holdTimerMs <= 0 && (beat % Math.max(1, this.gfBeatSpeed || 1) === 0)) {
        const useScared =
          (this.stage?.id === 'whittyAlleyBallistic' || this.gfScaredLoop) &&
          this.gfChar.loaded?.config.animations.some((a) => a.name === 'scared');
        const hasDanceLeft = this.gfChar.loaded?.config.animations.some((a) => a.name === 'danceLeft');
        const baseGfAnim = useScared
          ? 'scared'
          : hasDanceLeft
            ? this.gfChar.danceToggle
              ? 'danceLeft'
              : 'danceRight'
            : 'idle';
        const beautifulCandidate = `${baseGfAnim}-beautiful`;
        const targetGfAnim =
          this.sserafimGfBeautiful &&
          this.gfChar.loaded?.config.animations.some((a) => a.name === beautifulCandidate)
            ? beautifulCandidate
            : baseGfAnim;
        const curDur = this.getCharacterClipDurationMs(this.gfChar, this.gfChar.animName);
        if (this.gfChar.animName !== targetGfAnim || this.gfChar.animElapsedMs >= curDur - 30) {
          this.playCharacterAnim(this.gfChar, targetGfAnim);
        }
      }

      // Sserafim extra members dance cleanly every beat
      if (this.stage?.id === 'sserafim') {
        if (this.yunjinChar.holdTimerMs <= 0 && this.yunjinChar.specialAnimUntilMs <= 0) {
          this.playCharacterAnim(this.yunjinChar, 'idle');
        }
        if (this.chaewonChar.holdTimerMs <= 0) {
          this.playCharacterAnim(this.chaewonChar, 'idle');
        }
        if (this.eunchaeChar.holdTimerMs <= 0) {
          this.playCharacterAnim(this.eunchaeChar, 'idle');
        }
      }

      // BF & Opponent idle dance (BF keeps scared pose during SoniBuild36 Javier phase)
      if (this.bfChar.holdTimerMs <= 0 && this.bfChar.specialAnimUntilMs <= 0) {
        const bfHasScared =
          this.bfScaredLoop &&
          this.bfChar.loaded?.config.animations.some((a) => a.name === 'scared');
        if (bfHasScared) {
          const scaredDur = this.getCharacterClipDurationMs(this.bfChar, 'scared');
          if (this.bfChar.animName !== 'scared' || this.bfChar.animElapsedMs >= scaredDur - 30) {
            this.playCharacterAnim(this.bfChar, 'scared');
          }
        } else {
          const hasBfDance = this.bfChar.loaded?.config.animations.some((a) => a.name === 'danceLeft');
          if (hasBfDance) {
            this.bfChar.danceToggle = !this.bfChar.danceToggle;
            const tBf = this.bfChar.danceToggle ? 'danceLeft' : 'danceRight';
            const dBf = this.getCharacterClipDurationMs(this.bfChar, this.bfChar.animName);
            if (this.bfChar.animName !== tBf || this.bfChar.animElapsedMs >= dBf - 30) {
              this.playCharacterAnim(this.bfChar, tBf);
            }
          } else {
            const bfClipMs = this.getCharacterClipDurationMs(this.bfChar, this.bfChar.animName);
            if (this.bfChar.animName !== 'idle' || this.bfChar.animElapsedMs >= bfClipMs - 30) {
              this.playCharacterAnim(this.bfChar, 'idle');
            }
          }
        }
      }
      if (this.oppChar.holdTimerMs <= 0 && this.oppChar.specialAnimUntilMs <= 0) {
        const hasDance = this.oppChar.loaded?.config.animations.some((a) => a.name === 'danceLeft');
        if (hasDance) {
          this.oppChar.danceToggle = !this.oppChar.danceToggle;
          const target = this.oppChar.danceToggle ? 'danceLeft' : 'danceRight';
          const dur = this.getCharacterClipDurationMs(this.oppChar, this.oppChar.animName);
          if (this.oppChar.animName !== target || this.oppChar.animElapsedMs >= dur - 30) {
            this.playCharacterAnim(this.oppChar, target);
          }
        } else {
          const oppClipMs = this.getCharacterClipDurationMs(this.oppChar, this.oppChar.animName);
          if (this.oppChar.animName !== 'idle' || (beat % 2 === 0 && this.oppChar.animElapsedMs >= oppClipMs - 30)) {
            this.playCharacterAnim(this.oppChar, 'idle');
          }
        }
      }
    }

  private openDodgeWindow(
    step: number,
    kind: 'sans' | 'orange' | 'blue' | 'hadoken' | 'roundabout',
    deadlineMs?: number
  ): void {
    const crochetMs = (60 / (this.chart?.bpm || 170)) * 1000;
    this.sansDodgeWindow = {
      active: true,
      step,
      kind,
      elapsedMs: 0,
      deadlineMs: deadlineMs ?? Math.max(580, crochetMs * 2.1),
      dodged: false,
    };
    this.stats.sansDodgeActive = true;
    this.stats.sansDodgeKind = kind;
    this.audio.playSfx(kind === 'hadoken' || kind === 'roundabout' ? 'cupPreShoot' : 'sansNotice', 0.8);
    this.onStatsUpdate({ ...this.stats });
  }

  private onStepHit(step: number): void {
    const songId = (this.chart?.songId || '').toLowerCase();
    // Nightmare Run dark switches + diagonal stairs section (loop wrapping happens seamlessly in update)
    if (this.stage?.id === 'bendyChase') {
      const inDark =
        (step >= 411 && step < 475) ||
        (step >= 539 && step < 667) ||
        (step >= 1303 && step < 1431) ||
        (step >= 1659 && step < 1787) ||
        (step >= 1930 && step < 2058);
      this.nmDarkMode = inDark;
      this.nmStairsMode = step >= 768 && step < 1024;
    }

    // Burning In Hell, Sansational & Bad Time Mechanics
    if (this.stage?.id === 'sansHall') {
      if (songId === 'burning-in-hell') {
        const nextBattle = (step >= 378 && step <= 895) || (step >= 1149 && step <= 1408);
        if (nextBattle && !this.sansBattleUI) {
          this.camBaseZoom = 0.56;
        } else if (!nextBattle && this.sansBattleUI) {
          this.camBaseZoom = this.stageDefaultZoom;
        }
        this.sansBattleUI = nextBattle;
        this.utModeActive = (step >= 400 && step <= 508) || (step >= 662 && step <= 762);

        if (BIH_DODGE_STEPS.has(step) && (!this.sansDodgeWindow || !this.sansDodgeWindow.active)) {
          this.openDodgeWindow(step, 'sans');
        }
        if (BIH_BLASTER_STEPS.has(step)) {
          this.audio.playSfx('readyGas', 0.7);
          this.sansBlasters.push({
            elapsedMs: 0,
            y: 230 + (step % 3) * 85,
            side: step % 2 === 0 ? 1 : -1,
          });
          this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.28);
          if (this.settings.botplay || this.sansDodgeAnimMs > 0) {
            this.triggerCharacterAnim(this.bfChar, 'dodge', 420);
          }
        }
      } else if (songId === 'bad-time') {
        if (BAD_TIME_BONE_STEPS.has(step) && (!this.sansDodgeWindow || !this.sansDodgeWindow.active)) {
          const boneKind = BAD_TIME_BLUE_STEPS.has(step) ? 'blue' : 'orange';
          this.openDodgeWindow(step, boneKind);
        }
        if (step % 48 === 24) {
          this.audio.playSfx('readyGas', 0.65);
          this.sansBlasters.push({
            elapsedMs: 0,
            y: 250 + (step % 3) * 70,
            side: step % 2 === 0 ? 1 : -1,
          });
        }
      } else if (songId === 'sansational' && step === 560 && !this.sansDodgeWindow?.active) {
        this.openDodgeWindow(step, 'sans');
      }
    }

    // Cuphead Week (Technicolor Tussle, Knockout, Devil's Gambit) Pew/Hadoken/Roundabout mechanics
    if (this.stage?.id === 'cupField' || this.stage?.id === 'devilHall') {
      if (
        (songId === 'technicolor-tussle' && CUP_PEW_TECH_STEPS.has(step)) ||
        (songId === 'knockout' && CUP_PEW_KNOCKOUT_STEPS.has(step)) ||
        (songId === 'devils-gambit' && CUP_PEW_DEVIL_STEPS.has(step))
      ) {
        this.cupPewActive = true;
        this.triggerCharacterAnim(this.oppChar, 'attack1', 550);
      }
      if (songId === 'knockout' && CUP_HADOKEN_KNOCKOUT_STEPS.has(step)) {
        this.triggerCharacterAnim(this.oppChar, 'attack2', 520);
        this.cupProjectiles.push({ type: 'hadoken', elapsedMs: 0, x: 380, y: 635, returned: false });
        this.openDodgeWindow(step, 'hadoken');
      }
      if (songId === 'knockout' && CUP_ROUNDABOUT_STEPS.has(step)) {
        this.triggerCharacterAnim(this.oppChar, 'roundAttack', 540);
        this.cupProjectiles.push({ type: 'roundabout', elapsedMs: 0, x: 380, y: 645, returned: false });
        this.openDodgeWindow(step, 'roundabout');
      }
      if (songId === 'devils-gambit' && step % 96 === 48) {
        this.triggerCharacterAnim(this.oppChar, 'attack2', 520);
        this.cupProjectiles.push({ type: 'hadoken', elapsedMs: 0, x: 380, y: 635, returned: false });
        this.openDodgeWindow(step, 'hadoken');
      }
    }
  }

  public triggerDodge(): void {
    if (this.gameState !== 'playing') return;
    this.sansDodgeAnimMs = 460;
    this.triggerCharacterAnim(this.bfChar, 'dodge', 460);
    this.audio.playSfx(this.stage?.id === 'cupField' || this.stage?.id === 'devilHall' ? 'cupDodge' : 'sansDodge', 0.8);
    if (this.sansDodgeWindow && this.sansDodgeWindow.active && !this.sansDodgeWindow.dodged) {
      const dKind = this.sansDodgeWindow.kind;
      const outcome = evaluateSansBoneDodgeResult(dKind, true);
      this.sansDodgeWindow.dodged = true;
      if (outcome === 'hit') {
        this.audio.playSfx('sansAttack', 0.85);
        this.stats.health = clampHealth(this.stats.health - 0.45);
        this.stats.misses++;
        this.stats.combo = 0;
        this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.5);
        this.triggerCharacterAnim(this.bfChar, 'singDOWNmiss', 450);
      } else {
        this.audio.playSfx(dKind === 'hadoken' || dKind === 'roundabout' ? 'cupShoot' : 'sansAttack', 0.65);
        this.stats.score += 350;
        this.stats.health = clampHealth(this.stats.health + 0.08);
        if (dKind === 'hadoken') {
          this.cupProjectiles = this.cupProjectiles.filter((p) => p.type !== 'hadoken');
        } else if (dKind === 'roundabout') {
          // Remove returning roundabouts once dodged; outgoing roundabouts still complete their return arc
          this.cupProjectiles = this.cupProjectiles.filter((p) => !(p.type === 'roundabout' && p.returned));
        }
      }
      this.stats.sansDodgeActive = false;
      this.stats.sansDodgeKind = undefined;
      this.sansDodgeWindow = null;
      this.onStatsUpdate({ ...this.stats });
    }
  }

  private isCupheadEnabled(): boolean {
    return (
      this.stage?.id === 'cupField' ||
      this.stage?.id === 'devilHall' ||
      Boolean(this.chart?.randomMechanics?.includes('cup_attacks'))
    );
  }

  public triggerCupAttack(): void {
    if (this.gameState !== 'playing') return;
    if (!this.isCupheadEnabled()) return;
    if (!canTriggerCupAttack(this.cupCardPct, this.cupAttackCooldownMs)) return;

    this.cupCardPct = 0;
    this.cupAttackCooldownMs = 1500;
    this.cupCardAnim = 'used';
    this.cupCardAnimMs = 0;
    this.cupPewActive = false;
    this.cupProjectiles = [
      {
        type: 'greenShot',
        elapsedMs: 0,
        x: 960,
        y: 635,
        returned: false,
      },
    ];
    if (
      this.sansDodgeWindow?.active &&
      (this.sansDodgeWindow.kind === 'hadoken' || this.sansDodgeWindow.kind === 'roundabout')
    ) {
      this.sansDodgeWindow = null;
      this.stats.sansDodgeActive = false;
      this.stats.sansDodgeKind = undefined;
    }
    this.triggerCharacterAnim(this.bfChar, 'attack', 520);
    this.triggerCharacterAnim(this.oppChar, 'hit', 520);
    this.audio.playSfx('cupParry', 0.72);
    this.audio.playSfx('cupHurt', 0.78);
    this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.35);
    this.stats.score += 500;
    this.stats.health = clampHealth(this.stats.health + 0.22);
    this.stats.cupCardPct = 0;
    this.stats.cupAttackActive = false;
    this.onStatsUpdate({ ...this.stats });
  }

  private handleChartEvent(name: string, value: unknown): void {
    if (!this.stage) return;
    if (name === 'FocusCamera') {
      const vObj = value && typeof value === 'object' ? (value as { char?: number; x?: number; y?: number }) : {};
      const target = typeof value === 'number' ? value : vObj.char ?? 0;

      if (this.stage.id === 'babsBackyard') {
        this.camBaseZoom = target === 1 ? 0.58 : 1.05;
      }

      if (target === -1 && typeof vObj.x === 'number' && typeof vObj.y === 'number') {
        this.camTargetX = vObj.x;
        this.camTargetY = vObj.y;
        return;
      }

      const bfPos = this.stage.config.characters.bf.position;
      const dadPos = this.stage.config.characters.dad.position;
      const gfPos = this.stage.config.characters.gf.position;
      const focus = computeCameraFocusTarget({
        target: target === 0 ? 'bf' : target === 1 ? 'dad' : 'gf',
        stageId: this.stage.id,
        stageZoom: this.stageDefaultZoom,
        bfPos,
        dadPos,
        gfPos,
        bfOff: this.stage.config.characters.bf.cameraOffsets,
        dadOff: this.stage.config.characters.dad.cameraOffsets,
        gfOff: this.stage.config.characters.gf.cameraOffsets,
      });
      this.camTargetX = focus.x;
      this.camTargetY = focus.y;
    } else if (name === 'ZoomCamera' && value && typeof value === 'object') {
      const v = value as { zoom?: number; mode?: string };
      if (typeof v.zoom === 'number' && v.zoom > 0.1) {
        const rawZoom = v.mode === 'direct' ? v.zoom : this.stageDefaultZoom * v.zoom;
        this.camBaseZoom = Math.min(2.0, Math.max(0.38, rawZoom));
      }
    } else if (name === 'SetCameraBop' && value && typeof value === 'object') {
      const v = value as { intensity?: number; rate?: number };
      if (typeof v.intensity === 'number') this.camBopIntensity = v.intensity;
      if (typeof v.rate === 'number' && v.rate > 0) this.camBopRate = v.rate;
    } else if (name === 'SetHealthIcon' && value && typeof value === 'object') {
      const v = value as { char?: number; id?: string };
      if (v.char === 1 && v.id) {
        loadGameplayIcon(v.id, undefined, v.id).then((img) => {
          if (img) this.assets.oppIconImg = img;
        });
      }
    } else if (name === 'sserafimShow' && value && typeof value === 'object') {
      const arr = (value as { visible?: boolean[] }).visible;
      if (Array.isArray(arr)) {
        this.sserafimVisible = [
          Boolean(arr[0]),
          Boolean(arr[1]),
          Boolean(arr[2]),
          Boolean(arr[3]),
          Boolean(arr[4]),
          true,
        ];
      }
    } else if (name === 'sserafimSing' && value && typeof value === 'object') {
      const arr = (value as { singing?: boolean[] }).singing;
      if (Array.isArray(arr)) {
        this.sserafimSinging = arr.map(Boolean);
      }
    } else if (name === 'sserafimDark' && value && typeof value === 'object') {
      const amt = (value as { amount?: number }).amount;
      if (typeof amt === 'number') this.sserafimDarkAmt = Math.max(0, Math.min(0.95, amt));
    } else if (name === 'sserafimCover' && value && typeof value === 'object') {
      this.sserafimCoverVisible = Boolean((value as { visible?: boolean }).visible);
    } else if (name === 'sserafimFlash') {
      this.sserafimFlashAlpha = 0.9;
    } else if (name === 'sserafimLights' && value && typeof value === 'object') {
      this.sserafimLightsAlpha = Number((value as { amount?: number }).amount) || 0.85;
    } else if (name === 'sserafimPulseLights' && value && typeof value === 'object') {
      this.sserafimPulseActive = Boolean((value as { enabled?: boolean }).enabled);
      this.sserafimLightsAlpha = this.sserafimPulseActive ? 0.85 : 0;
    } else if (name === 'sserafimKick' && value && typeof value === 'object') {
      const isFinal = Boolean((value as { final?: boolean }).final);
      const animName = isFinal ? 'kick2' : 'kick1';
      const clipDur = this.getCharacterClipDurationMs(this.yunjinChar, animName);
      const holdDur = isFinal ? Math.max(2550, clipDur) : Math.max(460, clipDur);
      if (isFinal) {
        this.sserafimDoorKickPending = true;
      }
      this.yunjinChar.specialAnimUntilMs = holdDur;
      this.triggerCharacterAnim(this.yunjinChar, animName, holdDur);
    } else if (name === 'sserafimBeautiful' && value && typeof value === 'object') {
      this.sserafimGfBeautiful = Boolean((value as { beautiful?: boolean }).beautiful);
    } else if (name === 'ScrollSpeed' && this.chart && value && typeof value === 'object') {
      if (this.chart.yourMixMode) return;
      const v = value as { scroll?: number; absolute?: boolean; duration?: number; strumline?: string };
      const rawScroll = Number(v.scroll);
      if (Number.isFinite(rawScroll) && rawScroll > 0) {
        const targetSpeed = computeStrumlineScrollSpeed(
          this.chart.scrollSpeed,
          rawScroll,
          v.absolute !== false
        );
        const targetStrum: 'player' | 'opponent' | 'both' =
          v.strumline === 'opponent'
            ? 'opponent'
            : v.strumline === 'player'
              ? 'player'
              : 'both';
        const steps = typeof v.duration === 'number' ? v.duration : 0;
        const stepMs = (60 / (this.chart.bpm || 120)) * 250;
        const durationMs = steps > 0 ? stepMs * steps : 0;
        const startVal =
          targetStrum === 'opponent' ? this.opponentScrollSpeed : this.playerScrollSpeed;
        if (durationMs > 20) {
          this.scrollTween = {
            target: targetStrum,
            startVal,
            endVal: targetSpeed,
            elapsedMs: 0,
            durationMs,
          };
        } else {
          if (targetStrum === 'opponent' || targetStrum === 'both') this.opponentScrollSpeed = targetSpeed;
          if (targetStrum === 'player' || targetStrum === 'both') this.playerScrollSpeed = targetSpeed;
          this.scrollTween = null;
        }
      }
    } else if (name === 'Set GF Speed' && value && typeof value === 'object') {
      const sp = parseInt(String((value as { value1?: string | number }).value1 ?? '1'), 10);
      if (Number.isFinite(sp) && sp >= 1) this.gfBeatSpeed = sp;
    } else if (name === 'Set Icon Speed' && value && typeof value === 'object') {
      const sp = parseInt(String((value as { value1?: string | number }).value1 ?? '1'), 10);
      if (Number.isFinite(sp) && sp >= 1) this.iconBeatSpeed = sp;
    } else if (name === 'HealthBarInvisible') {
      this.healthBarHidden = !this.healthBarHidden;
    } else if (name === 'extra-events-cameraFadeEvent' && value && typeof value === 'object') {
      const v = value as { color?: number; duration?: number; shouldFadeIn?: boolean; applyToHud?: boolean };
      const stepMs = (60 / (this.chart?.bpm || 120)) * 250;
      const steps = typeof v.duration === 'number' ? Math.max(0.5, v.duration) : 4;
      this.soniFade = {
        color: this.mapVSliceColor(v.color ?? 0),
        elapsedMs: 0,
        durationMs: (stepMs * steps) / Math.max(0.5, this.settings.playbackRate || 1),
        fadeIn: v.shouldFadeIn !== false,
        applyToHud: Boolean(v.applyToHud),
      };
    } else if (name === 'extra-events-cameraFlashEvent' && value && typeof value === 'object') {
      const v = value as { color?: number; duration?: number; applyToHud?: boolean };
      const stepMs = (60 / (this.chart?.bpm || 120)) * 250;
      const steps = typeof v.duration === 'number' ? Math.max(0.5, v.duration) : 4;
      const durMs = (stepMs * steps) / Math.max(0.5, this.settings.playbackRate || 1);
      if (v.color === 1) {
        this.soniBlueReceptorsMs = Math.max(this.soniBlueReceptorsMs, durMs);
      }
      this.soniFlash = {
        color: this.mapVSliceColor(v.color ?? 12),
        elapsedMs: 0,
        durationMs: durMs,
        applyToHud: Boolean(v.applyToHud),
      };
    } else if (name === 'CharacterChange+' && value && typeof value === 'object') {
      if (this.chart?.yourMixMode) return;
      const v = value as { character?: string; newchar?: string };
      const targetSlot = (v.character || 'dad').toLowerCase();
      const newCharId = (v.newchar || '').trim();
      if (newCharId) {
        const preloaded = this.stage.extraChars?.get(newCharId);
        const applySwap = (loaded: LoadedCharacter | null) => {
          if (!loaded || this.disposed) return;
          if (targetSlot === 'bf') {
            this.bfChar.loaded = loaded;
            this.playCharacterAnim(this.bfChar, 'idle');
          } else if (targetSlot === 'gf') {
            this.gfChar.loaded = loaded;
            this.playCharacterAnim(this.gfChar, 'idle');
          } else {
            this.oppChar.loaded = loaded;
            this.oppChar.holdTimerMs = 0;
            this.oppChar.specialAnimUntilMs = 0;
            this.playCharacterAnim(this.oppChar, 'idle');
          }
        };
        if (preloaded) {
          applySwap(preloaded);
        } else {
          loadCharacter(newCharId).then(applySwap).catch(() => {});
        }
      }
    } else if (name === 'ChangeStage' && value && typeof value === 'object') {
      if (this.chart?.yourMixMode) return;
      const sid = String((value as { stageid?: string }).stageid || '').trim();
      if (sid) {
        if (sid === 'glitchill' && this.chart?.songId === 'sonibuild36') {
          this.soniTransitionPauseMs = 380;
          this.soniBlueReceptorsMs = Math.max(this.soniBlueReceptorsMs, 650);
          if (this.songStarted) {
            this.audio.pauseSong();
          }
          this.gfScaredLoop = true;
          this.bfScaredLoop = true;
          this.triggerCharacterAnim(this.gfChar, 'scared', 600);
          this.triggerCharacterAnim(this.bfChar, 'scared', 600);
        }
        const preloadedStage = this.stage.extraStages?.get(sid);
        const applyStage = (nextStage: LoadedStage) => {
          if (this.disposed) return;
          // Preserve extraChars / extraAtlases / extraImages (e.g. javiergrito, javier_quieto) across swap
          nextStage.extraChars = nextStage.extraChars || this.stage?.extraChars;
          nextStage.extraAtlases = nextStage.extraAtlases || this.stage?.extraAtlases;
          nextStage.extraStages = nextStage.extraStages || this.stage?.extraStages;
          this.stage = nextStage;
          const rawZoom = nextStage.config.cameraZoom ?? 0.9;
          this.stageDefaultZoom = rawZoom > 0.92 ? 0.92 : Math.max(0.42, rawZoom);
          this.camBaseZoom = this.stageDefaultZoom;
          this.camZoom = this.camBaseZoom;
        };
        if (preloadedStage) {
          applyStage(preloadedStage);
        } else {
          loadStage(sid).then(applyStage).catch(() => {});
        }
      }
    } else if (name === 'Jumpscare') {
      this.soniJumpscareMs = 0;
    } else if (name === 'extra-events-playSoundEvent' && value && typeof value === 'object') {
      const v = value as { audioName?: string; vol?: number };
      if (v.audioName === 'scrimer') {
        this.audio.playSfx('soniscrimer', typeof v.vol === 'number' ? v.vol : 1);
      }
    } else if (name === 'Broken Flying Notes' && value && typeof value === 'object') {
      this.brokenFlyingNotes = String((value as { value1?: string }).value1).toLowerCase() === 'true';
    } else if (name === 'TriggerRandomDodge' && value && typeof value === 'object') {
      const kind = ((value as { kind?: string }).kind || 'sans') as 'sans' | 'orange' | 'blue' | 'hadoken' | 'roundabout';
      if (!this.sansDodgeWindow?.active) {
        this.openDodgeWindow(0, kind, 720);
      }
    } else if (name === 'TriggerRandomCupShot' && value && typeof value === 'object') {
      if (this.isCupheadEnabled()) {
        const type = ((value as { type?: string }).type || 'pew') as 'pew' | 'hadoken' | 'roundabout';
        this.cupPewActive = true;
        this.cupProjectiles.push({ type, elapsedMs: 0, x: 380, y: 635, returned: false });
        if (type === 'hadoken' || type === 'roundabout') {
          this.openDodgeWindow(0, type, 720);
        }
      }
    } else if (name === 'PlayAnimation' && value && typeof value === 'object') {
      const v = value as { anim?: string; target?: string };
      if (v.target === 'bf' && v.anim) {
        this.triggerCharacterAnim(this.bfChar, v.anim, 550);
      } else if ((v.target === 'dad' || v.target === 'opponent') && v.anim) {
        this.triggerCharacterAnim(this.oppChar, v.anim, 550);
      } else if (v.target === 'gf' && v.anim) {
        if (v.anim === 'scared' && this.chart?.songId === 'sonibuild36') {
          this.gfScaredLoop = true;
          this.bfScaredLoop = true;
        }
        this.triggerCharacterAnim(this.gfChar, v.anim, 900);
      }
    } else if (name === 'AddCameraZoom' || name === 'Add Camera Zoom') {
      const v = (value && typeof value === 'object' ? value : {}) as {
        cam?: number;
        hud?: number;
        value1?: string | number;
        value2?: string | number;
      };
      const pCam = v.cam ?? (v.value1 !== undefined && String(v.value1).trim() !== '' ? Number(v.value1) : 0.015);
      const pHud = v.hud ?? (v.value2 !== undefined && String(v.value2).trim() !== '' ? Number(v.value2) : 0.03);
      const addCam = Number.isFinite(pCam) ? Math.max(-0.25, Math.min(0.25, pCam)) : 0.015;
      const addHud = Number.isFinite(pHud) ? Math.max(-0.25, Math.min(0.25, pHud)) : 0.03;
      this.camZoom = Math.max(0.35, Math.min(this.camBaseZoom + 0.26, this.camZoom + addCam));
      this.hudZoom = Math.max(0.75, Math.min(1.18, this.hudZoom + addHud));
    } else if (name === 'ScreenShake') {
      const intensity = typeof value === 'number' ? value : (value as { intensity?: number })?.intensity ?? 0.35;
      this.screenShakeTrauma = Math.max(this.screenShakeTrauma, Math.min(1, intensity));
    } else if (name === 'SetModchart') {
      const preset = typeof value === 'string' ? value : (value as { preset?: string })?.preset;
      if (preset === 'none' || preset === 'wave' || preset === 'bounce' || preset === 'drunk') {
        this.settings = { ...this.settings, modchartPreset: preset };
      }
    } else if (name === 'SetScrollSpeed' && this.chart) {
      const speed = typeof value === 'number' ? value : (value as { speed?: number })?.speed;
      if (typeof speed === 'number' && speed > 0.2) {
        this.chart.scrollSpeed = speed;
      }
    }
  }

  private mapVSliceColor(code: number): string {
    switch (code) {
      case 0:
        return '#000000';
      case 1:
        return '#0000ff';
      case 2:
        return '#a52a2a';
      case 3:
        return '#00ffff';
      case 4:
        return '#808080';
      case 5:
        return '#008000';
      case 6:
        return '#00ff00';
      case 7:
        return '#ff00ff';
      case 8:
        return '#ffa500';
      case 9:
        return '#800080';
      case 10:
        return '#ff0000';
      case 11:
        return 'transparent';
      case 12:
        return '#ffffff';
      case 13:
        return '#ffff00';
      default:
        return '#ffffff';
    }
  }

  private triggerCharacterAnim(char: CharacterRuntime, animName: string, holdMs: number): void {
    char.holdTimerMs = holdMs;
    this.playCharacterAnim(char, animName);
  }

  private playCharacterAnim(char: CharacterRuntime, animName: string): void {
    char.animName = animName;
    char.animElapsedMs = 0;
  }

  private updateCharacterRuntime(char: CharacterRuntime, dtMs: number): void {
    char.animElapsedMs += dtMs;
    if (char.holdTimerMs > 0) {
      char.holdTimerMs = Math.max(0, char.holdTimerMs - dtMs);
    }
    if (char.specialAnimUntilMs > 0) {
      char.specialAnimUntilMs = Math.max(0, char.specialAnimUntilMs - dtMs);
    }
  }

  public pressLane(laneIdx: number, source: 'touch' | 'keyboard' = 'touch'): void {
    if (laneIdx < 0 || laneIdx >= this.activeKeyCount) return;
    this.audio.ensureContext();
    if (source === 'touch') this.touchHeldDirs[laneIdx] = true;
    else this.keyboardHeldDirs[laneIdx] = true;
    this.heldDirs[laneIdx] = this.touchHeldDirs[laneIdx] || this.keyboardHeldDirs[laneIdx];
    this.handleLanePress(laneIdx);
  }

  public releaseLane(laneIdx: number, source: 'touch' | 'keyboard' = 'touch'): void {
    if (laneIdx < 0 || laneIdx >= this.activeKeyCount) return;
    if (source === 'touch') this.touchHeldDirs[laneIdx] = false;
    else this.keyboardHeldDirs[laneIdx] = false;
    this.heldDirs[laneIdx] = this.touchHeldDirs[laneIdx] || this.keyboardHeldDirs[laneIdx];
  }

  public releaseAllInputs(): void {
    this.keyboardHeldDirs.fill(false);
    this.touchHeldDirs.fill(false);
    this.heldDirs.fill(false);
    this.canvasPointers.clear();
  }

  private handleLanePress(laneIdx: number): void {
    if (this.gameState !== 'playing' || !this.chart) return;
    this.heldDirs[laneIdx] = true;

    const effectiveTimeMs = this.songTimeMs - this.settings.audioOffsetMs;
    const dirs = buildMultiKeyDirections(this.activeKeyCount);
    const dir = dirs[laneIdx] ?? ((laneIdx % 4) as NoteDirection);

    let bestNote: ChartNote | null = null;
    let bestAbsDiff = Infinity;

    for (let i = 0; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (!n.isPlayer || n.hit || n.missed || n.lane !== laneIdx) continue;
      const diff = n.timeMs - effectiveTimeMs;
      if (diff > SAFE_ZONE_OFFSET_MS) break;
      const absDiff = Math.abs(diff);
      if (absDiff <= SAFE_ZONE_OFFSET_MS && absDiff < bestAbsDiff) {
        bestAbsDiff = absDiff;
        bestNote = n;
      }
    }

    if (bestNote) {
      this.registerPlayerHit(bestNote, bestAbsDiff);
    } else if (!this.settings.ghostTapping && this.songStarted) {
      this.registerMiss(dir);
    }
  }

  private registerPlayerHit(note: ChartNote, absDiffMs: number): void {
    note.hit = true;
    const localLane = Math.max(0, Math.min(this.activeKeyCount - 1, note.lane));
    const playerActor = this.settings.playAsOpponent ? this.oppChar : this.bfChar;

    // Hurt / Mine / Blue Bone note penalty (Leather / P-Slice / Indie Cross mechanic)
    if (this.isMineKind(note.kind)) {
      this.stats.misses++;
      this.stats.combo = 0;
      this.stats.score -= 250;
      this.stats.health = clampHealth(this.stats.health - 0.35);
      this.stats.accuracy = computeAccuracy(this.stats);
      this.stats.rank = computeRank(this.stats.accuracy, this.stats.misses);
      this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.45);
      if (!this.chart?.yourMixMode) {
        this.audio.duckPlayerVocals(550);
      }
      this.audio.playSfx('miss1', 0.65);
      this.triggerCharacterAnim(playerActor, MISS_ANIMS[note.direction], 460);
      this.emitStatsThrottled();
      return;
    }

    // Indie Cross Ink note splatter (still scores, splatters ink on HUD)
    if (note.kind === 'ink') {
      this.inkOverlayAlpha = Math.min(0.88, this.inkOverlayAlpha + 0.35);
    }

    const outcome = judgeNoteTiming(absDiffMs);
    this.audio.restorePlayerVocals();

    if (outcome.rating === 'sick') this.stats.sick++;
    else if (outcome.rating === 'good') this.stats.good++;
    else if (outcome.rating === 'bad') this.stats.bad++;
    else if (outcome.rating === 'shit') this.stats.shit++;

    if (outcome.breaksCombo) {
      this.stats.combo = 0;
    } else {
      this.stats.combo++;
      if (this.stats.combo > this.stats.maxCombo) {
        this.stats.maxCombo = this.stats.combo;
      }
    }

    const isHeal = note.kind === 'heal' || note.kind === 'parry';
    this.stats.score += outcome.scoreDelta + (isHeal ? 175 : 0);
    this.stats.health = clampHealth(this.stats.health + outcome.healthDelta + (isHeal ? 0.18 : 0));
    if (this.isCupheadEnabled()) {
      const prevPct = this.cupCardPct;
      const cardGain = note.kind === 'parry' ? 28 : 7;
      if (note.kind === 'parry') {
        this.audio.playSfx('cupParry', 0.45);
        this.cupCardAnim = 'parry';
        this.cupCardAnimMs = 0;
      }
      this.cupCardPct = Math.min(100, this.cupCardPct + cardGain);
      if (prevPct < 100 && this.cupCardPct >= 100 && note.kind !== 'parry') {
        this.cupCardAnim = 'filled';
        this.cupCardAnimMs = 0;
      }
      this.stats.cupCardPct = Math.round(this.cupCardPct);
      this.stats.cupAttackActive = canTriggerCupAttack(this.cupCardPct, this.cupAttackCooldownMs);
    } else {
      this.cupCardPct = 0;
      this.stats.cupCardPct = 0;
      this.stats.cupAttackActive = false;
    }
    this.stats.accuracy = computeAccuracy(this.stats);
    this.stats.rank = computeRank(this.stats.accuracy, this.stats.misses);

    this.playerConfirmTimers[localLane] = 160;
    if (note.kind === 'hey') {
      this.triggerCharacterAnim(playerActor, 'hey', 550);
    } else if (note.kind === 'dodge') {
      this.triggerCharacterAnim(playerActor, 'dodge', 480);
    } else if (note.kind === 'gf') {
      this.triggerCharacterAnim(this.gfChar, SING_ANIMS[note.direction], 460);
    } else if (note.kind === 'weekend-1-cockgun') {
      this.triggerCharacterAnim(playerActor, 'cock', 480);
    } else if (note.kind === 'weekend-1-firegun' || note.kind === 'spraycan') {
      this.triggerCharacterAnim(playerActor, 'shoot', 540);
      if (this.spraycan.active && this.spraycan.state === 'flying') {
        this.spraycan.state = 'shot';
        this.spraycan.elapsedMs = 0;
        this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.25);
      }
    } else if (note.kind === 'alt') {
      const altName = `${SING_ANIMS[note.direction]}-alt`;
      const gfHasAlt = this.gfChar.loaded?.config.animations.some((a) => a.name === altName);
      const plrHasAlt = playerActor.loaded?.config.animations.some((a) => a.name === altName);
      if (gfHasAlt && !plrHasAlt) {
        this.triggerCharacterAnim(this.gfChar, altName, 460);
      } else {
        this.triggerCharacterAnim(playerActor, plrHasAlt ? altName : SING_ANIMS[note.direction], 460);
      }
    } else if (note.kind === 'sakura-joint' || note.kind === 'sakura-bf1' || note.kind === 'sakura-bf2') {
      const suffix = note.kind.replace('sakura-', '');
      const variant = `${SING_ANIMS[note.direction]}-${suffix}`;
      const hasVariant = playerActor.loaded?.config.animations.some((a) => a.name === variant);
      this.triggerCharacterAnim(playerActor, hasVariant ? variant : SING_ANIMS[note.direction], 460);
    } else if (note.kind && (note.kind.startsWith('weekend-1-') || note.kind === 'fight')) {
      const fightAnim = this.resolveFightAnimation(note.kind, 'player') || SING_ANIMS[note.direction];
      this.triggerCharacterAnim(playerActor, fightAnim, 480);
    } else if (this.stage?.id === 'sserafim') {
      const anim = SING_ANIMS[note.direction];
      this.triggerCharacterAnim(playerActor, anim, 460);
      if (this.sserafimSinging[4]) this.triggerCharacterAnim(this.bfChar, anim, 460);
      if (this.sserafimSinging[5]) this.triggerCharacterAnim(this.gfChar, anim, 460);
    } else if (this.chart?.yourMixMode && !this.settings.playAsOpponent) {
      this.yourMixHitCounter++;
      if (this.yourMixHitCounter % 6 === 0) {
        this.triggerCharacterAnim(
          playerActor,
          this.yourMixHitCounter % 12 === 0 ? 'dodge' : 'attack',
          360
        );
      } else {
        this.triggerCharacterAnim(playerActor, SING_ANIMS[note.direction], 460);
      }
    } else {
      this.triggerCharacterAnim(playerActor, SING_ANIMS[note.direction], 460);
    }

    if (note.sustainLengthMs > 0) {
      note.holding = true;
    }

    if (outcome.splash && this.settings.noteSplashes) {
      this.spawnSplash(localLane, note.direction);
    }
    this.spawnPopup(outcome.rating, this.stats.combo);
    this.emitStatsThrottled();
  }

  private registerMiss(dir: NoteDirection): void {
    this.stats.misses++;
    this.stats.combo = 0;
    this.stats.score -= 10;
    this.stats.health = clampHealth(this.stats.health - 0.095);
    this.stats.accuracy = computeAccuracy(this.stats);
    this.stats.rank = computeRank(this.stats.accuracy, this.stats.misses);

    if (!this.chart?.yourMixMode) {
      this.audio.duckPlayerVocals(450);
    }
    const missKey = `miss${1 + (Math.floor(Math.random() * 3) % 3)}`;
    this.audio.playSfx(missKey, 0.35);
    const playerActor = this.settings.playAsOpponent ? this.oppChar : this.bfChar;
    this.triggerCharacterAnim(playerActor, MISS_ANIMS[dir], 420);
    this.emitStatsThrottled();
  }

  private getModchartOffset(laneIdx: number, isPlayer: boolean, effectiveTimeMs: number): { dx: number; dy: number } {
    let dx = 0;
    let dy = 0;
    const preset = this.settings.modchartPreset;
    if (preset && preset !== 'none') {
      const phase = effectiveTimeMs * 0.0055 + laneIdx * 0.75 + (isPlayer ? 0 : Math.PI);
      if (preset === 'wave') {
        dy += Math.sin(phase) * 18;
      } else if (preset === 'bounce') {
        dx += Math.cos(phase * 0.5) * 8;
        dy += -Math.abs(Math.sin(phase * 1.1)) * 22;
      } else {
        dx += Math.sin(phase * 0.9) * 16;
        dy += Math.cos(phase * 1.15) * 14;
      }
    }
    if (this.brokenFlyingNotes) {
      const gPhase = effectiveTimeMs * 0.025 + laneIdx * 1.45 + (isPlayer ? 0.5 : 0);
      dx += Math.sin(gPhase) * 14;
      dy += Math.cos(gPhase * 0.8) * 7;
    }
    return { dx, dy };
  }

  private getPlayerLaneCenterX(laneIdx: number): number {
    const metrics = getStrumlineMetrics(this.activeKeyCount, VIRTUAL_WIDTH, this.settings.middlescroll);
    return metrics.playerBaseX + laneIdx * metrics.spacing;
  }

  private getOpponentLaneCenterX(laneIdx: number): number {
    const metrics = getStrumlineMetrics(this.activeKeyCount, VIRTUAL_WIDTH, this.settings.middlescroll);
    return metrics.opponentBaseX + laneIdx * metrics.spacing;
  }

  private getReceptorY(): number {
    return this.settings.downscroll ? VIRTUAL_HEIGHT - 115 : 105;
  }

  private spawnSplash(laneIdx: number, dir: NoteDirection): void {
    const slot = this.splashPool[this.splashCursor];
    this.splashCursor = (this.splashCursor + 1) % this.splashPool.length;
    const mod = this.getModchartOffset(laneIdx, true, this.songTimeMs - this.settings.audioOffsetMs);
    slot.active = true;
    slot.dir = dir;
    slot.elapsedMs = 0;
    slot.x = this.getPlayerLaneCenterX(laneIdx) + mod.dx;
    slot.y = this.getReceptorY() + mod.dy;
  }

  private spawnPopup(rating: JudgementRating, combo: number): void {
    const slot = this.popupPool[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popupPool.length;
    slot.active = true;
    slot.rating = rating;
    slot.combo = combo;
    slot.x = VIRTUAL_WIDTH * 0.5 - 60 + (Math.random() - 0.5) * 24;
    slot.y = VIRTUAL_HEIGHT * 0.44;
    slot.vy = -210 - Math.random() * 40;
    slot.vx = (Math.random() - 0.5) * 30;
    slot.elapsedMs = 0;
  }

  private render(): void {
    const targetW = VIRTUAL_WIDTH;
    const targetH = VIRTUAL_HEIGHT;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#0e0b16';
    ctx.fillRect(0, 0, targetW, targetH);

    ctx.beginPath();
    ctx.rect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    ctx.clip();

    this.renderWorld(ctx);
    this.renderHud(ctx);

    ctx.restore();
  }

  private renderWorld(ctx: CanvasRenderingContext2D): void {
    const shakeAmt = this.screenShakeTrauma * this.screenShakeTrauma * 14;
    const shakeX = shakeAmt > 0.1 ? (Math.random() - 0.5) * 2 * shakeAmt : 0;
    const shakeY = shakeAmt > 0.1 ? (Math.random() - 0.5) * 2 * shakeAmt : 0;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_HEIGHT);
    bgGrad.addColorStop(0, '#161028');
    bgGrad.addColorStop(1, '#0c0814');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);

    if (!this.stage) return;

    const camZ = this.camZoom;
    const camLeft = this.camX - VIRTUAL_WIDTH / (2 * camZ) + shakeX;
    const camTop = this.camY - VIRTUAL_HEIGHT / (2 * camZ) + shakeY;
    const camScrollX = (this.camX + shakeX) - VIRTUAL_WIDTH * 0.5;
    const camScrollY = (this.camY + shakeY) - VIRTUAL_HEIGHT * 0.5;

    type DrawItem = { zIndex: number; draw: () => void };
    const queue: DrawItem[] = [];

    if (this.chart?.yourMixMode && this.yourMixBgFrames.length > 0) {
      this.yourMixBgCursor = (this.yourMixBgCursor + 1) % this.yourMixBgFrames.length;
      const bgCanvas = this.yourMixBgFrames[this.yourMixBgCursor];
      queue.push({
        zIndex: 50,
        draw: () => {
          ctx.drawImage(bgCanvas, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          ctx.fillStyle = 'rgba(70, 0, 10, 0.22)';
          ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
        },
      });
    }

    for (const prop of this.stage.config.props || []) {
      const isRosesFreaks =
        prop.name === 'freaks' &&
        (this.stage.id === 'school' || this.stage.id === 'schoolErect') &&
        (this.chart?.songId || '').toLowerCase().includes('roses');

      if (this.stage.id === 'sserafim') {
        if (prop.name.endsWith('Cutscene')) continue;
        if (prop.name === 'truckDoor' && !this.sserafimDoorVisible) continue;
        if (prop.name === 'solidCover' && !this.sserafimCoverVisible) continue;
        if (prop.name === 'fucker' && this.sserafimDarkAmt <= 0.1 && this.sserafimLightsAlpha <= 0.1) continue;
        if (
          (prop.name === 'truckLight1' ||
            prop.name === 'truckLight2' ||
            prop.name === 'backLightColor' ||
            prop.name === 'backLightWhite') &&
          this.sserafimLightsAlpha <= 0.01
        ) {
          continue;
        }
      } else if (prop.alpha === 0 && !isRosesFreaks) {
        continue;
      }

      if (this.stage.id === 'babsBackyard') {
        if (prop.name === 'tiara' && !this.tiaraVisible) continue;
        if (prop.name === 'spoon' && !this.spoonVisible) continue;
      }

      // Spooky Mansion Erect swaps dark/light layers during lightning!
      if (this.stage.id === 'spookyMansionErect') {
        if ((prop.name === 'bgLight' || prop.name === 'stairsLight') && this.lightningFlashAlpha <= 0.05) {
          continue;
        }
      }

      const z = prop.zIndex ?? 0;
      queue.push({
        zIndex: z,
        draw: () => {
          const sx = prop.scroll?.[0] ?? 1;
          const sy = prop.scroll?.[1] ?? 1;
          let px = prop.position[0];
          if (prop.name === 'train' && this.trainMoving) px += this.trainX - 2000;
          if (prop.name === 'fastCar' && this.fastCarActive) px = this.fastCarX;
          const py = prop.position[1];
          const scX = prop.scale?.[0] ?? 1;
          const scY = prop.scale?.[1] ?? 1;

          ctx.save();
          if (isRosesFreaks) {
            ctx.globalAlpha = 1;
          } else if (prop.alpha !== undefined && prop.alpha < 1) {
            ctx.globalAlpha = prop.alpha;
          }
          if (this.stage?.id === 'sserafim') {
            if (prop.name === 'solidCover') {
              ctx.globalAlpha = 1;
            } else if (prop.name === 'fucker') {
              ctx.globalAlpha = Math.min(1, Math.max(this.sserafimDarkAmt, this.sserafimLightsAlpha));
            } else if (
              prop.name === 'truckLight1' ||
              prop.name === 'truckLight2' ||
              prop.name === 'backLightColor' ||
              prop.name === 'backLightWhite'
            ) {
              ctx.globalAlpha = Math.min(1, this.sserafimLightsAlpha);
            }
          }
          if (
            this.stage?.id === 'spookyMansionErect' &&
            (prop.name === 'bgLight' || prop.name === 'stairsLight')
          ) {
            ctx.globalAlpha = Math.min(1, this.lightningFlashAlpha * 1.4);
          }

          if (prop.assetPath.startsWith('#')) {
            ctx.fillStyle = prop.assetPath;
            if (sx === 0 && sy === 0) {
              ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            } else {
              ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
              ctx.scale(camZ, camZ);
              ctx.translate(
                px - camScrollX * sx - VIRTUAL_WIDTH * 0.5,
                py - camScrollY * sy - VIRTUAL_HEIGHT * 0.5
              );
              ctx.scale(scX, scY);
              ctx.fillRect(0, 0, 1, 1);
            }
            ctx.restore();
            return;
          }

          ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
          ctx.scale(camZ, camZ);
          ctx.translate(
            px - camScrollX * sx - VIRTUAL_WIDTH * 0.5,
            py - camScrollY * sy - VIRTUAL_HEIGHT * 0.5
          );
          ctx.scale(scX, scY);
          if (prop.isPixel) ctx.imageSmoothingEnabled = false;

          // Nightmare Run Dark Hallway & Stairs override (draws two seamless back-to-back tiles!)
          if (this.stage?.id === 'bendyChase' && prop.name === 'hallway') {
            if (this.nmStairsMode) {
              ctx.restore();
              return;
            }
            if (this.nmDarkMode) {
              const darkHall = this.stage.extraAtlases?.get('hallwayDark');
              if (darkHall) {
                const darkFrames = getFramesByPrefix(darkHall.frames, 'RunLol Hallway instance 1');
                if (darkFrames.length > 0) {
                  const fIdx = Math.floor((Math.max(0, this.songTimeMs) / 1000) * 65) % darkFrames.length;
                  const df = { ...darkFrames[fIdx], frameX: 0, frameWidth: darkFrames[fIdx].width };
                  const tileW = (df.width || 2400) * darkHall.sheetScale;
                  const scrollX = -(this.nmScrollOffset % Math.max(1, tileW));
                  drawSparrowFrame(ctx, darkHall.image, df, scrollX, 0, 1, 1, 'top-left', darkHall.sheetScale);
                  drawSparrowFrame(ctx, darkHall.image, df, scrollX + tileW - 2, 0, 1, 1, 'top-left', darkHall.sheetScale);
                  ctx.restore();
                  return;
                }
              }
            }
          }

          const atlas = this.stage?.animateProps.get(prop.name);
          if (atlas) {
            const wantThunder = prop.name === 'halloweenBG' && this.lightningAnimRemainingMs > 0;
            const clip =
              (wantThunder && atlas.clips.get('thunder')) ||
              atlas.clips.get('static') ||
              atlas.clips.get('idle') ||
              [...atlas.clips.values()][0];
            let fIdx = clip ? clip.startFrame : 0;
            if (clip && clip.duration > 1 && wantThunder) {
              const prog = Math.min(0.99, (680 - this.lightningAnimRemainingMs) / 680);
              fIdx = clip.startFrame + Math.floor(prog * clip.duration);
            }
            drawAnimateAtlasFrame(ctx, atlas, fIdx);
          } else {
            const sparrowProp = this.stage?.sparrowProps.get(prop.name);
            if (sparrowProp && prop.animations && prop.animations.length > 0) {
              let anim = prop.animations[0];
              const dancerAnimName = selectDancerPropAnimName(
                prop.animations,
                this.lastBeat,
                this.chart?.songId
              );
              if (dancerAnimName) {
                anim = prop.animations.find((a) => a.name === dancerAnimName) || anim;
              } else if (this.stage?.id === 'babsBackyard' && prop.name === 'tiara') {
                anim = prop.animations.find((a) => a.name === this.tiaraAnim) || anim;
              } else if (this.stage?.id === 'babsBackyard' && prop.name === 'spoon') {
                anim = prop.animations.find((a) => a.name === this.spoonAnim) || anim;
              }

              let prefix = anim.prefix;
              if (this.stage?.id === 'bendyChase' && prop.name === 'hallway') {
                prefix = `Loop0${this.nmHallwayLoopIdx + 1} instance 1`;
              }

              const frames = pickStagePropFrames(sparrowProp.frames, prefix, anim.frameIndices);
              if (frames.length > 0) {
                const fps = anim.frameRate || 24;
                let fIdx = 0;
                if (dancerAnimName) {
                  const cond = evaluateConductor(
                    Math.max(0, this.songTimeMs),
                    this.chart?.timeChanges || [],
                    this.chart?.bpm || 120
                  );
                  const beatElapsedMs = cond.beatProgress * cond.crochetMs;
                  fIdx = Math.min(frames.length - 1, Math.floor((beatElapsedMs / 1000) * fps));
                } else if (this.stage?.id === 'babsBackyard' && prop.name === 'tiara') {
                  const raw = Math.floor((Math.max(0, this.tiaraAnimElapsedMs) / 1000) * fps);
                  fIdx = anim.looped ? raw % frames.length : Math.min(frames.length - 1, raw);
                } else if (this.stage?.id === 'babsBackyard' && prop.name === 'spoon') {
                  const raw = Math.floor((Math.max(0, this.spoonAnimElapsedMs) / 1000) * fps);
                  fIdx = anim.looped ? raw % frames.length : Math.min(frames.length - 1, raw);
                } else if (this.stage?.id === 'babsBackyard' && prop.name === 'sweetiebelle') {
                  const beatMs = (60 / (this.chart?.bpm || 120)) * 1000;
                  const phaseMs = Math.max(0, this.songTimeMs) % Math.max(200, beatMs);
                  fIdx = Math.min(frames.length - 1, Math.floor((phaseMs / 1000) * fps));
                } else if (anim.looped === false) {
                  const beatMs = (60 / (this.chart?.bpm || 120)) * 1000;
                  const phaseMs = Math.max(0, this.songTimeMs) % Math.max(200, beatMs);
                  fIdx = Math.min(frames.length - 1, Math.floor((phaseMs / 1000) * fps));
                } else {
                  fIdx = Math.floor((Math.max(0, this.songTimeMs) / 1000) * fps) % frames.length;
                }

                const frame = frames[fIdx];
                if (this.stage?.id === 'bendyChase' && prop.name === 'hallway') {
                  // Neutralize Fuck_the_hallway.xml frameX (-5505px) & draw seamless double tile so corridor never snaps Z-to-A
                  const neutralFrame = { ...frame, frameX: 0, frameWidth: frame.width };
                  const tileW = Math.max(1200, (neutralFrame.width || 2400) * sparrowProp.sheetScale);
                  const scrollX = -(this.nmScrollOffset % tileW);
                  drawSparrowFrame(
                    ctx,
                    sparrowProp.image,
                    neutralFrame,
                    scrollX,
                    0,
                    1,
                    1,
                    'top-left',
                    sparrowProp.sheetScale
                  );
                  drawSparrowFrame(
                    ctx,
                    sparrowProp.image,
                    neutralFrame,
                    scrollX + tileW - 2,
                    0,
                    1,
                    1,
                    'top-left',
                    sparrowProp.sheetScale
                  );
                } else {
                  if (prop.angle) {
                    const fw = (frame.frameWidth || frame.width) * sparrowProp.sheetScale;
                    const fh = (frame.frameHeight || frame.height) * sparrowProp.sheetScale;
                    ctx.translate(fw * 0.5, fh * 0.5);
                    ctx.rotate((prop.angle * Math.PI) / 180);
                    ctx.translate(-fw * 0.5, -fh * 0.5);
                  }
                  drawSparrowFrame(
                    ctx,
                    sparrowProp.image,
                    frame,
                    0,
                    0,
                    1,
                    1,
                    'top-left',
                    sparrowProp.sheetScale
                  );
                }
              }
            } else {
              const scaledMap = (this.stage as unknown as {
                scaled?: Map<string, { canvas: HTMLCanvasElement; origW: number; origH: number }>;
              })?.scaled;
              const scaledEntry = scaledMap?.get(prop.name);
              if (scaledEntry) {
                if (prop.name === 'lights') ctx.globalAlpha = this.phillyLightAlpha;
                if (prop.angle) {
                  ctx.translate(scaledEntry.origW * 0.5, scaledEntry.origH * 0.5);
                  ctx.rotate((prop.angle * Math.PI) / 180);
                  ctx.translate(-scaledEntry.origW * 0.5, -scaledEntry.origH * 0.5);
                }
                ctx.drawImage(scaledEntry.canvas, 0, 0, scaledEntry.origW, scaledEntry.origH);
              } else {
                const sansSongId = (this.chart?.songId || '').toLowerCase();
                let img = this.stage?.images.get(prop.name);
                if (this.stage?.id === 'sansHall' && prop.name === 'hall' && sansSongId === 'burning-in-hell') {
                  img = this.stage.extraImages?.get('hallDark') || img;
                }
                if (img) {
                  if (prop.name === 'lights') {
                    ctx.globalAlpha = this.phillyLightAlpha;
                  }
                  if (prop.angle) {
                    ctx.translate(img.width * 0.5, img.height * 0.5);
                    ctx.rotate((prop.angle * Math.PI) / 180);
                    ctx.translate(-img.width * 0.5, -img.height * 0.5);
                  }
                  ctx.drawImage(img, 0, 0);
                }
              }
            }
          }
          ctx.restore();
        },
      });
    }

    // Spaghetti (`sserafim`) perspectiveFloor & drifting dust clouds + dark scrim
    if (this.stage.id === 'sserafim') {
      const floorImg = this.stage.extraImages?.get('floor');
      const scaledMap = (this.stage as unknown as {
        scaled?: Map<string, { canvas: HTMLCanvasElement; origW: number; origH: number }>;
      })?.scaled;
      const scaledFloor = scaledMap?.get('__extra_floor');
      if (floorImg || scaledFloor) {
        queue.push({
          zIndex: 11,
          draw: () => {
            ctx.save();
            ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
            ctx.scale(camZ, camZ);
            ctx.translate(-1850 - camScrollX - VIRTUAL_WIDTH * 0.5, 415 - camScrollY - VIRTUAL_HEIGHT * 0.5);
            ctx.drawImage(scaledFloor ? scaledFloor.canvas : floorImg!, 0, 0, 3800, 650);
            ctx.restore();
          },
        });
      }
      const dustMid = this.stage.extraImages?.get('dustMid');
      const dustBack = this.stage.extraImages?.get('dustBack');
      if (dustMid || dustBack) {
        queue.push({
          zIndex: 350,
          draw: () => {
            const tSec = Math.max(0, this.songTimeMs) / 1000;
            ctx.save();
            ctx.globalAlpha = 0.28;
            if (dustBack) {
              const bx = ((tSec * 55) % VIRTUAL_WIDTH);
              ctx.drawImage(dustBack, -bx, VIRTUAL_HEIGHT - 280, VIRTUAL_WIDTH, 280);
              ctx.drawImage(dustBack, VIRTUAL_WIDTH - bx, VIRTUAL_HEIGHT - 280, VIRTUAL_WIDTH, 280);
            }
            if (dustMid) {
              ctx.globalAlpha = 0.36;
              const mx = ((tSec * 92) % VIRTUAL_WIDTH);
              ctx.drawImage(dustMid, -mx, VIRTUAL_HEIGHT - 220, VIRTUAL_WIDTH, 220);
              ctx.drawImage(dustMid, VIRTUAL_WIDTH - mx, VIRTUAL_HEIGHT - 220, VIRTUAL_WIDTH, 220);
            }
            ctx.restore();
          },
        });
      }
      if (this.sserafimDarkAmt > 0.01) {
        queue.push({
          zIndex: 25,
          draw: () => {
            ctx.save();
            ctx.fillStyle = `rgba(0, 0, 0, ${this.sserafimDarkAmt.toFixed(3)})`;
            ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            ctx.restore();
          },
        });
      }
    }

    // Cuphead Knockout Storm Rain BG + Rain Layer + Cuphead Projectiles
    if (this.stage.id === 'cupField' && (this.chart?.songId || '').toLowerCase() === 'knockout') {
      const rn0 = this.stage.extraImages?.get('rn0');
      const rn1 = this.stage.extraImages?.get('rn1');
      const rn2 = this.stage.extraImages?.get('rn2');
      if (rn0 || rn1 || rn2) {
        queue.push({
          zIndex: 22,
          draw: () => {
            ctx.save();
            ctx.globalAlpha = 0.85;
            if (rn0) ctx.drawImage(rn0, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            if (rn1) ctx.drawImage(rn1, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            if (rn2) ctx.drawImage(rn2, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            ctx.restore();
          },
        });
      }
      const cupRain = this.stage.extraAtlases?.get('cupRain');
      if (cupRain) {
        const rainFrames = getFramesByPrefix(cupRain.frames, 'RainFirstlayer instance 1');
        if (rainFrames.length > 0) {
          queue.push({
            zIndex: 420,
            draw: () => {
              const fIdx = Math.floor((performance.now() / 40) % rainFrames.length);
              ctx.save();
              ctx.globalAlpha = 0.55;
              drawSparrowFrame(
                ctx,
                cupRain.image,
                rainFrames[fIdx],
                VIRTUAL_WIDTH * 0.5,
                VIRTUAL_HEIGHT * 0.5,
                1.05,
                1.05,
                'center',
                cupRain.sheetScale
              );
              ctx.restore();
            },
          });
        }
      }
    }

    // Randomizer Global Any-Sprite Background Replacement Layer
    if (this.randomBgSprite && this.chart?.songId === 'randomizer-mix') {
      const bgRes = this.randomBgSprite;
      queue.push({
        zIndex: 45,
        draw: () => {
          ctx.save();
          ctx.globalAlpha = 0.88;
          this.drawRandomSpriteCentered(ctx, bgRes, VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          ctx.restore();
        },
      });
    }

    if (this.isCupheadEnabled() && this.cupProjectiles.length > 0) {
      const isNightmareCup = this.stage?.id === 'devilHall';
      queue.push({
        zIndex: 760,
        draw: () => {
          for (const pr of this.cupProjectiles) {
            if (pr.type === 'pew' && pr.elapsedMs < 140) {
              const flashAtlas = this.stage?.extraAtlases?.get('cupPew');
              if (flashAtlas) {
                const flFrames = getFramesByPrefix(flashAtlas.frames, 'BulletFlashFX instance 1');
                if (flFrames.length > 0) {
                  const fi = Math.min(flFrames.length - 1, Math.floor((pr.elapsedMs / 140) * flFrames.length));
                  drawSparrowFrame(ctx, flashAtlas.image, flFrames[fi], 345, 650, 0.72, 0.72, 'center', flashAtlas.sheetScale);
                }
              }
            }

            let atlasKey: string;
            let prefix: string;
            if (pr.type === 'greenShot') {
              atlasKey = 'cupGreen';
              prefix = 'GreenShit01 instance ';
            } else if (pr.type === 'hadoken') {
              atlasKey = isNightmareCup ? 'nmCupAttacks' : 'cupHadoken';
              prefix = isNightmareCup ? 'DeathBlast instance ' : 'Hadolen instance ';
            } else if (pr.type === 'roundabout') {
              atlasKey = isNightmareCup ? 'nmCupAttacks' : 'cupRoundabout';
              prefix = isNightmareCup ? 'DeathRoundabout instance ' : 'Roundabout instance ';
            } else {
              atlasKey = isNightmareCup ? 'nmCupBull' : 'cupPew';
              prefix = isNightmareCup ? 'Shot01 instance ' : 'BulletFX_H-Tween_02 instance ';
            }

            const atlas =
              this.stage?.extraAtlases?.get(atlasKey) ||
              (pr.type === 'greenShot' ? this.stage?.extraAtlases?.get('cupHadoken') : undefined);
            const frames = atlas ? getFramesByPrefix(atlas.frames, prefix) : [];
            if (atlas && frames.length > 0) {
              const fIdx = Math.floor((pr.elapsedMs / 42) % frames.length);
              drawSparrowFrame(
                ctx,
                atlas.image,
                frames[fIdx],
                pr.x,
                pr.y,
                pr.type === 'greenShot' ? -0.78 : 0.78,
                0.78,
                'center',
                atlas.sheetScale
              );
            } else {
              ctx.save();
              ctx.fillStyle =
                pr.type === 'greenShot' ? '#22c55e' : pr.type === 'roundabout' ? '#38bdf8' : '#f43f5e';
              ctx.beginPath();
              ctx.arc(pr.x, pr.y, pr.type === 'pew' ? 10 : 24, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }
        },
      });
    }

    // Indie Cross Nightmare Run Diagonal Stairs & Scrolling Runner Floor
    if (this.stage.id === 'bendyChase' && this.nmStairsMode) {
      const stairsBg = this.stage.extraImages?.get('stairsBg');
      const stairsImg = this.stage.extraImages?.get('stairs');
      queue.push({
        zIndex: 15,
        draw: () => {
          ctx.save();
          ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
          ctx.rotate(-0.24);
          if (stairsBg) {
            const tileW = stairsBg.width || 1280;
            const off = this.nmScrollOffset % tileW;
            for (let x = -tileW * 2; x <= tileW * 2; x += tileW) {
              ctx.drawImage(stairsBg, x - off, -VIRTUAL_HEIGHT * 0.85, tileW, VIRTUAL_HEIGHT * 1.7);
            }
          }
          if (stairsImg) {
            const tileW = stairsImg.width || 1280;
            const off = (this.nmScrollOffset * 1.45) % tileW;
            for (let x = -tileW * 2; x <= tileW * 2; x += tileW) {
              ctx.drawImage(stairsImg, x - off, 120, tileW, stairsImg.height || 520);
            }
          }
          ctx.restore();
        },
      });
    }

    // Indie Cross Bad Time Animated Stage + Burning In Hell Battle UI + UT Heart Arena
    if (this.stage.id === 'sansHall' && (this.chart?.songId || '').toLowerCase() === 'bad-time') {
      const nmStageAtlas = this.stage.extraAtlases?.get('nmSansStage');
      if (nmStageAtlas) {
        const bgFrames = getFramesByPrefix(nmStageAtlas.frames, 'Normal instance 1');
        if (bgFrames.length > 0) {
          queue.push({
            zIndex: 14,
            draw: () => {
              const fIdx = Math.floor((performance.now() / 42) % bgFrames.length);
              drawSparrowFrame(
                ctx,
                nmStageAtlas.image,
                bgFrames[fIdx],
                VIRTUAL_WIDTH * 0.5,
                VIRTUAL_HEIGHT * 0.5,
                0.78,
                0.78,
                'center',
                nmStageAtlas.sheetScale
              );
            },
          });
        }
      }
    }

    if (this.stage.id === 'sansHall' && this.sansBattleUI) {
      const hallDark = this.stage.extraImages?.get('hallDark');
      const battleBg = this.stage.extraImages?.get('battleBg');
      const battleBox = this.stage.extraImages?.get('battleBox');
      const heartImg = this.stage.extraImages?.get('heart');
      queue.push({
        zIndex: 25,
        draw: () => {
          ctx.save();
          if (hallDark) {
            ctx.globalAlpha = 0.92;
            ctx.drawImage(hallDark, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          } else {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
            ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          }
          if (battleBg) {
            ctx.globalAlpha = 0.92;
            ctx.drawImage(battleBg, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          }
          if (battleBox) {
            const bw = Math.min(820, battleBox.width * 0.72);
            const bh = Math.min(250, battleBox.height * 0.72);
            const bx = (VIRTUAL_WIDTH - bw) * 0.5;
            const by = VIRTUAL_HEIGHT - bh - 125;
            ctx.globalAlpha = 0.98;
            ctx.drawImage(battleBox, bx, by, bw, bh);

            if (this.utModeActive) {
              const hx = VIRTUAL_WIDTH * 0.5 + this.utHeartX;
              const hy = by + bh * 0.5 + this.utHeartY;
              if (heartImg) {
                ctx.drawImage(heartImg, hx - 16, hy - 16, 32, 32);
              } else {
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.arc(hx, hy, 12, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
          ctx.restore();
        },
      });
    }

    // Running Tankman soldiers on Stress / Tankman Battlefield
    if (this.stage.tankmanKilledAtlas && this.runningTankmen.length > 0) {
      const tankAtlas = this.stage.tankmanKilledAtlas;
      const runFrames = getFramesByPrefix(tankAtlas.frames, 'tankman running');
      if (runFrames.length > 0) {
        queue.push({
          zIndex: 250,
          draw: () => {
            for (const tm of this.runningTankmen) {
              const sx = (tm.x - camLeft) * camZ;
              const sy = (tm.y - camTop) * camZ;
              const fIdx = Math.floor((tm.elapsedMs / 42) % runFrames.length);
              ctx.save();
              ctx.translate(sx, sy);
              ctx.scale(camZ * (tm.flipX ? -1 : 1), camZ);
              drawSparrowFrame(
                ctx,
                tankAtlas.image,
                runFrames[fIdx],
                0,
                0,
                1,
                1,
                'bottom-center',
                tankAtlas.sheetScale
              );
              ctx.restore();
            }
          },
        });
      }
    }

    // Characters in stage order (including A-Bot speaker behind Nene!)
    const chars = this.stage.config.characters;
    if (this.gfChar.loaded?.abotAtlas) {
      const abot = this.gfChar.loaded.abotAtlas;
      queue.push({
        zIndex: (chars.gf.zIndex ?? 100) - 1,
        draw: () => {
          const sx = (chars.gf.position[0] - camLeft) * camZ;
          const sy = (chars.gf.position[1] - camTop) * camZ;
          const clip = abot.clips.get('abotSystem') || [...abot.clips.values()][0];
          if (!clip) return;
          const fIdx =
            clip.startFrame +
            (Math.floor(Math.max(0, this.songTimeMs) / 42) % Math.max(1, clip.duration));
          const anchorX = (abot.bounds.minX + abot.bounds.maxX) * 0.5;
          const anchorY = abot.bounds.maxY;
          ctx.save();
          ctx.translate(sx, sy + 20 * camZ);
          ctx.scale(camZ, camZ);
          ctx.translate(-anchorX, -anchorY);
          drawAnimateAtlasFrame(ctx, abot, fIdx);
          ctx.restore();
        },
      });
    }

    const lipsyncMain = this.stage.extraAnimateProps?.get('lipsync') || null;
    const lipsyncYunjin = this.stage.extraAnimateProps?.get('lipsyncYunjin') || lipsyncMain;
    const lipsyncFrame = Math.floor((Math.max(0, this.songTimeMs) / 1000) * 24) % 4103;
    const getSserafimMouth = (idx: number, rt: CharacterRuntime): AnimateMouthOverlay | null => {
      if (this.stage?.id !== 'sserafim') return null;
      if (idx === 5) return null; // GF has 'gf mouth' only
      const singing = Boolean(this.sserafimSinging[idx]) || rt.holdTimerMs > 0;
      if (!singing) return null;
      const la = idx === 0 ? lipsyncYunjin : lipsyncMain;
      return la ? { atlas: la, frameIdx: lipsyncFrame, flipX: idx === 1 || idx === 4 } : null;
    };

    const isTutorialSameGf =
      Boolean(this.chart?.opponentId && this.chart.opponentId === this.chart.girlfriendId);

    if (!isTutorialSameGf && this.chart?.girlfriendId !== 'none' && (this.stage.id !== 'sserafim' || this.sserafimVisible[5])) {
      queue.push({
        zIndex: chars.gf.zIndex ?? 100,
        draw: () => {
          if (this.randomCharSprites.gf && this.chart?.songId === 'randomizer-mix') {
            const sx = computeParallaxScreenCoord(chars.gf.position[0], this.camX + shakeX, camZ, chars.gf.scroll?.[0] ?? 1, VIRTUAL_WIDTH);
            const sy = computeParallaxScreenCoord(chars.gf.position[1], this.camY + shakeY, camZ, chars.gf.scroll?.[1] ?? 1, VIRTUAL_HEIGHT);
            this.drawRandomSpriteCentered(ctx, this.randomCharSprites.gf, sx, sy - 160 * camZ, 260 * camZ, 320 * camZ);
            return;
          }
          this.drawWorldCharacter(
            ctx,
            this.gfChar,
            chars.gf.position,
            camLeft,
            camTop,
            camZ,
            false,
            chars.gf.scale,
            chars.gf.scroll,
            shakeX,
            shakeY,
            chars.gf.angle,
            null
          );
        },
      });
    }

    // Extra LE SSERAFIM cast members (Yunjin, Chaewon, Eunchae)
    if (this.stage.id === 'sserafim') {
      if (this.yunjinChar.loaded && this.sserafimVisible[0]) {
        queue.push({
          zIndex: 1000,
          draw: () =>
            this.drawWorldCharacter(
              ctx,
              this.yunjinChar,
              [-621, 154],
              camLeft,
              camTop,
              camZ,
              false,
              1,
              [0.97, 0.97],
              shakeX,
              shakeY,
              undefined,
              getSserafimMouth(0, this.yunjinChar)
            ),
        });
      }
      if (this.chaewonChar.loaded && this.sserafimVisible[2]) {
        queue.push({
          zIndex: 1001,
          draw: () =>
            this.drawWorldCharacter(
              ctx,
              this.chaewonChar,
              [687, 98],
              camLeft,
              camTop,
              camZ,
              false,
              1,
              [0.95, 0.95],
              shakeX,
              shakeY,
              undefined,
              getSserafimMouth(2, this.chaewonChar)
            ),
        });
      }
      if (this.eunchaeChar.loaded && this.sserafimVisible[3]) {
        queue.push({
          zIndex: 1002,
          draw: () =>
            this.drawWorldCharacter(
              ctx,
              this.eunchaeChar,
              [770, 675],
              camLeft,
              camTop,
              camZ,
              false,
              1,
              [0.98, 0.98],
              shakeX,
              shakeY,
              undefined,
              getSserafimMouth(3, this.eunchaeChar)
            ),
        });
      }
    }

    const oppRenderSlot = isTutorialSameGf ? chars.gf : chars.dad;
    if ((this.stage.id !== 'sserafim' || this.sserafimVisible[1]) && !(this.stage.id === 'babsBackyard' && this.babsHidden)) {
      const oppRuntime: CharacterRuntime =
        this.stage.id === 'bendyChase' && this.nmDarkMode && this.stage.extraChars?.get('bendyDark')
          ? { ...this.oppChar, loaded: this.stage.extraChars.get('bendyDark')! }
          : this.stage.id === 'sansHall' && this.sansBattleUI && this.stage.extraChars?.get('sansbattle')
            ? { ...this.oppChar, loaded: this.stage.extraChars.get('sansbattle')! }
            : this.oppChar;
      const chaseOppPos: [number, number] =
        this.stage.id === 'bendyChase'
          ? [
              oppRenderSlot.position[0] + (1 - Math.min(1, this.visualHealth / 2)) * 165,
              oppRenderSlot.position[1] + Math.sin(this.songTimeMs * 0.015) * 14,
            ]
          : this.stage.id === 'sansHall' && this.sansBattleUI
            ? [VIRTUAL_WIDTH * 0.5, 420]
            : oppRenderSlot.position;
      queue.push({
        zIndex: this.stage.id === 'sansHall' && this.sansBattleUI ? 220 : oppRenderSlot.zIndex ?? 200,
        draw: () => {
          if (this.randomCharSprites.dad && this.chart?.songId === 'randomizer-mix') {
            const sx = computeParallaxScreenCoord(chaseOppPos[0], this.camX + shakeX, camZ, oppRenderSlot.scroll?.[0] ?? 1, VIRTUAL_WIDTH);
            const sy = computeParallaxScreenCoord(chaseOppPos[1], this.camY + shakeY, camZ, oppRenderSlot.scroll?.[1] ?? 1, VIRTUAL_HEIGHT);
            const beatBob = Math.sin(this.songTimeMs * 0.012) * 10 * camZ;
            this.drawRandomSpriteCentered(ctx, this.randomCharSprites.dad, sx, sy - 190 * camZ + beatBob, 310 * camZ, 380 * camZ);
            return;
          }
          this.drawWorldCharacter(
            ctx,
            oppRuntime,
            chaseOppPos,
            camLeft,
            camTop,
            camZ,
            false,
            oppRenderSlot.scale,
            oppRenderSlot.scroll,
            shakeX,
            shakeY,
            oppRenderSlot.angle,
            getSserafimMouth(1, this.oppChar)
          );
        },
      });
    }

    if (this.stage.id !== 'sserafim' || this.sserafimVisible[4]) {
      const bfRainLoaded = this.stage.extraChars?.get('bfRain');
      const useBfRain =
        Boolean(bfRainLoaded) &&
        this.stage.id === 'cupField' &&
        ((this.chart?.songId || '').toLowerCase() === 'knockout' ||
          this.bfChar.animName === 'attack' ||
          this.bfChar.animName === 'dodge' ||
          this.bfChar.animName === 'hit');
      const bfRuntime: CharacterRuntime =
        this.stage.id === 'bendyChase' && this.nmDarkMode && this.stage.extraChars?.get('bfDark')
          ? { ...this.bfChar, loaded: this.stage.extraChars.get('bfDark')! }
          : this.stage.id === 'sansHall' && this.sansBattleUI && this.stage.extraChars?.get('charabattle')
            ? { ...this.bfChar, loaded: this.stage.extraChars.get('charabattle')! }
            : useBfRain && bfRainLoaded
              ? { ...this.bfChar, loaded: bfRainLoaded }
              : this.bfChar;
      const chaseBfPos: [number, number] =
        this.stage.id === 'bendyChase'
          ? [
              chars.bf.position[0] - (1 - Math.min(1, this.visualHealth / 2)) * 90,
              chars.bf.position[1] + Math.sin(this.songTimeMs * 0.015 + 1.2) * 11,
            ]
          : this.stage.id === 'sansHall' && this.sansBattleUI
            ? [VIRTUAL_WIDTH * 0.5, 760]
            : chars.bf.position;
      queue.push({
        zIndex: this.stage.id === 'sansHall' && this.sansBattleUI ? 310 : chars.bf.zIndex ?? 300,
        draw: () => {
          if (this.randomCharSprites.bf && this.chart?.songId === 'randomizer-mix') {
            const sx = computeParallaxScreenCoord(chaseBfPos[0], this.camX + shakeX, camZ, chars.bf.scroll?.[0] ?? 1, VIRTUAL_WIDTH);
            const sy = computeParallaxScreenCoord(chaseBfPos[1], this.camY + shakeY, camZ, chars.bf.scroll?.[1] ?? 1, VIRTUAL_HEIGHT);
            const beatBob = Math.cos(this.songTimeMs * 0.012) * 10 * camZ;
            this.drawRandomSpriteCentered(ctx, this.randomCharSprites.bf, sx, sy - 175 * camZ + beatBob, 280 * camZ, 340 * camZ);
            return;
          }
          this.drawWorldCharacter(
            ctx,
            bfRuntime,
            chaseBfPos,
            camLeft,
            camTop,
            camZ,
            true,
            chars.bf.scale,
            chars.bf.scroll,
            shakeX,
            shakeY,
            chars.bf.angle,
            getSserafimMouth(4, this.bfChar)
          );
        },
      });
    }

    // Indie Cross Sans Gaster Blasters & Dodge Warning / Action (Blue vs Orange Bones + Cardodge!)
    if (this.stage.id === 'sansHall' || this.sansBlasters.length > 0 || this.sansDodgeWindow?.active || this.sansDodgeAnimMs > 0) {
      const blastersAtlas = this.stage.extraAtlases?.get('blasters');
      if (blastersAtlas && this.sansBlasters.length > 0) {
        const blasterFrames = getFramesByPrefix(blastersAtlas.frames, 'fefe instance 1');
        if (blasterFrames.length > 0) {
          queue.push({
            zIndex: 820,
            draw: () => {
              for (const b of this.sansBlasters) {
                const idx = Math.min(
                  blasterFrames.length - 1,
                  Math.floor((b.elapsedMs / 950) * blasterFrames.length)
                );
                const bx = b.side > 0 ? 1100 : 180;
                ctx.save();
                ctx.translate(bx, b.y);
                ctx.scale(b.side > 0 ? -0.9 : 0.9, 0.9);
                drawSparrowFrame(ctx, blastersAtlas.image, blasterFrames[idx], 0, 0, 1, 1, 'center', blastersAtlas.sheetScale);
                ctx.restore();
              }
            },
          });
        }
      }

      const bonesAtlas = this.stage.extraAtlases?.get('bones');
      const carDodgeAtlas = this.stage.extraAtlases?.get('cardodge');
      if (this.sansDodgeWindow?.active || this.sansDodgeAnimMs > 0) {
        const dKind = this.sansDodgeWindow?.kind || 'sans';
        if (bonesAtlas && (dKind === 'blue' || dKind === 'orange')) {
          const bPrefix =
            dKind === 'blue'
              ? this.sansDodgeWindow && this.sansDodgeWindow.elapsedMs > 280
                ? 'Bones boi instance 1'
                : 'AlarmBlue instance 1'
              : this.sansDodgeWindow && this.sansDodgeWindow.elapsedMs > 280
                ? 'Bones Orange instance 1'
                : 'AlarmOrange instance 1';
          const boneFrames = getFramesByPrefix(bonesAtlas.frames, bPrefix);
          if (boneFrames.length > 0) {
            queue.push({
              zIndex: 865,
              draw: () => {
                const fIdx = Math.floor((performance.now() / 42) % boneFrames.length);
                drawSparrowFrame(
                  ctx,
                  bonesAtlas.image,
                  boneFrames[fIdx],
                  VIRTUAL_WIDTH * 0.5,
                  VIRTUAL_HEIGHT * 0.48,
                  0.85,
                  0.85,
                  'center',
                  bonesAtlas.sheetScale
                );
              },
            });
          }
        } else if (carDodgeAtlas) {
          const prefix = this.sansDodgeAnimMs > 0 ? 'Dodge instance 1' : 'Alarm instance 1';
          const cdFrames = getFramesByPrefix(carDodgeAtlas.frames, prefix);
          if (cdFrames.length > 0) {
            queue.push({
              zIndex: 860,
              draw: () => {
                const fIdx = Math.floor((performance.now() / 42) % cdFrames.length);
                drawSparrowFrame(
                  ctx,
                  carDodgeAtlas.image,
                  cdFrames[fIdx],
                  VIRTUAL_WIDTH * 0.5,
                  VIRTUAL_HEIGHT * 0.44,
                  0.85,
                  0.85,
                  'center',
                  carDodgeAtlas.sheetScale
                );
              },
            });
          }
        }
      }
    }

    // Weekend 1 2hot Flying Spraycan
    if (this.spraycan.active) {
      queue.push({
        zIndex: 750,
        draw: () => {
          const sx = (this.spraycan.x - camLeft) * camZ;
          const sy = (this.spraycan.y - camTop) * camZ;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(camZ, camZ);
          ctx.rotate(this.spraycan.rot);
          if (this.spraycan.state === 'flying') {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#090710';
            ctx.lineWidth = 4;
            ctx.fillRect(-16, -28, 32, 56);
            ctx.strokeRect(-16, -28, 32, 56);
            ctx.fillStyle = '#ff2a6d';
            ctx.fillRect(-10, -36, 20, 8);
          } else {
            const p = Math.min(1, this.spraycan.elapsedMs / 500);
            ctx.globalAlpha = 1 - p;
            ctx.fillStyle = this.spraycan.state === 'shot' ? '#38bdf8' : '#ff3b30';
            ctx.beginPath();
            ctx.arc(0, 0, 32 + p * 80, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        },
      });
    }

    queue.sort((a, b) => a.zIndex - b.zIndex);
    for (const item of queue) item.draw();

    if (this.gfDemonFlashMs > 0) {
      ctx.fillStyle = 'rgba(180, 16, 48, 0.28)';
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    }

    if (this.sserafimFlashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.sserafimFlashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    }

    if (this.lightningFlashAlpha > 0.01) {
      ctx.fillStyle = `rgba(235, 244, 255, ${this.lightningFlashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    }

    if (this.soniFade && !this.soniFade.applyToHud && this.soniFade.color !== 'transparent') {
      const p = Math.max(0, Math.min(1, this.soniFade.elapsedMs / Math.max(1, this.soniFade.durationMs)));
      const a = this.soniFade.fadeIn ? 1 - p : p;
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = this.soniFade.color;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
        ctx.restore();
      }
    }
    if (this.soniFlash && !this.soniFlash.applyToHud && this.soniFlash.color !== 'transparent') {
      const p = Math.max(0, Math.min(1, this.soniFlash.elapsedMs / Math.max(1, this.soniFlash.durationMs)));
      const a = 1 - p;
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = this.soniFlash.color;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
        ctx.restore();
      }
    }
  }

  private drawRandomSpriteCentered(
    ctx: CanvasRenderingContext2D,
    res: RandomSpriteResource,
    cx: number,
    cy: number,
    maxW: number,
    maxH: number
  ): void {
    if (res.kind === 'image' && res.image && res.image.width > 0) {
      const sc = Math.min(maxW / res.image.width, maxH / res.image.height);
      const dw = res.image.width * sc;
      const dh = res.image.height * sc;
      ctx.drawImage(res.image, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
      return;
    }
    if (res.kind === 'sparrow' && res.sparrow && res.sparrow.frames.length > 0) {
      const frames = res.sparrow.frames;
      const idx = Math.floor((Math.max(0, this.songTimeMs) / 48) % frames.length);
      const fr = frames[idx];
      const fw = Math.max(1, (fr.frameWidth || fr.width) * res.sparrow.sheetScale);
      const fh = Math.max(1, (fr.frameHeight || fr.height) * res.sparrow.sheetScale);
      const sc = Math.min(maxW / fw, maxH / fh);
      drawSparrowFrame(ctx, res.sparrow.image, fr, cx, cy, sc, sc, 'center', res.sparrow.sheetScale);
      return;
    }
    if (res.kind === 'animate' && res.animate) {
      const clip = [...res.animate.clips.values()][0];
      const fIdx = clip
        ? clip.startFrame + (Math.floor(Math.max(0, this.songTimeMs) / 42) % Math.max(1, clip.duration))
        : 0;
      const bw = Math.max(1, res.animate.bounds.width);
      const bh = Math.max(1, res.animate.bounds.height);
      const sc = Math.min(maxW / bw, maxH / bh);
      const ax = (res.animate.bounds.minX + res.animate.bounds.maxX) * 0.5;
      const ay = (res.animate.bounds.minY + res.animate.bounds.maxY) * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-ax, -ay);
      drawAnimateAtlasFrame(ctx, res.animate, fIdx);
      ctx.restore();
    }
  }

  private drawWorldCharacter(
    ctx: CanvasRenderingContext2D,
    runtime: CharacterRuntime,
    pos: [number, number],
    camLeft: number,
    camTop: number,
    camZ: number,
    isPlayerSlot: boolean,
    stageCharScale?: number,
    stageCharScroll?: [number, number],
    shakeX = 0,
    shakeY = 0,
    angleDeg?: number,
    mouthOverlay?: AnimateMouthOverlay | null
  ): void {
    const loaded = runtime.loaded;
    if (!loaded) return;

    const animDef =
      loaded.config.animations.find((a) => a.name === runtime.animName) ||
      loaded.config.animations.find((a) => a.name === 'idle') ||
      loaded.config.animations.find((a) => a.name === 'danceLeft') ||
      loaded.config.animations[0];

    const scrollX = stageCharScroll?.[0] ?? 1;
    const scrollY = stageCharScroll?.[1] ?? 1;
    const screenX = computeParallaxScreenCoord(pos[0], this.camX + shakeX, camZ, scrollX, VIRTUAL_WIDTH);
    const screenY = computeParallaxScreenCoord(pos[1], this.camY + shakeY, camZ, scrollY, VIRTUAL_HEIGHT);

    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.scale(camZ, camZ);
    if (loaded.config.isPixel) {
      ctx.imageSmoothingEnabled = false;
    }

    const globalOffX = loaded.config.offsets?.[0] ?? 0;
    const globalOffY = loaded.config.offsets?.[1] ?? 0;
    ctx.translate(globalOffX, globalOffY);
    if (angleDeg) {
      ctx.translate(0, -90);
      ctx.rotate((angleDeg * Math.PI) / 180);
      ctx.translate(0, 90);
    }

    const charScale = (loaded.config.scale ?? 1) * (stageCharScale ?? 1);
    const flip = shouldFlipCharacter(isPlayerSlot, loaded.config.flipX) ? -1 : 1;

    if (loaded.id === 'bf-yourmix') {
      const now = performance.now();
      ctx.translate(Math.sin(now * 0.085) * 4.5, Math.cos(now * 0.11) * 2.5);
    }

    if (loaded.type === 'image' && loaded.staticImage) {
      const img = loaded.staticImage;
      const hoverY = Math.sin(this.songTimeMs * 0.0045) * 14;
      const singPulse = runtime.holdTimerMs > 0 ? 1.07 : 1.0;
      const w = img.width * charScale * singPulse;
      const h = img.height * charScale * singPulse;
      ctx.translate(0, hoverY);
      ctx.scale(flip, 1);
      ctx.drawImage(img, -w * 0.5, -h, w, h);
    } else if (loaded.type === 'animateatlas' && loaded.animateAtlas) {
      const atlas = loaded.animateAtlas;
      const prefix = animDef?.prefix || 'Idle';
      const clip = atlas.clips.get(prefix) || [...atlas.clips.values()][0];
      if (clip) {
        const fps = animDef?.frameRate || atlas.frameRate || 24;
        const rawFrame = Math.floor((runtime.animElapsedMs / 1000) * fps);
        let localIdx = rawFrame;
        if (animDef?.frameIndices && animDef.frameIndices.length > 0) {
          const i = animDef.looped
            ? rawFrame % animDef.frameIndices.length
            : Math.min(rawFrame, animDef.frameIndices.length - 1);
          localIdx = animDef.frameIndices[i];
        } else {
          localIdx = animDef?.looped
            ? rawFrame % Math.max(1, clip.duration)
            : Math.min(rawFrame, Math.max(0, clip.duration - 1));
        }

        const anchorX = (atlas.bounds.minX + atlas.bounds.maxX) * 0.5;
        const anchorY = atlas.bounds.maxY;
        const ox = animDef?.offsets?.[0] ?? 0;
        const oy = animDef?.offsets?.[1] ?? 0;

        ctx.translate(-ox * flip, -oy);
        ctx.scale(flip * charScale, charScale);
        ctx.translate(-anchorX, -anchorY);
        drawAnimateAtlasFrame(ctx, atlas, clip.startFrame + localIdx, mouthOverlay);
      }
    } else if (loaded.type === 'sparrow' && loaded.sparrowAtlas) {
      let slice = loaded.sparrowAtlas;
      if (animDef?.assetPath && slice.extraAtlases?.has(animDef.assetPath)) {
        slice = slice.extraAtlases.get(animDef.assetPath)!;
      }
      const prefix = animDef?.prefix || '';
      const frames = getFramesByPrefix(slice.frames, prefix, animDef?.frameIndices);
      if (frames.length > 0) {
        const fps = animDef?.frameRate || 24;
        const rawFrame = Math.floor((runtime.animElapsedMs / 1000) * fps);
        const idx = animDef?.looped
          ? rawFrame % frames.length
          : Math.min(rawFrame, frames.length - 1);
        const frame = frames[idx];
        const ox = animDef?.offsets?.[0] ?? 0;
        const oy = animDef?.offsets?.[1] ?? 0;

        let baseFrameSize: { w: number; h: number } | undefined;
        if (loaded.config.isPsych) {
          const idleAnim =
            loaded.config.animations.find((a) => a.name === 'idle') ||
            loaded.config.animations.find((a) => a.name === 'danceLeft') ||
            loaded.config.animations[0];
          if (idleAnim) {
            const idleFrames = getFramesByPrefix(loaded.sparrowAtlas.frames, idleAnim.prefix);
            const f0 = idleFrames[0];
            if (f0) {
              baseFrameSize = {
                w: (f0.frameWidth || f0.width) * loaded.sparrowAtlas.sheetScale,
                h: (f0.frameHeight || f0.height) * loaded.sparrowAtlas.sheetScale,
              };
            }
          }
        }

        ctx.translate(-ox, -oy);

        if (shouldDrawShaggySoloLegs(loaded.id, runtime.animName)) {
          const legFrames = getFramesByPrefix(slice.frames, 'solo_legs');
          if (legFrames.length > 0) {
            drawSparrowFrame(
              ctx,
              slice.image,
              legFrames[0],
              0,
              0,
              flip * charScale,
              charScale,
              'bottom-center',
              slice.sheetScale
            );
            ctx.translate(0, -195 + Math.sin(this.songTimeMs * 0.004) * 14);
          }
        }

        drawSparrowFrame(
          ctx,
          slice.image,
          frame,
          0,
          0,
          flip * charScale,
          charScale,
          'bottom-center',
          slice.sheetScale,
          baseFrameSize
        );
      }
    }

    ctx.restore();
  }

  private drawDiamondSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    mode: 'static' | 'press' | 'confirm' | 'note'
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    const half = size * 0.5;
    if (mode === 'static') {
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 4;
      ctx.fillRect(-half, -half, size, size);
      ctx.strokeRect(-half, -half, size, size);
    } else if (mode === 'press') {
      ctx.strokeStyle = '#fde047';
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.lineWidth = 4;
      ctx.fillRect(-half * 0.9, -half * 0.9, size * 0.9, size * 0.9);
      ctx.strokeRect(-half * 0.9, -half * 0.9, size * 0.9, size * 0.9);
    } else if (mode === 'confirm') {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.fillRect(-half * 1.12, -half * 1.12, size * 1.12, size * 1.12);
      ctx.strokeRect(-half * 1.12, -half * 1.12, size * 1.12, size * 1.12);
    } else {
      const grad = ctx.createLinearGradient(-half, -half, half, half);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#f59e0b');
      grad.addColorStop(1, '#d97706');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#1e1b4b';
      ctx.lineWidth = 4;
      ctx.fillRect(-half, -half, size, size);
      ctx.strokeRect(-half, -half, size, size);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(-half * 0.45, -half * 0.45, size * 0.45, size * 0.45);
    }
    ctx.restore();
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5);
    ctx.scale(this.hudZoom, this.hudZoom);
    ctx.translate(-VIRTUAL_WIDTH * 0.5, -VIRTUAL_HEIGHT * 0.5);

    const receptorY = this.getReceptorY();
    const notesAtlas = this.assets.notesAtlas;
    const ekAtlas = this.assets.ekNotesAtlas;
    const effectiveTimeMs = this.songTimeMs - this.settings.audioOffsetMs;
    const metrics = getStrumlineMetrics(this.activeKeyCount, VIRTUAL_WIDTH, this.settings.middlescroll);
    const noteScale = metrics.noteScale;
    const dirs = buildMultiKeyDirections(this.activeKeyCount);
    const laneSpecs = getKeyLaneSpecs(this.activeKeyCount, this.settings.keybindPreset);
    const diamondSize = 74 * noteScale;
    const useEkSkin = this.activeKeyCount !== 4 && Boolean(ekAtlas);

    const resolveEkHeadFrames = (colorName: string) => {
      if (!ekAtlas) return [];
      let f = getFramesByPrefix(ekAtlas.frames, `${colorName}0`);
      if (f.length === 0 && colorName === 'purple') f = getFramesByPrefix(ekAtlas.frames, 'pruiple0');
      if (f.length === 0 && colorName === 'blue') f = getFramesByPrefix(ekAtlas.frames, 'blueee0');
      if (f.length === 0 && colorName === 'green') f = getFramesByPrefix(ekAtlas.frames, 'greennn0');
      if (f.length === 0 && colorName === 'red') f = getFramesByPrefix(ekAtlas.frames, 'reddd0');
      return f;
    };

    const resolveEkStaticPrefix = (dir: NoteDirection, isCenter: boolean) => {
      if (isCenter) return 'arrowSPACE';
      if (dir === 0) return 'arrowLEFT';
      if (dir === 1) return 'arrowDOWN';
      if (dir === 2) return 'arrowUP';
      return 'arrowRIGHT';
    };

    // 0. SoniBuild36 Your Mix hyper-dense 21..5,484,094,245-key continuum (up to 128 real lanes per side!)
    const isHyperYourMix = Boolean(this.chart?.yourMixMode && this.activeKeyCount > 20);
    if (this.chart?.yourMixMode) {
      const hyperColors = ['#c24b99', '#00ffff', '#12fa05', '#f9393f', '#facc15', '#ff2a4d', '#a855f7'];
      const renderMicroKeyRail = (baseX: number, timers: number[], isPlayerRail: boolean) => {
        const railSpan = Math.max(220, (this.activeKeyCount - 1) * metrics.spacing);
        const padX = isHyperYourMix ? 14 : 21;
        const railW = railSpan + padX * 2;
        const startX = baseX - padX;
        const boxTop = receptorY - (isHyperYourMix ? 32 : 19);
        const boxH = isHyperYourMix ? 64 : 38;

        ctx.save();
        ctx.fillStyle = isHyperYourMix ? 'rgba(14, 2, 8, 0.86)' : 'rgba(18, 2, 8, 0.72)';
        ctx.fillRect(startX - 4, boxTop, railW + 8, boxH);
        ctx.strokeStyle = isHyperYourMix ? 'rgba(239, 68, 68, 0.85)' : 'rgba(220, 38, 38, 0.55)';
        ctx.lineWidth = isHyperYourMix ? 2 : 1.5;
        ctx.strokeRect(startX - 4, boxTop, railW + 8, boxH);

        if (isHyperYourMix) {
          // Staggered sub-pixel micro-key matrix rows behind active lanes conveying multi-billion key density
          const microCols = Math.min(260, Math.max(120, Math.floor(railW / 2)));
          const microStep = railW / microCols;
          const tierOffsets = [-22, -13, 13, 22];
          for (let rowIdx = 0; rowIdx < tierOffsets.length; rowIdx++) {
            const ty = receptorY + tierOffsets[rowIdx];
            for (let m = 0; m < microCols; m++) {
              const mapped = Math.min(this.activeKeyCount - 1, Math.floor((m / microCols) * this.activeKeyCount));
              const hot = timers[mapped] > 0 || (isPlayerRail && this.heldDirs[mapped]);
              ctx.fillStyle = hot
                ? '#ffffff'
                : m % 2 === rowIdx % 2
                  ? 'rgba(248, 113, 113, 0.34)'
                  : 'rgba(127, 29, 29, 0.45)';
              ctx.fillRect(startX + m * microStep, ty - 2, Math.max(1, microStep * 0.55), 4);
            }
          }

          // Draw all 21..128 genuine engine lanes evenly across the hyper-array
          const bladeW = Math.max(1.8, Math.min(8, metrics.spacing * 0.74));
          for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
            const mod = this.getModchartOffset(laneIdx, isPlayerRail, effectiveTimeMs);
            const lx = baseX + laneIdx * metrics.spacing + mod.dx;
            const ly = receptorY + mod.dy;
            const active = timers[laneIdx] > 0 || (isPlayerRail && this.heldDirs[laneIdx]);
            const laneCol = hyperColors[laneIdx % hyperColors.length];
            if (active) {
              ctx.fillStyle = 'rgba(255, 42, 77, 0.36)';
              ctx.fillRect(lx - bladeW * 0.9, ly - 32, bladeW * 1.8, 64);
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(lx - bladeW * 0.5, ly - 15, bladeW, 30);
            } else {
              ctx.fillStyle = laneCol;
              ctx.globalAlpha = 0.78;
              ctx.fillRect(lx - bladeW * 0.5, ly - 9, bladeW, 18);
              ctx.globalAlpha = 1;
            }
          }
        } else {
          const barCount = 88;
          const stepW = railW / barCount;
          for (let b = 0; b < barCount; b++) {
            const mappedLane = Math.min(this.activeKeyCount - 1, Math.floor((b / barCount) * this.activeKeyCount));
            const active = timers[mappedLane] > 0 || (isPlayerRail && this.heldDirs[mappedLane]);
            ctx.fillStyle = active ? '#ff2a4d' : b % 2 === 0 ? 'rgba(239, 68, 68, 0.32)' : 'rgba(127, 29, 29, 0.42)';
            ctx.fillRect(startX + b * stepW, receptorY - (active ? 16 : 11), Math.max(1.4, stepW * 0.62), active ? 32 : 22);
          }
        }

        ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = '#fca5a5';
        ctx.textAlign = 'center';
        ctx.fillText(
          `${this.chart?.displayKeysCount || '5,484,094,245'} KEYS (${this.activeKeyCount} LANES)`,
          startX + railW * 0.5,
          this.settings.downscroll ? receptorY + (isHyperYourMix ? 44 : 32) : receptorY - (isHyperYourMix ? 38 : 25)
        );
        ctx.restore();
      };

      if (!this.settings.middlescroll) {
        renderMicroKeyRail(this.getOpponentLaneCenterX(0), this.oppConfirmTimers, false);
      }
      renderMicroKeyRail(this.getPlayerLaneCenterX(0), this.playerConfirmTimers, true);
    }

    // 1. Draw Receptors (Opponent + Player) for 1K .. 20K (skipped on >20K Your Mix hyper-continuum)
    if (notesAtlas && !isHyperYourMix) {
      if (!this.settings.middlescroll) {
        for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
          const dir = dirs[laneIdx] ?? ((laneIdx % 4) as NoteDirection);
          const spec = laneSpecs[laneIdx];
          const isDiamond = Boolean(spec?.isCenterDiamond);
          const ekColor = spec?.ekColorName || 'purple';
          const hue = spec?.hueRotateDeg || 0;
          const mod = this.getModchartOffset(laneIdx, false, effectiveTimeMs);
          const x = this.getOpponentLaneCenterX(laneIdx) + mod.dx;
          const y = receptorY + mod.dy;
          const timer = this.oppConfirmTimers[laneIdx];

          if (useEkSkin && ekAtlas) {
            const prefix = timer > 0 ? `${ekColor} confirm` : resolveEkStaticPrefix(dir, isDiamond);
            const frames = getFramesByPrefix(ekAtlas.frames, prefix);
            const frame = frames[Math.min(frames.length - 1, Math.floor((160 - timer) / 35))] || frames[0];
            if (frame) {
              ctx.save();
              ctx.globalAlpha = 0.85;
              if (hue && timer > 0) ctx.filter = `hue-rotate(${hue}deg)`;
              drawSparrowFrame(ctx, ekAtlas.image, frame, x, y, noteScale, noteScale, 'center', ekAtlas.sheetScale);
              ctx.restore();
              continue;
            }
          }

          if (isDiamond) {
            ctx.save();
            ctx.globalAlpha = 0.85;
            this.drawDiamondSprite(ctx, x, y, diamondSize, timer > 0 ? 'confirm' : 'static');
            ctx.restore();
            continue;
          }

          const prefix = timer > 0 ? STRUM_CONFIRM_PREFIXES[dir] : STRUM_STATIC_PREFIXES[dir];
          const frames = getFramesByPrefix(notesAtlas.frames, prefix);
          const frame = frames[Math.min(frames.length - 1, Math.floor((160 - timer) / 35))] || frames[0];
          if (frame) {
            ctx.save();
            ctx.globalAlpha = 0.85;
            if (this.soniBlueReceptorsMs > 0) ctx.filter = 'hue-rotate(195deg) saturate(2.4)';
            else if (hue && timer > 0) ctx.filter = `hue-rotate(${hue}deg)`;
            drawSparrowFrame(ctx, notesAtlas.image, frame, x, y, noteScale, noteScale, 'center');
            ctx.restore();
          }
        }
      }

      for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
        const dir = dirs[laneIdx] ?? ((laneIdx % 4) as NoteDirection);
        const spec = laneSpecs[laneIdx];
        const isDiamond = Boolean(spec?.isCenterDiamond);
        const ekColor = spec?.ekColorName || 'purple';
        const hue = spec?.hueRotateDeg || 0;
        const mod = this.getModchartOffset(laneIdx, true, effectiveTimeMs);
        const x = this.getPlayerLaneCenterX(laneIdx) + mod.dx;
        const y = receptorY + mod.dy;
        const confirmTimer = this.playerConfirmTimers[laneIdx];
        const held = Boolean(this.heldDirs[laneIdx]);

        if (useEkSkin && ekAtlas) {
          const prefix =
            confirmTimer > 0
              ? `${ekColor} confirm`
              : held
                ? `${ekColor} press`
                : resolveEkStaticPrefix(dir, isDiamond);
          const frames = getFramesByPrefix(ekAtlas.frames, prefix);
          const frame = frames[0];
          if (frame) {
            ctx.save();
            if (this.soniBlueReceptorsMs > 0) ctx.filter = 'hue-rotate(195deg) saturate(2.4)';
            else if (hue && (confirmTimer > 0 || held)) ctx.filter = `hue-rotate(${hue}deg)`;
            drawSparrowFrame(ctx, ekAtlas.image, frame, x, y, noteScale, noteScale, 'center', ekAtlas.sheetScale);
            ctx.restore();
            continue;
          }
        }

        if (isDiamond) {
          this.drawDiamondSprite(
            ctx,
            x,
            y,
            diamondSize,
            confirmTimer > 0 ? 'confirm' : held ? 'press' : 'static'
          );
          continue;
        }

        const prefix =
          confirmTimer > 0
            ? STRUM_CONFIRM_PREFIXES[dir]
            : held
              ? STRUM_PRESS_PREFIXES[dir]
              : STRUM_STATIC_PREFIXES[dir];
        const frames = getFramesByPrefix(notesAtlas.frames, prefix);
        const frame = frames[0];
        if (frame) {
          ctx.save();
          if (this.soniBlueReceptorsMs > 0) ctx.filter = 'hue-rotate(195deg) saturate(2.4)';
          else if (hue && (confirmTimer > 0 || held)) ctx.filter = `hue-rotate(${hue}deg)`;
          drawSparrowFrame(ctx, notesAtlas.image, frame, x, y, noteScale, noteScale, 'center');
          ctx.restore();
        }
      }
    }

    // 2. Draw Incoming Notes + Sustain Trails (per-strumline ScrollSpeed support)
    const speedOverride = this.settings.scrollSpeedOverride;
    const playerSpeed = speedOverride > 0 ? speedOverride : this.playerScrollSpeed;
    const oppSpeed = speedOverride > 0 ? speedOverride : this.opponentScrollSpeed;
    const scrollSign = this.settings.downscroll ? -1 : 1;

    if (notesAtlas) {
      const nowPerf = performance.now();
      for (let i = 0; i < this.notes.length; i++) {
        const note = this.notes[i];
        if (note.sustainCompleted) continue;
        if (note.hit && note.sustainLengthMs <= 0) continue;
        if (this.settings.middlescroll && !note.isPlayer) continue;

        const pxPerMs = 0.45 * (note.isPlayer ? playerSpeed : oppSpeed);
        // Hyper-speed notes (999999x) travel faster than light across screen -> completely invisible
        if (pxPerMs >= 1000) continue;

        const localLane = Math.max(
          0,
          Math.min(this.activeKeyCount - 1, note.isPlayer ? note.lane : note.lane - this.activeKeyCount)
        );
        const spec = laneSpecs[localLane];
        const isDiamond = Boolean(spec?.isCenterDiamond);
        const ekColor = spec?.ekColorName || 'purple';
        const hue = spec?.hueRotateDeg || 0;
        const mod = this.getModchartOffset(localLane, note.isPlayer, effectiveTimeMs);
        const baseReceptorY = receptorY + mod.dy;

        const timeDiff = note.timeMs - effectiveTimeMs;
        const headY = baseReceptorY + timeDiff * pxPerMs * scrollSign;
        const tailDiff = note.timeMs + note.sustainLengthMs - effectiveTimeMs;
        const tailY = baseReceptorY + tailDiff * pxPerMs * scrollSign;

        const minY = Math.min(headY, tailY);
        const maxY = Math.max(headY, tailY);
        if (maxY < -140 || minY > VIRTUAL_HEIGHT + 140) continue;

        const laneX =
          (note.isPlayer
            ? this.getPlayerLaneCenterX(localLane)
            : this.getOpponentLaneCenterX(localLane)) + mod.dx;

        // Draw Sustain Tail
        if (note.sustainLengthMs > 0) {
          const startY = note.holding ? baseReceptorY : headY;
          const spanPx = Math.abs(tailY - startY);
          const pieceSource =
            useEkSkin && ekAtlas ? ekAtlas : notesAtlas;
          const pieceFrames =
            useEkSkin && ekAtlas
              ? getFramesByPrefix(ekAtlas.frames, `${ekColor} hold piece`)
              : getFramesByPrefix(notesAtlas.frames, HOLD_PIECE_PREFIXES[note.direction]);
          const endFrames =
            useEkSkin && ekAtlas
              ? getFramesByPrefix(ekAtlas.frames, `${ekColor} hold end`)
              : getFramesByPrefix(notesAtlas.frames, HOLD_END_PREFIXES[note.direction]);
          if (pieceFrames[0] && spanPx > 6) {
            const pf = pieceFrames[0];
            const pieceW = pf.width * noteScale * pieceSource.sheetScale;
            const endH = endFrames[0] ? endFrames[0].height * noteScale * pieceSource.sheetScale : 28;
            const bodyLen = Math.max(0, spanPx - endH * 0.5);

            ctx.save();
            ctx.globalAlpha = note.missed ? 0.35 : note.isPlayer ? 0.72 : 0.62;
            if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
            const drawTop = this.settings.downscroll ? startY - bodyLen : startY;
            if (bodyLen > 1) {
              ctx.drawImage(
                pieceSource.image,
                pf.x,
                pf.y,
                pf.width,
                pf.height,
                laneX - pieceW * 0.5,
                drawTop,
                pieceW,
                bodyLen
              );
            }
            if (endFrames[0]) {
              const ef = endFrames[0];
              const ew = ef.width * noteScale * pieceSource.sheetScale;
              const eh = ef.height * noteScale * pieceSource.sheetScale;
              if (this.settings.downscroll) {
                ctx.save();
                ctx.translate(laneX, tailY + eh * 0.5);
                ctx.scale(1, -1);
                ctx.drawImage(pieceSource.image, ef.x, ef.y, ef.width, ef.height, -ew * 0.5, -eh * 0.5, ew, eh);
                ctx.restore();
              } else {
                ctx.drawImage(
                  pieceSource.image,
                  ef.x,
                  ef.y,
                  ef.width,
                  ef.height,
                  laneX - ew * 0.5,
                  tailY - eh * 0.5,
                  ew,
                  eh
                );
              }
            }
            ctx.restore();
          } else if (isDiamond && spanPx > 6) {
            ctx.save();
            ctx.globalAlpha = note.missed ? 0.35 : 0.72;
            ctx.fillStyle = '#f59e0b';
            const top = Math.min(startY, tailY);
            ctx.fillRect(laneX - 10 * noteScale, top, 20 * noteScale, spanPx);
            ctx.restore();
          }
        }

        // Draw Note Head (Your Mix red-tinted shaking random sprites, Randomizer override, EK, & Mechanics)
        if (!note.hit) {
          ctx.save();
          ctx.globalAlpha = note.missed ? 0.35 : note.isPlayer ? 1 : 0.88;
          if (this.chart?.yourMixMode && this.yourMixRedNotes.length > 0) {
            const hash = Math.abs(Math.round(note.timeMs * 0.13) + note.lane * 31 + i * 7);
            const redSprite = this.yourMixRedNotes[hash % this.yourMixRedNotes.length];
            const shakeDx = Math.sin(nowPerf * 0.095 + hash) * 5.2;
            const shakeDy = Math.cos(nowPerf * 0.115 + hash * 1.3) * 5.2;
            const sz = 108 * noteScale;
            ctx.drawImage(redSprite, laneX + shakeDx - sz * 0.5, headY + shakeDy - sz * 0.5, sz, sz);
          } else if (this.randomNoteSprite && this.chart?.songId === 'randomizer-mix') {
            const box = 112 * noteScale;
            if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
            this.drawRandomSpriteCentered(ctx, this.randomNoteSprite, laneX, headY, box, box);
            ctx.filter = 'none';
            ctx.strokeStyle = spec?.color || '#ffffff';
            ctx.lineWidth = Math.max(1.5, 3 * noteScale);
            ctx.beginPath();
            ctx.arc(laneX, headY, 44 * noteScale, 0, Math.PI * 2);
            ctx.stroke();
          } else if (useEkSkin && ekAtlas) {
            const ekFrames = resolveEkHeadFrames(ekColor);
            const enf = ekFrames[0];
            if (enf) {
              if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
              drawSparrowFrame(ctx, ekAtlas.image, enf, laneX, headY, noteScale, noteScale, 'center', ekAtlas.sheetScale);
            } else {
              this.drawDiamondSprite(ctx, laneX, headY, diamondSize, 'note');
            }
          } else if (isDiamond) {
            this.drawDiamondSprite(ctx, laneX, headY, diamondSize, 'note');
          } else {
            const noteFrames = getFramesByPrefix(notesAtlas.frames, NOTE_PREFIXES[note.direction]);
            const nf = noteFrames[0];
            if (nf) {
              if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
              drawSparrowFrame(ctx, notesAtlas.image, nf, laneX, headY, noteScale, noteScale, 'center');
            }
          }

          if (note.kind === 'hurt' || note.kind === 'mine') {
            ctx.strokeStyle = '#ff2a6d';
            ctx.fillStyle = 'rgba(18, 4, 10, 0.82)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(laneX, headY, 34 * noteScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (note.kind === 'blue_bone') {
            ctx.strokeStyle = '#38bdf8';
            ctx.fillStyle = 'rgba(8, 35, 68, 0.85)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(laneX, headY, 34 * noteScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (note.kind === 'orange_bone') {
            ctx.strokeStyle = '#fb923c';
            ctx.fillStyle = 'rgba(70, 25, 5, 0.72)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(laneX, headY, 36 * noteScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (note.kind === 'ink') {
            ctx.fillStyle = '#09090b';
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(laneX, headY, 36 * noteScale, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (note.kind === 'parry' || note.kind === 'heal') {
            ctx.strokeStyle = note.kind === 'parry' ? '#f472b6' : '#28d07d';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(laneX, headY, 38 * noteScale, 0, Math.PI * 2);
            ctx.stroke();
          } else if (note.kind === 'hey' || note.kind === 'dodge') {
            ctx.strokeStyle = note.kind === 'dodge' ? '#eab308' : '#f9cf51';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(laneX, headY, 38 * noteScale, 0, Math.PI * 2);
            ctx.stroke();
          } else if (note.kind === 'weekend-1-firegun' || note.kind === 'spraycan') {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(laneX, headY, 38 * noteScale, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Draw Hold Cover while holding sustain
        if (note.holding && note.isPlayer) {
          const hcInfo = HOLD_COVER_NAMES[note.direction];
          const hcAtlas = this.assets.holdCovers[note.direction];
          if (hcAtlas) {
            const hcFrames = getFramesByPrefix(hcAtlas.frames, hcInfo.prefix);
            if (hcFrames.length > 0) {
              const fi = Math.floor((effectiveTimeMs / 40) % hcFrames.length);
              drawSparrowFrame(ctx, hcAtlas.image, hcFrames[fi], laneX, baseReceptorY, noteScale * 1.06, noteScale * 1.06, 'center');
            }
          }
        }
      }
    }

    // 3. Draw Note Splashes
    if (this.assets.splashesAtlas) {
      const sa = this.assets.splashesAtlas;
      const splashScale = noteScale * 1.2;
      for (const s of this.splashPool) {
        if (!s.active) continue;
        const frames = getFramesByPrefix(sa.frames, SPLASH_PREFIXES[s.dir]);
        if (frames.length === 0) continue;
        const idx = Math.min(frames.length - 1, Math.floor((s.elapsedMs / 280) * frames.length));
        ctx.save();
        ctx.globalAlpha = 0.85;
        drawSparrowFrame(ctx, sa.image, frames[idx], s.x, s.y, splashScale, splashScale, 'center');
        ctx.restore();
      }
    }

    // 4. Draw Judgement & Combo Popups
    for (const p of this.popupPool) {
      if (!p.active) continue;
      const alpha = p.elapsedMs > 550 ? Math.max(0, 1 - (p.elapsedMs - 550) / 300) : 1;
      const img =
        p.rating === 'sick'
          ? this.assets.judgementImgs.sick
          : p.rating === 'good'
            ? this.assets.judgementImgs.good
            : p.rating === 'bad'
              ? this.assets.judgementImgs.bad
              : this.assets.judgementImgs.shit;

      ctx.save();
      ctx.globalAlpha = alpha;
      if (img) {
        const w = img.width * 0.62;
        const h = img.height * 0.62;
        ctx.drawImage(img, p.x - w * 0.5, p.y - h * 0.5, w, h);
      }
      if (p.combo >= 3) {
        const digits = String(p.combo).padStart(3, '0').split('');
        let dx = p.x - (digits.length * 36) * 0.5;
        const dy = p.y + 52;
        for (const ch of digits) {
          const dImg = this.assets.numImgs[Number(ch)];
          if (dImg) {
            const dw = dImg.width * 0.44;
            const dh = dImg.height * 0.44;
            ctx.drawImage(dImg, dx, dy, dw, dh);
            dx += dw - 4;
          }
        }
      }
      ctx.restore();
    }

    // 5. Indie Cross Ink Overlay Splatter
    if (this.inkOverlayAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.inkOverlayAlpha;
      ctx.fillStyle = '#070709';
      const spots = [
        [280, 180, 130],
        [980, 210, 150],
        [640, 360, 185],
        [430, 520, 120],
        [870, 500, 140],
      ];
      for (const [sx, sy, sr] of spots) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. Pulsing BOTPLAY Sprite Banner (uses real /fnf/botplay.png sprite!)
    if (this.settings.botplay) {
      const botAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(performance.now() * 0.005));
      const botY = this.settings.downscroll ? VIRTUAL_HEIGHT - 220 : 210;
      ctx.save();
      ctx.globalAlpha = botAlpha;
      const botImg = this.assets.botplayImg;
      if (botImg && botImg.width > 0) {
        const w = Math.min(260, botImg.width);
        const h = w * (botImg.height / botImg.width);
        ctx.drawImage(botImg, (VIRTUAL_WIDTH - w) * 0.5, botY - h * 0.5, w, h);
      } else {
        ctx.font = '900 32px Impact, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#090710';
        ctx.strokeText('BOTPLAY', VIRTUAL_WIDTH * 0.5, botY);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('BOTPLAY', VIRTUAL_WIDTH * 0.5, botY);
      }
      ctx.restore();
    }

    // 7. Draw Health Bar + Bopping Icons
    this.renderHealthBar(ctx);

    // 8. Cuphead Card Gauge Bottom-Right (ONLY active on Cuphead songs or Randomizer cup_attacks)
    if (this.isCupheadEnabled()) {
      const cardAtlas = this.stage?.extraAtlases?.get('cupCards');
      const cardEmpty = this.stage?.extraImages?.get('cardEmpty');
      const cardFull = this.stage?.extraImages?.get('cardFull');
      const gx = VIRTUAL_WIDTH - 96;
      const gy = VIRTUAL_HEIGHT - 86;

      if (cardEmpty && cardFull) {
        const w = 104;
        const h = Math.round((cardEmpty.height / Math.max(1, cardEmpty.width)) * w);
        const bx = gx - w * 0.5;
        const by = gy - h * 0.5;
        ctx.save();
        ctx.drawImage(cardEmpty, bx, by, w, h);
        const pct = Math.max(0, Math.min(1, this.cupCardPct / 100));
        if (pct > 0.01) {
          const fillH = h * pct;
          ctx.drawImage(
            cardFull,
            0,
            cardFull.height * (1 - pct),
            cardFull.width,
            cardFull.height * pct,
            bx,
            by + (h - fillH),
            w,
            fillH
          );
        }
        ctx.restore();
      }

      if (cardAtlas) {
        const cardPrefix =
          this.cupCardAnim === 'used' && this.cupCardAnimMs < 550
            ? 'Card Used instance '
            : this.cupCardAnim === 'parry' && this.cupCardAnimMs < 550
              ? 'PARRY Card Pop out  instance '
              : this.cupCardPct >= 100
                ? 'Card Filled instance '
                : 'Card Normal Pop out instance ';
        const cFrames = getFramesByPrefix(cardAtlas.frames, cardPrefix);
        if (cFrames.length > 0) {
          const cf = cFrames[Math.floor((this.cupCardAnimMs / 45) % cFrames.length)];
          ctx.save();
          ctx.globalAlpha = this.cupCardPct >= 100 ? 1 : 0.72 + 0.28 * (this.cupCardPct / 100);
          drawSparrowFrame(ctx, cardAtlas.image, cf, gx, gy, 0.72, 0.72, 'center', cardAtlas.sheetScale);
          ctx.restore();
        }
      }
    }

    // 9. Draw Countdown Sprites
    if (this.countdownActive && this.countdownStage >= 1 && this.countdownStage <= 3) {
      const key = this.countdownStage === 1 ? 'ready' : this.countdownStage === 2 ? 'set' : 'go';
      const img = this.assets.countdownImgs[key];
      if (img && this.chart) {
        const crochet = (60 / this.chart.bpm) * 1000;
        const localMs = this.countdownElapsedMs - this.countdownStage * crochet;
        const progress = Math.max(0, Math.min(1, localMs / crochet));
        const alpha = 1 - progress * 0.9;
        const sc = 0.72 + (1 - progress) * 0.08;
        ctx.save();
        ctx.globalAlpha = alpha;
        const w = img.width * sc;
        const h = img.height * sc;
        ctx.drawImage(img, (VIRTUAL_WIDTH - w) * 0.5, (VIRTUAL_HEIGHT - h) * 0.5 - 20, w, h);
        ctx.restore();
      }
    }

    // 10. SoniBuild36 HUD Fade / Flash, S1TitleCard Intro & Full-Screen Jumpscare
    if (this.soniFade && this.soniFade.applyToHud && this.soniFade.color !== 'transparent') {
      const p = Math.max(0, Math.min(1, this.soniFade.elapsedMs / Math.max(1, this.soniFade.durationMs)));
      const a = this.soniFade.fadeIn ? 1 - p : p;
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = this.soniFade.color;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
        ctx.restore();
      }
    }
    if (this.soniFlash && this.soniFlash.applyToHud && this.soniFlash.color !== 'transparent') {
      const p = Math.max(0, Math.min(1, this.soniFlash.elapsedMs / Math.max(1, this.soniFlash.durationMs)));
      const a = 1 - p;
      if (a > 0.01) {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = this.soniFlash.color;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
        ctx.restore();
      }
    }

    if (this.s1CardElapsedMs >= 0 && this.stage) {
      const eSec = this.s1CardElapsedMs / 1000;
      const t = Math.max(0, Math.min(1, (eSec - 0.2) / 0.3));
      const a = Math.max(0, Math.min(1, (eSec - 0.35) / 0.28));
      const u = Math.max(0, Math.min(1, (eSec - 2.35) / 0.25));
      const f = Math.max(0, Math.min(1, (eSec - 1.73) / 0.53));
      const backAlpha = Math.max(0, 1 - f);

      ctx.save();
      if (backAlpha > 0.01) {
        ctx.fillStyle = `rgba(0, 0, 0, ${backAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      }

      const circleImg = this.stage.extraImages?.get('s1ZoneCircle');
      const weekImg = this.stage.extraImages?.get('s1Week');
      const actImg = this.stage.extraImages?.get('s1Act1');

      if (circleImg && circleImg.width > 0) {
        const w = (VIRTUAL_WIDTH * 286) / 1314;
        const h = w * (circleImg.height / circleImg.width);
        const cxTarget = (VIRTUAL_WIDTH * 654) / 1314;
        const cx = VIRTUAL_WIDTH + (cxTarget - VIRTUAL_WIDTH) * t + (VIRTUAL_WIDTH - cxTarget) * u;
        const cy = (VIRTUAL_HEIGHT * 222) / 682;
        ctx.drawImage(circleImg, cx, cy, w, h);
      }
      if (weekImg && weekImg.width > 0) {
        const w = (VIRTUAL_WIDTH * 300) / 1314;
        const h = w * (weekImg.height / weekImg.width);
        const txTarget = (VIRTUAL_WIDTH * 351) / 1314;
        const tx = -w + (txTarget + w) * t - (txTarget + w) * u;
        const ty = (VIRTUAL_HEIGHT * 301) / 682;
        ctx.drawImage(weekImg, tx, ty, w, h);
      }
      if (actImg && actImg.width > 0) {
        const w = Math.max(2, VIRTUAL_WIDTH / 1314);
        const h = w * (actImg.height / actImg.width);
        const axTarget = VIRTUAL_WIDTH * 0.67 - w * 0.5;
        const ax = VIRTUAL_WIDTH + (axTarget - VIRTUAL_WIDTH) * a + (VIRTUAL_WIDTH - axTarget) * u;
        ctx.drawImage(actImg, ax, 0, w, h);
      }
      ctx.restore();
    }

    if (this.soniJumpscareMs >= 0 && this.stage) {
      const jAtlas = this.stage.extraAtlases?.get('javiergrito');
      if (jAtlas) {
        const frames = getFramesByPrefix(jAtlas.frames, 'Screamer');
        if (frames.length > 0) {
          const fi = Math.min(frames.length - 1, Math.floor((this.soniJumpscareMs / 1000) * 50));
          const fr = frames[fi];
          ctx.save();
          ctx.drawImage(jAtlas.image, fr.x, fr.y, fr.width, fr.height, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }

  private renderHealthBar(ctx: CanvasRenderingContext2D): void {
    if (this.healthBarHidden) return;
    const barY = this.settings.downscroll ? 62 : VIRTUAL_HEIGHT - 68;
    const barW = 594;
    const barH = 16;
    const barX = (VIRTUAL_WIDTH - barW) * 0.5;

    const healthNorm = Math.max(0, Math.min(1, this.visualHealth / 2));
    const innerW = barW - 8;
    const innerH = barH - 6;
    const oppWidth = innerW * (1 - healthNorm);
    const bfWidth = innerW * healthNorm;

    const oppColor = this.chart?.opponentColor || this.catalogEntry?.opponentColor || '#af66ce';
    const pid = (this.chart?.playerId || '').toLowerCase();
    const bfColor = pid.includes('pico')
      ? '#b7d855'
      : pid.includes('sakura')
        ? '#ff477e'
        : this.chart?.playerColor || this.catalogEntry?.playerColor || '#31b0d1';

    ctx.fillStyle = '#09070f';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    if (this.assets.healthBarImg) {
      ctx.drawImage(this.assets.healthBarImg, barX - 3, barY - 2, barW + 6, barH + 4);
    }

    ctx.fillStyle = oppColor;
    ctx.fillRect(barX + 4, barY + 3, oppWidth, innerH);
    ctx.fillStyle = bfColor;
    ctx.fillRect(barX + 4 + oppWidth, barY + 3, bfWidth, innerH);

    const splitX = barX + 4 + oppWidth;
    const iconCenterY = barY + barH * 0.5;
    const sc = 0.72 * this.iconScale;

    if (this.assets.oppIconImg) {
      this.drawCharacterIcon(ctx, this.assets.oppIconImg, splitX - 46, iconCenterY, sc, healthNorm > 0.8, false);
    }
    if (this.assets.bfIconImg) {
      this.drawCharacterIcon(ctx, this.assets.bfIconImg, splitX + 46, iconCenterY, sc, healthNorm < 0.2, true);
    }
  }

  private drawCharacterIcon(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | HTMLCanvasElement,
    cx: number,
    cy: number,
    scale: number,
    isLosing: boolean,
    flipX: boolean
  ): void {
    const hasTwoFrames = img.width >= img.height * 1.6;
    const frameW = hasTwoFrames ? img.width / 2 : img.width;
    const frameH = img.height;
    const srcX = hasTwoFrames && isLosing ? frameW : 0;
    const normScale = Math.min(1, 130 / Math.max(1, frameW, frameH)) * scale;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flipX ? -normScale : normScale, normScale);
    ctx.drawImage(img, srcX, 0, frameW, frameH, -frameW * 0.5, -frameH * 0.5, frameW, frameH);
    ctx.restore();
  }

  private keydownHandler = (e: KeyboardEvent) => {
    if (this.gameState !== 'playing') return;
    if (e.repeat) return;
    if (this.utModeActive) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.utMoveKeys.left = true;
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.utMoveKeys.down = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.utMoveKeys.up = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.utMoveKeys.right = true;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') {
      if (this.isCupheadEnabled() && canTriggerCupAttack(this.cupCardPct, this.cupAttackCooldownMs)) {
        e.preventDefault();
        this.triggerCupAttack();
        return;
      }
    }
    if (e.code === 'Space' && (this.sansDodgeWindow?.active || this.stage?.id === 'sansHall' || this.stage?.id === 'cupField' || this.stage?.id === 'devilHall') && this.activeKeyCount <= 6) {
      e.preventDefault();
      this.triggerDodge();
      return;
    }
    const map = buildKeyCodeMap(this.activeKeyCount, this.settings.keybindPreset);
    const laneIdx = map[e.code];
    if (laneIdx !== undefined) {
      e.preventDefault();
      this.pressLane(laneIdx, 'keyboard');
    }
  };

  private keyupHandler = (e: KeyboardEvent) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.utMoveKeys.left = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') this.utMoveKeys.down = false;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') this.utMoveKeys.up = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.utMoveKeys.right = false;
    const map = buildKeyCodeMap(this.activeKeyCount, this.settings.keybindPreset);
    const laneIdx = map[e.code];
    if (laneIdx !== undefined) {
      this.releaseLane(laneIdx, 'keyboard');
    }
  };

  private mapPointerToLane(clientX: number, clientY: number): number | null {
    const rect = this.canvas.getBoundingClientRect();
    const contained = getContainedRect(rect.width, rect.height, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
    const localX = clientX - rect.left - contained.x;
    const localY = clientY - rect.top - contained.y;
    if (localX < 0 || localX > contained.width || localY < 0 || localY > contained.height) {
      return null;
    }
    const virtualX = (localX / contained.width) * VIRTUAL_WIDTH;
    return mapCanvasXToLane(virtualX, VIRTUAL_WIDTH, this.settings.middlescroll, this.activeKeyCount, true);
  }

  private canvasPointerDown = (e: PointerEvent) => {
    if (this.gameState !== 'playing') return;
    this.audio.ensureContext();
    const lane = this.mapPointerToLane(e.clientX, e.clientY);
    if (lane === null) return;
    e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    this.canvasPointers.set(e.pointerId, lane);
    this.pressLane(lane, 'touch');
  };

  private canvasPointerMove = (e: PointerEvent) => {
    if (!this.canvasPointers.has(e.pointerId)) return;
    const prevLane = this.canvasPointers.get(e.pointerId);
    const nextLane = this.mapPointerToLane(e.clientX, e.clientY);
    if (nextLane !== prevLane) {
      this.canvasPointers.set(e.pointerId, nextLane ?? -1);
      if (prevLane !== undefined && prevLane >= 0) {
        const stillHeld = Array.from(this.canvasPointers.values()).includes(prevLane);
        if (!stillHeld) this.releaseLane(prevLane, 'touch');
      }
      if (nextLane !== null) {
        this.pressLane(nextLane, 'touch');
      }
    }
  };

  private canvasPointerUp = (e: PointerEvent) => {
    if (!this.canvasPointers.has(e.pointerId)) return;
    const prevLane = this.canvasPointers.get(e.pointerId);
    this.canvasPointers.delete(e.pointerId);
    if (prevLane !== undefined && prevLane >= 0) {
      const stillHeld = Array.from(this.canvasPointers.values()).includes(prevLane);
      if (!stillHeld) this.releaseLane(prevLane, 'touch');
    }
  };

  private blurHandler = () => {
    this.releaseAllInputs();
  };

  private attachInputListeners(): void {
    window.addEventListener('keydown', this.keydownHandler);
    window.addEventListener('keyup', this.keyupHandler);
    window.addEventListener('blur', this.blurHandler);
    this.canvas.addEventListener('pointerdown', this.canvasPointerDown);
    this.canvas.addEventListener('pointermove', this.canvasPointerMove);
    this.canvas.addEventListener('pointerup', this.canvasPointerUp);
    this.canvas.addEventListener('pointercancel', this.canvasPointerUp);
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    window.removeEventListener('keydown', this.keydownHandler);
    window.removeEventListener('keyup', this.keyupHandler);
    window.removeEventListener('blur', this.blurHandler);
    this.canvas.removeEventListener('pointerdown', this.canvasPointerDown);
    this.canvas.removeEventListener('pointermove', this.canvasPointerMove);
    this.canvas.removeEventListener('pointerup', this.canvasPointerUp);
    this.canvas.removeEventListener('pointercancel', this.canvasPointerUp);
  }
}
