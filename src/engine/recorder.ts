import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { RhythmAudioEngine } from './audioEngine';

export interface RecordingResult {
  url: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  durationMs: number;
}

const MP4_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4;codecs=vp9,opus',
  'video/mp4',
];

function pickNativeMp4MimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof MediaRecorder.isTypeSupported !== 'function') return null;
  for (const m of MP4_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return null;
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
  timerId: number;
  audioReader: ReadableStreamDefaultReader<AudioData> | null;
  frameCount: number;
  stopping: boolean;
  startPerfMs: number;
  activeUs: number;
  lastTickMs: number;
  audioStream: MediaStream | null;
};

/**
 * Hardware-accelerated zero-lag MP4-only gameplay recorder.
 * Prefers native MediaRecorder video/mp4 when supported; otherwise encodes real H.264/VP9 + AAC/Opus
 * MP4 files in-browser via WebCodecs + mp4-muxer. Survives full Week song transitions seamlessly.
 */
export class GameplayRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private webCodecs: WebCodecsSession | null = null;
  private webCodecsActive = false;
  private webCodecsInitPromise: Promise<void> | null = null;
  private pendingCanvas: HTMLCanvasElement | null = null;
  private pendingAudio: RhythmAudioEngine | null = null;

  private startedAtMs = 0;
  private accumulatedMs = 0;
  private paused = false;
  private filename = 'fnf-ai-engine-gameplay.mp4';
  private mimeType = 'video/mp4';
  private lastUrl: string | null = null;

  isRecording(): boolean {
    return (
      (this.recorder !== null && this.recorder.state !== 'inactive') ||
      this.webCodecsActive ||
      this.webCodecs !== null
    );
  }

  isPaused(): boolean {
    return this.paused;
  }

  getElapsedMs(): number {
    if (!this.isRecording()) return 0;
    if (this.paused) return this.accumulatedMs;
    return this.accumulatedMs + Math.max(0, performance.now() - this.startedAtMs);
  }

  start(canvas: HTMLCanvasElement, audio: RhythmAudioEngine, titleLabel = 'gameplay'): boolean {
    if (this.isRecording()) return true;

    this.filename = sanitizeRecordingFilename(titleLabel);
    this.mimeType = 'video/mp4';
    this.accumulatedMs = 0;
    this.paused = false;
    this.startedAtMs = performance.now();

    const nativeMp4 = pickNativeMp4MimeType();
    if (nativeMp4 && typeof canvas.captureStream === 'function') {
      try {
        const videoStream = canvas.captureStream(60);
        const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
        const audioStream = audio.getRecordingAudioStream();
        if (audioStream) {
          for (const t of audioStream.getAudioTracks()) {
            tracks.push(t);
          }
        }
        const combined = new MediaStream(tracks);
        const recorder = new MediaRecorder(combined, {
          mimeType: nativeMp4,
          videoBitsPerSecond: 6_500_000,
          audioBitsPerSecond: 192_000,
        });

        this.chunks = [];
        this.stream = combined;
        this.mimeType = nativeMp4;
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            this.chunks.push(ev.data);
          }
        };
        recorder.start(1000);
        this.recorder = recorder;
        return true;
      } catch (err) {
        console.warn('Native MP4 MediaRecorder unavailable, falling back to WebCodecs MP4 muxer:', err);
        this.cleanupStream();
        this.recorder = null;
      }
    }

    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return false;
    }

    this.webCodecsActive = true;
    this.pendingCanvas = canvas;
    this.pendingAudio = audio;
    this.webCodecsInitPromise = this.initWebCodecsSession(canvas, audio).catch((err) => {
      console.error('WebCodecs MP4 initialization failed:', err);
      this.webCodecsActive = false;
    });
    return true;
  }

  private async initWebCodecsSession(canvas: HTMLCanvasElement, audio: RhythmAudioEngine): Promise<void> {
    const width = Math.max(2, canvas.width & ~1);
    const height = Math.max(2, canvas.height & ~1);

    const videoCandidates: Array<{ codec: string; muxCodec: 'avc' | 'vp9' | 'av1' }> = [
      { codec: 'avc1.420028', muxCodec: 'avc' },
      { codec: 'avc1.42E01E', muxCodec: 'avc' },
      { codec: 'vp09.00.10.08', muxCodec: 'vp9' },
      { codec: 'av01.0.04M.08', muxCodec: 'av1' },
    ];

    let chosenVideo: { codec: string; muxCodec: 'avc' | 'vp9' | 'av1' } | null = null;
    for (const c of videoCandidates) {
      try {
        const sup = await VideoEncoder.isConfigSupported({
          codec: c.codec,
          width,
          height,
          bitrate: 5_000_000,
          framerate: 60,
        });
        if (sup.supported) {
          chosenVideo = c;
          break;
        }
      } catch {
        // try next
      }
    }

    if (!chosenVideo || !this.webCodecsActive) {
      this.webCodecsActive = false;
      return;
    }

    const audioStream = audio.getRecordingAudioStream();
    const audioTrack = audioStream?.getAudioTracks()[0] ?? null;
    const sampleRate = 48000;
    const numberOfChannels = 2;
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
            bitrate: 128_000,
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

    if (!this.webCodecsActive) return;

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: chosenVideo.muxCodec,
        width,
        height,
        frameRate: 30,
      },
      ...(chosenAudio
        ? {
            audio: {
              codec: chosenAudio.muxCodec,
              numberOfChannels,
              sampleRate,
            },
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => console.warn('VideoEncoder chunk error:', err),
    });
    videoEncoder.configure({
      codec: chosenVideo.codec,
      width,
      height,
      bitrate: 5_000_000,
      framerate: 30,
      latencyMode: 'realtime',
    });

    let audioEncoder: AudioEncoder | null = null;
    let audioReader: ReadableStreamDefaultReader<AudioData> | null = null;

    if (chosenAudio && audioTrack && typeof TrackProcessor === 'function') {
      try {
        audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => console.warn('AudioEncoder chunk error:', err),
        });
        audioEncoder.configure({
          codec: chosenAudio.codec,
          sampleRate,
          numberOfChannels,
          bitrate: 128_000,
        });

        const processor = new TrackProcessor({ track: audioTrack });
        audioReader = processor.readable.getReader();
        (async () => {
          try {
            while (audioReader && this.webCodecsActive) {
              const { value, done } = await audioReader.read();
              if (done || !value) break;
              if (!this.paused && audioEncoder && audioEncoder.state === 'configured') {
                audioEncoder.encode(value);
              }
              value.close();
            }
          } catch {
            // Audio stream closed cleanly
          }
        })();
      } catch {
        audioEncoder = null;
        audioReader = null;
      }
    }

    const session: WebCodecsSession = {
      muxer,
      target,
      videoEncoder,
      audioEncoder,
      audioReader,
      timerId: 0,
      frameCount: 0,
      stopping: false,
      startPerfMs: performance.now(),
      activeUs: 0,
      lastTickMs: performance.now(),
      audioStream,
    };

    // Capture smooth 30fps frames without blocking the 120 FPS gameplay loop
    const intervalMs = Math.round(1000 / 30);
    session.timerId = window.setInterval(() => {
      if (session.stopping || this.paused) {
        session.lastTickMs = performance.now();
        return;
      }
      if (videoEncoder.state !== 'configured' || videoEncoder.encodeQueueSize > 8) return;
      const now = performance.now();
      const deltaUs = Math.max(10_000, Math.round((now - session.lastTickMs) * 1000));
      session.lastTickMs = now;
      const tsUs = session.activeUs;
      session.activeUs += deltaUs;
      try {
        const vf = new VideoFrame(canvas, { timestamp: tsUs });
        videoEncoder.encode(vf, { keyFrame: session.frameCount % 60 === 0 });
        vf.close();
        session.frameCount++;
      } catch {
        // Ignore single frame skip if canvas busy
      }
    }, intervalMs);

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
    this.startedAtMs = performance.now();
    this.paused = false;
    if (this.webCodecs) {
      this.webCodecs.lastTickMs = performance.now();
    }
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

    const totalMs = this.getElapsedMs();
    this.paused = false;

    let blob: Blob | null = null;

    if (this.recorder) {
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
          rec.stop();
        } catch {
          resolve(new Blob(this.chunks, { type: 'video/mp4' }));
        }
      });
      this.recorder = null;
      this.cleanupStream();
      this.chunks = [];
    } else if (this.webCodecsActive) {
      if (this.webCodecsInitPromise) {
        await this.webCodecsInitPromise;
        this.webCodecsInitPromise = null;
      }
      const sess = this.webCodecs;
      this.webCodecsActive = false;
      this.webCodecs = null;
      if (sess) {
        sess.stopping = true;
        window.clearInterval(sess.timerId);
        // Ensure at least one final frame was captured if stopped super quickly
        if (sess.frameCount === 0 && this.pendingCanvas && sess.videoEncoder.state === 'configured') {
          try {
            const vf = new VideoFrame(this.pendingCanvas, { timestamp: 0 });
            sess.videoEncoder.encode(vf, { keyFrame: true });
            vf.close();
          } catch {
            // ignore
          }
        }
        if (sess.audioReader) {
          try {
            await sess.audioReader.cancel();
          } catch {
            // ignore
          }
        }
        try {
          if (sess.videoEncoder.state === 'configured') await sess.videoEncoder.flush();
          sess.videoEncoder.close();
        } catch {
          // ignore
        }
        try {
          if (sess.audioEncoder && sess.audioEncoder.state === 'configured') await sess.audioEncoder.flush();
          sess.audioEncoder?.close();
        } catch {
          // ignore
        }
        try {
          sess.muxer.finalize();
          blob = new Blob([sess.target.buffer], { type: 'video/mp4' });
        } catch (err) {
          console.error('Failed to finalize MP4 muxer:', err);
        }
      }
      this.pendingCanvas = null;
      this.pendingAudio = null;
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
    };
  }

  private cleanupStream(): void {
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
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop();
      } catch {
        // ignore
      }
    }
    this.recorder = null;
    this.cleanupStream();
    if (this.webCodecs) {
      this.webCodecs.stopping = true;
      window.clearInterval(this.webCodecs.timerId);
      try {
        this.webCodecs.videoEncoder.close();
        this.webCodecs.audioEncoder?.close();
      } catch {
        // ignore
      }
      this.webCodecs = null;
    }
    this.webCodecsActive = false;
    this.pendingCanvas = null;
    this.pendingAudio = null;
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
