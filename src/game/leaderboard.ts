import { LeaderboardEntry } from './types';

export const LEADERBOARD_STORAGE_KEY = 'volt_breaker_leaderboard_v1';
export const MAX_LEADERBOARD_ENTRIES = 10;

export const SEED_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'seed-1', name: 'KAI', score: 24800, stage: 6, date: '2026-11-18', isSeed: true },
  { id: 'seed-2', name: 'VEX', score: 18450, stage: 5, date: '2026-11-22', isSeed: true },
  { id: 'seed-3', name: 'NOVA', score: 13200, stage: 4, date: '2026-12-01', isSeed: true },
  { id: 'seed-4', name: 'ZED', score: 8900, stage: 3, date: '2026-12-05', isSeed: true },
  { id: 'seed-5', name: 'LUX', score: 4600, stage: 2, date: '2026-12-09', isSeed: true },
];

export interface NameValidationResult {
  valid: boolean;
  cleaned: string;
  error: string | null;
}

export function validatePlayerName(raw: string): NameValidationResult {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _-]/g, '').toUpperCase();
  if (cleaned.length === 0) {
    return {
      valid: false,
      cleaned: '',
      error: 'Enter 1 to 12 characters for your pilot callsign.',
    };
  }
  if (cleaned.length > 12) {
    return {
      valid: false,
      cleaned: cleaned.slice(0, 12),
      error: 'Callsign must be 12 characters or fewer.',
    };
  }
  return { valid: true, cleaned, error: null };
}

export function sortAndCapLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.stage - a.stage;
    })
    .slice(0, MAX_LEADERBOARD_ENTRIES);
}

export function qualifiesForLeaderboard(
  score: number,
  entries: LeaderboardEntry[],
): boolean {
  if (score <= 0) return false;
  if (entries.length < MAX_LEADERBOARD_ENTRIES) return true;
  const sorted = sortAndCapLeaderboard(entries);
  const lowest = sorted[sorted.length - 1];
  return score > lowest.score;
}

export function addLeaderboardEntry(
  entries: LeaderboardEntry[],
  name: string,
  score: number,
  stage: number,
  dateStr?: string,
): { entries: LeaderboardEntry[]; added: LeaderboardEntry | null; error: string | null } {
  const validation = validatePlayerName(name);
  if (!validation.valid) {
    return { entries, added: null, error: validation.error };
  }

  const today = dateStr ?? new Date().toISOString().slice(0, 10);
  const newEntry: LeaderboardEntry = {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: validation.cleaned,
    score: Math.round(score),
    stage: Math.max(1, Math.round(stage)),
    date: today,
  };

  const next = sortAndCapLeaderboard([...entries, newEntry]);
  return { entries: next, added: newEntry, error: null };
}

export function loadLeaderboard(storage?: Storage): LeaderboardEntry[] {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target) return sortAndCapLeaderboard(SEED_LEADERBOARD);

  try {
    const raw = target.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) {
      return sortAndCapLeaderboard(SEED_LEADERBOARD);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return sortAndCapLeaderboard(SEED_LEADERBOARD);
    }
    const sanitized: LeaderboardEntry[] = parsed
      .filter(
        (item): item is LeaderboardEntry =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.score === 'number' &&
          typeof item.stage === 'number',
      )
      .map((item) => ({
        id: item.id,
        name: item.name.slice(0, 12),
        score: Math.max(0, Math.round(item.score)),
        stage: Math.max(1, Math.round(item.stage)),
        date: typeof item.date === 'string' ? item.date : '2026-12-14',
        isSeed: Boolean(item.isSeed),
      }));
    return sanitized.length > 0
      ? sortAndCapLeaderboard(sanitized)
      : sortAndCapLeaderboard(SEED_LEADERBOARD);
  } catch {
    return sortAndCapLeaderboard(SEED_LEADERBOARD);
  }
}

export function saveLeaderboard(
  entries: LeaderboardEntry[],
  storage?: Storage,
): LeaderboardEntry[] {
  const capped = sortAndCapLeaderboard(entries);
  const target =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (target) {
    try {
      target.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(capped));
    } catch {
      // Ignore quota errors
    }
  }
  return capped;
}

export function getBestScore(entries: LeaderboardEntry[]): number {
  if (entries.length === 0) return 0;
  return sortAndCapLeaderboard(entries)[0].score;
}
