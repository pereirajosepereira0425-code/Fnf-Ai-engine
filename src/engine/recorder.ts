import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { RhythmAudioEngine } from './audioEngine';

export interface RecordingResult {
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  durationMs: number;
  width?: number;
  height?: number;
  fps?: number;
}

export interface VideoCodecCandidate {
  codec: string;
  muxCodec: 'avc' | 'vp9' | 'av1';
}

export type RecordQualityPreset = 'max-12k-240' | '4k-120' | '4k-60' | '1080p-60';

export interface RecordingProfile {
  label: string;
  width: number;
  height: number;
  fps: number;
  bitrate: number;
  hardwareAcceleration: HardwareAcceleration;
}

export const RECORD_TARGET_WIDTH = 11520;
export const RECORD_TARGET_HEIGHT = 6480;
export const RECORD_TARGET_FPS = 240;
export const RECORD_VIDEO_BITRATE = 240_000_000;

/**
 * Descending encoder ladder starting from 12K 240fps down to the highest real specification
 * supported by the user's browser/GPU WebCodecs encoder (never fakes resolution or frame rate).
 * For live real-time recording (`requireHardwareAbove1080 = true`), tiers above 1080p60 require
 * hardware acceleration so CPU encoders stay buttery-smooth and synced instead of dropping frames.
 */
export function buildRecordingQualityLadder(
  preset: RecordQualityPreset = 'max-12k-240',
  isVertical = false,
  requireHardwareAbove1080 = false
): RecordingProfile[] {
  const hwUltra: HardwareAcceleration = requireHardwareAbove1080 ? 'prefer-hardware' : 'no-preference';
  const dim = (w: number, h: number) => (isVertical ? { width: h, height: w } : { width: w, height: h });

  const full: RecordingProfile[] = [
    { label: '12K 240fps', ...dim(11520, 6480), fps: 240, bitrate: 240_000_000, hardwareAcceleration: hwUltra },
    { label: '8K 240fps', ...dim(7680, 4320), fps: 240, bitrate: 160_000_000, hardwareAcceleration: hwUltra },
    { label: '8K 120fps', ...dim(7680, 4320), fps: 120, bitrate: 120_000_000, hardwareAcceleration: hwUltra },
    { label: '8K 60fps', ...dim(7680, 4320), fps: 60, bitrate: 85_000_000, hardwareAcceleration: hwUltra },
    { label: '4K 240fps', ...dim(3840, 2160), fps: 240, bitrate: 95_000_000, hardwareAcceleration: hwUltra },
    { label: '4K 120fps', ...dim(3840, 2160), fps: 120, bitrate: 70_000_000, hardwareAcceleration: hwUltra },
    { label: '4K 60fps', ...dim(3840, 2160), fps: 60, bitrate: 48_000_000, hardwareAcceleration: hwUltra },
    { label: '1440p 120fps', ...dim(2560, 1440), fps: 120, bitrate: 42_000_000, hardwareAcceleration: hwUltra },
    { label: '1440p 60fps', ...dim(2560, 1440), fps: 60, bitrate: 30_000_000, hardwareAcceleration: hwUltra },
    { label: '1080p 240fps', ...dim(1920, 1080), fps: 240, bitrate: 48_000_000, hardwareAcceleration: hwUltra },
    { label: '1080p 120fps', ...dim(1920, 1080), fps: 120, bitrate: 34_000_000, hardwareAcceleration: hwUltra },
    { label: '1080p 60fps', ...dim(1920, 1080), fps: 60, bitrate: 22_000_000, hardwareAcceleration: 'no-preference' },
    { label: '1080p 30fps', ...dim(1920, 1080), fps: 30, bitrate: 14_000_000, hardwareAcceleration: 'no-preference' },
    { label: '720p 60fps', ...dim(1280, 720), fps: 60, bitrate: 10_000_000, hardwareAcceleration: 'no-preference' },
    { label: '720p 30fps', ...dim(1280, 720), fps: 30, bitrate: 7_500_000, hardwareAcceleration: 'no-preference' },
  ];

  const startIdx =
    preset === '1080p-60'
      ? full.findIndex((p) => p.label === '1080p 60fps')
      : preset === '4k-60'
        ? full.findIndex((p) => p.label === '4K 60fps')
        : preset === '4k-120'
          ? full.findIndex((p) => p.label === '4K 120fps')
          : 0;
  return full.slice(Math.max(0, startIdx));
}

/**
 * Selects spec-compliant H.264 / VP9 / AV1 WebCodecs profiles for any target resolution & frame rate
 * from 720p30 up through 4K/8K/12K @ 240fps (strictly excluding broken Level 3.0 above 720x480).
 */
export function pickWebCodecsVideoCandidates(width: number, height: number, fps = 60): VideoCodecCandidate[] {
  const pixels = width * height;
  const isBeyond4k = pixels > 3840 * 2160;
  const is4k = pixels > 2560 * 1440 && !isBeyond4k;
  const isFullHd = pixels > 1280 * 720 && pixels <= 2560 * 1440;
  const isHdOrLarger = pixels > 720 * 480;
  const base: VideoCodecCandidate[] = [];

  if (isBeyond4k) {
    // 8K / 12K require AV1 Level 6.x–7.x, VP9 Level 6.x, or H.264 High Level 6.2
    base.push(
      { codec: 'av01.0.19M.08', muxCodec: 'av1' },
      { codec: 'av01.0.17M.08', muxCodec: 'av1' },
      { codec: 'vp09.00.62.08', muxCodec: 'vp9' },
      { codec: 'vp09.00.61.08', muxCodec: 'vp9' },
      { codec: 'avc1.64003E', muxCodec: 'avc' }, // H.264 High Level 6.2
      { codec: 'avc1.64003C', muxCodec: 'avc' }  // H.264 High Level 6.0
    );
  } else if (is4k) {
    if (fps > 60) {
      base.push(
        { codec: 'avc1.64003E', muxCodec: 'avc' }, // High L6.2 (4K120/240)
        { codec: 'av01.0.15M.08', muxCodec: 'av1' },
        { codec: 'vp09.00.60.08', muxCodec: 'vp9' }
      );
    }
    base.push(
      { codec: 'avc1.640034', muxCodec: 'avc' }, // High Profile Level 5.2 (4K60)
      { codec: 'avc1.4D0034', muxCodec: 'avc' }, // Main Profile Level 5.2
      { codec: 'avc1.640033', muxCodec: 'avc' }, // High Profile Level 5.1
      { codec: 'vp09.00.51.08', muxCodec: 'vp9' },
      { codec: 'av01.0.13M.08', muxCodec: 'av1' }
    );
  } else if (isFullHd) {
    if (fps > 60) {
      base.push(
        { codec: 'avc1.640034', muxCodec: 'avc' }, // High L5.2 (1080p240 / 1440p120)
        { codec: 'avc1.640032', muxCodec: 'avc' }  // High L5.0 (1080p120)
      );
    }
    base.push(
      { codec: 'avc1.64002A', muxCodec: 'avc' }, // High Profile Level 4.2 (YouTube/TikTok 1080p60)
      { codec: 'avc1.4D002A', muxCodec: 'avc' }, // Main Profile Level 4.2
      { codec: 'avc1.42002A', muxCodec: 'avc' }, // Constrained Baseline Level 4.2
      { codec: 'avc1.640028', muxCodec: 'avc' },
      { codec: 'avc1.4D0028', muxCodec: 'avc' },
      { codec: 'avc1.420028', muxCodec: 'avc' }
    );
  } else {
    base.push(
      { codec: 'avc1.420028', muxCodec: 'avc' },
      { codec: 'avc1.4D0028', muxCodec: 'avc' },
      { codec: 'avc1.640028', muxCodec: 'avc' },
      { codec: 'avc1.42001F', muxCodec: 'avc' }
    );
    if (!isHdOrLarger) {
      base.push({ codec: 'avc1.42E01E', muxCodec: 'avc' });
    }
  }

  base.push(
    { codec: 'vp09.00.41.08', muxCodec: 'vp9' },
    { codec: 'vp09.00.31.08', muxCodec: 'vp9' },
    { codec: 'av01.0.08M.08', muxCodec: 'av1' }
  );
  return base;
}

/**
 * Ensures every encoded WebCodecs VideoFrame timestamp moves strictly forward.
 */
export function computeMonotonicFrameTimestampUs(lastTsUs: number, elapsedActiveUs: number): number {
  const safeElapsed = Math.max(0, Math.round(elapsedActiveUs));
  if (lastTsUs < 0) return safeElapsed;
  return Math.max(lastTsUs + 1_000, safeElapsed);
}

/**
 * Broadcast-style Audio-Master-Clock video timestamping: locks every video frame directly
 * to the exact cumulative encoded audio sample clock plus bounded sub-chunk wall interpolation.
 * Guarantees 0ms initial offset shift and eliminates video-late drift permanently.
 */
export function computeAudioMasterVideoTimestampUs(
  lastVideoTsUs: number,
  audioClockUs: number,
  msSinceLastAudioChunk: number
): number {
  const interpUs = Math.round(Math.max(0, Math.min(100, msSinceLastAudioChunk)) * 1000);
  const targetUs = Math.max(0, Math.round(audioClockUs) + interpUs);
  return computeMonotonicFrameTimestampUs(lastVideoTsUs, targetUs);
}

/**
 * Kept for deterministic drift-snapping callers when aligning secondary timestamps.
 */
export function computeSyncedAudioTimestampUs(
  nextContiguousUs: number,
  elapsedActiveUs: number,
  maxDriftUs = 80_000
): number {
  const safeContiguous = Math.max(0, Math.round(nextContiguousUs));
  const safeElapsed = Math.max(0, Math.round(elapsedActiveUs));
  if (safeElapsed - safeContiguous > maxDriftUs) {
    return safeElapsed;
  }
  return safeContiguous;
}

const FALLBACK_MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.640034,mp4a.40.2',
  'video/mp4;codecs=avc1.64002A,mp4a.40.2',
  'video/mp4;codecs=avc1.4D002A,mp4a.40.2',
  'video/mp4;codecs=avc1.42002A,mp4a.40.2',
  'video/mp4;codecs=avc1.420028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4;codecs=vp9,opus',
  'video/mp4',
];

function pickFallbackMp4MimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return null;
  for (const m of FALLBACK_MP4_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return null;
}

function canAllocateCanvas(width: number, height: number): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    if (c.width !== width || c.height !== height) return false;
    const ctx = c.getContext('2d', { alpha: false });
    return Boolean(ctx);
  } catch {
    return false;
  }
}

export async function negotiateBestWebCodecsProfile(
  preset: RecordQualityPreset,
  isVertical: boolean,
  requireHardwareAbove1080: boolean
): Promise<{ profile: RecordingProfile; candidate: VideoCodecCandidate; latencyMode: LatencyMode } | null> {
  const ladder = buildRecordingQualityLadder(preset, isVertical, requireHardwareAbove1080);
  for (const profile of ladder) {
    // Avoid allocating massive 8K/12K backing stores unless the encoder first claims support
    const candidates = pickWebCodecsVideoCandidates(profile.width, profile.height, profile.fps);
    for (const candidate of candidates) {
      for (const latencyMode of ['realtime', 'quality'] as const) {
        try {
          const cfg: VideoEncoderConfig = {
            codec: candidate.codec,
            width: profile.width,
            height: profile.height,
            bitrate: profile.bitrate,
            framerate: profile.fps,
            latencyMode,
            hardwareAcceleration: profile.hardwareAcceleration,
            ...(candidate.muxCodec === 'avc' ? { avc: { format: 'avc' as const } } : {}),
          };
          const sup = await VideoEncoder.isConfigSupported(cfg);
          if (sup.supported && canAllocateCanvas(profile.width, profile.height)) {
            return { profile, candidate, latencyMode };
          }
        } catch {
          // try next config
        }
      }
    }
  }
  return null;
}

function rebaseAudioData(src: AudioData, timestampUs: number): AudioData | null {
  try {
    const format = src.format;
    if (!format) return null;
    const isPlanar = format.endsWith('-planar');
    const planes = isPlanar ? src.numberOfChannels : 1;
    let totalBytes = 0;
    const planeSizes: number[] = [];
    for (let p = 0; p < planes; p++) {
      const sz = src.allocationSize({ planeIndex: p });
      planeSizes.push(sz);
      totalBytes += sz;
    }
    const buffer = new Uint8Array(totalBytes);
    let offset = 0;
    for (let p = 0; p < planes; p++) {
      const view = buffer.subarray(offset, offset + planeSizes[p]);
      src.copyTo(view, { planeIndex: p });
      offset += planeSizes[p];
    }
    return new AudioData({
      format,
      sampleRate: src.sampleRate,
      numberOfFrames: src.numberOfFrames,
      numberOfChannels: src.numberOfChannels,
      timestamp: Math.max(0, Math.round(timestampUs)),
      data: buffer,
    });
  } catch {
    return null;
  }
}

export function formatRecDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function sanitizeRecordingFilename(title: string): string {
  const slug = (title || 'gameplay')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `fnf-ai-engine-${slug || 'gameplay'}.mp4`;
}

type WebCodecsSession = {
  muxer: Muxer<ArrayBufferTarget>;
  target: ArrayBufferTarget;
  videoEncoder: VideoEncoder;
  audioEncoder: AudioEncoder | null;
  audioReader: ReadableStreamDefaultReader<AudioData> | null;
  captureCanvas: HTMLCanvasElement;
  captureCtx: CanvasRenderingContext2D;
  sourceCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  fps: number;
  timerId: number;
  armTimeoutId: number;
  rafId: number;
  frameCount: number;
  encodedVideoChunks: number;
  lastEncodedTsUs: number;
  lastCapturePerfMs: number;
  // Audio-Master-Clock sync fields: both tracks lock to timestamp=0 when audio chunk #0 arrives
  syncArmed: boolean;
  audioMasterActive: boolean;
  totalAudioFrames: number;
  latestAudioClockUs: number;
  latestAudioPerfMs: number;
  stopping: boolean;
  audioFailed: boolean;
  captureFrame: (explicitTsUs?: number | null, forceKeyFrame?: boolean, allowEvenIfSoon?: boolean) => void;
};

/**
 * Audio-Master-Clock MP4-only gameplay recorder (auto-negotiates up to 12K 240fps on capable
 * hardware, smoothly settling at crisp 22 Mbps 1080p60 when software-encoded).
 * Locks both video frame #0 and audio chunk #0 strictly to timestamp = 0 and derives every
 * subsequent video frame timestamp straight from the encoded stereo audio sample counter so
 * video and audio stay tightly synchronized from start to finish.
 */
export class GameplayRecorder {
  private recorder: MediaRecorder | null = null;
  private fallbackCopyTimer = 0;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private webCodecs: WebCodecsSession | null = null;
  private webCodecsRequested = false;
  private webCodecsDisposed = false;
  private webCodecsInitPromise: Promise<void> | null = null;

  private startedAtMs = 0;
  private accumulatedMs = 0;
  private paused = false;
  private filename = 'fnf-ai-engine-gameplay.mp4';
  private lastUrl: string | null = null;
  private activeWidth = 1920;
  private activeHeight = 1080;
  private activeFps = 60;

  isRecording(): boolean {
    return (
      (this.recorder !== null && this.recorder.state !== 'inactive') ||
      this.webCodecsRequested ||
      this.webCodecs !== null
    );
  }

  isPaused(): boolean {
    return this.paused;
  }

  getElapsedMs(): number {
    if (!this.isRecording()) return 0;
    if (this.webCodecs && this.webCodecs.audioMasterActive) {
      const interpMs = this.paused
        ? 0
        : Math.max(0, Math.min(100, performance.now() - this.webCodecs.latestAudioPerfMs));
      return this.webCodecs.latestAudioClockUs / 1000 + interpMs;
    }
    if (this.paused) return this.accumulatedMs;
    return this.accumulatedMs + Math.max(0, performance.now() - this.startedAtMs);
  }

  getActiveQualityLabel(): string {
    return `${this.activeWidth}×${this.activeHeight} @ ${this.activeFps}fps`;
  }

  start(
    canvas: HTMLCanvasElement,
    audio: RhythmAudioEngine,
    titleLabel = 'gameplay',
    preset: RecordQualityPreset = 'max-12k-240'
  ): boolean {
    if (this.isRecording()) return true;

    this.filename = sanitizeRecordingFilename(titleLabel);
    this.accumulatedMs = 0;
    this.paused = false;
    this.startedAtMs = performance.now();
    this.webCodecsDisposed = false;

    if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
      this.webCodecsRequested = true;
      this.webCodecsInitPromise = this.initWebCodecsSession(canvas, audio, preset).catch((err) => {
        console.warn('WebCodecs MP4 init failed, trying MediaRecorder fallback:', err);
        this.webCodecsRequested = false;
        if (!this.webCodecsDisposed) {
          this.startMediaRecorderFallback(canvas, audio);
        }
      });
      return true;
    }

    return this.startMediaRecorderFallback(canvas, audio);
  }

  private startMediaRecorderFallback(canvas: HTMLCanvasElement, audio: RhythmAudioEngine): boolean {
    const fallbackMime = pickFallbackMp4MimeType();
    if (!fallbackMime || typeof canvas.captureStream !== 'function') return false;
    try {
      const width = 1920;
      const height = 1080;
      const fps = 60;
      this.activeWidth = width;
      this.activeHeight = height;
      this.activeFps = fps;
      const staging = document.createElement('canvas');
      staging.width = width;
      staging.height = height;
      const sctx = staging.getContext('2d', { alpha: false });
      if (!sctx) return false;
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';

      const copyFrame = () => {
        if (this.paused || canvas.width === 0 || canvas.height === 0) return;
        sctx.fillStyle = '#000000';
        sctx.fillRect(0, 0, width, height);
        sctx.drawImage(canvas, 0, 0, width, height);
      };
      copyFrame();
      this.fallbackCopyTimer = window.setInterval(copyFrame, Math.round(1000 / fps));

      const videoStream = staging.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      const audioStream = audio.getRecordingAudioStream();
      if (audioStream) {
        for (const t of audioStream.getAudioTracks()) {
          if (t.readyState === 'live') tracks.push(t);
        }
      }
      const combined = new MediaStream(tracks);
      const recorder = new MediaRecorder(combined, {
        mimeType: fallbackMime,
        videoBitsPerSecond: 22_000_000,
        audioBitsPerSecond: 256_000,
      });

      this.chunks = [];
      this.stream = combined;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };
      recorder.start(500);
      this.recorder = recorder;
      return true;
    } catch (err) {
      console.error('Fallback MP4 MediaRecorder failed:', err);
      this.cleanupFallback();
      return false;
    }
  }

  private async initWebCodecsSession(
    canvas: HTMLCanvasElement,
    audio: RhythmAudioEngine,
    preset: RecordQualityPreset
  ): Promise<void> {
    const negotiated = await negotiateBestWebCodecsProfile(preset, false, true);

    if (this.webCodecsDisposed) {
      this.webCodecsRequested = false;
      return;
    }
    if (!negotiated) {
      this.webCodecsRequested = false;
      this.startMediaRecorderFallback(canvas, audio);
      return;
    }

    const { profile, candidate: chosenVideo, latencyMode: chosenLatency } = negotiated;
    const { width, height, fps, bitrate } = profile;
    this.activeWidth = width;
    this.activeHeight = height;
    this.activeFps = fps;

    const captureCanvas = document.createElement('canvas');
    captureCanvas.width = width;
    captureCanvas.height = height;
    const captureCtx = captureCanvas.getContext('2d', { alpha: false });
    if (!captureCtx) {
      this.webCodecsRequested = false;
      return;
    }
    captureCtx.imageSmoothingEnabled = true;
    captureCtx.imageSmoothingQuality = 'high';

    const audioStream = audio.getRecordingAudioStream();
    const audioTrack = audioStream?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
    const trackSettings = audioTrack?.getSettings?.() ?? {};
    const sampleRate = trackSettings.sampleRate || audio.getSampleRate() || 48000;
    const numberOfChannels = trackSettings.channelCount || 2;
    let chosenAudio: { codec: string; muxCodec: 'aac' | 'opus' } | null = null;

    type TrackProcessorCtor = new (init: { track: MediaStreamTrack }) => {
      readable: ReadableStream<AudioData>;
    };
    const TrackProcessor = (
      globalThis as unknown as { MediaStreamTrackProcessor?: TrackProcessorCtor }
    ).MediaStreamTrackProcessor;

    if (audioTrack && typeof AudioEncoder !== 'undefined' && typeof TrackProcessor === 'function') {
      for (const ac of [
        { codec: 'mp4a.40.2', muxCodec: 'aac' as const },
        { codec: 'opus', muxCodec: 'opus' as const },
      ]) {
        try {
          const sup = await AudioEncoder.isConfigSupported({
            codec: ac.codec,
            sampleRate,
            numberOfChannels,
            bitrate: ac.muxCodec === 'aac' ? 256_000 : 192_000,
          });
          if (sup.supported) {
            chosenAudio = ac;
            break;
          }
        } catch {
          // try next codec
        }
      }
    }

    if (this.webCodecsDisposed) {
      this.webCodecsRequested = false;
      return;
    }

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: chosenVideo.muxCodec,
        width,
        height,
      },
      ...(chosenAudio
        ? {
            audio: {
              codec: chosenAudio.muxCodec,
              numberOfChannels,
              sampleRate: chosenAudio.muxCodec === 'opus' ? 48000 : sampleRate,
            },
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    const session: WebCodecsSession = {
      muxer,
      target,
      videoEncoder: null as unknown as VideoEncoder,
      audioEncoder: null,
      audioReader: null,
      captureCanvas,
      captureCtx,
      sourceCanvas: canvas,
      width,
      height,
      fps,
      timerId: 0,
      armTimeoutId: 0,
      rafId: 0,
      frameCount: 0,
      encodedVideoChunks: 0,
      lastEncodedTsUs: -1,
      lastCapturePerfMs: 0,
      syncArmed: false,
      audioMasterActive: false,
      totalAudioFrames: 0,
      latestAudioClockUs: 0,
      latestAudioPerfMs: performance.now(),
      stopping: false,
      audioFailed: false,
      captureFrame: () => {},
    };

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
          session.encodedVideoChunks++;
        } catch (err) {
          console.warn('MP4 muxer video chunk warning:', err);
        }
      },
      error: (err) => console.warn('VideoEncoder chunk error:', err),
    });

    videoEncoder.configure({
      codec: chosenVideo.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: chosenLatency,
      hardwareAcceleration: profile.hardwareAcceleration,
      ...(chosenVideo.muxCodec === 'avc' ? { avc: { format: 'avc' as const } } : {}),
    });
    session.videoEncoder = videoEncoder;

    const minFrameGapMs = 1000 / fps;
    const defaultDurationUs = Math.max(4_167, Math.round(1_000_000 / fps));

    session.captureFrame = (explicitTsUs = null, forceKeyFrame = false, allowEvenIfSoon = false) => {
      if (!session.syncArmed || this.paused) return;
      if (videoEncoder.state !== 'configured') return;
      if (!allowEvenIfSoon && videoEncoder.encodeQueueSize > 3) return;
      if (canvas.width === 0 || canvas.height === 0) return;

      const now = performance.now();
      if (!allowEvenIfSoon && session.frameCount > 0 && now - session.lastCapturePerfMs < minFrameGapMs * 0.78) {
        return;
      }
      session.lastCapturePerfMs = now;

      let tsUs: number;
      if (explicitTsUs !== null && explicitTsUs !== undefined) {
        tsUs = computeMonotonicFrameTimestampUs(session.lastEncodedTsUs, explicitTsUs);
      } else if (session.audioMasterActive) {
        // Lock video strictly to the encoded stereo audio sample counter + bounded sub-chunk interpolation
        tsUs = computeAudioMasterVideoTimestampUs(
          session.lastEncodedTsUs,
          session.latestAudioClockUs,
          now - session.latestAudioPerfMs
        );
      } else {
        const wallUs = (this.accumulatedMs + Math.max(0, now - this.startedAtMs)) * 1000;
        tsUs = computeMonotonicFrameTimestampUs(session.lastEncodedTsUs, wallUs);
      }
      session.lastEncodedTsUs = tsUs;

      captureCtx.fillStyle = '#000000';
      captureCtx.fillRect(0, 0, width, height);
      captureCtx.drawImage(canvas, 0, 0, width, height);

      let vf: VideoFrame | null = null;
      try {
        vf = new VideoFrame(captureCanvas, {
          timestamp: tsUs,
          duration: defaultDurationUs,
          alpha: 'discard',
        });
        const isKey = forceKeyFrame || session.frameCount === 0 || session.frameCount % fps === 0;
        videoEncoder.encode(vf, { keyFrame: isKey });
        session.frameCount++;
      } catch {
        // Ignore single frame skip if encoder momentarily busy
      } finally {
        vf?.close();
      }
    };

    const armWithWallClock = () => {
      if (session.syncArmed || session.stopping) return;
      session.syncArmed = true;
      session.audioMasterActive = false;
      this.accumulatedMs = 0;
      this.startedAtMs = performance.now();
      session.captureFrame(0, true, true);
    };

    if (chosenAudio && audioTrack && typeof TrackProcessor === 'function') {
      try {
        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => {
            if (session.audioFailed) return;
            try {
              muxer.addAudioChunk(chunk, meta);
            } catch (err) {
              session.audioFailed = true;
              console.warn('MP4 muxer audio chunk warning:', err);
            }
          },
          error: (err) => {
            session.audioFailed = true;
            console.warn('AudioEncoder chunk error:', err);
          },
        });
        audioEncoder.configure({
          codec: chosenAudio.codec,
          sampleRate,
          numberOfChannels,
          bitrate: chosenAudio.muxCodec === 'aac' ? 256_000 : 192_000,
        });
        session.audioEncoder = audioEncoder;

        // If audio stream stays silent/unstarted for 600ms, arm wall-clock recording immediately
        session.armTimeoutId = window.setTimeout(armWithWallClock, 600);

        const processor = new TrackProcessor({ track: audioTrack });
        const audioReader = processor.readable.getReader();
        session.audioReader = audioReader;

        (async () => {
          try {
            while (!session.stopping && !this.webCodecsDisposed) {
              const { value, done } = await audioReader.read();
              if (done || !value) break;
              try {
                if (
                  !this.paused &&
                  !session.audioFailed &&
                  audioEncoder.state === 'configured' &&
                  value.sampleRate === sampleRate &&
                  value.numberOfChannels === numberOfChannels
                ) {
                  const now = performance.now();
                  // On the very first audio packet, lock BOTH audio chunk #0 AND video frame #0 straight to timestamp = 0!
                  if (!session.syncArmed) {
                    window.clearTimeout(session.armTimeoutId);
                    session.syncArmed = true;
                    session.audioMasterActive = true;
                    session.totalAudioFrames = 0;
                    session.latestAudioClockUs = 0;
                    session.latestAudioPerfMs = now;
                    this.accumulatedMs = 0;
                    this.startedAtMs = now;
                    session.captureFrame(0, true, true);
                  } else if (!session.audioMasterActive) {
                    // Pad exact silent preroll from t=0 to current video clock so audio never shifts early
                    const wallUs = Math.max(
                      session.lastEncodedTsUs,
                      Math.round((this.accumulatedMs + Math.max(0, now - this.startedAtMs)) * 1000)
                    );
                    const padFramesTotal = Math.min(sampleRate * 5, Math.max(0, Math.round((wallUs / 1_000_000) * sampleRate)));
                    const stepFrames = Math.max(128, Math.round(sampleRate * 0.02));
                    let padded = 0;
                    while (padded < padFramesTotal && audioEncoder.state === 'configured' && !session.audioFailed) {
                      const n = Math.min(stepFrames, padFramesTotal - padded);
                      const silence = new Float32Array(n * numberOfChannels);
                      const silentData = new AudioData({
                        format: 'f32-planar',
                        sampleRate,
                        numberOfFrames: n,
                        numberOfChannels,
                        timestamp: Math.round((session.totalAudioFrames / sampleRate) * 1_000_000),
                        data: silence,
                      });
                      session.totalAudioFrames += n;
                      padded += n;
                      audioEncoder.encode(silentData);
                      silentData.close();
                    }
                    session.latestAudioClockUs = Math.round((session.totalAudioFrames / sampleRate) * 1_000_000);
                    session.audioMasterActive = true;
                    session.latestAudioPerfMs = now;
                  }

                  const chunkTsUs = Math.round((session.totalAudioFrames / sampleRate) * 1_000_000);
                  const rebased = rebaseAudioData(value, chunkTsUs);
                  if (rebased) {
                    session.totalAudioFrames += value.numberOfFrames;
                    session.latestAudioClockUs = Math.round((session.totalAudioFrames / sampleRate) * 1_000_000);
                    session.latestAudioPerfMs = now;
                    audioEncoder.encode(rebased);
                    rebased.close();
                  }
                }
              } finally {
                value.close();
              }
            }
          } catch {
            // Audio stream closed cleanly
          }
        })();
      } catch {
        session.audioEncoder = null;
        session.audioReader = null;
        armWithWallClock();
      }
    } else {
      armWithWallClock();
    }

    const onRaf = () => {
      if (session.stopping || this.webCodecsDisposed) return;
      session.captureFrame(null, false, false);
      session.rafId = window.requestAnimationFrame(onRaf);
    };
    session.rafId = window.requestAnimationFrame(onRaf);
    session.timerId = window.setInterval(() => {
      if (!session.stopping && !this.webCodecsDisposed) {
        session.captureFrame(null, false, false);
      }
    }, Math.max(4, Math.min(33, Math.round(minFrameGapMs))));

    this.webCodecs = session;
  }

  pause(): void {
    if (!this.isRecording() || this.paused) return;
    this.accumulatedMs += Math.max(0, performance.now() - this.startedAtMs);
    this.paused = true;
    if (this.recorder && this.recorder.state === 'recording') {
      try {
        this.recorder.pause();
      } catch {
        // ignore
      }
    }
  }

  resume(): void {
    if (!this.isRecording() || !this.paused) return;
    const now = performance.now();
    this.startedAtMs = now;
    if (this.webCodecs) {
      this.webCodecs.latestAudioPerfMs = now;
    }
    this.paused = false;
    if (this.recorder && this.recorder.state === 'paused') {
      try {
        this.recorder.resume();
      } catch {
        // ignore
      }
    }
  }

  async stop(): Promise<RecordingResult | null> {
    if (!this.isRecording()) return null;

    if (this.webCodecsInitPromise) {
      await this.webCodecsInitPromise;
      this.webCodecsInitPromise = null;
    }

    let totalMs = this.getElapsedMs();
    this.paused = false;
    let blob: Blob | null = null;

    if (this.webCodecs || this.webCodecsRequested) {
      const sess = this.webCodecs;
      this.webCodecsRequested = false;
      this.webCodecs = null;
      if (sess) {
        // Freeze audio clock first so the closing video frame ends at the EXACT same duration as audio
        sess.stopping = true;
        window.clearTimeout(sess.armTimeoutId);
        window.cancelAnimationFrame(sess.rafId);
        window.clearInterval(sess.timerId);

        if (sess.audioReader) {
          try {
            await sess.audioReader.cancel();
          } catch {
            // ignore
          }
        }
        if (!sess.syncArmed && sess.sourceCanvas.width > 0) {
          sess.syncArmed = true;
          sess.captureFrame(0, true, true);
        } else if (sess.sourceCanvas.width > 0) {
          const finalTsUs = sess.audioMasterActive ? sess.latestAudioClockUs : null;
          sess.captureFrame(finalTsUs, sess.frameCount === 0, true);
        }
        if (sess.audioMasterActive && sess.latestAudioClockUs > 0) {
          totalMs = Math.round(sess.latestAudioClockUs / 1000);
        }

        try {
          if (sess.videoEncoder.state === 'configured') {
            await sess.videoEncoder.flush();
          }
          if (sess.videoEncoder.state !== 'closed') {
            sess.videoEncoder.close();
          }
        } catch {
          // ignore
        }
        try {
          if (sess.audioEncoder && sess.audioEncoder.state === 'configured') {
            await sess.audioEncoder.flush();
          }
          if (sess.audioEncoder && sess.audioEncoder.state !== 'closed') {
            sess.audioEncoder.close();
          }
        } catch {
          // ignore
        }
        if (sess.encodedVideoChunks > 0) {
          try {
            sess.muxer.finalize();
            blob = new Blob([sess.target.buffer], { type: 'video/mp4' });
          } catch (err) {
            console.error('Failed to finalize MP4 muxer:', err);
          }
        }
      }
    } else if (this.recorder) {
      const rec = this.recorder;
      blob = await new Promise<Blob>((resolve) => {
        if (rec.state === 'inactive') {
          resolve(new Blob(this.chunks, { type: 'video/mp4' }));
          return;
        }
        rec.onstop = () => {
          resolve(new Blob(this.chunks, { type: 'video/mp4' }));
        };
        try {
          rec.requestData();
        } catch {
          // ignore
        }
        try {
          rec.stop();
        } catch {
          resolve(new Blob(this.chunks, { type: 'video/mp4' }));
        }
      });
      this.cleanupFallback();
    }

    if (this.lastUrl) {
      URL.revokeObjectURL(this.lastUrl);
      this.lastUrl = null;
    }

    if (!blob || blob.size === 0) return null;
    const url = URL.createObjectURL(blob);
    this.lastUrl = url;

    return {
      url,
      filename: this.filename,
      mimeType: 'video/mp4',
      sizeBytes: blob.size,
      durationMs: totalMs,
      width: this.activeWidth,
      height: this.activeHeight,
      fps: this.activeFps,
    };
  }

  private cleanupFallback(): void {
    if (this.fallbackCopyTimer) {
      window.clearInterval(this.fallbackCopyTimer);
      this.fallbackCopyTimer = 0;
    }
    this.recorder = null;
    this.chunks = [];
    if (!this.stream) return;
    for (const track of this.stream.getVideoTracks()) {
      try {
        track.stop();
      } catch {
        // ignore
      }
    }
    this.stream = null;
  }

  dispose(): void {
    this.webCodecsDisposed = true;
    this.webCodecsRequested = false;
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanupFallback();
    if (this.webCodecs) {
      this.webCodecs.stopping = true;
      window.clearTimeout(this.webCodecs.armTimeoutId);
      window.cancelAnimationFrame(this.webCodecs.rafId);
      window.clearInterval(this.webCodecs.timerId);
      try {
        if (this.webCodecs.videoEncoder.state !== 'closed') {
          this.webCodecs.videoEncoder.close();
        }
        if (this.webCodecs.audioEncoder && this.webCodecs.audioEncoder.state !== 'closed') {
          this.webCodecs.audioEncoder.close();
        }
      } catch {
        // ignore
      }
      this.webCodecs = null;
    }
    if (this.lastUrl) {
      URL.revokeObjectURL(this.lastUrl);
      this.lastUrl = null;
    }
  }
}

export function downloadRecordingUrl(url: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const safeName = filename.toLowerCase().endsWith('.mp4')
    ? filename
    : filename.replace(/\.[^.]+$/, '') + '.mp4';
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
  }, 250);
}
