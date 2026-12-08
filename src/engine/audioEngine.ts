import { computeEffectiveSongTimeMs } from './inputUtils';

export class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private instGain: GainNode | null = null;
  private bfVocalGain: GainNode | null = null;
  private oppVocalGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;

  private instBuffer: AudioBuffer | null = null;
  private bfBuffer: AudioBuffer | null = null;
  private oppBuffer: AudioBuffer | null = null;

  private instSource: AudioBufferSourceNode | null = null;
  private bfSource: AudioBufferSourceNode | null = null;
  private oppSource: AudioBufferSourceNode | null = null;

  private menuBuffer: AudioBuffer | null = null;
  private menuSource: AudioBufferSourceNode | null = null;
  private menuGain: GainNode | null = null;
  private menuMusicWanted = false;
  private menuLoadPromise: Promise<AudioBuffer | null> | null = null;

  private sfxCache = new Map<string, AudioBuffer>();

  private startAudioTime = 0;
  private pauseOffsetMs = 0;
  private playbackRate = 1.0;
  private playing = false;
  private muted = false;
  private volume = 0.75;
  private bfMutedUntil = 0;

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.instGain = this.ctx.createGain();
      this.instGain.gain.value = 0.92;
      this.instGain.connect(this.masterGain);

      this.bfVocalGain = this.ctx.createGain();
      this.bfVocalGain.gain.value = 1.0;
      this.bfVocalGain.connect(this.masterGain);

      this.oppVocalGain = this.ctx.createGain();
      this.oppVocalGain.gain.value = 1.0;
      this.oppVocalGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.masterGain);

      this.menuGain = this.ctx.createGain();
      this.menuGain.gain.value = 0.55;
      this.menuGain.connect(this.masterGain);

      try {
        if (typeof this.ctx.createMediaStreamDestination === 'function') {
          this.recordDest = this.ctx.createMediaStreamDestination();
          this.masterGain.connect(this.recordDest);
        }
      } catch {
        this.recordDest = null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getRecordingAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.recordDest?.stream ?? null;
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  setPlaybackRate(rate: number): void {
    const nextRate = Math.max(0.5, Math.min(2.0, rate));
    if (Math.abs(nextRate - this.playbackRate) < 0.001) return;

    if (this.playing && this.ctx) {
      // Snapshot current song position cleanly before updating playbackRate
      const currentMs = this.getCurrentTimeMs();
      this.playbackRate = nextRate;
      this.playSong(currentMs);
    } else {
      this.playbackRate = nextRate;
    }
  }

  getPlaybackRate(): number {
    return this.playbackRate;
  }

  async decodeFromUrl(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      return await ctx.decodeAudioData(buf);
    } catch {
      return null;
    }
  }

  async decodeFirstAvailableUrl(urls: string[]): Promise<AudioBuffer | null> {
    for (const url of urls) {
      if (!url) continue;
      const decoded = await this.decodeFromUrl(url);
      if (decoded) return decoded;
    }
    return null;
  }

  async preloadSfx(key: string, url: string): Promise<void> {
    if (this.sfxCache.has(key)) return;
    const decoded = await this.decodeFromUrl(url);
    if (decoded) {
      this.sfxCache.set(key, decoded);
    }
  }

  playSfx(key: string, volumeScale = 1): void {
    const ctx = this.ensureContext();
    const buf = this.sfxCache.get(key);
    if (!ctx || !buf || !this.sfxGain) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = volumeScale;
      src.connect(g);
      g.connect(this.sfxGain);
      src.start();
    } catch {
      // Ignore audio errors when context isn't unlocked yet
    }
  }

  /**
   * Plays Cruel Whispers Oblivion's iconic 3-beat rising metallic chime warning ("ting... ting... TING!")
   * cleanly scheduled on the WebAudio clock across beat 0, +1 beat, and +2 beats before impact at beat 3.
   */
  playVorexWarningChimes(beatMs = 315.79): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + 0.01;
    const beatSec = Math.max(0.14, Math.min(0.6, beatMs / 1000)) / Math.max(0.5, this.playbackRate || 1);
    // Rising D6 -> F6 -> A6 crystal metallic strike matching "ting... ting... TING!"
    const strikes: Array<{ at: number; f1: number; f2: number; gain: number; decay: number }> = [
      { at: 0, f1: 1174.66, f2: 2349.32, gain: 0.24, decay: 0.22 },
      { at: beatSec, f1: 1396.91, f2: 2793.83, gain: 0.30, decay: 0.24 },
      { at: beatSec * 2, f1: 1760.0, f2: 3520.0, gain: 0.46, decay: 0.44 },
    ];
    try {
      for (const s of strikes) {
        const t = now + s.at;
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const oscBell = ctx.createOscillator();
        const env = ctx.createGain();
        oscA.type = 'triangle';
        oscB.type = 'sine';
        oscBell.type = 'sine';
        oscA.frequency.setValueAtTime(s.f1, t);
        oscB.frequency.setValueAtTime(s.f2, t);
        oscBell.frequency.setValueAtTime(s.f2 * 1.498, t);

        const gB = ctx.createGain();
        gB.gain.setValueAtTime(0.62, t);
        const gBell = ctx.createGain();
        gBell.gain.setValueAtTime(0.28, t);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(s.gain, t + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0008, t + s.decay);

        oscA.connect(env);
        oscB.connect(gB);
        gB.connect(env);
        oscBell.connect(gBell);
        gBell.connect(env);
        env.connect(this.sfxGain);

        oscA.start(t);
        oscB.start(t);
        oscBell.start(t);
        const stopAt = t + s.decay + 0.03;
        oscA.stop(stopAt);
        oscB.stop(stopAt);
        oscBell.stop(stopAt);
      }
    } catch {
      // Ignore if AudioContext not active
    }
  }

  async startMenuMusic(url: string): Promise<void> {
    this.menuMusicWanted = true;
    const ctx = this.ensureContext();
    if (!ctx || !this.menuGain || this.menuSource || this.playing) return;

    if (!this.menuBuffer) {
      if (!this.menuLoadPromise) {
        this.menuLoadPromise = this.decodeFromUrl(url).finally(() => {
          this.menuLoadPromise = null;
        });
      }
      const loaded = await this.menuLoadPromise;
      if (loaded) this.menuBuffer = loaded;
    }

    // Re-check after async decode so menu music NEVER starts if user already launched a song
    if (!this.menuMusicWanted || !this.menuBuffer || this.menuSource || this.playing || !this.ctx || !this.menuGain) {
      return;
    }

    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.menuBuffer;
      src.loop = true;
      src.connect(this.menuGain);
      src.start();
      this.menuSource = src;
    } catch {
      // Autoplay may require gesture
    }
  }

  stopMenuMusic(): void {
    this.menuMusicWanted = false;
    if (this.menuSource) {
      try {
        this.menuSource.stop();
        this.menuSource.disconnect();
      } catch {
        // ignore
      }
      this.menuSource = null;
    }
  }

  isMenuMusicActive(): boolean {
    return this.menuMusicWanted || this.menuSource !== null;
  }

  setSongBuffers(inst: AudioBuffer | null, bf: AudioBuffer | null, opp: AudioBuffer | null): void {
    this.stopMenuMusic();
    this.stopSong();
    this.instBuffer = inst;
    this.bfBuffer = bf;
    this.oppBuffer = opp;
    this.pauseOffsetMs = 0;
  }

  getSongDurationMs(): number {
    const dur = Math.max(
      this.instBuffer?.duration || 0,
      this.bfBuffer?.duration || 0,
      this.oppBuffer?.duration || 0
    );
    return dur * 1000;
  }

  playSong(offsetMs = 0): void {
    this.stopMenuMusic();
    const ctx = this.ensureContext();
    this.stopSourcesOnly();
    this.pauseOffsetMs = Math.max(0, offsetMs);
    this.playing = true;

    if (!ctx) return;
    const startWhen = ctx.currentTime + 0.015;
    this.startAudioTime = startWhen;
    const offsetSec = this.pauseOffsetMs / 1000;
    const rate = this.playbackRate;

    if (this.bfVocalGain) {
      this.bfVocalGain.gain.setValueAtTime(1, ctx.currentTime);
    }

    if (this.instBuffer && this.instGain && offsetSec < this.instBuffer.duration) {
      const s = ctx.createBufferSource();
      s.buffer = this.instBuffer;
      s.playbackRate.value = rate;
      s.connect(this.instGain);
      s.start(startWhen, offsetSec);
      this.instSource = s;
    }
    if (this.bfBuffer && this.bfVocalGain && offsetSec < this.bfBuffer.duration) {
      const s = ctx.createBufferSource();
      s.buffer = this.bfBuffer;
      s.playbackRate.value = rate;
      s.connect(this.bfVocalGain);
      s.start(startWhen, offsetSec);
      this.bfSource = s;
    }
    if (this.oppBuffer && this.oppVocalGain && offsetSec < this.oppBuffer.duration) {
      const s = ctx.createBufferSource();
      s.buffer = this.oppBuffer;
      s.playbackRate.value = rate;
      s.connect(this.oppVocalGain);
      s.start(startWhen, offsetSec);
      this.oppSource = s;
    }
  }

  hasPlaybackStarted(): boolean {
    if (!this.playing || !this.ctx) return false;
    return this.ctx.currentTime >= this.startAudioTime;
  }

  pauseSong(): void {
    if (!this.playing) return;
    this.pauseOffsetMs = this.getCurrentTimeMs();
    this.stopSourcesOnly();
    this.playing = false;
  }

  resumeSong(): void {
    if (this.playing) return;
    this.playSong(this.pauseOffsetMs);
  }

  stopSong(): void {
    this.stopSourcesOnly();
    this.playing = false;
    this.pauseOffsetMs = 0;
  }

  private stopSourcesOnly(): void {
    for (const src of [this.instSource, this.bfSource, this.oppSource]) {
      if (src) {
        try {
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
      }
    }
    this.instSource = null;
    this.bfSource = null;
    this.oppSource = null;
  }

  getCurrentTimeMs(): number {
    if (!this.playing || !this.ctx) {
      return this.pauseOffsetMs;
    }
    const ctxAny = this.ctx as AudioContext & { baseLatency?: number; outputLatency?: number };
    const hwLatencySec = (ctxAny.baseLatency || 0) + (ctxAny.outputLatency || 0);
    return computeEffectiveSongTimeMs(
      this.pauseOffsetMs,
      this.ctx.currentTime,
      this.startAudioTime,
      this.playbackRate,
      hwLatencySec
    );
  }

  duckPlayerVocals(durationMs = 450): void {
    const ctx = this.ctx;
    if (!ctx || !this.bfVocalGain) return;
    const now = ctx.currentTime;
    this.bfMutedUntil = now + durationMs / 1000;
    this.bfVocalGain.gain.cancelScheduledValues(now);
    this.bfVocalGain.gain.setValueAtTime(0.05, now);
    this.bfVocalGain.gain.setValueAtTime(1.0, this.bfMutedUntil);
  }

  restorePlayerVocals(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bfVocalGain) return;
    if (ctx.currentTime < this.bfMutedUntil) {
      this.bfVocalGain.gain.cancelScheduledValues(ctx.currentTime);
      this.bfVocalGain.gain.setValueAtTime(1.0, ctx.currentTime);
      this.bfMutedUntil = 0;
    }
  }

  dispose(): void {
    this.stopSong();
    this.stopMenuMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
