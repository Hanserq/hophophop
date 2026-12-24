import { useState } from 'react';
import { ArrowRight, Network, FolderKanban, Layers, Wrench, Monitor, Server, Cable } from 'lucide-react';
import { getLevelInfo, PlayerProgress } from '../app/progress.ts';
import { CHALLENGE_ARCHETYPES } from '../engine/challengeSandbox.ts';
import { LEARN_CHAPTERS, ALL_LEARN_STEPS } from '../engine/learnCourse.ts';
import { getLessonContent, SKILL_CATALOG } from '../engine/lessonContent.ts';
import { CAMPAIGN_MISSIONS } from '../engine/presets.ts';

type FilterLevel = 'all' | 'beginner' | 'intermediate' | 'advanced';

function chapterBucket(num: number): FilterLevel {
  if (num <= 2) return 'beginner';
  if (num <= 6) return 'intermediate';
  return 'advanced';
}

export function HomeHub({
  progress,
  completedMissions,
  onResume,
  onOpenLearnStep,
  onOpenMissions,
  onOpenArqStudio,
  onOpenFreeSandbox,
  onOpenChallengeHub,
  onOpenRoadmap,
}: {
  progress: PlayerProgress;
  completedMissions: number;
  onResume: () => void;
  onOpenLearnStep: (chapterIdx: number, stepIdx: number) => void;
  onOpenMissions: () => void;
  onOpenArqStudio: () => void;
  onOpenFreeSandbox: () => void;
  onOpenChallengeHub: () => void;
  onOpenRoadmap: () => void;
}) {
  const [filter, setFilter] = useState<FilterLevel>('all');
  const doneSet = new Set(progress.completedLearnSteps);
  const totalSteps = ALL_LEARN_STEPS.length;
  const doneCount = ALL_LEARN_STEPS.filter((s) => doneSet.has(s.id)).length;
  const levelInfo = getLevelInfo(progress.xp);
  const solvedChallenges = CHALLENGE_ARCHETYPES.filter((c) => progress.challengeHistory[c.id]?.solved).length;

  let nextChIdx = 0;
  let nextStIdx = 0;
  outer: for (let ci = 0; ci < LEARN_CHAPTERS.length; ci++) {
    for (let si = 0; si < LEARN_CHAPTERS[ci].steps.length; si++) {
      const s = LEARN_CHAPTERS[ci].steps[si];
      if (!doneSet.has(s.id) && s.status !== 'coming-soon') {
        nextChIdx = ci;
        nextStIdx = si;
        break outer;
      }
    }
  }
  const nextChapter = LEARN_CHAPTERS[nextChIdx];
  const nextStep = nextChapter.steps[nextStIdx];
  const hasResume = Boolean(progress.lastActive && progress.lastActive.page !== 'home');

  let resumeLabel = `Up next: ${nextStep.stepLabel} ${nextStep.title}`;
  if (hasResume && progress.lastActive) {
    if (progress.lastActive.page === 'arq') resumeLabel = 'Resume ARQ Studio';
    else if (progress.lastActive.page === 'challenges' || progress.lastActive.mode === 'challenge')
      resumeLabel = 'Resume Challenge Sandbox';
    else if (progress.lastActive.mode === 'sandbox') resumeLabel = 'Resume Free Sandbox';
    else if (progress.lastActive.mode === 'mission') resumeLabel = 'Resume Campus Missions';
    else if (progress.lastActive.mode === 'learn' && progress.lastActive.chapterIdx !== undefined) {
      const ch = LEARN_CHAPTERS[Math.min(progress.lastActive.chapterIdx, LEARN_CHAPTERS.length - 1)];
      const st = ch.steps[Math.min(progress.lastActive.stepIdx ?? 0, ch.steps.length - 1)];
      resumeLabel = `Resume ${st.stepLabel} · ${st.title}`;
    }
  }

  const reviewItems = progress.reviewQueue
    .map((stepId) => {
      for (let ci = 0; ci < LEARN_CHAPTERS.length; ci++) {
        const si = LEARN_CHAPTERS[ci].steps.findIndex((s) => s.id === stepId);
        if (si !== -1) return { ci, si, step: LEARN_CHAPTERS[ci].steps[si] };
      }
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .slice(0, 4);

  const visibleChapters = LEARN_CHAPTERS.map((ch, idx) => ({ ch, idx })).filter(
    ({ ch }) => filter === 'all' || chapterBucket(ch.number) === filter,
  );

  const avgMastery = (() => {
    const vals = Object.values(progress.masteryBySkill).filter(Boolean);
    if (vals.length === 0) return 0;
    return Math.round(vals.reduce((sum, m) => sum + (m?.score ?? 0), 0) / vals.length);
  })();

  return (
    <main className="course-home">
      <div className="course-wrap">
        <section className="intro">
          <div>
            <small>Computer networking · {totalSteps} lessons</small>
            <h1>Follow a packet across a network.</h1>
            <p>Connect two computers, watch a message travel and find out what happens when a link fails.</p>
            <button
              className="primary"
              onClick={hasResume ? onResume : () => onOpenLearnStep(nextChIdx, nextStIdx)}
            >
              {hasResume ? 'Continue' : 'Start learning'} <ArrowRight size={17} />
            </button>
            <span>{resumeLabel}</span>
          </div>
          <figure aria-label="Example local network">
            <figcaption>Inside Free Sandbox</figcaption>
            <div className="route">
              <div>
                <Monitor />
                PC A<code>10.10.1.10</code>
              </div>
              <i />
              <div>
                <Network />
                Switch<code>Layer 2</code>
              </div>
              <i />
              <div>
                <Monitor />
                PC B<code>10.10.1.20</code>
              </div>
            </div>
            <button onClick={onOpenFreeSandbox}>
              Explore this network <ArrowRight size={15} />
            </button>
          </figure>
        </section>
        {reviewItems.length > 0 && (
          <details>
            <summary>Review queue ({reviewItems.length})</summary>
            {reviewItems.map(({ ci, si, step }) => (
              <button key={step.id} onClick={() => onOpenLearnStep(ci, si)}>
                {step.title}
              </button>
            ))}
          </details>
        )}
        <div className="course-layout">
          <section>
            <h2>Learning path</h2>
            <div className="levels">
              {(['all', 'beginner', 'intermediate', 'advanced'] as FilterLevel[]).map((level) => (
                <button key={level} aria-pressed={filter === level} onClick={() => setFilter(level)}>
                  {level}
                </button>
              ))}
            </div>
            {visibleChapters.map(({ ch, idx }) => {
              const count = ch.steps.filter((step) => doneSet.has(step.id)).length;
              const start = Math.max(
                0,
                ch.steps.findIndex((step) => !doneSet.has(step.id)),
              );
              const scope = getLessonContent(ch.steps[0].id)?.scopeStatus;
              return (
                <button key={ch.id} className="chapter-link" onClick={() => onOpenLearnStep(idx, start)}>
                  <code>{String(ch.number).padStart(2, '0')}</code>
                  <span>
                    <b>{ch.title}</b>
                    <span>{ch.whyHere}</span>
                  </span>
                  <span>
                    {scope === 'planned' ? 'Planned' : scope === 'simplified' ? 'Model · ' : ''}
                    {count}/{ch.steps.length}
                  </span>
                  <ArrowRight size={16} />
                </button>
              );
            })}
            <button onClick={onOpenRoadmap}>
              View full roadmap <ArrowRight size={15} />
            </button>
          </section>
          <aside>
            <h2>Practice</h2>
            <div className="practice">
              <button onClick={onOpenMissions}>
                <FolderKanban />
                <span>
                  Campaign missions
                  <small>
                    {completedMissions} of {CAMPAIGN_MISSIONS.length} complete
                  </small>
                </span>
              </button>
              <button onClick={onOpenFreeSandbox}>
                <Wrench />
                <span>
                  Free Sandbox<small>Build a network and open Lab</small>
                </span>
              </button>
              <button className="challenge-entry" onClick={onOpenChallengeHub}>
                <Server />
                <span>
                  Challenge Sandbox
                  <small>
                    {solvedChallenges} of {CHALLENGE_ARCHETYPES.length} solved
                  </small>
                </span>
              </button>
              <button onClick={onOpenArqStudio}>
                <Layers />
                <span>
                  ARQ Studio<small>Compare retransmission strategies</small>
                </span>
              </button>
              <button onClick={() => onOpenLearnStep(1, 2)}>
                <Cable />
                <span>
                  Go-Back-N lab<small>Try a lost frame</small>
                </span>
              </button>
            </div>
            <h2>Your progress</h2>
            <p>
              {doneCount} / {totalSteps} lessons · Level {levelInfo.level} · {progress.xp} XP
            </p>
            <progress aria-label="Lessons completed" value={doneCount} max={totalSteps} />
            <details>
              <summary>Skill mastery · {avgMastery}%</summary>
              {SKILL_CATALOG.map((sk) => (
                <p key={sk.id}>
                  {sk.shortLabel} · {progress.masteryBySkill[sk.id]?.score ?? 0}%
                </p>
              ))}
            </details>
          </aside>
        </div>
      </div>
    </main>
  );
}
