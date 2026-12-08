import type { DifficultyId, KeyCount } from './types';

export type BeatBattleEntrance = 'drop' | 'glitch' | 'flame' | 'spotlight' | 'none';
export type BeatBattleTeam = 'solo' | 'alpha' | 'omega';

export interface CustomSpriteSheetData {
  pngDataUrl: string;
  xmlText: string;
  label?: string;
}

export interface PlayerCustomization {
  name: string;
  nameColor: string;
  nameFont: string;
  groupTag: string;
  team: BeatBattleTeam;
  entrance: BeatBattleEntrance;
  bfSkinId: string;
  gfSkinId: string;
  customBf?: CustomSpriteSheetData | null;
  customGf?: CustomSpriteSheetData | null;
}

export interface MultiplayerPlayerState {
  playerId: string;
  isHost: boolean;
  ready: boolean;
  finished: boolean;
  profile: PlayerCustomization;
  score: number;
  combo: number;
  maxCombo: number;
  misses: number;
  sick: number;
  good: number;
  bad: number;
  shit: number;
  accuracy: number;
  health: number;
  avgMs: number;
  lastHitMs: number | null;
  lastPoints: number;
  totalHits: number;
  totalAbsMs: number;
  activeEmote?: number;
  emoteAt?: number;
}

export interface MultiplayerRoom {
  roomId: string;
  roomName: string;
  roomMode: '1v1' | 'groups';
  status: 'lobby' | 'countdown' | 'playing' | 'results';
  songId: string;
  difficulty: DifficultyId;
  variation: string;
  keyCount: KeyCount;
  countdownEndsAt?: number;
  players: MultiplayerPlayerState[];
  winnerIds?: string[];
  winReason?: string;
}

export interface PublicRoomSummary {
  roomId: string;
  roomName: string;
  roomMode: '1v1' | 'groups';
  status: 'lobby' | 'countdown' | 'playing' | 'results';
  songId: string;
  difficulty: DifficultyId;
  keyCount: KeyCount;
  playerCount: number;
  maxPlayers: number;
  hostName: string;
}

export interface BeatBattleEmoteDef {
  id: number;
  emoji: string;
  label: string;
  color: string;
}

export const BEAT_BATTLE_EMOTES: BeatBattleEmoteDef[] = [
  { id: 1, emoji: '😎', label: 'Cool', color: '#31b0d1' },
  { id: 2, emoji: '🔥', label: 'Heat', color: '#ff5722' },
  { id: 3, emoji: '💀', label: 'GG', color: '#a855f7' },
  { id: 4, emoji: '⚡', label: 'Fast', color: '#f9cf51' },
  { id: 5, emoji: '👏', label: 'Respect', color: '#28d07d' },
  { id: 6, emoji: '😤', label: 'Lock In', color: '#ff2a6d' },
];

export const BEAT_BATTLE_ENTRANCES: Array<{
  id: BeatBattleEntrance;
  label: string;
  emoji: string;
  desc: string;
}> = [
  { id: 'drop', label: 'Sky Drop', emoji: '🌠', desc: 'Drops from above with impact ring' },
  { id: 'glitch', label: 'Glitch', emoji: '👾', desc: 'Digital RGB slice teleport' },
  { id: 'flame', label: 'Flame', emoji: '🔥', desc: 'Ignites onto stage in embers' },
  { id: 'spotlight', label: 'Spotlight', emoji: '🌟', desc: 'Golden concert beam fade-in' },
  { id: 'none', label: 'Classic', emoji: '🎤', desc: 'Instant stage spawn' },
];

export const BEAT_BATTLE_FONTS: string[] = [
  'Fredoka, sans-serif',
  'Impact, Charcoal, sans-serif',
  'JetBrains Mono, monospace',
  'Georgia, serif',
  'Trebuchet MS, sans-serif',
  'Courier New, monospace',
  'Comic Sans MS, cursive',
];

export const BEAT_BATTLE_BF_SKINS: Array<{ id: string; label: string }> = [
  { id: 'bf', label: '🎤 Boyfriend (Classic)' },
  { id: 'bf-pixel', label: '👾 Boyfriend (Pixel)' },
  { id: 'pico-playable', label: '🎯 Pico (Playable)' },
  { id: 'bf-car', label: '🚗 BF Limo' },
  { id: 'bf-christmas', label: '🎄 BF Christmas' },
  { id: 'bf-chase', label: '✨ Chase BF' },
  { id: 'charabattle', label: '🔪 Chara' },
];

export const BEAT_BATTLE_GF_SKINS: Array<{ id: string; label: string }> = [
  { id: 'gf', label: '💃 Girlfriend (Classic)' },
  { id: 'gf-pixel', label: '👾 GF (Pixel)' },
  { id: 'nene', label: '🎧 Nene (Weekend 1)' },
  { id: 'gf-car', label: '🚗 GF Limo' },
  { id: 'gf-christmas', label: '🎄 GF Christmas' },
  { id: 'gfjav', label: '✨ GF Jav' },
  { id: 'scootaloo', label: '🧡 Scootaloo' },
  { id: 'sserafim-gf', label: '🌟 FEARNOT GF' },
];

/**
 * Beat Battle MS precision scoring:
 * Less millisecond error = exponentially higher points per note.
 * Misses (> 165ms) award 0 points.
 */
export function computeBeatBattleMsPoints(absDiffMs: number): number {
  if (!Number.isFinite(absDiffMs) || absDiffMs < 0) return 0;
  if (absDiffMs > 165) return 0;
  return Math.max(25, Math.round(500 * Math.exp(-absDiffMs / 55)));
}

export function createDefaultCustomization(): PlayerCustomization {
  return {
    name: `FunkinPlayer${Math.floor(100 + Math.random() * 899)}`,
    nameColor: '#31b0d1',
    nameFont: 'Fredoka, sans-serif',
    groupTag: '',
    team: 'solo',
    entrance: 'drop',
    bfSkinId: 'bf',
    gfSkinId: 'gf',
    customBf: null,
    customGf: null,
  };
}

export type WsClientMessage =
  | { type: 'list_rooms' }
  | {
      type: 'create_room';
      roomName: string;
      roomMode: '1v1' | 'groups';
      songId: string;
      difficulty: DifficultyId;
      variation: string;
      keyCount: KeyCount;
      profile: PlayerCustomization;
    }
  | { type: 'join_room'; roomId: string; profile: PlayerCustomization }
  | { type: 'leave_room' }
  | { type: 'update_profile'; profile: PlayerCustomization }
  | {
      type: 'set_song';
      songId: string;
      difficulty: DifficultyId;
      variation: string;
      keyCount: KeyCount;
    }
  | { type: 'ready_toggle'; ready: boolean }
  | { type: 'start_match' }
  | {
      type: 'hit_note';
      absDiffMs: number;
      rating: 'sick' | 'good' | 'bad' | 'shit' | 'miss';
      combo: number;
      maxCombo: number;
      health: number;
    }
  | { type: 'emote'; emoteId: number }
  | { type: 'finish_song'; finalAccuracy: number; finalMisses: number }
  | { type: 'rematch' };

export type WsServerMessage =
  | { type: 'welcome'; playerId: string }
  | { type: 'rooms_list'; rooms: PublicRoomSummary[] }
  | { type: 'room_state'; room: MultiplayerRoom }
  | { type: 'left_room' }
  | { type: 'player_emote'; playerId: string; emoteId: number; at: number }
  | { type: 'error'; message: string };
