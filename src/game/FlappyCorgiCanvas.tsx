import React, { useEffect, useRef } from 'react';
import {
  BONK_QUIPS,
  CORGI_IMAGE_PATH,
  DIFFICULTY_CONFIGS,
  Difficulty,
  GameState,
  MILESTONE_QUIPS,
  MOUNTAIN_BACKDROPS,
  OBSTACLE_IMAGE_PATH,
  ResolvedSkyTheme,
  SkyThemeId,
  TREAT_QUIPS,
} from './types';
import { soundEngine } from './sound';
import {
  ProcessedObstacleSprite,
  checkCircleObstacleSprite,
  loadProcessedObstacleSprite,
} from './obstacleSprite';

interface FlappyCorgiCanvasProps {
  gameState: GameState;
  difficulty: Difficulty;
  skyTheme: SkyThemeId;
  restartToken: number;
  onStartPlaying: () => void;
  onScoreChange: (score: number, treats: number) => void;
  onGameOver: (score: number, treats: number) => void;
}

interface Pillar {
  /** Horizontal center of the obstacle pair */
  x: number;
  gapY: number;
  gapHeight: number;
  /** Reference fallback width before image loads */
  width: number;
  /** Upper obstacle orientation: true = 180° upside down, false = 0° straight. Lower is ALWAYS 0° upright. */
  topRotated180: boolean;
  passed: boolean;
  treat?: {
    offsetY: number;
    collected: boolean;
    phase: number;
  };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'star' | 'confetti' | 'feather' | 'spark';
  rotation: number;
  vRot: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
}

interface LightingRig {
  rimColor: [number, number, number];
  rayColor: [number, number, number];
  rayOpacity: number;
  mistColor: [number, number, number];
  mistOpacity: number;
  grassTop: [number, number, number];
  grassMid: [number, number, number];
  grassDeep: [number, number, number];
  dirtTop: [number, number, number];
  dirtBottom: [number, number, number];
  pineColor: [number, number, number];
  pillarTint: [number, number, number];
  ambientDarken: number;
  moteColor: [number, number, number];
  bloomX: number;
  bloomY: number;
  bloomColor: [number, number, number];
  bloomStrength: number;
}

const LIGHTING_RIGS: Record<ResolvedSkyTheme, LightingRig> = {
  morning: {
    rimColor: [255, 248, 214],
    rayColor: [255, 247, 210],
    rayOpacity: 0.14,
    mistColor: [232, 244, 255],
    mistOpacity: 0.28,
    grassTop: [104, 206, 98],
    grassMid: [62, 162, 74],
    grassDeep: [32, 102, 48],
    dirtTop: [142, 104, 70],
    dirtBottom: [84, 58, 38],
    pineColor: [24, 62, 46],
    pillarTint: [255, 250, 240],
    ambientDarken: 0.04,
    moteColor: [255, 252, 224],
    bloomX: 0.84,
    bloomY: 0.24,
    bloomColor: [255, 242, 186],
    bloomStrength: 0.34,
  },
  sunset: {
    rimColor: [255, 198, 122],
    rayColor: [255, 184, 108],
    rayOpacity: 0.19,
    mistColor: [255, 178, 128],
    mistOpacity: 0.24,
    grassTop: [118, 148, 68],
    grassMid: [74, 98, 48],
    grassDeep: [38, 52, 32],
    dirtTop: [118, 78, 56],
    dirtBottom: [64, 40, 32],
    pineColor: [28, 24, 34],
    pillarTint: [255, 218, 184],
    ambientDarken: 0.1,
    moteColor: [255, 214, 130],
    bloomX: 0.56,
    bloomY: 0.44,
    bloomColor: [255, 164, 88],
    bloomStrength: 0.36,
  },
  starlight: {
    rimColor: [164, 216, 255],
    rayColor: [152, 204, 255],
    rayOpacity: 0.09,
    mistColor: [84, 128, 186],
    mistOpacity: 0.22,
    grassTop: [48, 118, 106],
    grassMid: [28, 76, 74],
    grassDeep: [14, 42, 46],
    dirtTop: [58, 54, 62],
    dirtBottom: [30, 28, 36],
    pineColor: [10, 20, 32],
    pillarTint: [188, 214, 255],
    ambientDarken: 0.2,
    moteColor: [214, 255, 164],
    bloomX: 0.72,
    bloomY: 0.26,
    bloomColor: [142, 198, 255],
    bloomStrength: 0.22,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerpRig(a: LightingRig, b: LightingRig, t: number): LightingRig {
  return {
    rimColor: lerpVec(a.rimColor, b.rimColor, t),
    rayColor: lerpVec(a.rayColor, b.rayColor, t),
    rayOpacity: lerp(a.rayOpacity, b.rayOpacity, t),
    mistColor: lerpVec(a.mistColor, b.mistColor, t),
    mistOpacity: lerp(a.mistOpacity, b.mistOpacity, t),
    grassTop: lerpVec(a.grassTop, b.grassTop, t),
    grassMid: lerpVec(a.grassMid, b.grassMid, t),
    grassDeep: lerpVec(a.grassDeep, b.grassDeep, t),
    dirtTop: lerpVec(a.dirtTop, b.dirtTop, t),
    dirtBottom: lerpVec(a.dirtBottom, b.dirtBottom, t),
    pineColor: lerpVec(a.pineColor, b.pineColor, t),
    pillarTint: lerpVec(a.pillarTint, b.pillarTint, t),
    ambientDarken: lerp(a.ambientDarken, b.ambientDarken, t),
    moteColor: lerpVec(a.moteColor, b.moteColor, t),
    bloomX: lerp(a.bloomX, b.bloomX, t),
    bloomY: lerp(a.bloomY, b.bloomY, t),
    bloomColor: lerpVec(a.bloomColor, b.bloomColor, t),
    bloomStrength: lerp(a.bloomStrength, b.bloomStrength, t),
  };
}

function rgba(c: [number, number, number], alpha = 1): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${alpha})`;
}

/** Universal rounded-rect path helper (works on Safari < 15.4, Firefox < 112, and legacy WebViews) */
function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const GROUND_HEIGHT = 86;
const CORGI_RADIUS = 28;
const HITBOX_RADIUS = 21; // Forgiving circular hitbox for exhilarating near-misses

export const FlappyCorgiCanvas: React.FC<FlappyCorgiCanvasProps> = ({
  gameState,
  difficulty,
  skyTheme,
  restartToken,
  onStartPlaying,
  onScoreChange,
  onGameOver,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const corgiImgRef = useRef<HTMLImageElement | null>(null);
  const corgiLoadedRef = useRef<boolean>(false);
  const obstacleSpriteRef = useRef<ProcessedObstacleSprite | null>(null);

  const bgImagesRef = useRef<Partial<Record<ResolvedSkyTheme, HTMLImageElement>>>({});
  const bgLoadedRef = useRef<Record<ResolvedSkyTheme, boolean>>({
    morning: false,
    sunset: false,
    starlight: false,
  });

  const stateRef = useRef<GameState>(gameState);
  const difficultyRef = useRef<Difficulty>(difficulty);
  const skyThemeRef = useRef<SkyThemeId>(skyTheme);
  const callbacksRef = useRef({ onStartPlaying, onScoreChange, onGameOver });

  stateRef.current = gameState;
  difficultyRef.current = difficulty;
  skyThemeRef.current = skyTheme;
  callbacksRef.current = { onStartPlaying, onScoreChange, onGameOver };

  const simRef = useRef({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
    time: 0,
    hitStop: 0,
    score: 0,
    treats: 0,
    streak: 0,
    playElapsed: 0,
    currentSpeed: 220,
    pipesSpawned: 0,
    nextPipeSpacing: 295,
    recentGapTiers: [] as ('large' | 'medium' | 'small')[],
    recentGapYs: [] as number[],
    recentTopFlips: [] as boolean[],
    lastDir: 0,
    sameDirCount: 0,
    birdX: 220,
    birdY: 300,
    birdVy: 0,
    birdRot: 0,
    wingPhase: 0,
    squashX: 1,
    squashY: 1,
    scarfPoints: [] as { x: number; y: number }[],
    trail: [] as TrailPoint[],
    pillars: [] as Pillar[],
    particles: [] as Particle[],
    shockwaves: [] as Shockwave[],
    floatingTexts: [] as FloatingText[],
    motes: [] as Mote[],
    scrollBg: 0,
    scrollPine: 0,
    scrollGround: 0,
    shakeTime: 0,
    shakeIntensity: 0,
    flashAlpha: 0,
    deadSpin: 0,
    bouncedOnGround: false,
    lastMilestone: 0,
    rig: { ...LIGHTING_RIGS.sunset } as LightingRig,
    themeWeights: { morning: 0, sunset: 1, starlight: 0 } as Record<ResolvedSkyTheme, number>,
    dying: false,
  });

  // Load user's corgi image + all 3 photorealistic alpine mountain backdrops
  useEffect(() => {
    const img = new Image();
    img.src = CORGI_IMAGE_PATH;
    img.onload = () => {
      corgiImgRef.current = img;
      corgiLoadedRef.current = true;
    };
    img.onerror = () => {
      corgiLoadedRef.current = false;
    };

    (['morning', 'sunset', 'starlight'] as ResolvedSkyTheme[]).forEach((key) => {
      const bg = new Image();
      bg.src = MOUNTAIN_BACKDROPS[key];
      bg.onload = () => {
        bgImagesRef.current[key] = bg;
        bgLoadedRef.current[key] = true;
      };
      bg.onerror = () => {
        bgLoadedRef.current[key] = false;
      };
    });

    // Load & strip baked checkerboard from the custom obstacle photo once
    let cancelled = false;
    loadProcessedObstacleSprite(OBSTACLE_IMAGE_PATH).then((sprite) => {
      if (!cancelled && sprite) {
        obstacleSpriteRef.current = sprite;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resetRun = () => {
    soundEngine.stopCrashAudio();
    const sim = simRef.current;
    const playH = Math.max(300, sim.height - GROUND_HEIGHT);
    sim.birdX = Math.min(Math.max(sim.width * 0.28, 88), sim.width * 0.36, 360);
    sim.birdY = playH * 0.44;
    sim.birdVy = 0;
    sim.birdRot = 0;
    sim.squashX = 1;
    sim.squashY = 1;
    sim.hitStop = 0;
    const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
    sim.score = 0;
    sim.treats = 0;
    sim.streak = 0;
    sim.playElapsed = 0;
    // Start slightly gentler than baseSpeed for a comfortable opening glide
    sim.currentSpeed = cfg.baseSpeed * 0.92;
    sim.pipesSpawned = 0;
    sim.nextPipeSpacing = cfg.pillarSpacing * 1.06;
    sim.recentGapTiers = [];
    sim.recentGapYs = [];
    sim.recentTopFlips = [];
    sim.lastDir = 0;
    sim.sameDirCount = 0;
    sim.lastMilestone = 0;
    sim.pillars = [];
    sim.particles = [];
    sim.shockwaves = [];
    sim.floatingTexts = [];
    sim.trail = [];
    sim.shakeTime = 0;
    sim.flashAlpha = 0;
    sim.deadSpin = 0;
    sim.bouncedOnGround = false;
    sim.dying = false;
    sim.scarfPoints = Array.from({ length: 9 }, (_, i) => ({
      x: sim.birdX - CORGI_RADIUS * 0.72 - i * 6,
      y: sim.birdY + 10,
    }));
    callbacksRef.current.onScoreChange(0, 0);
  };

  useEffect(() => {
    resetRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restartToken]);

  const triggerFlap = () => {
    const st = stateRef.current;
    if (st !== 'READY' && st !== 'PLAYING') return;

    soundEngine.unlock();
    const sim = simRef.current;
    const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];

    if (st === 'READY') {
      callbacksRef.current.onStartPlaying();
    }

    const playH = Math.max(340, sim.height - GROUND_HEIGHT);
    const heightScale = Math.min(1.06, Math.max(0.84, playH / 640));
    sim.birdVy = cfg.flapVelocity * Math.sqrt(heightScale);
    sim.wingPhase = 0;
    sim.squashX = 1.2;
    sim.squashY = 0.82;
    soundEngine.playFlap();

    // Subtle soft air ring under wing
    sim.shockwaves.push({
      x: sim.birdX - 10,
      y: sim.birdY + 14,
      radius: 8,
      maxRadius: 34,
      life: 0,
      maxLife: 0.24,
      color: 'rgba(255, 255, 255, 0.55)',
    });

    // Fluffy cloud puffs + tiny feather + golden glint on flap
    for (let i = 0; i < 7; i++) {
      const angle = Math.PI * 0.65 + (Math.random() - 0.5) * 0.95;
      const speed = 55 + Math.random() * 95;
      sim.particles.push({
        x: sim.birdX - 16 + (Math.random() - 0.5) * 10,
        y: sim.birdY + 11 + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed - 45,
        vy: Math.sin(angle) * speed + 24,
        size: i === 1 ? 7 : 3.5 + Math.random() * 5.5,
        life: 0,
        maxLife: i === 1 ? 0.65 : 0.34 + Math.random() * 0.22,
        color: i === 0 ? '#FEF08A' : '#FFFFFF',
        shape: i === 0 ? 'star' : i === 1 ? 'feather' : 'circle',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7,
      });
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      const isFlapKey =
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW' ||
        e.key === ' ' ||
        e.key === 'Spacebar' ||
        e.key === 'ArrowUp' ||
        e.key === 'Up' ||
        e.key === 'w' ||
        e.key === 'W';
      if (isFlapKey) {
        if (stateRef.current === 'READY' || stateRef.current === 'PLAYING') {
          e.preventDefault();
          triggerFlap();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;

    const initMotes = (w: number, h: number) => {
      const count = Math.min(48, Math.max(24, Math.floor(w / 32)));
      sim.motes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * Math.max(200, h - GROUND_HEIGHT),
        r: 1.2 + Math.random() * 2.4,
        vx: -10 - Math.random() * 22,
        vy: (Math.random() - 0.5) * 14,
        phase: Math.random() * Math.PI * 2,
        speed: 1.4 + Math.random() * 2.6,
      }));
    };

    const handleResize = () => {
      // Avoid jumping the canvas when the mobile on-screen keyboard pops open on Game Over
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        stateRef.current === 'GAME_OVER' &&
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vv = window.visualViewport;
      const w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
      const h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      sim.width = w;
      sim.height = h;
      sim.birdX = Math.min(Math.max(w * 0.28, 72), w * 0.36, 360);
      if (stateRef.current === 'TITLE_MENU' || stateRef.current === 'READY') {
        sim.birdY = Math.max(110, (h - GROUND_HEIGHT) * 0.44);
      }
      if (sim.motes.length === 0) {
        initMotes(w, h);
      }
    };

    const handleOrientationChange = () => {
      window.setTimeout(handleResize, 120);
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }

    const getTargetTheme = (): ResolvedSkyTheme => {
      const theme = skyThemeRef.current;
      if (theme === 'morning' || theme === 'sunset' || theme === 'starlight') {
        return theme;
      }
      // Start on the signature GTA 6 golden-hour Vice City sunset, then cycle Night -> Day
      const phase = Math.floor(sim.score / 12) % 3;
      if (phase === 0) return 'sunset';
      if (phase === 1) return 'starlight';
      return 'morning';
    };

    const spawnPillar = (startX: number) => {
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const playH = Math.max(300, sim.height - GROUND_HEIGHT);
      const scaleGap = Math.min(1.08, Math.max(0.84, playH / 640));
      const pipeIndex = sim.pipesSpawned;
      sim.pipesSpawned += 1;

      // Smooth 0..1 progression combining score and survival time (gradual, never abrupt)
      const difficultyProgress = Math.min(
        1,
        sim.score * 0.018 + sim.playElapsed * 0.008
      );

      // 1. Random unpredictable pipe gap tier (large / medium / small)
      //    First 2 pipes start welcoming; afterwards mix all 3 tiers unpredictably
      //    while preventing the same tier from repeating 3 times in a row.
      type GapTier = 'large' | 'medium' | 'small';
      const pickGapTier = (): GapTier => {
        const prev1 = sim.recentGapTiers[sim.recentGapTiers.length - 1];
        const prev2 = sim.recentGapTiers[sim.recentGapTiers.length - 2];
        const forbidden: GapTier | null = prev1 && prev1 === prev2 ? prev1 : null;

        // Weighted probabilities shift gradually toward more small/medium gaps as player progresses
        let wLarge = pipeIndex < 2 ? 0.58 : lerp(0.36, 0.22, difficultyProgress);
        let wMedium = pipeIndex < 2 ? 0.42 : 0.42;
        let wSmall = pipeIndex < 2 ? 0.0 : lerp(0.22, 0.36, difficultyProgress);

        if (forbidden === 'large') wLarge = 0;
        if (forbidden === 'medium') wMedium = 0;
        if (forbidden === 'small') wSmall = 0;

        const total = wLarge + wMedium + wSmall;
        const r = Math.random() * total;
        if (r < wLarge) return 'large';
        if (r < wLarge + wMedium) return 'medium';
        return 'small';
      };

      const tier = pickGapTier();
      sim.recentGapTiers.push(tier);
      if (sim.recentGapTiers.length > 4) sim.recentGapTiers.shift();

      // Continuous randomized gap size inside each tier, strictly within fair playable limits
      const minPlayableGap = Math.max(HITBOX_RADIUS * 2 * 2.55, cfg.minGap * scaleGap);
      const baseGap = cfg.pillarGap * scaleGap;
      const maxPlayableGap = Math.min(playH * 0.44, baseGap * 1.34);
      const gentleShrink = lerp(1.0, 0.91, difficultyProgress);

      let rawGap: number;
      if (tier === 'large') {
        rawGap = baseGap * (1.12 + Math.random() * 0.22) * gentleShrink;
      } else if (tier === 'medium') {
        rawGap = baseGap * (0.93 + Math.random() * 0.17) * gentleShrink;
      } else {
        rawGap = baseGap * (0.77 + Math.random() * 0.14) * gentleShrink;
      }
      const gapHeight = Math.max(minPlayableGap, Math.min(maxPlayableGap, rawGap));

      // 2. Unpredictable UNEQUAL vertical obstacle heights (short, medium, very tall)
      //    Avoids boring equal 50/50 top/bottom splits while staying 100% physically passable.
      const minObstacleH = Math.max(46, Math.min(72, playH * 0.085));
      const minCenter = gapHeight * 0.5 + minObstacleH;
      const maxCenter = Math.max(minCenter + 28, playH - gapHeight * 0.5 - minObstacleH);
      const span = maxCenter - minCenter;
      const midY = playH * 0.5;

      const prev = sim.pillars[sim.pillars.length - 1];
      // Start first pipe clearly unequal (either taller bottom or taller top)
      let gapY =
        Math.random() < 0.5
          ? minCenter + (0.12 + Math.random() * 0.24) * span
          : minCenter + (0.64 + Math.random() * 0.24) * span;

      if (prev) {
        const horizDist = Math.max(200, startX - prev.x);
        const travelTime = horizDist / Math.max(140, sim.currentSpeed);
        const openingComfort = pipeIndex < 2 ? 0.78 : 1.0;
        const maxUpDelta = Math.min(playH * 0.46, travelTime * 205) * openingComfort;
        const maxDownDelta = Math.min(playH * 0.5, travelTime * 245) * openingComfort;

        const lowBound = Math.max(minCenter, prev.gapY - maxUpDelta);
        const highBound = Math.min(maxCenter, prev.gapY + maxDownDelta);

        let bestY = lowBound + Math.random() * Math.max(1, highBound - lowBound);
        let bestScore = -Infinity;
        for (let attempt = 0; attempt < 9; attempt++) {
          const cand = lowBound + Math.random() * Math.max(1, highBound - lowBound);
          const delta = cand - prev.gapY;
          const absDelta = Math.abs(delta);
          const dir = delta > 14 ? 1 : delta < -14 ? -1 : 0;

          let varietyScore = Math.random() * 44;

          // Strongly discourage equal-height top & bottom pipes (penalize hovering right at dead center)
          const candTopH = cand - gapHeight * 0.5;
          const candBotH = playH - (cand + gapHeight * 0.5);
          const heightDiff = Math.abs(candTopH - candBotH);
          if (heightDiff < playH * 0.14) {
            varietyScore -= 48;
          } else if (heightDiff > playH * 0.24) {
            varietyScore += 24;
          }

          // Discourage repeating nearly the same height as recent pipes
          for (let r = 0; r < sim.recentGapYs.length; r++) {
            const diff = Math.abs(cand - sim.recentGapYs[sim.recentGapYs.length - 1 - r]);
            if (diff < 38) varietyScore -= 42 / (r + 1);
          }

          // Discourage 3+ identical-direction staircase steps in a row
          if (dir !== 0 && dir === sim.lastDir && sim.sameDirCount >= 2) {
            varietyScore -= 58;
          }

          // Reward dramatic classic Flappy Bird swings between tall-top and tall-bottom
          if ((prev.gapY < midY && cand > midY) || (prev.gapY > midY && cand < midY)) {
            varietyScore += 14;
          }
          if (absDelta > 48 && absDelta < maxDownDelta * 0.9) {
            varietyScore += 20;
          }

          if (varietyScore > bestScore) {
            bestScore = varietyScore;
            bestY = cand;
          }
        }

        gapY = bestY;
        const chosenDelta = gapY - prev.gapY;
        const chosenDir = chosenDelta > 14 ? 1 : chosenDelta < -14 ? -1 : 0;
        if (chosenDir !== 0 && chosenDir === sim.lastDir) {
          sim.sameDirCount += 1;
        } else {
          sim.lastDir = chosenDir;
          sim.sameDirCount = chosenDir === 0 ? 0 : 1;
        }
      }

      sim.recentGapYs.push(gapY);
      if (sim.recentGapYs.length > 4) sim.recentGapYs.shift();

      // 3. Random upper-photo orientation: 0° straight OR 180° upside down (avoid 4 identical in a row)
      const f1 = sim.recentTopFlips[sim.recentTopFlips.length - 1];
      const f2 = sim.recentTopFlips[sim.recentTopFlips.length - 2];
      const f3 = sim.recentTopFlips[sim.recentTopFlips.length - 3];
      let topRotated180 = Math.random() < 0.5;
      if (sim.recentTopFlips.length >= 3 && f1 === f2 && f2 === f3) {
        topRotated180 = !f1;
      }
      sim.recentTopFlips.push(topRotated180);
      if (sim.recentTopFlips.length > 4) sim.recentTopFlips.shift();

      // Account for the unstretched photo's actual rendered width so tall photos never overlap horizontally
      const spriteAspect = obstacleSpriteRef.current?.aspect ?? 0.72;
      const topH = Math.max(0, gapY - gapHeight * 0.5);
      const botH = Math.max(0, playH - (gapY + gapHeight * 0.5));
      const estMaxW = Math.min(280, Math.max(topH, botH) * spriteAspect);

      const speedSpacingBonus = Math.max(0, (sim.currentSpeed - cfg.baseSpeed) * 0.24);
      const tierBreath = tier === 'small' ? 1.07 : tier === 'large' ? 0.96 : 1.0;
      const spacingJitter = 0.92 + Math.random() * 0.16;
      const minNoOverlapSpacing = estMaxW + 135;
      sim.nextPipeSpacing = Math.max(
        minNoOverlapSpacing,
        (cfg.pillarSpacing + speedSpacingBonus + Math.max(0, estMaxW - 110) * 0.45) *
          tierBreath *
          spacingJitter
      );

      const hasTreat = Math.random() < 0.48;
      const treatOffset = (Math.random() - 0.5) * (gapHeight * 0.28);

      sim.pillars.push({
        x: startX,
        gapY,
        gapHeight,
        width: cfg.pillarWidth,
        topRotated180,
        passed: false,
        treat: hasTreat
          ? {
              offsetY: treatOffset,
              collected: false,
              phase: Math.random() * Math.PI * 2,
            }
          : undefined,
      });
    };

    const spawnBurst = (
      x: number,
      y: number,
      count: number,
      colors: string[],
      shape: Particle['shape']
    ) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 90 + Math.random() * 230;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 75,
          size: shape === 'confetti' ? 6 + Math.random() * 5 : 4.5 + Math.random() * 6,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.5,
          color: colors[i % colors.length],
          shape,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
        });
      }
    };

    const addFloatingText = (x: number, y: number, text: string, color: string, scale = 1) => {
      sim.floatingTexts.push({
        x,
        y,
        vy: -76,
        text,
        color,
        life: 0,
        maxLife: 1.15,
        scale,
      });
    };

    const triggerCrash = (hitPipe: boolean) => {
      if (sim.dying) return;
      sim.dying = true;
      sim.hitStop = 0.065; // Crisp 65ms impact freeze-frame!
      sim.shakeTime = 0.42;
      sim.shakeIntensity = hitPipe ? 17 : 14;
      sim.flashAlpha = 0.72;
      sim.birdVy = -300;
      sim.deadSpin = 9.5;
      sim.squashX = 0.72;
      sim.squashY = 1.32;

      // Play the user's custom loud crash sound immediately and strictly once per collision
      soundEngine.playCustomCrash();

      // Dramatic expanding shockwave ring
      sim.shockwaves.push({
        x: sim.birdX,
        y: sim.birdY,
        radius: 12,
        maxRadius: 118,
        life: 0,
        maxLife: 0.36,
        color: 'rgba(254, 240, 138, 0.92)',
      });
      sim.shockwaves.push({
        x: sim.birdX,
        y: sim.birdY,
        radius: 6,
        maxRadius: 72,
        life: 0,
        maxLife: 0.28,
        color: 'rgba(255, 255, 255, 0.95)',
      });

      const quip = BONK_QUIPS[Math.floor(Math.random() * BONK_QUIPS.length)];
      addFloatingText(sim.birdX + 12, sim.birdY - 40, quip, '#FEF08A', 1.38);
      spawnBurst(
        sim.birdX,
        sim.birdY,
        18,
        ['#FDE047', '#FB923C', '#FFFFFF', '#F87171'],
        'star'
      );
      spawnBurst(sim.birdX, sim.birdY, 8, ['#FFFFFF', '#F1F5F9'], 'feather');

      callbacksRef.current.onGameOver(sim.score, sim.treats);
    };

    /** Compute unstretched bounding rectangles for an obstacle pair's top & bottom photos */
    const getObstacleRects = (p: Pillar, playH: number) => {
      const sprite = obstacleSpriteRef.current;
      const aspect = sprite ? sprite.aspect : 0.72;
      const topH = Math.max(0, p.gapY - p.gapHeight * 0.5);
      const bottomY = p.gapY + p.gapHeight * 0.5;
      const bottomH = Math.max(0, playH - bottomY);

      // Keep exact original aspect ratio (zero stretching!)
      const topDrawH = topH;
      const topDrawW = topDrawH * aspect;
      const topDrawX = p.x - topDrawW * 0.5;
      const topDrawY = 0;

      const botDrawH = bottomH;
      const botDrawW = botDrawH * aspect;
      const botDrawX = p.x - botDrawW * 0.5;
      const botDrawY = bottomY;

      return {
        top: { x: topDrawX, y: topDrawY, w: topDrawW, h: topDrawH },
        bottom: { x: botDrawX, y: botDrawY, w: botDrawW, h: botDrawH },
        maxHalfW: Math.max(topDrawW, botDrawW, p.width) * 0.5,
      };
    };

    let lastTime = performance.now();
    let rafId = 0;

    const update = (dt: number) => {
      const st = stateRef.current;
      const cfg = DIFFICULTY_CONFIGS[difficultyRef.current];
      const playH = Math.max(300, sim.height - GROUND_HEIGHT);

      // Smoothly cross-fade mountain backdrops & lighting rig
      const targetTheme = getTargetTheme();
      const fadeSpeed = Math.min(1, dt * 1.9);
      (['morning', 'sunset', 'starlight'] as ResolvedSkyTheme[]).forEach((k) => {
        sim.themeWeights[k] = lerp(sim.themeWeights[k], k === targetTheme ? 1 : 0, fadeSpeed);
      });
      sim.rig = lerpRig(sim.rig, LIGHTING_RIGS[targetTheme], fadeSpeed);

      if (st === 'PAUSED') return;

      // Brief dramatic hit-stop freeze on crash
      if (sim.hitStop > 0) {
        sim.hitStop = Math.max(0, sim.hitStop - dt);
        sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 1.6);
        return;
      }

      sim.time += dt;

      if (sim.shakeTime > 0) {
        sim.shakeTime = Math.max(0, sim.shakeTime - dt);
      }
      if (sim.flashAlpha > 0) {
        sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 2.5);
      }

      sim.squashX = lerp(sim.squashX, 1, Math.min(1, dt * 12));
      sim.squashY = lerp(sim.squashY, 1, Math.min(1, dt * 12));

      let activeSpeed = 0;
      if (st === 'PLAYING') {
        sim.playElapsed += dt;
        // Smooth, gradual asymptotic speed curve driven by both score and survival time
        const startSpeed = cfg.baseSpeed * 0.92;
        const speedRange = Math.max(40, cfg.maxSpeed - startSpeed);
        const progressInput = sim.score * 0.022 + sim.playElapsed * 0.011;
        const smoothFactor = 1 - Math.exp(-progressInput);
        const targetSpeed = startSpeed + speedRange * smoothFactor;
        // Gently ease currentSpeed so speed never jumps abruptly (even on +2 treat pickups)
        sim.currentSpeed = lerp(sim.currentSpeed, targetSpeed, Math.min(1, dt * 1.4));
        activeSpeed = sim.currentSpeed;
      } else if (st === 'TITLE_MENU' || st === 'READY') {
        activeSpeed = 72;
      }

      // Multi-speed parallax scrolling
      sim.scrollBg += activeSpeed * 0.14 * dt;
      sim.scrollPine += activeSpeed * 0.36 * dt;
      sim.scrollGround += activeSpeed * dt;

      // Floating sunlit dust motes / night fireflies
      for (const m of sim.motes) {
        m.x += (m.vx - activeSpeed * 0.18) * dt;
        m.y += (m.vy + Math.sin(sim.time * m.speed + m.phase) * 8) * dt;
        if (m.x < -20) {
          m.x = sim.width + 20;
          m.y = Math.random() * playH;
        }
        if (m.y < -10) m.y = playH - 10;
        if (m.y > playH + 10) m.y = 10;
      }

      if (st === 'TITLE_MENU' || st === 'READY') {
        const baseY = st === 'TITLE_MENU' ? playH * 0.25 : playH * 0.44;
        const targetX =
          st === 'TITLE_MENU'
            ? sim.width < 640
              ? sim.width * 0.5
              : sim.width * 0.22
            : Math.min(Math.max(sim.width * 0.28, 88), sim.width * 0.36, 360);
        sim.birdX = lerp(sim.birdX, targetX, Math.min(1, dt * 6));
        sim.birdY = baseY + Math.sin(sim.time * 3.4) * 11;
        sim.birdRot = Math.sin(sim.time * 3.4 - 0.5) * 0.08;
        sim.wingPhase += dt * 10;
      } else if (st === 'PLAYING') {
        const heightScale = Math.min(1.06, Math.max(0.84, playH / 640));
        sim.birdVy = Math.min(cfg.maxFallSpeed, sim.birdVy + cfg.gravity * heightScale * dt);
        sim.birdY += sim.birdVy * dt;

        const targetRot =
          sim.birdVy < 0
            ? Math.max(-0.42, (sim.birdVy / Math.abs(cfg.flapVelocity)) * -0.38)
            : Math.min(1.18, (sim.birdVy / cfg.maxFallSpeed) * 1.12);
        sim.birdRot = lerp(sim.birdRot, targetRot, Math.min(1, dt * (sim.birdVy < 0 ? 15 : 6)));

        sim.wingPhase += dt * (sim.birdVy < 40 ? 23 : 8);

        // Luminous air-slipstream trail
        sim.trail.unshift({ x: sim.birdX - 10, y: sim.birdY, alpha: 0.42 });
        if (sim.trail.length > 14) sim.trail.pop();
        for (const tp of sim.trail) {
          tp.x -= activeSpeed * dt;
          tp.alpha = Math.max(0, tp.alpha - dt * 1.5);
        }

        if (sim.pillars.length === 0) {
          spawnPillar(Math.max(sim.width + 90, sim.birdX + 430));
        } else {
          const last = sim.pillars[sim.pillars.length - 1];
          if (last.x < sim.width - sim.nextPipeSpacing + 120) {
            spawnPillar(last.x + sim.nextPipeSpacing);
          }
        }

        for (let i = sim.pillars.length - 1; i >= 0; i--) {
          const p = sim.pillars[i];
          p.x -= activeSpeed * dt;

          const rects = getObstacleRects(p, playH);

          // Score check when bird passes the center of the obstacle pair
          if (!p.passed && p.x < sim.birdX) {
            p.passed = true;
            sim.score += 1;
            sim.streak += 1;
            callbacksRef.current.onScoreChange(sim.score, sim.treats);

            if (sim.score > 0 && sim.score % 10 === 0 && sim.score !== sim.lastMilestone) {
              sim.lastMilestone = sim.score;
              soundEngine.playMilestone();
              const quip =
                MILESTONE_QUIPS[Math.floor((sim.score / 10 - 1) % MILESTONE_QUIPS.length)];
              addFloatingText(sim.birdX + 12, sim.birdY - 48, `${sim.score}! ${quip}`, '#FEF08A', 1.25);
              sim.shockwaves.push({
                x: sim.birdX,
                y: sim.birdY,
                radius: 14,
                maxRadius: 110,
                life: 0,
                maxLife: 0.45,
                color: 'rgba(253, 224, 71, 0.65)',
              });
              spawnBurst(
                sim.birdX,
                sim.birdY - 10,
                24,
                ['#FDE047', '#34D399', '#60A5FA', '#FB7185', '#FFFFFF'],
                'confetti'
              );
            } else {
              soundEngine.playScore(sim.streak);
            }
          }

          if (p.treat && !p.treat.collected) {
            p.treat.phase += dt * 4.5;
            const tx = p.x;
            const ty = p.gapY + p.treat.offsetY + Math.sin(p.treat.phase) * 7;
            const dist = Math.hypot(sim.birdX - tx, sim.birdY - ty);
            if (dist < CORGI_RADIUS + 19) {
              p.treat.collected = true;
              sim.treats += 1;
              sim.score += 2;
              callbacksRef.current.onScoreChange(sim.score, sim.treats);
              soundEngine.playTreat();
              const quip = TREAT_QUIPS[Math.floor(Math.random() * TREAT_QUIPS.length)];
              addFloatingText(tx, ty - 20, quip, '#FEF08A', 1.12);
              sim.shockwaves.push({
                x: tx,
                y: ty,
                radius: 8,
                maxRadius: 56,
                life: 0,
                maxLife: 0.3,
                color: 'rgba(253, 224, 71, 0.85)',
              });
              spawnBurst(tx, ty, 15, ['#FBBF24', '#FEF08A', '#F97316', '#FFFFFF'], 'star');

              const milestoneBucket = Math.floor(sim.score / 10) * 10;
              if (milestoneBucket >= 10 && milestoneBucket > sim.lastMilestone) {
                sim.lastMilestone = milestoneBucket;
                soundEngine.playMilestone();
                spawnBurst(
                  sim.birdX,
                  sim.birdY - 10,
                  20,
                  ['#FDE047', '#34D399', '#60A5FA', '#FB7185'],
                  'confetti'
                );
              }
            }
          }

          // Pixel-accurate alpha-mask collision against each photo's exact size, position & rotation
          const sprite = obstacleSpriteRef.current;
          const hitTop = checkCircleObstacleSprite(
            sim.birdX,
            sim.birdY,
            HITBOX_RADIUS,
            rects.top.x,
            rects.top.y,
            rects.top.w,
            rects.top.h,
            p.topRotated180,
            sprite
          );
          const hitBottom = checkCircleObstacleSprite(
            sim.birdX,
            sim.birdY,
            HITBOX_RADIUS,
            rects.bottom.x,
            rects.bottom.y,
            rects.bottom.w,
            rects.bottom.h,
            false, // Lower obstacle is ALWAYS straight & upright (0°)
            sprite
          );

          if (hitTop || hitBottom) {
            triggerCrash(true);
          }

          if (p.x + rects.maxHalfW < -80) {
            sim.pillars.splice(i, 1);
          }
        }

        if (sim.birdY < CORGI_RADIUS) {
          sim.birdY = CORGI_RADIUS;
          if (sim.birdVy < 0) sim.birdVy = 0;
        }

        if (sim.birdY + HITBOX_RADIUS >= playH) {
          sim.birdY = playH - HITBOX_RADIUS;
          sim.bouncedOnGround = true;
          triggerCrash(false);
        }
      } else if (st === 'GAME_OVER') {
        const floorY = playH - CORGI_RADIUS + 5;
        if (sim.birdY < floorY || sim.birdVy < 0) {
          sim.birdVy = Math.min(760, sim.birdVy + 1580 * dt);
          sim.birdY += sim.birdVy * dt;
          sim.birdRot += sim.deadSpin * dt;

          if (sim.birdY >= floorY) {
            sim.birdY = floorY;
            if (!sim.bouncedOnGround && sim.birdVy > 220) {
              // Silly bouncy plush-toy landing!
              sim.bouncedOnGround = true;
              sim.birdVy = -195;
              sim.squashX = 1.28;
              sim.squashY = 0.74;
              sim.deadSpin *= 0.45;
              soundEngine.playGroundThud();
              spawnBurst(sim.birdX, playH - 2, 8, ['#DCFCE7', '#FFFFFF', '#BBF7D0'], 'circle');
            } else {
              sim.birdVy = 0;
              sim.deadSpin = 0;
            }
          }
        }
        for (const tp of sim.trail) {
          tp.alpha = Math.max(0, tp.alpha - dt * 2.5);
        }
      }

      // Flowing silk hero scarf physics
      const anchorX = sim.birdX - Math.cos(sim.birdRot) * (CORGI_RADIUS * 0.78);
      const anchorY = sim.birdY - Math.sin(sim.birdRot) * (CORGI_RADIUS * 0.78) + 8;
      if (sim.scarfPoints.length === 0) {
        sim.scarfPoints = Array.from({ length: 9 }, (_, i) => ({ x: anchorX - i * 6, y: anchorY }));
      }
      sim.scarfPoints[0].x = anchorX;
      sim.scarfPoints[0].y = anchorY;
      for (let i = 1; i < sim.scarfPoints.length; i++) {
        const prev = sim.scarfPoints[i - 1];
        const curr = sim.scarfPoints[i];
        const wave = Math.sin(sim.time * 14 - i * 0.85) * (activeSpeed > 0 ? 2.1 : 0.35);
        curr.x = lerp(curr.x, prev.x - 5.8, Math.min(1, dt * 26));
        curr.y = lerp(
          curr.y,
          prev.y + wave + (st === 'PLAYING' ? -sim.birdVy * 0.0065 : 0),
          Math.min(1, dt * 18)
        );
      }

      // Particles
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const pt = sim.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          sim.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (pt.shape === 'confetti') {
          pt.vy += 320 * dt;
          pt.vx *= 0.985;
        } else if (pt.shape === 'feather') {
          pt.vy += 65 * dt;
          pt.vx += Math.sin(sim.time * 9 + pt.rotation) * 45 * dt;
          pt.vx *= 0.96;
        } else if (pt.shape === 'star') {
          pt.vy += 190 * dt;
        }
        pt.rotation += pt.vRot * dt;
      }

      // Shockwaves
      for (let i = sim.shockwaves.length - 1; i >= 0; i--) {
        const sw = sim.shockwaves[i];
        sw.life += dt;
        if (sw.life >= sw.maxLife) {
          sim.shockwaves.splice(i, 1);
          continue;
        }
        const t = 1 - Math.pow(1 - sw.life / sw.maxLife, 3);
        sw.radius = lerp(8, sw.maxRadius, t);
      }

      // Floating texts
      for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
        const ft = sim.floatingTexts[i];
        ft.life += dt;
        if (ft.life >= ft.maxLife) {
          sim.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
        ft.vy *= 0.95;
      }
    };

    const drawStar = (x: number, y: number, r: number, color: string, rot: number, alpha: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const outerA = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const innerA = outerA + Math.PI / 5;
        if (i === 0) ctx.moveTo(Math.cos(outerA) * r, Math.sin(outerA) * r);
        else ctx.lineTo(Math.cos(outerA) * r, Math.sin(outerA) * r);
        ctx.lineTo(Math.cos(innerA) * (r * 0.45), Math.sin(innerA) * (r * 0.45));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawBoneIcon = (
      cx: number,
      cy: number,
      scale: number,
      fillTop: string,
      fillBottom: string,
      stroke: string,
      gloss = true
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const bGrad = ctx.createLinearGradient(0, -9, 0, 9);
      bGrad.addColorStop(0, fillTop);
      bGrad.addColorStop(1, fillBottom);
      ctx.fillStyle = bGrad;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.1;

      const knobs = [
        [-12, -4.6],
        [-12, 4.6],
        [12, -4.6],
        [12, 4.6],
      ];
      for (const [kx, ky] of knobs) {
        ctx.beginPath();
        ctx.arc(kx, ky, 4.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      drawRoundedRectPath(ctx, -12.2, -4.2, 24.4, 8.4, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -4.3);
      ctx.lineTo(8, -4.3);
      ctx.moveTo(-8, 4.3);
      ctx.lineTo(8, 4.3);
      ctx.stroke();

      if (gloss) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-8.5, -1.8);
        ctx.lineTo(8.5, -1.8);
        ctx.stroke();
      }
      ctx.restore();
    };

    /** Seamless mirror-tiled horizontal scrolling with subtle vertical camera parallax */
    const drawMirroredBackdrop = (
      img: HTMLImageElement,
      alpha: number,
      w: number,
      playH: number,
      camParallaxY: number
    ) => {
      if (alpha <= 0.01) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;

      // Overscan vertically to allow smooth 3D camera pitch parallax without edge gaps
      const drawH = playH + 44;
      const drawW = Math.max(w * 0.9, (iw / ih) * drawH);
      const cycleW = drawW * 2;
      const offset = ((sim.scrollBg % cycleW) + cycleW) % cycleW;
      const drawY = -20 + camParallaxY;

      ctx.save();
      ctx.globalAlpha = alpha;
      let startX = -offset;
      let tileIndex = 0;
      while (startX > 0) {
        startX -= drawW;
        tileIndex++;
      }
      for (let x = startX; x < w + drawW; x += drawW) {
        const flipped = tileIndex % 2 === 1;
        if (flipped) {
          ctx.save();
          ctx.translate(x + drawW, drawY);
          ctx.scale(-1, 1);
          ctx.drawImage(img, 0, 0, drawW + 1, drawH);
          ctx.restore();
        } else {
          ctx.drawImage(img, x, drawY, drawW + 1, drawH);
        }
        tileIndex++;
      }
      ctx.restore();
    };

    /** Draw a stylized silhouetted tropical palm tree swaying gently in the coastal breeze */
    const drawPalmSilhouette = (
      baseX: number,
      baseY: number,
      height: number,
      lean: number,
      sway: number,
      color: string
    ) => {
      const topX = baseX + lean + sway * 5;
      const topY = baseY - height;
      const ctrlX = baseX + lean * 0.35 + sway * 2;
      const ctrlY = baseY - height * 0.55;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, height * 0.085);
      ctx.beginPath();
      ctx.moveTo(baseX, baseY + 3);
      ctx.quadraticCurveTo(ctrlX, ctrlY, topX, topY);
      ctx.stroke();

      // Tapered upper trunk
      ctx.lineWidth = Math.max(2, height * 0.05);
      ctx.beginPath();
      ctx.moveTo(ctrlX, ctrlY);
      ctx.lineTo(topX, topY);
      ctx.stroke();

      // 6 sweeping arched palm fronds
      const frondAngles = [-2.55, -2.05, -1.35, -0.55, 0.05, 0.52];
      const frondLen = height * 0.48;
      ctx.fillStyle = color;
      for (let f = 0; f < frondAngles.length; f++) {
        const a = frondAngles[f] + sway * 0.08 * (f % 2 === 0 ? 1 : -0.6);
        const fx = topX + Math.cos(a) * frondLen;
        const fy = topY + Math.sin(a) * frondLen + frondLen * 0.24;
        const mx = topX + Math.cos(a) * (frondLen * 0.52);
        const my = topY + Math.sin(a) * (frondLen * 0.52) - frondLen * 0.14;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(mx, my, fx, fy);
        ctx.quadraticCurveTo(mx, my + Math.max(3.5, frondLen * 0.17), topX, topY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    const drawScenery = (rig: LightingRig, w: number, playH: number) => {
      // Subtle 3D vertical camera parallax tied to the corgi's altitude
      const normY = (sim.birdY / Math.max(1, playH)) - 0.5;
      const camParallaxY = Math.max(-14, Math.min(14, -normY * 22));

      // Fallback rich GTA sunset gradient while high-res backdrops load
      const fallback = ctx.createLinearGradient(0, 0, 0, playH);
      fallback.addColorStop(0, '#2B1B4D');
      fallback.addColorStop(0.45, '#B84A6A');
      fallback.addColorStop(0.8, '#F69D5C');
      fallback.addColorStop(1, '#1E3A5F');
      ctx.fillStyle = fallback;
      ctx.fillRect(0, 0, w, playH + 4);

      // Cross-faded next-gen GTA 6 coastal panoramas
      (['morning', 'sunset', 'starlight'] as ResolvedSkyTheme[]).forEach((key) => {
        const img = bgImagesRef.current[key];
        const weight = sim.themeWeights[key];
        if (bgLoadedRef.current[key] && img && weight > 0.01) {
          drawMirroredBackdrop(img, weight, w, playH, camParallaxY);
        }
      });

      // Additive HDR lighting pass (bloom, anamorphic lens flare, volumetric god rays, night searchlights)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const bx = w * rig.bloomX;
      const by = playH * rig.bloomY + camParallaxY * 0.6;
      const bloomR = Math.max(w, playH) * 0.52;
      const bloom = ctx.createRadialGradient(bx, by, 8, bx, by, bloomR);
      bloom.addColorStop(0, rgba(rig.bloomColor, rig.bloomStrength * 1.15));
      bloom.addColorStop(0.38, rgba(rig.bloomColor, rig.bloomStrength * 0.42));
      bloom.addColorStop(1, rgba(rig.bloomColor, 0));
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, w, playH);

      // Subtle GTA 6 cinematic horizontal anamorphic lens flare streak
      const flareW = Math.min(w * 0.72, 620);
      const flareH = 26;
      const flareGrad = ctx.createLinearGradient(bx - flareW * 0.5, by, bx + flareW * 0.5, by);
      flareGrad.addColorStop(0, rgba(rig.bloomColor, 0));
      flareGrad.addColorStop(0.35, rgba(rig.bloomColor, rig.bloomStrength * 0.25));
      flareGrad.addColorStop(0.5, rgba([255, 252, 240], rig.bloomStrength * 0.62));
      flareGrad.addColorStop(0.65, rgba(rig.bloomColor, rig.bloomStrength * 0.25));
      flareGrad.addColorStop(1, rgba(rig.bloomColor, 0));
      ctx.fillStyle = flareGrad;
      ctx.fillRect(bx - flareW * 0.5, by - flareH * 0.5, flareW, flareH);

      // Two subtle optical bokeh/iris lens ghosts opposing the sun/moon axis
      const cx = w * 0.5;
      const cy = playH * 0.5;
      const g1x = cx + (cx - bx) * 0.35;
      const g1y = cy + (cy - by) * 0.35;
      const g1 = ctx.createRadialGradient(g1x, g1y, 2, g1x, g1y, 34);
      g1.addColorStop(0, rgba(rig.rimColor, 0.08));
      g1.addColorStop(0.7, rgba(rig.bloomColor, 0.06));
      g1.addColorStop(1, rgba(rig.bloomColor, 0));
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(g1x, g1y, 34, 0, Math.PI * 2);
      ctx.fill();

      // Animated volumetric diagonal god rays / crepuscular shafts
      const rayCount = 5;
      for (let i = 0; i < rayCount; i++) {
        const drift = Math.sin(sim.time * 0.28 + i * 1.45) * 62;
        const rx = w * (0.14 + i * 0.2) + drift;
        const rw = 64 + (i % 2) * 58;
        const rGrad = ctx.createLinearGradient(rx, 0, rx - playH * 0.38, playH);
        rGrad.addColorStop(0, rgba(rig.rayColor, rig.rayOpacity * 1.05));
        rGrad.addColorStop(0.6, rgba(rig.rayColor, rig.rayOpacity * 0.35));
        rGrad.addColorStop(1, rgba(rig.rayColor, 0));
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.moveTo(rx, -10);
        ctx.lineTo(rx + rw, -10);
        ctx.lineTo(rx + rw - playH * 0.44, playH + 10);
        ctx.lineTo(rx - playH * 0.3, playH + 10);
        ctx.closePath();
        ctx.fill();
      }

      // Sweeping distant Vice City skyline searchlights during Night mode
      const nightW = sim.themeWeights.starlight;
      if (nightW > 0.05) {
        const beams = [
          { x: w * 0.22, speed: 0.55, phase: 0, color: [96, 232, 255] as [number, number, number] },
          { x: w * 0.58, speed: 0.42, phase: 2.1, color: [255, 118, 198] as [number, number, number] },
          { x: w * 0.82, speed: 0.62, phase: 4.0, color: [255, 224, 156] as [number, number, number] },
        ];
        for (const b of beams) {
          const angle = Math.sin(sim.time * b.speed + b.phase) * 0.34;
          const beamLen = playH * 0.85;
          const topX = b.x + Math.sin(angle) * beamLen;
          const topY = playH - Math.cos(angle) * beamLen;
          const bGrad = ctx.createLinearGradient(b.x, playH, topX, topY);
          bGrad.addColorStop(0, rgba(b.color, 0.22 * nightW));
          bGrad.addColorStop(0.55, rgba(b.color, 0.08 * nightW));
          bGrad.addColorStop(1, rgba(b.color, 0));
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.moveTo(b.x - 6, playH);
          ctx.lineTo(b.x + 6, playH);
          ctx.lineTo(topX + 48, topY);
          ctx.lineTo(topX - 48, topY);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // Gliding distant coastal seagulls in Day & Sunset skies
      const daySunsetW = Math.min(1, sim.themeWeights.morning + sim.themeWeights.sunset);
      if (daySunsetW > 0.1) {
        ctx.save();
        ctx.strokeStyle = `rgba(22, 18, 32, ${0.42 * daySunsetW})`;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        for (let b = 0; b < 5; b++) {
          const bxBird = w - (((sim.time * (22 + b * 5) + b * 270) % (w + 180)) - 90);
          const byBird = playH * (0.16 + (b % 3) * 0.09) + Math.sin(sim.time * 1.4 + b * 2.2) * 14;
          const flap = Math.sin(sim.time * (5.2 + b * 0.6) + b) * 4.2;
          const span = 6.5 + (b % 2) * 2.5;
          ctx.beginPath();
          ctx.moveTo(bxBird - span, byBird - flap);
          ctx.quadraticCurveTo(bxBird - span * 0.4, byBird - 3, bxBird, byBird);
          ctx.quadraticCurveTo(bxBird + span * 0.4, byBird - 3, bxBird + span, byBird - flap);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Subtle global contrast wash so gameplay obstacles & corgi pop with razor clarity
      if (rig.ambientDarken > 0.01) {
        ctx.fillStyle = `rgba(10, 14, 28, ${rig.ambientDarken * 0.72})`;
        ctx.fillRect(0, 0, w, playH);
      }

      // Warm humid coastal horizon haze separating the distant bay from foreground boulevard palms
      const mistH = Math.min(118, playH * 0.22);
      const mist = ctx.createLinearGradient(0, playH - mistH, 0, playH);
      mist.addColorStop(0, rgba(rig.mistColor, 0));
      mist.addColorStop(0.68, rgba(rig.mistColor, rig.mistOpacity * 0.55));
      mist.addColorStop(1, rgba(rig.mistColor, rig.mistOpacity * 0.92));
      ctx.fillStyle = mist;
      ctx.fillRect(0, playH - mistH, w, mistH);

      // Midground scrolling tropical palm tree silhouettes along the oceanfront promenade
      const palmSpan = 165;
      const palmOff = ((sim.scrollPine % palmSpan) + palmSpan) % palmSpan;
      const palmColor = rgba(rig.pineColor, 0.86);
      const breeze = Math.sin(sim.time * 1.85);
      for (let i = -1; i <= Math.ceil(w / palmSpan) + 2; i++) {
        const px = i * palmSpan - palmOff;
        const hash = Math.abs(Math.sin(i * 19.31 + 2.7));
        const pH = 44 + hash * 42;
        const lean = (hash - 0.5) * 26;
        drawPalmSilhouette(px, playH, pH, lean, breeze + Math.sin(i) * 0.35, palmColor);
      }

      // Soft warm/neon streetlamp halos lining the Ocean Drive boardwalk
      const lampSpan = 220;
      const lampOff = ((sim.scrollGround * 0.62) % lampSpan + lampSpan) % lampSpan;
      const lampGlowStrength = 0.22 + sim.themeWeights.sunset * 0.28 + sim.themeWeights.starlight * 0.45;
      const lampColor: [number, number, number] =
        sim.themeWeights.starlight > 0.45 ? [255, 198, 128] : [255, 226, 168];
      for (let x = -lampOff - lampSpan; x <= w + lampSpan; x += lampSpan) {
        const lx = x + 90;
        const ly = playH - 26;
        ctx.fillStyle = 'rgba(18, 22, 32, 0.72)';
        ctx.fillRect(lx - 1.5, ly, 3, 28);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, 34);
        lg.addColorStop(0, rgba([255, 252, 236], lampGlowStrength * 1.2));
        lg.addColorStop(0.35, rgba(lampColor, lampGlowStrength * 0.6));
        lg.addColorStop(1, rgba(lampColor, 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating golden dust motes / sunlit sea-spray / glowing tropical embers
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const m of sim.motes) {
        const pulse = 0.28 + 0.72 * Math.sin(sim.time * m.speed + m.phase);
        const mg = ctx.createRadialGradient(m.x, m.y, 0.2, m.x, m.y, m.r * 3.8);
        mg.addColorStop(0, rgba(rig.moteColor, 0.78 * pulse));
        mg.addColorStop(1, rgba(rig.moteColor, 0));
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawPillar = (p: Pillar, playH: number, rig: LightingRig) => {
      const sprite = obstacleSpriteRef.current;
      const rects = getObstacleRects(p, playH);

      const drawPhotoObstacle = (
        rx: number,
        ry: number,
        rw: number,
        rh: number,
        rotated180: boolean
      ) => {
        if (rh <= 2 || rw <= 2) return;

        ctx.save();
        ctx.translate(rx + rw * 0.5, ry + rh * 0.5);
        if (rotated180) {
          ctx.rotate(Math.PI);
        }

        if (sprite) {
          // 1. Grounded pre-baked directional drop shadow (60fps-fast on every device)
          if (sprite.shadowCanvas) {
            const ox = rotated180 ? -7 : 7;
            const oy = rotated180 ? -5 : 5;
            ctx.drawImage(sprite.shadowCanvas, -rw * 0.5 + ox, -rh * 0.5 + oy, rw, rh);
          }
          // 2. Subtle HDR backlit rim-light edge facing the sun/neon skyline
          if (sprite.rimCanvas) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = 0.55;
            const rox = rotated180 ? 3 : -3;
            const roy = rotated180 ? 2 : -2;
            ctx.drawImage(sprite.rimCanvas, -rw * 0.5 + rox, -rh * 0.5 + roy, rw, rh);
            ctx.restore();
          }
          // 3. Crisp unstretched photo cutout
          ctx.drawImage(sprite.canvas, -rw * 0.5, -rh * 0.5, rw, rh);
        } else {
          ctx.fillStyle = rgba(rig.pineColor, 0.78);
          drawRoundedRectPath(ctx, -rw * 0.35, -rh * 0.5, rw * 0.7, rh, 12);
          ctx.fill();
        }
        ctx.restore();
      };

      // Upper obstacle: randomly 0° straight or 180° upside down
      drawPhotoObstacle(
        rects.top.x,
        rects.top.y,
        rects.top.w,
        rects.top.h,
        p.topRotated180
      );

      // Lower obstacle: ALWAYS 0° straight and upright (never rotated or flipped)
      drawPhotoObstacle(
        rects.bottom.x,
        rects.bottom.y,
        rects.bottom.w,
        rects.bottom.h,
        false
      );

      // Floating glowing golden bonus dog treat
      if (p.treat && !p.treat.collected) {
        const tx = p.x;
        const ty = p.gapY + p.treat.offsetY + Math.sin(p.treat.phase) * 7;
        const pulse = 1 + Math.sin(p.treat.phase * 1.6) * 0.09;

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 38);
        glow.addColorStop(0, 'rgba(255, 251, 200, 0.92)');
        glow.addColorStop(0.42, 'rgba(251, 191, 36, 0.42)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(tx, ty, 38, 0, Math.PI * 2);
        ctx.fill();

        for (let s = 0; s < 3; s++) {
          const sa = p.treat.phase * 0.9 + (s * Math.PI * 2) / 3;
          const sx = tx + Math.cos(sa) * 20;
          const sy = ty + Math.sin(sa) * 14;
          drawStar(sx, sy, 3.2, '#FEF9C3', sa, 0.85);
        }
        ctx.restore();

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(Math.sin(p.treat.phase * 0.9) * 0.22);
        ctx.scale(pulse, pulse);
        drawBoneIcon(0, 0, 1.12, '#FEF08A', '#F59E0B', '#78350F', true);
        ctx.restore();
      }
    };

    /** Sleek GTA 6 wet-asphalt Ocean Drive boulevard with real-time reflections & specular pools */
    const drawGround = (rig: LightingRig, w: number, h: number, playH: number) => {
      const curbH = 14;
      const roadY = playH + curbH;
      const roadH = Math.max(10, h - roadY);
      const sunsetW = sim.themeWeights.sunset;
      const nightW = sim.themeWeights.starlight;
      const sprite = obstacleSpriteRef.current;

      // 1. Deep glossy rain-kissed asphalt base gradient
      const roadGrad = ctx.createLinearGradient(0, roadY, 0, h);
      roadGrad.addColorStop(
        0,
        nightW > 0.5 ? '#121826' : sunsetW > 0.5 ? '#261D2C' : '#2E3A44'
      );
      roadGrad.addColorStop(
        0.55,
        nightW > 0.5 ? '#0B0F1A' : sunsetW > 0.5 ? '#1A1320' : '#202A33'
      );
      roadGrad.addColorStop(1, '#090C12');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(0, roadY, w, roadH);

      // 2. Ray-traced style sky & neon ambient sheen across the wet boulevard
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const skySheen = ctx.createLinearGradient(0, roadY, 0, h);
      skySheen.addColorStop(0, rgba(rig.bloomColor, 0.28 + sunsetW * 0.14));
      skySheen.addColorStop(0.5, rgba(rig.mistColor, 0.12 + nightW * 0.1));
      skySheen.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = skySheen;
      ctx.fillRect(0, roadY, w, roadH);

      // Scrolling neon & streetlamp specular reflection streaks on damp pavement
      const lampSpan = 220;
      const lampOff = ((sim.scrollGround * 0.62) % lampSpan + lampSpan) % lampSpan;
      for (let x = -lampOff - lampSpan; x <= w + lampSpan; x += lampSpan) {
        const lx = x + 90;
        const poolCol: [number, number, number] =
          nightW > 0.45
            ? (Math.round(x / lampSpan) % 2 === 0 ? [255, 118, 198] : [88, 234, 255])
            : [255, 196, 128];
        const pg = ctx.createRadialGradient(lx, roadY + 12, 2, lx, roadY + 26, 78);
        pg.addColorStop(0, rgba(poolCol, 0.24 + nightW * 0.24 + sunsetW * 0.16));
        pg.addColorStop(1, rgba(poolCol, 0));
        ctx.fillStyle = pg;
        ctx.fillRect(lx - 78, roadY, 156, roadH);
      }
      ctx.restore();

      // 3. Real-time inverted wet-pavement reflection of every passing lower photo obstacle!
      if (sprite) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, roadY, w, roadH);
        ctx.clip();
        for (const p of sim.pillars) {
          const rects = getObstacleRects(p, playH);
          if (rects.bottom.h <= 4) continue;
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.translate(rects.bottom.x + rects.bottom.w * 0.5, roadY);
          ctx.scale(1, -0.36); // foreshortened vertical wet-surface reflection
          ctx.drawImage(
            sprite.canvas,
            -rects.bottom.w * 0.5,
            -rects.bottom.h,
            rects.bottom.w,
            rects.bottom.h
          );
          ctx.restore();
        }
        ctx.restore();
      }

      // 4. Crisp scrolling boulevard dashed lane markings
      const dashSpan = 88;
      const gOff = ((sim.scrollGround % dashSpan) + dashSpan) % dashSpan;
      const lineY = roadY + Math.min(34, roadH * 0.48);
      ctx.fillStyle = `rgba(255, 224, 150, ${0.42 + sim.themeWeights.morning * 0.25})`;
      for (let x = -gOff - dashSpan; x <= w + dashSpan; x += dashSpan) {
        ctx.fillRect(x, lineY, 44, 4);
      }

      // Subtle horizontal wet ripple shimmer lines
      ctx.fillStyle = rgba(rig.rimColor, 0.08);
      for (let x = -gOff - dashSpan; x <= w + dashSpan; x += dashSpan * 0.5) {
        ctx.fillRect(x + 10, roadY + 8, 22, 1.5);
        ctx.fillRect(x + 28, roadY + 20, 16, 1.2);
      }

      // 5. Sleek sunlit coastal seawall / Ocean Drive promenade curb
      const curbGrad = ctx.createLinearGradient(0, playH, 0, roadY);
      curbGrad.addColorStop(0, nightW > 0.5 ? '#2D3A4F' : sunsetW > 0.5 ? '#6B4C58' : '#7FA08E');
      curbGrad.addColorStop(0.55, nightW > 0.5 ? '#1B2434' : sunsetW > 0.5 ? '#3C2A35' : '#435B52');
      curbGrad.addColorStop(1, '#10141D');
      ctx.fillStyle = curbGrad;
      ctx.fillRect(0, playH, w, curbH);

      // Expanding scrolling sidewalk expansion joints
      const tileW = 52;
      const tOff = ((sim.scrollGround % tileW) + tileW) % tileW;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      for (let x = -tOff - tileW; x <= w + tileW; x += tileW) {
        ctx.fillRect(x, playH + 1, 2, curbH - 1);
      }

      // Glowing HDR top edge rim light (coral-gold at sunset, cyan-pink shimmer at night, crisp white in day)
      const rimEdge = ctx.createLinearGradient(0, 0, w, 0);
      if (nightW > 0.45) {
        rimEdge.addColorStop(0, 'rgba(96, 232, 255, 0.72)');
        rimEdge.addColorStop(0.5, 'rgba(255, 118, 198, 0.72)');
        rimEdge.addColorStop(1, 'rgba(96, 232, 255, 0.72)');
      } else {
        rimEdge.addColorStop(0, rgba(rig.rimColor, 0.65));
        rimEdge.addColorStop(0.5, rgba(rig.bloomColor, 0.85));
        rimEdge.addColorStop(1, rgba(rig.rimColor, 0.65));
      }
      ctx.fillStyle = rimEdge;
      ctx.fillRect(0, playH, w, 2.5);

      // Soft ambient occlusion shadow under curb onto asphalt
      const ao = ctx.createLinearGradient(0, roadY, 0, roadY + 11);
      ao.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
      ao.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ao;
      ctx.fillRect(0, roadY, w, 11);

      // Grounded dark contact shadow along lower photo obstacle bases
      for (const p of sim.pillars) {
        const rects = getObstacleRects(p, playH);
        const shadowW = Math.max(44, rects.bottom.w * 0.48);
        const sg = ctx.createRadialGradient(p.x + 4, playH + 3, 4, p.x + 4, playH + 3, shadowW);
        sg.addColorStop(0, 'rgba(4, 8, 16, 0.62)');
        sg.addColorStop(1, 'rgba(4, 8, 16, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(p.x - shadowW, playH - 2, shadowW * 2 + 8, 16);
      }

      // Dynamic ground shadow + soft golden bounce directly below the corgi
      const altitude = Math.max(0, playH - sim.birdY);
      const factor = Math.max(0.22, 1 - altitude / (playH * 0.95));
      ctx.save();
      ctx.fillStyle = `rgba(4, 8, 16, ${0.52 * factor})`;
      ctx.beginPath();
      ctx.ellipse(sim.birdX, playH + 7, CORGI_RADIUS * 1.18 * factor, 6 * factor, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawCorgi = (rig: LightingRig) => {
      // Soft glowing slipstream air trail
      if (sim.trail.length > 2) {
        ctx.save();
        for (let i = 1; i < sim.trail.length; i++) {
          const p0 = sim.trail[i - 1];
          const p1 = sim.trail[i];
          if (p1.alpha <= 0.01) continue;
          const w = (1 - i / sim.trail.length) * 14;
          ctx.strokeStyle = rgba(rig.rimColor, p1.alpha * 0.32);
          ctx.lineWidth = w;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Flowing tapered silk hero cape / scarf behind corgi
      if (sim.scarfPoints.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Soft shadow
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.3)';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.moveTo(sim.scarfPoints[0].x + 2, sim.scarfPoints[0].y + 5);
        for (let i = 1; i < sim.scarfPoints.length; i++) {
          ctx.lineTo(sim.scarfPoints[i].x + 2, sim.scarfPoints[i].y + 5);
        }
        ctx.stroke();

        // Dark crimson outline
        ctx.strokeStyle = '#6B1414';
        ctx.lineWidth = 12.5;
        ctx.beginPath();
        ctx.moveTo(sim.scarfPoints[0].x, sim.scarfPoints[0].y);
        for (let i = 1; i < sim.scarfPoints.length; i++) {
          ctx.lineTo(sim.scarfPoints[i].x, sim.scarfPoints[i].y);
        }
        ctx.stroke();

        // Vivid sunlit silk red fill
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 8;
        ctx.stroke();

        // Bright gold trim stripe
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(sim.birdX, sim.birdY);

      // Subtle radiant hero aura behind the corgi so it always pops against mountains
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const aura = ctx.createRadialGradient(0, 0, CORGI_RADIUS * 0.5, 0, 0, CORGI_RADIUS * 2.05);
      aura.addColorStop(0, rgba(rig.rimColor, 0.34));
      aura.addColorStop(1, rgba(rig.rimColor, 0));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, CORGI_RADIUS * 2.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.rotate(sim.birdRot);
      ctx.scale(sim.squashX, sim.squashY);

      // Soft ambient drop shadow
      ctx.fillStyle = 'rgba(10, 18, 32, 0.32)';
      ctx.beginPath();
      ctx.ellipse(4, 7, CORGI_RADIUS + 3, CORGI_RADIUS + 1, 0, 0, Math.PI * 2);
      ctx.fill();

      // Back fluttering wing (slightly darker for 3D depth)
      const wingFlap = Math.sin(sim.wingPhase);
      ctx.save();
      ctx.translate(-8, -6);
      ctx.rotate(-0.45 + wingFlap * 0.65);
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-11, -4, 16, 9, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Corgi portrait clipped inside crisp circular medallion
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, CORGI_RADIUS, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      if (corgiLoadedRef.current && corgiImgRef.current) {
        const img = corgiImgRef.current;
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const cropSize = Math.min(iw, ih) * 0.86;
        const sx = (iw - cropSize) * 0.52;
        const sy = Math.max(0, (ih - cropSize) * 0.14);
        ctx.drawImage(
          img,
          sx,
          sy,
          cropSize,
          cropSize,
          -CORGI_RADIUS - 1,
          -CORGI_RADIUS - 1,
          (CORGI_RADIUS + 1) * 2,
          (CORGI_RADIUS + 1) * 2
        );
      } else {
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(-CORGI_RADIUS, -CORGI_RADIUS, CORGI_RADIUS * 2, CORGI_RADIUS * 2);
      }

      // Subtle glossy dome highlight & lower inner shade for 3D medallion look
      const gloss = ctx.createLinearGradient(0, -CORGI_RADIUS, 0, CORGI_RADIUS);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.38)');
      gloss.addColorStop(0.4, 'rgba(255, 255, 255, 0)');
      gloss.addColorStop(0.78, 'rgba(30, 15, 5, 0)');
      gloss.addColorStop(1, 'rgba(30, 15, 5, 0.28)');
      ctx.fillStyle = gloss;
      ctx.fillRect(-CORGI_RADIUS, -CORGI_RADIUS, CORGI_RADIUS * 2, CORGI_RADIUS * 2);
      ctx.restore();

      // Brushed metallic gold medallion ring
      const ringGrad = ctx.createLinearGradient(-CORGI_RADIUS, -CORGI_RADIUS, CORGI_RADIUS, CORGI_RADIUS);
      ringGrad.addColorStop(0, '#FEF08A');
      ringGrad.addColorStop(0.35, '#F59E0B');
      ringGrad.addColorStop(0.7, '#FDE047');
      ringGrad.addColorStop(1, '#B45309');
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(0, 0, CORGI_RADIUS, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp dark outer rim for unmistakable edge separation
      ctx.strokeStyle = '#3B1805';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, CORGI_RADIUS + 2.3, 0, Math.PI * 2);
      ctx.stroke();

      // Front multi-feathered angel wing with shading
      ctx.save();
      ctx.translate(-15, 6);
      ctx.rotate(-0.12 - wingFlap * 0.76);
      const wGrad = ctx.createLinearGradient(0, -10, -24, 10);
      wGrad.addColorStop(0, '#FFFFFF');
      wGrad.addColorStop(0.7, '#F1F5F9');
      wGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = wGrad;
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(5, -1);
      ctx.bezierCurveTo(-6, -14, -29, -11, -26, 2);
      ctx.bezierCurveTo(-24, 11, -8, 12, 5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-18, -2);
      ctx.moveTo(-4, 3);
      ctx.lineTo(-16, 6);
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Comical spinning dizzy stars orbiting above the corgi when crashed!
      if (stateRef.current === 'GAME_OVER') {
        for (let i = 0; i < 3; i++) {
          const a = sim.time * 5.2 + (i * Math.PI * 2) / 3;
          const sx = sim.birdX + Math.cos(a) * 28;
          const sy = sim.birdY - CORGI_RADIUS - 12 + Math.sin(a) * 7;
          drawStar(sx, sy, 6.2, i === 1 ? '#FFFFFF' : '#FDE047', a * 1.5, 0.96);
        }
      }
    };

    const render = () => {
      const w = sim.width;
      const h = sim.height;
      const playH = Math.max(300, h - GROUND_HEIGHT);
      const rig = sim.rig;

      ctx.save();
      if (sim.shakeTime > 0) {
        const mag = sim.shakeIntensity * Math.pow(sim.shakeTime / 0.42, 1.5);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      drawScenery(rig, w, playH);

      for (const p of sim.pillars) {
        drawPillar(p, playH, rig);
      }

      drawGround(rig, w, h, playH);

      // Expanding impact / flap / bonus shockwaves
      for (const sw of sim.shockwaves) {
        const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.5, 5 * alpha);
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const pt of sim.particles) {
        const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        if (pt.shape === 'star') {
          drawStar(pt.x, pt.y, pt.size, pt.color, pt.rotation, alpha);
        } else if (pt.shape === 'confetti') {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rotation);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.3, pt.size, pt.size * 0.6);
          ctx.restore();
        } else if (pt.shape === 'feather') {
          ctx.save();
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rotation);
          ctx.globalAlpha = alpha * 0.92;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 1.1, pt.size * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = alpha * 0.82;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (0.55 + alpha * 0.55), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      drawCorgi(rig);

      // Filmic GTA 6 HDR color-grade edge tint & cinematic vignette
      const vigStrength = stateRef.current === 'GAME_OVER' ? 0.52 : 0.36;
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.46,
        Math.min(w, h) * 0.32,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.78
      );
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, `rgba(10, 8, 22, ${vigStrength})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Subtle dramatic warm-magenta / cool-cyan GTA crash flash pulse
      if (sim.flashAlpha > 0.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255, 84, 148, ${sim.flashAlpha * 0.32})`;
        ctx.fillRect(-10, -10, w * 0.52, h + 20);
        ctx.fillStyle = `rgba(64, 224, 255, ${sim.flashAlpha * 0.28})`;
        ctx.fillRect(w * 0.48, -10, w * 0.54, h + 20);
        ctx.restore();
      }

      // Floating comic quips
      for (const ft of sim.floatingTexts) {
        const progress = ft.life / ft.maxLife;
        const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
        const popScale =
          progress < 0.14
            ? lerp(0.45, 1.18, progress / 0.14)
            : lerp(1.18, 1, Math.min(1, (progress - 0.14) / 0.2));

        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(ft.scale * popScale, ft.scale * popScale);
        ctx.globalAlpha = alpha;
        ctx.font = '700 22px "Fredoka", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20, 14, 12, 0.92)';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }

      // Brief impact flash on crash
      if (sim.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 250, 235, ${sim.flashAlpha})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      update(dt);
      render();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientationChange);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleResize);
      }
    };
  }, []);

  const supportsPointer = typeof window !== 'undefined' && 'PointerEvent' in window;

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // Ignore secondary right-clicks on desktop mouse
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (gameState === 'READY' || gameState === 'PLAYING') {
      e.preventDefault();
      triggerFlap();
    }
  };

  // Legacy fallbacks for older iOS Safari (< 13) or embedded WebViews without PointerEvent
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (supportsPointer) return;
    if (gameState === 'READY' || gameState === 'PLAYING') {
      e.preventDefault();
      triggerFlap();
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (supportsPointer || e.button !== 0) return;
    if (gameState === 'READY' || gameState === 'PLAYING') {
      e.preventDefault();
      triggerFlap();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onTouchStart={handleTouchStart}
      onMouseDown={handleMouseDown}
      className="fixed inset-0 w-full app-viewport block touch-none cursor-pointer"
      aria-label="Flappy Dgesh game canvas"
    />
  );
};
