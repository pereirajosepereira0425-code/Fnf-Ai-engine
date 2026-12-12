import { buildAnimateAtlasAsset, type AnimateAtlasAsset, type BtaAnimationJson, type BtaSpritemap } from './animateAtlas';
import {
  parseLegacyFNFChart,
  parseVSliceChart,
  type LegacyFNFChartRaw,
  type VSliceChartRaw,
  type VSliceMetadataRaw,
} from './chartParser';
import { parsePackerTxt, parseSparrowXml } from './sparrowParser';
import {
  generateSoniYourMixNotes,
  resolveYourMixKeySpec,
  YOUR_MIX_MAX_DISPLAY_KEYS,
} from './inputUtils';
import { shouldCleanOblivionGreenMatte } from './vorexHelpers';
import type {
  CharacterConfig,
  DifficultyId,
  ModIconConfig,
  ParsedChart,
  SongCatalogEntry,
  StageConfig,
  SubTextureFrame,
} from './types';

export interface SparrowAtlasSlice {
  image: HTMLImageElement | HTMLCanvasElement;
  frames: SubTextureFrame[];
  sheetScale: number;
}

export interface SparrowAtlasAsset extends SparrowAtlasSlice {
  extraAtlases?: Map<string, SparrowAtlasSlice>;
}

export interface LoadedCharacter {
  id: string;
  config: CharacterConfig;
  type: 'animateatlas' | 'sparrow' | 'image';
  animateAtlas?: AnimateAtlasAsset;
  sparrowAtlas?: SparrowAtlasAsset;
  staticImage?: HTMLImageElement;
  deathAnimateAtlas?: AnimateAtlasAsset;
  abotAtlas?: AnimateAtlasAsset;
}

export interface LoadedStage {
  id: string;
  config: StageConfig;
  images: Map<string, HTMLImageElement>;
  animateProps: Map<string, AnimateAtlasAsset>;
  sparrowProps: Map<string, SparrowAtlasAsset>;
  tankmanKilledAtlas?: SparrowAtlasAsset | null;
  extraChars?: Map<string, LoadedCharacter>;
  extraAtlases?: Map<string, SparrowAtlasAsset>;
  extraImages?: Map<string, HTMLImageElement>;
  extraAnimateProps?: Map<string, AnimateAtlasAsset>;
  extraStages?: Map<string, LoadedStage>;
}

export interface RandomSpriteResource {
  url: string;
  kind: 'image' | 'sparrow' | 'animate';
  image?: HTMLImageElement | null;
  sparrow?: SparrowAtlasAsset | null;
  animate?: AnimateAtlasAsset | null;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
const jsonCache = new Map<string, Promise<unknown>>();
const textCache = new Map<string, Promise<string | null>>();

export function resolveFnfUrl(relPath: string): string {
  if (
    relPath.startsWith('/api/') ||
    relPath.startsWith('/mods/') ||
    relPath.startsWith('/fnf/') ||
    relPath.startsWith('/assets/') ||
    relPath.startsWith('http://') ||
    relPath.startsWith('https://')
  ) {
    return relPath;
  }
  const clean = relPath.replace(/^\/+/, '');
  return `/api/fnf/${clean}`;
}

export function resolveGithubModUrl(repo: string, branch: string, relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `/api/gh/${repo}/${branch}/${clean}`;
}

export function resolveIconId(characterId: string): string {
  const id = (characterId || '').toLowerCase();
  if (id === 'pico-playable' || id === 'pico-dark' || id === 'pico-holding-nene' || id === 'pico-blazin' || id === 'pico') return 'pico';
  if (id === 'pico-pixel') return 'pico-pixel';
  if (id === 'sserafim-sakura' || id === 'sakura') return 'sakura';
  if (id === 'sserafim-kazuha' || id === 'kazuha') return 'kazuha';
  if (id === 'sserafim-gf' || id.startsWith('nene') || id.startsWith('gf')) return 'gf';
  if (id.startsWith('bf') || id.includes('chara')) return 'bf';
  if (id.startsWith('mom')) return 'mom';
  if (id.includes('parents')) return 'parents';
  if (id.includes('monster')) return 'monster';
  if (id.includes('senpai-angry')) return 'senpai-angry';
  if (id.includes('senpai')) return 'senpai';
  if (id.includes('spirit')) return 'spirit';
  if (id.includes('spooky')) return 'spooky';
  if (id.includes('tankman')) return 'tankman';
  if (id.includes('darnell')) return 'darnell';
  if (id.includes('tricky')) return 'tricky';
  if (id.includes('whitty')) return 'whitty';
  if (id.includes('shaggy')) return 'shaggy';
  if (id.includes('gar')) return 'garcello';
  if (id.includes('cuphead')) return 'cuphead';
  if (id.includes('sans')) return 'sans';
  if (id.includes('bendy')) return 'bendy';
  if (id.includes('bambi')) return 'bambi';
  if (id.includes('dave')) return 'dave';
  if (id.includes('babs')) return 'babs';
  if (id.includes('bloom')) return 'bloom';
  if (id === 'sonic-exe' || id === 'javier' || id === 'javier_quieto' || id === 'carlos') return 'carlos';
  if (id === 'yourmix-opp' || id === 'yourmix') return 'yourmix';
  if (id === 'vorex' || id === 'vorex2') return 'vorex';
  return id || 'dad';
}

export function resolveEffectiveVariation(
  difficulty: DifficultyId | string,
  variation = 'default'
): string {
  if ((difficulty === 'erect' || difficulty === 'nightmare') && (!variation || variation === 'default')) {
    return 'erect';
  }
  return variation || 'default';
}

export function loadImage(relPath: string): Promise<HTMLImageElement | null> {
  if (imageCache.has(relPath)) return imageCache.get(relPath)!;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (
        relPath.startsWith('/api/') ||
        relPath.startsWith('/mods/') ||
        relPath.startsWith('/fnf/') ||
        relPath.startsWith('/assets/') ||
        relPath.startsWith('http')
      ) {
        imageCache.delete(relPath);
        resolve(null);
        return;
      }
      const fallback = new Image();
      fallback.onload = () => resolve(fallback);
      fallback.onerror = () => {
        imageCache.delete(relPath);
        resolve(null);
      };
      fallback.src = `/fnf/${relPath.replace(/^\/+/, '')}`;
    };
    img.src = resolveFnfUrl(relPath);
  });
  imageCache.set(relPath, promise);
  return promise;
}

async function fetchTextWithFallback(relPath: string): Promise<string | null> {
  try {
    const res = await fetch(resolveFnfUrl(relPath));
    if (res.ok) return await res.text();
    if (
      !relPath.startsWith('/api/') &&
      !relPath.startsWith('/mods/') &&
      !relPath.startsWith('/fnf/') &&
      !relPath.startsWith('/assets/') &&
      !relPath.startsWith('http')
    ) {
      const staticRes = await fetch(`/fnf/${relPath.replace(/^\/+/, '')}`);
      if (staticRes.ok) return await staticRes.text();
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadText(relPath: string): Promise<string | null> {
  if (textCache.has(relPath)) return textCache.get(relPath)!;
  const p = (async () => {
    let txt = await fetchTextWithFallback(relPath);
    if (txt === null) {
      await new Promise((r) => setTimeout(r, 250));
      txt = await fetchTextWithFallback(relPath);
    }
    if (txt === null) {
      textCache.delete(relPath);
    }
    return txt;
  })();
  textCache.set(relPath, p);
  return p;
}

export async function loadJson<T>(relPath: string): Promise<T | null> {
  if (jsonCache.has(relPath)) return jsonCache.get(relPath) as Promise<T | null>;
  const p = (async () => {
    const txt = await loadText(relPath);
    if (!txt) {
      jsonCache.delete(relPath);
      return null;
    }
    try {
      return JSON.parse(txt.replace(/^\uFEFF/, '')) as T;
    } catch {
      jsonCache.delete(relPath);
      return null;
    }
  })();
  jsonCache.set(relPath, p);
  return p;
}

/**
 * Downscales massive >4096px sheets (e.g. Shaggy 8192x8192, WhittyCrazy 8192x8192,
 * BallisticBackground 7680x4204) cleanly into a GPU/Skia-safe 4096px offscreen canvas
 * and scales every frame's coords proportionally while recording `sheetScale = 1 / scale`
 * so `drawSparrowFrame` renders at 100% original world dimensions with zero torn limbs.
 */
/**
 * Strips baked chroma green-screen backgrounds or checkerboard/stipple mattes from
 * Oblivion spritesheets & icons without eroding dark outlines or inner highlights.
 */
export function cleanOblivionSpriteMatte(
  img: HTMLImageElement,
  options?: { isIcon?: boolean }
): HTMLImageElement | HTMLCanvasElement {
  if (typeof document === 'undefined' || img.width <= 0 || img.height <= 0) {
    return img;
  }
  const w = img.width;
  const h = img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return img;
  ctx.drawImage(img, 0, 0);

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return img;
  }
  const d = imgData.data;

  // Inspect corners to detect solid chroma green-screen baking
  const cornerPts = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let refR = -1;
  let refG = -1;
  let refB = -1;
  for (const [cx, cy] of cornerPts) {
    const idx = (cy * w + cx) * 4;
    if (d[idx + 3] > 180 && d[idx + 1] > Math.max(d[idx], d[idx + 2]) + 10) {
      refR = d[idx];
      refG = d[idx + 1];
      refB = d[idx + 2];
      break;
    }
  }

  let modified = false;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const maxRB = Math.max(r, b);
    const isOliveOrNeonGreen =
      (g - maxRB >= 16 && g >= 52 && r <= g - 10 && b <= g - 10) ||
      (g >= 110 && g > r * 1.24 && g > b * 1.24);
    const matchesCornerGreen =
      refG >= 0 &&
      Math.abs(r - refR) + Math.abs(g - refG) + Math.abs(b - refB) <= 58 &&
      g > maxRB + 6;
    if (isOliveOrNeonGreen || matchesCornerGreen) {
      d[i + 3] = 0;
      modified = true;
    } else if (g > maxRB + 6 && g >= 60) {
      // Soft green fringe despill
      d[i + 1] = maxRB;
      modified = true;
    }
  }

  // Border flood-fill cleanup for checkerboard/white/stipple backgrounds on Oblivion icons
  if (options?.isIcon) {
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    const seedHalf = (xStart: number, xEnd: number) => {
      let head = 0;
      let tail = 0;
      const isBgCandidate = (idx4: number): boolean => {
        const a = d[idx4 + 3];
        if (a < 20) return true;
        const r = d[idx4];
        const g = d[idx4 + 1];
        const b = d[idx4 + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const chroma = maxC - minC;
        // Neutral white / checkerboard grey pixels or dark stray corner dots
        if (chroma <= 24 && maxC >= 120) return true;
        if (maxC <= 45 && minC <= 45) {
          const px = (idx4 >> 2) % w;
          const py = Math.floor((idx4 >> 2) / w);
          if (px <= xStart + 6 || px >= xEnd - 6 || py <= 3 || py >= h - 4) return true;
        }
        return false;
      };
      const push = (px: number, py: number) => {
        if (px < xStart || px > xEnd || py < 0 || py >= h) return;
        const p = py * w + px;
        if (visited[p]) return;
        visited[p] = 1;
        if (isBgCandidate(p * 4)) {
          queue[tail++] = p;
        }
      };
      for (let x = xStart; x <= xEnd; x++) {
        push(x, 0);
        push(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        push(xStart, y);
        push(xEnd, y);
      }
      while (head < tail) {
        const cur = queue[head++];
        const cur4 = cur * 4;
        if (d[cur4 + 3] > 0) {
          d[cur4 + 3] = 0;
          modified = true;
        }
        const cx = cur % w;
        const cy = (cur - cx) / w;
        if (cx > xStart) push(cx - 1, cy);
        if (cx < xEnd) push(cx + 1, cy);
        if (cy > 0) push(cx, cy - 1);
        if (cy < h - 1) push(cx, cy + 1);
      }
    };
    const mid = Math.floor(w / 2);
    seedHalf(0, mid - 1);
    if (w > mid) seedHalf(mid, w - 1);
  }

  if (!modified) return img;
  ctx.putImageData(imgData, 0, 0);
  return c;
}

function normalizeOversizedSheet(
  img: HTMLImageElement | HTMLCanvasElement,
  frames: SubTextureFrame[]
): SparrowAtlasSlice {
  const maxDim = Math.max(img.width, img.height);
  if (maxDim <= 4096 || typeof document === 'undefined') {
    return { image: img, frames, sheetScale: 1 };
  }
  const s = 4096 / maxDim;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  const cctx = c.getContext('2d');
  if (!cctx) {
    return { image: img, frames, sheetScale: 1 };
  }
  cctx.drawImage(img, 0, 0, c.width, c.height);

  const scaledFrames: SubTextureFrame[] = frames.map((f) => ({
    name: f.name,
    x: f.x * s,
    y: f.y * s,
    width: Math.max(1, f.width * s),
    height: Math.max(1, f.height * s),
    frameX: f.frameX * s,
    frameY: f.frameY * s,
    frameWidth: f.frameWidth * s,
    frameHeight: f.frameHeight * s,
    rotated: f.rotated,
  }));

  return {
    image: c,
    frames: scaledFrames,
    sheetScale: 1 / s,
  };
}

export async function loadSparrowAtlas(baseRelPath: string): Promise<SparrowAtlasAsset | null> {
  const clean = baseRelPath.replace(/\.(png|xml)$/i, '');
  const [img, xml] = await Promise.all([loadImage(`${clean}.png`), loadText(`${clean}.xml`)]);
  if (!img || !xml) return null;
  const parsed = parseSparrowXml(xml);
  const prepared = shouldCleanOblivionGreenMatte(clean)
    ? cleanOblivionSpriteMatte(img, { isIcon: true })
    : img;
  return normalizeOversizedSheet(prepared, parsed);
}

export async function loadPackerAtlas(baseRelPath: string): Promise<SparrowAtlasAsset | null> {
  const clean = baseRelPath.replace(/\.(png|txt)$/i, '');
  const [img, txt] = await Promise.all([loadImage(`${clean}.png`), loadText(`${clean}.txt`)]);
  if (!img || !txt) return null;
  const parsed = parsePackerTxt(txt);
  return normalizeOversizedSheet(img, parsed);
}

export async function loadAnimateAtlas(dirRelPath: string): Promise<AnimateAtlasAsset | null> {
  const clean = dirRelPath.replace(/\/+$/, '');
  const [anim, spritemap, img] = await Promise.all([
    loadJson<BtaAnimationJson>(`${clean}/Animation.json`),
    loadJson<BtaSpritemap>(`${clean}/spritemap1.json`),
    loadImage(`${clean}/spritemap1.png`),
  ]);
  if (!anim || !spritemap || !img) return null;
  return buildAnimateAtlasAsset(anim, spritemap, img);
}

let ekNotesPromise: Promise<SparrowAtlasAsset | null> | null = null;
export function loadExtraKeysNotesAtlas(): Promise<SparrowAtlasAsset | null> {
  if (!ekNotesPromise) {
    ekNotesPromise = loadSparrowAtlas(
      resolveGithubModUrl('TheZoroForce240/FNF-Extra-Keys-V2', 'master', 'assets/shared/images/noteassets/NOTE_assets')
    );
  }
  return ekNotesPromise;
}

export async function loadRandomSpriteResource(
  url: string,
  hintKind?: 'image' | 'sparrow' | 'animate'
): Promise<RandomSpriteResource | null> {
  if (!url) return null;
  const cleanNoExt = url.replace(/\.(png|xml|json|txt)$/i, '');
  if (hintKind === 'animate') {
    const animate = await loadAnimateAtlas(cleanNoExt);
    if (animate) return { url, kind: 'animate', animate };
  }
  if (hintKind === 'sparrow') {
    const sparrow = await loadSparrowAtlas(cleanNoExt);
    if (sparrow) return { url, kind: 'sparrow', sparrow };
  }
  if (hintKind === 'image' || url.toLowerCase().endsWith('.png')) {
    const image = await loadImage(url.toLowerCase().endsWith('.png') ? url : `${cleanNoExt}.png`);
    if (image) return { url, kind: 'image', image };
  }
  // Auto-detect fallback: try Sparrow XML, then PNG image, then Animate directory
  const sp = await loadSparrowAtlas(cleanNoExt);
  if (sp) return { url, kind: 'sparrow', sparrow: sp };
  const img = await loadImage(url.toLowerCase().endsWith('.png') ? url : `${cleanNoExt}.png`);
  if (img) return { url, kind: 'image', image: img };
  const an = await loadAnimateAtlas(cleanNoExt);
  if (an) return { url, kind: 'animate', animate: an };
  return null;
}

/**
 * Loads a gameplay health bar icon (returns 300x150 canvas/image with normal & losing icons side-by-side).
 */
export async function loadGameplayIcon(
  characterId: string,
  iconConfig?: ModIconConfig,
  fallbackId?: string
): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  if (characterId === 'yourmix-opp') {
    return loadImage('/assets/aistudio/20261203_132549_a7a4a9b8.png');
  }
  if (iconConfig) {
    if (iconConfig.type === 'url' && iconConfig.url) {
      const img = await loadImage(iconConfig.url);
      if (img) return img;
    } else if (iconConfig.type === 'grid' && iconConfig.url && typeof document !== 'undefined') {
      const gridImg = await loadImage(iconConfig.url);
      if (gridImg) {
        const col = iconConfig.gridCol ?? 0;
        const row = iconConfig.gridRow ?? 0;
        const c = document.createElement('canvas');
        c.width = 300;
        c.height = 150;
        const cctx = c.getContext('2d');
        if (cctx) {
          cctx.drawImage(gridImg, col * 150, row * 150, 300, 150, 0, 0, 300, 150);
          return c;
        }
      }
    } else if (iconConfig.type === 'sparrow' && iconConfig.url && iconConfig.prefix && typeof document !== 'undefined') {
      const base = iconConfig.url.replace(/\.(png|xml)$/i, '');
      const sp = await loadSparrowAtlas(base);
      if (sp) {
        const f = sp.frames.find((fr) => fr.name.startsWith(iconConfig.prefix!)) || sp.frames[0];
        if (f) {
          const c = document.createElement('canvas');
          c.width = 150;
          c.height = 150;
          const cctx = c.getContext('2d');
          if (cctx) {
            const sc = Math.min(130 / f.width, 130 / f.height);
            const dw = f.width * sc;
            const dh = f.height * sc;
            cctx.drawImage(sp.image, f.x, f.y, f.width, f.height, (150 - dw) / 2, (150 - dh) / 2, dw, dh);
            return c;
          }
        }
      }
    }
  }

  if (characterId === 'bloom') {
    const bloomIcon = await loadImage('/mods/babs-sneed/The Real Babs Seed Song/images/icons/icon-bloom.png');
    if (bloomIcon) return bloomIcon;
  }

  const iconId = resolveIconId(characterId);
  if (iconId === 'vorex' || characterId === 'vorex' || characterId === 'vorex2' || fallbackId === 'vorex') {
    const vorexIcon = await loadImage('/mods/oblivion/images/icons/icon-vorex.png');
    if (vorexIcon) return cleanOblivionSpriteMatte(vorexIcon, { isIcon: true });
  }
  if (iconId === 'yourmix' || characterId === 'yourmix-opp') {
    return loadImage('/assets/aistudio/20261203_132549_a7a4a9b8.png');
  }
  if (iconId === 'carlos' || fallbackId === 'carlos') {
    const carlosIcon = await loadImage('/mods/sonibuild36/images/icons/icon-carlos.png');
    if (carlosIcon) return carlosIcon;
  }
  const direct = await loadImage(`preload/images/icons/icon-${iconId}.png`);
  if (direct) return direct;
  if (fallbackId && fallbackId !== iconId && fallbackId !== characterId) {
    const fb = await loadImage(`preload/images/icons/icon-${fallbackId}.png`);
    if (fb) return fb;
  }
  if (iconId === 'dad' || fallbackId === 'dad') return null;
  return loadImage('preload/images/icons/icon-dad.png');
}

function resolveCharacterAssetPath(assetPath: string): string {
  if (
    assetPath.startsWith('/api/') ||
    assetPath.startsWith('/mods/') ||
    assetPath.startsWith('/assets/') ||
    assetPath.startsWith('http')
  ) {
    return assetPath;
  }
  if (assetPath.startsWith('shared:')) {
    return `shared/images/${assetPath.slice('shared:'.length)}`;
  }
  if (assetPath.startsWith('preload:')) {
    return `preload/images/${assetPath.slice('preload:'.length)}`;
  }
  if (assetPath.startsWith('characters/')) {
    return `shared/images/${assetPath}`;
  }
  return `shared/images/${assetPath}`;
}

const MOD_SPARROW_CHARACTERS: Record<string, CharacterConfig> = {
  whitty: {
    name: 'Whitty',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/WhittySprites'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Idle', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Sing Left', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Sing Down', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Sing Up', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Sing Right', frameRate: 24, looped: false },
    ],
  },
  whittyCrazy: {
    name: 'Whitty (Ballistic)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/WhittyCrazy'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Whitty idle dance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Whitty Sing Note LEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Whitty Sing Note DOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Whitty Sing Note UP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'whitty sing note right', frameRate: 24, looped: false },
    ],
  },
  'gf-whitty': {
    name: 'Girlfriend (Vs. Whitty)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/GF_Standing_Sway'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'danceLeft', prefix: 'Idle Left', frameRate: 24, looped: false },
      { name: 'danceRight', prefix: 'Idle Right', frameRate: 24, looped: false },
      { name: 'sad', prefix: 'Sad', frameRate: 24, looped: false },
      { name: 'scared', prefix: 'Scared', frameRate: 24, looped: false },
    ],
  },
  tricky: {
    name: 'Tricky',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FirePlayz132/FnfVsTricky', 'main', 'assets/clown/images/tricky'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Idle', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Sing Left', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Sing Down', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Sing Up', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Sing Right', frameRate: 24, looped: false },
    ],
  },
  garcello: {
    name: 'Garcello',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('Superman60201/garcello', 'main', 'assets/shared/images/garcello_assets'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'garcello idle dance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'garcello Sing Note LEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'garcello Sing Note DOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'garcello Sing Note UP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'garcello Sing Note RIGHT', frameRate: 24, looped: false },
    ],
  },
  gardead: {
    name: 'Garcello (Fading)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('Superman60201/garcello', 'main', 'assets/shared/images/garcellodead_assets'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'garcello idle dance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'garcello Sing Note LEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'garcello Sing Note DOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'garcello Sing Note UP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'garcello Sing Note RIGHT', frameRate: 24, looped: false },
    ],
  },
  garghost: {
    name: 'Garcello (Ghost)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('Superman60201/garcello', 'main', 'assets/shared/images/garcelloghosty_assets'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'garcello idle dance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'garcello Sing Note LEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'garcello Sing Note DOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'garcello Sing Note UP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'garcello Sing Note RIGHT', frameRate: 24, looped: false },
    ],
  },
  // Indie Cross Characters
  cuphead: {
    name: 'Cuphead',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Cuphead_Remastered'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Cuphead_standing instance ', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance ', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'Dodge instance ', frameRate: 24, looped: false },
      { name: 'shoot', prefix: 'Shoot instance ', frameRate: 24, looped: false },
      { name: 'hurt', prefix: 'Hurt instance ', frameRate: 24, looped: false },
    ],
  },
  'cuphead-pissed': {
    name: 'Cuphead (Knockout)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Cuphead Pissed'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: '1 instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance ', frameRate: 24, looped: false },
      { name: 'attack1', prefix: 'DIE BITCH instance 1', frameRate: 24, looped: false },
      { name: 'attack2', prefix: 'Hadoken!! instance 1', frameRate: 24, looped: false },
      { name: 'roundAttack', prefix: 'Roundattack instance 1', frameRate: 24, looped: false },
      { name: 'hit', prefix: 'Ouch instance 1', frameRate: 24, looped: false },
    ],
  },
  'nm-cuphead': {
    name: 'Nightmare Cuphead',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Nightmare_Cuphead'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Idle instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down  instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance 1', frameRate: 24, looped: false },
      { name: 'attack1', prefix: 'Beamm instance 1', frameRate: 24, looped: false },
      { name: 'attack2', prefix: 'Hadoken or Roundabout instance 1', frameRate: 24, looped: false },
      { name: 'hit', prefix: 'Dodgez instance 1', frameRate: 24, looped: false },
    ],
  },
  bfnightmareCup: {
    name: 'Boyfriend (Nightmare Cuphead)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/BF_FINAL'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'BF annoyed instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'BF NOTE LEFT copy instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'BF NOTE DOWN copy instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'BF NOTE UP copy instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'BF NOTE RIGHT copy instance 1', frameRate: 24, looped: false },
      { name: 'singLEFTmiss', prefix: 'L-Miss instance 1', frameRate: 24, looped: false },
      { name: 'singDOWNmiss', prefix: 'D-Miss instance 1', frameRate: 24, looped: false },
      { name: 'singUPmiss', prefix: 'U-Miss instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHTmiss', prefix: 'R-Miss instance 1', frameRate: 24, looped: false },
    ],
  },
  bfRain: {
    name: 'Boyfriend (Cuphead Rain)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/BoyFriend_Rain'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'BF idle dance instance ', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'BF NOTE LEFT instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'BF NOTE DOWN instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'BF NOTE UP instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'BF NOTE RIGHT instance ', frameRate: 24, looped: false },
      { name: 'singLEFTmiss', prefix: 'BF NOTE LEFT MISS instance ', frameRate: 24, looped: false },
      { name: 'singDOWNmiss', prefix: 'BF NOTE DOWN MISS instance ', frameRate: 24, looped: false },
      { name: 'singUPmiss', prefix: 'BF NOTE UP MISS instance ', frameRate: 24, looped: false },
      { name: 'singRIGHTmiss', prefix: 'BF NOTE RIGHT MISS instance ', frameRate: 24, looped: false },
      { name: 'attack', prefix: '0BF attack instance ', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'boyfriend dodge instance ', frameRate: 24, looped: false },
      { name: 'hit', prefix: 'BF hit instance ', frameRate: 24, looped: false },
    ],
  },
  'bf-yourmix': {
    name: 'Boyfriend (Your Mix · Scared & Fighting)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/BoyFriend_3rdPhase'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'BF idle dance copy 2 instance ', frameRate: 24, looped: false },
      { name: 'scared', prefix: 'Ouch instance ', frameRate: 24, looped: true },
      { name: 'singLEFT', prefix: 'BF NOTE LEFT copy 2 instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'BF NOTE DOWN copy 2 instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'BF NOTE UP copy 2 instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'BF NOTE RIGHT copy 2 instance ', frameRate: 24, looped: false },
      { name: 'attack', prefix: 'Attack instance ', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'Dodge instance ', frameRate: 24, looped: false },
      { name: 'hit', prefix: 'Ouch instance ', frameRate: 24, looped: false },
    ],
  },
  sans: {
    name: 'Sans',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Sans'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Sans FNF instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance ', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'SansDodge instance ', frameRate: 24, looped: false },
    ],
  },
  'sans-phase3': {
    name: 'Sans (Genocide)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Sans_Phase_3'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'danceLeft', prefix: 'Sans FNF instance 1', frameIndices: [28, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], frameRate: 24, looped: false },
      { name: 'danceRight', prefix: 'Sans FNF instance 1', frameIndices: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27], frameRate: 24, looped: false },
      { name: 'idle', prefix: 'Sans FNF instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance 1', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'SansDodge instance 1', frameRate: 24, looped: false },
      { name: 'snap', prefix: 'Snap to UT mode instance 1', frameRate: 24, looped: false },
    ],
  },
  sansNightmare: {
    name: 'Nightmare Sans',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/DeathSans002'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Nightmare SANS Idle instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Leftt instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'DOWNN instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'UPP instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Rightt instance 1', frameRate: 24, looped: false },
    ],
  },
  sansbattle: {
    name: 'Sans (Undertale Battle)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Sans_but_Rip_colors'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'danceLeft', prefix: 'EReree ee instance 1', frameIndices: [28, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], frameRate: 24, looped: false },
      { name: 'danceRight', prefix: 'EReree ee instance 1', frameIndices: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27], frameRate: 24, looped: false },
      { name: 'idle', prefix: 'EReree ee instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'LeftUT instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'DownUT instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'UpUT instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'RightUT instance 1', frameRate: 24, looped: false },
      { name: 'miss', prefix: 'Sike instance 1', frameRate: 24, looped: false },
    ],
  },
  charabattle: {
    name: 'Chara / Frisk (Undertale Battle)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/CharaUT'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: '0Idle instance 1', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: '0EEEE instance 1', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: '0Ouu instance 1', frameRate: 24, looped: false },
      { name: 'singUP', prefix: '0UPPP instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: '0EERR instance 1', frameRate: 24, looped: false },
      { name: 'singLEFTmiss', prefix: 'Ouch instance 1', frameRate: 24, looped: false },
      { name: 'singDOWNmiss', prefix: 'Ouch instance 1', frameRate: 24, looped: false },
      { name: 'singUPmiss', prefix: 'Ouch instance 1', frameRate: 24, looped: false },
      { name: 'singRIGHTmiss', prefix: 'Ouch instance 1', frameRate: 24, looped: false },
      { name: 'dodge', prefix: 'Dodge instance 1', frameRate: 24, looped: false },
    ],
  },
  bendy: {
    name: 'Bendy (Ink Demon)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Bendy_remastered'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Bendy Idle instance ', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'bendydown instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'B-Right instance ', frameRate: 24, looped: false },
    ],
  },
  'bendy-run': {
    name: 'Bendy (Nightmare Run)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/Bendy_run_Remastered'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Bendy Run instance ', frameRate: 24, looped: true },
      { name: 'singLEFT', prefix: 'Leftr instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Dowwn instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Upp instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance ', frameRate: 24, looped: false },
    ],
  },
  'bendy-run-dark': {
    name: 'Bendy (Nightmare Run Dark)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/dark/Bendy_run_Remastered'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Bendy Run instance ', frameRate: 24, looped: true },
      { name: 'singLEFT', prefix: 'Leftr instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Dowwn instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Upp instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right instance ', frameRate: 24, looped: false },
    ],
  },
  'bf-chase': {
    name: 'Boyfriend (Nightmare Run)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/NM_run_BF'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Run_cycle instance ', frameRate: 24, looped: true },
      { name: 'close', prefix: 'Run_When Bendy is Close instance ', frameRate: 24, looped: true },
      { name: 'singLEFT', prefix: 'Leftt instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Rightt instance ', frameRate: 24, looped: false },
      { name: 'singLEFTmiss', prefix: 'Left Miss instance ', frameRate: 24, looped: false },
      { name: 'singDOWNmiss', prefix: 'Down Miss instance ', frameRate: 24, looped: false },
      { name: 'singUPmiss', prefix: 'Up Miss instance ', frameRate: 24, looped: false },
      { name: 'singRIGHTmiss', prefix: 'Right Miss instance ', frameRate: 24, looped: false },
    ],
  },
  'bf-chase-dark': {
    name: 'Boyfriend (Nightmare Run Dark)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/shared/images/characters/dark/NM-run-BF-Dark'),
    flipX: true,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Run_cycle instance ', frameRate: 24, looped: true },
      { name: 'close', prefix: 'Run_When Bendy is Close instance ', frameRate: 24, looped: true },
      { name: 'singLEFT', prefix: 'Leftt instance ', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down instance ', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up instance ', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Rightt instance ', frameRate: 24, looped: false },
      { name: 'singLEFTmiss', prefix: 'Left Miss instance ', frameRate: 24, looped: false },
      { name: 'singDOWNmiss', prefix: 'Down Miss instance ', frameRate: 24, looped: false },
      { name: 'singUPmiss', prefix: 'Up Miss instance ', frameRate: 24, looped: false },
      { name: 'singRIGHTmiss', prefix: 'Right Miss instance ', frameRate: 24, looped: false },
    ],
  },
  // Vs. Dave & Bambi + Spamtrack Characters
  dave: {
    name: 'Dave',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/dave_sheet'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'idleDance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'Left', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'Down', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'Up', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'Right', frameRate: 24, looped: false },
    ],
  },
  'dave-3d': {
    name: 'Dave (Polygonized 3D)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/Dave_insanity_3d'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'DaveAngry idle dance', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'DaveAngry Sing Note LEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'DaveAngry Sing Note DOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'DaveAngry Sing Note UP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'DaveAngry Sing Note RIGHT', frameRate: 24, looped: false },
    ],
  },
  bambi: {
    name: 'Bambi',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/bambiRemake'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'Idle', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'left', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'down', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'up', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'right', frameRate: 24, looped: false },
    ],
  },
  'bambi-unfair': {
    name: 'Expunged (Unfair / Thearchy)',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/unfair_bambi'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'idle', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'singLEFT', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'singDOWN', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'singUP', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'singRIGHT', frameRate: 24, looped: false },
    ],
  },
  'splitathon-dave': {
    name: 'Splitathon Dave',
    renderType: 'sparrow',
    assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/splitathon/Splitathon_Dave'),
    flipX: false,
    scale: 1,
    animations: [
      { name: 'idle', prefix: 'idle', frameRate: 24, looped: false },
      { name: 'singLEFT', prefix: 'left', frameRate: 24, looped: false },
      { name: 'singDOWN', prefix: 'down', frameRate: 24, looped: false },
      { name: 'singUP', prefix: 'up', frameRate: 24, looped: false },
      { name: 'singRIGHT', prefix: 'right', frameRate: 24, looped: false },
    ],
  },
};

interface PsychCharacterRaw {
  image?: string;
  flip_x?: boolean;
  scale?: number;
  position?: [number, number];
  animations?: Array<{
    anim: string;
    name: string;
    fps?: number;
    loop?: boolean;
    offsets?: [number, number];
    indices?: number[];
  }>;
}

async function loadPsychJsonCharacter(
  characterId: string,
  jsonUrl: string,
  imageBasePrefix: string
): Promise<CharacterConfig | null> {
  const psych = await loadJson<PsychCharacterRaw>(jsonUrl);
  if (!psych || !psych.image) return null;
  const imgRel = psych.image.replace(/^characters\//, '');
  return {
    name: characterId,
    renderType: 'sparrow',
    isPsych: true,
    assetPath: `${imageBasePrefix}${imgRel}`,
    flipX: Boolean(psych.flip_x),
    scale: psych.scale ?? 1,
    animations: (psych.animations || []).map((a) => ({
      name: a.anim,
      prefix: a.name,
      frameRate: a.fps ?? 24,
      looped: Boolean(a.loop),
      offsets: a.offsets,
      frameIndices: a.indices && a.indices.length > 0 ? a.indices : undefined,
    })),
  };
}

export async function loadCharacter(characterId: string): Promise<LoadedCharacter | null> {
  if (!characterId || characterId === 'none') return null;
  if (characterId === 'yourmix-opp') {
    const staticImage = await loadImage('/assets/aistudio/20261203_132549_a7a4a9b8.png');
    if (staticImage) {
      return {
        id: 'yourmix-opp',
        config: {
          name: 'Your Mix Entity',
          renderType: 'image',
          assetPath: '/assets/aistudio/20261203_132549_a7a4a9b8.png',
          flipX: false,
          scale: 0.56,
          animations: [],
        },
        type: 'image',
        staticImage,
      };
    }
  }
  let config: CharacterConfig | null = MOD_SPARROW_CHARACTERS[characterId] || null;

  if (
    !config &&
    (characterId === 'shaggy' ||
      characterId === 'sshaggy' ||
      characterId === 'wbshaggy' ||
      characterId === 'pshaggy')
  ) {
    config = await loadPsychJsonCharacter(
      characterId,
      resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', `assets/characters/${characterId}.json`),
      resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/characters/')
    );
  }

  // Babs Sneed local bundled Psych characters (textures reside under images/characters/)
  if (!config && (characterId === 'babs' || characterId === 'bloom' || characterId === 'scootaloo')) {
    config = await loadPsychJsonCharacter(
      characterId,
      `/mods/babs-sneed/The Real Babs Seed Song/characters/${characterId}.json`,
      '/mods/babs-sneed/The Real Babs Seed Song/images/characters/'
    );
  }

  // Oblivion (Cruel Whispers) local bundled Psych characters
  if (
    !config &&
    (characterId === 'vorex' ||
      characterId === 'vorex2' ||
      characterId === 'bf-oblivion' ||
      characterId === 'bf-vorex2' ||
      characterId === 'bf-vorex3' ||
      characterId === 'bf-vorex4')
  ) {
    config = await loadPsychJsonCharacter(
      characterId,
      `/mods/oblivion/characters/${characterId}.json`,
      '/mods/oblivion/images/characters/'
    );
  }

  // SoniBuild36 local bundled V-Slice characters (Carlos Sonic.exe mod)
  if (
    !config &&
    (characterId === 'sonic-exe' ||
      characterId === 'javier' ||
      characterId === 'javier_quieto' ||
      characterId === 'gfjav')
  ) {
    config = await loadJson<CharacterConfig>(`/mods/sonibuild36/data/characters/${characterId}.json`);
    if (
      config &&
      config.assetPath &&
      !config.assetPath.startsWith('shared:') &&
      !config.assetPath.startsWith('preload:') &&
      !config.assetPath.startsWith('/')
    ) {
      config = {
        ...config,
        assetPath: `/mods/sonibuild36/images/${config.assetPath.replace(/^\/+/, '')}`,
      };
    }
  }

  if (!config) {
    config = await loadJson<CharacterConfig>(`preload/data/characters/${characterId}.json`);
  }

  if (!config) {
    const fallbackId = characterId.includes('bf')
      ? 'bf'
      : characterId.includes('gf') || characterId.includes('nene')
        ? 'gf'
        : characterId.includes('pico')
          ? 'pico'
          : 'dad';
    config = await loadJson<CharacterConfig>(`preload/data/characters/${fallbackId}.json`);
    if (!config) return null;
  }

  const assetDir = resolveCharacterAssetPath(config.assetPath);
  const isAnimate =
    config.renderType === 'animateatlas' || config.renderType === 'multianimateatlas';

  if (isAnimate) {
    const animateAtlas = await loadAnimateAtlas(assetDir);
    if (animateAtlas) {
      let deathAnimateAtlas: AnimateAtlasAsset | undefined;
      let abotAtlas: AnimateAtlasAsset | undefined;
      if (characterId === 'bf') {
        deathAnimateAtlas = (await loadAnimateAtlas('shared/images/characters/bf-death')) || undefined;
      }
      if (characterId.startsWith('nene') && !characterId.includes('pixel')) {
        abotAtlas = (await loadAnimateAtlas('shared/images/characters/abot/abotSystem')) || undefined;
      }
      return {
        id: characterId,
        config,
        type: 'animateatlas',
        animateAtlas,
        deathAnimateAtlas,
        abotAtlas,
      };
    }
  }

  if (config.renderType === 'packer') {
    const packerAtlas = await loadPackerAtlas(assetDir);
    if (packerAtlas) {
      return {
        id: characterId,
        config,
        type: 'sparrow',
        sparrowAtlas: packerAtlas,
      };
    }
  }

  const sparrowAtlas = await loadSparrowAtlas(assetDir);
  if (sparrowAtlas) {
    // Support multisparrow extra animation sheets (e.g. bf-holding-gf death sheet)
    if (config.renderType === 'multisparrow') {
      const extraPaths = Array.from(
        new Set(
          config.animations
            .map((a) => a.assetPath)
            .filter((p): p is string => Boolean(p && p !== config!.assetPath))
        )
      );
      if (extraPaths.length > 0) {
        const extraMap = new Map<string, SparrowAtlasSlice>();
        await Promise.all(
          extraPaths.map(async (ep) => {
            const loaded = await loadSparrowAtlas(resolveCharacterAssetPath(ep));
            if (loaded) extraMap.set(ep, loaded);
          })
        );
        sparrowAtlas.extraAtlases = extraMap;
      }
    }

    return {
      id: characterId,
      config,
      type: 'sparrow',
      sparrowAtlas,
    };
  }

  if (characterId === 'bf' || characterId === 'sserafim-sakura') {
    const bfSparrow = await loadSparrowAtlas('shared/images/characters/BOYFRIEND');
    if (bfSparrow) {
      return {
        id: characterId,
        config,
        type: 'sparrow',
        sparrowAtlas: bfSparrow,
      };
    }
  }

  return null;
}

function inferSparrowPrefix(frames: SubTextureFrame[], patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const match = frames.find((f) => re.test(f.name));
    if (match) {
      return match.name.replace(/\d+$/, '');
    }
  }
  return null;
}

export async function loadCustomSparrowCharacter(
  characterId: string,
  pngDataUrl: string,
  xmlText: string,
  flipX = false
): Promise<LoadedCharacter | null> {
  if (!pngDataUrl || !xmlText) return null;
  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = pngDataUrl;
  });
  if (!img) return null;

  const frames = parseSparrowXml(xmlText);
  if (frames.length === 0) return null;

  const safeAtlas = normalizeOversizedSheet(img, frames);
  const idlePrefix =
    inferSparrowPrefix(frames, [/idle/i, /danceleft/i, /dance/i]) ||
    frames[0].name.replace(/\d+$/, '');
  const leftPrefix = inferSparrowPrefix(frames, [/note\s*left(?!.*miss)/i, /singleft(?!.*miss)/i, /left(?!.*miss)/i]) || idlePrefix;
  const downPrefix = inferSparrowPrefix(frames, [/note\s*down(?!.*miss)/i, /singdown(?!.*miss)/i, /down(?!.*miss)/i]) || idlePrefix;
  const upPrefix = inferSparrowPrefix(frames, [/note\s*up(?!.*miss)/i, /singup(?!.*miss)/i, /up(?!.*miss)/i]) || idlePrefix;
  const rightPrefix = inferSparrowPrefix(frames, [/note\s*right(?!.*miss)/i, /singright(?!.*miss)/i, /right(?!.*miss)/i]) || idlePrefix;
  const missPrefix = inferSparrowPrefix(frames, [/miss/i]) || idlePrefix;
  const heyPrefix = inferSparrowPrefix(frames, [/hey|cheer/i]) || idlePrefix;

  const firstFrame = frames[0];
  const rawH = Math.max(100, (firstFrame.frameHeight || firstFrame.height) * safeAtlas.sheetScale);
  const normScale = Math.min(1.35, Math.max(0.45, 420 / rawH));

  return {
    id: characterId,
    config: {
      name: characterId,
      renderType: 'sparrow',
      assetPath: 'custom',
      flipX,
      scale: normScale,
      animations: [
        { name: 'idle', prefix: idlePrefix, frameRate: 24, looped: false },
        { name: 'singLEFT', prefix: leftPrefix, frameRate: 24, looped: false },
        { name: 'singDOWN', prefix: downPrefix, frameRate: 24, looped: false },
        { name: 'singUP', prefix: upPrefix, frameRate: 24, looped: false },
        { name: 'singRIGHT', prefix: rightPrefix, frameRate: 24, looped: false },
        { name: 'singLEFTmiss', prefix: missPrefix, frameRate: 24, looped: false },
        { name: 'singDOWNmiss', prefix: missPrefix, frameRate: 24, looped: false },
        { name: 'singUPmiss', prefix: missPrefix, frameRate: 24, looped: false },
        { name: 'singRIGHTmiss', prefix: missPrefix, frameRate: 24, looped: false },
        { name: 'hey', prefix: heyPrefix, frameRate: 24, looped: false },
      ],
    },
    type: 'sparrow',
    sparrowAtlas: safeAtlas,
  };
}

const MOD_STAGE_CONFIGS: Record<string, StageConfig> = {
  whittyAlley: {
    name: 'Back Alley (Vs. Whitty)',
    cameraZoom: 0.80,
    props: [
      {
        name: 'whittyBack',
        assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/whittyBack'),
        position: [-500, -260],
        scale: [1, 1],
        scroll: [0.95, 0.95],
        zIndex: 10,
      },
      {
        name: 'whittyFront',
        assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/whittyFront'),
        position: [-500, 559],
        scale: [1, 1],
        scroll: [1, 1],
        zIndex: 20,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 910] },
      dad: { zIndex: 200, position: [340, 910] },
      gf: { zIndex: 100, position: [670, 885] },
    },
  },
  whittyAlleyBallistic: {
    name: 'Back Alley · Ballistic (Vs. Whitty)',
    cameraZoom: 0.80,
    props: [
      {
        name: 'ballisticBg',
        assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/BallisticBackground'),
        position: [-500, -260],
        scale: [1, 1],
        scroll: [0.95, 0.95],
        zIndex: 10,
        animations: [{ name: 'idle', prefix: 'Background Whitty Moving', looped: true, frameRate: 24 }],
      },
      {
        name: 'whittyFront',
        assetPath: resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/whittyFront'),
        position: [-500, 559],
        scale: [1, 1],
        scroll: [1, 1],
        zIndex: 20,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 910] },
      dad: { zIndex: 200, position: [340, 910] },
      gf: { zIndex: 100, position: [670, 885] },
    },
  },
  shaggySky: {
    name: 'Astral Sky (Vs. Shaggy)',
    cameraZoom: 0.70,
    props: [
      {
        name: 'sky',
        assetPath: resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/sky'),
        position: [-800, -560],
        scale: [1.3, 1.3],
        scroll: [0.25, 0.25],
        zIndex: 5,
      },
      {
        name: 'clouds',
        assetPath: resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/clouds'),
        position: [-750, -340],
        scale: [1.15, 1.15],
        scroll: [0.45, 0.45],
        zIndex: 10,
      },
      {
        name: 'backmount',
        assetPath: resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/backmount'),
        position: [-750, -220],
        scale: [1.15, 1.15],
        scroll: [0.65, 0.65],
        zIndex: 15,
      },
      {
        name: 'middlemount',
        assetPath: resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/middlemount'),
        position: [-720, -140],
        scale: [1.15, 1.15],
        scroll: [0.8, 0.8],
        zIndex: 20,
      },
      {
        name: 'ground',
        assetPath: resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/ground'),
        position: [-720, 120],
        scale: [1.2, 1.2],
        scroll: [1, 1],
        zIndex: 30,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [990, 910] },
      dad: { zIndex: 200, position: [330, 895], scale: 0.85 },
      gf: { zIndex: 100, position: [660, 840] },
    },
  },
  babsBackyard: {
    name: 'Ponyville Backyard (Babs Sneed · HARDPORT)',
    cameraZoom: 0.76,
    props: [
      {
        name: 'sky',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/sky',
        position: [0, -532],
        scale: [1, 1],
        scroll: [0, 0.3],
        zIndex: 1,
      },
      {
        name: 'treebg',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/treesbg',
        position: [830.25, -56],
        scale: [1, 1],
        scroll: [0.5, 0.5],
        zIndex: 5,
      },
      {
        name: 'ground',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/ground',
        position: [-122.65, -62.2],
        scale: [1, 1],
        scroll: [0.7, 0.7],
        zIndex: 10,
      },
      {
        name: 'trees',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/trees',
        position: [-128, -500],
        scale: [1, 1],
        scroll: [0.7, 0.7],
        zIndex: 12,
      },
      {
        name: 'house',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/house',
        position: [-199, 282],
        scale: [1, 1],
        scroll: [1.1, 1.1],
        zIndex: 14,
      },
      {
        name: 'tiara',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/characters/tiara',
        position: [-102, 25],
        scale: [1, 1],
        scroll: [1, 1],
        zIndex: 160,
        animations: [
          { name: 'idle', prefix: 'tiara idle', looped: true, frameRate: 24 },
          { name: 'singLEFT', prefix: 'tiara left', looped: false, frameRate: 24 },
          { name: 'singDOWN', prefix: 'tiara down', looped: false, frameRate: 24 },
          { name: 'singUP', prefix: 'tiara up', looped: false, frameRate: 24 },
          { name: 'singRIGHT', prefix: 'tiara right', looped: false, frameRate: 24 },
          { name: 'blank1', prefix: 'tiara blank1', looped: false, frameRate: 24 },
          { name: 'blank2', prefix: 'tiara blank2', looped: false, frameRate: 24 },
          { name: 'mine', prefix: 'tiara mine', looped: false, frameRate: 24 },
        ],
      },
      {
        name: 'spoon',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/characters/spoon',
        position: [129.3, 54.85],
        scale: [0.88, 0.88],
        scroll: [1, 1],
        zIndex: 165,
        animations: [
          { name: 'idle', prefix: 'silver idle', looped: false, frameRate: 24 },
          { name: 'blank1', prefix: 'silver blank1', looped: false, frameRate: 24 },
          { name: 'blank2', prefix: 'silver blank2', looped: false, frameRate: 24 },
          { name: 'mine', prefix: 'silver mine', looped: false, frameRate: 24 },
        ],
      },
      {
        name: 'sweetiebelle',
        assetPath: '/mods/babs-sneed/The Real Babs Seed Song/images/sweetiebelle',
        position: [1088, 253],
        scale: [1, 1],
        scroll: [0.7, 0.7],
        angle: 8.6937,
        zIndex: 400,
        animations: [{ name: 'idle', prefix: 'sweetiebelle', looped: false, frameRate: 24 }],
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [1066, 383], scroll: [0.7, 0.7], angle: 8.6937, cameraOffsets: [30, 0] },
      dad: { zIndex: 200, position: [426, 806], scroll: [1.1, 1.1], cameraOffsets: [30, 0] },
      gf: { zIndex: 250, position: [942, 340], scroll: [0.7, 0.7], angle: 8.6937, cameraOffsets: [30, -90] },
    },
  },
  cupField: {
    name: 'Inkwell Meadow (Indie Cross)',
    cameraZoom: 0.61,
    props: [
      {
        name: 'cupBg0',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/BG-00'),
        position: [-960, -680],
        scale: [2.8, 2.8],
        scroll: [0.2, 0.2],
        zIndex: 5,
      },
      {
        name: 'cupBg1',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/BG-01'),
        position: [-1035, -680],
        scale: [2.8, 2.8],
        scroll: [0.45, 0.45],
        zIndex: 10,
      },
      {
        name: 'cupFg',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/Foreground'),
        position: [-1400, -1040],
        scale: [3.6, 3.6],
        scroll: [1, 1],
        zIndex: 20,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [1060, 910] },
      dad: { zIndex: 200, position: [280, 900] },
      gf: { zIndex: 100, position: [660, 820] },
    },
  },
  devilHall: {
    name: "Nightmare Cuphead Arena (Devil's Gambit)",
    cameraZoom: 0.65,
    props: [
      {
        name: 'nmCupBg',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/nightmarecupbg'),
        position: [-1100, -760],
        scale: [2.0, 2.0],
        scroll: [0.7, 0.7],
        zIndex: 5,
      },
      {
        name: 'nmCupLight',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/NMClight'),
        position: [-180, -320],
        scale: [1.15, 1.15],
        scroll: [0.7, 0.7],
        zIndex: 15,
        animations: [{ name: 'idle', prefix: 'rgrrr instance 1', looped: true, frameRate: 30 }],
      },
      {
        name: 'nmCupThing',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/the_thing2.0'),
        position: [-460, -280],
        scale: [1.3, 1.3],
        scroll: [0.9, 0.9],
        zIndex: 380,
        alpha: 0.65,
        animations: [{ name: 'idle', prefix: 'BOO instance 1', looped: true, frameRate: 24 }],
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [1060, 910] },
      dad: { zIndex: 200, position: [280, 900] },
      gf: { zIndex: 100, position: [660, 820] },
    },
  },
  sansHall: {
    name: 'Judgement Hall (Indie Cross)',
    cameraZoom: 0.85,
    props: [
      {
        name: 'hall',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/hall'),
        position: [-260, -90],
        scale: [1.55, 1.55],
        scroll: [1, 1],
        zIndex: 10,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [960, 880] },
      dad: { zIndex: 200, position: [360, 880] },
      gf: { zIndex: 100, position: [660, 800] },
    },
  },
  bendyFactory: {
    name: 'Joey Drew Studios (Indie Cross)',
    cameraZoom: 0.8,
    props: [
      {
        name: 'solid',
        assetPath: '#171310',
        position: [-800, -600],
        scale: [3000, 2200],
        scroll: [0, 0],
        zIndex: 1,
      },
      {
        name: 'studioBack',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/BACKBACKgROUND'),
        position: [-680, -340],
        scale: [1.0, 1.0],
        scroll: [0.6, 0.6],
        zIndex: 5,
      },
      {
        name: 'studioMid',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/MidGrounUTS'),
        position: [-680, -300],
        scale: [1.0, 1.0],
        scroll: [0.9, 0.9],
        zIndex: 10,
      },
      {
        name: 'studioFg',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/ForegroundEEZNUTS'),
        position: [-680, 240],
        scale: [1.0, 1.0],
        scroll: [1.0, 1.0],
        zIndex: 400,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 900] },
      dad: { zIndex: 200, position: [340, 900] },
      gf: { zIndex: 100, position: [660, 820] },
    },
  },
  bendyChase: {
    name: 'Nightmare Run Chase (Indie Cross)',
    cameraZoom: 0.72,
    props: [
      {
        name: 'solid',
        assetPath: '#0e0b0a',
        position: [-1200, -900],
        scale: [4000, 2800],
        scroll: [0, 0],
        zIndex: 1,
      },
      {
        name: 'hallway',
        assetPath: resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/run/Fuck_the_hallway'),
        position: [-320, -140],
        scale: [1.55, 1.55],
        scroll: [0.5, 0.5],
        zIndex: 10,
        animations: [{ name: 'loop1', prefix: 'Loop01 instance 1', looped: true, frameRate: 75 }],
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [920, 895] },
      dad: { zIndex: 200, position: [240, 900] },
      gf: { zIndex: 100, position: [640, 820] },
    },
  },
  daveHouse: {
    name: "Dave's Backyard (Vs. Dave & Bambi)",
    cameraZoom: 0.86,
    props: [
      {
        name: 'sky',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/sky'),
        position: [-650, -350],
        scale: [1.1, 1.1],
        scroll: [0.4, 0.4],
        zIndex: 5,
      },
      {
        name: 'hills',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/hills'),
        position: [-650, -250],
        scale: [1.1, 1.1],
        scroll: [0.7, 0.7],
        zIndex: 10,
      },
      {
        name: 'gate',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/gate'),
        position: [-600, -150],
        scale: [1.1, 1.1],
        scroll: [0.9, 0.9],
        zIndex: 15,
      },
      {
        name: 'grass',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/grass'),
        position: [-650, 260],
        scale: [1.1, 1.1],
        scroll: [1, 1],
        zIndex: 20,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 890] },
      dad: { zIndex: 200, position: [340, 880] },
      gf: { zIndex: 100, position: [660, 800] },
    },
  },
  bambiFarm: {
    name: "Bambi's Cornfield (Vs. Dave & Bambi)",
    cameraZoom: 0.86,
    props: [
      {
        name: 'hills',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/orangey hills'),
        position: [-650, -260],
        scale: [1.1, 1.1],
        scroll: [0.5, 0.5],
        zIndex: 5,
      },
      {
        name: 'farmhouse',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/funfarmhouse'),
        position: [-300, -160],
        scale: [1.0, 1.0],
        scroll: [0.8, 0.8],
        zIndex: 10,
      },
      {
        name: 'grass',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/grass lands'),
        position: [-650, 260],
        scale: [1.1, 1.1],
        scroll: [1, 1],
        zIndex: 15,
      },
      {
        name: 'fences',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/bambi/crazy fences'),
        position: [-500, 120],
        scale: [1.0, 1.0],
        scroll: [1, 1],
        zIndex: 18,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 890] },
      dad: { zIndex: 200, position: [340, 880] },
      gf: { zIndex: 100, position: [660, 800] },
    },
  },
  dave3d: {
    name: '3D Chaos Void (Bambi & Dave)',
    cameraZoom: 0.85,
    props: [
      {
        name: 'redsky',
        assetPath: resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/redsky'),
        position: [-650, -350],
        scale: [1.25, 1.25],
        scroll: [0.35, 0.35],
        zIndex: 5,
      },
    ],
    characters: {
      bf: { zIndex: 300, position: [980, 890] },
      dad: { zIndex: 200, position: [340, 880] },
      gf: { zIndex: 100, position: [660, 800] },
    },
  },
  vorex: {
    name: 'Astral Rift (Cruel Whispers · Oblivion)',
    cameraZoom: 0.78,
    props: [],
    characters: {
      bf: { zIndex: 300, position: [1040, 790], cameraOffsets: [-150, -110] },
      dad: { zIndex: 200, position: [290, 770], cameraOffsets: [100, 90] },
      gf: { zIndex: 100, position: [650, 740] },
    },
  },
};

export const YOUR_MIX_BG_URLS: string[] = [
  'week1/images/stageback.png',
  'week3/images/philly/sky.png',
  'week4/images/limo/limoSunset.png',
  'week5/images/christmas/bgWalls.png',
  'week5/images/christmas/evilBG.png',
  'week6/images/weeb/weebSky.png',
  'week6/images/weeb/evil/weebSchool.png',
  'week7/images/tankSky.png',
  'sserafim/images/floor.png',
  '/mods/babs-sneed/The Real Babs Seed Song/images/sky.png',
  '/mods/babs-sneed/The Real Babs Seed Song/images/house.png',
  resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/BG-00.png'),
  resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/hall.png'),
  resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/BACKBACKgROUND.png'),
  resolveGithubModUrl('FirePlayz132/FnfVsWhittyV2', 'main', 'assets/bonusWeek/images/whittyBack.png'),
  resolveGithubModUrl('SubtleXP/FNF-VS-Shaggy', 'main', 'assets/shared/images/OBG/sky.png'),
  resolveGithubModUrl('FuseIsHere813/VsDave', 'main', 'assets/shared/images/dave/redsky.png'),
];

export function applySoniYourMixToChart(
  parsed: ParsedChart,
  displayKeysRaw: number | string = YOUR_MIX_MAX_DISPLAY_KEYS
): ParsedChart {
  const keySpec = resolveYourMixKeySpec(displayKeysRaw);
  const isH = keySpec.isHyper5252;
  const isQ = keySpec.isQuintillion;
  return {
    ...parsed,
    variation: 'your',
    yourMixMode: true,
    isHyper5252: isH,
    stageId: 'glitchill',
    opponentId: 'yourmix-opp',
    girlfriendId: 'none',
    playerId: 'bf-yourmix',
    keyCount: keySpec.engineLanes,
    yourMixKeyCount: keySpec.numericClamp,
    bpm: isH ? 120_000 : isQ ? 6000 : 200,
    scrollSpeed: 999999,
    opponentColor: '#991b1b',
    playerColor: '#dc2626',
    displayKeysCount: keySpec.isUltraNines ? keySpec.rawDigitsStr : keySpec.formattedStr,
    displayBpm: isH ? '3,290,456,547,000' : isQ ? '164,522,827,350' : '5,484,094,245',
    displayScrollSpeed: isH ? '999999999999999999999...' : '999999999999999999...',
    displayNotesCount: keySpec.notesCompactStr,
    notes: generateSoniYourMixNotes(parsed.notes, parsed.durationMs, keySpec.engineLanes, {
      isQuintillion: isQ || isH,
      isHyper5252: isH,
    }),
    events: parsed.events.filter(
      (ev) => ev.e !== 'CharacterChange+' && ev.e !== 'ChangeStage' && ev.e !== 'ScrollSpeed'
    ),
  };
}

export async function loadStage(stageId: string): Promise<LoadedStage> {
  const isSoniBuildStage = stageId === 'fakehill' || stageId === 'glitchill';
  const config =
    MOD_STAGE_CONFIGS[stageId] ||
    (isSoniBuildStage
      ? await loadJson<StageConfig>(`/mods/sonibuild36/data/stages/${stageId}.json`)
      : await loadJson<StageConfig>(`preload/data/stages/${stageId}.json`)) ||
    (await loadJson<StageConfig>('preload/data/stages/mainStage.json'))!;

  const images = new Map<string, HTMLImageElement>();
  const animateProps = new Map<string, AnimateAtlasAsset>();
  const sparrowProps = new Map<string, SparrowAtlasAsset>();
  const dir = config.directory || 'shared';

  await Promise.all(
    (config.props || []).map(async (prop) => {
      if (!prop.assetPath || prop.assetPath.startsWith('#')) {
        return;
      }
      const isDirect =
        prop.assetPath.startsWith('/api/') ||
        prop.assetPath.startsWith('/mods/') ||
        prop.assetPath.startsWith('/assets/') ||
        prop.assetPath.startsWith('http');
      const basePath = isDirect
        ? prop.assetPath
        : isSoniBuildStage
          ? `/mods/sonibuild36/images/${prop.assetPath.replace(/^\/+/, '')}`
          : dir === 'week1' || dir === 'shared'
            ? `shared/images/${prop.assetPath}`
            : `${dir}/images/${prop.assetPath}`;

      if (prop.animType === 'animateatlas') {
        const atlas = await loadAnimateAtlas(basePath);
        if (atlas) animateProps.set(prop.name, atlas);
      } else if (prop.animType === 'packer') {
        const pk = await loadPackerAtlas(basePath);
        if (pk) sparrowProps.set(prop.name, pk);
      } else if (prop.animations && prop.animations.length > 0) {
        const sp = await loadSparrowAtlas(basePath);
        if (sp) sparrowProps.set(prop.name, sp);
      } else {
        const img = await loadImage(`${basePath}.png`);
        if (img) images.set(prop.name, img);
      }
    })
  );

  // Load running tankman sprite for Week 7 Stress / Tankman Battlefield
  let tankmanKilledAtlas: SparrowAtlasAsset | null = null;
  if (stageId === 'tankmanBattlefield' || stageId === 'tankmanBattlefieldErect') {
    tankmanKilledAtlas = await loadSparrowAtlas('week7/images/tankmanKilled1');
  }

  const extraChars = new Map<string, LoadedCharacter>();
  const extraAtlases = new Map<string, SparrowAtlasAsset>();
  const extraImages = new Map<string, HTMLImageElement>();
  const extraAnimateProps = new Map<string, AnimateAtlasAsset>();

  if (stageId === 'school' || stageId === 'schoolErect') {
    for (const prop of config.props || []) {
      if (prop.name === 'freaks') {
        prop.zIndex = Math.max(80, prop.zIndex ?? 0);
        if (stageId === 'schoolErect') {
          prop.position = [-646, 222];
          prop.scroll = [1, 1];
        }
      }
    }
  }

  if (stageId === 'sserafim') {
    const [yunjin, chaewon, eunchae, floorImg, dustMidImg, dustBackImg, lipsync, lipsyncYunjin] =
      await Promise.all([
        loadCharacter('sserafim-yunjin'),
        loadCharacter('sserafim-chaewon'),
        loadCharacter('sserafim-eunchae'),
        loadImage('sserafim/images/floor.png'),
        loadImage('sserafim/images/dust/dustMid.png'),
        loadImage('sserafim/images/dust/dustBack.png'),
        loadAnimateAtlas('sserafim/images/sserafim-lipsync'),
        loadAnimateAtlas('sserafim/images/sserafim-lipsync-yunjin'),
      ]);
    if (yunjin) extraChars.set('yunjin', yunjin);
    if (chaewon) extraChars.set('chaewon', chaewon);
    if (eunchae) extraChars.set('eunchae', eunchae);
    if (floorImg) extraImages.set('floor', floorImg);
    if (dustMidImg) extraImages.set('dustMid', dustMidImg);
    if (dustBackImg) extraImages.set('dustBack', dustBackImg);
    if (lipsync) extraAnimateProps.set('lipsync', lipsync);
    if (lipsyncYunjin) extraAnimateProps.set('lipsyncYunjin', lipsyncYunjin);
  } else if (stageId === 'cupField' || stageId === 'devilHall') {
    const [
      rn0,
      rn1,
      rn2,
      rainAtlas,
      hadokenAtlas,
      roundaboutAtlas,
      pewAtlas,
      greenAtlas,
      nmAttackAtlas,
      nmBullAtlas,
      cardAtlas,
      cardEmptyImg,
      cardFullImg,
      bfRainChar,
    ] = await Promise.all([
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/angry/CH-RN-00.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/angry/CH-RN-01.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/angry/CH-RN-02.png')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/angry/NewRAINLayer01')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/Cuphead Hadoken')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/Roundabout')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/Cupheadshoot')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/GreenShit')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/NMcupheadAttacks')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/bull/NMcupheadBull')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/Cardcrap')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/cardempty.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/cup/images/cardfull.png')),
      loadCharacter('bfRain'),
    ]);
    if (rn0) extraImages.set('rn0', rn0);
    if (rn1) extraImages.set('rn1', rn1);
    if (rn2) extraImages.set('rn2', rn2);
    if (cardEmptyImg) extraImages.set('cardEmpty', cardEmptyImg);
    if (cardFullImg) extraImages.set('cardFull', cardFullImg);
    if (rainAtlas) extraAtlases.set('cupRain', rainAtlas);
    if (hadokenAtlas) extraAtlases.set('cupHadoken', hadokenAtlas);
    if (roundaboutAtlas) extraAtlases.set('cupRoundabout', roundaboutAtlas);
    if (pewAtlas) extraAtlases.set('cupPew', pewAtlas);
    if (greenAtlas) extraAtlases.set('cupGreen', greenAtlas);
    if (nmAttackAtlas) extraAtlases.set('nmCupAttacks', nmAttackAtlas);
    if (nmBullAtlas) extraAtlases.set('nmCupBull', nmBullAtlas);
    if (cardAtlas) extraAtlases.set('cupCards', cardAtlas);
    if (bfRainChar) extraChars.set('bfRain', bfRainChar);
  } else if (stageId === 'sansHall') {
    const [
      cardodge,
      blasters,
      bones,
      nmStageAtlas,
      hallDark,
      battleBg,
      battleBox,
      heartImg,
      sansBattleChar,
      charaBattleChar,
    ] = await Promise.all([
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/Cardodge')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/Gaster_blasterss')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/Sans_Shit_NM')),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/Nightmare Sans Stage')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/halldark.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/battleUI/bg.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/battleUI/battle.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/sans/images/heart.png')),
      loadCharacter('sansbattle'),
      loadCharacter('charabattle'),
    ]);
    if (cardodge) extraAtlases.set('cardodge', cardodge);
    if (blasters) extraAtlases.set('blasters', blasters);
    if (bones) extraAtlases.set('bones', bones);
    if (nmStageAtlas) extraAtlases.set('nmSansStage', nmStageAtlas);
    if (hallDark) extraImages.set('hallDark', hallDark);
    if (battleBg) extraImages.set('battleBg', battleBg);
    if (battleBox) extraImages.set('battleBox', battleBox);
    if (heartImg) extraImages.set('heart', heartImg);
    if (sansBattleChar) extraChars.set('sansbattle', sansBattleChar);
    if (charaBattleChar) extraChars.set('charabattle', charaBattleChar);
  } else if (stageId === 'bendyChase') {
    const [bfDark, bendyDark, hallwayDark, stairsBg, stairsImg] = await Promise.all([
      loadCharacter('bf-chase-dark'),
      loadCharacter('bendy-run-dark'),
      loadSparrowAtlas(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/dark/Fuck_the_hallway_but_Dark')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/stairs/scrollingBG.png')),
      loadImage(resolveGithubModUrl('brightfyregit/Indie-Cross-Public', 'master', 'assets/bendy/images/stairs/stairs.png')),
    ]);
    if (bfDark) extraChars.set('bfDark', bfDark);
    if (bendyDark) extraChars.set('bendyDark', bendyDark);
    if (hallwayDark) extraAtlases.set('hallwayDark', hallwayDark);
    if (stairsBg) extraImages.set('stairsBg', stairsBg);
    if (stairsImg) extraImages.set('stairs', stairsImg);
  } else if (stageId === 'vorex') {
    const [
      vorex2Char,
      bfVorex2Char,
      bfVorex3Char,
      bfVorex4Char,
      v1_1,
      v1_2,
      v1_3,
      v2_bg,
      v2_clocks,
      v2_plat,
      v2_platBroken,
      v2_blend,
      v2_ringBack,
      v2_ringBackBroken,
      v2_ringFront,
      v2_ringFrontBroken,
      v3_bg,
      v3_light,
      lightImg,
      leftHand,
      rightHand,
      flareAtlas,
      energyFlaresAtlas,
      screamAtlas,
      holdSpaceAtlas,
      holdSpacePlaceholderAtlas,
      qteFinalAtlas,
      speedlinesAtlas,
      warpNotesAtlas,
      warpSplashesAtlas,
      dustAtlas,
      vorexFlaresAtlas,
      glowPinkImg,
      glowYellowImg,
      vorexNotesAtlas,
      vorexSplashesAtlas,
      vorexBfIconAtlas,
      vorexHpThingAtlas,
      vorexHpFillImg,
      vorexHpEmptyImg,
      vorexBadHpImg,
      vorexCornerImg,
    ] = await Promise.all([
      loadCharacter('vorex2'),
      loadCharacter('bf-vorex2'),
      loadCharacter('bf-vorex3'),
      loadCharacter('bf-vorex4'),
      loadImage('/mods/oblivion/images/stage/first/1.png'),
      loadImage('/mods/oblivion/images/stage/first/2.png'),
      loadImage('/mods/oblivion/images/stage/first/3.png'),
      loadImage('/mods/oblivion/images/stage/second/bg.png'),
      loadImage('/mods/oblivion/images/stage/second/clocks.png'),
      loadImage('/mods/oblivion/images/stage/second/platform.png'),
      loadImage('/mods/oblivion/images/stage/second/platform-broken.png'),
      loadImage('/mods/oblivion/images/stage/second/platformBlend.png'),
      loadImage('/mods/oblivion/images/stage/second/platformRingBack.png'),
      loadImage('/mods/oblivion/images/stage/second/platformRingBack-broken.png'),
      loadImage('/mods/oblivion/images/stage/second/platformRingFront.png'),
      loadImage('/mods/oblivion/images/stage/second/platformRingFront-broken.png'),
      loadImage('/mods/oblivion/images/stage/third/bg.png'),
      loadImage('/mods/oblivion/images/stage/third/lightblend.png'),
      loadImage('/mods/oblivion/images/fx/Light.png'),
      loadSparrowAtlas('/mods/oblivion/images/fx/Left_Hand'),
      loadSparrowAtlas('/mods/oblivion/images/fx/Right_Hand'),
      loadSparrowAtlas('/mods/oblivion/images/fx/NightmareFlare'),
      loadSparrowAtlas('/mods/oblivion/images/fx/Energy_flares'),
      loadSparrowAtlas('/mods/oblivion/images/fx/BF_Scream_shockwave'),
      loadSparrowAtlas('/mods/oblivion/images/ui/Hold_Space'),
      loadSparrowAtlas('/mods/oblivion/images/ui/Hold_space_place_holder'),
      loadSparrowAtlas('/mods/oblivion/images/ui/QTE_Final'),
      loadSparrowAtlas('/mods/oblivion/images/stage/third/speedlines'),
      loadSparrowAtlas('/mods/oblivion/images/fx/WARPNOTE_assets'),
      loadSparrowAtlas('/mods/oblivion/images/fx/WARPnoteSplashes'),
      loadSparrowAtlas('/mods/oblivion/images/dust/vorexDust'),
      loadSparrowAtlas('/mods/oblivion/images/fx/Flares'),
      loadImage('/mods/oblivion/images/fx/GlowPink.png'),
      loadImage('/mods/oblivion/images/fx/GlowYellow.png'),
      loadSparrowAtlas('/mods/oblivion/images/fx/NOTE_assets'),
      loadSparrowAtlas('/mods/oblivion/images/fx/noteSplashes'),
      loadSparrowAtlas('/mods/oblivion/images/ui/BFIcon'),
      loadSparrowAtlas('/mods/oblivion/images/ui/Hp_thing'),
      loadImage('/mods/oblivion/images/ui/healthBar.png'),
      loadImage('/mods/oblivion/images/ui/healthBarEmpty.png'),
      loadImage('/mods/oblivion/images/ui/badhealthBar.png'),
      loadImage('/mods/oblivion/images/ui/cornerPiece.png'),
    ]);
    if (vorex2Char) extraChars.set('vorex2', vorex2Char);
    if (bfVorex2Char) extraChars.set('bf-vorex2', bfVorex2Char);
    if (bfVorex3Char) extraChars.set('bf-vorex3', bfVorex3Char);
    if (bfVorex4Char) extraChars.set('bf-vorex4', bfVorex4Char);
    if (v1_1) extraImages.set('v1_1', v1_1);
    if (v1_2) extraImages.set('v1_2', v1_2);
    if (v1_3) extraImages.set('v1_3', v1_3);
    if (v2_bg) extraImages.set('v2_bg', v2_bg);
    if (v2_clocks) extraImages.set('v2_clocks', v2_clocks);
    if (v2_plat) extraImages.set('v2_plat', v2_plat);
    if (v2_platBroken) extraImages.set('v2_platBroken', v2_platBroken);
    if (v2_blend) extraImages.set('v2_blend', v2_blend);
    if (v2_ringBack) extraImages.set('v2_ringBack', v2_ringBack);
    if (v2_ringBackBroken) extraImages.set('v2_ringBackBroken', v2_ringBackBroken);
    if (v2_ringFront) extraImages.set('v2_ringFront', v2_ringFront);
    if (v2_ringFrontBroken) extraImages.set('v2_ringFrontBroken', v2_ringFrontBroken);
    if (v3_bg) extraImages.set('v3_bg', v3_bg);
    if (v3_light) extraImages.set('v3_light', v3_light);
    if (lightImg) extraImages.set('lightImg', lightImg);
    if (glowPinkImg) extraImages.set('glowPink', glowPinkImg);
    if (glowYellowImg) extraImages.set('glowYellow', glowYellowImg);
    if (vorexHpFillImg) extraImages.set('vorexHpFill', vorexHpFillImg);
    if (vorexHpEmptyImg) extraImages.set('vorexHpEmpty', vorexHpEmptyImg);
    if (vorexBadHpImg) extraImages.set('vorexBadHp', vorexBadHpImg);
    if (vorexCornerImg) extraImages.set('vorexCorner', vorexCornerImg);
    if (leftHand) extraAtlases.set('vorexLeftHand', leftHand);
    if (rightHand) extraAtlases.set('vorexRightHand', rightHand);
    if (flareAtlas) extraAtlases.set('nightmareFlare', flareAtlas);
    if (energyFlaresAtlas) extraAtlases.set('energyFlares', energyFlaresAtlas);
    if (vorexFlaresAtlas) extraAtlases.set('vorexFlares', vorexFlaresAtlas);
    if (vorexNotesAtlas) extraAtlases.set('vorexNotes', vorexNotesAtlas);
    if (vorexSplashesAtlas) extraAtlases.set('vorexSplashes', vorexSplashesAtlas);
    if (vorexBfIconAtlas) extraAtlases.set('vorexBfIcon', vorexBfIconAtlas);
    if (vorexHpThingAtlas) extraAtlases.set('vorexHpThing', vorexHpThingAtlas);
    if (screamAtlas) extraAtlases.set('bfScream', screamAtlas);
    if (holdSpaceAtlas) extraAtlases.set('holdSpace', holdSpaceAtlas);
    if (holdSpacePlaceholderAtlas) extraAtlases.set('holdSpacePlaceholder', holdSpacePlaceholderAtlas);
    if (qteFinalAtlas) extraAtlases.set('qteFinal', qteFinalAtlas);
    if (speedlinesAtlas) extraAtlases.set('speedlines', speedlinesAtlas);
    if (warpNotesAtlas) extraAtlases.set('warpNotes', warpNotesAtlas);
    if (warpSplashesAtlas) extraAtlases.set('warpSplashes', warpSplashesAtlas);
    if (dustAtlas) extraAtlases.set('vorexDust', dustAtlas);
  }

  const extraStages = new Map<string, LoadedStage>();
  if (stageId === 'fakehill') {
    const [javQuieto, javChar, glitchStage, screamerAtlas, cardZone, cardWeek, cardAct1] =
      await Promise.all([
        loadCharacter('javier_quieto'),
        loadCharacter('javier'),
        loadStage('glitchill'),
        loadSparrowAtlas('/mods/sonibuild36/images/javiergrito_rebuilt'),
        loadImage('/mods/sonibuild36/images/s1titlecard/ZoneCircle.png'),
        loadImage('/mods/sonibuild36/images/s1titlecard/Week.png'),
        loadImage('/mods/sonibuild36/images/s1titlecard/Act1.png'),
      ]);
    if (javQuieto) extraChars.set('javier_quieto', javQuieto);
    if (javChar) extraChars.set('javier', javChar);
    if (glitchStage) extraStages.set('glitchill', glitchStage);
    if (screamerAtlas) extraAtlases.set('javiergrito', screamerAtlas);
    if (cardZone) extraImages.set('s1ZoneCircle', cardZone);
    if (cardWeek) extraImages.set('s1Week', cardWeek);
    if (cardAct1) extraImages.set('s1Act1', cardAct1);
  } else if (stageId === 'glitchill') {
    const [screamerAtlas, eyeImg] = await Promise.all([
      loadSparrowAtlas('/mods/sonibuild36/images/javiergrito_rebuilt'),
      loadImage('/assets/aistudio/20261203_132549_a7a4a9b8.png'),
    ]);
    if (screamerAtlas) extraAtlases.set('javiergrito', screamerAtlas);
    if (eyeImg) extraImages.set('yourmixEye', eyeImg);
  }

  return {
    id: stageId,
    config,
    images,
    animateProps,
    sparrowProps,
    tankmanKilledAtlas,
    extraChars,
    extraAtlases,
    extraImages,
    extraAnimateProps,
    extraStages,
  };
}

export async function loadSongData(
  songId: string,
  difficulty = 'normal',
  variation = 'default',
  catalogEntry?: SongCatalogEntry,
  yourMixKeysOverride?: number | string
): Promise<ParsedChart> {
  // Handle Local Bundled Mods (e.g. Babs Sneed legacy & SoniBuild36 V-Slice)
  if (catalogEntry?.localMod) {
    const lm = catalogEntry.localMod;
    if (lm.format === 'vslice' && lm.metadataPath) {
      const [meta, chart] = await Promise.all([
        loadJson<VSliceMetadataRaw>(`${lm.baseUrl}/${lm.metadataPath}`),
        loadJson<VSliceChartRaw>(`${lm.baseUrl}/${lm.chartPath}`),
      ]);
      if (!meta || !chart) {
        throw new Error(`Could not load local V-Slice mod chart for "${catalogEntry.name}"`);
      }
      const parsed = parseVSliceChart(catalogEntry.id, meta, chart, difficulty, variation);
      parsed.songName = catalogEntry.name;
      parsed.artist = catalogEntry.artist;
      if (lm.opponentIdOverride) parsed.opponentId = lm.opponentIdOverride;
      if (lm.playerIdOverride) parsed.playerId = lm.playerIdOverride;
      if (lm.girlfriendIdOverride) parsed.girlfriendId = lm.girlfriendIdOverride;
      parsed.stageId = lm.stageIdOverride || catalogEntry.stageId || parsed.stageId;
      parsed.instUrl = `${lm.baseUrl}/${lm.instPath}`;
      if (lm.voicesPath) {
        parsed.playerVocalsUrl = `${lm.baseUrl}/${lm.voicesPath}`;
      }
      parsed.opponentColor = catalogEntry.opponentColor;
      parsed.playerColor = catalogEntry.playerColor;
      if (catalogEntry.id === 'sonibuild36' && variation === 'your') {
        return applySoniYourMixToChart(parsed, yourMixKeysOverride);
      }
      return parsed;
    }

    const raw = await loadJson<LegacyFNFChartRaw>(`${lm.baseUrl}/${lm.chartPath}`);
    if (!raw || !raw.song) {
      throw new Error(`Could not load local mod chart for "${catalogEntry.name}"`);
    }
    const parsed = parseLegacyFNFChart(raw, difficulty);
    parsed.songId = catalogEntry.id;
    parsed.songName = catalogEntry.name;
    parsed.artist = catalogEntry.artist;
    if (lm.opponentIdOverride) parsed.opponentId = lm.opponentIdOverride;
    if (lm.playerIdOverride) parsed.playerId = lm.playerIdOverride;
    if (lm.girlfriendIdOverride) parsed.girlfriendId = lm.girlfriendIdOverride;
    parsed.stageId = lm.stageIdOverride || catalogEntry.stageId || parsed.stageId;
    parsed.instUrl = `${lm.baseUrl}/${lm.instPath}`;
    if (lm.voicesPath) {
      parsed.playerVocalsUrl = `${lm.baseUrl}/${lm.voicesPath}`;
    }
    parsed.opponentColor = catalogEntry.opponentColor;
    parsed.playerColor = catalogEntry.playerColor;
    return parsed;
  }

  // Handle Classic & Indie Cross / VsDave / Spamtrack GitHub Mods
  if (catalogEntry?.githubMod) {
    const mod = catalogEntry.githubMod;
    const diffSuffix = difficulty === 'normal' ? '' : `-${difficulty}`;
    const candidateChart = resolveGithubModUrl(
      mod.repo,
      mod.branch,
      `${mod.chartBasePath}${diffSuffix}.json`
    );
    const fallbackChart = resolveGithubModUrl(mod.repo, mod.branch, `${mod.chartBasePath}.json`);
    const hardFallbackChart = resolveGithubModUrl(mod.repo, mod.branch, `${mod.chartBasePath}-hard.json`);
    const raw =
      (await loadJson<LegacyFNFChartRaw>(candidateChart)) ||
      (await loadJson<LegacyFNFChartRaw>(fallbackChart)) ||
      (await loadJson<LegacyFNFChartRaw>(hardFallbackChart));

    if (!raw || !raw.song) {
      throw new Error(`Could not load GitHub mod chart for "${catalogEntry.name}"`);
    }

    const parsed = parseLegacyFNFChart(raw, difficulty, {
      indieCrossDataJump: mod.indieCrossDataJump,
    });
    parsed.songId = catalogEntry.id;
    parsed.songName = catalogEntry.name;
    parsed.artist = catalogEntry.artist;
    parsed.opponentId = mod.opponentIdOverride || parsed.opponentId;
    if (mod.playerIdOverride) parsed.playerId = mod.playerIdOverride;
    if (mod.girlfriendIdOverride) {
      parsed.girlfriendId = mod.girlfriendIdOverride;
    } else if (parsed.girlfriendId === parsed.opponentId && parsed.opponentId !== 'gf') {
      parsed.girlfriendId = 'gf';
    }
    parsed.stageId = mod.stageIdOverride || catalogEntry.stageId || parsed.stageId;
    if (mod.keyCountOverride) parsed.keyCount = mod.keyCountOverride;
    parsed.instUrl = resolveGithubModUrl(mod.repo, mod.branch, mod.instPath);
    if (mod.voicesPath) {
      parsed.playerVocalsUrl = resolveGithubModUrl(mod.repo, mod.branch, mod.voicesPath);
    }
    if (mod.opponentVocalsPath) {
      parsed.opponentVocalsUrl = resolveGithubModUrl(mod.repo, mod.branch, mod.opponentVocalsPath);
    }
    parsed.opponentColor = catalogEntry.opponentColor;
    parsed.playerColor = catalogEntry.playerColor;
    return parsed;
  }

  // Handle Official V-Slice Songs (including Erect / Nightmare ["NIGHT"], Pico Mix ["-pico"], BF Mix, and Spaghetti Collab)
  const effectiveVar = resolveEffectiveVariation(difficulty, variation);
  const suffix = effectiveVar && effectiveVar !== 'default' ? `-${effectiveVar}` : '';
  const metaPath = `preload/data/songs/${songId}/${songId}-metadata${suffix}.json`;
  const chartPath = `preload/data/songs/${songId}/${songId}-chart${suffix}.json`;

  const [meta, chart] = await Promise.all([
    loadJson<VSliceMetadataRaw>(metaPath).then(
      (m) => m || loadJson<VSliceMetadataRaw>(`preload/data/songs/${songId}/${songId}-metadata.json`)
    ),
    loadJson<VSliceChartRaw>(chartPath).then(
      (c) => c || loadJson<VSliceChartRaw>(`preload/data/songs/${songId}/${songId}-chart.json`)
    ),
  ]);

  if (!meta || !chart) {
    throw new Error(`Could not load chart data for "${songId}"`);
  }

  const parsed = parseVSliceChart(songId, meta, chart, difficulty, effectiveVar);
  if (catalogEntry?.cutsceneId) {
    parsed.cutsceneId = catalogEntry.cutsceneId;
  }
  return parsed;
}
