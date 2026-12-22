import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Flame,
  FolderKanban,
  Layers,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { getLevelInfo, PlayerProgress } from '../app/progress.ts';
import { CHALLENGE_ARCHETYPES } from '../engine/challengeSandbox.ts';
import { LEARN_CHAPTERS, ALL_LEARN_STEPS } from '../engine/learnCourse.ts';
import { getLessonContent, SKILL_CATALOG } from '../engine/lessonContent.ts';
import { CAMPAIGN_MISSIONS } from '../engine/presets.ts';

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
  const doneSet = new Set(progress.completedLearnSteps);
  const totalSteps = ALL_LEARN_STEPS.length;
  const doneCount = ALL_LEARN_STEPS.filter((s) => doneSet.has(s.id)).length;
  const levelInfo = getLevelInfo(progress.xp);

  const solvedChallenges = CHALLENGE_ARCHETYPES.filter(
    (c) => progress.challengeHistory[c.id]?.solved,
  ).length;

  // Find the first incomplete lesson for a clear Next Action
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
  const hasResume = Boolean(
    progress.lastActive &&
      progress.lastActive.page !== 'home',
  );

  let resumeSubtitle = `Chapter ${nextChapter.number} · Lesson ${nextStep.stepLabel}: ${nextStep.title}`;
  if (hasResume && progress.lastActive) {
    if (progress.lastActive.page === 'arq') {
      resumeSubtitle = 'ARQ Studio · Data-Link Ladder Diagrams';
    } else if (progress.lastActive.page === 'challenges' || progress.lastActive.mode === 'challenge') {
      const found = CHALLENGE_ARCHETYPES.find((c) => c.id === progress.lastActive?.challengeId);
      resumeSubtitle = found ? `Challenge Sandbox · ${found.title}` : 'Challenge Sandbox · Mastery Mode';
    } else if (progress.lastActive.mode === 'sandbox') {
      resumeSubtitle = 'Free Sandbox · Open 3D Campus Workspace';
    } else if (progress.lastActive.mode === 'mission') {
      const m = CAMPAIGN_MISSIONS.find((x) => x.id === progress.lastActive?.missionId);
      resumeSubtitle = m ? `Mission · ${m.title}` : 'Campaign Missions';
    } else if (progress.lastActive.mode === 'learn' && progress.lastActive.chapterIdx !== undefined) {
      const ch = LEARN_CHAPTERS[Math.min(progress.lastActive.chapterIdx, LEARN_CHAPTERS.length - 1)];
      const st = ch.steps[Math.min(progress.lastActive.stepIdx ?? 0, ch.steps.length - 1)];
      resumeSubtitle = `Chapter ${ch.number} · Lesson ${st.stepLabel}: ${st.title}`;
    }
  }

  const reviewItems = progress.reviewQueue
    .map((stepId) => {
      for (let ci = 0; ci < LEARN_CHAPTERS.length; ci++) {
        const si = LEARN_CHAPTERS[ci].steps.findIndex((s) => s.id === stepId);
        if (si !== -1) {
          return { ci, si, ch: LEARN_CHAPTERS[ci], step: LEARN_CHAPTERS[ci].steps[si] };
        }
      }
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .slice(0, 4);

  const avgMastery = (() => {
    const vals = Object.values(progress.masteryBySkill).filter(Boolean);
    if (vals.length === 0) return 0;
    return Math.round(vals.reduce((sum, m) => sum + (m?.score ?? 0), 0) / vals.length);
  })();

  return (
    <div className="lc-home-scroll">
      <div className="lc-home-inner">
        {/* Hero Next Action Card — single unmistakable CTA */}
        <section className="lc-hero" aria-label="Next learning action">
          <div className="lc-hero-copy">
            <div className="lc-eyebrow">
              <Sparkles size={13} />
              <span>LEARNCOMPS · HOP HOP HOP</span>
              <span className="lc-scope-pill">Synthetic Virtual Lab</span>
            </div>
            <h1>
              {hasResume
                ? 'Pick up right where you stopped.'
                : 'Learn computer networking by experimenting.'}
            </h1>
            <p className="lc-hero-sub">{resumeSubtitle}</p>
            <div className="lc-hero-actions">
              <button className="lc-btn-primary" onClick={hasResume ? onResume : () => onOpenLearnStep(nextChIdx, nextStIdx)}>
                <Play size={15} fill="currentColor" />
                {hasResume ? 'Resume Learning' : `Start Lesson ${nextStep.stepLabel}`}
              </button>
              <button
                className="lc-btn-secondary"
                onClick={() => onOpenLearnStep(1, 2)}
                title="Jump straight to the deep Go-Back-N ARQ vertical slice"
              >
                <Layers size={15} /> Try Go-Back-N Deep Dive
              </button>
              <button className="lc-btn-ghost" onClick={onOpenRoadmap}>
                <BookOpen size={15} /> Scope &amp; Roadmap
              </button>
            </div>
          </div>

          <div className="lc-hero-stats" aria-label="Progress summary">
            <div className="lc-stat-tile">
              <span className="lc-stat-label">Curriculum</span>
              <strong>{doneCount}/{totalSteps}</strong>
              <span className="lc-stat-foot">lessons passed</span>
              <div className="lc-bar"><span style={{ width: `${Math.round((doneCount / Math.max(1, totalSteps)) * 100)}%` }} /></div>
            </div>
            <div className="lc-stat-tile">
              <span className="lc-stat-label">Skill Mastery</span>
              <strong>{avgMastery}%</strong>
              <span className="lc-stat-foot">separate from XP</span>
              <div className="lc-bar emerald"><span style={{ width: `${avgMastery}%` }} /></div>
            </div>
            <div className="lc-stat-tile">
              <span className="lc-stat-label">Level {levelInfo.level} · {levelInfo.title}</span>
              <strong>{progress.xp} XP</strong>
              <span className="lc-stat-foot">{completedMissions}/{CAMPAIGN_MISSIONS.length} missions · {solvedChallenges}/{CHALLENGE_ARCHETYPES.length} challenges</span>
              <div className="lc-bar amber"><span style={{ width: `${levelInfo.pct}%` }} /></div>
            </div>
          </div>
        </section>

        {/* Gentle Spaced Review Strip (only when concepts need revisiting) */}
        {reviewItems.length > 0 && (
          <section className="lc-review-strip" aria-label="Weak concepts to review">
            <div className="lc-review-head">
              <RefreshCw size={15} />
              <strong>Recommended Review</strong>
              <span>Based on recent checks — revisit anytime to strengthen mastery.</span>
            </div>
            <div className="lc-review-chips">
              {reviewItems.map(({ ci, si, step }) => (
                <button
                  key={step.id}
                  className="lc-review-chip"
                  onClick={() => onOpenLearnStep(ci, si)}
                >
                  <span>{step.stepLabel} {step.title}</span>
                  <ArrowRight size={13} />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Five Clear Workspace Modes */}
        <section className="lc-section" aria-label="Learning modes">
          <div className="lc-section-head">
            <h2>One platform, five ways to practice</h2>
            <span>Every mode shares the same deterministic simulation engine and progress tracker.</span>
          </div>
          <div className="lc-mode-grid">
            <button className="lc-mode-card" onClick={() => onOpenLearnStep(nextChIdx, nextStIdx)}>
              <div className="lc-mode-icon blue"><Compass size={18} /></div>
              <div className="lc-mode-title">Guided Learn</div>
              <p>10 progressive chapters with plain-English intros, deep theory drawers, experiments, and checks.</p>
              <span className="lc-mode-meta">{doneCount}/{totalSteps} completed <ArrowRight size={13} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenMissions}>
              <div className="lc-mode-icon emerald"><FolderKanban size={18} /></div>
              <div className="lc-mode-title">Campus Missions</div>
              <p>8 story-driven network rescue scenarios graded strictly on live simulator behavior.</p>
              <span className="lc-mode-meta">{completedMissions}/{CAMPAIGN_MISSIONS.length} cleared <ArrowRight size={13} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenArqStudio}>
              <div className="lc-mode-icon indigo"><Layers size={18} /></div>
              <div className="lc-mode-title">ARQ Studio</div>
              <p>Interactive ladder diagrams for Simplest, Stop-and-Wait, Go-Back-N &amp; Selective Repeat with fault injection.</p>
              <span className="lc-mode-meta">Full-page lab <ArrowRight size={13} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenFreeSandbox}>
              <div className="lc-mode-icon teal"><Wrench size={18} /></div>
              <div className="lc-mode-title">Free Sandbox</div>
              <p>Unrestricted 3D campus workspace. Place devices, wire trunks, inject faults, save &amp; share JSON.</p>
              <span className="lc-mode-meta">Open builder <ArrowRight size={13} /></span>
            </button>

            <button className="lc-mode-card challenge" onClick={onOpenChallengeHub}>
              <div className="lc-mode-icon red"><Flame size={18} /></div>
              <div className="lc-mode-title">Challenge Sandbox</div>
              <p>Hard, seeded, multi-constraint mastery problems validated solvable with behavior-based grading.</p>
              <span className="lc-mode-meta">{solvedChallenges}/{CHALLENGE_ARCHETYPES.length} solved <ArrowRight size={13} /></span>
            </button>
          </div>
        </section>

        {/* Two-Column Main Content: Curriculum Path + Skill Mastery */}
        <div className="lc-main-grid">
          <section className="lc-section" aria-label="Curriculum path">
            <div className="lc-section-head">
              <h2>Curriculum Path (Zero → Advanced)</h2>
              <span>Honest scope badges: Implemented · Simplified · Planned</span>
            </div>
            <div className="lc-chapter-list">
              {LEARN_CHAPTERS.map((ch, ci) => {
                const chDone = ch.steps.filter((s) => doneSet.has(s.id)).length;
                const chTotal = ch.steps.length;
                const isNext = ci === nextChIdx;
                return (
                  <div key={ch.id} className={`lc-chapter-card ${isNext ? 'current' : ''} ${chDone === chTotal ? 'done' : ''}`}>
                    <div className="lc-chapter-top">
                      <span className="lc-ch-num">{chDone === chTotal ? <CheckCircle2 size={15} /> : ch.number}</span>
                      <div className="lc-ch-info">
                        <div className="lc-ch-eyebrow">
                          <span>Chapter {ch.number} · {ch.levelTag}</span>
                          {ci > 0 && <span>· Prereq: Ch. {ci}</span>}
                        </div>
                        <h3>{ch.title}</h3>
                        <p>{ch.whyHere}</p>
                      </div>
                      <span className="lc-ch-progress">{chDone}/{chTotal}</span>
                    </div>
                    <div className="lc-step-chips">
                      {ch.steps.map((s, si) => {
                        const rich = getLessonContent(s.id);
                        const done = doneSet.has(s.id);
                        const scope = rich?.scopeStatus ?? (s.status === 'coming-soon' ? 'planned' : s.status === 'simplified' ? 'simplified' : 'implemented');
                        return (
                          <button
                            key={s.id}
                            className={`lc-step-chip ${done ? 'done' : ''} ${ci === nextChIdx && si === nextStIdx ? 'next' : ''} ${scope}`}
                            onClick={() => onOpenLearnStep(ci, si)}
                          >
                            <span className="lc-step-dot">
                              {done ? <CheckCircle2 size={12} /> : scope === 'planned' ? <Lock size={11} /> : s.stepLabel}
                            </span>
                            <span className="lc-step-label">{s.title}</span>
                            <span className={`lc-scope-tag ${scope}`}>{scope === 'implemented' ? 'Live' : scope === 'simplified' ? 'Model' : 'Planned'}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="lc-section" aria-label="Skill mastery map">
            <div className="lc-section-head">
              <h2><Award size={17} style={{ verticalAlign: '-3px', marginRight: '6px' }} />Skill Mastery</h2>
              <span>Accuracy + practice (separate from XP)</span>
            </div>
            <div className="lc-skill-panel">
              {SKILL_CATALOG.map((sk) => {
                const m = progress.masteryBySkill[sk.id];
                const score = m?.score ?? 0;
                return (
                  <div key={sk.id} className="lc-skill-row">
                    <div className="lc-skill-top">
                      <span className="lc-skill-name">{sk.label}</span>
                      <span className="lc-skill-score">{score}%</span>
                    </div>
                    <div className="lc-bar">
                      <span style={{ width: `${score}%`, background: sk.color }} />
                    </div>
                    <div className="lc-skill-meta">
                      {m ? `${m.checksPassed} passed · ${m.checksFailed} missed` : 'Not practiced yet'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lc-honest-note">
              <ShieldAlert size={15} />
              <div>
                <strong>Honest Virtual Scope</strong>
                <p>Zero real packet capture, zero external scans, zero accounts or telemetry. Simplified and planned protocols are labeled explicitly everywhere.</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
