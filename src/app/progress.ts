import { ChallengeArchetypeId } from '../engine/challengeSandbox.ts';
import { SkillId } from '../engine/lessonContent.ts';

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

export interface SkillMastery {
  score: number; // 0..100
  checksPassed: number;
  checksFailed: number;
  lastPracticedAt: number;
}

export interface QuizAttempt {
  passed: boolean;
  attempts: number;
  lastAttemptAt: number;
}

export interface ChallengeRecord {
  attempts: number;
  solved: boolean;
  bestTimeSec?: number;
  hintsUsed: number;
  seed: number;
  lastAttemptAt: number;
}

export interface LastActiveState {
  page: 'home' | 'campus' | 'arq' | 'challenges';
  mode?: 'learn' | 'mission' | 'sandbox' | 'challenge';
  chapterIdx?: number;
  stepIdx?: number;
  missionId?: string;
  challengeId?: ChallengeArchetypeId;
  challengeSeed?: number;
  updatedAt: number;
}

export interface PlayerProgress {
  schemaVersion: number;
  xp: number;
  awardedKeys: string[];
  recentXp: XpEvent[];
  stageHistory: Record<string, StageHistory>;
  displayName: string;
  startingLevel: 1 | 2 | 3;
  levelPicked: boolean;
  completedLearnSteps: string[];
  // Mastery & resume fields (v2, safely migrated from v1)
  lastActive?: LastActiveState;
  masteryBySkill: Partial<Record<SkillId, SkillMastery>>;
  quizResults: Record<string, QuizAttempt>;
  reviewQueue: string[]; // lesson step IDs flagged for spaced review
  challengeHistory: Record<string, ChallengeRecord>;
  seenTheoryIds: string[];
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
    schemaVersion: 2,
    xp: 0,
    awardedKeys: [],
    recentXp: [],
    stageHistory: {},
    displayName: 'Network Explorer',
    startingLevel: 1,
    levelPicked: false,
    completedLearnSteps: [],
    masteryBySkill: {},
    quizResults: {},
    reviewQueue: [],
    challengeHistory: {},
    seenTheoryIds: [],
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      schemaVersion: 2,
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      awardedKeys: Array.isArray(parsed.awardedKeys) ? parsed.awardedKeys : [],
      recentXp: Array.isArray(parsed.recentXp) ? parsed.recentXp.slice(0, 12) : [],
      stageHistory: parsed.stageHistory && typeof parsed.stageHistory === 'object' ? parsed.stageHistory : {},
      displayName: typeof parsed.displayName === 'string' && parsed.displayName.trim() ? parsed.displayName : 'Network Explorer',
      startingLevel: parsed.startingLevel === 2 || parsed.startingLevel === 3 ? parsed.startingLevel : 1,
      levelPicked: Boolean(parsed.levelPicked),
      completedLearnSteps: Array.isArray(parsed.completedLearnSteps) ? parsed.completedLearnSteps : [],
      lastActive: parsed.lastActive && typeof parsed.lastActive === 'object' ? parsed.lastActive : undefined,
      masteryBySkill: parsed.masteryBySkill && typeof parsed.masteryBySkill === 'object' ? parsed.masteryBySkill : {},
      quizResults: parsed.quizResults && typeof parsed.quizResults === 'object' ? parsed.quizResults : {},
      reviewQueue: Array.isArray(parsed.reviewQueue) ? parsed.reviewQueue : [],
      challengeHistory: parsed.challengeHistory && typeof parsed.challengeHistory === 'object' ? parsed.challengeHistory : {},
      seenTheoryIds: Array.isArray(parsed.seenTheoryIds) ? parsed.seenTheoryIds : [],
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

export function recordSkillOutcome(
  progress: PlayerProgress,
  skill: SkillId,
  passed: boolean,
  reviewStepId?: string,
): PlayerProgress {
  const prev = progress.masteryBySkill[skill] ?? {
    score: 0,
    checksPassed: 0,
    checksFailed: 0,
    lastPracticedAt: 0,
  };
  const checksPassed = prev.checksPassed + (passed ? 1 : 0);
  const checksFailed = prev.checksFailed + (passed ? 0 : 1);
  const total = checksPassed + checksFailed;
  const accuracy = total > 0 ? checksPassed / total : 0;
  // Blend accuracy with exposure so passing multiple checks grows mastery smoothly toward 100
  const exposure = Math.min(1, checksPassed / 3);
  const score = Math.round((accuracy * 0.65 + exposure * 0.35) * 100);

  let reviewQueue = [...progress.reviewQueue];
  if (reviewStepId) {
    if (!passed && !reviewQueue.includes(reviewStepId)) {
      reviewQueue.push(reviewStepId);
    } else if (passed) {
      reviewQueue = reviewQueue.filter((id) => id !== reviewStepId);
    }
  }

  return {
    ...progress,
    masteryBySkill: {
      ...progress.masteryBySkill,
      [skill]: {
        score,
        checksPassed,
        checksFailed,
        lastPracticedAt: Date.now(),
      },
    },
    reviewQueue,
  };
}

export function recordQuizResult(
  progress: PlayerProgress,
  quizId: string,
  skill: SkillId,
  passed: boolean,
  stepId: string,
): PlayerProgress {
  const prev = progress.quizResults[quizId] ?? { passed: false, attempts: 0, lastAttemptAt: 0 };
  const next: PlayerProgress = {
    ...progress,
    quizResults: {
      ...progress.quizResults,
      [quizId]: {
        passed: prev.passed || passed,
        attempts: prev.attempts + 1,
        lastAttemptAt: Date.now(),
      },
    },
  };
  return recordSkillOutcome(next, skill, passed, stepId);
}

export function recordChallengeAttempt(
  progress: PlayerProgress,
  challengeId: ChallengeArchetypeId,
  seed: number,
  solved: boolean,
  elapsedSec: number,
  hintsUsed: number,
): PlayerProgress {
  const prev = progress.challengeHistory[challengeId];
  const bestTimeSec = solved
    ? prev?.bestTimeSec !== undefined
      ? Math.min(prev.bestTimeSec, elapsedSec)
      : elapsedSec
    : prev?.bestTimeSec;
  return {
    ...progress,
    challengeHistory: {
      ...progress.challengeHistory,
      [challengeId]: {
        attempts: (prev?.attempts ?? 0) + 1,
        solved: Boolean(prev?.solved || solved),
        bestTimeSec,
        hintsUsed: Math.max(prev?.hintsUsed ?? 0, hintsUsed),
        seed,
        lastAttemptAt: Date.now(),
      },
    },
  };
}
