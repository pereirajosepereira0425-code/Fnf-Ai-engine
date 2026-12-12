import type { NoteDirection } from './types';

/**
 * Exact Sparrow XML SubTexture prefixes inside `/mods/oblivion/images/fx/NOTE_assets.xml`
 * and `/mods/oblivion/images/fx/noteSplashes.xml`.
 */
export const VOREX_NOTE_PREFIXES: Record<NoteDirection, string> = {
  0: 'purple',
  1: 'blue',
  2: 'green',
  3: 'red',
};

export const VOREX_STRUM_STATIC_PREFIXES: Record<NoteDirection, string> = {
  0: 'arrowLEFT',
  1: 'arrowDOWN',
  2: 'arrowUP',
  3: 'arrowRIGHT',
};

export const VOREX_STRUM_PRESS_PREFIXES: Record<NoteDirection, string> = {
  0: 'left press',
  1: 'down press',
  2: 'up press',
  3: 'right press',
};

export const VOREX_STRUM_CONFIRM_PREFIXES: Record<NoteDirection, string> = {
  0: 'left confirm',
  1: 'down confirm',
  2: 'up confirm',
  3: 'right confirm',
};

export const VOREX_HOLD_PIECE_PREFIXES: Record<NoteDirection, string> = {
  0: 'purple hold piece',
  1: 'blue hold piece',
  2: 'green hold piece',
  3: 'red hold piece',
};

// Note: original NOTE_assets.xml literally spells purple hold end as "pruple end hold0000"
export const VOREX_HOLD_END_PREFIXES: Record<NoteDirection, string> = {
  0: 'pruple end hold',
  1: 'blue hold end',
  2: 'green hold end',
  3: 'red hold end',
};

export const VOREX_SPLASH_PREFIXES: Record<NoteDirection, string> = {
  0: 'note splash purple 1',
  1: 'note splash blue 1',
  2: 'note splash green 1',
  3: 'note splash red 1',
};

export interface VorexFireballAssetSpec {
  energyPrefix: 'Flare Yellow instance 1' | 'Flare Pink instance 1';
  orbPrefix: 'FlareJump instance 1' | 'FlareDuck instance 1';
  glowKey: 'glowYellow' | 'glowPink';
  guideRgb: string;
  accentHex: string;
  /** World Y height aimed directly at BF's jump-over zone (low) or duck-under zone (high) */
  laneY: number;
}

export function resolveVorexFireballAssets(kind: 'jump' | 'duck'): VorexFireballAssetSpec {
  // Real Oblivion XMLs: `FlareJump instance 1` (Flares.xml) + `Flare Pink instance 1` (Energy_flares.xml) are RED/CRIMSON;
  // `FlareDuck instance 1` (Flares.xml) + `Flare Yellow instance 1` (Energy_flares.xml) are YELLOW/ORANGE.
  if (kind === 'duck') {
    return {
      energyPrefix: 'Flare Yellow instance 1',
      orbPrefix: 'FlareDuck instance 1',
      glowKey: 'glowYellow',
      guideRgb: '250, 204, 21',
      accentHex: '#facc15',
      laneY: 485,
    };
  }
  return {
    energyPrefix: 'Flare Pink instance 1',
    orbPrefix: 'FlareJump instance 1',
    glowKey: 'glowPink',
    guideRgb: '255, 42, 85',
    accentHex: '#ff2a55',
    laneY: 590,
  };
}

export interface VorexScheduledSoundCue {
  key: string;
  delaySec: number;
  volumeScale: number;
}

/**
 * Schedules authentic pre-loaded `.ogg` samples for Cruel Whispers Oblivion warnings & attacks:
 * - 3 rising chimes (`bap`, `bap2`, `bap3`) at beats 0, +1, +2
 * - Real fireball telegraph (`fireBallCloseIn` + `fireAttack1`) and launch (`fireBallThrow`) on Flare attacks
 * - Real power wave charge/hit on Phase 2 hand attacks
 */
export function buildVorexWarningSoundSchedule(
  source: 'flare' | 'hand',
  beatMs: number,
  playbackRate = 1
): VorexScheduledSoundCue[] {
  const safeRate = Math.max(0.5, playbackRate || 1);
  const beatSec = Math.max(0.14, Math.min(0.6, beatMs / 1000)) / safeRate;
  const cues: VorexScheduledSoundCue[] = [
    { key: 'vorexBap1', delaySec: 0, volumeScale: 0.72 },
    { key: 'vorexBap2', delaySec: beatSec, volumeScale: 0.78 },
    { key: 'vorexBap3', delaySec: beatSec * 2, volumeScale: 0.90 },
  ];
  if (source === 'flare') {
    cues.push(
      { key: 'fireBallCloseIn', delaySec: 0.02, volumeScale: 0.64 },
      { key: 'fireAttack1', delaySec: beatSec * 1.45, volumeScale: 0.72 },
      { key: 'fireBallThrow', delaySec: beatSec * 1.85, volumeScale: 0.88 }
    );
  } else {
    cues.push({ key: 'powerWaveCharge', delaySec: 0, volumeScale: 0.62 });
  }
  return cues;
}

export interface VorexFireballMotion {
  inWindup: boolean;
  showStreak: boolean;
  windupProg: number;
  sweepProg: number;
  x: number;
  y: number;
  orbScale: number;
  energyScale: number;
}

export function computeVorexFireballMotion(
  kind: 'jump' | 'duck',
  elapsedMs: number,
  impactMs: number,
  totalMs: number
): VorexFireballMotion {
  const windupMs = Math.max(1, Math.round(impactMs * 0.56));
  const inWindup = elapsedMs < windupMs;
  const showStreak = elapsedMs >= windupMs * 0.82;
  const windupProg = Math.max(0, Math.min(1, elapsedMs / windupMs));
  const sweepProg = Math.max(0, Math.min(1, (elapsedMs - windupMs) / Math.max(1, totalMs - windupMs)));
  const laneY = resolveVorexFireballAssets(kind).laneY;

  // Charges from VoRex's outstretched hand (485, 425), drops smoothly onto the attack rail, then blasts right across BF (~960)
  const x = inWindup ? 485 + Math.sin(windupProg * Math.PI * 2) * 10 : 485 + sweepProg * 890;
  const chargeY = 425 + (laneY - 425) * Math.pow(windupProg, 1.35);
  const y = inWindup ? chargeY : laneY + Math.sin(sweepProg * Math.PI) * 6;

  return {
    inWindup,
    showStreak,
    windupProg,
    sweepProg,
    x,
    y,
    orbScale: inWindup ? 0.54 + 0.34 * windupProg : 0.76,
    energyScale: 0.9,
  };
}

/**
 * Only icon PNGs in `/mods/oblivion/images/icons/` have opaque white/stippled matte requiring cleanup.
 * Oblivion UI, FX (`NOTE_assets` green arrows, `noteSplashes`), and stage/character PNGs already carry true alpha.
 */
export function shouldCleanOblivionGreenMatte(assetPath: string): boolean {
  const clean = (assetPath || '').toLowerCase();
  return clean.includes('/mods/oblivion/images/icons/');
}
