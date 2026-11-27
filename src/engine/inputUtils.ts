import type { ChartNote, KeybindPreset, KeyCount, NoteDirection } from './types';

export interface ContainedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaneVisualSpec {
  laneIdx: number;
  direction: NoteDirection; // 0: Left, 1: Down, 2: Up, 3: Right (for Sparrow sprite & color)
  color: string;
  label: string;
  keyHint: string;
  isCenterDiamond?: boolean;
}

export interface StrumlineMetrics {
  spacing: number;
  noteScale: number;
  playerBaseX: number;
  opponentBaseX: number;
}

const DIR_COLORS: Record<NoteDirection, string> = {
  0: '#c24b99',
  1: '#00ffff',
  2: '#12fa05',
  3: '#f9393f',
};

const DIR_LABELS: Record<NoteDirection, string> = {
  0: 'L',
  1: 'D',
  2: 'U',
  3: 'R',
};

export const MULTI_KEY_DIRECTIONS: Record<KeyCount, NoteDirection[]> = {
  4: [0, 1, 2, 3],
  6: [0, 2, 3, 0, 1, 3],
  7: [0, 2, 3, 2, 0, 1, 3],
  9: [0, 1, 2, 3, 2, 0, 1, 2, 3],
};

const MULTI_KEY_CODES: Record<KeyCount, Array<string[]>> = {
  4: [
    ['KeyD', 'ArrowLeft'],
    ['KeyF', 'ArrowDown'],
    ['KeyJ', 'ArrowUp'],
    ['KeyK', 'ArrowRight'],
  ],
  6: [
    ['KeyS'],
    ['KeyD'],
    ['KeyF'],
    ['KeyJ'],
    ['KeyK'],
    ['KeyL'],
  ],
  7: [
    ['KeyS'],
    ['KeyD'],
    ['KeyF'],
    ['Space'],
    ['KeyJ'],
    ['KeyK'],
    ['KeyL'],
  ],
  9: [
    ['KeyA'],
    ['KeyS'],
    ['KeyD'],
    ['KeyF'],
    ['Space'],
    ['KeyH', 'KeyJ'],
    ['KeyJ', 'KeyK'],
    ['KeyK', 'KeyL'],
    ['KeyL', 'Semicolon'],
  ],
};

const PRESET_4K_CODES: Record<KeybindPreset, Array<string[]>> = {
  dfjk: [
    ['KeyD', 'ArrowLeft'],
    ['KeyF', 'ArrowDown'],
    ['KeyJ', 'ArrowUp'],
    ['KeyK', 'ArrowRight'],
  ],
  arrows: [
    ['ArrowLeft', 'KeyD'],
    ['ArrowDown', 'KeyF'],
    ['ArrowUp', 'KeyJ'],
    ['ArrowRight', 'KeyK'],
  ],
  wasd: [
    ['KeyA', 'ArrowLeft'],
    ['KeyS', 'ArrowDown'],
    ['KeyW', 'ArrowUp'],
    ['KeyD', 'ArrowRight'],
  ],
  zxcv: [
    ['KeyZ', 'ArrowLeft'],
    ['KeyX', 'ArrowDown'],
    ['KeyC', 'ArrowUp'],
    ['KeyV', 'ArrowRight'],
  ],
};

const PRESET_4K_HINTS: Record<KeybindPreset, string[]> = {
  dfjk: ['D', 'F', 'J', 'K'],
  arrows: ['←', '↓', '↑', '→'],
  wasd: ['A', 'S', 'W', 'D'],
  zxcv: ['Z', 'X', 'C', 'V'],
};

const MULTI_KEY_HINTS: Record<KeyCount, string[]> = {
  4: ['D', 'F', 'J', 'K'],
  6: ['S', 'D', 'F', 'J', 'K', 'L'],
  7: ['S', 'D', 'F', '⎵', 'J', 'K', 'L'],
  9: ['A', 'S', 'D', 'F', '⎵', 'J', 'K', 'L', ';'],
};

// Distinct clean 9K key map without overlapping H/J/K/L collisions
const CLEAN_9K_CODES: Array<string[]> = [
  ['KeyA'],
  ['KeyS'],
  ['KeyD'],
  ['KeyF'],
  ['Space'],
  ['KeyJ'],
  ['KeyK'],
  ['KeyL'],
  ['Semicolon'],
];

/**
 * Determines whether a loaded FNF character sprite should be horizontally flipped.
 * In V-Slice character JSONs, `flipX: true` means the source artwork natively faces LEFT
 * (player convention), whereas `flipX: false/undefined` means it natively faces RIGHT
 * (opponent convention).
 */
export function shouldFlipCharacter(isPlayerSlot: boolean, configFlipX?: boolean): boolean {
  return isPlayerSlot !== Boolean(configFlipX);
}

/**
 * Computes visual specs (sprite direction, color, label, key hint) for each lane in 4K/6K/7K/9K.
 */
export function getKeyLaneSpecs(keyCount: KeyCount, preset: KeybindPreset = 'dfjk'): LaneVisualSpec[] {
  const dirs = MULTI_KEY_DIRECTIONS[keyCount];
  const hints = keyCount === 4 ? PRESET_4K_HINTS[preset] : MULTI_KEY_HINTS[keyCount];
  return dirs.map((direction, laneIdx) => {
    const isCenterDiamond = (keyCount === 7 && laneIdx === 3) || (keyCount === 9 && laneIdx === 4);
    return {
      laneIdx,
      direction,
      color: isCenterDiamond ? '#f9cf51' : DIR_COLORS[direction],
      label: isCenterDiamond ? '★' : DIR_LABELS[direction],
      keyHint: hints[laneIdx] || '',
      isCenterDiamond,
    };
  });
}

/**
 * Builds KeyboardEvent.code -> lane index (0..keyCount-1) lookup map.
 */
export function buildKeyCodeMap(keyCount: KeyCount, preset: KeybindPreset): Record<string, number> {
  const map: Record<string, number> = {};
  const groups =
    keyCount === 4
      ? PRESET_4K_CODES[preset]
      : keyCount === 9
        ? CLEAN_9K_CODES
        : MULTI_KEY_CODES[keyCount];

  groups.forEach((codes, laneIdx) => {
    for (const code of codes) {
      map[code] = laneIdx;
    }
  });
  return map;
}

/**
 * Computes strumline spacing, scale, and base X positions for 4K / 6K / 7K / 9K.
 */
export function getStrumlineMetrics(
  keyCount: KeyCount,
  virtualWidth: number,
  middlescroll: boolean
): StrumlineMetrics {
  const spacing = keyCount === 4 ? 112 : keyCount === 6 ? 76 : keyCount === 7 ? 64 : 46;
  const noteScale = keyCount === 4 ? 0.68 : keyCount === 6 ? 0.50 : keyCount === 7 ? 0.43 : 0.32;
  const groupSpan = (keyCount - 1) * spacing;

  if (middlescroll) {
    const playerBaseX = (virtualWidth - groupSpan) * 0.5;
    return {
      spacing,
      noteScale,
      playerBaseX,
      opponentBaseX: 72,
    };
  }

  const margin = keyCount === 9 ? 54 : keyCount >= 6 ? 68 : 95;
  const opponentBaseX = margin;
  const playerBaseX = virtualWidth - margin - groupSpan;
  return {
    spacing,
    noteScale,
    playerBaseX,
    opponentBaseX,
  };
}

/**
 * Remaps / expands standard 4K chart notes deterministically into 6K / 7K / 9K lanes
 * (inspired by Leather Engine's mania/multi-key converter), while preserving native
 * multi-key charts untouched.
 */
export function expandNotesToKeyCount(notes: ChartNote[], targetKeyCount: KeyCount): ChartNote[] {
  if (targetKeyCount === 4) {
    return notes.map((n) => ({
      ...n,
      lane: (n.lane % 4) + (n.isPlayer ? 0 : 4),
      direction: (n.lane % 4) as NoteDirection,
    }));
  }

  const dirs = MULTI_KEY_DIRECTIONS[targetKeyCount];
  // Check if chart already contains native multi-key lanes (>= 4 on either side)
  const hasNativeMulti = notes.some((n) => (n.isPlayer ? n.lane >= 4 : n.lane >= 8));
  if (hasNativeMulti) {
    return notes.map((n) => {
      const localLane = Math.max(0, Math.min(targetKeyCount - 1, n.isPlayer ? n.lane : n.lane - targetKeyCount));
      return {
        ...n,
        lane: n.isPlayer ? localLane : localLane + targetKeyCount,
        direction: dirs[localLane] ?? n.direction,
      };
    });
  }

  // Spread 4K chart notes across EVERY lane in 6K / 7K / 9K and add rhythmic multi-key doubles on heavy beats
  const lanePools: Record<KeyCount, Record<number, number[]>> = {
    4: { 0: [0], 1: [1], 2: [2], 3: [3] },
    6: { 0: [0, 3], 1: [4, 1], 2: [1, 4], 3: [2, 5] },
    7: { 0: [0, 4], 1: [5, 3], 2: [1, 3], 3: [2, 6] },
    9: { 0: [0, 5], 1: [1, 6], 2: [2, 4, 7], 3: [3, 8] },
  };

  const pool = lanePools[targetKeyCount];
  const expanded: ChartNote[] = [];
  const dirCounters = [0, 0, 0, 0];

  for (let idx = 0; idx < notes.length; idx++) {
    const note = notes[idx];
    const dir4 = note.direction % 4;
    const candidates = pool[dir4] || [dir4];
    const cIdx = dirCounters[dir4]++;
    const pickedLocal = candidates[cIdx % candidates.length];

    expanded.push({
      ...note,
      lane: note.isPlayer ? pickedLocal : pickedLocal + targetKeyCount,
      direction: dirs[pickedLocal] ?? note.direction,
    });

    // For 7K / 9K conversions of sparser 4K charts, also add an extra split chord note every 4th note
    // so all extra lanes see steady action across the entire chart
    if (candidates.length > 1 && idx % 4 === 2 && note.sustainLengthMs === 0) {
      const partnerLocal = candidates[(cIdx + 1) % candidates.length];
      expanded.push({
        ...note,
        id: `${note.id}-mk`,
        lane: note.isPlayer ? partnerLocal : partnerLocal + targetKeyCount,
        direction: dirs[partnerLocal] ?? note.direction,
      });
    }
  }

  return expanded;
}

/**
 * Computes the rendered bounding box of `object-contain` content inside a container element.
 */
export function getContainedRect(
  containerWidth: number,
  containerHeight: number,
  contentWidth: number,
  contentHeight: number
): ContainedRect {
  if (containerWidth <= 0 || containerHeight <= 0 || contentWidth <= 0 || contentHeight <= 0) {
    return { x: 0, y: 0, width: Math.max(1, containerWidth), height: Math.max(1, containerHeight) };
  }
  const containerRatio = containerWidth / containerHeight;
  const contentRatio = contentWidth / contentHeight;

  if (contentRatio > containerRatio) {
    const width = containerWidth;
    const height = containerWidth / contentRatio;
    return {
      x: 0,
      y: (containerHeight - height) * 0.5,
      width,
      height,
    };
  }

  const height = containerHeight;
  const width = containerHeight * contentRatio;
  return {
    x: (containerWidth - width) * 0.5,
    y: 0,
    width,
    height,
  };
}

/**
 * Maps a virtual canvas X coordinate (0..1280) to an active lane index (0..keyCount-1).
 */
export function mapCanvasXToLane(
  virtualX: number,
  virtualWidth: number,
  middlescroll: boolean,
  keyCount: KeyCount = 4,
  allowFullCanvasZones = true
): number | null {
  if (virtualX < 0 || virtualX > virtualWidth) return null;

  const { spacing, playerBaseX } = getStrumlineMetrics(keyCount, virtualWidth, middlescroll);
  const minPlayerX = playerBaseX - spacing * 0.65;
  const maxPlayerX = playerBaseX + spacing * (keyCount - 1 + 0.65);

  if (virtualX >= minPlayerX && virtualX <= maxPlayerX) {
    const rawIdx = Math.round((virtualX - playerBaseX) / spacing);
    return Math.max(0, Math.min(keyCount - 1, rawIdx));
  }

  if (!allowFullCanvasZones) {
    return null;
  }

  const zone = Math.floor((virtualX / virtualWidth) * keyCount);
  return Math.max(0, Math.min(keyCount - 1, zone));
}

/**
 * Maps a clientX coordinate within a horizontal multi-lane touch pad container to 0..keyCount-1.
 */
export function mapStripXToLane(
  clientX: number,
  stripLeft: number,
  stripWidth: number,
  keyCount: KeyCount = 4
): number | null {
  if (stripWidth <= 0) return null;
  const rel = (clientX - stripLeft) / stripWidth;
  if (rel < 0 || rel > 1) return null;
  const idx = Math.floor(rel * keyCount);
  return Math.max(0, Math.min(keyCount - 1, idx));
}

/**
 * Computes camera focus coordinates clamped safely so neither opponent nor player clips off screen.
 */
export function computeCameraFocusTarget(params: {
  target: 'bf' | 'dad' | 'gf' | 'mid';
  stageId: string;
  stageZoom: number;
  virtualWidth?: number;
  bfPos: [number, number];
  dadPos: [number, number];
  gfPos: [number, number];
  bfOff?: [number, number];
  dadOff?: [number, number];
  gfOff?: [number, number];
}): { x: number; y: number } {
  const {
    target,
    stageId,
    stageZoom,
    virtualWidth = 1280,
    bfPos,
    dadPos,
    gfPos,
    bfOff,
    dadOff,
    gfOff,
  } = params;
  const midX = (bfPos[0] + dadPos[0]) * 0.5;
  const minFootY = Math.min(bfPos[1], dadPos[1]);

  if (stageId === 'babsBackyard') {
    if (target === 'dad') return { x: 520, y: 420 };
    if (target === 'bf') return { x: 930, y: 295 };
    if (target === 'gf') return { x: 900, y: 295 };
    return { x: 700, y: 360 };
  }

  if (stageId === 'sserafim') {
    const baseMidX = 240;
    const baseMidY = 235;
    const panX = target === 'dad' ? -260 : target === 'bf' ? 320 : 0;
    const panY = target === 'bf' ? 60 : 0;
    return { x: baseMidX + panX, y: baseMidY + panY };
  }

  if (stageZoom <= 0.6) {
    const panX = target === 'dad' ? -110 : target === 'bf' ? 110 : 0;
    return { x: midX + panX, y: minFootY - 260 };
  }

  const zoom = Math.max(0.45, stageZoom || 0.9);
  const halfW = virtualWidth / (2 * zoom);
  const bOff = bfOff || [-100, -100];
  const dOff = dadOff || [150, -100];
  const gOff = gfOff || [0, 0];

  let rawX = midX;
  let rawY = minFootY - 295;
  if (target === 'bf') {
    rawX = bfPos[0] + bOff[0] - 80;
    rawY = bfPos[1] + bOff[1] - 255;
  } else if (target === 'dad') {
    rawX = dadPos[0] + dOff[0] + 60;
    rawY = dadPos[1] + dOff[1] - 255;
  } else if (target === 'gf') {
    rawX = gfPos[0] + gOff[0];
    rawY = gfPos[1] + gOff[1] - 275;
  }

  const fitMinX = bfPos[0] + 210 - halfW;
  const fitMaxX = dadPos[0] - 210 + halfW;
  const clampLo = fitMinX <= fitMaxX ? fitMinX : midX - 110;
  const clampHi = fitMinX <= fitMaxX ? fitMaxX : midX + 110;
  const x = Math.max(clampLo, Math.min(clampHi, rawX));

  const baseY = minFootY - 295;
  const y = Math.max(baseY - 45, Math.min(baseY + 30, rawY));
  return { x, y };
}

/**
 * Resolves the effective keyCount for gameplay: native multi-key charts (6K/7K/9K)
 * keep their native lane count, while standard 4K charts adopt the user's selected keyCount.
 */
export function resolveTargetKeyCount(
  chartKeyCount: KeyCount | undefined,
  userKeyCount: KeyCount | undefined
): KeyCount {
  if (chartKeyCount && chartKeyCount > 4) {
    return chartKeyCount;
  }
  return userKeyCount || 4;
}

/**
 * Computes sample-accurate playback time in ms compensating for pre-start buffer
 * and WebAudio output hardware latency so vocals and notes stay tightly aligned.
 */
export function computeEffectiveSongTimeMs(
  pauseOffsetMs: number,
  currentTimeSec: number,
  startAudioTimeSec: number,
  playbackRate: number,
  outputLatencySec = 0
): number {
  if (currentTimeSec < startAudioTimeSec) {
    return Math.max(0, pauseOffsetMs);
  }
  const safeLatency = Math.max(0, Math.min(0.25, outputLatencySec || 0));
  const rawElapsedSec = Math.max(0, currentTimeSec - startAudioTimeSec - safeLatency);
  return Math.max(0, pauseOffsetMs + rawElapsedSec * 1000 * playbackRate);
}

/**
 * Converts Psych Engine top-left character coordinates into Funkin' bottom-center anchor coords.
 */
export function psychTopLeftToBottomCenter(
  topLeftX: number,
  topLeftY: number,
  frameWidth: number,
  frameHeight: number
): [number, number] {
  return [Math.round(topLeftX + frameWidth * 0.5), Math.round(topLeftY + frameHeight)];
}

/**
 * Selects the Week 6 school background girls animation set (Roses uses scared girls!).
 */
export function selectSchoolFreaksAnim(songId?: string): {
  leftPrefix: string;
  rightPrefix: string;
  isScared: boolean;
} {
  const isScared = (songId || '').toLowerCase().includes('roses');
  return {
    leftPrefix: isScared ? 'BG fangirls dissuaded' : 'BG girls group',
    rightPrefix: isScared ? 'BG fangirls dissuaded' : 'BG girls group',
    isScared,
  };
}

/**
 * Selects animated prop frames supporting prefix-less packer sheets (like Week 6 weebTrees).
 */
export function pickStagePropFrames<T extends { name: string }>(
  frames: T[],
  prefix?: string,
  frameIndices?: number[]
): T[] {
  let matched = frames;
  if (prefix && prefix.length > 0) {
    matched = frames.filter((f) => f.name.startsWith(prefix));
  }
  if (frameIndices && frameIndices.length > 0 && matched.length > 0) {
    const out: T[] = [];
    for (const idx of frameIndices) {
      if (idx >= 0 && idx < matched.length) out.push(matched[idx]);
    }
    if (out.length > 0) return out;
  }
  return matched;
}

/**
 * Exact HaxeFlixel FlxCamera parallax projection from world coordinate to screen coordinate.
 * Uses camScroll = camCoord - viewportSize * 0.5 so scroll != 1 layers (like Week 4 limoSunset,
 * bgLimo, limoDancers, sserafim, shaggySky, and babsBackyard) align cleanly around camera center.
 */
export function computeParallaxScreenCoord(
  worldCoord: number,
  camCoord: number,
  camZoom: number,
  scrollFactor: number,
  viewportSize: number
): number {
  const camScroll = camCoord - viewportSize * 0.5;
  return viewportSize * 0.5 + (worldCoord - camScroll * scrollFactor - viewportSize * 0.5) * camZoom;
}

/**
 * Selects alternating beat animation name (`danceLeft` / `danceRight`, or scared variants)
 * for stage dancer props such as Week 4 limoDancers and Week 6 school freaks.
 */
export function selectDancerPropAnimName(
  animations: Array<{ name: string }>,
  beat: number,
  songId?: string
): string | null {
  const hasLeft = animations.some((a) => a.name === 'danceLeft');
  const hasRight = animations.some((a) => a.name === 'danceRight');
  if (!hasLeft || !hasRight) return null;

  const isEven = Math.abs(beat) % 2 === 0;
  if (selectSchoolFreaksAnim(songId).isScared) {
    const scaredName = isEven ? 'danceLeft-scared' : 'danceRight-scared';
    if (animations.some((a) => a.name === scaredName)) return scaredName;
  }
  return isEven ? 'danceLeft' : 'danceRight';
}

/**
 * Evaluates Indie Cross Blue vs Orange bone dodge outcomes:
 * - orange / sans / hadoken / roundabout: player MUST dodge (dodge succeeds, standing gets hit)
 * - blue: player MUST NOT move (standing succeeds, dodging triggers heavy damage)
 */
export function evaluateSansBoneDodgeResult(
  kind: 'sans' | 'orange' | 'blue' | 'hadoken' | 'roundabout',
  playerDodged: boolean
): 'dodged' | 'hit' | 'safe' {
  if (kind === 'blue') {
    return playerDodged ? 'hit' : 'safe';
  }
  return playerDodged ? 'dodged' : 'hit';
}

/**
 * Computes seamless continuous corridor scroll offsets and indicates when a hallway strip
 * completes a clean full tile wrap so sprites swap without Z-to-A snapping.
 */
export function computeSeamlessHallwayScroll(
  prevOffset: number,
  deltaPx: number,
  tileWidth: number
): { offset: number; wrapped: boolean } {
  const safeW = Math.max(1, tileWidth);
  const raw = prevOffset + Math.max(0, deltaPx);
  const wrapped = raw >= safeW;
  return {
    offset: raw % safeW,
    wrapped,
  };
}

/**
 * Returns true when God Eater `pshaggy` should render separate `'solo_legs0000'` beneath floating torso.
 */
export function shouldDrawShaggySoloLegs(characterId: string, animName: string): boolean {
  return characterId === 'pshaggy' && (animName === 'idle' || animName === 'stand');
}

/**
 * Returns true when Botplay should activate Cuphead's Card Parry / Super Counter Attack:
 * either immediately at >=40% card meter while Cuphead is shooting pew projectiles,
 * or at 100% full super charge.
 */
export function shouldBotplayTriggerCupAttack(cupPewActive: boolean, cupCardPct: number): boolean {
  return (cupPewActive && cupCardPct >= 40) || cupCardPct >= 100;
}

/**
 * Returns true if a note kind is a hazard/mine that hurts the player if hit (so Botplay must skip it).
 */
export function isHazardMineKind(kind?: string): boolean {
  if (!kind) return false;
  const k = kind.toLowerCase();
  return k === 'hurt' || k === 'mine' || k === 'blue_bone' || k.includes('mine');
}

