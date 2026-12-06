/**
 * Funny synthesized Web Audio API sound effects engine.
 * Features 4 randomized comedy crash combos (bonk + rubber chicken, spring-boing + dizzy birds,
 * frying-pan CLANG + sad dog whimper, coconut double-bonk + slide whistle + tuba).
 */

const CRASH_AUDIO_PATH = '/assets/aistudio/Audio_26-12-06_12-05-42_b65fad66.mp3';
const MENU_MUSIC_PATH = '/assets/aistudio/Audio_26-12-06_11-49-06_b33a7dc7.mp3';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;
  private flapCount: number = 0;
  private lastCrashVariant: number = -1;
  private boomCurve: Float32Array<ArrayBuffer> | null = null;
  private boomTailBuffer: AudioBuffer | null = null;

  // Custom uploaded audio assets
  private crashBuffer: AudioBuffer | null = null;
  private crashArrayBufferPromise: Promise<ArrayBuffer | null> | null = null;
  private crashDecodeStarted: boolean = false;
  private activeCrashSource: AudioBufferSourceNode | null = null;
  private crashFallbackAudio: HTMLAudioElement | null = null;

  private menuMusicAudio: HTMLAudioElement | null = null;
  private menuMusicActive: boolean = false;
  private pageHidden: boolean = false;

  constructor() {
    try {
      const saved = localStorage.getItem('flappy_corgi_muted');
      if (saved === 'true') {
        this.muted = true;
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }

    if (typeof window !== 'undefined') {
      // Start fetching the crash audio bytes immediately so playback has zero delay
      this.crashArrayBufferPromise = fetch(CRASH_AUDIO_PATH)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .catch(() => null);

      this.crashFallbackAudio = new Audio(CRASH_AUDIO_PATH);
      this.crashFallbackAudio.preload = 'auto';
      this.crashFallbackAudio.volume = 1.0;
      this.crashFallbackAudio.setAttribute('playsinline', 'true');

      this.menuMusicAudio = new Audio(MENU_MUSIC_PATH);
      this.menuMusicAudio.preload = 'auto';
      this.menuMusicAudio.loop = true;
      this.menuMusicAudio.volume = 0.65;
      this.menuMusicAudio.setAttribute('playsinline', 'true');
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('flappy_corgi_muted', String(muted));
    } catch {
      // Ignore storage failures
    }
    if (muted) {
      this.stopCrashAudio();
      if (this.menuMusicAudio && !this.menuMusicAudio.paused) {
        this.menuMusicAudio.pause();
      }
    } else if (this.menuMusicActive) {
      this.tryPlayMenuMusic();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playClick();
    }
    return this.muted;
  }

  public unlock(): void {
    const ctx = this.getContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      this.warmVineBoomBuffers(ctx);
      this.ensureCrashBufferDecoded(ctx);
    }
    if (this.menuMusicActive && !this.muted) {
      this.tryPlayMenuMusic();
    }
  }

  /** Cross-browser decodeAudioData supporting both Promise (modern) and callback (older Safari) */
  private decodeAudioCompat(ctx: AudioContext, raw: ArrayBuffer): Promise<AudioBuffer> {
    return new Promise((resolve, reject) => {
      try {
        const maybePromise = ctx.decodeAudioData(
          raw,
          (decoded) => resolve(decoded),
          (err) => reject(err)
        );
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then(resolve).catch(reject);
        }
      } catch (err) {
        reject(err);
      }
    });
  }

  private ensureCrashBufferDecoded(ctx: AudioContext): void {
    if (this.crashBuffer || this.crashDecodeStarted || !this.crashArrayBufferPromise) return;
    this.crashDecodeStarted = true;
    this.crashArrayBufferPromise
      .then((ab) => {
        if (!ab) {
          this.crashDecodeStarted = false;
          return null;
        }
        return this.decodeAudioCompat(ctx, ab.slice(0));
      })
      .then((decoded) => {
        if (decoded) {
          this.crashBuffer = decoded;
        }
      })
      .catch(() => {
        this.crashDecodeStarted = false;
      });
  }

  /** Pause/resume background music cleanly when the browser tab or mobile app goes to background */
  public setPageHidden(hidden: boolean): void {
    this.pageHidden = hidden;
    const audio = this.menuMusicAudio;
    if (!audio) return;
    if (hidden) {
      if (!audio.paused) {
        audio.pause();
      }
    } else if (this.menuMusicActive && !this.muted) {
      this.tryPlayMenuMusic();
    }
  }

  /** Enable or disable looping main menu background music */
  public setMenuMusicActive(active: boolean): void {
    this.menuMusicActive = active;
    const audio = this.menuMusicAudio;
    if (!audio) return;

    if (active && !this.muted && !this.pageHidden) {
      this.tryPlayMenuMusic();
    } else {
      if (!audio.paused) {
        audio.pause();
      }
      if (!active) {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
      }
    }
  }

  private tryPlayMenuMusic(): void {
    const audio = this.menuMusicAudio;
    if (!audio || this.muted || !this.menuMusicActive || this.pageHidden) return;
    if (!audio.paused) return;
    audio.volume = 0.65;
    audio.play().catch(() => {
      // Autoplay blocked until first user gesture; unlock() will retry
    });
  }

  /** Stop any currently playing crash audio (called on restart or mute) */
  public stopCrashAudio(): void {
    if (this.activeCrashSource) {
      try {
        this.activeCrashSource.stop();
      } catch {
        // Ignore if already stopped
      }
      this.activeCrashSource.disconnect();
      this.activeCrashSource = null;
    }
    if (this.crashFallbackAudio && !this.crashFallbackAudio.paused) {
      this.crashFallbackAudio.pause();
      try {
        this.crashFallbackAudio.currentTime = 0;
      } catch {
        // Ignore
      }
    }
  }

  /**
   * Play the user's custom crash sound at LOUD boosted volume (via Web Audio Gain + Compressor)
   * with instant zero-latency playback and HTMLAudio fallback.
   */
  public playCustomCrash(): void {
    if (this.muted) return;
    this.stopCrashAudio();

    const ctx = this.getContext();
    if (ctx && this.crashBuffer) {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = this.crashBuffer;

      // Boost volume well above standard 1.0 using a limiter so it is LOUD without harsh clipping
      const boost = ctx.createGain();
      boost.gain.setValueAtTime(2.35, now);

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-3, now);
      limiter.knee.setValueAtTime(6, now);
      limiter.ratio.setValueAtTime(12, now);
      limiter.attack.setValueAtTime(0.001, now);
      limiter.release.setValueAtTime(0.12, now);

      source.connect(boost);
      boost.connect(limiter);
      limiter.connect(ctx.destination);

      source.onended = () => {
        if (this.activeCrashSource === source) {
          this.activeCrashSource = null;
        }
      };

      this.activeCrashSource = source;
      source.start(now);
      return;
    }

    // Kick off decoding for next time while playing the preloaded HTMLAudio fallback right away
    if (ctx) {
      this.ensureCrashBufferDecoded(ctx);
    }

    if (this.crashFallbackAudio) {
      this.crashFallbackAudio.volume = 1.0;
      try {
        this.crashFallbackAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.crashFallbackAudio.play().catch(() => {
        // Final fallback if audio element cannot play
        this.playVineBoom();
      });
    } else {
      this.playVineBoom();
    }
  }

  /** Pre-build Vine Boom saturation curve and dark reverb tail so collision plays with zero delay */
  private warmVineBoomBuffers(ctx: AudioContext): void {
    if (!this.boomCurve) {
      const samples = 1024;
      const curve = new Float32Array(new ArrayBuffer(samples * 4));
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        // Warm punchy soft-clipping overdrive
        curve[i] = Math.tanh(x * 3.6);
      }
      this.boomCurve = curve;
    }

    if (!this.boomTailBuffer || this.boomTailBuffer.sampleRate !== ctx.sampleRate) {
      const dur = 1.25;
      const len = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.4);
      }
      this.boomTailBuffer = buffer;
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number
  ): void {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(startTime);
  }

  /** Bouncy cartoon squeaky-toy "boing / yip!" flap with slight pitch variety */
  public playFlap(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.flapCount += 1;
    const pitchJitter = 1 + (Math.random() - 0.5) * 0.14;
    const isSqueak = this.flapCount % 5 === 0;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isSqueak ? 'sine' : 'triangle';

    const startFreq = (isSqueak ? 460 : 280) * pitchJitter;
    const peakFreq = (isSqueak ? 940 : 600) * pitchJitter;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.88, now + 0.135);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSqueak ? 0.16 : 0.18, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    // Every 5th flap adds a playful rubber-ducky harmonic chirp
    if (isSqueak) {
      const chirp = ctx.createOscillator();
      const cGain = ctx.createGain();
      chirp.type = 'triangle';
      chirp.frequency.setValueAtTime(980 * pitchJitter, now + 0.018);
      chirp.frequency.exponentialRampToValueAtTime(1520 * pitchJitter, now + 0.075);

      cGain.gain.setValueAtTime(0.001, now + 0.018);
      cGain.gain.linearRampToValueAtTime(0.075, now + 0.03);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      chirp.connect(cGain);
      cGain.connect(ctx.destination);
      chirp.start(now + 0.018);
      chirp.stop(now + 0.095);
    }
  }

  /** Playful rising marimba "bloop-ding!" when passing a pillar */
  public playScore(streak: number = 0): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const semitoneBoost = Math.min(streak % 10, 6);
    const ratio = Math.pow(2, semitoneBoost / 24);

    const notes = [523.25 * ratio, 783.99 * ratio];
    notes.forEach((freq, i) => {
      const start = now + i * 0.062;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 0.94, start);
      osc.frequency.exponentialRampToValueAtTime(freq, start + 0.02);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.19);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    });
  }

  /** Hilarious crunchy biscuit munch + sparkly reward arpeggio */
  public playTreat(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    this.createNoiseBurst(ctx, now, 0.042, 'bandpass', 1650, 1.8, 0.24);
    this.createNoiseBurst(ctx, now + 0.055, 0.042, 'bandpass', 1950, 1.8, 0.22);

    [659.25, 880, 1174.66, 1567.98].forEach((freq, i) => {
      const start = now + 0.035 + i * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.19);
    });
  }

  /** Silly cheerful party-horn / kazoo chord every 10 points */
  public playMilestone(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.1 },
      { f: 659.25, t: 0.08, d: 0.1 },
      { f: 783.99, t: 0.16, d: 0.1 },
      { f: 1046.5, t: 0.24, d: 0.3 },
    ];

    melody.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.95, now + t);
      osc.frequency.exponentialRampToValueAtTime(f, now + t + 0.025);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, now + t);

      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.linearRampToValueAtTime(0.09, now + t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + d + 0.02);
    });
  }

  /**
   * Loud, punchy, iconic Vine Boom sound effect triggered immediately on pipe collision.
   * Layered sub-bass drop + warm overdrive + mid-bass phone-speaker punch + cinematic dark boom tail.
   */
  public playVineBoom(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    this.warmVineBoomBuffers(ctx);
    const now = ctx.currentTime;

    // Master limiter/compressor so the boom hits loud & punchy without harsh digital clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-10, now);
    comp.knee.setValueAtTime(12, now);
    comp.ratio.setValueAtTime(8, now);
    comp.attack.setValueAtTime(0.002, now);
    comp.release.setValueAtTime(0.22, now);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.95, now);
    comp.connect(master);
    master.connect(ctx.destination);

    // 1. Iconic deep sub-bass drop (135Hz -> 52Hz -> 27Hz) with warm saturation
    const sub = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    sub.type = 'sine';
    sub.frequency.setValueAtTime(138, now);
    sub.frequency.exponentialRampToValueAtTime(54, now + 0.085);
    sub.frequency.exponentialRampToValueAtTime(27, now + 0.95);

    if (this.boomCurve) {
      shaper.curve = this.boomCurve;
      shaper.oversample = '2x';
    }

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(420, now);
    subFilter.frequency.exponentialRampToValueAtTime(95, now + 0.85);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(1.15, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.42, now + 0.28);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.18);

    sub.connect(shaper);
    shaper.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(comp);
    sub.start(now);
    sub.stop(now + 1.22);

    // 2. Punchy mid-bass harmonic knock (so it slaps hard on laptop & mobile speakers too!)
    const knock = ctx.createOscillator();
    const knockGain = ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(245, now);
    knock.frequency.exponentialRampToValueAtTime(68, now + 0.09);
    knock.frequency.exponentialRampToValueAtTime(42, now + 0.28);

    knockGain.gain.setValueAtTime(0.001, now);
    knockGain.gain.linearRampToValueAtTime(0.72, now + 0.005);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    knock.connect(knockGain);
    knockGain.connect(comp);
    knock.start(now);
    knock.stop(now + 0.36);

    // 3. Dark cinematic reverberant boom tail (filtered noise burst)
    if (this.boomTailBuffer) {
      const tail = ctx.createBufferSource();
      tail.buffer = this.boomTailBuffer;

      const tailFilter = ctx.createBiquadFilter();
      tailFilter.type = 'lowpass';
      tailFilter.frequency.setValueAtTime(980, now);
      tailFilter.frequency.exponentialRampToValueAtTime(140, now + 0.32);
      tailFilter.frequency.exponentialRampToValueAtTime(68, now + 1.15);
      tailFilter.Q.setValueAtTime(1.4, now);

      const tailGain = ctx.createGain();
      tailGain.gain.setValueAtTime(0.001, now);
      tailGain.gain.linearRampToValueAtTime(0.68, now + 0.006);
      tailGain.gain.exponentialRampToValueAtTime(0.18, now + 0.26);
      tailGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      tail.connect(tailFilter);
      tailFilter.connect(tailGain);
      tailGain.connect(comp);
      tail.start(now);
      tail.stop(now + 1.24);
    }
  }

  /** Plays one of 4 hilarious cartoon crash sound combos! */
  public playBonk(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    // Pick a different variant than last time so every crash stays funny
    let variant = Math.floor(Math.random() * 4);
    if (variant === this.lastCrashVariant) {
      variant = (variant + 1) % 4;
    }
    this.lastCrashVariant = variant;

    const now = ctx.currentTime;

    // Punchy comic slap impact shared across all crashes
    this.createNoiseBurst(ctx, now, 0.075, 'bandpass', 950, 0.9, 0.28);

    if (variant === 0) {
      // 1. MEGA BONK + RUBBER CHICKEN SQUAWK + SAD TROMBONE ("wah-wah-wah-waaaah")
      this.playHollowBonk(ctx, now, 420, 110, 0.14);
      this.playRubberChicken(ctx, now + 0.05);
      this.playSadTrombone(ctx, now + 0.48);
    } else if (variant === 1) {
      // 2. CARTOON SPRING BOING + SQUEAKY TOY DEFLATE + DIZZY BIRDIES
      this.playHollowBonk(ctx, now, 360, 95, 0.12);
      this.playSpringBoing(ctx, now + 0.04);
      this.playDizzyBirds(ctx, now + 0.34);
    } else if (variant === 2) {
      // 3. COMIC FRYING-PAN "CLANG!" + WOBBLE + SAD DOG WHIMPER
      this.playFryingPanClang(ctx, now);
      this.playSlideWhistleDown(ctx, now + 0.12, 920, 210, 0.32);
      this.playSadWhimper(ctx, now + 0.44);
    } else {
      // 4. COCONUT DOUBLE-BONK + SPEEDY SLIDE WHISTLE + COMEDY TUBA "BWOOMP"
      this.playHollowBonk(ctx, now, 540, 180, 0.1);
      this.playHollowBonk(ctx, now + 0.09, 390, 125, 0.11);
      this.playSlideWhistleDown(ctx, now + 0.14, 1120, 155, 0.38);
      this.playSadTrombone(ctx, now + 0.5);
    }
  }

  /** Silly little rubber-squeak thud when the corgi bounces onto the grass after crashing */
  public playGroundThud(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Soft puffy thud
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    tGain.gain.setValueAtTime(0.24, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thud.connect(tGain);
    tGain.connect(ctx.destination);
    thud.start(now);
    thud.stop(now + 0.13);

    // Tiny funny plush-toy "meep!"
    const squeak = ctx.createOscillator();
    const sGain = ctx.createGain();
    squeak.type = 'triangle';
    squeak.frequency.setValueAtTime(720, now + 0.01);
    squeak.frequency.exponentialRampToValueAtTime(1140, now + 0.06);
    squeak.frequency.exponentialRampToValueAtTime(640, now + 0.12);
    sGain.gain.setValueAtTime(0.001, now + 0.01);
    sGain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    squeak.connect(sGain);
    sGain.connect(ctx.destination);
    squeak.start(now + 0.01);
    squeak.stop(now + 0.14);
  }

  private playHollowBonk(
    ctx: AudioContext,
    t: number,
    startF: number,
    endF: number,
    dur: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + dur);
    gain.gain.setValueAtTime(0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);

    const over = ctx.createOscillator();
    const oGain = ctx.createGain();
    over.type = 'sine';
    over.frequency.setValueAtTime(startF * 1.9, t);
    over.frequency.exponentialRampToValueAtTime(endF * 1.7, t + dur * 0.7);
    oGain.gain.setValueAtTime(0.2, t);
    oGain.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.75);
    over.connect(oGain);
    oGain.connect(ctx.destination);
    over.start(t);
    over.stop(t + dur * 0.8);
  }

  private playRubberChicken(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const formant = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.42);

    // Goofy fast warble vibrato
    lfo.frequency.setValueAtTime(26, t);
    lfoGain.gain.setValueAtTime(42, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Nasal squawk bandpass
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1180, t);
    formant.frequency.exponentialRampToValueAtTime(640, t + 0.42);
    formant.Q.setValueAtTime(3.6, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.26, t + 0.03);
    gain.gain.setValueAtTime(0.22, t + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.46);
    lfo.stop(t + 0.46);
  }

  private playSpringBoing(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.16);
    osc.frequency.exponentialRampToValueAtTime(250, t + 0.48);

    lfo.frequency.setValueAtTime(19, t);
    lfoGain.gain.setValueAtTime(85, t);
    lfoGain.gain.exponentialRampToValueAtTime(12, t + 0.48);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 0.52);
    lfo.stop(t + 0.52);
  }

  private playFryingPanClang(ctx: AudioContext, t: number): void {
    // Inharmonic metallic partials for classic cartoon cast-iron pan CLANG!
    const partials = [
      { f: 412, g: 0.24, d: 0.42 },
      { f: 685, g: 0.2, d: 0.36 },
      { f: 1124, g: 0.16, d: 0.28 },
      { f: 1690, g: 0.11, d: 0.22 },
      { f: 2430, g: 0.07, d: 0.15 },
    ];
    partials.forEach(({ f, g, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 1.06, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      gain.gain.setValueAtTime(g, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + d + 0.02);
    });
  }

  private playSlideWhistleDown(
    ctx: AudioContext,
    t: number,
    fromF: number,
    toF: number,
    dur: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fromF, t);
    osc.frequency.exponentialRampToValueAtTime(toF, t + dur);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private playDizzyBirds(ctx: AudioContext, t: number): void {
    const chirps = [0, 0.11, 0.22, 0.34, 0.46];
    chirps.forEach((off, i) => {
      const start = t + off;
      const base = i % 2 === 0 ? 1480 : 1760;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * 1.32, start + 0.045);
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, start + 0.085);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.09, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.095);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }

  private playSadWhimper(ctx: AudioContext, t: number): void {
    const whine = [
      { f1: 680, f2: 490, off: 0, d: 0.18 },
      { f1: 560, f2: 330, off: 0.2, d: 0.28 },
    ];
    whine.forEach(({ f1, f2, off, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f1, t + off);
      osc.frequency.exponentialRampToValueAtTime(f2, t + off + d);
      gain.gain.setValueAtTime(0.001, t + off);
      gain.gain.linearRampToValueAtTime(0.12, t + off + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + off + d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + off);
      osc.stop(t + off + d + 0.02);
    });
  }

  private playSadTrombone(ctx: AudioContext, t: number): void {
    const notes = [
      { f: 233.08, off: 0, d: 0.19 },
      { f: 220.0, off: 0.2, d: 0.19 },
      { f: 207.65, off: 0.4, d: 0.19 },
      { f: 196.0, off: 0.6, d: 0.42 },
    ];
    notes.forEach(({ f, off, d }, idx) => {
      const start = t + off;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, start);
      if (idx === 3) {
        osc.frequency.linearRampToValueAtTime(f * 0.88, start + d);
        // Comical sad brass wobble on final note
        const vib = ctx.createOscillator();
        const vGain = ctx.createGain();
        vib.frequency.setValueAtTime(7.5, start);
        vGain.gain.setValueAtTime(6, start);
        vib.connect(vGain);
        vGain.connect(osc.frequency);
        vib.start(start);
        vib.stop(start + d + 0.02);
      }

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, start);
      filter.frequency.exponentialRampToValueAtTime(340, start + d);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.095, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + d);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + d + 0.03);
    });
  }

  /** Playful mini corgi bark for menu start / saving score */
  public playBark(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.12);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.Q.setValueAtTime(2.2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Celebratory high-score fanfare */
  public playNewBest(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (i === notes.length - 1 ? 0.42 : 0.18));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Tactile soft UI button pop */
  public playClick(): void {
    if (this.muted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const soundEngine = new SoundEngine();
