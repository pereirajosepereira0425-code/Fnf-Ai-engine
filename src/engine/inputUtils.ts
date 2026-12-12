import type { ChartNote, KeybindPreset, KeyCount, NoteDirection } from './types';

export interface ContainedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const MIN_KEY_COUNT = 1;
export const MAX_KEY_COUNT = 20;
export const YOUR_MIX_MIN_DISPLAY_KEYS = 21;
export const YOUR_MIX_MAX_DISPLAY_KEYS = 5_484_094_245;
export const YOUR_MIX_ULTRA_NINES_DIGITS = 285;
export const YOUR_MIX_ULTRA_NINES_STR = '9'.repeat(YOUR_MIX_ULTRA_NINES_DIGITS);
export const YOUR_MIX_777_DIGITS = 777;
export const YOUR_MIX_QUINTILLION_STR = '959230691832896683980'.repeat(37); // exact 777 digits
export const YOUR_MIX_QUINTILLION_BPM_DISPLAY = '164,522,827,350';
export const YOUR_MIX_5252_DIGITS = 5252;
export const YOUR_MIX_5252_STR = '5252'.repeat(1313); // exact 5,252 digits — strictly 5 and 2 only (4 * 1313 = 5252)
export const YOUR_MIX_5252_BPM_DISPLAY = '3,290,456,547,000'; // exact 20x faster BPM than 777-digit tier
export const YOUR_MIX_STANDARD_ENGINE_LANES = 128;
export const YOUR_MIX_MAX_ENGINE_LANES = 512;
export const YOUR_MIX_TARGET_NOTES = 700_000_000_000_000;
export const YOUR_MIX_QUINTILLION_TARGET_NOTES = 2_100_000_000_000_000;
export const YOUR_MIX_5252_TARGET_NOTES = 6_300_000_000_000_000;
// Arbitrary-precision total note counts (60..120 digits) so the full-size FNF combo number literally stretches through both edges of the screen
export const YOUR_MIX_TARGET_NOTES_BIG_STR = '70' + '0'.repeat(58); // 60 digits
export const YOUR_MIX_ULTRA_NINES_TARGET_NOTES_BIG_STR = '99' + '0'.repeat(68); // 70 digits
export const YOUR_MIX_QUINTILLION_TARGET_NOTES_BIG_STR = '21' + '0'.repeat(88); // 90 digits
export const YOUR_MIX_5252_TARGET_NOTES_BIG_STR = '63' + '0'.repeat(118); // 120 digits

export function formatBigDigitsWithCommas(rawDigits: string): string {
  const clean = rawDigits.replace(/^0+(?=\d)/, '');
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatCompactBigNotes(rawDigits: string): string {
  const withCommas = formatBigDigitsWithCommas(rawDigits);
  if (rawDigits.length <= 21) return withCommas;
  return `${withCommas.slice(0, 19)}... (${rawDigits.length} digits)`;
}

export function clampKeyCount(raw: unknown): KeyCount {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 4;
  return Math.max(MIN_KEY_COUNT, Math.min(MAX_KEY_COUNT, Math.round(n)));
}

export function clampYourMixDisplayKeys(raw: unknown): number {
  if (typeof raw === 'string') {
    const digits = raw.replace(/[,\s_]/g, '');
    if (digits === YOUR_MIX_ULTRA_NINES_STR || (/^\d+$/.test(digits) && digits.length > 10)) {
      return YOUR_MIX_MAX_DISPLAY_KEYS;
    }
    const n = Number(digits);
    if (!Number.isFinite(n)) return YOUR_MIX_MAX_DISPLAY_KEYS;
    return Math.max(YOUR_MIX_MIN_DISPLAY_KEYS, Math.min(YOUR_MIX_MAX_DISPLAY_KEYS, Math.round(n)));
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return YOUR_MIX_MAX_DISPLAY_KEYS;
  return Math.max(YOUR_MIX_MIN_DISPLAY_KEYS, Math.min(YOUR_MIX_MAX_DISPLAY_KEYS, Math.round(n)));
}

export interface YourMixKeySpec {
  numericClamp: number;
  rawDigitsStr: string;
  formattedStr: string;
  compactBadgeStr: string;
  engineLanes: KeyCount;
  isUltraNines: boolean;
  isQuintillion: boolean;
  isHyper5252: boolean;
  notesTarget: number;
  notesTargetBigStr: string;
  notesCompactStr: string;
}

export function resolveYourMixKeySpec(raw: unknown): YourMixKeySpec {
  const withBig = (
    base: Omit<YourMixKeySpec, 'notesTargetBigStr' | 'notesCompactStr'>,
    bigStr: string
  ): YourMixKeySpec => ({
    ...base,
    notesTargetBigStr: bigStr,
    notesCompactStr: formatCompactBigNotes(bigStr),
  });

  if (typeof raw === 'string') {
    if (/\(5,?252\s*d(?:igits)?/i.test(raw)) {
      return withBig(
        {
          numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
          rawDigitsStr: YOUR_MIX_5252_STR,
          formattedStr: `${YOUR_MIX_5252_STR.slice(0, 21)}... (${YOUR_MIX_5252_DIGITS} digits)`,
          compactBadgeStr: `${YOUR_MIX_5252_STR.slice(0, 12)}... (${YOUR_MIX_5252_DIGITS}d · 20×BPM · 180M)`,
          engineLanes: YOUR_MIX_MAX_ENGINE_LANES,
          isUltraNines: false,
          isQuintillion: false,
          isHyper5252: true,
          notesTarget: YOUR_MIX_5252_TARGET_NOTES,
        },
        YOUR_MIX_5252_TARGET_NOTES_BIG_STR
      );
    }
    if (/\(777\s*d(?:igits)?/i.test(raw)) {
      return withBig(
        {
          numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
          rawDigitsStr: YOUR_MIX_QUINTILLION_STR,
          formattedStr: `${YOUR_MIX_QUINTILLION_STR.slice(0, 21)}... (${YOUR_MIX_777_DIGITS} digits)`,
          compactBadgeStr: `${YOUR_MIX_QUINTILLION_STR.slice(0, 15)}... (${YOUR_MIX_777_DIGITS}d · 3×N · 30×BPM)`,
          engineLanes: YOUR_MIX_MAX_ENGINE_LANES,
          isUltraNines: false,
          isQuintillion: true,
          isHyper5252: false,
          notesTarget: YOUR_MIX_QUINTILLION_TARGET_NOTES,
        },
        YOUR_MIX_QUINTILLION_TARGET_NOTES_BIG_STR
      );
    }
    const clean = raw.replace(/[,\s_]/g, '');
    if (/^\d+$/.test(clean) && clean.length >= 2) {
      if (clean === YOUR_MIX_5252_STR || clean.length >= YOUR_MIX_5252_DIGITS) {
        const capped = clean.slice(0, YOUR_MIX_5252_DIGITS);
        return withBig(
          {
            numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
            rawDigitsStr: capped,
            formattedStr: `${capped.slice(0, 21)}... (${capped.length} digits)`,
            compactBadgeStr: `${capped.slice(0, 12)}... (${capped.length}d · 20×BPM · 180M)`,
            engineLanes: YOUR_MIX_MAX_ENGINE_LANES,
            isUltraNines: false,
            isQuintillion: false,
            isHyper5252: true,
            notesTarget: YOUR_MIX_5252_TARGET_NOTES,
          },
          YOUR_MIX_5252_TARGET_NOTES_BIG_STR
        );
      }
      if (clean === YOUR_MIX_QUINTILLION_STR || clean.length >= YOUR_MIX_777_DIGITS) {
        return withBig(
          {
            numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
            rawDigitsStr: clean,
            formattedStr: `${clean.slice(0, 21)}... (${clean.length} digits)`,
            compactBadgeStr: `${clean.slice(0, 15)}... (${clean.length}d · 3×N · 30×BPM)`,
            engineLanes: YOUR_MIX_MAX_ENGINE_LANES,
            isUltraNines: false,
            isQuintillion: true,
            isHyper5252: false,
            notesTarget: YOUR_MIX_QUINTILLION_TARGET_NOTES,
          },
          YOUR_MIX_QUINTILLION_TARGET_NOTES_BIG_STR
        );
      }
      if (clean === YOUR_MIX_ULTRA_NINES_STR || (clean.length >= YOUR_MIX_ULTRA_NINES_DIGITS && clean.length < YOUR_MIX_777_DIGITS)) {
        const isUltra = clean === YOUR_MIX_ULTRA_NINES_STR;
        return withBig(
          {
            numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
            rawDigitsStr: clean,
            formattedStr: clean,
            compactBadgeStr: isUltra
              ? `999999999999999999999999... (${YOUR_MIX_ULTRA_NINES_DIGITS}×9)`
              : `${clean.slice(0, 18)}... (${clean.length}d)`,
            engineLanes: YOUR_MIX_MAX_ENGINE_LANES,
            isUltraNines: isUltra,
            isQuintillion: false,
            isHyper5252: false,
            notesTarget: YOUR_MIX_TARGET_NOTES,
          },
          YOUR_MIX_ULTRA_NINES_TARGET_NOTES_BIG_STR
        );
      }
      const asNum = Number(clean);
      if (Number.isFinite(asNum) && asNum <= YOUR_MIX_MAX_DISPLAY_KEYS) {
        const clamped = Math.max(YOUR_MIX_MIN_DISPLAY_KEYS, Math.round(asNum));
        const fmt = clamped.toLocaleString('en-US');
        return withBig(
          {
            numericClamp: clamped,
            rawDigitsStr: String(clamped),
            formattedStr: fmt,
            compactBadgeStr: fmt,
            engineLanes: Math.max(YOUR_MIX_MIN_DISPLAY_KEYS, Math.min(YOUR_MIX_STANDARD_ENGINE_LANES, clamped)),
            isUltraNines: false,
            isQuintillion: false,
            isHyper5252: false,
            notesTarget: YOUR_MIX_TARGET_NOTES,
          },
          YOUR_MIX_TARGET_NOTES_BIG_STR
        );
      }
      // Multi-digit integer > 10 digits (> 5,484,094,245): unlock 512 single-pixel laser lanes
      return withBig(
        {
          numericClamp: YOUR_MIX_MAX_DISPLAY_KEYS,
          rawDigitsStr: clean,
          formattedStr: clean.length <= 24 ? clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : clean,
          compactBadgeStr: clean.length > 24 ? `${clean.slice(0, 18)}... (${clean.length}d)` : clean.replace(/\B(?=(\d{3})+(?!\d))/g, ','),
          engineLanes: clean.length > 10 ? YOUR_MIX_MAX_ENGINE_LANES : YOUR_MIX_STANDARD_ENGINE_LANES,
          isUltraNines: false,
          isQuintillion: false,
          isHyper5252: false,
          notesTarget: YOUR_MIX_TARGET_NOTES,
        },
        YOUR_MIX_ULTRA_NINES_TARGET_NOTES_BIG_STR
      );
    }
  }
  const safe = clampYourMixDisplayKeys(raw);
  const fmt = safe.toLocaleString('en-US');
  return withBig(
    {
      numericClamp: safe,
      rawDigitsStr: String(safe),
      formattedStr: fmt,
      compactBadgeStr: fmt,
      engineLanes: Math.max(YOUR_MIX_MIN_DISPLAY_KEYS, Math.min(YOUR_MIX_STANDARD_ENGINE_LANES, safe)),
      isUltraNines: false,
      isQuintillion: false,
      isHyper5252: false,
      notesTarget: YOUR_MIX_TARGET_NOTES,
    },
    YOUR_MIX_TARGET_NOTES_BIG_STR
  );
}

export function resolveYourMixEngineLanes(displayKeys: number | string): KeyCount {
  return resolveYourMixKeySpec(displayKeys).engineLanes;
}

export function clampEngineKeyCount(raw: unknown): KeyCount {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 4;
  return Math.max(MIN_KEY_COUNT, Math.min(YOUR_MIX_MAX_ENGINE_LANES, Math.round(n)));
}

/**
 * Scales genuine hit counts in SoniBuild36 Your Mix proportionally toward the 700,000,000,000,000 target.
 */
export function computeYourMixScaledHits(
  rawHits: number,
  totalPlayerNotes: number,
  targetDisplayTotal = YOUR_MIX_TARGET_NOTES
): number {
  if (rawHits <= 0) return 0;
  const safeTotal = Math.max(1, totalPlayerNotes);
  if (rawHits >= safeTotal) return targetDisplayTotal;
  return Math.max(1, Math.round((rawHits / safeTotal) * targetDisplayTotal));
}

/**
 * Exact arbitrary-precision BigInt scaling for SoniBuild36 Your Mix hit & combo counts
 * (60–120 digits, with zero scientific notation or floating-point rounding drift).
 */
export function computeYourMixScaledHitsBig(
  rawHits: number,
  totalPlayerNotes: number,
  targetDisplayBig: bigint
): bigint {
  if (rawHits <= 0 || targetDisplayBig <= 0n) return 0n;
  const safeHits = BigInt(Math.floor(rawHits));
  const safeTotal = BigInt(Math.max(1, Math.floor(totalPlayerNotes)));
  if (safeHits >= safeTotal) return targetDisplayBig;
  const scaled = (safeHits * targetDisplayBig) / safeTotal;
  return scaled > 0n ? scaled : 1n;
}

export interface EyeJumpscarePose {
  cx: number;
  cy: number;
  drawW: number;
  drawH: number;
  rotationRad: number;
  isFullScream: boolean;
  backdropAlpha: number;
  redFlashAlpha: number;
  pupilPulse: number;
}

/**
 * Mirrors SoniBuild36's original 50 FPS `javiergrito_rebuilt` Sparrow frame rig (`frameX`, `frameY`,
 * `width`, `height`, and exact held-keyframe atlas coordinates `(x, y)`) so the Your Mix eye sprite
 * replays the exact same rise, squash-coil, lunge, violent scream jitter, and strobe timing.
 */
export function computeEyeJumpscarePose(
  frame: { x: number; y: number; width: number; height: number; frameX?: number; frameY?: number; frameWidth?: number; frameHeight?: number },
  frameIndex: number,
  totalFrames: number,
  canvasW = 1280,
  canvasH = 720
): EyeJumpscarePose {
  const fw = Math.max(1, frame.frameWidth || canvasW);
  const fh = Math.max(1, frame.frameHeight || canvasH);
  const scaleX = canvasW / fw;
  const scaleY = canvasH / fh;
  const rawX = -(frame.frameX || 0) * scaleX;
  const rawY = -(frame.frameY || 0) * scaleY;
  const rawW = frame.width * scaleX;
  const rawH = frame.height * scaleY;
  const isFullScream = frame.width >= fw - 2 && frame.height >= fh - 2;

  // Hash solely off the atlas source tile (x, y) so duplicate held frames (e.g. Screamer0024..0027) freeze cleanly and snap together
  const tileSeed = Math.imul((frame.x + 17) | 0, 0x9e3779b1) ^ Math.imul((frame.y + 31) | 0, 0x85ebca6b);
  const h1 = (((tileSeed >>> 0) & 0xff) / 255) * 2 - 1;
  const h2 = ((((tileSeed >>> 8) >>> 0) & 0xff) / 255) * 2 - 1;
  const h3 = ((((tileSeed >>> 16) >>> 0) & 0xff) / 255) * 2 - 1;

  if (!isFullScream) {
    const progress = Math.max(0, Math.min(1, frameIndex / Math.max(1, Math.min(15, totalFrames))));
    // Preserve Javier's exact trimmed bounding box position & squash-and-stretch lunge from the bottom edge
    return {
      cx: rawX + rawW * 0.5,
      cy: rawY + rawH * 0.5,
      drawW: rawW * 1.06,
      drawH: rawH * 1.08,
      rotationRad: h3 * 0.08 * progress,
      isFullScream: false,
      backdropAlpha: progress * 0.55,
      redFlashAlpha: progress > 0.7 ? (progress - 0.7) * 0.9 : 0,
      pupilPulse: 1 + progress * 0.25,
    };
  }

  const screamSpan = Math.max(1, totalFrames - 15);
  const screamT = Math.max(0, Math.min(1, (frameIndex - 15) / screamSpan));
  const intensity = 1 - screamT * 0.18;
  const zoom = 1.18 + Math.abs(h1) * 0.24;
  return {
    cx: canvasW * 0.5 + h1 * 76 * intensity,
    cy: canvasH * 0.5 + h2 * 52 * intensity,
    drawW: canvasW * zoom * (1 + h3 * 0.09),
    drawH: canvasH * zoom * (1 - h3 * 0.08),
    rotationRad: h3 * 0.14 * intensity,
    isFullScream: true,
    backdropAlpha: 0.92,
    redFlashAlpha: ((tileSeed >>> 24) & 1) === 0 ? 0.36 * intensity : 0.14 * intensity,
    pupilPulse: 1.25 + Math.abs(h2) * 0.35,
  };
}

/**
 * Determines exact Botplay Jump/Duck/Release behavior for Cruel Whispers Oblivion (`vorex`)
 * so Botplay ONLY holds Jump or Duck during active hazards / Hold QTEs and releases immediately afterward.
 */
export function resolveVorexBotAction(
  attack: { active: boolean; kind: 'jump' | 'duck'; elapsedMs: number; impactMs: number; hitEvaluated: boolean } | null,
  qteMode: 'hold' | 'mash' | null,
  qteProgress: number
): 'jump' | 'duck' | 'release' {
  if (attack && attack.active) {
    if (!attack.hitEvaluated && attack.elapsedMs >= attack.impactMs - 240) {
      return attack.kind;
    }
    if (attack.hitEvaluated && attack.elapsedMs < attack.impactMs + 130) {
      return attack.kind;
    }
  }
  if (qteMode === 'hold' && qteProgress < 100) {
    return 'jump';
  }
  return 'release';
}

export interface LaneVisualSpec {
  laneIdx: number;
  direction: NoteDirection; // 0: Left, 1: Down, 2: Up, 3: Right (for Sparrow sprite & fallback)
  color: string;
  label: string;
  keyHint: string;
  isCenterDiamond?: boolean;
  ekColorName?: string;
  hueRotateDeg?: number;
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

const EK_PALETTE: Array<{ name: string; color: string; label: string; hue: number }> = [
  { name: 'purple', color: '#c24b99', label: 'L', hue: 0 },
  { name: 'blue', color: '#00ffff', label: 'D', hue: 0 },
  { name: 'green', color: '#12fa05', label: 'U', hue: 0 },
  { name: 'red', color: '#f9393f', label: 'R', hue: 0 },
  { name: 'white', color: '#f9cf51', label: '★', hue: 0 },
  { name: 'yellow', color: '#facc15', label: 'Y', hue: 0 },
  { name: 'violet', color: '#a855f7', label: 'V', hue: 0 },
  { name: 'darkred', color: '#dc2626', label: 'B', hue: 0 },
  { name: 'dark', color: '#1e3a8a', label: 'N', hue: 0 },
  { name: 'orange', color: '#fb923c', label: 'O', hue: 0 },
  { name: 'blue', color: '#2dd4bf', label: 'T', hue: 145 },
  { name: 'green', color: '#a3e635', label: 'M', hue: 38 },
  { name: 'purple', color: '#f472b6', label: 'P', hue: 48 },
  { name: 'yellow', color: '#fde047', label: 'G', hue: 22 },
  { name: 'red', color: '#fb7185', label: 'C', hue: 330 },
  { name: 'violet', color: '#818cf8', label: 'I', hue: 300 },
  { name: 'orange', color: '#f59e0b', label: 'A', hue: 195 },
  { name: 'white', color: '#e2e8f0', label: 'W', hue: 120 },
  { name: 'darkred', color: '#991b1b', label: 'K', hue: 260 },
  { name: 'dark', color: '#0ea5e9', label: 'S', hue: 210 },
];

export function buildMultiKeyDirections(rawCount: KeyCount): NoteDirection[] {
  const kc = clampEngineKeyCount(rawCount);
  if (kc === 4) return [0, 1, 2, 3];
  if (kc === 6) return [0, 2, 3, 0, 1, 3];
  if (kc === 7) return [0, 2, 3, 2, 0, 1, 3];
  if (kc === 9) return [0, 1, 2, 3, 2, 0, 1, 2, 3];

  const out: NoteDirection[] = [];
  const hasCenter = kc % 2 === 1;
  const centerIdx = hasCenter ? Math.floor(kc / 2) : -1;
  for (let i = 0; i < kc; i++) {
    if (i === centerIdx) {
      out.push(2);
    } else if (!hasCenter) {
      out.push((i % 4) as NoteDirection);
    } else if (i < centerIdx) {
      out.push((i % 4) as NoteDirection);
    } else {
      out.push(((i - centerIdx - 1) % 4) as NoteDirection);
    }
  }
  return out;
}

export const MULTI_KEY_DIRECTIONS: Record<number, NoteDirection[]> = Object.fromEntries(
  Array.from({ length: MAX_KEY_COUNT }, (_, idx) => {
    const kc = idx + 1;
    return [kc, buildMultiKeyDirections(kc)];
  })
);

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

const MULTI_KEY_CODES_BY_COUNT: Record<number, Array<string[]>> = {
  1: [['Space']],
  2: [['KeyF'], ['KeyJ']],
  3: [['KeyD'], ['Space'], ['KeyK']],
  6: [['KeyS'], ['KeyD'], ['KeyF'], ['KeyJ'], ['KeyK'], ['KeyL']],
  7: [['KeyS'], ['KeyD'], ['KeyF'], ['Space'], ['KeyJ'], ['KeyK'], ['KeyL']],
  8: [['KeyA'], ['KeyS'], ['KeyD'], ['KeyF'], ['KeyJ'], ['KeyK'], ['KeyL'], ['Semicolon']],
  9: [['KeyA'], ['KeyS'], ['KeyD'], ['KeyF'], ['Space'], ['KeyJ'], ['KeyK'], ['KeyL'], ['Semicolon']],
};

const LEFT_ERGONOMIC_CODES = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyZ'];
const RIGHT_ERGONOMIC_CODES = ['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'KeyM'];

const KEY_CODE_LABEL: Record<string, string> = {
  Space: '⎵',
  Semicolon: ';',
};

function codeToShortHint(code: string): string {
  if (KEY_CODE_LABEL[code]) return KEY_CODE_LABEL[code];
  if (code.startsWith('Key')) return code.slice(3);
  return code;
}

const HYPER_KEY_CODES = [
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0',
  'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight',
  'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon',
  'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash',
  'Space', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight',
];

function getMultiKeyCodeGroups(kc: KeyCount): Array<string[]> {
  if (MULTI_KEY_CODES_BY_COUNT[kc]) return MULTI_KEY_CODES_BY_COUNT[kc];
  if (kc > MAX_KEY_COUNT) {
    const groups: Array<string[]> = Array.from({ length: kc }, () => []);
    for (let i = 0; i < kc; i++) {
      groups[i].push(HYPER_KEY_CODES[i % HYPER_KEY_CODES.length]);
    }
    return groups;
  }
  const hasCenter = kc % 2 === 1;
  const sideCount = Math.floor(kc / 2);
  // Pick outer-to-inner from LEFT_ERGONOMIC_CODES (tail first so home row ASDF comes first on smaller counts)
  const leftSlice = LEFT_ERGONOMIC_CODES.slice(LEFT_ERGONOMIC_CODES.length - sideCount);
  const rightSlice = RIGHT_ERGONOMIC_CODES.slice(0, sideCount);
  const groups: Array<string[]> = leftSlice.map((c) => [c]);
  if (hasCenter) groups.push(['Space']);
  for (const c of rightSlice) groups.push([c]);
  return groups;
}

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
 * Computes visual specs (sprite direction, EK skin color name, hue offset, label, key hint) for 1K..128K.
 */
export function getKeyLaneSpecs(keyCount: KeyCount, preset: KeybindPreset = 'dfjk'): LaneVisualSpec[] {
  const kc = clampEngineKeyCount(keyCount);
  const dirs = buildMultiKeyDirections(kc);
  const hints =
    kc === 4
      ? PRESET_4K_HINTS[preset]
      : getMultiKeyCodeGroups(kc).map((g) => codeToShortHint(g[0]));

  const hasCenter = kc % 2 === 1;
  const centerIdx = hasCenter ? Math.floor(kc / 2) : -1;

  return dirs.map((direction, laneIdx) => {
    const isCenterDiamond = kc >= 3 && hasCenter && laneIdx === centerIdx;
    const ekSpec =
      kc <= 4 && !isCenterDiamond
        ? EK_PALETTE[direction]
        : isCenterDiamond
          ? EK_PALETTE[4] // white star
          : EK_PALETTE[(laneIdx + (laneIdx >= centerIdx && hasCenter ? 1 : 0)) % EK_PALETTE.length];

    return {
      laneIdx,
      direction,
      color: isCenterDiamond ? '#f9cf51' : kc > 4 ? ekSpec.color : DIR_COLORS[direction],
      label: isCenterDiamond ? '★' : kc > 9 ? ekSpec.label : DIR_LABELS[direction],
      keyHint: hints[laneIdx] || String(laneIdx + 1),
      isCenterDiamond,
      ekColorName: ekSpec.name,
      hueRotateDeg: ekSpec.hue,
    };
  });
}

/**
 * Builds KeyboardEvent.code -> lane index (0..keyCount-1) lookup map.
 */
export function buildKeyCodeMap(keyCount: KeyCount, preset: KeybindPreset): Record<string, number> {
  const kc = clampEngineKeyCount(keyCount);
  const map: Record<string, number> = {};
  const groups = kc === 4 ? PRESET_4K_CODES[preset] : getMultiKeyCodeGroups(kc);

  groups.forEach((codes, laneIdx) => {
    for (const code of codes) {
      map[code] = laneIdx;
    }
  });
  return map;
}

/**
 * Computes strumline spacing, scale, and base X positions cleanly for any 1K..128K key count.
 */
export function getStrumlineMetrics(
  keyCount: KeyCount,
  virtualWidth: number,
  middlescroll: boolean
): StrumlineMetrics {
  const kc = clampEngineKeyCount(keyCount);
  if (kc > YOUR_MIX_STANDARD_ENGINE_LANES) {
    const groupSpan = kc - 1; // 1.0px exact spacing per single-pixel lane!
    if (middlescroll) {
      return {
        spacing: 1,
        noteScale: 0.015,
        playerBaseX: (virtualWidth - groupSpan) * 0.5,
        opponentBaseX: 32,
      };
    }
    const margin = 32;
    return {
      spacing: 1,
      noteScale: 0.015,
      playerBaseX: virtualWidth - margin - groupSpan,
      opponentBaseX: margin,
    };
  }
  if (kc > MAX_KEY_COUNT) {
    if (middlescroll) {
      const midSpan = 960;
      const midSpacing = midSpan / Math.max(1, kc - 1);
      const midScale = Math.max(0.06, Number((midSpacing / 70).toFixed(3)));
      return {
        spacing: midSpacing,
        noteScale: midScale,
        playerBaseX: (virtualWidth - midSpan) * 0.5,
        opponentBaseX: 32,
      };
    }
    const groupSpan = 520;
    const margin = 32;
    const spacing = groupSpan / Math.max(1, kc - 1);
    const noteScale = Math.max(0.055, Number((spacing / 70).toFixed(3)));
    return {
      spacing,
      noteScale,
      playerBaseX: virtualWidth - margin - groupSpan,
      opponentBaseX: margin,
    };
  }
  let spacing = 112;
  let noteScale = 0.68;

  if (kc === 4) {
    spacing = 112;
    noteScale = 0.68;
  } else if (kc < 4) {
    spacing = 112;
    noteScale = 0.68;
  } else if (kc === 5) {
    spacing = 90;
    noteScale = 0.56;
  } else if (kc === 6) {
    spacing = 76;
    noteScale = 0.50;
  } else if (kc === 7) {
    spacing = 64;
    noteScale = 0.43;
  } else if (kc === 8) {
    spacing = 54;
    noteScale = 0.37;
  } else if (kc === 9) {
    spacing = 46;
    noteScale = 0.32;
  } else {
    // 10K .. 20K: fit smoothly inside 510px per group with clean center separator
    spacing = Math.max(25, Math.floor(500 / Math.max(1, kc - 1)));
    noteScale = Math.max(0.165, Number((spacing / 145).toFixed(3)));
  }

  const groupSpan = (kc - 1) * spacing;

  if (middlescroll) {
    const midSpacing = kc > 9 ? Math.min(48, Math.floor(960 / Math.max(1, kc - 1))) : spacing;
    const midScale = kc > 9 ? Math.max(0.24, Number((midSpacing / 145).toFixed(3))) : noteScale;
    const midSpan = (kc - 1) * midSpacing;
    const playerBaseX = (virtualWidth - midSpan) * 0.5;
    return {
      spacing: midSpacing,
      noteScale: midScale,
      playerBaseX,
      opponentBaseX: 72,
    };
  }

  const margin = kc >= 10 ? 32 : kc === 9 ? 54 : kc >= 6 ? 68 : 95;
  const opponentBaseX = kc <= 3 ? margin + (4 - kc) * 48 : margin;
  const playerBaseX =
    kc <= 3
      ? virtualWidth - margin - (4 - kc) * 48 - groupSpan
      : virtualWidth - margin - groupSpan;
  return {
    spacing,
    noteScale,
    playerBaseX,
    opponentBaseX,
  };
}

/**
 * Remaps / expands chart notes deterministically into any 1K..128K target key count,
 * preserving native multi-key charts when compatible and spreading 4K charts across all lanes.
 */
export function expandNotesToKeyCount(notes: ChartNote[], targetKeyCount: KeyCount): ChartNote[] {
  const kc = clampEngineKeyCount(targetKeyCount);
  if (kc === 4) {
    return notes.map((n) => ({
      ...n,
      lane: (n.lane % 4) + (n.isPlayer ? 0 : 4),
      direction: (n.lane % 4) as NoteDirection,
    }));
  }

  const dirs = buildMultiKeyDirections(kc);
  const maxPlayerLane = notes.reduce((m, n) => (n.isPlayer ? Math.max(m, n.lane) : m), 0);

  // If chart already has native multi-key notes above 4K and matches target, preserve directly
  if (maxPlayerLane >= 4 && kc >= maxPlayerLane + 1) {
    return notes.map((n) => {
      const localLane = Math.max(0, Math.min(kc - 1, n.isPlayer ? n.lane : n.lane % kc));
      return {
        ...n,
        lane: n.isPlayer ? localLane : localLane + kc,
        direction: dirs[localLane] ?? n.direction,
      };
    });
  }

  const presetPools: Record<number, Record<number, number[]>> = {
    1: { 0: [0], 1: [0], 2: [0], 3: [0] },
    2: { 0: [0], 1: [0], 2: [1], 3: [1] },
    3: { 0: [0], 1: [1], 2: [1], 3: [2] },
    6: { 0: [0, 3], 1: [4, 1], 2: [1, 4], 3: [2, 5] },
    7: { 0: [0, 4], 1: [5, 3], 2: [1, 3], 3: [2, 6] },
    9: { 0: [0, 5], 1: [1, 6], 2: [2, 4, 7], 3: [3, 8] },
  };

  let pool: Record<number, number[]>;
  if (presetPools[kc]) {
    pool = presetPools[kc];
  } else {
    pool = { 0: [], 1: [], 2: [], 3: [] };
    for (let l = 0; l < kc; l++) {
      const d = dirs[l] ?? (l % 4);
      pool[d].push(l);
    }
    for (let d = 0; d < 4; d++) {
      if (pool[d].length === 0) pool[d].push(d % kc);
    }
  }

  const expanded: ChartNote[] = [];
  const seenKey = new Set<string>();
  const dirCounters = [0, 0, 0, 0];

  for (let idx = 0; idx < notes.length; idx++) {
    const note = notes[idx];
    const dir4 = ((note.direction ?? note.lane) % 4 + 4) % 4;
    const candidates = pool[dir4] || [dir4 % kc];
    const cIdx = dirCounters[dir4]++;
    const pickedLocal = candidates[cIdx % candidates.length];
    const mappedLane = note.isPlayer ? pickedLocal : pickedLocal + kc;

    // When compressing >4K down into 1K/2K/3K, skip exact duplicate chord collisions on the same ms+lane
    const dedupeKey = `${Math.round(note.timeMs)}:${mappedLane}`;
    if (kc < 4 && seenKey.has(dedupeKey)) {
      continue;
    }
    seenKey.add(dedupeKey);

    expanded.push({
      ...note,
      lane: mappedLane,
      direction: dirs[pickedLocal] ?? note.direction,
    });

    if (candidates.length > 1 && idx % (kc > 10 ? 3 : 4) === 2 && note.sustainLengthMs === 0) {
      const partnerLocal = candidates[(cIdx + 1) % candidates.length];
      expanded.push({
        ...note,
        id: `${note.id}-mk`,
        lane: note.isPlayer ? partnerLocal : partnerLocal + kc,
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

  if (stageId === 'vorex') {
    const panX = target === 'dad' ? -60 : target === 'bf' ? 60 : 0;
    return { x: 640 + panX, y: 375 };
  }

  if (stageId === 'sserafim') {
    const baseMidX = 460;
    const baseMidY = 290;
    const panX = target === 'dad' ? -180 : target === 'bf' ? 240 : 0;
    const panY = target === 'bf' ? 45 : 0;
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
 * Resolves the active lane count for gameplay, unlocking 128 real lanes (or 512 single-pixel lanes in Ultra-Nines mode)
 * exclusively when `yourMixMode` is active while leaving standard songs strictly on 1K..20K.
 */
export function resolveActiveKeyCountForChart(
  chart: { keyCount?: KeyCount; yourMixMode?: boolean; yourMixKeyCount?: number; displayKeysCount?: string } | null | undefined,
  userKeyCount: KeyCount | undefined
): KeyCount {
  if (chart?.yourMixMode) {
    if (chart.displayKeysCount) {
      return resolveYourMixEngineLanes(chart.displayKeysCount);
    }
    if (chart.keyCount && chart.keyCount > MAX_KEY_COUNT) {
      return clampEngineKeyCount(chart.keyCount);
    }
    return resolveYourMixEngineLanes(chart.yourMixKeyCount ?? YOUR_MIX_MAX_DISPLAY_KEYS);
  }
  return resolveTargetKeyCount(chart?.keyCount, userKeyCount);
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
 * Returns true when a Cuphead Card / Counter Attack is allowed (requires full 100% card meter
 * and zero active cooldown so neither manual input nor Botplay can spam-trigger attacks).
 */
export function canTriggerCupAttack(cupCardPct: number, attackCooldownMs = 0): boolean {
  return cupCardPct >= 100 && attackCooldownMs <= 0;
}

/**
 * Returns true when Botplay should activate Cuphead's Card Counter Attack:
 * requires full card charge (100%) and zero cooldown, prioritizing countering active pew barrages
 * or firing immediately once charged without spamming.
 */
export function shouldBotplayTriggerCupAttack(
  cupPewActive: boolean,
  cupCardPct: number,
  attackCooldownMs = 0
): boolean {
  if (!canTriggerCupAttack(cupCardPct, attackCooldownMs)) return false;
  return cupPewActive || cupCardPct >= 100;
}

/**
 * Resolves the directional sing animation name for a character, automatically falling back
 * to `-alt` (e.g. Scootaloo in Babs Seed who only defines `singLEFT-alt` .. `singRIGHT-alt`).
 */
export function resolveCharacterSingAnim(
  animations: ReadonlyArray<{ name: string }> | undefined,
  dir: NoteDirection,
  preferAlt = false,
  stancePrefix = ''
): string {
  const baseMap: Record<NoteDirection, string> = {
    0: 'singLEFT',
    1: 'singDOWN',
    2: 'singUP',
    3: 'singRIGHT',
  };
  const base = baseMap[dir] ?? 'singLEFT';
  const list = animations || [];
  if (stancePrefix) {
    const stanced = `${stancePrefix}${base}`;
    if (list.some((a) => a.name === stanced)) return stanced;
  }
  const alt = `${base}-alt`;
  const hasBase = list.some((a) => a.name === base);
  const hasAlt = list.some((a) => a.name === alt);
  if (preferAlt) {
    if (hasAlt) return alt;
    if (hasBase) return base;
  } else {
    if (hasBase) return base;
    if (hasAlt) return alt;
  }
  return base;
}

/**
 * Returns true if a note kind is a hazard/mine that hurts the player if hit (so Botplay must skip it).
 */
export function isHazardMineKind(kind?: string): boolean {
  if (!kind) return false;
  const k = kind.toLowerCase();
  return (
    k === 'hurt' ||
    k === 'mine' ||
    k === 'blue_bone' ||
    k === 'warp note' ||
    k.includes('warp') ||
    k.includes('mine')
  );
}

/**
 * Computes the adaptive frame render cooldown (ms) so software-rendered automation stays responsive
 * without blocking headless screenshot/video RPCs while keeping normal browser play smooth at 60fps.
 */
export function computeRenderCooldownMs(renderMs: number, isAutomated: boolean): number {
  if (isAutomated) {
    return Math.max(90, Math.min(260, renderMs * 2));
  }
  return renderMs > 12 ? Math.min(32, Math.round(renderMs * 1.4)) : 0;
}

/**
 * Resolves a ScrollSpeed event target value cleanly (multiplicative when `absolute === false`).
 */
export function computeStrumlineScrollSpeed(
  baseSpeed: number,
  eventScroll: number,
  absolute = false
): number {
  const safeEvent = Number.isFinite(eventScroll) ? eventScroll : 1;
  const safeBase = Number.isFinite(baseSpeed) && baseSpeed > 0 ? baseSpeed : 1.6;
  const raw = absolute ? safeEvent : safeBase * safeEvent;
  return Math.max(0.2, Math.min(20, Number(raw.toFixed(4))));
}

/**
 * Generates an intensely overcharted, multi-key (default 20K) deterministic zero-lag chart
 * strictly synced to BF & Javier/Carlos real vocal timestamps and sustain durations.
 * Produces zero notes during silent intro/rests and never exceeds smooth frame budgets.
 */
export function generateSoniYourMixNotes(
  sourceNotesOrDuration: ChartNote[] | number,
  maybeDurationMs?: number,
  rawKeyCount: KeyCount = YOUR_MIX_MAX_ENGINE_LANES,
  options?: { isQuintillion?: boolean; isHyper5252?: boolean }
): ChartNote[] {
  const isHyper5252 = Boolean(options?.isHyper5252);
  const isQuintillion = Boolean(options?.isQuintillion || isHyper5252);
  const sourceNotes = Array.isArray(sourceNotesOrDuration) ? sourceNotesOrDuration : [];
  const rawDur = Array.isArray(sourceNotesOrDuration)
    ? (maybeDurationMs ?? 185000)
    : sourceNotesOrDuration;
  const safeDur = Math.max(30000, Math.min(360000, Number.isFinite(rawDur) ? rawDur : 185000));
  const kc = clampEngineKeyCount(rawKeyCount);
  const dirs = buildMultiKeyDirections(kc);
  const notes: ChartNote[] = [];
  const playerOccupied = new Map<number, number[]>(); // lane -> sorted timestamps (approx bucket check)

  const markPlayerLane = (lane: number, t: number) => {
    let arr = playerOccupied.get(lane);
    if (!arr) {
      arr = [];
      playerOccupied.set(lane, arr);
    }
    arr.push(t);
  };

  const buildSideOverchart = (sideNotes: ChartNote[], isPlayer: boolean) => {
    if (sideNotes.length === 0) return;
    const sorted = [...sideNotes]
      .filter((n) => !isHazardMineKind(n.kind) && n.timeMs >= 0 && n.timeMs <= safeDur)
      .sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);

    // Group near-simultaneous chart chords (<= 14ms apart) into single vocal onset anchors
    const anchors: Array<{ timeMs: number; sustainMs: number; dir: NoteDirection; chordWeight: number }> = [];
    for (const sn of sorted) {
      const prev = anchors[anchors.length - 1];
      if (prev && Math.abs(sn.timeMs - prev.timeMs) <= 14) {
        prev.sustainMs = Math.max(prev.sustainMs, sn.sustainLengthMs || 0);
        prev.chordWeight = Math.min(4, prev.chordWeight + 1);
      } else {
        anchors.push({
          timeMs: sn.timeMs,
          sustainMs: sn.sustainLengthMs || 0,
          dir: sn.direction,
          chordWeight: 1,
        });
      }
    }
    if (anchors.length === 0) return;

    const prefix = isPlayer ? 'ym-p' : 'ym-o';
    const isSinglePixelUltra = kc > YOUR_MIX_STANDARD_ENGINE_LANES;
    // Massive full-song note budgets distributed evenly across 0% -> 100% of every vocal phrase (no early cutoff)
    const sideBudget = isHyper5252 ? 90000 : isQuintillion ? 62000 : isSinglePixelUltra ? 24000 : 8000;

    // Pre-plan every anchor's singing span and stream ticks so budget covers 0% -> 100% of the song with ZERO early cutoff
    const plans = anchors.map((cur, aIdx) => {
      const next = anchors[aIdx + 1];
      const nextT = next ? next.timeMs : Math.min(safeDur - 300, cur.timeMs + Math.max(180, cur.sustainMs));
      const gapToNext = Math.max(0, nextT - cur.timeMs);
      const hasSustain = cur.sustainMs > 25;
      const phraseEnd = hasSustain
        ? Math.min(cur.timeMs + cur.sustainMs, nextT - 14)
        : gapToNext <= 240
          ? nextT - 12
          : Math.min(cur.timeMs + 80, nextT - 14);
      const spanEnd = Math.max(cur.timeMs, phraseEnd);
      const stepMs = isHyper5252
        ? (hasSustain ? 6 : gapToNext <= 150 ? 8 : 10)
        : isQuintillion
          ? (hasSustain ? 8 : gapToNext <= 150 ? 10 : 12)
          : isSinglePixelUltra
            ? (hasSustain ? 14 : gapToNext <= 150 ? 16 : 20)
            : (hasSustain ? 26 : gapToNext <= 150 ? 28 : 30);
      const rawTicks = spanEnd > cur.timeMs ? Math.max(1, Math.floor((spanEnd - cur.timeMs) / stepMs)) : 0;
      const desiredOnset = isHyper5252
        ? Math.min(kc, 52 + cur.chordWeight * 10 + (hasSustain ? 18 : 0))
        : isQuintillion
          ? Math.min(kc, 34 + cur.chordWeight * 7 + (hasSustain ? 12 : 0))
          : isSinglePixelUltra
            ? Math.min(kc, 18 + cur.chordWeight * 4 + (hasSustain ? 6 : 0))
            : Math.min(kc, Math.max(2, Math.min(4, cur.chordWeight + (hasSustain ? 2 : 1))));
      const desiredPair = isHyper5252
        ? (hasSustain ? 22 : 15)
        : isQuintillion
          ? (hasSustain ? 15 : 10)
          : isSinglePixelUltra
            ? (hasSustain ? 8 : 5)
            : (hasSustain && kc >= 8 ? 2 : 1);
      return { cur, aIdx, spanEnd, stepMs, hasSustain, rawTicks, desiredOnset, desiredPair };
    });

    // Reserve onset budget across ALL anchors first, then distribute stream budget evenly by rawTicks
    const totalDesiredOnsets = plans.reduce((acc, p) => acc + p.desiredOnset, 0);
    const maxOnsetBudget = Math.floor(sideBudget * 0.42);
    const onsetScale = totalDesiredOnsets > maxOnsetBudget ? maxOnsetBudget / Math.max(1, totalDesiredOnsets) : 1;

    let totalReservedOnsets = 0;
    const allocOnsets = plans.map((p) => {
      const n = Math.max(1, Math.min(kc, Math.round(p.desiredOnset * onsetScale)));
      totalReservedOnsets += n;
      return n;
    });

    const streamBudget = Math.max(0, sideBudget - totalReservedOnsets);
    const totalDesiredStreamNotes = plans.reduce((acc, p) => acc + p.rawTicks * p.desiredPair, 0);
    const streamScale =
      totalDesiredStreamNotes > streamBudget
        ? streamBudget / Math.max(1, totalDesiredStreamNotes)
        : 1;

    let sideCount = 0;
    let sweepCursor = isPlayer ? 0 : Math.floor(kc * 0.5);
    let fractionalStreamCarry = 0;

    for (let i = 0; i < plans.length; i++) {
      const { cur, aIdx, spanEnd, stepMs, rawTicks, desiredPair } = plans[i];
      const onsetCount = Math.min(kc, allocOnsets[i]);
      const baseAnchorLane = (cur.dir + aIdx * (isSinglePixelUltra ? 13 : 3)) % kc;
      const usedAtOnset = new Set<number>();

      for (let c = 0; c < onsetCount && sideCount < sideBudget; c++) {
        const localLane = (baseAnchorLane + c * Math.max(1, Math.floor(kc / Math.max(1, onsetCount)))) % kc;
        if (usedAtOnset.has(localLane)) continue;
        usedAtOnset.add(localLane);
        const dir = dirs[localLane] ?? cur.dir;
        const lane = isPlayer ? localLane : kc + localLane;
        const t = Math.round(cur.timeMs);
        notes.push({
          id: `${prefix}-on-${aIdx}-${c}-${t}-${lane}`,
          timeMs: t,
          lane,
          direction: dir,
          isPlayer,
          sustainLengthMs: 0,
          kind: 'normal',
          hit: false,
          missed: false,
          sustainProgressMs: 0,
          holding: false,
          sustainCompleted: false,
        });
        if (isPlayer) markPlayerLane(localLane, t);
        sideCount++;
      }

      if (rawTicks > 0 && streamBudget > 0 && sideCount < sideBudget) {
        const targetStreamForAnchor = rawTicks * desiredPair * streamScale + fractionalStreamCarry;
        const anchorStreamCap = Math.min(
          sideBudget - sideCount,
          Math.max(0, Math.floor(targetStreamForAnchor))
        );
        fractionalStreamCarry = Math.max(0, targetStreamForAnchor - anchorStreamCap);

        let anchorStreamWritten = 0;
        let subIdx = 0;
        const activeSpan = Math.max(stepMs, spanEnd - cur.timeMs);
        const effectiveStep =
          anchorStreamCap > 0
            ? Math.max(stepMs, activeSpan / Math.max(1, Math.ceil(anchorStreamCap / desiredPair)))
            : stepMs;

        for (
          let subT = cur.timeMs + stepMs;
          subT <= spanEnd && anchorStreamWritten < anchorStreamCap && sideCount < sideBudget;
          subT += effectiveStep
        ) {
          const t = Math.round(subT);
          const primaryLocal = (sweepCursor + subIdx * (isSinglePixelUltra ? 5 : 1)) % kc;
          const pairCount = Math.min(desiredPair, anchorStreamCap - anchorStreamWritten);
          for (let p = 0; p < pairCount && sideCount < sideBudget; p++) {
            const localLane = (primaryLocal + p * Math.max(1, Math.floor(kc / Math.max(1, pairCount)))) % kc;
            const dir = dirs[localLane] ?? ((localLane % 4) as NoteDirection);
            const lane = isPlayer ? localLane : kc + localLane;
            notes.push({
              id: `${prefix}-st-${aIdx}-${subIdx}-${p}-${t}-${lane}`,
              timeMs: t,
              lane,
              direction: dir,
              isPlayer,
              sustainLengthMs: 0,
              kind: 'normal',
              hit: false,
              missed: false,
              sustainProgressMs: 0,
              holding: false,
              sustainCompleted: false,
            });
            if (isPlayer) markPlayerLane(localLane, t);
            sideCount++;
            anchorStreamWritten++;
          }
          subIdx++;
        }
        sweepCursor = (sweepCursor + Math.max(1, subIdx) * (isSinglePixelUltra ? 3 : 1) + 1) % kc;
      }
    }
  };

  if (sourceNotes.length > 0) {
    buildSideOverchart(
      sourceNotes.filter((n) => n.isPlayer),
      true
    );
    buildSideOverchart(
      sourceNotes.filter((n) => !n.isPlayer),
      false
    );
  } else {
    // Fallback only if called with no source chart (unit-test safety)
    const fallbackAnchors: ChartNote[] = [];
    for (let t = 9600; t < safeDur - 2500; t += 300) {
      const d = ((t / 300) % 4) as NoteDirection;
      fallbackAnchors.push({
        id: `fb-${t}`,
        timeMs: t,
        lane: d,
        direction: d,
        isPlayer: (t / 600) % 2 === 0,
        sustainLengthMs: 120,
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      });
    }
    buildSideOverchart(
      fallbackAnchors.filter((n) => n.isPlayer),
      true
    );
    buildSideOverchart(
      fallbackAnchors.filter((n) => !n.isPlayer),
      false
    );
  }

  // Insert non-overlapping hazard/special mechanics distributed across the FULL song (80x boost in 777-digit mode!)
  const playerNormals = notes.filter((n) => n.isPlayer);
  const mechCap = isHyper5252 ? 5400 : isQuintillion ? 3600 : 480;
  const mechStride = Math.max(1, Math.floor(playerNormals.length / Math.max(1, mechCap)));
  const mechPool = isHyper5252
    ? ['hurt', 'Warp Note', 'orange_bone', 'blue_bone', 'parry', 'ink']
    : isQuintillion
      ? ['hurt', 'Warp Note', 'orange_bone', 'blue_bone', 'parry', 'ink']
      : ['hurt'];
  let mineCount = 0;
  for (let i = 0; i < playerNormals.length && mineCount < mechCap; i += mechStride) {
    const ref = playerNormals[i];
    const mineT = ref.timeMs + 14;
    const candidateLane = (ref.lane + Math.max(1, Math.floor(kc * 0.45)) + (isQuintillion ? (mineCount % 7) : 0)) % kc;
    const occ = playerOccupied.get(candidateLane);
    let safe = true;
    if (occ) {
      for (let k = 0; k < occ.length; k++) {
        if (Math.abs(occ[k] - mineT) < 75) {
          safe = false;
          break;
        }
      }
    }
    if (!safe) continue;
    markPlayerLane(candidateLane, mineT);
    const kind = mechPool[mineCount % mechPool.length] || 'hurt';
    notes.push({
      id: `ym-mech-${mineCount}-${mineT}-${candidateLane}`,
      timeMs: mineT,
      lane: candidateLane,
      direction: dirs[candidateLane] ?? ((candidateLane % 4) as NoteDirection),
      isPlayer: true,
      sustainLengthMs: 0,
      kind,
      hit: false,
      missed: false,
      sustainProgressMs: 0,
      holding: false,
      sustainCompleted: false,
    });
    mineCount++;
  }

  return notes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
}

/**
 * Reads genuine decoded Voices.ogg PCM RMS energy around Your Mix vocal timestamps across the whole song
 * and adds extra multi-key chord harmonics where BF/Javier sing loudest (zero AI audio generation).
 */
export function boostYourMixWithVocalPcm(
  notes: ChartNote[],
  samples: Float32Array,
  sampleRate: number,
  rawKeyCount: KeyCount = YOUR_MIX_MAX_ENGINE_LANES,
  isQuintillion = false
): ChartNote[] {
  if (!samples || samples.length === 0 || sampleRate <= 0 || notes.length === 0) return notes;
  const kc = clampEngineKeyCount(rawKeyCount);
  if (kc < 4) return notes;
  const dirs = buildMultiKeyDirections(kc);
  const halfWin = Math.max(128, Math.floor(sampleRate * 0.02));
  const boosted: ChartNote[] = [...notes];
  const seen = new Set<string>(notes.map((n) => `${Math.round(n.timeMs)}:${n.lane}`));

  // Collect candidate vocal timestamps across the FULL track so we never cut off early
  const candidates: ChartNote[] = [];
  let lastPlayerT = -999;
  let lastOppT = -999;
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (isHazardMineKind(n.kind)) continue;
    if (n.isPlayer) {
      if (n.timeMs - lastPlayerT < 55) continue;
      lastPlayerT = n.timeMs;
    } else {
      if (n.timeMs - lastOppT < 55) continue;
      lastOppT = n.timeMs;
    }
    candidates.push(n);
  }

  const maxExtras = isQuintillion ? 9500 : 3500;
  const sampleStep = Math.max(1, Math.floor(candidates.length / Math.max(1, Math.floor(maxExtras * 0.55))));
  let extrasAdded = 0;

  for (let c = 0; c < candidates.length && extrasAdded < maxExtras; c += sampleStep) {
    const n = candidates[c];
    const centerSample = Math.floor((n.timeMs / 1000) * sampleRate);
    if (centerSample < 0 || centerSample >= samples.length) continue;
    const start = Math.max(0, centerSample - halfWin);
    const end = Math.min(samples.length, centerSample + halfWin);
    let sumSq = 0;
    const stride = 4;
    let count = 0;
    for (let s = start; s < end; s += stride) {
      const v = samples[s];
      sumSq += v * v;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    if (rms < 0.065) continue;

    const addCount = rms > 0.22 ? 3 : rms > 0.13 ? 2 : 1;
    const baseLocal = n.isPlayer ? n.lane : Math.max(0, n.lane - kc);
    for (let k = 1; k <= addCount && extrasAdded < maxExtras; k++) {
      const localLane = (baseLocal + k * 3 + (n.timeMs % 5)) % kc;
      const lane = n.isPlayer ? localLane : kc + localLane;
      const key = `${Math.round(n.timeMs)}:${lane}`;
      if (seen.has(key)) continue;
      seen.add(key);
      boosted.push({
        id: `${n.id}-pcm-${k}`,
        timeMs: n.timeMs,
        lane,
        direction: dirs[localLane] ?? n.direction,
        isPlayer: n.isPlayer,
        sustainLengthMs: 0,
        kind: 'normal',
        hit: false,
        missed: false,
        sustainProgressMs: 0,
        holding: false,
        sustainCompleted: false,
      });
      extrasAdded++;
    }
  }

  return boosted.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane);
}

