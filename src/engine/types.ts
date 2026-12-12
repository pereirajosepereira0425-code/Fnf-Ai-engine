export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type DifficultyId = 'easy' | 'normal' | 'hard' | 'erect' | 'nightmare';

export type JudgementRating = 'sick' | 'good' | 'bad' | 'shit' | 'miss';

export type NoteDirection = 0 | 1 | 2 | 3; // 0: Left, 1: Down, 2: Up, 3: Right

export type KeyCount = number;

export type TouchControlsMode = 'auto' | 'always' | 'off';

export type TouchLayoutMode = 'pads' | 'funkyfriday';

export type ModchartPreset = 'none' | 'wave' | 'bounce' | 'drunk';

export type NoteKind =
  | 'normal'
  | 'hurt'
  | 'heal'
  | 'hey'
  | 'gf'
  | 'ink'
  | 'orange_bone'
  | 'blue_bone'
  | 'parry'
  | 'dodge'
  | 'spraycan'
  | 'fight'
  | 'Warp Note'
  | 'Tiara'
  | 'Blank1'
  | 'Blank2'
  | 'tiaraMine'
  | 'spoonMine'
  | 'weekend-1-lightcan'
  | 'weekend-1-kickcan'
  | 'weekend-1-cockgun'
  | 'weekend-1-firegun'
  | 'alt';

export interface TimeChange {
  t: number; // time in ms
  b: number; // beat
  bpm: number;
  bt?: number[];
}

export interface ChartNote {
  id: string;
  timeMs: number;
  lane: number; // 0..(keyCount-1) = Player (BF), keyCount..(2*keyCount-1) = Opponent (Dad)
  direction: NoteDirection; // Visual arrow orientation 0..3
  isPlayer: boolean;
  sustainLengthMs: number;
  kind?: string;
  hit: boolean;
  missed: boolean;
  sustainProgressMs: number;
  holding: boolean;
  sustainCompleted: boolean;
}

export interface ChartEvent {
  t: number;
  e: string;
  v: unknown;
}

export interface ParsedChart {
  songId: string;
  songName: string;
  artist: string;
  charter: string;
  difficulty: string;
  variation: string;
  instVariation?: string;
  bpm: number;
  timeChanges: TimeChange[];
  scrollSpeed: number;
  stageId: string;
  playerId: string;
  opponentId: string;
  girlfriendId: string;
  playerVocalsId: string;
  opponentVocalsId: string;
  keyCount?: KeyCount;
  instUrl?: string;
  playerVocalsUrl?: string;
  opponentVocalsUrl?: string;
  playerColor?: string;
  opponentColor?: string;
  cutsceneId?: string;
  notes: ChartNote[];
  events: ChartEvent[];
  durationMs: number;
  randomMechanics?: string[];
  randomBgSpriteUrl?: string;
  randomNoteSpriteUrl?: string;
  randomCharSprites?: { bf?: string; dad?: string; gf?: string };
  yourMixMode?: boolean;
  yourMixKeyCount?: number;
  displayKeysCount?: string;
  displayBpm?: string;
  displayScrollSpeed?: string;
  displayNotesCount?: string;
  isHyper5252?: boolean;
}

export interface GithubModSource {
  repo: string;
  branch: string;
  chartBasePath: string;
  instPath: string;
  voicesPath?: string;
  opponentVocalsPath?: string;
  opponentIdOverride?: string;
  playerIdOverride?: string;
  girlfriendIdOverride?: string;
  stageIdOverride?: string;
  keyCountOverride?: KeyCount;
  indieCrossDataJump?: boolean;
}

export interface LocalModSource {
  baseUrl: string;
  format?: 'legacy' | 'vslice';
  metadataPath?: string;
  chartPath: string;
  instPath: string;
  voicesPath?: string;
  stageIdOverride?: string;
  opponentIdOverride?: string;
  playerIdOverride?: string;
  girlfriendIdOverride?: string;
  yourMixKeyString?: string;
}

export interface ModIconConfig {
  type: 'fnf' | 'url' | 'grid' | 'sparrow';
  url?: string;
  xmlUrl?: string;
  prefix?: string;
  gridCol?: number;
  gridRow?: number;
  cols?: number;
  rows?: number;
}

export interface SongCatalogEntry {
  id: string;
  name: string;
  weekId: string;
  weekName: string;
  category?: 'official' | 'collab' | 'mod';
  bpm: number;
  artist: string;
  stageId: string;
  opponentId: string;
  opponentName: string;
  opponentColor: string;
  playerColor: string;
  iconId: string;
  iconConfig?: ModIconConfig;
  difficulties: DifficultyId[];
  variations: string[];
  bundled: boolean;
  cutsceneId?: string;
  githubMod?: GithubModSource;
  localMod?: LocalModSource;
}

export type KeybindPreset = 'dfjk' | 'arrows' | 'wasd' | 'zxcv';

export interface EngineSettings {
  downscroll: boolean;
  middlescroll: boolean;
  ghostTapping: boolean;
  botplay: boolean;
  noteSplashes: boolean;
  scrollSpeedOverride: number; // 0 = use chart speed
  audioOffsetMs: number;
  keybindPreset: KeybindPreset;
  keyCount: KeyCount;
  playbackRate: number; // 0.5 .. 2.0
  touchControls: TouchControlsMode;
  touchLayout: TouchLayoutMode;
  judgementCounter: boolean;
  smoothHp: boolean;
  playAsOpponent: boolean;
  noFail: boolean;
  matchPlayerSkill: boolean;
  modchartPreset: ModchartPreset;
  volume: number;
  muted: boolean;
}

export interface OpponentMatchStats {
  score: number;
  misses: number;
  sick: number;
  good: number;
  bad: number;
  shit: number;
  accuracy: number;
  rank: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  lastJudgement?: JudgementRating;
}

export interface BeatBattleHudStats {
  opponentName: string;
  opponentColor: string;
  opponentFont: string;
  opponentScore: number;
  opponentAccuracy: number;
  opponentMisses: number;
  opponentAvgMs: number;
  opponentHealth: number;
  opponentEmote?: number;
  myAvgMs: number;
  myEmote?: number;
}

export interface PlayStats {
  score: number;
  misses: number;
  combo: number;
  maxCombo: number;
  health: number; // 0..2 (1.0 is 50%)
  sick: number;
  good: number;
  bad: number;
  shit: number;
  sickStr?: string;
  goodStr?: string;
  badStr?: string;
  shitStr?: string;
  comboStr?: string;
  accuracy: number; // 0..100
  rank: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  victory: boolean;
  songTimeMs: number;
  durationMs: number;
  sansDodgeActive?: boolean;
  sansDodgeKind?: 'sans' | 'orange' | 'blue' | 'hadoken' | 'roundabout';
  vorexHazardActive?: boolean;
  vorexHazardAction?: 'jump' | 'duck';
  vorexControlsVisible?: boolean;
  vorexQteMode?: 'hold' | 'mash' | null;
  vorexQteProgress?: number;
  cupCardPct?: number;
  cupAttackActive?: boolean;
  utModeActive?: boolean;
  opponentMatchActive?: boolean;
  opponentStats?: OpponentMatchStats;
  beatBattleStats?: BeatBattleHudStats;
  yourMixDisplay?: {
    keys?: string;
    bpm: string;
    speed: string;
    notes: string;
    isHyper5252?: boolean;
  };
  yourMixActiveMechanic?: {
    id: number;
    total: number;
    name: string;
    mod: string;
    platform: string;
    emoji: string;
    color: string;
  };
}

export interface SubTextureFrame {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  frameX: number;
  frameY: number;
  frameWidth: number;
  frameHeight: number;
  rotated: boolean;
}

export interface CharacterAnimationDef {
  name: string;
  prefix: string;
  frameIndices?: number[];
  frameRate?: number;
  looped?: boolean;
  offsets?: [number, number];
  flipX?: boolean;
  assetPath?: string;
}

export interface CharacterConfig {
  version?: string;
  name: string;
  renderType?: 'sparrow' | 'animateatlas' | 'multianimateatlas' | 'multisparrow' | 'packer' | 'image';
  assetPath: string;
  flipX?: boolean;
  isPixel?: boolean;
  isPsych?: boolean;
  scale?: number;
  singTime?: number;
  offsets?: [number, number];
  cameraOffsets?: [number, number];
  animations: CharacterAnimationDef[];
}

export interface StagePropDef {
  name: string;
  assetPath: string;
  position: [number, number];
  scale?: [number, number];
  scroll?: [number, number];
  zIndex?: number;
  alpha?: number;
  angle?: number;
  danceEvery?: number;
  isPixel?: boolean;
  animType?: string;
  startingAnimation?: string;
  animations?: Array<{
    name: string;
    prefix?: string;
    frameIndices?: number[];
    looped?: boolean;
    frameRate?: number;
  }>;
}

export interface StageConfig {
  name: string;
  directory?: string;
  cameraZoom?: number;
  props: StagePropDef[];
  characters: {
    bf: { zIndex?: number; position: [number, number]; cameraOffsets?: [number, number]; scroll?: [number, number]; scale?: number; angle?: number };
    dad: { zIndex?: number; position: [number, number]; cameraOffsets?: [number, number]; scroll?: [number, number]; scale?: number; angle?: number };
    gf: { zIndex?: number; position: [number, number]; cameraOffsets?: [number, number]; scroll?: [number, number]; scale?: number; angle?: number };
  };
}

export type CompactNoteTuple = [number, number, number] | [number, number, number, string];

export interface CommunitySong {
  id: string;
  weekId?: string;
  title: string;
  artist: string;
  charter: string;
  difficulty: string;
  bpm: number;
  scrollSpeed: number;
  keyCount: number;
  stageId: string;
  playerId: string;
  opponentId: string;
  girlfriendId: string;
  durationMs: number;
  noteCount: number;
  sourceSongId?: string;
  sourceVariation?: string;
  instUrl?: string;
  voicesUrl?: string;
  compactNotes: CompactNoteTuple[];
  events: ChartEvent[];
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  likesCount: number;
  playsCount: number;
  createdAtMs: number;
}

export interface CommunityWeek {
  id: string;
  title: string;
  description: string;
  bannerColor: string;
  songIds: string[];
  songSummaries: Array<{
    id: string;
    title: string;
    bpm: number;
    keyCount: number;
    opponentId: string;
  }>;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  likesCount: number;
  playsCount: number;
  createdAtMs: number;
}
