import type { JudgementRating, PlayStats, TimeChange } from './types';

export const HIT_WINDOW_SICK_MS = 45;
export const HIT_WINDOW_GOOD_MS = 90;
export const HIT_WINDOW_BAD_MS = 135;
export const HIT_WINDOW_SHIT_MS = 160;
export const SAFE_ZONE_OFFSET_MS = 166;

export interface JudgementOutcome {
  rating: JudgementRating;
  scoreDelta: number;
  healthDelta: number;
  accuracyWeight: number;
  breaksCombo: boolean;
  splash: boolean;
}

export function judgeNoteTiming(absDiffMs: number): JudgementOutcome {
  if (absDiffMs <= HIT_WINDOW_SICK_MS) {
    return {
      rating: 'sick',
      scoreDelta: 350,
      healthDelta: 0.046,
      accuracyWeight: 1.0,
      breaksCombo: false,
      splash: true,
    };
  }
  if (absDiffMs <= HIT_WINDOW_GOOD_MS) {
    return {
      rating: 'good',
      scoreDelta: 200,
      healthDelta: 0.025,
      accuracyWeight: 0.75,
      breaksCombo: false,
      splash: false,
    };
  }
  if (absDiffMs <= HIT_WINDOW_BAD_MS) {
    return {
      rating: 'bad',
      scoreDelta: 100,
      healthDelta: -0.02,
      accuracyWeight: 0.4,
      breaksCombo: false,
      splash: false,
    };
  }
  if (absDiffMs <= HIT_WINDOW_SHIT_MS) {
    return {
      rating: 'shit',
      scoreDelta: 50,
      healthDelta: -0.05,
      accuracyWeight: 0.15,
      breaksCombo: true,
      splash: false,
    };
  }
  return {
    rating: 'miss',
    scoreDelta: -10,
    healthDelta: -0.095,
    accuracyWeight: 0,
    breaksCombo: true,
    splash: false,
  };
}

export function computeAccuracy(counts: {
  sick: number;
  good: number;
  bad: number;
  shit: number;
  misses: number;
}): number {
  const total = counts.sick + counts.good + counts.bad + counts.shit + counts.misses;
  if (total === 0) return 100;
  const weighted =
    counts.sick * 1.0 + counts.good * 0.75 + counts.bad * 0.4 + counts.shit * 0.15;
  return Math.max(0, Math.min(100, Math.round((weighted / total) * 10000) / 100));
}

export function computeRank(accuracy: number, misses: number): PlayStats['rank'] {
  if (accuracy >= 99 && misses === 0) return 'S+';
  if (accuracy >= 94) return 'S';
  if (accuracy >= 85) return 'A';
  if (accuracy >= 72) return 'B';
  if (accuracy >= 55) return 'C';
  return 'D';
}

export function clampHealth(health: number): number {
  return Math.max(0, Math.min(2, health));
}

export interface ConductorSnapshot {
  songTimeMs: number;
  bpm: number;
  crochetMs: number;
  stepCrochetMs: number;
  curBeat: number;
  curStep: number;
  curSection: number;
  beatProgress: number;
}

export function evaluateConductor(
  songTimeMs: number,
  timeChanges: TimeChange[],
  fallbackBpm = 120
): ConductorSnapshot {
  const sorted =
    timeChanges.length > 0
      ? [...timeChanges].sort((a, b) => a.t - b.t)
      : [{ t: 0, b: 0, bpm: fallbackBpm }];

  let active = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (songTimeMs >= sorted[i].t) {
      active = sorted[i];
    } else {
      break;
    }
  }

  const bpm = active.bpm > 0 ? active.bpm : fallbackBpm;
  const crochetMs = (60 / bpm) * 1000;
  const stepCrochetMs = crochetMs / 4;
  const deltaMs = songTimeMs - active.t;
  const beatOffset = active.b ?? 0;
  const floatBeat = beatOffset + deltaMs / crochetMs;
  const curBeat = Math.floor(floatBeat);
  const curStep = Math.floor(beatOffset * 4 + deltaMs / stepCrochetMs);
  const curSection = Math.floor(curBeat / 4);
  const beatProgress = ((floatBeat % 1) + 1) % 1;

  return {
    songTimeMs,
    bpm,
    crochetMs,
    stepCrochetMs,
    curBeat,
    curStep,
    curSection,
    beatProgress,
  };
}
