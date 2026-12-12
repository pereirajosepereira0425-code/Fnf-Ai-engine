/**
 * Offline frame-exact MP4 pre-renderer for the Private Owner Vault
 * (Botplay vs SoniBuild36 Your Mix · 5,252-Digit Keys).
 *
 * Uses @napi-rs/canvas (native Skia) piped directly into ffmpeg libx264 + AAC 256kbps
 * with -video_track_timescale 90000 (exact integer ticks for 60, 120, and 240 FPS)
 * so every clip has literally 0.000ms audio/video sync drift.
 *
 * Usage: npx tsx scripts/prerender-owner-vault.ts [optional-id-filter...]
 */
import { createCanvas, GlobalFonts, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import { execFileSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseVSliceChart } from '../src/engine/chartParser';
import { FNF_MOD_MECHANICS_COUNT, pickModMechanicAtTime } from '../src/engine/fnfModMechanics';
import {
  computeEyeJumpscarePose,
  computeYourMixScaledHitsBig,
  formatBigDigitsWithCommas,
  YOUR_MIX_5252_TARGET_NOTES_BIG_STR,
} from '../src/engine/inputUtils';
import { PRE_RECORDED_VAULT_ITEMS, type PreRecordedVaultItem } from '../src/engine/ownerVaultCatalog';
import { getFramesByPrefix, parseSparrowXml } from '../src/engine/sparrowParser';
import type { SubTextureFrame } from '../src/engine/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'private-vault');
const CACHE_DIR = path.join(ROOT, '.fnf-cache');
const MASTER_AUDIO = path.join(OUT_DIR, '_master_audio_48k.wav');
const BASE_URL = 'http://localhost:3000';

// Register authentic FNF VCR font if bundled
const vcrFontPath = path.join(ROOT, 'public/mods/sonibuild36/fonts/vcr.ttf');
if (fs.existsSync(vcrFontPath)) {
  GlobalFonts.registerFromPath(vcrFontPath, 'VCR OSD Mono');
}

async function fetchOrLoadBuffer(localRel: string | null, apiPath: string): Promise<Buffer | null> {
  if (localRel) {
    const abs = path.join(ROOT, localRel);
    if (fs.existsSync(abs)) return fs.readFileSync(abs);
  }
  const cachePath = path.join(CACHE_DIR, '_vault_assets', apiPath.replace(/[^a-zA-Z0-9._-]/g, '_'));
  if (fs.existsSync(cachePath)) return fs.readFileSync(cachePath);
  try {
    const res = await fetch(`${BASE_URL}${apiPath}`);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(cachePath), { recursive: true });
    fs.writeFileSync(cachePath, buf);
    return buf;
  } catch {
    return null;
  }
}

async function safeLoadImg(localRel: string | null, apiPath: string): Promise<Image | null> {
  const buf = await fetchOrLoadBuffer(localRel, apiPath);
  if (!buf) return null;
  try {
    return await loadImage(buf);
  } catch {
    return null;
  }
}

function buildMasterAudio(): number {
  const inst = path.join(ROOT, 'public/mods/sonibuild36/songs/song342/Inst.ogg');
  const voices = path.join(ROOT, 'public/mods/sonibuild36/songs/song342/Voices.ogg');
  const scrimer = path.join(ROOT, 'public/mods/sonibuild36/sounds/scrimer.ogg');
  if (!fs.existsSync(MASTER_AUDIO)) {
    console.log('🔊 Mixing master 48kHz stereo WAV (Inst + Voices + both Eye screamers)…');
    const args = ['-v', 'error', '-y', '-i', inst, '-i', voices];
    if (fs.existsSync(scrimer)) {
      args.push(
        '-i',
        scrimer,
        '-filter_complex',
        '[0:a]volume=0.88[i];[1:a]volume=0.96[v];[2:a]asplit=2[s1raw][s2raw];[s1raw]adelay=66450|66450,volume=0.85[s1];[s2raw]adelay=174900|174900,volume=0.90[s2];[i][v][s1][s2]amix=inputs=4:duration=first:normalize=0,alimiter=limit=0.95[out]',
        '-map',
        '[out]'
      );
    } else {
      args.push(
        '-filter_complex',
        '[0:a]volume=0.88[i];[1:a]volume=0.96[v];[i][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[out]',
        '-map',
        '[out]'
      );
    }
    args.push('-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', MASTER_AUDIO);
    execFileSync('ffmpeg', args, { stdio: 'inherit' });
  }
  const durStr = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', MASTER_AUDIO],
    { encoding: 'utf8' }
  ).trim();
  return Number.parseFloat(durStr) || 175.76;
}

function buildSharpWaterfallTile() {
  const w = 720;
  const h = 720;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const palette: ReadonlyArray<[number, number, number]> = [
    [255, 20, 147],
    [0, 238, 255],
    [18, 255, 78],
    [255, 36, 66],
    [176, 66, 255],
    [255, 222, 23],
  ];
  const pLen = palette.length;
  const twoPi = Math.PI * 2;
  const putPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    const idx = (y * w + x) * 4;
    data[idx] = r;
    data[idx + 1] = g;
    data[idx + 2] = b;
    data[idx + 3] = a;
  };
  for (let y = 0; y < h; y++) {
    const cy = y % 3;
    const isRowOutline = cy === 2;
    const measureY = y % 18;
    const isHeavyChord = measureY < 5;
    const isMidChord = measureY >= 9 && measureY < 12;
    const isDoubleBar = y % 72 < 3;
    const phase = (y / h) * twoPi;
    const wave1 = Math.floor((Math.sin(phase * 3) * 0.46 + 0.5) * w);
    const wave2 = Math.floor((Math.sin(phase * 3 + Math.PI) * 0.46 + 0.5) * w);
    const wave3 = Math.floor((Math.cos(phase * 6) * 0.48 + 0.5) * w);
    const stairR = (y * 2) % w;
    const stairL = (w - ((y * 2) % w)) % w;
    const fastStair = (y * 4) % w;

    for (let x = 0; x < w; x++) {
      if (x % 3 === 2) {
        if (isHeavyChord || isDoubleBar) putPx(x, y, 8, 4, 16, 175);
        continue;
      }
      const noteCol = Math.floor(x / 3);
      const noteRow = Math.floor(y / 3);
      const laneGroup = Math.floor(x / 12) % pLen;
      const dStairR = (x - stairR + w) % 72;
      const dStairL = (x - stairL + w) % 72;
      const dFast = (x - fastStair + w) % 144;
      const onStair = dStairR < 20 || dStairL < 20 || dFast < 10;
      const dw1 = Math.min(Math.abs(x - wave1), w - Math.abs(x - wave1));
      const dw2 = Math.min(Math.abs(x - wave2), w - Math.abs(x - wave2));
      const dw3 = Math.min(Math.abs(x - wave3), w - Math.abs(x - wave3));
      const onWave = dw1 < 36 || dw2 < 36 || dw3 < 20;
      const isJack = noteCol % 6 === 0 && (noteRow + noteCol) % 2 === 0;
      const hCell = Math.imul(noteCol ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(noteRow ^ 0xc2b2ae35, 0x27d4eb2f);
      const uCell = ((hCell >>> 0) & 0xff) / 255;

      let kind = 0;
      let colIdx = laneGroup;
      if (isDoubleBar) {
        kind = 5;
        colIdx = Math.floor((x + y) / 18) % pLen;
      } else if (onWave && uCell < 0.88) {
        kind = 4;
        colIdx = (Math.floor(x / 20) + Math.floor(y / 28)) % pLen;
      } else if (onStair && uCell < 0.86) {
        kind = 3;
        colIdx = (dStairR < 20 ? Math.floor(dStairR / 4) : Math.floor(dStairL / 4) + 2) % pLen;
      } else if ((isHeavyChord || isMidChord) && uCell < (isHeavyChord ? 0.88 : 0.66)) {
        kind = 2;
      } else if (isJack && uCell < 0.78) {
        kind = 1;
      }
      if (kind === 0) continue;
      if (isRowOutline) {
        putPx(x, y, 6, 3, 14, kind >= 3 ? 215 : 165);
        continue;
      }
      const [r, g, b] = palette[colIdx] || palette[0];
      if (kind === 5 && cy === 0) {
        putPx(x, y, Math.min(255, r + 150), Math.min(255, g + 150), Math.min(255, b + 150), 255);
      } else if (cy === 0 && kind >= 3) {
        putPx(x, y, Math.min(255, r + 55), Math.min(255, g + 55), Math.min(255, b + 55), 245);
      } else {
        putPx(x, y, r, g, b, kind >= 3 ? 235 : kind === 2 ? 205 : 175);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function drawSparrowBottomCenter(
  ctx: SKRSContext2D,
  img: Image,
  frame: SubTextureFrame,
  anchorX: number,
  anchorY: number,
  scaleX: number,
  scaleY: number
) {
  const fullW = frame.frameWidth ?? (frame.rotated ? frame.height : frame.width);
  const fullH = frame.frameHeight ?? (frame.rotated ? frame.width : frame.height);
  const fx = frame.frameX ?? 0;
  const fy = frame.frameY ?? 0;
  ctx.save();
  ctx.translate(anchorX, anchorY);
  ctx.scale(scaleX, scaleY);
  ctx.translate(-fullW * 0.5 - fx, -fullH - fy);
  if (frame.rotated) {
    ctx.translate(0, frame.width);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(img, frame.x, frame.y, frame.width, frame.height, 0, 0, frame.width, frame.height);
  ctx.restore();
}

function upperBound(sorted: number[], target: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

interface AssetsBundle {
  eyeImg: Image | null;
  bfImg: Image | null;
  bfIdle: SubTextureFrame[];
  bfSings: SubTextureFrame[][];
  bfIcon: Image | null;
  sickImg: Image | null;
  numImgs: Array<Image | null>;
  screamerFrames: SubTextureFrame[];
  waterfallTile: ReturnType<typeof buildSharpWaterfallTile>;
  playerTimes: number[];
  oppTimes: number[];
  totalPlayerNotes: number;
  targetBig: bigint;
  jumpscareTimes: number[];
  fullDurationSec: number;
}

async function renderClip(item: PreRecordedVaultItem, assets: AssetsBundle): Promise<void> {
  const outPath = path.join(OUT_DIR, item.filename);
  const tmpPath = `${outPath}.tmp.mp4`;
  const startSec = Math.max(0, Math.min(item.startSec, assets.fullDurationSec - 1));
  const endSec = Math.min(assets.fullDurationSec, item.endSec);
  const durSec = Math.max(1, endSec - startSec);
  const totalFrames = Math.round(durSec * item.fps);

  const isVertical = item.format === 'tiktok';
  const VW = 1280;
  const VH = 720;
  const pipeW = isVertical ? 720 : VW;
  const pipeH = isVertical ? 1280 : VH;

  const stageCanvas = createCanvas(VW, VH);
  const sctx = stageCanvas.getContext('2d');
  const vertCanvas = isVertical ? createCanvas(pipeW, pipeH) : null;
  const octx = vertCanvas ? vertCanvas.getContext('2d') : null;

  const vfArgs =
    pipeW !== item.width || pipeH !== item.height
      ? ['-vf', `scale=${item.width}:${item.height}:flags=lanczos`]
      : [];

  const maxrateMbps =
    item.clipId === 'full'
      ? item.format === 'tiktok'
        ? 3.2
        : 3.6
      : item.width >= 3840
        ? item.fps >= 120
          ? 16
          : 12
        : item.fps >= 240
          ? 11
          : item.fps >= 120 || item.width >= 2560
            ? 8.5
            : 6.5;

  const ffArgs = [
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s',
    `${pipeW}x${pipeH}`,
    '-r',
    String(item.fps),
    '-i',
    'pipe:0',
    '-ss',
    startSec.toFixed(6),
    '-t',
    durSec.toFixed(6),
    '-i',
    MASTER_AUDIO,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    ...vfArgs,
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    String(item.crf),
    '-maxrate',
    `${maxrateMbps}M`,
    '-bufsize',
    `${Math.round(maxrateMbps * 2)}M`,
    '-pix_fmt',
    'yuv420p',
    '-video_track_timescale',
    '90000',
    '-r',
    String(item.fps),
    '-g',
    String(item.fps),
    '-c:a',
    'aac',
    '-b:a',
    '256k',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-af',
    'asetpts=PTS-STARTPTS',
    '-shortest',
    '-movflags',
    '+faststart',
    tmpPath,
  ];

  const t0 = Date.now();
  const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const exitPromise = new Promise<void>((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code} for ${item.id}`));
    });
  });

  const oppRail = { x: 24, w: 530 };
  const plrRail = { x: 726, w: 530 };
  const receptorY = 104;
  let plrFlood = 0;
  let oppFlood = 0;

  const drawRailStream = (rail: { x: number; w: number }, flood: number, songMs: number, seed: number) => {
    sctx.fillStyle = 'rgba(8, 0, 4, 0.94)';
    sctx.fillRect(rail.x - 4, receptorY - 7, rail.w + 8, 14);
    sctx.strokeStyle = 'rgba(255, 42, 77, 0.95)';
    sctx.lineWidth = 1.2;
    sctx.strokeRect(rail.x - 4, receptorY - 7, rail.w + 8, 14);

    sctx.fillStyle = flood > 0.15 ? '#ffffff' : '#ff2a4d';
    sctx.fillRect(rail.x, receptorY - 0.75, rail.w, 1.5);

    sctx.font = 'bold 10px "VCR OSD Mono", monospace';
    sctx.fillStyle = '#fca5a5';
    sctx.textAlign = 'center';
    sctx.fillText(
      `5,252-DIGIT KEYS (5 & 2s · 512x 0.5PX · 20xBPM · ${FNF_MOD_MECHANICS_COUNT}M · 120d NOTES)`,
      rail.x + rail.w * 0.5,
      receptorY - 14
    );

    if (flood <= 0.02) return;
    const offY = Math.round((-(songMs * 1.42 + seed) % 720 + 720) % 720);
    sctx.save();
    sctx.imageSmoothingEnabled = false;
    sctx.beginPath();
    sctx.rect(rail.x, receptorY, rail.w, VH - receptorY);
    sctx.clip();
    sctx.globalAlpha = Math.min(0.92, 0.88 * flood);
    sctx.drawImage(assets.waterfallTile, rail.x - (seed % 180), offY - 720);
    sctx.drawImage(assets.waterfallTile, rail.x - (seed % 180), offY);
    sctx.drawImage(assets.waterfallTile, rail.x - (seed % 180), offY + 720);
    sctx.restore();

    sctx.save();
    sctx.globalAlpha = Math.min(0.85, 0.58 * flood);
    sctx.fillStyle = '#ff2a9d';
    sctx.fillRect(rail.x, receptorY - 2, rail.w, 4);
    sctx.fillStyle = '#ffffff';
    sctx.fillRect(rail.x, receptorY - 0.75, rail.w, 1.5);
    sctx.restore();
  };

  for (let fi = 0; fi < totalFrames; fi++) {
    const songSec = startSec + fi / item.fps;
    const songMs = songSec * 1000;
    const beat = (songMs / 60000) * 200;
    const beatPulse = Math.pow(1 - (beat % 1), 3);

    const hitsSoFar = upperBound(assets.playerTimes, songMs);
    const plrUpcoming = upperBound(assets.playerTimes, songMs + 320) - upperBound(assets.playerTimes, songMs - 40);
    const oppUpcoming = upperBound(assets.oppTimes, songMs + 320) - upperBound(assets.oppTimes, songMs - 40);
    const tPlr = plrUpcoming > 0 ? Math.min(1, 0.48 + plrUpcoming / 55) : 0;
    const tOpp = oppUpcoming > 0 ? Math.min(1, 0.48 + oppUpcoming / 55) : 0;
    const dtNorm = 60 / item.fps;
    plrFlood += (tPlr - plrFlood) * Math.min(1, (tPlr > plrFlood ? 0.35 : 0.14) * dtNorm);
    oppFlood += (tOpp - oppFlood) * Math.min(1, (tOpp > oppFlood ? 0.35 : 0.14) * dtNorm);

    const comboStr =
      hitsSoFar > 0
        ? computeYourMixScaledHitsBig(hitsSoFar, assets.totalPlayerNotes, assets.targetBig).toString()
        : '0';

    // 1. Deep crimson pulsing Your Mix backdrop
    const bgR = Math.round(92 + beatPulse * 34 + Math.max(plrFlood, oppFlood) * 24);
    const bgG = Math.round(6 + beatPulse * 6);
    const bgB = Math.round(10 + beatPulse * 10);
    const grad = sctx.createRadialGradient(VW * 0.5, VH * 0.45, 60, VW * 0.5, VH * 0.5, VW * 0.72);
    grad.addColorStop(0, `rgb(${bgR + 26}, ${bgG + 4}, ${bgB + 10})`);
    grad.addColorStop(1, `rgb(${Math.max(24, bgR - 55)}, 2, 5)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, VW, VH);

    // Subtle analog scanlines
    sctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    const scanOff = Math.floor((songMs * 0.08) % 6);
    for (let sy = scanOff; sy < VH; sy += 6) {
      sctx.fillRect(0, sy, VW, 2);
    }

    // 2. Eye opponent
    if (assets.eyeImg && assets.eyeImg.width > 0) {
      const eScale = 0.54 + (oppUpcoming > 0 ? Math.sin(songMs * 0.05) * 0.035 + 0.04 : beatPulse * 0.025);
      const ew = assets.eyeImg.width * eScale;
      const eh = assets.eyeImg.height * eScale;
      const ex = 225 - ew * 0.5 + (oppUpcoming > 0 ? Math.sin(songMs * 0.09) * 10 : 0);
      const ey = 540 - eh * 0.5 + (oppUpcoming > 0 ? Math.cos(songMs * 0.11) * 8 : 0);
      sctx.drawImage(assets.eyeImg, ex, ey, ew, eh);
    }

    // 3. Boyfriend (animated Botplay poses)
    if (assets.bfImg) {
      const poseList = plrUpcoming > 0 ? assets.bfSings[hitsSoFar % 4] : assets.bfIdle;
      const frames = poseList.length > 0 ? poseList : assets.bfIdle;
      if (frames.length > 0) {
        const bfFr = frames[Math.floor((songMs / 1000) * 24) % frames.length];
        drawSparrowBottomCenter(sctx, assets.bfImg, bfFr, 865, 665, 0.88, 0.88);
      }
    }

    // 4. Contained 5,252-digit key rails & neon black-MIDI pixel waterfall
    drawRailStream(oppRail, oppFlood, songMs, 0);
    drawRailStream(plrRail, plrFlood, songMs, 241);

    // 5. Health bar
    const barW = 590;
    const barH = 16;
    const barX = (VW - barW) * 0.5;
    const barY = VH - 64;
    sctx.fillStyle = '#000000';
    sctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
    sctx.fillStyle = '#dc2626';
    sctx.fillRect(barX, barY, barW, barH);
    const iconPulse = 1 + beatPulse * 0.14;
    if (assets.eyeImg && assets.eyeImg.width > 0) {
      const isz = 74 * iconPulse;
      sctx.drawImage(assets.eyeImg, barX - isz * 0.65, barY + barH * 0.5 - isz * 0.5, isz, isz);
    }
    if (assets.bfIcon && assets.bfIcon.width > 0) {
      const cellW = Math.floor(assets.bfIcon.width / 2);
      const isz = 78 * iconPulse;
      sctx.drawImage(assets.bfIcon, 0, 0, cellW, assets.bfIcon.height, barX + 12, barY + barH * 0.5 - isz * 0.5, isz, isz);
    }

    // 6. BOTPLAY + SICK + Giant full-size 120-digit combo slicing across both screen edges
    sctx.save();
    sctx.font = 'bold 44px "VCR OSD Mono", monospace';
    sctx.textAlign = 'center';
    sctx.lineWidth = 7;
    sctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
    sctx.fillStyle = `rgba(219, 234, 254, ${(0.62 + Math.sin(songMs * 0.008) * 0.26).toFixed(3)})`;
    sctx.strokeText('BOTPLAY', VW * 0.5, 224);
    sctx.fillText('BOTPLAY', VW * 0.5, 224);

    if (hitsSoFar > 0 && comboStr !== '0') {
      const popBounce = Math.sin(songMs * 0.045) * 4;
      if (assets.sickImg) {
        const sw = assets.sickImg.width * 0.62;
        const sh = assets.sickImg.height * 0.62;
        sctx.drawImage(assets.sickImg, VW * 0.5 - sw * 0.5, 304 + popBounce - sh * 0.5, sw, sh);
      } else {
        sctx.font = 'bold 48px "VCR OSD Mono", monospace';
        sctx.fillStyle = '#38bdf8';
        sctx.strokeText('SICK!!', VW * 0.5, 316 + popBounce);
        sctx.fillText('SICK!!', VW * 0.5, 316 + popBounce);
      }
      const digits = comboStr.padStart(3, '0');
      const hasDigitSprites = Boolean(assets.numImgs[0]);
      if (hasDigitSprites) {
        const digitScale = 0.46;
        const kernPx = 3 * (digitScale / 0.44);
        let totalW = 0;
        for (let di = 0; di < digits.length; di++) {
          const dImg = assets.numImgs[digits.charCodeAt(di) - 48];
          totalW += dImg ? dImg.width * digitScale - kernPx : 22;
        }
        let dx = VW * 0.5 - totalW * 0.5;
        const dy = 356 + popBounce;
        for (let di = 0; di < digits.length; di++) {
          const dImg = assets.numImgs[digits.charCodeAt(di) - 48];
          if (dImg) {
            const dw = dImg.width * digitScale;
            const dh = dImg.height * digitScale;
            if (dx + dw >= -80 && dx <= VW + 80) {
              sctx.drawImage(dImg, dx, dy, dw, dh);
            }
            dx += dw - kernPx;
          }
        }
      } else {
        sctx.font = 'bold 64px "VCR OSD Mono", monospace';
        sctx.lineWidth = 8;
        sctx.fillStyle = '#ffffff';
        sctx.strokeText(digits, VW * 0.5, 412 + popBounce);
        sctx.fillText(digits, VW * 0.5, 412 + popBounce);
      }
    }
    sctx.restore();

    // 7. Top HUD bar
    const mech = pickModMechanicAtTime(songMs, 950);
    sctx.save();
    sctx.textAlign = 'left';
    sctx.lineWidth = 3.5;
    sctx.strokeStyle = 'rgba(0,0,0,0.92)';
    sctx.font = 'bold 13px "VCR OSD Mono", monospace';
    const titleLine = `Song342 (SoniBuild36) · YOUR MIX · 52525252... (5,252d · 20xBPM · 180M)K · BOT  ${formatClock(songSec)} / ${formatClock(assets.fullDurationSec)}`;
    sctx.strokeText(titleLine, 18, 24);
    sctx.fillStyle = '#ffffff';
    sctx.fillText(titleLine, 18, 24);

    sctx.font = 'bold 12px "VCR OSD Mono", monospace';
    const sickLine = `SICK: ${formatBigDigitsWithCommas(comboStr)}`;
    sctx.strokeText(sickLine, 18, 43);
    sctx.fillStyle = '#38bdf8';
    sctx.fillText(sickLine, 18, 43);

    const mechLine = `[#${mech.id}/${FNF_MOD_MECHANICS_COUNT}] ${mech.name} · ${mech.mod}`;
    sctx.strokeText(mechLine, 18, 61);
    sctx.fillStyle = mech.color;
    sctx.fillText(mechLine, 18, 61);
    sctx.restore();

    // 8. Real 50 FPS Eye Jumpscare matching Javier.exe Sparrow rig at 1:06.45 & 2:54.90
    if (assets.eyeImg && assets.eyeImg.width > 0 && assets.screamerFrames.length > 0) {
      const durMs = (assets.screamerFrames.length / 50) * 1000;
      for (const jt of assets.jumpscareTimes) {
        const elapsedJ = songMs - jt;
        if (elapsedJ >= 0 && elapsedJ < durMs) {
          const jIdx = Math.min(assets.screamerFrames.length - 1, Math.floor((elapsedJ / 1000) * 50));
          const pose = computeEyeJumpscarePose(assets.screamerFrames[jIdx], jIdx, assets.screamerFrames.length, VW, VH);
          sctx.save();
          if (pose.backdropAlpha > 0.01) {
            sctx.fillStyle = `rgba(6, 0, 2, ${pose.backdropAlpha.toFixed(3)})`;
            sctx.fillRect(0, 0, VW, VH);
          }
          sctx.translate(pose.cx, pose.cy);
          sctx.rotate(pose.rotationRad);
          if (pose.isFullScream) {
            sctx.save();
            sctx.globalAlpha = 0.42;
            sctx.translate(-14, 6);
            sctx.drawImage(assets.eyeImg, -pose.drawW * 0.52, -pose.drawH * 0.52, pose.drawW * 1.04, pose.drawH * 1.04);
            sctx.restore();
          }
          sctx.drawImage(assets.eyeImg, -pose.drawW * 0.5, -pose.drawH * 0.5, pose.drawW, pose.drawH);
          sctx.restore();
          if (pose.redFlashAlpha > 0.01) {
            sctx.fillStyle = `rgba(220, 12, 34, ${pose.redFlashAlpha.toFixed(3)})`;
            sctx.fillRect(0, 0, VW, VH);
          }
          break;
        }
      }
    }

    let rawBuf: Buffer;
    if (isVertical && octx && vertCanvas) {
      const uiScale = pipeW / 1080;
      const tGrad = octx.createLinearGradient(0, 0, 0, pipeH);
      tGrad.addColorStop(0, '#140208');
      tGrad.addColorStop(0.5, '#3b0516');
      tGrad.addColorStop(1, '#090105');
      octx.fillStyle = tGrad;
      octx.fillRect(0, 0, pipeW, pipeH);

      octx.save();
      octx.globalAlpha = 0.28;
      const coverW = pipeH * (VW / VH);
      octx.drawImage(stageCanvas, (pipeW - coverW) * 0.5, 0, coverW, pipeH);
      octx.restore();

      const fitW = pipeW;
      const fitH = Math.round(fitW * (VH / VW));
      const fitY = Math.round((pipeH - fitH) * 0.5);
      const borderPx = Math.max(4, Math.round(6 * uiScale));
      octx.fillStyle = '#000000';
      octx.fillRect(0, fitY - borderPx, fitW, fitH + borderPx * 2);
      octx.drawImage(stageCanvas, 0, fitY, fitW, fitH);
      octx.fillStyle = '#ec4899';
      octx.fillRect(0, fitY - borderPx, fitW, Math.max(2, Math.round(4 * uiScale)));
      octx.fillRect(0, fitY + fitH + Math.max(1, Math.round(2 * uiScale)), fitW, Math.max(2, Math.round(4 * uiScale)));

      octx.save();
      octx.textAlign = 'center';
      octx.lineWidth = 10 * uiScale;
      octx.strokeStyle = '#000000';
      octx.font = `bold ${Math.round(54 * uiScale)}px "VCR OSD Mono", monospace`;
      octx.strokeText('5,252-DIGIT KEYS', pipeW * 0.5, 290 * uiScale);
      octx.fillStyle = '#ffffff';
      octx.fillText('5,252-DIGIT KEYS', pipeW * 0.5, 290 * uiScale);

      octx.font = `bold ${Math.round(34 * uiScale)}px "VCR OSD Mono", monospace`;
      octx.strokeText('YOUR MIX · 120-DIGIT NOTES · 180 MODS', pipeW * 0.5, 355 * uiScale);
      octx.fillStyle = '#38bdf8';
      octx.fillText('YOUR MIX · 120-DIGIT NOTES · 180 MODS', pipeW * 0.5, 355 * uiScale);

      octx.font = `bold ${Math.round(28 * uiScale)}px "VCR OSD Mono", monospace`;
      octx.strokeText(`[#${mech.id}/180] ${mech.name}`, pipeW * 0.5, fitY + fitH + 92 * uiScale);
      octx.fillStyle = mech.color;
      octx.fillText(`[#${mech.id}/180] ${mech.name}`, pipeW * 0.5, fitY + fitH + 92 * uiScale);

      octx.font = `bold ${Math.round(34 * uiScale)}px "VCR OSD Mono", monospace`;
      const footerTxt = `BOTPLAY · ${item.width}x${item.height} · ${item.fps}FPS`;
      octx.strokeText(footerTxt, pipeW * 0.5, pipeH - 220 * uiScale);
      octx.fillStyle = '#fda4af';
      octx.fillText(footerTxt, pipeW * 0.5, pipeH - 220 * uiScale);
      octx.restore();

      rawBuf = Buffer.from(octx.getImageData(0, 0, pipeW, pipeH).data.buffer);
    } else {
      rawBuf = Buffer.from(sctx.getImageData(0, 0, pipeW, pipeH).data.buffer);
    }

    if (!ff.stdin.write(rawBuf)) {
      await new Promise<void>((r) => ff.stdin.once('drain', r));
    }
  }

  ff.stdin.end();
  await exitPromise;
  fs.renameSync(tmpPath, outPath);
  const sz = fs.statSync(outPath).size;
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`✅ ${item.id} -> ${(sz / (1024 * 1024)).toFixed(2)} MB (${item.width}x${item.height}@${item.fps}fps, ${totalFrames}f in ${elapsed}s)`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const filter = new Set(process.argv.slice(2));
  const fullDurationSec = buildMasterAudio();

  console.log('📦 Loading real SoniBuild36 Your Mix assets & chart…');
  const metaJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mods/sonibuild36/data/songs/song342/song342-metadata.json'), 'utf8'));
  const chartJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mods/sonibuild36/data/songs/song342/song342-chart.json'), 'utf8'));
  const baseChart = parseVSliceChart('sonibuild36', metaJson, chartJson, 'hard', 'your');
  const playerTimes: number[] = [];
  const oppTimes: number[] = [];
  for (const n of baseChart.notes) {
    if (n.kind === 'mine' || n.kind === 'hurt' || n.kind === 'non_scoreable') continue;
    if (n.isPlayer) playerTimes.push(n.timeMs);
    else oppTimes.push(n.timeMs);
  }
  playerTimes.sort((a, b) => a - b);
  oppTimes.sort((a, b) => a - b);

  const screamerXml = fs.readFileSync(path.join(ROOT, 'public/mods/sonibuild36/images/javiergrito_rebuilt.xml'), 'utf8');
  const screamerFrames = getFramesByPrefix(parseSparrowXml(screamerXml), 'Screamer');

  const bfPath = '/api/gh/brightfyregit/Indie-Cross-Public/master/assets/shared/images/characters/BoyFriend_3rdPhase';
  const [eyeImg, bfImg, bfXmlBuf, bfIcon, sickImg, ...numImgs] = await Promise.all([
    safeLoadImg('public/assets/aistudio/20261203_132549_a7a4a9b8.png', '/assets/aistudio/20261203_132549_a7a4a9b8.png'),
    safeLoadImg(null, `${bfPath}.png`),
    fetchOrLoadBuffer(null, `${bfPath}.xml`),
    safeLoadImg('public/fnf/preload/images/icons/icon-bf.png', '/api/fnf/preload/images/icons/icon-bf.png'),
    safeLoadImg('public/fnf/preload/images/ui/popup/funkin/sick.png', '/api/fnf/preload/images/ui/popup/funkin/sick.png'),
    ...Array.from({ length: 10 }, (_, i) =>
      safeLoadImg(`public/fnf/preload/images/ui/popup/funkin/num${i}.png`, `/api/fnf/preload/images/ui/popup/funkin/num${i}.png`)
    ),
  ]);

  let bfIdle: SubTextureFrame[] = [];
  let bfSings: SubTextureFrame[][] = [[], [], [], []];
  if (bfXmlBuf) {
    const bfFrames = parseSparrowXml(bfXmlBuf.toString('utf8'));
    bfIdle = getFramesByPrefix(bfFrames, 'BF idle dance copy 2 instance ');
    bfSings = [
      getFramesByPrefix(bfFrames, 'BF NOTE LEFT copy 2 instance '),
      getFramesByPrefix(bfFrames, 'BF NOTE DOWN copy 2 instance '),
      getFramesByPrefix(bfFrames, 'BF NOTE UP copy 2 instance '),
      getFramesByPrefix(bfFrames, 'BF NOTE RIGHT copy 2 instance '),
    ];
  }
  console.log(`🎨 Assets ready: eye=${Boolean(eyeImg)} bf=${Boolean(bfImg)}(${bfIdle.length}f) sick=${Boolean(sickImg)} nums=${numImgs.filter(Boolean).length}/10 screamer=${screamerFrames.length}f`);

  const assets: AssetsBundle = {
    eyeImg,
    bfImg,
    bfIdle,
    bfSings,
    bfIcon,
    sickImg,
    numImgs,
    screamerFrames,
    waterfallTile: buildSharpWaterfallTile(),
    playerTimes,
    oppTimes,
    totalPlayerNotes: Math.max(1, playerTimes.length),
    targetBig: BigInt(YOUR_MIX_5252_TARGET_NOTES_BIG_STR),
    jumpscareTimes: [66450, 174900],
    fullDurationSec,
  };

  for (const item of PRE_RECORDED_VAULT_ITEMS) {
    if (filter.size > 0 && !filter.has(item.id)) continue;
    const outPath = path.join(OUT_DIR, item.filename);
    if (filter.size === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 50_000) {
      console.log(`⏭️  Skipping existing ${item.id}`);
      continue;
    }
    await renderClip(item, assets);
  }

  // Clean up temporary WAV master when generating full catalog
  if (filter.size === 0 && fs.existsSync(MASTER_AUDIO)) {
    fs.unlinkSync(MASTER_AUDIO);
  }
}

main().catch((err) => {
  console.error('Pre-render failed:', err);
  process.exit(1);
});
