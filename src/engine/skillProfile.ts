import { computeAccuracy, computeRank } from './conductor';
import type { JudgementRating, OpponentMatchStats, PlayStats } from './types';

const SKILL_STORAGE_KEY = 'fnf_ai_player_skill_profile_v1';

export interface PlayerSkillProfile {
  gamesPlayed: number;
  totalNotes: number;
  avgAccuracy: number;
  sickRate: number;
  goodRate: number;
  badRate: number;
  shitRate: number;
  missRate: number;
  avgScorePerNote: number;
  recentHistory: Array<{
    accuracy: number;
    missRate: number;
    timestampMs: number;
  }>;
}

export const DEFAULT_SKILL_PROFILE: PlayerSkillProfile = {
  gamesPlayed: 0,
  totalNotes: 0,
  avgAccuracy: 91.5,
  sickRate: 0.66,
  goodRate: 0.2,
  badRate: 0.06,
  shitRate: 0.02,
  missRate: 0.06,
  avgScorePerNote: 265,
  recentHistory: [],
};

export function loadSkillProfile(): PlayerSkillProfile {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_SKILL_PROFILE, recentHistory: [] };
  }
  try {
    const raw = window.localStorage.getItem(SKILL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SKILL_PROFILE, recentHistory: [] };
    const parsed = JSON.parse(raw) as Partial<PlayerSkillProfile>;
    if (!parsed || typeof parsed.avgAccuracy !== 'number') {
      return { ...DEFAULT_SKILL_PROFILE, recentHistory: [] };
    }
    return {
      gamesPlayed: Math.max(0, Number(parsed.gamesPlayed) || 0),
      totalNotes: Math.max(0, Number(parsed.totalNotes) || 0),
      avgAccuracy: Math.max(25, Math.min(100, Number(parsed.avgAccuracy) || 91.5)),
      sickRate: Math.max(0, Math.min(1, Number(parsed.sickRate) || 0)),
      goodRate: Math.max(0, Math.min(1, Number(parsed.goodRate) || 0)),
      badRate: Math.max(0, Math.min(1, Number(parsed.badRate) || 0)),
      shitRate: Math.max(0, Math.min(1, Number(parsed.shitRate) || 0)),
      missRate: Math.max(0, Math.min(1, Number(parsed.missRate) || 0)),
      avgScorePerNote: Math.max(50, Math.min(350, Number(parsed.avgScorePerNote) || 265)),
      recentHistory: Array.isArray(parsed.recentHistory) ? parsed.recentHistory.slice(-24) : [],
    };
  } catch {
    return { ...DEFAULT_SKILL_PROFILE, recentHistory: [] };
  }
}

export function saveSkillProfile(profile: PlayerSkillProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SKILL_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function updateSkillProfileWithResult(
  prev: PlayerSkillProfile,
  stats: Pick<PlayStats, 'sick' | 'good' | 'bad' | 'shit' | 'misses' | 'accuracy' | 'score'>
): PlayerSkillProfile {
  const songNotes = stats.sick + stats.good + stats.bad + stats.shit + stats.misses;
  if (songNotes < 12) return prev;

  // Guard against ultra-dense scaled Your Mix counts skewing real note statistics
  const safeFactor = songNotes > 50000 ? 50000 / songNotes : 1;
  const s = Math.round(stats.sick * safeFactor);
  const g = Math.round(stats.good * safeFactor);
  const b = Math.round(stats.bad * safeFactor);
  const sh = Math.round(stats.shit * safeFactor);
  const m = Math.round(stats.misses * safeFactor);
  const n = Math.max(1, s + g + b + sh + m);

  const songSick = s / n;
  const songGood = g / n;
  const songBad = b / n;
  const songShit = sh / n;
  const songMiss = m / n;

  // Exponential recency blend (more played weeks -> steady representation, latest weeks slightly weighted)
  const weight = prev.gamesPlayed === 0 ? 1 : Math.max(0.18, 1 / Math.min(6, prev.gamesPlayed + 1));
  const lerp = (a: number, bVal: number) => a * (1 - weight) + bVal * weight;

  const sickRate = lerp(prev.sickRate, songSick);
  const goodRate = lerp(prev.goodRate, songGood);
  const badRate = lerp(prev.badRate, songBad);
  const shitRate = lerp(prev.shitRate, songShit);
  const missRate = lerp(prev.missRate, songMiss);
  const sum = Math.max(0.001, sickRate + goodRate + badRate + shitRate + missRate);

  const next: PlayerSkillProfile = {
    gamesPlayed: prev.gamesPlayed + 1,
    totalNotes: prev.totalNotes + n,
    avgAccuracy: lerp(prev.avgAccuracy, stats.accuracy),
    sickRate: sickRate / sum,
    goodRate: goodRate / sum,
    badRate: badRate / sum,
    shitRate: shitRate / sum,
    missRate: missRate / sum,
    avgScorePerNote: lerp(prev.avgScorePerNote, Math.max(0, stats.score) / Math.max(1, s + g + b + sh)),
    recentHistory: [
      ...prev.recentHistory.slice(-23),
      { accuracy: stats.accuracy, missRate: songMiss, timestampMs: Date.now() },
    ],
  };

  return next;
}

export function recordPlayedResult(stats: PlayStats): PlayerSkillProfile {
  const prev = loadSkillProfile();
  const next = updateSkillProfileWithResult(prev, stats);
  saveSkillProfile(next);
  return next;
}

export interface OpponentJudgementOutcome {
  rating: JudgementRating;
  scoreDelta: number;
  playerHealthDelta: number;
  isMiss: boolean;
}

function deterministicUnitFloat(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Samples an opponent judgement matching the player's learned historical week performance.
 */
export function sampleMatchedOpponentJudgement(
  profile: PlayerSkillProfile,
  seed: number
): OpponentJudgementOutcome {
  const r = deterministicUnitFloat(seed);
  const missT = profile.missRate;
  const shitT = missT + profile.shitRate;
  const badT = shitT + profile.badRate;
  const goodT = badT + profile.goodRate;

  if (r < missT) {
    return {
      rating: 'miss',
      scoreDelta: -10,
      playerHealthDelta: 0.045, // opponent missing slightly favors the player
      isMiss: true,
    };
  }
  if (r < shitT) {
    return { rating: 'shit', scoreDelta: 50, playerHealthDelta: 0, isMiss: false };
  }
  if (r < badT) {
    return { rating: 'bad', scoreDelta: 100, playerHealthDelta: 0, isMiss: false };
  }
  if (r < goodT) {
    return { rating: 'good', scoreDelta: 200, playerHealthDelta: -0.008, isMiss: false };
  }
  return { rating: 'sick', scoreDelta: 350, playerHealthDelta: -0.015, isMiss: false };
}

export function applyOutcomeToOpponentStats(
  prev: OpponentMatchStats,
  outcome: OpponentJudgementOutcome
): OpponentMatchStats {
  const next: OpponentMatchStats = {
    ...prev,
    score: prev.score + outcome.scoreDelta,
    lastJudgement: outcome.rating,
  };
  if (outcome.rating === 'miss') next.misses++;
  else if (outcome.rating === 'sick') next.sick++;
  else if (outcome.rating === 'good') next.good++;
  else if (outcome.rating === 'bad') next.bad++;
  else next.shit++;

  next.accuracy = computeAccuracy(next);
  next.rank = computeRank(next.accuracy, next.misses);
  return next;
}
