export type GameState = 'TITLE_MENU' | 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Difficulty = 'chill' | 'classic' | 'turbo';

export type SkyThemeId = 'auto' | 'morning' | 'sunset' | 'starlight';

export type ResolvedSkyTheme = 'morning' | 'sunset' | 'starlight';

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold' | 'platinum';

export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  subtitle: string;
  gravity: number;
  flapVelocity: number;
  maxFallSpeed: number;
  baseSpeed: number;
  maxSpeed: number;
  speedRampPerPoint: number;
  pillarGap: number;
  minGap: number;
  pillarSpacing: number;
  pillarWidth: number;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  chill: {
    id: 'chill',
    label: 'Chill',
    subtitle: 'Wider gaps, gentle glide',
    gravity: 1120,
    flapVelocity: -390,
    maxFallSpeed: 560,
    baseSpeed: 195,
    maxSpeed: 280,
    speedRampPerPoint: 2.0,
    pillarGap: 205,
    minGap: 168,
    pillarSpacing: 325,
    pillarWidth: 74,
  },
  classic: {
    id: 'classic',
    label: 'Classic',
    subtitle: 'Balanced arcade bounce',
    gravity: 1380,
    flapVelocity: -435,
    maxFallSpeed: 640,
    baseSpeed: 235,
    maxSpeed: 345,
    speedRampPerPoint: 2.5,
    pillarGap: 172,
    minGap: 140,
    pillarSpacing: 295,
    pillarWidth: 76,
  },
  turbo: {
    id: 'turbo',
    label: 'Turbo',
    subtitle: 'Fast wings, tight squeezes',
    gravity: 1640,
    flapVelocity: -475,
    maxFallSpeed: 720,
    baseSpeed: 285,
    maxSpeed: 410,
    speedRampPerPoint: 3.0,
    pillarGap: 150,
    minGap: 124,
    pillarSpacing: 270,
    pillarWidth: 78,
  },
};

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  treats: number;
  difficulty: Difficulty;
  date: string;
  isRival?: boolean;
}

export interface RunSummary {
  score: number;
  treats: number;
  bestScore: number;
  isNewBest: boolean;
  difficulty: Difficulty;
  medal: MedalTier;
}

export function getMedalTier(score: number): MedalTier {
  if (score >= 45) return 'platinum';
  if (score >= 25) return 'gold';
  if (score >= 12) return 'silver';
  if (score >= 5) return 'bronze';
  return 'none';
}

export const MEDAL_META: Record<
  Exclude<MedalTier, 'none'>,
  { label: string; color: string; bg: string; ring: string }
> = {
  bronze: {
    label: 'Bronze',
    color: '#9A3412',
    bg: '#FED7AA',
    ring: '#EA580C',
  },
  silver: {
    label: 'Silver',
    color: '#334155',
    bg: '#E2E8F0',
    ring: '#64748B',
  },
  gold: {
    label: 'Gold',
    color: '#854D0E',
    bg: '#FEF08A',
    ring: '#EAB308',
  },
  platinum: {
    label: 'Platinum',
    color: '#0E7490',
    bg: '#CFFAFE',
    ring: '#06B6D4',
  },
};

export const CORGI_IMAGE_PATH = '/assets/aistudio/image_aa19029d.png';
export const OBSTACLE_IMAGE_PATH = '/assets/aistudio/image_d656f6f6.png';

export const MOUNTAIN_BACKDROPS: Record<ResolvedSkyTheme, string> = {
  morning: '/src/assets/images/gta6_backdrop_day_1796546348027.jpg',
  sunset: '/src/assets/images/gta6_backdrop_sunset_1796546349005.jpg',
  starlight: '/src/assets/images/gta6_backdrop_night_1796546349511.jpg',
};

export const MILESTONE_QUIPS = [
  'very smug',
  'much glide',
  'heckin smooth',
  'goodest flyer',
  'aero loaf',
  'such zoom',
  'top bork',
  'pure grace',
];

export const TREAT_QUIPS = ['cronch! +2', 'yum! +2', 'snacc! +2', 'nom! +2'];

export const BONK_QUIPS = [
  'BONK!',
  'CLANG!',
  'OOF!',
  'SQUEAK!',
  'BORK?!',
  'TOO CHONK!',
  'MY SNOOT!',
  'WHOOPS!',
];
