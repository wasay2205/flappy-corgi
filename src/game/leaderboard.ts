import { Difficulty, LeaderboardEntry } from './types';

const STORAGE_KEY = 'flappy_corgi_leaderboard_v1';
const BEST_KEY = 'flappy_corgi_best_scores_v1';
const PLAYER_NAME_KEY = 'flappy_corgi_player_name_v1';
const MAX_ENTRIES = 25;

const DEFAULT_RIVALS: LeaderboardEntry[] = [
  {
    id: 'rival-1',
    name: 'Sir Loaf',
    score: 26,
    treats: 4,
    difficulty: 'classic',
    date: 'Park Champion',
    isRival: true,
  },
  {
    id: 'rival-2',
    name: 'Biscuit',
    score: 18,
    treats: 3,
    difficulty: 'classic',
    date: 'Park Rival',
    isRival: true,
  },
  {
    id: 'rival-3',
    name: 'Nugget',
    score: 14,
    treats: 2,
    difficulty: 'turbo',
    date: 'Park Rival',
    isRival: true,
  },
  {
    id: 'rival-4',
    name: 'Waffles',
    score: 11,
    treats: 2,
    difficulty: 'chill',
    date: 'Park Rival',
    isRival: true,
  },
  {
    id: 'rival-5',
    name: 'Pudding',
    score: 6,
    treats: 1,
    difficulty: 'classic',
    date: 'Park Rival',
    isRival: true,
  },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_RIVALS));
      return [...DEFAULT_RIVALS];
    }
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) return [...DEFAULT_RIVALS];
    return sortEntries(parsed);
  } catch {
    return [...DEFAULT_RIVALS];
  }
}

function sortEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.treats - a.treats;
  });
}

export function addLeaderboardScore(
  name: string,
  score: number,
  treats: number,
  difficulty: Difficulty
): { entries: LeaderboardEntry[]; newEntry: LeaderboardEntry; rank: number } {
  const cleanName = name.trim().slice(0, 18) || 'Good Boy';
  saveLastPlayerName(cleanName);

  const now = new Date();
  const formattedDate = now.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

  const newEntry: LeaderboardEntry = {
    id: `score-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    score,
    treats,
    difficulty,
    date: formattedDate,
    isRival: false,
  };

  const existing = loadLeaderboard();
  const updated = sortEntries([...existing, newEntry]).slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }

  const rank = updated.findIndex((item) => item.id === newEntry.id) + 1;
  return { entries: updated, newEntry, rank };
}

export function resetPlayerScores(): LeaderboardEntry[] {
  const fresh = [...DEFAULT_RIVALS];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    localStorage.removeItem(BEST_KEY);
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

export function getBestScore(difficulty: Difficulty): number {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Partial<Record<Difficulty, number>>;
    return typeof map[difficulty] === 'number' ? map[difficulty]! : 0;
  } catch {
    return 0;
  }
}

export function getOverallBestScore(): number {
  return Math.max(
    getBestScore('chill'),
    getBestScore('classic'),
    getBestScore('turbo')
  );
}

export function updateBestScore(difficulty: Difficulty, score: number): {
  bestScore: number;
  isNewBest: boolean;
} {
  const current = getBestScore(difficulty);
  if (score > current) {
    try {
      const raw = localStorage.getItem(BEST_KEY);
      const map = raw ? (JSON.parse(raw) as Partial<Record<Difficulty, number>>) : {};
      map[difficulty] = score;
      localStorage.setItem(BEST_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
    return { bestScore: score, isNewBest: true };
  }
  return { bestScore: current, isNewBest: false };
}

export function getLastPlayerName(): string {
  try {
    return localStorage.getItem(PLAYER_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastPlayerName(name: string): void {
  try {
    localStorage.setItem(PLAYER_NAME_KEY, name.trim().slice(0, 18));
  } catch {
    // Ignore storage errors
  }
}
