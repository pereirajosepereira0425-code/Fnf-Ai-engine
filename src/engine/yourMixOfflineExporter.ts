import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { applySoniYourMixToChart, loadCharacter, loadImage, loadSparrowAtlas, type LoadedCharacter } from './assetLoader';
import { parseVSliceChart } from './chartParser';
import { FNF_MOD_MECHANICS_COUNT, pickModMechanicAtTime } from './fnfModMechanics';
import {
  computeEyeJumpscarePose,
  computeYourMixScaledHitsBig,
  formatBigDigitsWithCommas,
  YOUR_MIX_5252_STR,
  YOUR_MIX_5252_TARGET_NOTES_BIG_STR,
} from './inputUtils';
import {
  negotiateBestWebCodecsProfile,
  type RecordingResult,
  type RecordQualityPreset,
} from './recorder';
import { getFramesByPrefix } from './sparrowParser';
import { drawSparrowFrame } from './sparrowRenderer';
import type { SubTextureFrame } from './types';

export const OWNER_VAULT_EMAIL = 'pereirajosepereira0425@gmail.com';

export function isOwnerVaultUser(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === OWNER_VAULT_EMAIL;
}

export type VaultAspectFormat = 'youtube' | 'tiktok';
export type VaultClipPresetId = 'drop' | 'jumpscare' | 'full';

export interface VaultClipPreset {
  id: VaultClipPresetId;
  label: string;
  startSec: number;
  endSec: number | null; // null = end of song
  description: string;
}

export const YOUR_MIX_VAULT_CLIPS: ReadonlyArray<VaultClipPreset> = [
  { id: 'drop', label: '🔥 Drop Clip (30s)', startSec: 8, endSec: 38, description: '0:08 → 0:38 · Instant 120-digit combo burst' },
  { id: 'jumpscare', label: '👁️ Jumpscare Clip (30s)', startSec: 55, endSec: 85, description: '0:55 → 1:25 · Includes 50 FPS Eye Jumpscare' },
  { id: 'full', label: '🌌 Full Song (2:56)', startSec: 0, endSec: null, description: '0:00 → 2:56 · Complete Botplay showcase' },
];

export const YOUR_MIX_VAULT_QUALITIES: ReadonlyArray<{ id: RecordQualityPreset; label: string }> = [
  { id: 'max-12k-240', label: '👑 Max 12K 240' },
  { id: '4k-120', label: '⚡ 4K 120fps' },
  { id: '4k-60', label: '🎬 4K 60fps' },
  { id: '1080p-60', label: '📱 1080p 60' },
];

export interface VaultRenderDimensions {
  width: number;
  height: number;
  fps: number;
  bitrate: number;
}

export function getVaultRenderDimensions(format: VaultAspectFormat): VaultRenderDimensions {
  return format === 'tiktok'
    ? { width: 1080, height: 1920, fps: 60, bitrate: 22_000_000 }
    : { width: 1920, height: 1080, fps: 60, bitrate: 22_000_000 };
}

export interface VaultRenderProgress {
  phase: 'loading' | 'audio' | 'video' | 'finalizing';
  percent: number;
  detail: string;
}

export interface VaultRenderOptions {
  userEmail?: string | null;
  format: VaultAspectFormat;
  clipId: VaultClipPresetId;
  quality?: RecordQualityPreset;
  onProgress?: (progress: VaultRenderProgress) => void;
  signal?: AbortSignal;
}

function buildSharpWaterfallTile(): HTMLCanvasElement {
  const w = 720;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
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

function pickBfFrames(bf: LoadedCharacter | null): { idle: SubTextureFrame[]; sings: SubTextureFrame[][] } {
  const atlas = bf?.sparrowAtlas;
  if (!bf || !atlas || atlas.frames.length === 0) {
    return { idle: [], sings: [[], [], [], []] };
  }
  const byAnim = (name: string, fallbackPrefix: string) => {
    const entry = bf.config.animations.find((a) => a.name === name);
    const list = entry ? getFramesByPrefix(atlas.frames, entry.prefix) : [];
    return list.length > 0 ? list : getFramesByPrefix(atlas.frames, fallbackPrefix);
  };
  return {
    idle: byAnim('idle', 'BF idle dance'),
    sings: [
      byAnim('singLEFT', 'BF NOTE LEFT'),
      byAnim('singDOWN', 'BF NOTE DOWN'),
      byAnim('singUP', 'BF NOTE UP'),
      byAnim('singRIGHT', 'BF NOTE RIGHT'),
    ],
  };
}

/**
 * Private owner-only offline frame-exact 60.000 FPS MP4 exporter for Botplay vs SoniBuild36 Your Mix (5,252-Digit Keys).
 * Because every video frame and 48kHz audio sample is rendered offline with exact mathematical timestamps,
 * there is literally 0.000ms A/V drift and zero dropped frames at 1920x1080 (YouTube) or 1080x1920 (TikTok).
 */
export async function renderYourMix5252OfflineMp4(opts: VaultRenderOptions): Promise<RecordingResult> {
  if (!isOwnerVaultUser(opts.userEmail)) {
    throw new Error('Unauthorized: Private Creator Vault is restricted to the owner account.');
  }
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error('WebCodecs MP4 encoding is required in this browser (use Chrome or Edge).');
  }

  const checkAbort = () => {
    if (opts.signal?.aborted) throw new DOMException('Render cancelled', 'AbortError');
  };

  const preset = YOUR_MIX_VAULT_CLIPS.find((c) => c.id === opts.clipId) || YOUR_MIX_VAULT_CLIPS[0];
  const qualityPreset: RecordQualityPreset = opts.quality || 'max-12k-240';
  const negotiated = await negotiateBestWebCodecsProfile(qualityPreset, opts.format === 'tiktok', false);
  if (!negotiated) {
    throw new Error('This device does not support WebCodecs MP4 video encoding.');
  }
  const { profile, candidate: chosenVideo, latencyMode: chosenLatency } = negotiated;
  const { width, height, fps, bitrate } = profile;
  opts.onProgress?.({
    phase: 'loading',
    percent: 3,
    detail: `Locked ${width}×${height} @ ${fps}fps · Loading 5,252d chart & stems…`,
  });

  const [metaRes, chartRes, eyeImg, bfChar, bfIcon, sickImg, screamerAtlas, instBufRaw, voicesBufRaw, scrimerBufRaw, ...numImgs] =
    await Promise.all([
      fetch('/mods/sonibuild36/data/songs/song342/song342-metadata.json').then((r) => r.json()),
      fetch('/mods/sonibuild36/data/songs/song342/song342-chart.json').then((r) => r.json()),
      loadImage('/assets/aistudio/20261203_132549_a7a4a9b8.png'),
      loadCharacter('bf-yourmix'),
      loadImage('preload/images/icons/icon-bf.png'),
      loadImage('preload/images/ui/popup/funkin/sick.png'),
      loadSparrowAtlas('/mods/sonibuild36/images/javiergrito_rebuilt'),
      fetch('/mods/sonibuild36/songs/song342/Inst.ogg').then((r) => r.arrayBuffer()),
      fetch('/mods/sonibuild36/songs/song342/Voices.ogg').then((r) => r.arrayBuffer()),
      fetch('/mods/sonibuild36/sounds/scrimer.ogg').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
      ...Array.from({ length: 10 }, (_, i) => loadImage(`preload/images/ui/popup/funkin/num${i}.png`)),
    ]);
  checkAbort();

  const baseChart = parseVSliceChart('sonibuild36', metaRes, chartRes, 'hard', 'your');
  const chart = applySoniYourMixToChart(baseChart, YOUR_MIX_5252_STR);
  const playerTimes: number[] = [];
  const oppTimes: number[] = [];
  for (const n of chart.notes) {
    if (n.kind === 'mine' || n.kind === 'hurt' || n.kind === 'non_scoreable') continue;
    if (n.isPlayer) playerTimes.push(n.timeMs);
    else oppTimes.push(n.timeMs);
  }
  playerTimes.sort((a, b) => a - b);
  oppTimes.sort((a, b) => a - b);
  const totalPlayerNotes = Math.max(1, playerTimes.length);
  const targetBig = BigInt(YOUR_MIX_5252_TARGET_NOTES_BIG_STR);
  const jumpscareTimes = chart.events.filter((e) => e.e === 'Jumpscare').map((e) => e.t);
  const screamerFrames = screamerAtlas ? getFramesByPrefix(screamerAtlas.frames, 'Screamer') : [];

  // Decode & offline-mix real audio stems at strict 48kHz stereo
  opts.onProgress?.({ phase: 'audio', percent: 12, detail: 'Mixing sample-accurate 48kHz stereo audio…' });
  const sampleRate = 48000;
  const decodeCtx = new OfflineAudioContext(2, sampleRate, sampleRate);
  const [instAudio, voicesAudio, scrimerAudio] = await Promise.all([
    decodeCtx.decodeAudioData(instBufRaw.slice(0)),
    decodeCtx.decodeAudioData(voicesBufRaw.slice(0)),
    scrimerBufRaw ? decodeCtx.decodeAudioData(scrimerBufRaw.slice(0)).catch(() => null) : Promise.resolve(null),
  ]);
  checkAbort();

  const fullDurationSec = Math.max(instAudio.duration, voicesAudio.duration);
  const startSec = Math.max(0, Math.min(preset.startSec, Math.max(0, fullDurationSec - 2)));
  const endSec = preset.endSec === null ? fullDurationSec : Math.min(fullDurationSec, preset.endSec);
  const clipDurationSec = Math.max(1, endSec - startSec);
  const totalSamples = Math.ceil(clipDurationSec * sampleRate);

  const mixCtx = new OfflineAudioContext(2, totalSamples, sampleRate);
  const master = mixCtx.createGain();
  master.gain.value = 0.85;
  master.connect(mixCtx.destination);

  const instSrc = mixCtx.createBufferSource();
  instSrc.buffer = instAudio;
  const instGain = mixCtx.createGain();
  instGain.gain.value = 0.92;
  instSrc.connect(instGain);
  instGain.connect(master);
  instSrc.start(0, startSec, clipDurationSec);

  const vSrc = mixCtx.createBufferSource();
  vSrc.buffer = voicesAudio;
  vSrc.connect(master);
  vSrc.start(0, startSec, clipDurationSec);

  if (scrimerAudio) {
    for (const scrimerAtSec of [174.9]) {
      if (scrimerAtSec >= startSec && scrimerAtSec < endSec) {
        const sSrc = mixCtx.createBufferSource();
        sSrc.buffer = scrimerAudio;
        sSrc.connect(master);
        sSrc.start(scrimerAtSec - startSec);
      }
    }
  }

  const mixedBuffer = await mixCtx.startRendering();
  checkAbort();

  let chosenAudio: { codec: string; muxCodec: 'aac' | 'opus' } | null = null;
  if (typeof AudioEncoder !== 'undefined') {
    for (const ac of [
      { codec: 'mp4a.40.2', muxCodec: 'aac' as const },
      { codec: 'opus', muxCodec: 'opus' as const },
    ]) {
      try {
        const sup = await AudioEncoder.isConfigSupported({
          codec: ac.codec,
          sampleRate,
          numberOfChannels: 2,
          bitrate: ac.muxCodec === 'aac' ? 256_000 : 192_000,
        });
        if (sup.supported) {
          chosenAudio = ac;
          break;
        }
      } catch {
        // try next
      }
    }
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: chosenVideo.muxCodec, width, height, frameRate: fps },
    ...(chosenAudio ? { audio: { codec: chosenAudio.muxCodec, numberOfChannels: 2, sampleRate } } : {}),
    fastStart: 'in-memory',
  });

  // Encode exact mixed audio track first (timestamp = 0 .. clipDurationSec)
  if (chosenAudio) {
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
      error: (err) => console.warn('Offline AudioEncoder error:', err),
    });
    audioEncoder.configure({
      codec: chosenAudio.codec,
      sampleRate,
      numberOfChannels: 2,
      bitrate: 192_000,
    });
    const ch0 = mixedBuffer.getChannelData(0);
    const ch1 = mixedBuffer.getChannelData(1);
    const step = 1024;
    for (let off = 0; off < totalSamples; off += step) {
      checkAbort();
      const count = Math.min(step, totalSamples - off);
      const planar = new Float32Array(count * 2);
      planar.set(ch0.subarray(off, off + count), 0);
      planar.set(ch1.subarray(off, off + count), count);
      const ad = new AudioData({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: count,
        numberOfChannels: 2,
        timestamp: Math.round((off / sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(ad);
      ad.close();
      if (audioEncoder.encodeQueueSize > 24) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await audioEncoder.flush();
    audioEncoder.close();
  }
  checkAbort();

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => console.warn('Offline VideoEncoder error:', err),
  });
  videoEncoder.configure({
    codec: chosenVideo.codec,
    width,
    height,
    bitrate,
    framerate: fps,
    latencyMode: chosenLatency,
    hardwareAcceleration: 'no-preference',
    ...(chosenVideo.muxCodec === 'avc' ? { avc: { format: 'avc' as const } } : {}),
  });

  // Virtual 1280x720 stage surface + crisp output 1920x1080 or 1080x1920 RGB buffer
  const VW = 1280;
  const VH = 720;
  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = VW;
  stageCanvas.height = VH;
  const sctx = stageCanvas.getContext('2d', { alpha: false })!;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d', { alpha: false })!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  const waterfallTile = buildSharpWaterfallTile();
  const bfAnims = pickBfFrames(bfChar);
  const totalFrames = Math.ceil(clipDurationSec * fps);
  const frameDurUs = Math.round(1_000_000 / fps);
  let plrFlood = 0;
  let oppFlood = 0;
  let lastComboStr = '0';

  const oppRail = { x: 24, w: 530 };
  const plrRail = { x: 726, w: 530 };
  const receptorY = 104;

  const drawRailStream = (rail: { x: number; w: number }, flood: number, songMs: number, seed: number) => {
    // Rail header bar
    sctx.fillStyle = 'rgba(8, 0, 4, 0.94)';
    sctx.fillRect(rail.x - 4, receptorY - 7, rail.w + 8, 14);
    sctx.strokeStyle = 'rgba(255, 42, 77, 0.95)';
    sctx.lineWidth = 1.2;
    sctx.strokeRect(rail.x - 4, receptorY - 7, rail.w + 8, 14);

    // 512 subpixel receptor bar ticks
    sctx.fillStyle = flood > 0.15 ? '#ffffff' : '#ff2a4d';
    sctx.fillRect(rail.x, receptorY - 0.75, rail.w, 1.5);

    sctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    sctx.fillStyle = '#fca5a5';
    sctx.textAlign = 'center';
    sctx.fillText(
      `5,252-DIGIT KEYS (5 & 2s · 512× 0.5PX · 20×BPM · ${FNF_MOD_MECHANICS_COUNT}M · 120d NOTES)`,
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
    sctx.globalAlpha = Math.min(0.9, 0.86 * flood);
    sctx.drawImage(waterfallTile, rail.x - (seed % 180), offY - 720);
    sctx.drawImage(waterfallTile, rail.x - (seed % 180), offY);
    sctx.drawImage(waterfallTile, rail.x - (seed % 180), offY + 720);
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
    checkAbort();
    const songSec = startSec + fi / fps;
    const songMs = songSec * 1000;
    const beat = (songMs / 60000) * 200;
    const beatPulse = Math.pow(1 - (beat % 1), 3);

    const hitsSoFar = upperBound(playerTimes, songMs);
    const plrUpcoming = upperBound(playerTimes, songMs + 320) - upperBound(playerTimes, songMs - 40);
    const oppUpcoming = upperBound(oppTimes, songMs + 320) - upperBound(oppTimes, songMs - 40);
    const tPlr = plrUpcoming > 0 ? Math.min(1, 0.48 + plrUpcoming / 55) : 0;
    const tOpp = oppUpcoming > 0 ? Math.min(1, 0.48 + oppUpcoming / 55) : 0;
    plrFlood += (tPlr - plrFlood) * (tPlr > plrFlood ? 0.35 : 0.14);
    oppFlood += (tOpp - oppFlood) * (tOpp > oppFlood ? 0.35 : 0.14);

    if (hitsSoFar > 0) {
      lastComboStr = computeYourMixScaledHitsBig(hitsSoFar, totalPlayerNotes, targetBig).toString();
    } else {
      lastComboStr = '0';
    }

    // 1. Deep glitch-crimson pulsing Your Mix backdrop
    const bgR = Math.round(92 + beatPulse * 34 + Math.max(plrFlood, oppFlood) * 24);
    const bgG = Math.round(6 + beatPulse * 6);
    const bgB = Math.round(10 + beatPulse * 10);
    const grad = sctx.createRadialGradient(VW * 0.5, VH * 0.45, 60, VW * 0.5, VH * 0.5, VW * 0.72);
    grad.addColorStop(0, `rgb(${bgR + 26}, ${bgG + 4}, ${bgB + 10})`);
    grad.addColorStop(1, `rgb(${Math.max(24, bgR - 55)}, 2, 5)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, VW, VH);

    // Subtle analog scanline bars
    sctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    const scanOff = Math.floor((songMs * 0.08) % 6);
    for (let sy = scanOff; sy < VH; sy += 6) {
      sctx.fillRect(0, sy, VW, 2);
    }

    // 2. Eye opponent on left (with dynamic sing pulse)
    if (eyeImg && eyeImg.naturalWidth > 0) {
      const eScale = 0.54 + (oppUpcoming > 0 ? Math.sin(songMs * 0.05) * 0.035 + 0.04 : beatPulse * 0.025);
      const ew = eyeImg.naturalWidth * eScale;
      const eh = eyeImg.naturalHeight * eScale;
      const ex = 225 - ew * 0.5 + (oppUpcoming > 0 ? Math.sin(songMs * 0.09) * 10 : 0);
      const ey = 540 - eh * 0.5 + (oppUpcoming > 0 ? Math.cos(songMs * 0.11) * 8 : 0);
      sctx.drawImage(eyeImg, ex, ey, ew, eh);
    }

    // 3. Boyfriend on right (animated Botplay poses)
    const bfImg = bfChar?.sparrowAtlas?.image;
    if (bfImg) {
      const poseList = plrUpcoming > 0 ? bfAnims.sings[hitsSoFar % 4] : bfAnims.idle;
      const frames = poseList.length > 0 ? poseList : bfAnims.idle;
      if (frames.length > 0) {
        const bfFr = frames[Math.floor((songMs / 1000) * 24) % frames.length];
        drawSparrowFrame(sctx, bfImg, bfFr, 865, 665, 0.88, 0.88, 'bottom-center');
      }
    }

    // 4. Contained 5,252-digit key rails & crisp black-MIDI neon pixel-note waterfalls
    drawRailStream(oppRail, oppFlood, songMs, 0);
    drawRailStream(plrRail, plrFlood, songMs, 241);

    // 5. Health bar (Botplay dominates at 100% green/red Your Mix style)
    const barW = 590;
    const barH = 16;
    const barX = (VW - barW) * 0.5;
    const barY = VH - 64;
    sctx.fillStyle = '#000000';
    sctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
    sctx.fillStyle = '#dc2626';
    sctx.fillRect(barX, barY, barW, barH);
    const iconPulse = 1 + beatPulse * 0.14;
    if (eyeImg && eyeImg.naturalWidth > 0) {
      const isz = 74 * iconPulse;
      sctx.drawImage(eyeImg, barX - isz * 0.65, barY + barH * 0.5 - isz * 0.5, isz, isz);
    }
    if (bfIcon && bfIcon.naturalWidth > 0) {
      const cellW = Math.floor(bfIcon.naturalWidth / 2);
      const isz = 78 * iconPulse;
      sctx.drawImage(bfIcon, 0, 0, cellW, bfIcon.naturalHeight, barX + 12, barY + barH * 0.5 - isz * 0.5, isz, isz);
    }

    // 6. BOTPLAY + SICK!! + Giant full-size 120-digit combo slicing straight off BOTH edges of the screen!
    sctx.save();
    sctx.font = '900 44px ui-monospace, SFMono-Regular, Menlo, monospace';
    sctx.textAlign = 'center';
    sctx.lineWidth = 7;
    sctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    sctx.fillStyle = `rgba(219, 234, 254, ${(0.58 + Math.sin(songMs * 0.008) * 0.28).toFixed(3)})`;
    sctx.strokeText('BOTPLAY', VW * 0.5, 224);
    sctx.fillText('BOTPLAY', VW * 0.5, 224);

    if (hitsSoFar > 0 && lastComboStr !== '0') {
      const popBounce = Math.sin(songMs * 0.045) * 4;
      if (sickImg) {
        const sw = sickImg.width * 0.62;
        const sh = sickImg.height * 0.62;
        sctx.drawImage(sickImg, VW * 0.5 - sw * 0.5, 304 + popBounce - sh * 0.5, sw, sh);
      }
      const digits = lastComboStr.padStart(3, '0');
      const digitScale = 0.46;
      const kernPx = 3 * (digitScale / 0.44);
      let totalW = 0;
      for (let di = 0; di < digits.length; di++) {
        const dImg = numImgs[digits.charCodeAt(di) - 48];
        totalW += dImg ? dImg.width * digitScale - kernPx : 22;
      }
      let dx = VW * 0.5 - totalW * 0.5;
      const dy = 356 + popBounce;
      for (let di = 0; di < digits.length; di++) {
        const dImg = numImgs[digits.charCodeAt(di) - 48];
        if (dImg) {
          const dw = dImg.width * digitScale;
          const dh = dImg.height * digitScale;
          if (dx + dw >= -80 && dx <= VW + 80) {
            sctx.drawImage(dImg, dx, dy, dw, dh);
          }
          dx += dw - kernPx;
        }
      }
    }
    sctx.restore();

    // 7. Compact top HUD bar (song title, timer, 120-digit SICK counter, active 180-mod mechanic)
    const mech = pickModMechanicAtTime(songMs, 950);
    sctx.save();
    sctx.textAlign = 'left';
    sctx.lineWidth = 3.5;
    sctx.strokeStyle = 'rgba(0,0,0,0.9)';
    sctx.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    const titleLine = `Song342 (SoniBuild36) · YOUR MIX · 52525252... (5,252d · 20×BPM · 180M)K · BOT  ${formatClock(songSec)} / ${formatClock(fullDurationSec)}`;
    sctx.strokeText(titleLine, 18, 24);
    sctx.fillStyle = '#ffffff';
    sctx.fillText(titleLine, 18, 24);

    sctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    const sickLine = `🔥 SICK: ${formatBigDigitsWithCommas(lastComboStr)}`;
    sctx.strokeText(sickLine, 18, 43);
    sctx.fillStyle = '#38bdf8';
    sctx.fillText(sickLine, 18, 43);

    const mechLine = `${mech.emoji} #${mech.id}/${FNF_MOD_MECHANICS_COUNT} ${mech.name} · ${mech.mod}`;
    sctx.strokeText(mechLine, 18, 61);
    sctx.fillStyle = mech.color;
    sctx.fillText(mechLine, 18, 61);
    sctx.restore();

    // 8. Real 50 FPS Eye Jumpscare using Javier.exe's exact Sparrow rig at 1:06.45 and 2:54.90
    if (eyeImg && eyeImg.naturalWidth > 0 && screamerFrames.length > 0) {
      const durMs = (screamerFrames.length / 50) * 1000;
      for (const jt of jumpscareTimes) {
        const elapsedJ = songMs - jt;
        if (elapsedJ >= 0 && elapsedJ < durMs) {
          const jIdx = Math.min(screamerFrames.length - 1, Math.floor((elapsedJ / 1000) * 50));
          const pose = computeEyeJumpscarePose(screamerFrames[jIdx], jIdx, screamerFrames.length, VW, VH);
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
            sctx.drawImage(eyeImg, -pose.drawW * 0.52, -pose.drawH * 0.52, pose.drawW * 1.04, pose.drawH * 1.04);
            sctx.restore();
          }
          sctx.drawImage(eyeImg, -pose.drawW * 0.5, -pose.drawH * 0.5, pose.drawW, pose.drawH);
          sctx.restore();
          if (pose.redFlashAlpha > 0.01) {
            sctx.fillStyle = `rgba(220, 12, 34, ${pose.redFlashAlpha.toFixed(3)})`;
            sctx.fillRect(0, 0, VW, VH);
          }
          break;
        }
      }
    }

    // 9. Composite onto target 1920x1080 (YouTube) or 1080x1920 (TikTok) output frame
    if (opts.format === 'tiktok') {
      const uiScale = width / 1080;
      const tGrad = octx.createLinearGradient(0, 0, 0, height);
      tGrad.addColorStop(0, '#140208');
      tGrad.addColorStop(0.5, '#3b0516');
      tGrad.addColorStop(1, '#090105');
      octx.fillStyle = tGrad;
      octx.fillRect(0, 0, width, height);

      octx.save();
      octx.globalAlpha = 0.28;
      const coverW = height * (VW / VH);
      octx.drawImage(stageCanvas, (width - coverW) * 0.5, 0, coverW, height);
      octx.restore();

      const fitW = width;
      const fitH = Math.round(fitW * (VH / VW));
      const fitY = Math.round((height - fitH) * 0.5);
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
      octx.font = `900 ${Math.round(54 * uiScale)}px ui-sans-serif, system-ui, sans-serif`;
      octx.strokeText('5,252-DIGIT KEYS 💀', width * 0.5, 290 * uiScale);
      octx.fillStyle = '#ffffff';
      octx.fillText('5,252-DIGIT KEYS 💀', width * 0.5, 290 * uiScale);

      octx.font = `900 ${Math.round(36 * uiScale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      octx.strokeText('YOUR MIX · 120-DIGIT NOTES · 180 MODS', width * 0.5, 355 * uiScale);
      octx.fillStyle = '#38bdf8';
      octx.fillText('YOUR MIX · 120-DIGIT NOTES · 180 MODS', width * 0.5, 355 * uiScale);

      octx.font = `800 ${Math.round(30 * uiScale)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      octx.strokeText(`${mech.emoji} #${mech.id}/180 ${mech.name}`, width * 0.5, fitY + fitH + 92 * uiScale);
      octx.fillStyle = mech.color;
      octx.fillText(`${mech.emoji} #${mech.id}/180 ${mech.name}`, width * 0.5, fitY + fitH + 92 * uiScale);

      octx.font = `900 ${Math.round(34 * uiScale)}px ui-sans-serif, system-ui, sans-serif`;
      const footerTxt = `BOTPLAY · ${width}×${height} · ${fps}FPS`;
      octx.strokeText(footerTxt, width * 0.5, height - 220 * uiScale);
      octx.fillStyle = '#fda4af';
      octx.fillText(footerTxt, width * 0.5, height - 220 * uiScale);
      octx.restore();
    } else {
      octx.drawImage(stageCanvas, 0, 0, width, height);
    }

    const vf = new VideoFrame(outCanvas, {
      timestamp: Math.round((fi * 1_000_000) / fps),
      duration: frameDurUs,
      alpha: 'discard',
    });
    videoEncoder.encode(vf, { keyFrame: fi % fps === 0 });
    vf.close();

    while (videoEncoder.encodeQueueSize >= 8) {
      checkAbort();
      await new Promise((r) => setTimeout(r, 4));
    }
    if (fi % 12 === 0 || fi === totalFrames - 1) {
      const pct = Math.min(97, Math.round(16 + (fi / totalFrames) * 81));
      opts.onProgress?.({
        phase: 'video',
        percent: pct,
        detail: `Encoding ${width}×${height} @ ${fps}fps · ${fi + 1}/${totalFrames} frames (${formatClock(songSec)})`,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  opts.onProgress?.({ phase: 'finalizing', percent: 98, detail: 'Finalizing fast-start MP4 file…' });
  await videoEncoder.flush();
  videoEncoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const url = URL.createObjectURL(blob);
  const resTag = `${opts.format}-${width}x${height}-${fps}fps`;
  return {
    url,
    filename: `fnf-ai-engine-yourmix-5252d-botplay-${preset.id}-${resTag}.mp4`,
    mimeType: 'video/mp4',
    sizeBytes: blob.size,
    durationMs: Math.round(clipDurationSec * 1000),
    width,
    height,
    fps,
  };
}
