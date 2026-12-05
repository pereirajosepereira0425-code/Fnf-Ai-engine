export interface BtaSprite {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

export interface BtaSpritemap {
  ATLAS: {
    SPRITES: Array<{ SPRITE: BtaSprite }>;
  };
}

export interface BtaElement {
  SI?: {
    SN: string;
    FF?: number;
    LP?: 'LP' | 'PO' | 'SF' | string;
    MX?: number[];
    M3D?: number[];
    C?: {
      M?: string;
      AM?: number;
      RM?: number;
      GM?: number;
      BM?: number;
    };
  };
  ASI?: {
    N: string;
    MX?: number[];
    M3D?: number[];
  };
}

export interface BtaFrame {
  N?: string;
  I: number;
  DU: number;
  E: BtaElement[];
}

export interface BtaLayer {
  LN?: string;
  LT?: string;
  FR: BtaFrame[];
}

export interface BtaSymbol {
  SN: string;
  TL: {
    L: BtaLayer[];
  };
}

export interface BtaAnimationJson {
  AN: {
    N?: string;
    SN?: string;
    TL: {
      L: BtaLayer[];
    };
  };
  SD?: {
    S: BtaSymbol[];
  };
  MD?: {
    W?: number;
    H?: number;
    FRT?: number;
  };
}

export interface AnimateLabelClip {
  name: string;
  startFrame: number;
  duration: number;
}

interface CachedFrameBitmap {
  canvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  drawW: number;
  drawH: number;
}

export interface AnimateMouthOverlay {
  atlas: AnimateAtlasAsset;
  frameIdx: number;
  flipX?: boolean;
}

export interface AnimateAtlasAsset {
  anim: BtaAnimationJson;
  sprites: Map<string, BtaSprite>;
  symbols: Map<string, BtaSymbol>;
  clips: Map<string, AnimateLabelClip>;
  image: HTMLImageElement | HTMLCanvasElement;
  frameRate: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  frameCache: Map<number, CachedFrameBitmap>;
}

function extractMatrix2D(mx?: number[], m3d?: number[]): [number, number, number, number, number, number] {
  if (mx && mx.length >= 6) {
    return [mx[0], mx[1], mx[2], mx[3], mx[4], mx[5]];
  }
  if (m3d && m3d.length >= 16) {
    return [m3d[0], m3d[1], m3d[4], m3d[5], m3d[12], m3d[13]];
  }
  return [1, 0, 0, 1, 0, 0];
}

function getTimelineLength(layers: BtaLayer[]): number {
  let maxEnd = 1;
  for (const layer of layers) {
    for (const fr of layer.FR || []) {
      const end = (fr.I || 0) + (fr.DU || 1);
      if (end > maxEnd) maxEnd = end;
    }
  }
  return maxEnd;
}

function findFrameAt(frames: BtaFrame[], frameIdx: number): BtaFrame | null {
  for (const fr of frames) {
    const start = fr.I || 0;
    const dur = fr.DU || 1;
    if (frameIdx >= start && frameIdx < start + dur) {
      return fr;
    }
  }
  return null;
}

export function buildAnimateAtlasAsset(
  anim: BtaAnimationJson,
  spritemap: BtaSpritemap,
  image: HTMLImageElement | HTMLCanvasElement
): AnimateAtlasAsset {
  const sprites = new Map<string, BtaSprite>();
  for (const entry of spritemap.ATLAS?.SPRITES || []) {
    if (entry.SPRITE) {
      sprites.set(String(entry.SPRITE.name), entry.SPRITE);
    }
  }

  const symbols = new Map<string, BtaSymbol>();
  for (const sym of anim.SD?.S || []) {
    if (sym.SN) {
      symbols.set(sym.SN, sym);
    }
  }

  const clips = new Map<string, AnimateLabelClip>();
  const mainLayers = anim.AN?.TL?.L || [];
  const totalMainLen = getTimelineLength(mainLayers);

  const labelEntries: Array<{ name: string; startFrame: number; duration: number }> = [];
  for (const layer of mainLayers) {
    for (const fr of layer.FR || []) {
      if (fr.N) {
        labelEntries.push({
          name: fr.N,
          startFrame: fr.I || 0,
          duration: fr.DU || 1,
        });
      }
    }
  }
  labelEntries.sort((a, b) => a.startFrame - b.startFrame);

  for (let i = 0; i < labelEntries.length; i++) {
    const cur = labelEntries[i];
    const nextStart = i + 1 < labelEntries.length ? labelEntries[i + 1].startFrame : totalMainLen;
    const span = Math.max(cur.duration, nextStart - cur.startFrame);
    clips.set(cur.name, {
      name: cur.name,
      startFrame: cur.startFrame,
      duration: span,
    });
  }

  const frameRate = anim.MD?.FRT || 24;
  // Anchor character bounds to Idle / danceLeft / static clip rather than arbitrary label 0 (e.g. Mom Up Pose)
  const idleEntry =
    labelEntries.find((l) => /idle|static|danceleft|pico idle/i.test(l.name)) ||
    labelEntries[0];
  const bounds = computeTimelineBounds(anim, sprites, symbols, idleEntry?.startFrame ?? 0);

  return {
    anim,
    sprites,
    symbols,
    clips,
    image,
    frameRate,
    bounds,
    frameCache: new Map(),
  };
}

function mulMat(
  m1: [number, number, number, number, number, number],
  m2: [number, number, number, number, number, number]
): [number, number, number, number, number, number] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function computeTimelineBounds(
  anim: BtaAnimationJson,
  sprites: Map<string, BtaSprite>,
  symbols: Map<string, BtaSymbol>,
  frameIdx: number
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  function visitLayers(
    layers: BtaLayer[],
    fIdx: number,
    mat: [number, number, number, number, number, number],
    depth: number
  ) {
    if (depth > 16) return;
    for (let li = layers.length - 1; li >= 0; li--) {
      if (layers[li].LT === 'Clp') continue;
      const fr = findFrameAt(layers[li].FR || [], fIdx);
      if (!fr) continue;
      const localElapsed = fIdx - (fr.I || 0);
      for (const el of fr.E || []) {
        if (el.ASI) {
          const sp = sprites.get(String(el.ASI.N));
          if (!sp) continue;
          const m = mulMat(mat, extractMatrix2D(el.ASI.MX, el.ASI.M3D));
          const w = sp.rotated ? sp.h : sp.w;
          const h = sp.rotated ? sp.w : sp.h;
          const corners: Array<[number, number]> = [
            [0, 0],
            [w, 0],
            [w, h],
            [0, h],
          ];
          for (const [cx, cy] of corners) {
            const tx = m[0] * cx + m[2] * cy + m[4];
            const ty = m[1] * cx + m[3] * cy + m[5];
            if (tx < minX) minX = tx;
            if (ty < minY) minY = ty;
            if (tx > maxX) maxX = tx;
            if (ty > maxY) maxY = ty;
          }
        } else if (el.SI) {
          if (/^(blue\s*mask|.*_mask)$/i.test(el.SI.SN.trim())) continue;
          const sym = symbols.get(el.SI.SN);
          if (!sym) continue;
          const m = mulMat(mat, extractMatrix2D(el.SI.MX, el.SI.M3D));
          const symLen = getTimelineLength(sym.TL?.L || []);
          const ff = el.SI.FF || 0;
          const lp = el.SI.LP || 'LP';
          let childFrame = ff;
          if (lp === 'SF') childFrame = ff;
          else if (lp === 'PO') childFrame = Math.min(symLen - 1, ff + localElapsed);
          else childFrame = (ff + localElapsed) % Math.max(1, symLen);
          visitLayers(sym.TL?.L || [], childFrame, m, depth + 1);
        }
      }
    }
  }

  visitLayers(anim.AN?.TL?.L || [], frameIdx, [1, 0, 0, 1, 0, 0], 0);
  if (!Number.isFinite(minX)) {
    return { minX: -150, minY: -400, maxX: 150, maxY: 0, width: 300, height: 400 };
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

const MAX_ATLAS_CACHE = 32;

function resolveSserafimLipFrame(overlay: AnimateMouthOverlay): { subFrame: number; allMouthsSym: BtaSymbol } | null {
  const lipAll = overlay.atlas.symbols.get('lip sync all');
  const allMouths = overlay.atlas.symbols.get('all mouths LSFM');
  if (!lipAll || !allMouths) return null;
  const layer = lipAll.TL?.L?.[0];
  if (!layer) return null;
  const fr = findFrameAt(layer.FR || [], overlay.frameIdx);
  const ff = fr?.E?.[0]?.SI?.FF ?? 0;
  return { subFrame: ff > 0 ? ff : 0, allMouthsSym: allMouths };
}

function renderLayersDirect(
  ctx: CanvasRenderingContext2D,
  atlas: AnimateAtlasAsset,
  layers: BtaLayer[],
  fIdx: number,
  depth: number,
  mouthOverlay?: AnimateMouthOverlay | null
): void {
  if (depth > 16) return;
  const { sprites, symbols, image } = atlas;
  for (let li = layers.length - 1; li >= 0; li--) {
    if (layers[li].LT === 'Clp') continue;
    const layerFrames = layers[li].FR || [];
    const fr = findFrameAt(layerFrames, fIdx);
    if (!fr) continue;
    const localElapsed = fIdx - (fr.I || 0);
    let elements = fr.E || [];
    const isLipTarget = (sn: string) =>
      sn === 'mouth default' || sn === 'mouth yunjin' || sn === 'mouth edit';
    // If an Adobe Animate symbol places a mouth element on frame 0 and subsequent keyframes omit it, carry it forward.
    const hasMouthInFrame = elements.some((e) => e.SI && isLipTarget(e.SI.SN));
    if (!hasMouthInFrame && layerFrames.length > 0) {
      const f0Mouths = (layerFrames[0].E || []).filter((e) => e.SI && isLipTarget(e.SI.SN));
      if (f0Mouths.length > 0) {
        elements = elements.length === 0 ? layerFrames[0].E || [] : [...elements, ...f0Mouths];
      }
    }
    for (const el of elements) {
      if (el.ASI) {
        const sp = sprites.get(String(el.ASI.N));
        if (!sp) continue;
        const [a, b, c, d, tx, ty] = extractMatrix2D(el.ASI.MX, el.ASI.M3D);
        ctx.save();
        ctx.transform(a, b, c, d, tx, ty);
        if (sp.rotated) {
          ctx.translate(0, sp.w);
          ctx.rotate(-Math.PI / 2);
          ctx.drawImage(image, sp.x, sp.y, sp.w, sp.h, 0, 0, sp.w, sp.h);
        } else {
          ctx.drawImage(image, sp.x, sp.y, sp.w, sp.h, 0, 0, sp.w, sp.h);
        }
        ctx.restore();
      } else if (el.SI) {
        if (/^(blue\s*mask|.*_mask)$/i.test(el.SI.SN.trim())) continue;
        const sym = symbols.get(el.SI.SN);
        if (!sym) continue;
        const [a, b, c, d, tx, ty] = extractMatrix2D(el.SI.MX, el.SI.M3D);
        const symLen = getTimelineLength(sym.TL?.L || []);
        const ff = el.SI.FF || 0;
        const lp = el.SI.LP || 'LP';
        let childFrame = ff;
        if (lp === 'SF') childFrame = ff;
        else if (lp === 'PO') childFrame = Math.min(symLen - 1, ff + localElapsed);
        else childFrame = (ff + localElapsed) % Math.max(1, symLen);

        ctx.save();
        ctx.transform(a, b, c, d, tx, ty);
        if (el.SI.C && typeof el.SI.C.AM === 'number') {
          ctx.globalAlpha *= Math.max(0, Math.min(1, el.SI.C.AM));
        }
        const lipInfo = mouthOverlay && isLipTarget(el.SI.SN) ? resolveSserafimLipFrame(mouthOverlay) : null;
        if (lipInfo && lipInfo.subFrame > 0 && mouthOverlay) {
          ctx.translate(0, -4);
          if (mouthOverlay.flipX) {
            ctx.translate(16.5, 0);
            ctx.scale(-1, 1);
            ctx.translate(-16.5, 0);
          }
          renderLayersDirect(
            ctx,
            mouthOverlay.atlas,
            lipInfo.allMouthsSym.TL?.L || [],
            lipInfo.subFrame,
            depth + 1,
            null
          );
        } else {
          renderLayersDirect(ctx, atlas, sym.TL?.L || [], childFrame, depth + 1, mouthOverlay);
        }
        ctx.restore();
      }
    }
  }
}

export function drawAnimateAtlasFrame(
  ctx: CanvasRenderingContext2D,
  atlas: AnimateAtlasAsset,
  timelineFrame: number,
  mouthOverlay?: AnimateMouthOverlay | null
): void {
  const fIdx = Math.floor(timelineFrame);
  let effectiveOverlay = mouthOverlay || null;
  let cacheKey = fIdx;
  if (effectiveOverlay) {
    const lip = resolveSserafimLipFrame(effectiveOverlay);
    if (!lip || lip.subFrame <= 0) {
      effectiveOverlay = null;
      cacheKey = fIdx;
    } else {
      cacheKey = -((fIdx + 1) * 10000 + lip.subFrame * 2 + (effectiveOverlay.flipX ? 1 : 0));
    }
  }

  let cached = atlas.frameCache.get(cacheKey);

  if (!cached && typeof document !== 'undefined') {
    const fb = computeTimelineBounds(atlas.anim, atlas.sprites, atlas.symbols, fIdx);
    const pad = 16;
    const minX = Math.floor(fb.minX - pad);
    const minY = Math.floor(fb.minY - pad);
    const drawW = Math.max(2, Math.min(2048, Math.ceil(fb.width + pad * 2)));
    const drawH = Math.max(2, Math.min(2048, Math.ceil(fb.height + pad * 2)));
    const maxDim = Math.max(drawW, drawH);
    const cacheScale = maxDim > 900 ? Math.max(0.55, 900 / maxDim) : 1;
    const cw = Math.max(2, Math.round(drawW * cacheScale));
    const ch = Math.max(2, Math.round(drawH * cacheScale));

    const offscreen = document.createElement('canvas');
    offscreen.width = cw;
    offscreen.height = ch;
    const octx = offscreen.getContext('2d');
    if (octx) {
      octx.scale(cacheScale, cacheScale);
      octx.translate(-minX, -minY);
      renderLayersDirect(octx, atlas, atlas.anim.AN?.TL?.L || [], fIdx, 0, effectiveOverlay);
      cached = { canvas: offscreen, minX, minY, drawW, drawH };
      if (atlas.frameCache.size >= MAX_ATLAS_CACHE) {
        const oldest = atlas.frameCache.keys().next().value;
        if (oldest !== undefined) atlas.frameCache.delete(oldest);
      }
      atlas.frameCache.set(cacheKey, cached);
    }
  }

  if (cached) {
    ctx.drawImage(cached.canvas, cached.minX, cached.minY, cached.drawW, cached.drawH);
  } else {
    renderLayersDirect(ctx, atlas, atlas.anim.AN?.TL?.L || [], fIdx, 0, effectiveOverlay);
  }
}
