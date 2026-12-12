import { drawAnimateAtlasFrame, type AnimateAtlasAsset, type AnimateMouthOverlay } from './animateAtlas';
import {
  loadCharacter,
  loadCustomSparrowCharacter,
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
import { FNF_MOD_MECHANICS_COUNT, pickModMechanicAtTime, type FnfModMechanic } from './fnfModMechanics';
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
  computeEyeJumpscarePose,
  computeParallaxScreenCoord,
  computeRenderCooldownMs,
  computeSeamlessHallwayScroll,
  computeStrumlineScrollSpeed,
  computeYourMixScaledHits,
  computeYourMixScaledHitsBig,
  evaluateSansBoneDodgeResult,
  expandNotesToKeyCount,
  formatBigDigitsWithCommas,
  getContainedRect,
  getKeyLaneSpecs,
  getStrumlineMetrics,
  isHazardMineKind,
  mapCanvasXToLane,
  MULTI_KEY_DIRECTIONS,
  pickStagePropFrames,
  resolveActiveKeyCountForChart,
  resolveCharacterSingAnim,
  resolveTargetKeyCount,
  resolveVorexBotAction,
  resolveYourMixKeySpec,
  selectDancerPropAnimName,
  shouldBotplayTriggerCupAttack,
  shouldDrawShaggySoloLegs,
  shouldFlipCharacter,
  YOUR_MIX_MAX_DISPLAY_KEYS,
  YOUR_MIX_MAX_ENGINE_LANES,
  YOUR_MIX_STANDARD_ENGINE_LANES,
  YOUR_MIX_TARGET_NOTES,
  YOUR_MIX_TARGET_NOTES_BIG_STR,
} from './inputUtils';
import {
  buildVorexWarningSoundSchedule,
  computeVorexFireballMotion,
  resolveVorexFireballAssets,
  VOREX_HOLD_END_PREFIXES,
  VOREX_HOLD_PIECE_PREFIXES,
  VOREX_NOTE_PREFIXES,
  VOREX_SPLASH_PREFIXES,
  VOREX_STRUM_CONFIRM_PREFIXES,
  VOREX_STRUM_PRESS_PREFIXES,
  VOREX_STRUM_STATIC_PREFIXES,
} from './vorexHelpers';
import { getFramesByPrefix } from './sparrowParser';
import {
  applyOutcomeToOpponentStats,
  DEFAULT_SKILL_PROFILE,
  loadSkillProfile,
  sampleMatchedOpponentJudgement,
  type PlayerSkillProfile,
} from './skillProfile';
import { drawSparrowFrame } from './sparrowRenderer';
import { BEAT_BATTLE_EMOTES, computeBeatBattleMsPoints, type PlayerCustomization } from './multiplayerTypes';
import type {
  BeatBattleHudStats,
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

export interface BeatBattleRuntimeConfig {
  enabled: boolean;
  localProfile: PlayerCustomization;
  opponentProfile: PlayerCustomization | null;
  onLocalNoteJudged?: (
    absDiffMs: number,
    rating: JudgementRating,
    combo: number,
    maxCombo: number,
    health: number
  ) => void;
  onLocalEmote?: (emoteId: number) => void;
  onFinishMatch?: (accuracy: number, misses: number) => void;
}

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
  isWarp?: boolean;
}

interface PopupSlot {
  active: boolean;
  rating: JudgementRating;
  combo: number;
  comboStr?: string;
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
  private tiaraHoldMs = 0;
  private spoonAnim = 'idle';
  private spoonAnimElapsedMs = 0;
  private spoonHoldMs = 0;
  private babsHidden = false;
  private babsGobackPending = false;

  // Cruel Whispers Oblivion (vorex) 3-phase stage, BF stances & hazards
  private vorexPhase: 1 | 2 | 3 = 1;
  private vorexBroken = false;
  private vorexStageFxTier = 0;
  private vorexFlashAlpha = 0;
  private vorexFallOffset = 0;
  private vorexStance: 'normal' | 'jump' | 'duck' = 'normal';
  private vorexStanceMs = 0;
  private vorexBfJumpY = 0;
  private vorexDamageMs = 0;
  private vorexScreamMs = 0;
  private vorexJumpHeld = false;
  private vorexCrouchHeld = false;
  private vorexAttack: {
    active: boolean;
    kind: 'jump' | 'duck';
    source: 'flare' | 'hand';
    elapsedMs: number;
    impactMs: number;
    totalMs: number;
    hitEvaluated: boolean;
    handSide: 'left' | 'right';
  } | null = null;
  private vorexQte: {
    mode: 'hold' | 'mash' | null;
    progress: number;
    mashTarget: number;
    elapsedMs: number;
  } = { mode: null, progress: 0, mashTarget: 24, elapsedMs: 0 };
  private vorexPhase1Opp: LoadedCharacter | null = null;
  private vorexPhase1Bf: LoadedCharacter | null = null;
  private vorexLastJudgement: { rating: JudgementRating; combo: number; elapsedMs: number } | null = null;
  private vorexCamFollowOverride: { x: number; y: number } | null = null;
  private vorexCamSpeed = 1;
  private fpsFrames = 0;
  private fpsAccMs = 0;
  private currentFps = 120;

  // SoniBuild36 Your Mix pre-baked zero-lag visual buffers
  private yourMixBgFrames: HTMLCanvasElement[] = [];
  private yourMixBgCursor = 0;
  private yourMixRedNotes: HTMLCanvasElement[] = [];
  private yourMixHitCounter = 0;
  private yourMixTotalPlayerNotes = 0;
  private yourMixTargetDisplayNotes = YOUR_MIX_TARGET_NOTES;
  private yourMixTargetDisplayBig: bigint = BigInt(YOUR_MIX_TARGET_NOTES_BIG_STR);
  private yourMixStaticRailCanvas: HTMLCanvasElement | null = null;
  private yourMixRailSig = '';
  private yourMixOverflowCanvas: HTMLCanvasElement | null = null;
  private yourMixOverflowSig = '';
  private yourMixPlayerFlood = 0;
  private yourMixOppFlood = 0;
  private yourMixRawHits = { sick: 0, good: 0, bad: 0, shit: 0 };
  private skillProfile: PlayerSkillProfile = { ...DEFAULT_SKILL_PROFILE, recentHistory: [] };

  // Beat Battle Real-Time Multiplayer state
  private beatBattleConfig: BeatBattleRuntimeConfig | null = null;
  private beatBattleTotalHits = 0;
  private beatBattleTotalAbsMs = 0;
  private beatBattleEntranceMs = 0;
  private beatBattlePlayerEmote: { id: number; remainingMs: number } | null = null;
  private beatBattleOppEmote: { id: number; remainingMs: number } | null = null;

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
  private deterministicCapture = false;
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
    comboStr: undefined,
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
  private cachedLaneKeyCount = -1;
  private cachedLanePreset = '';
  private cachedDirs: NoteDirection[] = [];
  private cachedLaneSpecs: ReturnType<typeof getKeyLaneSpecs> = [];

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

  configureBeatBattle(cfg: BeatBattleRuntimeConfig | null): void {
    this.beatBattleConfig = cfg && cfg.enabled ? cfg : null;
  }

  updateRemoteBeatBattleState(hud: Partial<BeatBattleHudStats>): void {
    if (!this.stats.beatBattleStats) return;
    this.stats.beatBattleStats = {
      ...this.stats.beatBattleStats,
      ...hud,
    };
    this.emitStatsThrottled();
  }

  triggerBeatBattleEmote(side: 'player' | 'opponent', emoteId: number): void {
    const entry = { id: emoteId, remainingMs: 2600 };
    if (side === 'player') {
      this.beatBattlePlayerEmote = entry;
      if (this.stats.beatBattleStats) {
        this.stats.beatBattleStats = { ...this.stats.beatBattleStats, myEmote: emoteId };
      }
      this.triggerCharacterAnim(this.bfChar, 'hey', 520);
    } else {
      this.beatBattleOppEmote = entry;
      if (this.stats.beatBattleStats) {
        this.stats.beatBattleStats = { ...this.stats.beatBattleStats, opponentEmote: emoteId };
      }
      this.triggerCharacterAnim(this.oppChar, 'hey', 520);
    }
    this.emitStatsThrottled();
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
    this.yourMixTotalPlayerNotes = this.notes.filter(
      (n) => n.isPlayer && !this.isMineKind(n.kind) && n.kind !== 'non_scoreable'
    ).length;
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

    if (chart.songId === 'sonibuild36' || chart.stageId === 'fakehill' || chart.stageId === 'glitchill' || chart.yourMixMode) {
      this.audio.preloadSfx('soniscrimer', '/mods/sonibuild36/sounds/scrimer.ogg').catch(() => {});
    }

    if (chart.stageId === 'vorex' || chart.songId === 'oblivion') {
      Promise.all([
        this.audio.preloadSfx('vorexHurt', '/mods/oblivion/sounds/Hurt.ogg'),
        this.audio.preloadSfx('vorexBap1', '/mods/oblivion/sounds/bap.ogg'),
        this.audio.preloadSfx('vorexBap2', '/mods/oblivion/sounds/bap2.ogg'),
        this.audio.preloadSfx('vorexBap3', '/mods/oblivion/sounds/bap3.ogg'),
        this.audio.preloadSfx('fireAttack1', '/mods/oblivion/sounds/FireAttack1.ogg'),
        this.audio.preloadSfx('fireBallCloseIn', '/mods/oblivion/sounds/fireBallCloseIn.ogg'),
        this.audio.preloadSfx('fireBallThrow', '/mods/oblivion/sounds/fireBallThrow.ogg'),
        this.audio.preloadSfx('vorexJump', '/mods/oblivion/sounds/jump.ogg'),
        this.audio.preloadSfx('vorexJumpLand', '/mods/oblivion/sounds/jumpLand.ogg'),
        this.audio.preloadSfx('vorexCrouch', '/mods/oblivion/sounds/crouch.ogg'),
        this.audio.preloadSfx('vorexMetronome', '/mods/oblivion/sounds/Metronome_Tick.ogg'),
        this.audio.preloadSfx('vorexSnap', '/mods/oblivion/sounds/SilexFingerSnap.ogg'),
        this.audio.preloadSfx('powerWaveCharge', '/mods/oblivion/sounds/powerWaveCharge.ogg'),
        this.audio.preloadSfx('powerWaveHit', '/mods/oblivion/sounds/powerWaveHit.ogg'),
        this.audio.preloadSfx('vorexPhase2', '/mods/oblivion/sounds/vorexPhase2.ogg'),
        this.audio.preloadSfx('vorexPhase3', '/mods/oblivion/sounds/vorexPhase3.ogg'),
      ]).catch(() => {});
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

    const bb = this.beatBattleConfig?.enabled ? this.beatBattleConfig : null;
    const bfSkinPromise = bb
      ? bb.localProfile.bfSkinId === 'custom' && bb.localProfile.customBf
        ? loadCustomSparrowCharacter(
            'custom-bf',
            bb.localProfile.customBf.pngDataUrl,
            bb.localProfile.customBf.xmlText,
            true
          ).then((c) => c || loadCharacter(chart.playerId))
        : loadCharacter(bb.localProfile.bfSkinId || chart.playerId)
      : loadCharacter(chart.playerId);

    const oppSkinPromise = bb?.opponentProfile
      ? bb.opponentProfile.bfSkinId === 'custom' && bb.opponentProfile.customBf
        ? loadCustomSparrowCharacter(
            'custom-opp',
            bb.opponentProfile.customBf.pngDataUrl,
            bb.opponentProfile.customBf.xmlText,
            false
          ).then((c) => c || loadCharacter(chart.opponentId))
        : loadCharacter(bb.opponentProfile.bfSkinId || chart.opponentId)
      : loadCharacter(chart.opponentId);

    const gfSkinPromise = bb
      ? bb.localProfile.gfSkinId === 'custom' && bb.localProfile.customGf
        ? loadCustomSparrowCharacter(
            'custom-gf',
            bb.localProfile.customGf.pngDataUrl,
            bb.localProfile.customGf.xmlText,
            false
          ).then((c) => c || loadCharacter(chart.girlfriendId))
        : loadCharacter(bb.localProfile.gfSkinId || chart.girlfriendId)
      : loadCharacter(chart.girlfriendId);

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
      bfSkinPromise,
      oppSkinPromise,
      gfSkinPromise,
      loadGameplayIcon(bb?.localProfile.bfSkinId && bb.localProfile.bfSkinId !== 'custom' ? bb.localProfile.bfSkinId : chart.playerId, undefined, 'bf'),
      loadGameplayIcon(bb?.opponentProfile?.bfSkinId && bb.opponentProfile.bfSkinId !== 'custom' ? bb.opponentProfile.bfSkinId : chart.opponentId, bb ? undefined : catalogEntry?.iconConfig, bb ? undefined : catalogEntry?.iconId),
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
      for (const bgSrc of validBgs.slice(0, 6)) {
        const bgCanvas = document.createElement('canvas');
        bgCanvas.width = 480;
        bgCanvas.height = 270;
        const bctx = bgCanvas.getContext('2d');
        if (bctx) {
          bctx.drawImage(bgSrc, 0, 0, 480, 270);
          // 52% darker + scary blood-red hue pre-baked once so 0 per-frame filter cost
          bctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
          bctx.fillRect(0, 0, 480, 270);
          bctx.globalCompositeOperation = 'multiply';
          bctx.fillStyle = 'rgb(190, 24, 34)';
          bctx.fillRect(0, 0, 480, 270);
          bctx.globalCompositeOperation = 'source-over';
          bctx.fillStyle = 'rgba(130, 0, 14, 0.34)';
          bctx.fillRect(0, 0, 480, 270);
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
    this.vorexPhase1Bf = bfLoaded;
    this.vorexPhase1Opp = oppLoaded;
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
        const isQuint = Boolean(
          chart.isHyper5252 ||
            chart.displayBpm === '3,290,456,547,000' ||
            chart.displayBpm === '164,522,827,350' ||
            (chart.displayKeysCount && chart.displayKeysCount.length >= 700)
        );
        this.chart = {
          ...chart,
          notes: boostYourMixWithVocalPcm(chart.notes, vocalSamples, bfBuf.sampleRate, targetKeys, isQuint),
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
    this.tiaraHoldMs = 0;
    this.spoonAnim = 'idle';
    this.spoonAnimElapsedMs = 0;
    this.spoonHoldMs = 0;
    this.babsHidden = false;
    this.babsGobackPending = false;
    this.vorexPhase = 1;
    this.vorexBroken = false;
    this.vorexStageFxTier = 0;
    this.vorexFlashAlpha = 0;
    this.vorexFallOffset = 0;
    this.vorexStance = 'normal';
    this.vorexStanceMs = 0;
    this.vorexBfJumpY = 0;
    this.vorexDamageMs = 0;
    this.vorexScreamMs = 0;
    this.vorexJumpHeld = false;
    this.vorexCrouchHeld = false;
    this.vorexAttack = null;
    this.vorexQte = { mode: null, progress: 0, mashTarget: 24, elapsedMs: 0 };
    this.vorexLastJudgement = null;
    this.vorexCamFollowOverride = null;
    this.vorexCamSpeed = 1;
    if (this.stage?.id === 'vorex') {
      if (this.vorexPhase1Bf) {
        this.bfChar.loaded = this.vorexPhase1Bf;
        this.playCharacterAnim(this.bfChar, 'idle');
      }
      if (this.vorexPhase1Opp) {
        this.oppChar.loaded = this.vorexPhase1Opp;
        this.playCharacterAnim(this.oppChar, 'idle');
      }
    }
    this.yourMixHitCounter = 0;
    this.yourMixTotalPlayerNotes = this.notes.filter(
      (n) => n.isPlayer && !this.isMineKind(n.kind) && n.kind !== 'non_scoreable'
    ).length;
    const activeYourMixSpec = this.chart?.yourMixMode
      ? resolveYourMixKeySpec(this.chart.displayKeysCount || this.chart.yourMixKeyCount || YOUR_MIX_MAX_DISPLAY_KEYS)
      : null;
    this.yourMixTargetDisplayNotes = activeYourMixSpec ? activeYourMixSpec.notesTarget : YOUR_MIX_TARGET_NOTES;
    this.yourMixTargetDisplayBig = BigInt(
      activeYourMixSpec ? activeYourMixSpec.notesTargetBigStr : YOUR_MIX_TARGET_NOTES_BIG_STR
    );
    this.yourMixRawHits = { sick: 0, good: 0, bad: 0, shit: 0 };
    this.yourMixPlayerFlood = 0;
    this.yourMixOppFlood = 0;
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

    this.beatBattleTotalHits = 0;
    this.beatBattleTotalAbsMs = 0;
    this.beatBattleEntranceMs = 0;
    this.beatBattlePlayerEmote = null;
    this.beatBattleOppEmote = null;

    const bbCfg = this.beatBattleConfig?.enabled ? this.beatBattleConfig : null;
    const isBeatBattleOppActive = Boolean(bbCfg && bbCfg.opponentProfile);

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
      sickStr: this.chart?.yourMixMode ? '0' : undefined,
      goodStr: this.chart?.yourMixMode ? '0' : undefined,
      badStr: this.chart?.yourMixMode ? '0' : undefined,
      shitStr: this.chart?.yourMixMode ? '0' : undefined,
      comboStr: this.chart?.yourMixMode ? '0' : undefined,
      accuracy: 100,
      rank: 'S+',
      victory: false,
      songTimeMs: 0,
      durationMs: this.songDurationMs,
      opponentMatchActive: Boolean(this.settings.matchPlayerSkill && !bbCfg),
      opponentStats:
        this.settings.matchPlayerSkill && !bbCfg
          ? {
              score: 0,
              misses: 0,
              sick: 0,
              good: 0,
              bad: 0,
              shit: 0,
              accuracy: 100,
              rank: 'S+',
            }
          : undefined,
      beatBattleStats: bbCfg
        ? {
            opponentName: isBeatBattleOppActive
              ? bbCfg.opponentProfile!.name
              : 'Opponent',
            opponentColor: bbCfg.opponentProfile?.nameColor || '#ff2a6d',
            opponentFont: bbCfg.opponentProfile?.nameFont || 'Fredoka, sans-serif',
            opponentScore: 0,
            opponentAccuracy: 100,
            opponentMisses: 0,
            opponentAvgMs: 0,
            opponentHealth: 1.0,
            myAvgMs: 0,
          }
        : undefined,
      yourMixDisplay: this.chart?.yourMixMode
        ? {
            keys: this.chart.displayKeysCount || '5,484,094,245',
            bpm: this.chart.displayBpm || '5,484,094,245',
            speed: this.chart.displayScrollSpeed || '999999999999999999...',
            notes: this.chart.displayNotesCount || '700,000,000,000,000',
            isHyper5252: Boolean(this.chart.isHyper5252),
          }
        : undefined,
      yourMixActiveMechanic: this.chart?.isHyper5252
        ? (() => {
            const m = pickModMechanicAtTime(0);
            return {
              id: m.id,
              total: FNF_MOD_MECHANICS_COUNT,
              name: m.name,
              mod: m.mod,
              platform: m.platform,
              emoji: m.emoji,
              color: m.color,
            };
          })()
        : undefined,
    };
    if (this.settings.matchPlayerSkill && !bbCfg) {
      this.skillProfile = loadSkillProfile();
    }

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
    this.deterministicCapture = false;
  }

  /**
   * Freezes the asynchronous rAF timer and steps the exact live game engine deterministically
   * from songTimeMs = 0 strictly up to the last frame before the victory screen triggers.
   */
  startDeterministicCapture(): { durationMs: number; width: number; height: number } {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.deterministicCapture = true;
    this.settings = { ...this.settings, botplay: true, audioOffsetMs: 0, playbackRate: 1 };
    this.audio.stopMenuMusic();
    this.audio.stopSong();
    this.resetRunState(true);
    this.audio.stopSong();
    this.countdownActive = false;
    this.songStarted = true;
    this.songTimeMs = 0;
    this.setState('playing');
    this.render();
    return {
      durationMs: this.songDurationMs,
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  stepDeterministicFrame(nextSongMs: number, dtSec: number): { done: boolean; songTimeMs: number } {
    if (!this.deterministicCapture || !this.chart || this.gameState !== 'playing') {
      return { done: true, songTimeMs: this.songTimeMs };
    }
    if (nextSongMs >= this.songDurationMs) {
      return { done: true, songTimeMs: this.songTimeMs };
    }
    this.songTimeMs = Math.max(0, nextSongMs);
    this.update(dtSec);
    if (this.gameState !== 'playing') {
      return { done: true, songTimeMs: this.songTimeMs };
    }
    this.render();
    return { done: false, songTimeMs: this.songTimeMs };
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

      this.fpsFrames++;
      this.fpsAccMs += Math.max(1, rawDt * 1000);
      if (this.fpsAccMs >= 400) {
        this.currentFps = Math.max(1, Math.min(240, Math.round((this.fpsFrames * 1000) / this.fpsAccMs)));
        this.fpsFrames = 0;
        this.fpsAccMs = 0;
      }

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
    } else if (this.songStarted && !this.deterministicCapture) {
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

    // 2b. Cycle the 180-mod FNF mechanics roster in 5,252-digit Your Mix mode
    if (this.chart?.isHyper5252) {
      const m = pickModMechanicAtTime(Math.max(0, effectiveTimeMs), 950);
      if (!this.stats.yourMixActiveMechanic || this.stats.yourMixActiveMechanic.id !== m.id) {
        this.stats.yourMixActiveMechanic = {
          id: m.id,
          total: FNF_MOD_MECHANICS_COUNT,
          name: m.name,
          mod: m.mod,
          platform: m.platform,
          emoji: m.emoji,
          color: m.color,
        };
        if (m.effect === 'quake') {
          this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.22);
        } else if (m.effect === 'healPulse') {
          this.stats.health = clampHealth(this.stats.health + 0.02);
        }
        this.emitStatsThrottled();
      }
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
          let oppMissed = false;
          if (this.settings.matchPlayerSkill && !this.stats.beatBattleStats) {
            const matchedOutcome = sampleMatchedOpponentJudgement(
              this.skillProfile,
              (i + 1) * 977 + Math.round(note.timeMs)
            );
            const curOpp = this.stats.opponentStats || {
              score: 0,
              misses: 0,
              sick: 0,
              good: 0,
              bad: 0,
              shit: 0,
              accuracy: 100,
              rank: 'S+' as const,
            };
            this.stats.opponentMatchActive = true;
            this.stats.opponentStats = applyOutcomeToOpponentStats(curOpp, matchedOutcome);
            if (matchedOutcome.playerHealthDelta !== 0) {
              this.stats.health = clampHealth(this.stats.health + matchedOutcome.playerHealthDelta);
            }
            oppMissed = matchedOutcome.isMiss;
          }
          const actor = this.settings.playAsOpponent ? this.bfChar : this.oppChar;
          if (oppMissed) {
            const baseMiss = MISS_ANIMS[note.direction];
            const missAnim = actor.loaded?.config.animations.some((a) => a.name === baseMiss)
              ? baseMiss
              : actor.loaded?.config.animations.some((a) => a.name === 'singLEFTmiss')
                ? 'singLEFTmiss'
                : SING_ANIMS[note.direction];
            this.triggerCharacterAnim(actor, missAnim, 420);
            continue;
          }
          this.oppConfirmTimers[localLane] = 140;

          if (note.kind === 'weekend-1-lightcan') {
            this.triggerCharacterAnim(actor, 'lightCan', 550);
          } else if (note.kind === 'weekend-1-kickcan' || note.kind === 'spraycan') {
            this.triggerCharacterAnim(actor, 'kickCan', 550);
            this.launchSpraycan();
          } else if (note.kind && note.kind.startsWith('weekend-1-') && this.chart.songId === 'blazin') {
            const fightAnim = this.resolveFightAnimation(note.kind, 'opp') || SING_ANIMS[note.direction];
            this.triggerCharacterAnim(actor, fightAnim, 480);
          } else if (this.stage?.id === 'babsBackyard' && (note.kind === 'Tiara' || (this.babsHidden && this.tiaraVisible && note.kind !== 'gf' && note.kind !== 'Blank1' && note.kind !== 'Blank2' && note.kind !== 'tiaraMine' && note.kind !== 'spoonMine'))) {
            this.tiaraVisible = true;
            this.tiaraAnim = SING_ANIMS[note.direction];
            this.tiaraAnimElapsedMs = 0;
            this.tiaraHoldMs = 460;
          } else if (this.stage?.id === 'babsBackyard' && (note.kind === 'Blank1' || note.kind === 'Blank2')) {
            this.tiaraVisible = true;
            this.spoonVisible = true;
            const bAnim = note.kind === 'Blank1' ? 'blank1' : 'blank2';
            this.tiaraAnim = bAnim;
            this.tiaraAnimElapsedMs = 0;
            this.tiaraHoldMs = 460;
            this.spoonAnim = bAnim;
            this.spoonAnimElapsedMs = 0;
            this.spoonHoldMs = 460;
          } else if (this.stage?.id === 'babsBackyard' && (note.kind === 'tiaraMine' || note.kind === 'spoonMine')) {
            if (note.kind === 'tiaraMine') {
              this.tiaraVisible = true;
              this.tiaraAnim = 'mine';
              this.tiaraAnimElapsedMs = 0;
              this.tiaraHoldMs = 460;
            } else {
              this.spoonVisible = true;
              this.spoonAnim = 'mine';
              this.spoonAnimElapsedMs = 0;
              this.spoonHoldMs = 460;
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
            const gfAnim = resolveCharacterSingAnim(this.gfChar.loaded?.config.animations, note.direction, true);
            const oppAnim = resolveCharacterSingAnim(actor.loaded?.config.animations, note.direction, true);
            const gfHasAlt = gfAnim.endsWith('-alt');
            const oppHasAlt = oppAnim.endsWith('-alt');
            if (gfHasAlt && (!oppHasAlt || this.stage?.id === 'babsBackyard')) {
              this.triggerCharacterAnim(this.gfChar, gfAnim, 460);
            } else {
              this.triggerCharacterAnim(actor, oppAnim, 440);
            }
          } else if (note.kind === 'gf') {
            const gfSingAnim = resolveCharacterSingAnim(this.gfChar.loaded?.config.animations, note.direction);
            this.triggerCharacterAnim(this.gfChar, gfSingAnim, 460);
          } else if (this.stage?.id === 'vorex' && this.vorexPhase === 2) {
            this.oppConfirmTimers[localLane] = 140;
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
        if (isMine || note.kind === 'ink') {
          note.hit = true; // Botplay cleanly avoids hurt/blue_bone/Warp Note/ink hazard mines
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
          this.registerMiss(note.direction, note.kind);
        }
      }
    }

    // 5. Update Active Sustain Holds (bounded cleanly from firstActiveNoteIdx -> ~10 iterations/frame)
    for (let i = Math.max(0, this.firstActiveNoteIdx); i < this.notes.length; i++) {
      const note = this.notes[i];
      if (note.timeMs > effectiveTimeMs + 50) break;
      if (!note.holding || note.sustainCompleted) continue;

      const localLane = note.isPlayer ? note.lane : Math.max(0, note.lane - this.activeKeyCount);
      const endMs = note.timeMs + note.sustainLengthMs;

      if (!note.isPlayer) {
        this.oppConfirmTimers[localLane] = 90;
        if (note.kind === 'gf') {
          this.gfChar.holdTimerMs = Math.max(this.gfChar.holdTimerMs, 180);
        } else if (
          this.stage?.id === 'babsBackyard' &&
          (note.kind === 'Tiara' || (this.babsHidden && this.tiaraVisible && note.kind !== 'Blank1' && note.kind !== 'Blank2'))
        ) {
          this.tiaraHoldMs = Math.max(this.tiaraHoldMs, 180);
        } else {
          const actor = this.settings.playAsOpponent ? this.bfChar : this.oppChar;
          actor.holdTimerMs = Math.max(actor.holdTimerMs, 180);
        }
        if (effectiveTimeMs >= endMs) {
          note.holding = false;
          note.sustainCompleted = true;
        }
      } else {
        const keyHeld = this.settings.botplay || Boolean(this.heldDirs[localLane]);
        if (keyHeld) {
          note.sustainProgressMs = Math.min(note.sustainLengthMs, effectiveTimeMs - note.timeMs);
          this.playerConfirmTimers[localLane] = 90;
          if (note.kind === 'gf') {
            this.gfChar.holdTimerMs = Math.max(this.gfChar.holdTimerMs, 180);
          } else {
            const actor = this.settings.playAsOpponent ? this.oppChar : this.bfChar;
            actor.holdTimerMs = Math.max(actor.holdTimerMs, 180);
          }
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
    if (this.tiaraHoldMs > 0) this.tiaraHoldMs = Math.max(0, this.tiaraHoldMs - dtMs);
    if (this.spoonHoldMs > 0) this.spoonHoldMs = Math.max(0, this.spoonHoldMs - dtMs);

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
      const jAtlas = this.stage?.extraAtlases?.get('javiergrito');
      const screamFrames = jAtlas ? Math.max(1, getFramesByPrefix(jAtlas.frames, 'Screamer').length) : 39;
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

    // Cruel Whispers Oblivion (vorex): Jump/Crouch stance, Flare/Hand hazards & Hold/Mash QTE
    if (this.stage?.id === 'vorex') {
      if (this.vorexLastJudgement) {
        this.vorexLastJudgement.elapsedMs += dtMs;
      }
      if (this.vorexFlashAlpha > 0) this.vorexFlashAlpha = Math.max(0, this.vorexFlashAlpha - dt * 1.4);
      if (this.vorexDamageMs > 0) this.vorexDamageMs = Math.max(0, this.vorexDamageMs - dtMs);
      if (this.vorexScreamMs > 0) this.vorexScreamMs = Math.max(0, this.vorexScreamMs - dtMs);
      if (this.vorexCamFollowOverride && this.vorexPhase === 1) {
        this.camTargetX = this.vorexCamFollowOverride.x;
        this.camTargetY = this.vorexCamFollowOverride.y;
      } else if (this.vorexPhase === 2 || this.vorexPhase === 3) {
        this.camTargetX = 640;
        this.camTargetY = 360;
        this.camBaseZoom = this.vorexPhase === 2 ? 1.0 : 0.96;
      }
      if (this.vorexPhase === 3) {
        this.vorexFallOffset = (this.vorexFallOffset + dt * (1100 + this.vorexStageFxTier * 55)) % 3617;
      }

      if (this.vorexAttack && this.vorexAttack.active) {
        this.vorexAttack.elapsedMs += dtMs;
        if (!this.vorexAttack.hitEvaluated && this.vorexAttack.elapsedMs >= this.vorexAttack.impactMs) {
          this.vorexAttack.hitEvaluated = true;
          if (this.vorexAttack.source === 'hand') {
            this.audio.playSfx('powerWaveHit', 0.78);
          }
          const dodged = this.vorexStance === this.vorexAttack.kind;
          if (dodged) {
            this.stats.score += 300;
            this.stats.health = clampHealth(this.stats.health + 0.06);
          } else {
            this.audio.playSfx('vorexHurt', 0.85);
            this.stats.health = clampHealth(this.stats.health - 0.42);
            this.stats.misses++;
            this.stats.combo = 0;
            this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.55);
            this.vorexDamageMs = 460;
            const dmgAnim =
              this.vorexStance === 'jump'
                ? 'jumpdamage'
                : this.vorexStance === 'duck'
                  ? 'duckdamage'
                  : 'damage';
            const picked =
              this.bfChar.loaded?.config.animations.some((a) => a.name === dmgAnim)
                ? dmgAnim
                : this.bfChar.loaded?.config.animations.some((a) => a.name === 'damage')
                  ? 'damage'
                  : 'hurt';
            this.triggerCharacterAnim(this.bfChar, picked, 460);
            this.bfChar.specialAnimUntilMs = 460;
          }
        }
        if (this.vorexAttack.elapsedMs >= this.vorexAttack.totalMs) {
          this.vorexAttack = null;
        }
      }

      if (this.vorexQte.mode) {
        this.vorexQte.elapsedMs += dtMs;
        if (this.vorexQte.mode === 'hold') {
          if (this.vorexJumpHeld || this.settings.botplay) {
            this.vorexQte.progress = Math.min(100, this.vorexQte.progress + dt * 42);
          } else {
            this.vorexQte.progress = Math.max(0, this.vorexQte.progress - dt * 16);
          }
        } else if (this.vorexQte.mode === 'mash' && this.settings.botplay) {
          this.vorexQte.progress = Math.min(100, this.vorexQte.progress + dt * 55);
        }
      }

      if (this.settings.botplay) {
        const botAction = resolveVorexBotAction(
          this.vorexAttack,
          this.vorexQte.mode,
          this.vorexQte.progress
        );
        if (botAction === 'jump') {
          if (!this.vorexJumpHeld || this.vorexStance !== 'jump') {
            this.triggerVorexAction('jump', true);
          }
          if (this.vorexCrouchHeld) this.triggerVorexAction('duck', false);
        } else if (botAction === 'duck') {
          if (!this.vorexCrouchHeld || this.vorexStance !== 'duck') {
            this.triggerVorexAction('duck', true);
          }
          if (this.vorexJumpHeld) this.triggerVorexAction('jump', false);
        } else {
          if (this.vorexJumpHeld) this.triggerVorexAction('jump', false);
          if (this.vorexCrouchHeld) this.triggerVorexAction('duck', false);
          if (this.vorexStance !== 'normal' && this.vorexStanceMs > 160) {
            this.vorexStanceMs = 60;
          }
        }
      }

      if (this.vorexStance !== 'normal') {
        const held = this.vorexStance === 'jump' ? this.vorexJumpHeld : this.vorexCrouchHeld;
        if (this.vorexStanceMs > 0) {
          this.vorexStanceMs = Math.max(0, this.vorexStanceMs - dtMs);
        }
        const stanceFlipDurMs = this.vorexStance === 'jump' ? 860 : 300;
        if (this.bfChar.holdTimerMs <= 0 && this.bfChar.specialAnimUntilMs <= 0 && this.vorexDamageMs <= 0) {
          const idleStanceAnim = this.vorexStance === 'jump' ? 'jumpidle' : 'duckidle';
          if (this.bfChar.animName === this.vorexStance && this.bfChar.animElapsedMs >= stanceFlipDurMs) {
            this.playCharacterAnim(this.bfChar, idleStanceAnim);
          }
        }
        if (!held && this.vorexStanceMs <= 0) {
          const prevStance = this.vorexStance;
          const exitAnim = prevStance === 'jump' ? 'land' : 'duckback';
          this.vorexStance = 'normal';
          if (prevStance === 'jump') {
            this.audio.playSfx('vorexJumpLand', 0.65);
          }
          if (this.bfChar.loaded?.config.animations.some((a) => a.name === exitAnim)) {
            this.triggerCharacterAnim(this.bfChar, exitAnim, 240);
            this.bfChar.specialAnimUntilMs = 240;
          } else {
            this.playCharacterAnim(this.bfChar, 'idle');
          }
        }
      }

      const targetJumpY = this.vorexStance === 'jump' ? -172 : 0;
      const jumpRate = targetJumpY < this.vorexBfJumpY ? 22 : 17;
      this.vorexBfJumpY += (targetJumpY - this.vorexBfJumpY) * (1 - Math.exp(-dt * jumpRate));
      if (Math.abs(targetJumpY - this.vorexBfJumpY) < 0.5) {
        this.vorexBfJumpY = targetJumpY;
      }

      this.stats.vorexHazardActive = Boolean(this.vorexAttack?.active && !this.vorexAttack.hitEvaluated);
      this.stats.vorexHazardAction = this.vorexAttack?.kind;
      this.stats.vorexQteMode = this.vorexQte.mode;
      this.stats.vorexQteProgress = this.vorexQte.mode ? Math.round(this.vorexQte.progress) : undefined;
      this.stats.vorexControlsVisible = this.vorexPhase === 1 || this.vorexPhase === 2;
    } else {
      this.stats.vorexHazardActive = false;
      this.stats.vorexHazardAction = undefined;
      this.stats.vorexQteMode = null;
      this.stats.vorexControlsVisible = false;
    }

    const camSpeedMult = this.stage?.id === 'vorex' ? Math.max(0.25, Math.min(20, this.vorexCamSpeed)) : 1;
    const camLerp = 1 - Math.exp(-dt * 4.5 * camSpeedMult);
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

    if (this.beatBattleConfig?.enabled) {
      this.beatBattleEntranceMs += dtMs;
      if (this.beatBattlePlayerEmote) {
        this.beatBattlePlayerEmote.remainingMs -= dtMs;
        if (this.beatBattlePlayerEmote.remainingMs <= 0) this.beatBattlePlayerEmote = null;
      }
      if (this.beatBattleOppEmote) {
        this.beatBattleOppEmote.remainingMs -= dtMs;
        if (this.beatBattleOppEmote.remainingMs <= 0) this.beatBattleOppEmote = null;
      }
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
        this.beatBattleConfig?.onFinishMatch?.(this.stats.accuracy, this.stats.misses);
        this.setState('gameover');
        return;
      }
    }

    if (this.songStarted && this.songTimeMs >= this.songDurationMs) {
      this.stats.victory = true;
      this.stats.songTimeMs = this.songDurationMs;
      this.audio.stopSong();
      this.beatBattleConfig?.onFinishMatch?.(this.stats.accuracy, this.stats.misses);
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
          this.tiaraHoldMs = 460;
          this.spoonAnim = 'blank1';
          this.spoonAnimElapsedMs = 0;
          this.spoonHoldMs = 460;
        } else if (beat >= 208) {
          if (this.tiaraHoldMs <= 0) {
            this.tiaraAnim = 'idle';
            this.tiaraAnimElapsedMs = 0;
          }
          if (this.spoonHoldMs <= 0) {
            this.spoonAnim = 'idle';
            this.spoonAnimElapsedMs = 0;
          }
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

      // BF & Opponent idle dance (respects Oblivion Jump/Crouch stances & SoniBuild36 scared loop)
      if (this.bfChar.holdTimerMs <= 0 && this.bfChar.specialAnimUntilMs <= 0) {
        if (this.stage?.id === 'vorex' && this.vorexStance !== 'normal') {
          const stanceIdle = this.vorexStance === 'jump' ? 'jumpidle' : 'duckidle';
          if (this.bfChar.animName !== stanceIdle && this.bfChar.animName !== this.vorexStance) {
            this.playCharacterAnim(this.bfChar, stanceIdle);
          }
        } else {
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
            } else if (this.stage?.id === 'vorex') {
              // Oblivion runs 190 BPM: snap BF's head bop crisply on every even beat without drifting out of phase
              const bopEvery = (this.chart?.bpm || 190) >= 165 ? 2 : 1;
              if (this.bfChar.animName !== 'idle' || (beat >= 0 && beat % bopEvery === 0)) {
                this.playCharacterAnim(this.bfChar, 'idle');
              }
            } else {
              const bfClipMs = this.getCharacterClipDurationMs(this.bfChar, this.bfChar.animName);
              if (this.bfChar.animName !== 'idle' || this.bfChar.animElapsedMs >= bfClipMs - 30) {
                this.playCharacterAnim(this.bfChar, 'idle');
              }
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

  public triggerVorexAction(action: 'jump' | 'duck', held = true): void {
    if (this.gameState !== 'playing' || this.stage?.id !== 'vorex') return;
    if (action === 'jump') {
      this.vorexJumpHeld = held;
      if (this.vorexQte.mode === 'mash' && held) {
        const stepPct = 100 / Math.max(8, this.vorexQte.mashTarget);
        this.vorexQte.progress = Math.min(100, this.vorexQte.progress + stepPct);
      }
    } else {
      this.vorexCrouchHeld = held;
    }

    if (!held) return;
    const prevStance = this.vorexStance;
    this.vorexStance = action;
    this.vorexStanceMs = 950;
    if (prevStance !== action) {
      this.audio.playSfx(action === 'jump' ? 'vorexJump' : 'vorexCrouch', 0.72);
    }
    const animName =
      action === 'jump'
        ? this.bfChar.loaded?.config.animations.some((a) => a.name === 'jump')
          ? 'jump'
          : 'dodge'
        : this.bfChar.loaded?.config.animations.some((a) => a.name === 'duck')
          ? 'duck'
          : 'singDOWN';
    this.playCharacterAnim(this.bfChar, animName);
    this.bfChar.holdTimerMs = Math.max(this.bfChar.holdTimerMs, 260);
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
    } else if (name === 'Flare attack' && this.stage.id === 'vorex') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string };
      const kind: 'jump' | 'duck' = String(vObj.value1 || '').toLowerCase() === 'duck' ? 'duck' : 'jump';
      const beatMs = (60 / Math.max(60, this.chart?.bpm || 190)) * 1000;
      const cues = buildVorexWarningSoundSchedule('flare', beatMs, this.audio.getPlaybackRate());
      for (const cue of cues) {
        this.audio.playScheduledSfx(cue.key, cue.delaySec, cue.volumeScale);
      }
      const impactMs = Math.round(beatMs * 3);
      const totalMs = Math.round(beatMs * 3.9);
      this.triggerCharacterAnim(this.oppChar, 'flare', Math.round(beatMs * 2.5));
      this.oppChar.specialAnimUntilMs = Math.round(beatMs * 2.5);
      this.vorexAttack = {
        active: true,
        kind,
        source: 'flare',
        elapsedMs: 0,
        impactMs,
        totalMs,
        hitEvaluated: false,
        handSide: 'left',
      };
    } else if (name === 'Vor attack' && this.stage.id === 'vorex') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string };
      const kind: 'jump' | 'duck' = String(vObj.value1 || '').toLowerCase() === 'duck' ? 'duck' : 'jump';
      const beatMs = (60 / Math.max(60, this.chart?.bpm || 190)) * 1000;
      const cues = buildVorexWarningSoundSchedule('hand', beatMs, this.audio.getPlaybackRate());
      for (const cue of cues) {
        this.audio.playScheduledSfx(cue.key, cue.delaySec, cue.volumeScale);
      }
      const impactMs = Math.round(beatMs * 3);
      const totalMs = Math.round(beatMs * 3.95);
      this.triggerCharacterAnim(this.oppChar, kind === 'jump' ? 'attack1' : 'attack2', impactMs);
      this.oppChar.specialAnimUntilMs = impactMs;
      this.vorexAttack = {
        active: true,
        kind,
        source: 'hand',
        elapsedMs: 0,
        impactMs,
        totalMs,
        hitEvaluated: false,
        handSide: kind === 'jump' ? 'left' : 'right',
      };
    } else if (name === 'Set Property' && value && typeof value === 'object') {
      const vObj = value as { value1?: string; value2?: string };
      const prop = String(vObj.value1 || '').trim();
      const rawVal = parseFloat(String(vObj.value2 || ''));
      if (prop === 'defaultCamZoom' && Number.isFinite(rawVal) && rawVal > 0.25 && rawVal <= 2.4) {
        this.camBaseZoom = rawVal;
      } else if (prop === 'cameraSpeed' && Number.isFinite(rawVal) && rawVal > 0) {
        this.vorexCamSpeed = rawVal;
      }
    } else if (name === 'Camera Follow Pos' && value && typeof value === 'object') {
      const vObj = value as { value1?: string; value2?: string };
      const px = parseFloat(String(vObj.value1 || ''));
      const py = parseFloat(String(vObj.value2 || ''));
      if (Number.isFinite(px) && Number.isFinite(py)) {
        this.vorexCamFollowOverride = { x: px, y: py };
      } else {
        this.vorexCamFollowOverride = null;
      }
    } else if (name === 'Spacebar Event' && this.stage.id === 'vorex') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string; value2?: string };
      const modeRaw = String(vObj.value1 || '').trim().toLowerCase();
      if (modeRaw === 'hold') {
        this.vorexQte = { mode: 'hold', progress: 0, mashTarget: 100, elapsedMs: 0 };
        this.audio.playSfx('vorexPhase2', 0.8);
      } else if (modeRaw === 'mash') {
        const rawTarget = parseInt(String(vObj.value2 || '128'), 10);
        const target = Number.isFinite(rawTarget) ? Math.max(12, Math.min(36, Math.round(rawTarget / 5))) : 24;
        this.vorexQte = { mode: 'mash', progress: 0, mashTarget: target, elapsedMs: 0 };
        this.audio.playSfx('vorexPhase3', 0.8);
      } else {
        this.vorexQte = { mode: null, progress: 0, mashTarget: 24, elapsedMs: 0 };
      }
    } else if (name === 'Vorex Stage Change' && this.stage.id === 'vorex') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string };
      const tier = parseFloat(String(vObj.value1 || '0')) || 0;
      this.vorexFlashAlpha = 0.85;
      this.screenShakeTrauma = Math.max(this.screenShakeTrauma, 0.4);
      if (tier === 1) {
        // Phase 1 -> Phase 2 transition into the Cosmic Clock Rift
        this.vorexPhase = 2;
        this.vorexBroken = false;
        this.vorexStance = 'normal';
        const v2 = this.stage.extraChars?.get('vorex2');
        const bf2 = this.stage.extraChars?.get('bf-vorex2');
        if (v2) {
          this.oppChar.loaded = v2;
          this.playCharacterAnim(this.oppChar, 'idle');
        }
        if (bf2) {
          this.bfChar.loaded = bf2;
          this.playCharacterAnim(this.bfChar, 'idle');
        }
      } else if (tier === 2) {
        this.vorexBroken = true;
        this.audio.playSfx('vorexSnap', 0.85);
      } else if (tier === 3) {
        this.vorexPhase = 3;
        this.vorexBroken = false;
        this.vorexStance = 'normal';
        if (this.vorexPhase1Opp) {
          this.oppChar.loaded = this.vorexPhase1Opp;
          this.playCharacterAnim(this.oppChar, 'idle');
        }
        const bf3 = this.stage.extraChars?.get('bf-vorex3');
        if (bf3) {
          this.bfChar.loaded = bf3;
          this.playCharacterAnim(this.bfChar, 'idle');
        }
      } else if (tier >= 13.4) {
        this.vorexScreamMs = 1100;
        const bf4 = this.stage.extraChars?.get('bf-vorex4');
        if (bf4) {
          this.bfChar.loaded = bf4;
          this.playCharacterAnim(this.bfChar, 'idle');
        }
      } else if (tier >= 11) {
        this.vorexStageFxTier = Math.round(tier);
      }
    } else if (name === 'Moro Screen Shake') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string };
      const raw = parseFloat(String(vObj.value1 || '0.015'));
      this.screenShakeTrauma = Math.max(this.screenShakeTrauma, Math.min(1, Math.max(0.22, (Number.isFinite(raw) ? raw : 0.015) * 28)));
    } else if (name === 'Bop Speed') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string; value2?: string };
      const rate = parseInt(String(vObj.value1 || '4'), 10);
      const inten = parseFloat(String(vObj.value2 || '1'));
      if (Number.isFinite(rate) && rate >= 1) this.camBopRate = rate;
      if (Number.isFinite(inten) && inten >= 0) this.camBopIntensity = inten;
    } else if (name === 'Cam Tween Zoom') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string; value2?: string };
      const z1 = parseFloat(String(vObj.value1 || ''));
      const z2 = parseFloat(String(vObj.value2 || ''));
      const delta = Number.isFinite(z2) ? z2 : 0;
      if (this.stage.id === 'vorex') {
        this.camBaseZoom = delta < 0 ? 0.85 : Number.isFinite(z1) && z1 > 0.3 && z1 <= 2 ? z1 : 0.92;
      }
    } else if (name === 'Change Scroll Speed' && this.chart) {
      if (this.chart.yourMixMode) return;
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string };
      const mult = parseFloat(String(vObj.value1 || '1'));
      if (Number.isFinite(mult) && mult > 0.2) {
        const nextSpeed = computeStrumlineScrollSpeed(this.chart.scrollSpeed, mult, false);
        this.playerScrollSpeed = nextSpeed;
        this.opponentScrollSpeed = nextSpeed;
      }
    } else if (name === 'Play Animation') {
      const vObj = (value && typeof value === 'object' ? value : {}) as { value1?: string; value2?: string };
      const anim = String(vObj.value1 || '').trim();
      const tgt = String(vObj.value2 || '').trim().toLowerCase();
      if (anim) {
        if (tgt === 'bf' || tgt === 'boyfriend') this.triggerCharacterAnim(this.bfChar, anim, 700);
        else if (tgt === 'gf') this.triggerCharacterAnim(this.gfChar, anim, 700);
        else this.triggerCharacterAnim(this.oppChar, anim, 700);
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

    for (let i = Math.max(0, this.firstActiveNoteIdx - 64); i < this.notes.length; i++) {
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

    // Hurt / Mine / Blue Bone / Warp Note penalty (Leather / P-Slice / Indie Cross / Cruel Whispers)
    if (this.isMineKind(note.kind)) {
      const isWarp = (note.kind || '').toLowerCase().includes('warp');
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
      this.audio.playSfx(isWarp ? 'vorexHurt' : 'miss1', 0.72);
      if (isWarp && this.bfChar.loaded?.config.animations.some((a) => a.name === 'damage')) {
        this.triggerCharacterAnim(playerActor, 'damage', 460);
      } else {
        this.triggerCharacterAnim(playerActor, MISS_ANIMS[note.direction], 460);
      }
      this.emitStatsThrottled();
      return;
    }

    // Indie Cross Ink note splatter (still scores, splatters ink on HUD)
    if (note.kind === 'ink') {
      this.inkOverlayAlpha = Math.min(0.88, this.inkOverlayAlpha + 0.35);
    }

    const outcome = judgeNoteTiming(absDiffMs);
    this.audio.restorePlayerVocals();

    if (outcome.rating !== 'miss') {
      this.yourMixRawHits[outcome.rating]++;
    }
    if (this.chart?.yourMixMode) {
      const rawTotal =
        this.yourMixRawHits.sick +
        this.yourMixRawHits.good +
        this.yourMixRawHits.bad +
        this.yourMixRawHits.shit;
      const scaledTotal = computeYourMixScaledHits(
        rawTotal,
        this.yourMixTotalPlayerNotes,
        this.yourMixTargetDisplayNotes
      );
      this.stats.good = Math.round((this.yourMixRawHits.good / Math.max(1, rawTotal)) * scaledTotal);
      this.stats.bad = Math.round((this.yourMixRawHits.bad / Math.max(1, rawTotal)) * scaledTotal);
      this.stats.shit = Math.round((this.yourMixRawHits.shit / Math.max(1, rawTotal)) * scaledTotal);
      this.stats.sick = Math.max(0, scaledTotal - this.stats.good - this.stats.bad - this.stats.shit);

      // Exact arbitrary-precision BigInt split (60..120 digits) so combo sprites and side HUD stay 100% digit-exact
      const scaledBig = computeYourMixScaledHitsBig(
        rawTotal,
        this.yourMixTotalPlayerNotes,
        this.yourMixTargetDisplayBig
      );
      const rawTotalBig = BigInt(Math.max(1, rawTotal));
      const goodBig = (BigInt(this.yourMixRawHits.good) * scaledBig) / rawTotalBig;
      const badBig = (BigInt(this.yourMixRawHits.bad) * scaledBig) / rawTotalBig;
      const shitBig = (BigInt(this.yourMixRawHits.shit) * scaledBig) / rawTotalBig;
      const sickBig = scaledBig - goodBig - badBig - shitBig;
      this.stats.goodStr = formatBigDigitsWithCommas(goodBig.toString());
      this.stats.badStr = formatBigDigitsWithCommas(badBig.toString());
      this.stats.shitStr = formatBigDigitsWithCommas(shitBig.toString());
      this.stats.sickStr = formatBigDigitsWithCommas((sickBig > 0n ? sickBig : 0n).toString());
      this.stats.comboStr = scaledBig.toString();
    } else {
      if (outcome.rating === 'sick') this.stats.sick++;
      else if (outcome.rating === 'good') this.stats.good++;
      else if (outcome.rating === 'bad') this.stats.bad++;
      else if (outcome.rating === 'shit') this.stats.shit++;
    }

    if (outcome.breaksCombo) {
      this.stats.combo = 0;
    } else {
      this.stats.combo++;
      if (this.stats.combo > this.stats.maxCombo) {
        this.stats.maxCombo = this.stats.combo;
      }
    }

    const isHeal = note.kind === 'heal' || note.kind === 'parry';
    const notePts = this.beatBattleConfig?.enabled
      ? computeBeatBattleMsPoints(absDiffMs)
      : outcome.scoreDelta + (isHeal ? 175 : 0);
    this.stats.score += notePts;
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
      const gfSing = resolveCharacterSingAnim(this.gfChar.loaded?.config.animations, note.direction);
      this.triggerCharacterAnim(this.gfChar, gfSing, 460);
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
      const gfAlt = resolveCharacterSingAnim(this.gfChar.loaded?.config.animations, note.direction, true);
      const plrAlt = resolveCharacterSingAnim(playerActor.loaded?.config.animations, note.direction, true);
      if (gfAlt.endsWith('-alt') && !plrAlt.endsWith('-alt')) {
        this.triggerCharacterAnim(this.gfChar, gfAlt, 460);
      } else {
        this.triggerCharacterAnim(playerActor, plrAlt, 460);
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
    } else if (this.stage?.id === 'vorex' && this.vorexStance !== 'normal') {
      const stanceAnim = resolveCharacterSingAnim(
        playerActor.loaded?.config.animations,
        note.direction,
        false,
        this.vorexStance
      );
      this.triggerCharacterAnim(playerActor, stanceAnim, 460);
    } else {
      const singAnim = resolveCharacterSingAnim(playerActor.loaded?.config.animations, note.direction);
      this.triggerCharacterAnim(playerActor, singAnim, 460);
    }

    if (note.sustainLengthMs > 0) {
      note.holding = true;
    }

    if (outcome.splash && this.settings.noteSplashes && this.activeKeyCount <= YOUR_MIX_STANDARD_ENGINE_LANES) {
      this.spawnSplash(localLane, note.direction, (note.kind || '').toLowerCase().includes('warp'));
    }
    const comboForPopup = this.chart?.yourMixMode
      ? this.stats.sick + this.stats.good + this.stats.bad + this.stats.shit
      : this.stats.combo;
    this.vorexLastJudgement = { rating: outcome.rating, combo: comboForPopup, elapsedMs: 0 };
    const shouldThrottlePopup =
      Boolean(this.chart?.yourMixMode) &&
      this.yourMixHitCounter % 12 !== 1;
    if (!shouldThrottlePopup) {
      this.spawnPopup(outcome.rating, comboForPopup, this.chart?.yourMixMode ? this.stats.comboStr : undefined);
    }

    if (this.beatBattleConfig?.enabled) {
      this.beatBattleTotalHits += 1;
      this.beatBattleTotalAbsMs += Math.round(absDiffMs);
      if (this.stats.beatBattleStats) {
        this.stats.beatBattleStats = {
          ...this.stats.beatBattleStats,
          myAvgMs: Math.round(this.beatBattleTotalAbsMs / this.beatBattleTotalHits),
        };
      }
      this.beatBattleConfig.onLocalNoteJudged?.(
        absDiffMs,
        outcome.rating,
        this.stats.combo,
        this.stats.maxCombo,
        this.stats.health
      );
    }

    this.emitStatsThrottled();
  }

  private registerMiss(dir: NoteDirection, noteKind?: string): void {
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
    if (noteKind !== 'gf') {
      const playerActor = this.settings.playAsOpponent ? this.oppChar : this.bfChar;
      const baseMiss = MISS_ANIMS[dir];
      const stanceMiss =
        this.stage?.id === 'vorex' && this.vorexStance !== 'normal'
          ? `${this.vorexStance}${SING_ANIMS[dir]}miss`
          : baseMiss;
      const pickedMiss = playerActor.loaded?.config.animations.some((a) => a.name === stanceMiss)
        ? stanceMiss
        : playerActor.loaded?.config.animations.some((a) => a.name === baseMiss)
          ? baseMiss
          : playerActor.loaded?.config.animations.some((a) => a.name === 'singLEFTmiss')
            ? 'singLEFTmiss'
            : baseMiss;
      this.triggerCharacterAnim(playerActor, pickedMiss, 420);
    }
    if (this.beatBattleConfig?.enabled) {
      this.beatBattleConfig.onLocalNoteJudged?.(
        200,
        'miss',
        this.stats.combo,
        this.stats.maxCombo,
        this.stats.health
      );
    }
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

  private spawnSplash(laneIdx: number, dir: NoteDirection, isWarp = false): void {
    const slot = this.splashPool[this.splashCursor];
    this.splashCursor = (this.splashCursor + 1) % this.splashPool.length;
    const mod = this.getModchartOffset(laneIdx, true, this.songTimeMs - this.settings.audioOffsetMs);
    slot.active = true;
    slot.dir = dir;
    slot.elapsedMs = 0;
    slot.x = this.getPlayerLaneCenterX(laneIdx) + mod.dx;
    slot.y = this.getReceptorY() + mod.dy;
    slot.isWarp = isWarp;
  }

  private spawnPopup(rating: JudgementRating, combo: number, comboStr?: string): void {
    // On Your Mix ultra-wide combo popups, keep at most the newest 2 active popups so edge-to-edge digits stay crisp
    if (comboStr && comboStr.length > 24) {
      let activeCount = 0;
      for (const p of this.popupPool) {
        if (p.active) activeCount++;
      }
      if (activeCount >= 2) {
        let oldest: PopupSlot | null = null;
        for (const p of this.popupPool) {
          if (p.active && (!oldest || p.elapsedMs > oldest.elapsedMs)) oldest = p;
        }
        if (oldest) oldest.active = false;
      }
    }
    const slot = this.popupPool[this.popupCursor];
    this.popupCursor = (this.popupCursor + 1) % this.popupPool.length;
    slot.active = true;
    slot.rating = rating;
    slot.combo = combo;
    slot.comboStr = comboStr;
    slot.x = comboStr && comboStr.length > 24
      ? VIRTUAL_WIDTH * 0.5
      : VIRTUAL_WIDTH * 0.5 - 60 + (Math.random() - 0.5) * 24;
    slot.y = VIRTUAL_HEIGHT * 0.44;
    slot.vy = -210 - Math.random() * 40;
    slot.vx = comboStr && comboStr.length > 24 ? 0 : (Math.random() - 0.5) * 30;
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
      this.yourMixBgCursor = Math.floor(Math.max(0, this.songTimeMs) / 140) % this.yourMixBgFrames.length;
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

    // Cruel Whispers Oblivion (vorex) 3-Phase Worlds, Giant Vorex Hands, Flare Hazard, QTE & Freefall FX
    if (this.stage.id === 'vorex') {
      const imgs = this.stage.extraImages;
      const atlases = this.stage.extraAtlases;
      if (this.vorexPhase === 1) {
        const v1 = imgs?.get('v1_1');
        const v2 = imgs?.get('v1_2');
        const v3 = imgs?.get('v1_3');
        queue.push({
          zIndex: 10,
          draw: () => {
            if (v1) ctx.drawImage(v1, -80 - camScrollX * 0.12, -45 - camScrollY * 0.08, VIRTUAL_WIDTH + 160, VIRTUAL_HEIGHT + 90);
            if (v2) ctx.drawImage(v2, -60 - camScrollX * 0.25, -30 - camScrollY * 0.14, VIRTUAL_WIDTH + 120, VIRTUAL_HEIGHT + 60);
            if (v3) ctx.drawImage(v3, -40 - camScrollX * 0.4, -20 - camScrollY * 0.2, VIRTUAL_WIDTH + 80, VIRTUAL_HEIGHT + 40);
          },
        });
      } else if (this.vorexPhase === 2) {
        const bg = imgs?.get('v2_bg');
        const clocks = imgs?.get('v2_clocks');
        const ringBack = this.vorexBroken ? imgs?.get('v2_ringBackBroken') || imgs?.get('v2_ringBack') : imgs?.get('v2_ringBack');
        const plat = this.vorexBroken ? imgs?.get('v2_platBroken') || imgs?.get('v2_plat') : imgs?.get('v2_plat');
        const ringFront = this.vorexBroken ? imgs?.get('v2_ringFrontBroken') || imgs?.get('v2_ringFront') : imgs?.get('v2_ringFront');
        queue.push({
          zIndex: 10,
          draw: () => {
            if (bg) ctx.drawImage(bg, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
          },
        });
        if (clocks) {
          queue.push({
            zIndex: 85,
            draw: () => {
              ctx.save();
              ctx.translate(VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.42);
              ctx.rotate(this.songTimeMs * 0.00018);
              ctx.globalAlpha = 0.88;
              ctx.drawImage(clocks, -VIRTUAL_WIDTH * 0.46, -VIRTUAL_HEIGHT * 0.46, VIRTUAL_WIDTH * 0.92, VIRTUAL_HEIGHT * 0.92);
              ctx.restore();
            },
          });
        }
        queue.push({
          zIndex: 245,
          draw: () => {
            if (ringBack) {
              ctx.drawImage(ringBack, VIRTUAL_WIDTH * 0.5 - 390, VIRTUAL_HEIGHT * 0.48 - 250, 780, 500);
            }
            if (plat) {
              ctx.drawImage(plat, VIRTUAL_WIDTH * 0.5 - 260, VIRTUAL_HEIGHT * 0.61, 520, 148);
            }
          },
        });
        queue.push({
          zIndex: 270,
          draw: () => {
            if (ringFront) {
              ctx.drawImage(ringFront, VIRTUAL_WIDTH * 0.5 - 390, VIRTUAL_HEIGHT * 0.48 - 250, 780, 500);
            }
          },
        });
        // Giant Vorex Left & Right Hands + Sweeping Up-and-Down Vor Hand Hazard
        const leftHand = atlases?.get('vorexLeftHand');
        const rightHand = atlases?.get('vorexRightHand');
        const handGlowPink = imgs?.get('glowPink');
        if (leftHand || rightHand) {
          queue.push({
            zIndex: 275,
            draw: () => {
              const attackingHand = this.vorexAttack?.source === 'hand' && this.vorexAttack.active ? this.vorexAttack : null;
              if (leftHand) {
                const isAtk = attackingHand?.handSide === 'left';
                const frames = getFramesByPrefix(leftHand.frames, isAtk ? 'Attack2 instance 1' : 'Left hand  instance 1');
                const fList = frames.length > 0 ? frames : leftHand.frames;
                if (fList.length > 0) {
                  const fi = Math.floor(((isAtk ? attackingHand!.elapsedMs : this.songTimeMs) / 36) % fList.length);
                  const prog = isAtk ? Math.min(1, attackingHand!.elapsedMs / Math.max(1, attackingHand!.impactMs)) : 0;
                  const sweep = isAtk ? Math.max(0, Math.min(1, (prog - 0.55) / 0.45)) : 0;
                  const hx = isAtk
                    ? prog < 0.55
                      ? 220 + Math.sin(prog * 14) * 16
                      : 220 + Math.sin(sweep * Math.PI) * 520
                    : 250;
                  const targetY = attackingHand?.kind === 'duck' ? 470 : 575;
                  const hy = isAtk
                    ? (prog < 0.55 ? targetY - 25 + Math.sin(prog * 22) * 18 : targetY)
                    : 465 + Math.sin(this.songTimeMs * 0.0038) * 34;
                  if (isAtk && handGlowPink) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'screen';
                    ctx.globalAlpha = prog < 0.55 ? 0.35 + prog * 0.4 : 0.72;
                    ctx.drawImage(handGlowPink, hx - 140, hy - 140, 280, 280);
                    ctx.restore();
                  }
                  if (isAtk && prog < 0.65) {
                    ctx.save();
                    ctx.strokeStyle = 'rgba(232, 28, 255, 0.58)';
                    ctx.lineWidth = 4;
                    ctx.setLineDash([12, 10]);
                    ctx.beginPath();
                    ctx.moveTo(220, targetY);
                    ctx.lineTo(1060, targetY);
                    ctx.stroke();
                    ctx.restore();
                  }
                  drawSparrowFrame(ctx, leftHand.image, fList[fi], hx, hy, 0.6, 0.6, 'center', leftHand.sheetScale);
                }
              }
              if (rightHand) {
                const isAtk = attackingHand?.handSide === 'right';
                const frames = getFramesByPrefix(rightHand.frames, isAtk ? 'Attack 01 instance 1' : 'RightHand instance 1');
                const fList = frames.length > 0 ? frames : rightHand.frames;
                if (fList.length > 0) {
                  const fi = Math.floor(((isAtk ? attackingHand!.elapsedMs : this.songTimeMs) / 36) % fList.length);
                  const prog = isAtk ? Math.min(1, attackingHand!.elapsedMs / Math.max(1, attackingHand!.impactMs)) : 0;
                  const sweep = isAtk ? Math.max(0, Math.min(1, (prog - 0.55) / 0.45)) : 0;
                  const hx = isAtk
                    ? prog < 0.55
                      ? 1060 + Math.sin(prog * 14) * 16
                      : 1060 - Math.sin(sweep * Math.PI) * 520
                    : 1030;
                  const targetY = attackingHand?.kind === 'duck' ? 470 : 575;
                  const hy = isAtk
                    ? (prog < 0.55 ? targetY - 25 + Math.cos(prog * 22) * 18 : targetY)
                    : 465 + Math.cos(this.songTimeMs * 0.0038) * 34;
                  if (isAtk && handGlowPink) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'screen';
                    ctx.globalAlpha = prog < 0.55 ? 0.35 + prog * 0.4 : 0.72;
                    ctx.drawImage(handGlowPink, hx - 140, hy - 140, 280, 280);
                    ctx.restore();
                  }
                  if (isAtk && prog < 0.65) {
                    ctx.save();
                    ctx.strokeStyle = 'rgba(232, 28, 255, 0.58)';
                    ctx.lineWidth = 4;
                    ctx.setLineDash([12, 10]);
                    ctx.beginPath();
                    ctx.moveTo(1060, targetY);
                    ctx.lineTo(220, targetY);
                    ctx.stroke();
                    ctx.restore();
                  }
                  drawSparrowFrame(ctx, rightHand.image, fList[fi], hx, hy, 0.6, 0.6, 'center', rightHand.sheetScale);
                }
              }
            },
          });
        }
      } else {
        const v3bg = imgs?.get('v3_bg');
        const v3light = imgs?.get('v3_light');
        const speedAtlas = atlases?.get('speedlines');
        const dustAtlas = atlases?.get('vorexDust');
        queue.push({
          zIndex: 10,
          draw: () => {
            ctx.fillStyle = '#07051a';
            ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            if (v3bg) {
              const tileH = 1920;
              const yOff = -(this.vorexFallOffset % tileH);
              ctx.drawImage(v3bg, 0, yOff, VIRTUAL_WIDTH, tileH);
              ctx.drawImage(v3bg, 0, yOff + tileH, VIRTUAL_WIDTH, tileH);
            }
            if (speedAtlas) {
              const sFrames = getFramesByPrefix(speedAtlas.frames, 'tyhf instance 1');
              if (sFrames.length > 0) {
                const fi = Math.floor((Math.max(0, this.songTimeMs) / 40) % sFrames.length);
                ctx.save();
                ctx.globalAlpha = 0.34 + (this.vorexStageFxTier > 0 ? 0.18 : 0);
                drawSparrowFrame(ctx, speedAtlas.image, sFrames[fi], VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5, 1.05, 1.05, 'center', speedAtlas.sheetScale);
                ctx.restore();
              }
            }
            if (v3light) {
              ctx.save();
              ctx.globalAlpha = 0.28 + 0.1 * Math.sin(this.songTimeMs * 0.006);
              ctx.drawImage(v3light, 0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
              ctx.restore();
            }
          },
        });
        if (dustAtlas && dustAtlas.frames.length > 0) {
          queue.push({
            zIndex: 350,
            draw: () => {
              const fi = Math.floor((Math.max(0, this.songTimeMs) / 45) % dustAtlas.frames.length);
              ctx.save();
              ctx.globalAlpha = 0.42;
              drawSparrowFrame(ctx, dustAtlas.image, dustAtlas.frames[fi], VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.55, 1.1, 1.1, 'center', dustAtlas.sheetScale);
              ctx.restore();
            },
          });
        }
      }

      // Authentic Phase 1 Fireball Projectiles using real `Energy_flares` (Flare Yellow / Flare Pink) + `Flares` orbs + `GlowYellow`/`GlowPink` + `Light`
      const energyFlaresAtlas = atlases?.get('energyFlares');
      const vorexFlaresAtlas = atlases?.get('vorexFlares');
      const lightBurstImg = imgs?.get('lightImg');
      if (this.vorexAttack?.source === 'flare' && this.vorexAttack.active) {
        queue.push({
          zIndex: 820,
          draw: () => {
            const atk = this.vorexAttack!;
            const assetSpec = resolveVorexFireballAssets(atk.kind);
            const motion = computeVorexFireballMotion(atk.kind, atk.elapsedMs, atk.impactMs, atk.totalMs);
            const fx = motion.x;
            const fy = motion.y;
            const glowImg = imgs?.get(assetSpec.glowKey);

            // Crisp jump-lane / duck-lane telegraph rail across BF's high/low hit height during "bap... bap2... bap3!"
            ctx.save();
            const guideAlpha = motion.inWindup
              ? 0.34 + 0.42 * motion.windupProg
              : Math.max(0, 0.58 * (1 - motion.sweepProg));
            ctx.globalCompositeOperation = 'screen';
            ctx.strokeStyle = `rgba(${assetSpec.guideRgb}, ${guideAlpha})`;
            ctx.lineWidth = motion.inWindup ? 3 + motion.windupProg * 5 : 10 * (1 - motion.sweepProg * 0.5);
            ctx.setLineDash(motion.inWindup ? [18, 12] : []);
            ctx.beginPath();
            ctx.moveTo(485, assetSpec.laneY);
            ctx.lineTo(1260, assetSpec.laneY);
            ctx.stroke();
            ctx.restore();

            // Real GlowYellow.png / GlowPink.png backing aura
            if (glowImg) {
              const gSize = motion.inWindup ? 240 + motion.windupProg * 140 : 380;
              ctx.save();
              ctx.globalCompositeOperation = 'screen';
              ctx.globalAlpha = motion.inWindup ? 0.5 + 0.42 * motion.windupProg : 0.88 * (1 - motion.sweepProg * 0.35);
              ctx.drawImage(glowImg, fx - gSize * 0.5, fy - gSize * 0.5, gSize, gSize);
              ctx.restore();
            }

            // Starburst telegraph Light.png flash during windup beats
            if (lightBurstImg) {
              const burstAlpha = motion.inWindup
                ? Math.min(0.95, 0.35 + motion.windupProg * 0.6)
                : Math.max(0, 0.65 * (1 - motion.sweepProg));
              const burstSize = motion.inWindup ? 190 + motion.windupProg * 150 : 270;
              if (burstAlpha > 0.02) {
                ctx.save();
                ctx.globalCompositeOperation = 'screen';
                ctx.globalAlpha = burstAlpha;
                ctx.drawImage(lightBurstImg, fx - burstSize * 0.5, fy - burstSize * 0.5, burstSize, burstSize);
                ctx.restore();
              }
            }

            // Real streaking comet fireball sprite from `Energy_flares` (`Flare Pink instance 1` / `Flare Yellow instance 1`)
            if (motion.showStreak && energyFlaresAtlas) {
              const eFrames = getFramesByPrefix(energyFlaresAtlas.frames, assetSpec.energyPrefix);
              if (eFrames.length > 0) {
                const fi = Math.floor((atk.elapsedMs / 28) % eFrames.length);
                const fr = eFrames[fi];
                const streakGrow = motion.inWindup ? 0.45 : 1;
                const dw = fr.width * motion.energyScale * energyFlaresAtlas.sheetScale * streakGrow;
                const dh = fr.height * motion.energyScale * energyFlaresAtlas.sheetScale;
                ctx.save();
                ctx.globalAlpha = Math.max(0.35, 1 - motion.sweepProg * 0.2);
                // Tail trails left while comet nose aligns cleanly with the orb core
                ctx.drawImage(
                  energyFlaresAtlas.image,
                  fr.x,
                  fr.y,
                  fr.width,
                  fr.height,
                  fx - dw * 0.78,
                  fy - dh * 0.5,
                  dw,
                  dh
                );
                ctx.restore();
              }
            }

            // Swirling golden-orange / pink fire orb core from `Flares` (`FlareJump instance 1` / `FlareDuck instance 1`)
            if (vorexFlaresAtlas) {
              const orbFrames = getFramesByPrefix(vorexFlaresAtlas.frames, assetSpec.orbPrefix);
              if (orbFrames.length > 0) {
                const fi = Math.floor((atk.elapsedMs / 32) % orbFrames.length);
                const fr = orbFrames[fi];
                const dw = fr.width * motion.orbScale * vorexFlaresAtlas.sheetScale;
                const dh = fr.height * motion.orbScale * vorexFlaresAtlas.sheetScale;
                ctx.save();
                ctx.globalAlpha = motion.inWindup ? 0.72 + 0.28 * motion.windupProg : 0.96;
                ctx.drawImage(
                  vorexFlaresAtlas.image,
                  fr.x,
                  fr.y,
                  fr.width,
                  fr.height,
                  fx - dw * 0.5,
                  fy - dh * 0.5,
                  dw,
                  dh
                );
                ctx.restore();
              }
            }
          },
        });
      }

      // BF Scream Shockwave Overlay (Phase 3 climax)
      const screamAtlas = atlases?.get('bfScream');
      if (this.vorexScreamMs > 0 && screamAtlas) {
        const scFrames = getFramesByPrefix(screamAtlas.frames, 'Scream effect instance 1');
        if (scFrames.length > 0) {
          queue.push({
            zIndex: 845,
            draw: () => {
              const elapsed = 1100 - this.vorexScreamMs;
              const fi = Math.min(scFrames.length - 1, Math.floor((elapsed / 1100) * scFrames.length));
              drawSparrowFrame(ctx, screamAtlas.image, scFrames[fi], VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.5, 1.4, 1.4, 'center', screamAtlas.sheetScale);
            },
          });
        }
      }

      // Hold_Space / QTE_Final Sprite Overlay when Spacebar QTE is active (lower-center per mod screenshot!)
      if (this.vorexQte.mode) {
        const qteAtlas = atlases?.get(this.vorexQte.mode === 'mash' ? 'qteFinal' : 'holdSpace');
        if (qteAtlas) {
          const qFrames = getFramesByPrefix(qteAtlas.frames, 'MASH SPACE instance 1');
          const list = qFrames.length > 0 ? qFrames : qteAtlas.frames;
          if (list.length > 0) {
            queue.push({
              zIndex: 870,
              draw: () => {
                const fi = Math.floor((this.vorexQte.elapsedMs / 42) % list.length);
                drawSparrowFrame(ctx, qteAtlas.image, list[fi], VIRTUAL_WIDTH * 0.5, VIRTUAL_HEIGHT * 0.80, 0.62, 0.62, 'center', qteAtlas.sheetScale);
              },
            });
          }
        }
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
        this.stage.id === 'vorex'
          ? this.vorexPhase === 2
            ? [640, 650]
            : this.vorexPhase === 3
              ? [225, 515 + Math.sin(this.songTimeMs * 0.005) * 16]
              : [295, 745]
          : this.stage.id === 'bendyChase'
            ? [
                oppRenderSlot.position[0] + (1 - Math.min(1, this.visualHealth / 2)) * 165,
                oppRenderSlot.position[1] + Math.sin(this.songTimeMs * 0.015) * 14,
              ]
            : this.stage.id === 'sansHall' && this.sansBattleUI
              ? [VIRTUAL_WIDTH * 0.5, 420]
              : oppRenderSlot.position;
      const vorexOppScale =
        this.stage.id === 'vorex'
          ? this.vorexPhase === 2
            ? 0.85
            : this.vorexPhase === 3
              ? 0.55
              : 0.68
          : oppRenderSlot.scale;
      queue.push({
        zIndex: this.stage.id === 'vorex' && this.vorexPhase === 2 ? 120 : this.stage.id === 'sansHall' && this.sansBattleUI ? 220 : oppRenderSlot.zIndex ?? 200,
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
            vorexOppScale,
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
      const vorexJumpOffset = this.stage.id === 'vorex' ? this.vorexBfJumpY : 0;
      const chaseBfPos: [number, number] =
        this.stage.id === 'vorex'
          ? this.vorexPhase === 2
            ? [640, 595 + vorexJumpOffset]
            : this.vorexPhase === 3
              ? [640, 470 + Math.cos(this.songTimeMs * 0.0055) * 14]
              : [950, 735 + vorexJumpOffset]
          : this.stage.id === 'bendyChase'
            ? [
                chars.bf.position[0] - (1 - Math.min(1, this.visualHealth / 2)) * 90,
                chars.bf.position[1] + Math.sin(this.songTimeMs * 0.015 + 1.2) * 11,
              ]
            : this.stage.id === 'sansHall' && this.sansBattleUI
              ? [VIRTUAL_WIDTH * 0.5, 760]
              : chars.bf.position;
      const vorexBfScale =
        this.stage.id === 'vorex'
          ? this.vorexPhase === 2
            ? 0.78
            : this.vorexPhase === 3
              ? 0.82
              : 0.76
          : chars.bf.scale;
      queue.push({
        zIndex:
          this.stage.id === 'vorex' && this.vorexPhase === 2
            ? 260
            : this.stage.id === 'sansHall' && this.sansBattleUI
              ? 310
              : chars.bf.zIndex ?? 300,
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
            vorexBfScale,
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

    if (this.sserafimFlashAlpha > 0.01 || this.vorexFlashAlpha > 0.01) {
      const a = Math.max(this.sserafimFlashAlpha, this.vorexFlashAlpha);
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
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
      loaded.config.animations.find((a) => a.name === `${runtime.animName}-alt`) ||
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

    const bbCfg = this.beatBattleConfig?.enabled ? this.beatBattleConfig : null;
    const isCharSlot = runtime !== this.gfChar;
    const bbProfile = bbCfg && isCharSlot
      ? isPlayerSlot
        ? bbCfg.localProfile
        : bbCfg.opponentProfile
      : null;

    if (bbProfile && this.beatBattleEntranceMs < 1100) {
      const p = Math.min(1, Math.max(0, this.beatBattleEntranceMs / 950));
      const easeOut = 1 - Math.pow(1 - p, 3);
      if (bbProfile.entrance === 'drop') {
        ctx.translate(0, -480 * (1 - easeOut));
        if (p > 0.72) {
          ctx.save();
          ctx.strokeStyle = bbProfile.nameColor;
          ctx.globalAlpha = 1 - (p - 0.72) / 0.28;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(0, 0, 140 * p, 32 * p, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (bbProfile.entrance === 'glitch') {
        const jitterX = p < 0.85 ? (Math.sin(this.beatBattleEntranceMs * 0.19) * 38 * (1 - p)) : 0;
        ctx.translate(jitterX, 0);
        ctx.globalAlpha = 0.35 + 0.65 * easeOut;
      } else if (bbProfile.entrance === 'flame') {
        ctx.save();
        const flameR = 135 * (1 - p * 0.4);
        const fg = ctx.createRadialGradient(0, -140, 10, 0, -140, Math.max(12, flameR));
        fg.addColorStop(0, 'rgba(255, 190, 40, 0.7)');
        fg.addColorStop(0.6, 'rgba(255, 65, 20, 0.4)');
        fg.addColorStop(1, 'rgba(255, 20, 10, 0)');
        ctx.fillStyle = fg;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(0, -140, Math.max(12, flameR), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.scale(0.6 + 0.4 * easeOut, 0.6 + 0.4 * easeOut);
      } else if (bbProfile.entrance === 'spotlight') {
        ctx.save();
        ctx.fillStyle = bbProfile.nameColor || '#f9cf51';
        ctx.globalAlpha = 0.28 * (1 - p);
        ctx.beginPath();
        ctx.moveTo(-110, 0);
        ctx.lineTo(110, 0);
        ctx.lineTo(50, -640);
        ctx.lineTo(-50, -640);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = easeOut;
      }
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
        const snapIdleOnBeat = this.stage?.id === 'vorex' && runtime === this.bfChar && runtime.animName === 'idle';
        const idx = animDef?.looped && !snapIdleOnBeat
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

    if (bbProfile) {
      const floatY = screenY - 375 * camZ;
      ctx.save();
      ctx.font = `900 ${Math.round(18 * camZ)}px ${bbProfile.nameFont || 'Fredoka, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const displayLabel = bbProfile.groupTag
        ? `[${bbProfile.groupTag}] ${bbProfile.name}`
        : bbProfile.name;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090710';
      ctx.strokeText(displayLabel, screenX, floatY);
      ctx.fillStyle = bbProfile.nameColor || '#31b0d1';
      ctx.fillText(displayLabel, screenX, floatY);

      const emoteState = isPlayerSlot ? this.beatBattlePlayerEmote : this.beatBattleOppEmote;
      if (emoteState) {
        const emoteDef = BEAT_BATTLE_EMOTES.find((em) => em.id === emoteState.id);
        if (emoteDef) {
          const popScale = Math.min(1.15, 0.6 + (2600 - emoteState.remainingMs) / 220);
          const bx = screenX;
          const by = floatY - 52 * camZ;
          ctx.translate(bx, by);
          ctx.scale(popScale * camZ, popScale * camZ);
          ctx.fillStyle = 'rgba(18, 14, 30, 0.92)';
          ctx.strokeStyle = emoteDef.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(-54, -22, 108, 42, 14);
          ctx.fill();
          ctx.stroke();
          ctx.font = '700 20px sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${emoteDef.emoji} ${emoteDef.label}`, 0, 0);
        }
      }
      ctx.restore();
    }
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
    if (
      this.cachedLaneKeyCount !== this.activeKeyCount ||
      this.cachedLanePreset !== this.settings.keybindPreset
    ) {
      this.cachedLaneKeyCount = this.activeKeyCount;
      this.cachedLanePreset = this.settings.keybindPreset;
      this.cachedDirs = buildMultiKeyDirections(this.activeKeyCount);
      this.cachedLaneSpecs = getKeyLaneSpecs(this.activeKeyCount, this.settings.keybindPreset);
    }
    const dirs = this.cachedDirs;
    const laneSpecs = this.cachedLaneSpecs;
    const diamondSize = 74 * noteScale;
    const useEkSkin = this.activeKeyCount !== 4 && Boolean(ekAtlas);
    const hasModchart =
      (this.settings.modchartPreset && this.settings.modchartPreset !== 'none') || this.brokenFlyingNotes;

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

    // 0. SoniBuild36 Your Mix hyper-dense 21..5,484,094,245 (128 lanes) & Ultra-Nines 999...9 (512× 1px laser lanes)
    const isHyperYourMix = Boolean(this.chart?.yourMixMode && this.activeKeyCount > 20);
    const isSinglePixelYourMix = Boolean(
      this.chart?.yourMixMode && this.activeKeyCount > YOUR_MIX_STANDARD_ENGINE_LANES
    );
    const isHyper5252 = Boolean(
      isSinglePixelYourMix &&
        (this.chart?.isHyper5252 ||
          this.chart?.displayBpm === '3,290,456,547,000' ||
          /\(5,?252\s*d(?:igits)?/i.test(this.chart?.displayKeysCount || ''))
    );
    const isSubpixel777 = Boolean(
      isSinglePixelYourMix &&
        !isHyper5252 &&
        (this.chart?.displayBpm === '164,522,827,350' ||
          /\(777\s*d(?:igits)?/i.test(this.chart?.displayKeysCount || '') ||
          (this.chart?.displayKeysCount && this.chart.displayKeysCount.length >= 700))
    );
    const activeHyperMech: FnfModMechanic | null = isHyper5252
      ? pickModMechanicAtTime(Math.max(0, effectiveTimeMs), 950)
      : null;
    const pixelKeySize = isHyper5252 ? 0.5 : isSubpixel777 ? 0.65 : 1;
    if (this.chart?.yourMixMode) {
      const hyperColors = ['#c24b99', '#00ffff', '#12fa05', '#f9393f', '#facc15', '#ff2a4d', '#a855f7'];
      const renderMicroKeyRail = (baseX: number, timers: number[], isPlayerRail: boolean) => {
        const railSpan = Math.max(220, (this.activeKeyCount - 1) * metrics.spacing);
        const padX = isSinglePixelYourMix ? 6 : isHyperYourMix ? 14 : 21;
        const railW = railSpan + padX * 2;
        const startX = baseX - padX;
        const boxTop = receptorY - (isSinglePixelYourMix ? 7 : isHyperYourMix ? 32 : 19);
        const boxH = isSinglePixelYourMix ? 14 : isHyperYourMix ? 64 : 38;

        ctx.save();
        ctx.fillStyle = isSinglePixelYourMix
          ? 'rgba(8, 0, 4, 0.92)'
          : isHyperYourMix
            ? 'rgba(14, 2, 8, 0.86)'
            : 'rgba(18, 2, 8, 0.72)';
        ctx.fillRect(startX - 4, boxTop, railW + 8, boxH);
        ctx.strokeStyle = isSinglePixelYourMix
          ? 'rgba(255, 42, 77, 0.95)'
          : isHyperYourMix
            ? 'rgba(239, 68, 68, 0.85)'
            : 'rgba(220, 38, 38, 0.55)';
        ctx.lineWidth = isSinglePixelYourMix ? 1 : isHyperYourMix ? 2 : 1.5;
        ctx.strokeRect(startX - 4, boxTop, railW + 8, boxH);

        if (isSinglePixelYourMix) {
          // Pre-bake 512x true 1px / 0.65px subpixel receptor dots once -> 1 drawImage() per frame + subpixel active ticks (120 FPS!)
          if (!hasModchart && typeof document !== 'undefined') {
            const sig = `${this.activeKeyCount}:${railW.toFixed(1)}:${metrics.spacing.toFixed(3)}:${isHyper5252 ? '5252' : isSubpixel777 ? '777' : '9s'}`;
            if (!this.yourMixStaticRailCanvas || this.yourMixRailSig !== sig) {
              const rc = document.createElement('canvas');
              rc.width = Math.max(4, Math.ceil(railW));
              rc.height = 12;
              const rctx = rc.getContext('2d');
              if (rctx) {
                for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
                  const lx = padX + laneIdx * metrics.spacing;
                  rctx.fillStyle = laneIdx % 4 === 0 ? '#ff2a4d' : laneIdx % 2 === 0 ? '#dc2626' : '#991b1b';
                  rctx.fillRect(lx, 6 - pixelKeySize * 0.5, pixelKeySize, pixelKeySize);
                }
                this.yourMixStaticRailCanvas = rc;
                this.yourMixRailSig = sig;
              }
            }
            if (this.yourMixStaticRailCanvas) {
              ctx.drawImage(this.yourMixStaticRailCanvas, Math.round(startX), Math.round(receptorY - 6));
            }
            ctx.fillStyle = '#ffffff';
            for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
              if (timers[laneIdx] > 0 || (isPlayerRail && this.heldDirs[laneIdx])) {
                const lx = baseX + laneIdx * metrics.spacing;
                ctx.fillRect(lx, receptorY - pixelKeySize, pixelKeySize, pixelKeySize * 2);
              }
            }
          } else {
            for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
              const mod = hasModchart ? this.getModchartOffset(laneIdx, isPlayerRail, effectiveTimeMs) : null;
              const lx = baseX + laneIdx * metrics.spacing + (mod ? mod.dx : 0);
              const ly = receptorY + (mod ? mod.dy : 0);
              const active = timers[laneIdx] > 0 || (isPlayerRail && this.heldDirs[laneIdx]);
              ctx.fillStyle = active ? '#ffffff' : laneIdx % 4 === 0 ? '#ff2a4d' : laneIdx % 2 === 0 ? '#dc2626' : '#991b1b';
              ctx.fillRect(lx, ly - pixelKeySize * 0.5, pixelKeySize, active ? pixelKeySize * 2 : pixelKeySize);
            }
          }
        } else if (isHyperYourMix) {
          // Fast background micro-key glow rails conveying multi-billion key density without 2,000+ fillRects
          const tierOffsets = [-22, -13, 13, 22];
          ctx.fillStyle = 'rgba(248, 113, 113, 0.28)';
          for (let r = 0; r < tierOffsets.length; r++) {
            ctx.fillRect(startX + 4, receptorY + tierOffsets[r] - 1, railW - 8, 2);
          }

          // Draw all 21..128 genuine engine lanes evenly across the hyper-array
          const bladeW = Math.max(1.8, Math.min(8, metrics.spacing * 0.74));
          for (let laneIdx = 0; laneIdx < this.activeKeyCount; laneIdx++) {
            const mod = hasModchart ? this.getModchartOffset(laneIdx, isPlayerRail, effectiveTimeMs) : null;
            const lx = baseX + laneIdx * metrics.spacing + (mod ? mod.dx : 0);
            const ly = receptorY + (mod ? mod.dy : 0);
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
        const keyBadge = isHyper5252
          ? `5,252-DIGIT KEYS (5 & 2s · ${this.activeKeyCount}× 0.5PX · 20×BPM · ${FNF_MOD_MECHANICS_COUNT}M · 120d NOTES)`
          : isSubpixel777
            ? `777-DIGIT KEYS (${this.activeKeyCount}× 0.65PX · 3× · 90d NOTES)`
            : isSinglePixelYourMix
              ? `999...9 KEYS (${this.activeKeyCount}× 1PX DOTS · 70d NOTES)`
              : `${this.chart?.displayKeysCount || '5,484,094,245'} KEYS (${this.activeKeyCount} LANES · 60d NOTES)`;
        ctx.fillText(
          keyBadge,
          startX + railW * 0.5,
          this.settings.downscroll ? receptorY + (isSinglePixelYourMix ? 18 : isHyperYourMix ? 44 : 32) : receptorY - (isSinglePixelYourMix ? 16 : isHyperYourMix ? 38 : 25)
        );
        ctx.restore();
      };

      if (!this.settings.middlescroll) {
        renderMicroKeyRail(this.getOpponentLaneCenterX(0), this.oppConfirmTimers, false);
      }
      renderMicroKeyRail(this.getPlayerLaneCenterX(0), this.playerConfirmTimers, true);
    }

    const isVorexSkin = this.stage?.id === 'vorex' && !isHyperYourMix;
    const vorexNotesAtlas = isVorexSkin ? this.stage?.extraAtlases?.get('vorexNotes') : undefined;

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

          if (isVorexSkin && vorexNotesAtlas && !isDiamond) {
            const vPrefix = timer > 0 ? VOREX_STRUM_CONFIRM_PREFIXES[dir] : VOREX_STRUM_STATIC_PREFIXES[dir];
            const vFrames = getFramesByPrefix(vorexNotesAtlas.frames, vPrefix);
            const vFrame = vFrames[Math.min(vFrames.length - 1, Math.floor((160 - timer) / 35))] || vFrames[0];
            if (vFrame) {
              ctx.save();
              ctx.globalAlpha = 0.88;
              drawSparrowFrame(ctx, vorexNotesAtlas.image, vFrame, x, y, noteScale, noteScale, 'center', vorexNotesAtlas.sheetScale);
              ctx.restore();
              continue;
            }
          }
          if (isVorexSkin && !isDiamond) {
            this.drawVorexArrow(ctx, x, y, dir, noteScale, timer > 0 ? 'confirm' : 'receptor', 0.95);
            continue;
          }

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

        if (isVorexSkin && vorexNotesAtlas && !isDiamond) {
          const vPrefix =
            confirmTimer > 0
              ? VOREX_STRUM_CONFIRM_PREFIXES[dir]
              : held
                ? VOREX_STRUM_PRESS_PREFIXES[dir]
                : VOREX_STRUM_STATIC_PREFIXES[dir];
          const vFrames = getFramesByPrefix(vorexNotesAtlas.frames, vPrefix);
          const vFrame =
            confirmTimer > 0
              ? vFrames[Math.min(vFrames.length - 1, Math.floor((160 - confirmTimer) / 35))] || vFrames[0]
              : vFrames[0];
          if (vFrame) {
            drawSparrowFrame(ctx, vorexNotesAtlas.image, vFrame, x, y, noteScale, noteScale, 'center', vorexNotesAtlas.sheetScale);
            continue;
          }
        }
        if (isVorexSkin && !isDiamond) {
          this.drawVorexArrow(
            ctx,
            x,
            y,
            dir,
            noteScale,
            confirmTimer > 0 ? 'confirm' : held ? 'pressed' : 'receptor',
            1
          );
          continue;
        }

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

    // 2. Draw Incoming Notes + Sustain Trails (per-strumline ScrollSpeed support + 1px laser notes for 512-lane Your Mix)
    const speedOverride = this.settings.scrollSpeedOverride;
    const rawPlayerSpeed = speedOverride > 0 ? speedOverride : this.playerScrollSpeed;
    const rawOppSpeed = speedOverride > 0 ? speedOverride : this.opponentScrollSpeed;
    const yourMixFallbackSpeed = isHyper5252
      ? activeHyperMech?.effect === 'speedSurge'
        ? 7.2
        : 6.0
      : isSinglePixelYourMix
        ? 4.8
        : 4.2;
    const playerSpeed =
      this.chart?.yourMixMode && speedOverride <= 0 && rawPlayerSpeed >= 500
        ? yourMixFallbackSpeed
        : rawPlayerSpeed;
    const oppSpeed =
      this.chart?.yourMixMode && speedOverride <= 0 && rawOppSpeed >= 500
        ? yourMixFallbackSpeed
        : rawOppSpeed;
    const scrollSign = this.settings.downscroll ? -1 : 1;

    if (notesAtlas) {
      const nowPerf = performance.now();
      const largeSorted = this.notes.length > 2500;
      const startNoteIdx = largeSorted ? Math.max(0, this.firstActiveNoteIdx - 32) : 0;
      const lookaheadMs = isHyper5252 ? 460 : isSubpixel777 ? 560 : isSinglePixelYourMix ? 700 : 2400;
      const hyperColors = isHyper5252
        ? ['#ec4899', '#22d3ee', '#fde047', '#ff2a6d', '#a855f7', '#34d399', '#ffffff']
        : ['#ff5cff', '#00ffff', '#39ff14', '#ff3b5c', '#fde047', '#ffffff', '#c084fc'];
      const notePxSize = isHyper5252 ? 0.65 : isSubpixel777 ? 0.85 : 1;
      const notePxHalf = notePxSize * 0.5;
      // Track active visible note counts per side to drive the screen-overflowing hyper-note tsunami strictly on live singing
      let visiblePlayerNotes = 0;
      let visibleOppNotes = 0;
      // Batch 1px / subpixel Your Mix notes by color so we switch fillStyle at most 8 times per frame (locked 120 FPS!)
      const pxBuckets: number[][] | null = isSinglePixelYourMix
        ? Array.from({ length: hyperColors.length + 1 }, () => [])
        : null;
      for (let i = startNoteIdx; i < this.notes.length; i++) {
        const note = this.notes[i];
        if (largeSorted && note.timeMs - effectiveTimeMs > lookaheadMs) break;
        if (note.sustainCompleted) continue;
        if (note.hit && note.sustainLengthMs <= 0) continue;
        if (this.settings.middlescroll && !note.isPlayer) continue;
        if (note.isPlayer) visiblePlayerNotes++;
        else visibleOppNotes++;

        const pxPerMs = 0.45 * (note.isPlayer ? playerSpeed : oppSpeed);
        if (pxPerMs >= 1000) continue;

        const localLane = Math.max(
          0,
          Math.min(this.activeKeyCount - 1, note.isPlayer ? note.lane : note.lane - this.activeKeyCount)
        );
        const mod = hasModchart ? this.getModchartOffset(localLane, note.isPlayer, effectiveTimeMs) : null;
        const baseReceptorY = receptorY + (mod ? mod.dy : 0);

        const timeDiff = note.timeMs - effectiveTimeMs;
        const headY = baseReceptorY + timeDiff * pxPerMs * scrollSign;
        const tailDiff = note.timeMs + note.sustainLengthMs - effectiveTimeMs;
        const tailY = baseReceptorY + tailDiff * pxPerMs * scrollSign;

        const minY = Math.min(headY, tailY);
        const maxY = Math.max(headY, tailY);
        if (maxY < -140 || minY > VIRTUAL_HEIGHT + 140) continue;

        const laneX =
          (note.isPlayer
            ? metrics.playerBaseX + localLane * metrics.spacing
            : metrics.opponentBaseX + localLane * metrics.spacing) + (mod ? mod.dx : 0);

        // True single-pixel (1x1) / subpixel (0.75x0.75) notes — queued into color buckets
        if (isSinglePixelYourMix && pxBuckets) {
          if (!note.hit) {
            const bIdx = isHazardMineKind(note.kind) ? hyperColors.length : localLane % hyperColors.length;
            pxBuckets[bIdx].push(laneX, headY);
          }
          continue;
        }

        const spec = laneSpecs[localLane];
        const isDiamond = Boolean(spec?.isCenterDiamond);
        const ekColor = spec?.ekColorName || 'purple';
        const hue = spec?.hueRotateDeg || 0;

        // Draw Sustain Tail (supports authentic Oblivion NOTE_assets holds)
        if (note.sustainLengthMs > 0) {
          const startY = note.holding ? baseReceptorY : headY;
          const spanPx = Math.abs(tailY - startY);
          const useVorexNotes = isVorexSkin && Boolean(vorexNotesAtlas) && !useEkSkin && !isDiamond;
          const pieceSource =
            useEkSkin && ekAtlas ? ekAtlas : useVorexNotes ? vorexNotesAtlas! : notesAtlas;
          const pieceFrames =
            useEkSkin && ekAtlas
              ? getFramesByPrefix(ekAtlas.frames, `${ekColor} hold piece`)
              : useVorexNotes
                ? getFramesByPrefix(vorexNotesAtlas!.frames, VOREX_HOLD_PIECE_PREFIXES[note.direction])
                : getFramesByPrefix(notesAtlas.frames, HOLD_PIECE_PREFIXES[note.direction]);
          const endFrames =
            useEkSkin && ekAtlas
              ? getFramesByPrefix(ekAtlas.frames, `${ekColor} hold end`)
              : useVorexNotes
                ? getFramesByPrefix(vorexNotesAtlas!.frames, VOREX_HOLD_END_PREFIXES[note.direction])
                : getFramesByPrefix(notesAtlas.frames, HOLD_END_PREFIXES[note.direction]);
          if (pieceFrames[0] && spanPx > 6) {
            const pf = pieceFrames[0];
            const pieceW = pf.width * noteScale * pieceSource.sheetScale;
            const endH = endFrames[0] ? endFrames[0].height * noteScale * pieceSource.sheetScale : 28;
            const bodyLen = Math.max(0, spanPx - endH * 0.5 + 3);

            ctx.save();
            ctx.globalAlpha = note.missed ? 0.35 : note.isPlayer ? 0.72 : 0.62;
            if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
            const drawTop = this.settings.downscroll ? startY - bodyLen : startY;
            if (bodyLen > 1) {
              ctx.drawImage(
                pieceSource.image,
                pf.x,
                pf.y + 1,
                pf.width,
                Math.max(1, pf.height - 2),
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

        // Draw Note Head (Your Mix red-tinted shaking random sprites, Oblivion real NOTE_assets / WARPNOTE_assets, EK, & Mechanics)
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
          } else if ((note.kind || '').toLowerCase().includes('warp')) {
            const warpAtlas = this.stage?.extraAtlases?.get('warpNotes');
            const warpColors = ['purple', 'blue', 'green', 'red'];
            const wFrames = warpAtlas
              ? getFramesByPrefix(warpAtlas.frames, warpColors[note.direction] || 'purple')
              : [];
            const wf = wFrames.length > 0 ? wFrames[Math.floor((effectiveTimeMs / 42) % wFrames.length)] : undefined;
            if (warpAtlas && wf) {
              const warpSc = noteScale * 0.72;
              drawSparrowFrame(ctx, warpAtlas.image, wf, laneX, headY, warpSc, warpSc, 'center', warpAtlas.sheetScale);
            } else {
              this.drawVorexArrow(ctx, laneX, headY, note.direction, noteScale, 'warp', note.missed ? 0.35 : 1);
            }
          } else if (isVorexSkin && vorexNotesAtlas && !isDiamond) {
            const vNoteFrames = getFramesByPrefix(vorexNotesAtlas.frames, VOREX_NOTE_PREFIXES[note.direction]);
            const vnf = vNoteFrames[0];
            if (vnf) {
              drawSparrowFrame(ctx, vorexNotesAtlas.image, vnf, laneX, headY, noteScale, noteScale, 'center', vorexNotesAtlas.sheetScale);
            }
          } else if (isVorexSkin && !isDiamond) {
            this.drawVorexArrow(ctx, laneX, headY, note.direction, noteScale, 'note', note.missed ? 0.35 : note.isPlayer ? 1 : 0.9);
          } else {
            const noteFrames = getFramesByPrefix(notesAtlas.frames, NOTE_PREFIXES[note.direction]);
            const nf = noteFrames[0];
            if (nf) {
              if (hue) ctx.filter = `hue-rotate(${hue}deg)`;
              drawSparrowFrame(ctx, notesAtlas.image, nf, laneX, headY, noteScale, noteScale, 'center');
            }
          }

          if ((note.kind || '').toLowerCase().includes('warp') && !this.stage?.extraAtlases?.get('warpNotes')) {
            ctx.strokeStyle = '#d946ef';
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(laneX, headY, 37 * noteScale, 0, Math.PI * 2);
            ctx.stroke();
          } else if (note.kind === 'hurt' || note.kind === 'mine') {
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

      // Screen-overflowing pixel-note tsunami for SoniBuild36 Your Mix — literally bursts past left, right, top & bottom borders at 120 FPS!
      if (this.chart?.yourMixMode && this.songStarted) {
        const tier: '5252' | '777' | '9s' | 'std' = isHyper5252
          ? '5252'
          : isSubpixel777
            ? '777'
            : isSinglePixelYourMix
              ? '9s'
              : 'std';
        const targetPlayerFlood = visiblePlayerNotes > 0 ? Math.min(1, 0.45 + visiblePlayerNotes / 60) : 0;
        const targetOppFlood =
          !this.settings.middlescroll && visibleOppNotes > 0 ? Math.min(1, 0.45 + visibleOppNotes / 60) : 0;
        this.yourMixPlayerFlood += (targetPlayerFlood - this.yourMixPlayerFlood) * (targetPlayerFlood > this.yourMixPlayerFlood ? 0.35 : 0.14);
        this.yourMixOppFlood += (targetOppFlood - this.yourMixOppFlood) * (targetOppFlood > this.yourMixOppFlood ? 0.35 : 0.14);

        const overflowTile = this.getOrBuildYourMixOverflowTile(tier);
        if (overflowTile && (this.yourMixPlayerFlood > 0.02 || this.yourMixOppFlood > 0.02)) {
          const tileW = overflowTile.width;
          const tileH = overflowTile.height;
          const baseAlpha = tier === '5252' ? 0.86 : tier === '777' ? 0.78 : tier === '9s' ? 0.70 : 0.54;
          const railSpan = Math.max(220, (this.activeKeyCount - 1) * metrics.spacing);
          const railPadX = isSinglePixelYourMix ? 6 : isHyperYourMix ? 14 : 21;
          const railW = railSpan + railPadX * 2;
          const streamTopY = this.settings.downscroll ? 4 : Math.max(0, receptorY);
          const streamH = this.settings.downscroll
            ? Math.max(40, receptorY - 4)
            : Math.max(40, VIRTUAL_HEIGHT - receptorY);

          // Keep the crisp black-MIDI neon pixel-note waterfall strictly INSIDE each on-screen key rail!
          const drawContainedRailStream = (baseX: number, flood: number, speedMult: number, seedOffset: number) => {
            if (flood <= 0.02) return;
            const clampedLeft = Math.max(6, Math.round(baseX - railPadX));
            const clampedRight = Math.min(VIRTUAL_WIDTH - 6, Math.round(baseX - railPadX + railW));
            const destW = clampedRight - clampedLeft;
            if (destW <= 4) return;
            const rawScroll = (effectiveTimeMs * 0.48 * speedMult * (tier === '5252' ? 1.55 : 1.18) + seedOffset) * -scrollSign;
            const offY = Math.round(((rawScroll % tileH) + tileH) % tileH);
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.beginPath();
            ctx.rect(clampedLeft, streamTopY, destW, streamH);
            ctx.clip();
            ctx.globalAlpha = Math.min(0.9, baseAlpha * flood);
            const xShift = Math.round(seedOffset % tileW);
            for (let tx = clampedLeft - xShift; tx < clampedLeft + destW; tx += tileW) {
              ctx.drawImage(overflowTile, tx, offY - tileH);
              ctx.drawImage(overflowTile, tx, offY);
              ctx.drawImage(overflowTile, tx, offY + tileH);
            }
            ctx.restore();
            // Subtle crisp rail border glow keeping the keys cleanly framed on screen
            ctx.save();
            ctx.globalAlpha = Math.min(0.85, 0.55 * flood);
            ctx.fillStyle = tier === '5252' ? '#ff2a9d' : '#ff5cff';
            ctx.fillRect(clampedLeft, receptorY - 2, destW, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(clampedLeft, receptorY - 0.75, destW, 1.5);
            ctx.restore();
          };

          if (this.yourMixOppFlood > 0.02) {
            drawContainedRailStream(this.getOpponentLaneCenterX(0), this.yourMixOppFlood, oppSpeed, 0);
          }
          if (this.yourMixPlayerFlood > 0.02) {
            drawContainedRailStream(this.getPlayerLaneCenterX(0), this.yourMixPlayerFlood, playerSpeed, 241);
          }
        }
      }

      if (pxBuckets) {
        for (let b = 0; b < hyperColors.length; b++) {
          const pts = pxBuckets[b];
          if (pts.length === 0) continue;
          ctx.fillStyle = hyperColors[b] || '#ff2a4d';
          for (let j = 0; j < pts.length; j += 2) {
            ctx.fillRect(pts[j] - notePxHalf, pts[j + 1] - notePxHalf, notePxSize, notePxSize);
          }
        }
        const minePts = pxBuckets[hyperColors.length];
        if (minePts && minePts.length > 0) {
          ctx.fillStyle = '#ff00dd';
          for (let j = 0; j < minePts.length; j += 2) {
            ctx.fillRect(minePts[j] - 0.65, minePts[j + 1] - 0.65, 1.3, 1.3);
          }
        }
      }
    }

    // 3. Draw Note Splashes (uses authentic Oblivion `noteSplashes` + `WARPnoteSplashes`)
    const warpSplashAtlas = this.stage?.extraAtlases?.get('warpSplashes');
    const vorexSplashAtlas = isVorexSkin ? this.stage?.extraAtlases?.get('vorexSplashes') : undefined;
    const warpSplashPrefixes = ['note splash purple ', 'note splash blue ', 'note splash green ', 'note splash red '];
    if (this.assets.splashesAtlas || warpSplashAtlas || vorexSplashAtlas) {
      const sa = this.assets.splashesAtlas;
      const splashScale = noteScale * 0.95;
      for (const s of this.splashPool) {
        if (!s.active) continue;
        const useWarp = Boolean(warpSplashAtlas && s.isWarp);
        const useVorex = Boolean(isVorexSkin && vorexSplashAtlas && !s.isWarp);
        const activeAtlas = useWarp ? warpSplashAtlas! : useVorex ? vorexSplashAtlas! : sa;
        if (!activeAtlas) continue;
        const frames = useWarp
          ? getFramesByPrefix(activeAtlas.frames, warpSplashPrefixes[s.dir] || warpSplashPrefixes[0])
          : useVorex
            ? getFramesByPrefix(activeAtlas.frames, VOREX_SPLASH_PREFIXES[s.dir] || VOREX_SPLASH_PREFIXES[0])
            : getFramesByPrefix(activeAtlas.frames, SPLASH_PREFIXES[s.dir]);
        if (frames.length === 0) continue;
        const idx = Math.min(frames.length - 1, Math.floor((s.elapsedMs / 280) * frames.length));
        ctx.save();
        ctx.globalAlpha = 0.88;
        drawSparrowFrame(ctx, activeAtlas.image, frames[idx], s.x, s.y, splashScale, splashScale, 'center', activeAtlas.sheetScale);
        ctx.restore();
      }
    }

    // 4. Draw Judgement & Combo Popups (suppressed mid-screen on Oblivion; displayed centered under top bar)
    if (!isVorexSkin) {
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
        const hasBigCombo = Boolean(p.comboStr && p.comboStr !== '0');
        if (hasBigCombo || p.combo >= 3) {
          const digits = (hasBigCombo ? p.comboStr! : String(p.combo)).padStart(3, '0');
          // Keep full punchy FNF sprite size on Your Mix so 60..120-digit combos literally shoot straight off BOTH screen edges!
          const digitScale = hasBigCombo
            ? 0.46
            : digits.length > 6
              ? Math.max(0.16, (0.44 * 6) / digits.length)
              : 0.44;
          const kernPx = 3 * (digitScale / 0.44);
          let totalW = 0;
          for (let di = 0; di < digits.length; di++) {
            const dImg = this.assets.numImgs[digits.charCodeAt(di) - 48];
            totalW += dImg ? dImg.width * digitScale - kernPx : 22 * (digitScale / 0.44);
          }
          let dx = p.x - totalW * 0.5;
          const dy = p.y + 52;
          for (let di = 0; di < digits.length; di++) {
            const dImg = this.assets.numImgs[digits.charCodeAt(di) - 48];
            if (dImg) {
              const dw = dImg.width * digitScale;
              const dh = dImg.height * digitScale;
              // Horizontal viewport culling so even 120+ digit overflowing combos render effortlessly at 120 FPS
              if (dx + dw >= -80 && dx <= VIRTUAL_WIDTH + 80) {
                ctx.drawImage(dImg, dx, dy, dw, dh);
              }
              dx += dw - kernPx;
            }
          }
        }
        ctx.restore();
      }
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

    // 5b. Lightweight active 180-mod mechanic atmospheric accent (5,252-digit Your Mix tier)
    if (activeHyperMech) {
      const pulse = 0.5 + 0.5 * Math.sin(effectiveTimeMs * 0.014);
      ctx.save();
      if (activeHyperMech.effect === 'speedlines') {
        ctx.strokeStyle = activeHyperMech.color;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let s = 0; s < 14; s++) {
          const sx = ((s * 97 + Math.floor(effectiveTimeMs * 0.45)) % VIRTUAL_WIDTH);
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, VIRTUAL_HEIGHT);
        }
        ctx.stroke();
      } else if (activeHyperMech.effect === 'chromatic') {
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.3 + pulse * 0.2;
        ctx.strokeStyle = '#22d3ee';
        ctx.strokeRect(4, 4, VIRTUAL_WIDTH - 8, VIRTUAL_HEIGHT - 8);
        ctx.strokeStyle = '#ec4899';
        ctx.strokeRect(10, 10, VIRTUAL_WIDTH - 20, VIRTUAL_HEIGHT - 20);
      } else if (
        activeHyperMech.effect === 'vignette' ||
        activeHyperMech.effect === 'spotlight' ||
        activeHyperMech.effect === 'heartbeat'
      ) {
        ctx.strokeStyle = activeHyperMech.color;
        ctx.globalAlpha = 0.16 + pulse * 0.16;
        ctx.lineWidth = 22;
        ctx.strokeRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      } else if (
        activeHyperMech.effect === 'flashPulse' ||
        activeHyperMech.effect === 'hueShift' ||
        activeHyperMech.effect === 'invertTint'
      ) {
        ctx.fillStyle = activeHyperMech.color;
        ctx.globalAlpha = 0.06 + pulse * 0.06;
        ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
      } else {
        ctx.strokeStyle = activeHyperMech.color;
        ctx.globalAlpha = 0.28 + pulse * 0.2;
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, VIRTUAL_WIDTH - 4, VIRTUAL_HEIGHT - 4);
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

    // 7. Draw Health Bar + Bopping Icons + Cruel Whispers Oblivion HUD
    if (this.stage?.id === 'vorex') {
      this.renderVorexHud(ctx);
    }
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
          const eyeImg = this.chart?.yourMixMode
            ? this.oppChar?.loaded?.staticImage || this.stage.extraImages?.get('yourmixEye') || null
            : null;
          ctx.save();
          if (eyeImg && eyeImg.naturalWidth > 0) {
            // Your Mix jumpscare: exact same 50 FPS Javier.exe Sparrow rig, timing & shake with the eye sprite swapped in
            const pose = computeEyeJumpscarePose(fr, fi, frames.length, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            if (pose.backdropAlpha > 0.01) {
              ctx.fillStyle = `rgba(6, 0, 2, ${pose.backdropAlpha.toFixed(3)})`;
              ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            }
            ctx.save();
            ctx.translate(pose.cx, pose.cy);
            ctx.rotate(pose.rotationRad);
            // Subtle horror contrast/crimson aberration ghost during the full-screen scream frames
            if (pose.isFullScream) {
              ctx.save();
              ctx.globalAlpha = 0.42;
              ctx.translate(-14, 6);
              ctx.drawImage(eyeImg, -pose.drawW * 0.52, -pose.drawH * 0.52, pose.drawW * 1.04, pose.drawH * 1.04);
              ctx.restore();
            }
            ctx.drawImage(eyeImg, -pose.drawW * 0.5, -pose.drawH * 0.5, pose.drawW, pose.drawH);
            ctx.restore();
            if (pose.redFlashAlpha > 0.01) {
              ctx.fillStyle = `rgba(220, 12, 34, ${pose.redFlashAlpha.toFixed(3)})`;
              ctx.fillRect(0, 0, VIRTUAL_WIDTH, VIRTUAL_HEIGHT);
            }
          } else {
            const fw = Math.max(1, fr.frameWidth || VIRTUAL_WIDTH);
            const fh = Math.max(1, fr.frameHeight || VIRTUAL_HEIGHT);
            const sx = VIRTUAL_WIDTH / fw;
            const sy = VIRTUAL_HEIGHT / fh;
            const dx = -(fr.frameX || 0) * sx;
            const dy = -(fr.frameY || 0) * sy;
            ctx.drawImage(jAtlas.image, fr.x, fr.y, fr.width, fr.height, dx, dy, fr.width * sx, fr.height * sy);
          }
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }

  private getOrBuildYourMixOverflowTile(tier: '5252' | '777' | '9s' | 'std'): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    if (this.yourMixOverflowCanvas && this.yourMixOverflowSig === tier) {
      return this.yourMixOverflowCanvas;
    }
    const w = 720;
    const h = 720;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const palette: ReadonlyArray<[number, number, number]> =
      tier === '5252'
        ? [
            [255, 20, 147], // electric FNF left-magenta
            [0, 238, 255],  // electric FNF down-cyan
            [18, 255, 78],  // electric FNF up-green
            [255, 36, 66],  // electric FNF right-red
            [176, 66, 255], // neon ultraviolet
            [255, 222, 23], // laser gold
          ]
        : [
            [217, 70, 239], // magenta
            [0, 229, 255],  // cyan
            [34, 255, 70],  // toxic green
            [255, 45, 85],  // scarlet
            [250, 204, 21], // yellow
            [168, 85, 247], // violet
          ];

    const pLen = palette.length;
    const colBandW = tier === '5252' ? 12 : tier === '777' ? 14 : 16;
    const noteCellH = tier === '5252' ? 3 : 4;
    const rowPeriod = tier === '5252' ? 18 : tier === '777' ? 24 : 30;
    const twoPi = Math.PI * 2;

    const putPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    };

    // High-contrast, razor-sharp black-MIDI / spamtrack pixel-note architecture (coherent neon lanes + dark outline micro-gaps)
    for (let y = 0; y < h; y++) {
      const cy = y % noteCellH;
      const isRowOutline = cy === noteCellH - 1;
      const measureY = y % rowPeriod;
      const isHeavyChord = measureY < (tier === '5252' ? 5 : 4);
      const isMidChord = measureY >= Math.floor(rowPeriod / 2) && measureY < Math.floor(rowPeriod / 2) + (tier === '5252' ? 3 : 2);
      const isDoubleBar = y % 72 < 3;

      const phase = (y / h) * twoPi;
      const wave1 = Math.floor((Math.sin(phase * 3) * 0.46 + 0.5) * w);
      const wave2 = Math.floor((Math.sin(phase * 3 + Math.PI) * 0.46 + 0.5) * w);
      const wave3 = Math.floor((Math.cos(phase * 6) * 0.48 + 0.5) * w);
      const stairR = (y * 2) % w;
      const stairL = (w - ((y * 2) % w)) % w;
      const fastStair = (y * 4) % w;
      const stairPeriod = tier === '5252' ? 72 : tier === '777' ? 96 : 120;
      const stairThick = tier === '5252' ? 20 : tier === '777' ? 14 : 11;
      const waveThick = tier === '5252' ? 36 : tier === '777' ? 24 : 16;

      for (let x = 0; x < w; x++) {
        // Subtle 1px micro-grid divider every 3px horizontally so dense bands read as tiny distinct notes
        if (x % 3 === 2) {
          if (isHeavyChord || isDoubleBar) {
            putPx(x, y, 8, 4, 16, 175);
          }
          continue;
        }

        const noteCol = Math.floor(x / 3);
        const noteRow = Math.floor(y / noteCellH);
        const laneGroup = Math.floor(x / colBandW) % pLen;

        const dStairR = (x - stairR + w) % stairPeriod;
        const dStairL = (x - stairL + w) % stairPeriod;
        const dFast = (x - fastStair + w) % (stairPeriod * 2);
        const onStairR = dStairR < stairThick;
        const onStairL = dStairL < stairThick;
        const onFastStair = tier === '5252' && dFast < 10;

        const dw1 = Math.min(Math.abs(x - wave1), w - Math.abs(x - wave1));
        const dw2 = Math.min(Math.abs(x - wave2), w - Math.abs(x - wave2));
        const dw3 = Math.min(Math.abs(x - wave3), w - Math.abs(x - wave3));
        const onWave = dw1 < waveThick || dw2 < waveThick || (tier === '5252' && dw3 < 20);

        const isJack = (noteCol % (tier === '5252' ? 6 : 10) === 0) && ((noteRow + noteCol) % 2 === 0);

        // Deterministic per-note gate (cell-aligned, never 1px speckle noise!)
        const hCell = Math.imul(noteCol ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(noteRow ^ 0xc2b2ae35, 0x27d4eb2f);
        const uCell = ((hCell >>> 0) & 0xff) / 255;

        let kind = 0; // 0=empty, 1=jack, 2=chord, 3=stair, 4=wave, 5=doubleBar
        let colIdx = laneGroup;
        if (isDoubleBar) {
          kind = 5;
          colIdx = Math.floor((x + y) / 18) % pLen;
        } else if (onWave && uCell < 0.88) {
          kind = 4;
          colIdx = (Math.floor(x / 20) + Math.floor(y / 28)) % pLen;
        } else if ((onStairR || onStairL || onFastStair) && uCell < 0.86) {
          kind = 3;
          colIdx = (onStairR ? Math.floor(dStairR / 4) : Math.floor(dStairL / 4) + 2) % pLen;
        } else if ((isHeavyChord || isMidChord) && uCell < (isHeavyChord ? 0.88 : 0.66)) {
          kind = 2;
          colIdx = laneGroup;
        } else if (isJack && uCell < 0.78) {
          kind = 1;
          colIdx = laneGroup;
        }

        if (kind === 0) continue;

        if (isRowOutline) {
          // Crisp dark outline underneath every tiny note cell for razor spamtrack readability
          putPx(x, y, 6, 3, 14, kind >= 3 ? 215 : 165);
          continue;
        }

        const [r, g, b] = palette[colIdx] || palette[0];
        if (kind === 5 && cy === 0) {
          // Razor-bright incandescent highlight along mega-chord drop lines
          putPx(x, y, Math.min(255, r + 150), Math.min(255, g + 150), Math.min(255, b + 150), 255);
        } else if (cy === 0 && (kind === 4 || kind === 3)) {
          // Glossy top highlight pixel on each wave/staircase note head
          putPx(x, y, Math.min(255, r + 55), Math.min(255, g + 55), Math.min(255, b + 55), 245);
        } else {
          const alpha = kind >= 3 ? 235 : kind === 2 ? 205 : 175;
          putPx(x, y, r, g, b, alpha);
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    this.yourMixOverflowCanvas = canvas;
    this.yourMixOverflowSig = tier;
    return canvas;
  }

  private drawVorexArrow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    dir: NoteDirection,
    scale: number,
    mode: 'receptor' | 'pressed' | 'confirm' | 'note' | 'warp',
    alpha = 1
  ): void {
    const rotate = dir === 0 ? Math.PI : dir === 1 ? Math.PI * 0.5 : dir === 2 ? -Math.PI * 0.5 : 0;
    const neonColors = ['#e81cff', '#00e5ff', '#10f496', '#ff1a4b'];
    const s = scale * (mode === 'confirm' ? 1.14 : mode === 'pressed' ? 0.92 : 1.04);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rotate);
    ctx.scale(s, s);

    // Classic sleek Oblivion FNF arrow silhouette
    ctx.beginPath();
    ctx.moveTo(-42, -17);
    ctx.lineTo(2, -17);
    ctx.lineTo(2, -41);
    ctx.lineTo(44, 0);
    ctx.lineTo(2, 41);
    ctx.lineTo(2, 17);
    ctx.lineTo(-42, 17);
    ctx.closePath();

    if (mode === 'note' || mode === 'warp') {
      const col = mode === 'warp' ? '#e81cff' : neonColors[dir] || '#00e5ff';
      // Soft outer neon halo without CPU-expensive shadowBlur
      ctx.save();
      ctx.globalAlpha = alpha * 0.28;
      ctx.scale(1.18, 1.18);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = col;
      ctx.fill();
      if (mode === 'warp') {
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = '#fdf4ff';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      // Glossy luminous inner core matching Cruel Whispers Oblivion notes (no thick white border)
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.moveTo(-28, -7);
      ctx.lineTo(7, -7);
      ctx.lineTo(7, -20);
      ctx.lineTo(28, 0);
      ctx.lineTo(7, 20);
      ctx.lineTo(7, 7);
      ctx.lineTo(-28, 7);
      ctx.closePath();
      ctx.fill();
    } else {
      // Dark indigo/black core with crisp thick pure-white border matching Cruel Whispers Oblivion receptors
      ctx.fillStyle = mode === 'confirm' ? 'rgba(255,255,255,0.28)' : mode === 'pressed' ? '#2b1942' : '#090612';
      ctx.fill();
      ctx.lineWidth = 6.2;
      ctx.strokeStyle = '#ffffff';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderVorexHud(ctx: CanvasRenderingContext2D): void {
    // 0. Authentic Top-Left Oblivion Psych HUD Readout: FPS & Mem MB
    ctx.save();
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#090710';
    const perfAny = performance as Performance & { memory?: { usedJSHeapSize?: number } };
    const memMb = perfAny.memory?.usedJSHeapSize
      ? (perfAny.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)
      : '1842.0';
    const fpsLine = `FPS ${this.currentFps}`;
    const memLine = `Mem ${memMb} MB`;
    ctx.strokeText(fpsLine, 10, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(fpsLine, 10, 10);
    ctx.strokeText(memLine, 10, 26);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(memLine, 10, 26);
    ctx.restore();

    // 1. Borderless left-edge shadow text: Space JUMP / Ctrl DUCK (Phases 1 & 2)
    if (this.vorexPhase <= 2) {
      ctx.save();
      const jumpActive = this.vorexStance === 'jump';
      const duckActive = this.vorexStance === 'duck';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090710';
      ctx.strokeText('Space', 14, 344);
      ctx.fillStyle = jumpActive ? '#fde047' : '#e2e8f0';
      ctx.fillText('Space', 14, 344);
      ctx.font = '900 22px Impact, system-ui, sans-serif';
      ctx.strokeText('JUMP', 66, 344);
      ctx.fillStyle = jumpActive ? '#fde047' : '#ffffff';
      ctx.fillText('JUMP', 66, 344);

      ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.strokeText('Ctrl', 14, 372);
      ctx.fillStyle = duckActive ? '#e879f9' : '#e2e8f0';
      ctx.fillText('Ctrl', 14, 372);
      ctx.font = '900 22px Impact, system-ui, sans-serif';
      ctx.strokeText('DUCK', 66, 372);
      ctx.fillStyle = duckActive ? '#e879f9' : '#ffffff';
      ctx.fillText('DUCK', 66, 372);
      ctx.restore();
    }

    // 2. Bottom-left Oblivion skewed hazard alert (matched to Oblivion cornerPiece aesthetic)
    if (this.vorexAttack?.active && !this.vorexAttack.hitEvaluated) {
      const atk = this.vorexAttack;
      const spec = resolveVorexFireballAssets(atk.kind);
      const inDodgeWindow = atk.elapsedMs >= atk.impactMs - 240;
      const pct = Math.max(0, Math.min(1, atk.elapsedMs / Math.max(1, atk.impactMs)));
      const isJump = atk.kind === 'jump';
      ctx.save();
      ctx.translate(22, VIRTUAL_HEIGHT - 120);
      ctx.transform(1, 0, -0.18, 1, 0, 0);

      // Slanted dark Oblivion plate
      ctx.fillStyle = inDodgeWindow ? 'rgba(32, 6, 18, 0.92)' : 'rgba(18, 17, 22, 0.9)';
      ctx.fillRect(0, 0, 278, 64);

      // Crisp corner brackets `[  ]` matching `cornerPiece.png`
      ctx.strokeStyle = inDodgeWindow ? spec.accentHex : '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(264, 0);
      ctx.lineTo(278, 0);
      ctx.lineTo(278, 14);
      ctx.moveTo(0, 50);
      ctx.lineTo(0, 64);
      ctx.lineTo(14, 64);
      ctx.moveTo(264, 64);
      ctx.lineTo(278, 64);
      ctx.lineTo(278, 50);
      ctx.stroke();

      ctx.font = '900 22px Impact, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = inDodgeWindow ? spec.accentHex : isJump ? '#ff3366' : '#facc15';
      ctx.fillText(inDodgeWindow ? 'DODGE NOW!' : 'GET READY', 16, 23);

      ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(isJump ? 'SPACE  [ JUMP UP ]' : 'CTRL / C  [ DUCK DOWN ]', 16, 47);

      // 3-beat segmented charge indicator synced to bap -> bap2 -> bap3
      for (let s = 0; s < 3; s++) {
        ctx.fillStyle = s / 3 <= pct ? (isJump ? '#ff3366' : '#facc15') : 'rgba(255,255,255,0.16)';
        ctx.fillRect(210 + s * 18, 12, 12, 22);
      }
      ctx.restore();
    }

    // 3. Top-center Cruel Whispers timer + thin horizontal progress bar + centered PERFECT / combo
    const remMs = Math.max(0, this.songDurationMs - Math.max(0, this.songTimeMs));
    const remSec = Math.ceil(remMs / 1000);
    const timerText = `${Math.floor(remSec / 60)}:${String(remSec % 60).padStart(2, '0')}`;
    const progressPct = this.songDurationMs > 0 ? Math.max(0, Math.min(1, this.songTimeMs / this.songDurationMs)) : 0;

    ctx.save();
    ctx.font = '900 28px Impact, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#090710';
    ctx.strokeText(timerText, VIRTUAL_WIDTH * 0.5, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(timerText, VIRTUAL_WIDTH * 0.5, 34);

    // Thin white horizontal progress bar below timer
    const pBarW = 168;
    const pBarH = 4;
    const pBarX = VIRTUAL_WIDTH * 0.5 - pBarW * 0.5;
    const pBarY = 53;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(pBarX - 1, pBarY - 1, pBarW + 2, pBarH + 2);
    ctx.fillStyle = '#334155';
    ctx.fillRect(pBarX, pBarY, pBarW, pBarH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pBarX, pBarY, pBarW * progressPct, pBarH);

    // Top-center PERFECT / GOOD / BAD / SHIT + combo right beneath the progress bar
    if (this.vorexLastJudgement && this.vorexLastJudgement.elapsedMs < 1100) {
      const fadeA = this.vorexLastJudgement.elapsedMs > 750
        ? Math.max(0, 1 - (this.vorexLastJudgement.elapsedMs - 750) / 350)
        : 1;
      const label =
        this.vorexLastJudgement.rating === 'sick'
          ? 'PERFECT'
          : this.vorexLastJudgement.rating.toUpperCase();
      ctx.globalAlpha = fadeA;
      ctx.font = '900 26px Impact, system-ui, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeText(label, VIRTUAL_WIDTH * 0.5, 78);
      ctx.fillStyle =
        this.vorexLastJudgement.rating === 'sick'
          ? '#ffffff'
          : this.vorexLastJudgement.rating === 'good'
            ? '#38bdf8'
            : '#fb923c';
      ctx.fillText(label, VIRTUAL_WIDTH * 0.5, 78);

      if (this.vorexLastJudgement.combo >= 1) {
        ctx.font = '900 20px Impact, system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeText(String(this.vorexLastJudgement.combo), VIRTUAL_WIDTH * 0.5, 102);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(this.vorexLastJudgement.combo), VIRTUAL_WIDTH * 0.5, 102);
      }
    }
    ctx.restore();
  }

  private renderHealthBar(ctx: CanvasRenderingContext2D): void {
    if (this.healthBarHidden) return;
    const healthNorm = Math.max(0, Math.min(1, this.visualHealth / 2));

    // Cruel Whispers Oblivion authentic UI (`cornerPiece.png`, `healthBar.png`, `healthBarEmpty.png`, `badhealthBar.png`, `Hp_thing`, `BFIcon`, `icon-vorex`)
    if (this.stage?.id === 'vorex') {
      const imgs = this.stage.extraImages;
      const atlases = this.stage.extraAtlases;
      const cornerImg = imgs?.get('vorexCorner');
      const emptyBarImg = imgs?.get('vorexHpEmpty');
      const fillBarImg = imgs?.get('vorexHpFill');
      const badBarImg = imgs?.get('vorexBadHp');
      const hpThingAtlas = atlases?.get('vorexHpThing');
      const bfIconAtlas = atlases?.get('vorexBfIcon');

      const uiScale = 0.88;
      const cornerW = (cornerImg?.width || 608) * uiScale;
      const cornerH = (cornerImg?.height || 129) * uiScale;
      const cornerX = VIRTUAL_WIDTH - cornerW;
      const cornerY = this.settings.downscroll ? 18 : VIRTUAL_HEIGHT - cornerH;

      const barW = (emptyBarImg?.width || 443) * uiScale;
      const barH = (emptyBarImg?.height || 37) * uiScale;
      const barX = cornerX + 26 * uiScale;
      const barY = cornerY + 14 * uiScale;
      const fillRatio = Math.max(0, Math.min(1, healthNorm));
      const splitX = barX + barW * (1 - fillRatio);

      ctx.save();

      // 1. Real slanted `cornerPiece.png` bottom-right backdrop
      if (cornerImg) {
        ctx.drawImage(cornerImg, cornerX, cornerY, cornerW, cornerH);
      } else {
        ctx.fillStyle = 'rgba(20, 20, 26, 0.9)';
        ctx.fillRect(cornerX, cornerY, cornerW, cornerH);
      }

      // 2. Real slanted `healthBarEmpty.png` track
      if (emptyBarImg) {
        ctx.drawImage(emptyBarImg, barX, barY, barW, barH);
      } else {
        ctx.fillStyle = '#241b35';
        ctx.fillRect(barX, barY, barW, barH);
      }

      // 3. Real slanted `healthBar.png` / `badhealthBar.png` fill clipped cleanly by player's current health
      const activeFillImg = healthNorm < 0.25 && badBarImg ? badBarImg : fillBarImg;
      if (activeFillImg && fillRatio > 0.005) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(splitX, barY - 2, barW - barW * (1 - fillRatio) + 4, barH + 4);
        ctx.clip();
        ctx.drawImage(activeFillImg, barX, barY, barW, barH);
        ctx.restore();
      } else if (fillRatio > 0.005) {
        ctx.fillStyle = healthNorm < 0.25 ? '#db2777' : '#e2e8f0';
        ctx.fillRect(splitX, barY + 4, barW * fillRatio, barH - 8);
      }

      // 4. Animated `Hp_thing` vertical pink energy spark at the exact fill boundary (screen blend strips black matte)
      if (hpThingAtlas && hpThingAtlas.frames.length > 0 && fillRatio > 0.01 && fillRatio < 0.995) {
        const hpFrames = getFramesByPrefix(hpThingAtlas.frames, 'HP instance 1');
        const list = hpFrames.length > 0 ? hpFrames : hpThingAtlas.frames;
        const fi = Math.floor((Math.max(0, this.songTimeMs) / 42) % list.length);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        drawSparrowFrame(
          ctx,
          hpThingAtlas.image,
          list[fi],
          splitX,
          barY + barH * 0.5,
          uiScale * 0.9,
          uiScale * 0.9,
          'center',
          hpThingAtlas.sheetScale
        );
        ctx.restore();
      }

      // 5. BF Sparrow icon (`BFIcon.xml`) framed right inside `cornerPiece`'s `[   ]` corner brackets (`x=516, y=96` in sheet coords)
      const bracketCx = cornerX + 516 * uiScale;
      const bracketCy = cornerY + 95 * uiScale;
      if (bfIconAtlas) {
        const losing = healthNorm < 0.25;
        const bfFrames = getFramesByPrefix(
          bfIconAtlas.frames,
          losing ? 'BF Losing instance 1' : 'BF healthy instance 1'
        );
        const list = bfFrames.length > 0 ? bfFrames : bfIconAtlas.frames;
        if (list.length > 0) {
          const fi = losing ? Math.floor((Math.max(0, this.songTimeMs) / 42) % list.length) : 0;
          const sc = uiScale * 0.62 * this.iconScale;
          drawSparrowFrame(ctx, bfIconAtlas.image, list[fi], bracketCx, bracketCy, sc, sc, 'center', bfIconAtlas.sheetScale);
        }
      }

      // VoRex icon (`icon-vorex.png`) clipped cleanly into a circular portrait medallion at the left edge of the bar
      const oppIcon = this.assets.oppIconImg;
      if (oppIcon) {
        const iconCx = barX - 10;
        const iconCy = barY + barH * 0.45;
        const radius = 32 * this.iconScale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, radius, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(14, 11, 22, 0.85)';
        ctx.fill();
        ctx.clip();
        this.drawCharacterIcon(ctx, oppIcon, iconCx, iconCy, 0.48 * this.iconScale, healthNorm > 0.8, false);
        ctx.restore();
        ctx.save();
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // 6. Score / Combo Breaks / Accuracy strip cleanly seated along the lower left shelf of `cornerPiece`
      const hpPct = Math.round(healthNorm * 100);
      ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#090710';
      const hpLabel = `${hpPct}%`;
      ctx.strokeText(hpLabel, cornerX + 516 * uiScale, cornerY + 58 * uiScale);
      ctx.fillStyle = healthNorm < 0.25 ? '#f472b6' : '#ffffff';
      ctx.fillText(hpLabel, cornerX + 516 * uiScale, cornerY + 58 * uiScale);

      const fcTag =
        this.stats.misses === 0
          ? this.stats.bad + this.stats.shit > 0
            ? 'FC'
            : this.stats.good > 0
              ? 'GFC'
              : 'SFC'
          : 'SDCB';
      const scoreLine = `Score: ${Math.round(this.stats.score)} | Miss: ${this.stats.misses} | ${this.stats.accuracy.toFixed(0)}% ${fcTag}`;
      ctx.textAlign = 'left';
      ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.strokeText(scoreLine, cornerX + 34 * uiScale, cornerY + 86 * uiScale);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(scoreLine, cornerX + 34 * uiScale, cornerY + 86 * uiScale);
      ctx.restore();
      return;
    }

    const barY = this.settings.downscroll ? 62 : VIRTUAL_HEIGHT - 68;
    const barW = 594;
    const barH = 16;
    const barX = (VIRTUAL_WIDTH - barW) * 0.5;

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

    if (this.stats.beatBattleStats) {
      const bb = this.stats.beatBattleStats;
      const badgeY = this.settings.downscroll ? barY + 34 : barY - 26;
      ctx.save();
      ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = `⚔️ BEAT BATTLE · YOU: ${Math.round(this.stats.score).toLocaleString()} (${bb.myAvgMs}ms)  VS  ${bb.opponentName}: ${bb.opponentScore.toLocaleString()} (${bb.opponentAvgMs}ms)`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090710';
      ctx.strokeText(label, VIRTUAL_WIDTH * 0.5, badgeY);
      ctx.fillStyle = '#f9cf51';
      ctx.fillText(label, VIRTUAL_WIDTH * 0.5, badgeY);
      ctx.restore();
    } else if (this.stats.opponentMatchActive && this.stats.opponentStats) {
      const opp = this.stats.opponentStats;
      const badgeY = this.settings.downscroll ? barY + 34 : barY - 24;
      ctx.save();
      ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = `MATCHED AI · Score: ${opp.score.toLocaleString('en-US')} · Acc: ${opp.accuracy.toFixed(1)}% · Miss: ${opp.misses} [${opp.lastJudgement ? opp.lastJudgement.toUpperCase() : 'READY'}]`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#090710';
      ctx.strokeText(label, VIRTUAL_WIDTH * 0.5, badgeY);
      ctx.fillStyle = opp.lastJudgement === 'miss' ? '#fb7185' : '#c084fc';
      ctx.fillText(label, VIRTUAL_WIDTH * 0.5, badgeY);
      ctx.restore();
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
    if (this.stage?.id === 'vorex') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat || this.vorexQte.mode === 'hold') {
          this.triggerVorexAction('jump', true);
        }
        return;
      }
      if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight' ||
        e.code === 'KeyC'
      ) {
        e.preventDefault();
        if (!e.repeat) {
          this.triggerVorexAction('duck', true);
        }
        return;
      }
    }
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
    if (this.beatBattleConfig?.enabled && this.activeKeyCount <= 4) {
      const emoteMatch = e.code.match(/^Digit([1-6])$/);
      if (emoteMatch) {
        e.preventDefault();
        const emoteId = Number(emoteMatch[1]);
        this.triggerBeatBattleEmote('player', emoteId);
        this.beatBattleConfig.onLocalEmote?.(emoteId);
        return;
      }
    }
    const map = buildKeyCodeMap(this.activeKeyCount, this.settings.keybindPreset);
    const laneIdx = map[e.code];
    if (laneIdx !== undefined) {
      e.preventDefault();
      this.pressLane(laneIdx, 'keyboard');
    }
  };

  private keyupHandler = (e: KeyboardEvent) => {
    if (this.stage?.id === 'vorex') {
      if (e.code === 'Space') {
        this.triggerVorexAction('jump', false);
      } else if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight' ||
        e.code === 'KeyC'
      ) {
        this.triggerVorexAction('duck', false);
      }
    }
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
