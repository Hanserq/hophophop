export interface XpEvent {
  id: string;
  label: string;
  amount: number;
  at: number;
}

export interface StageHistory {
  passedOnce: boolean;
  failStreak: number;
  lastFailedHeadline?: string;
}

export interface PlayerProgress {
  xp: number;
  awardedKeys: string[];
  recentXp: XpEvent[];
  stageHistory: Record<string, StageHistory>;
  displayName: string;
  startingLevel: 1 | 2 | 3;
  levelPicked: boolean;
  completedLearnSteps: string[];
}

const STORAGE_KEY = 'hop-hop-hop-player-progress-v1';

export const LEVEL_TIERS = [
  { level: 1, title: 'Cable Rookie', minXp: 0 },
  { level: 2, title: 'Frame Wrangler', minXp: 200 },
  { level: 3, title: 'Subnet Scout', minXp: 500 },
  { level: 4, title: 'Packet Architect', minXp: 900 },
  { level: 5, title: 'Network Grandmaster', minXp: 1400 },
] as const;

export function getLevelInfo(xp: number): {
  level: number;
  title: string;
  currentFloor: number;
  nextCap: number;
  pct: number;
} {
  let tierIdx = 0;
  for (let i = 0; i < LEVEL_TIERS.length; i++) {
    if (xp >= LEVEL_TIERS[i].minXp) tierIdx = i;
  }
  const cur = LEVEL_TIERS[tierIdx];
  const next = LEVEL_TIERS[tierIdx + 1];
  if (!next) {
    return { level: cur.level, title: cur.title, currentFloor: cur.minXp, nextCap: cur.minXp, pct: 100 };
  }
  const span = next.minXp - cur.minXp;
  const pct = Math.max(0, Math.min(100, Math.round(((xp - cur.minXp) / span) * 100)));
  return { level: cur.level, title: cur.title, currentFloor: cur.minXp, nextCap: next.minXp, pct };
}

export function defaultProgress(): PlayerProgress {
  return {
    xp: 0,
    awardedKeys: [],
    recentXp: [],
    stageHistory: {},
    displayName: 'Network Explorer',
    startingLevel: 1,
    levelPicked: false,
    completedLearnSteps: [],
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      awardedKeys: Array.isArray(parsed.awardedKeys) ? parsed.awardedKeys : [],
      recentXp: Array.isArray(parsed.recentXp) ? parsed.recentXp.slice(0, 12) : [],
      stageHistory: parsed.stageHistory && typeof parsed.stageHistory === 'object' ? parsed.stageHistory : {},
      displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim() ? parsed.displayName : 'Network Explorer',
      startingLevel: parsed.startingLevel === 2 || parsed.startingLevel === 3 ? parsed.startingLevel : 1,
      levelPicked: Boolean(parsed.levelPicked),
      completedLearnSteps: Array.isArray(parsed.completedLearnSteps) ? parsed.completedLearnSteps : [],
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function grantXp(
  progress: PlayerProgress,
  key: string,
  amount: number,
  label: string,
): { next: PlayerProgress; granted: boolean } {
  if (progress.awardedKeys.includes(key)) {
    return { next: progress, granted: false };
  }
  const evt: XpEvent = { id: key, label, amount, at: Date.now() };
  const next: PlayerProgress = {
    ...progress,
    xp: progress.xp + amount,
    awardedKeys: [...progress.awardedKeys, key],
    recentXp: [evt, ...progress.recentXp].slice(0, 12),
  };
  return { next, granted: true };
}
