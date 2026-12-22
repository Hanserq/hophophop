import { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Flame,
  FolderKanban,
  Layers,
  Play,
  RefreshCw,
  Wrench,
  CheckCircle2,
  Lock,
} from 'lucide-react';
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

function ChapterGlyph({ number }: { number: number }) {
  const accent =
    number <= 2 ? '#38bdf8' : number <= 5 ? '#10b981' : number <= 7 ? '#f59e0b' : '#f43f5e';
  if (number === 1) {
    return (
      <svg viewBox="0 0 64 40" className="lc-glyph" aria-hidden="true">
        <line x1="12" y1="20" x2="52" y2="20" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.45" />
        <circle cx="12" cy="20" r="6" fill="#0d1117" stroke={accent} strokeWidth="2" />
        <circle cx="52" cy="20" r="6" fill="#0d1117" stroke={accent} strokeWidth="2" />
        <circle cx="12" cy="20" r="3" fill={accent}>
          <animate attributeName="cx" values="12;52;12" dur="2.6s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  if (number === 2) {
    return (
      <svg viewBox="0 0 64 40" className="lc-glyph" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={8 + i * 13}
            y="11"
            width="10"
            height="18"
            rx="3"
            fill={i === 1 ? 'rgba(244,63,94,0.28)' : 'rgba(56,189,248,0.2)'}
            stroke={i === 1 ? '#f43f5e' : accent}
            strokeWidth="1.6"
          />
        ))}
        <rect x="6" y="7" width="38" height="26" rx="5" fill="none" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 3">
          <animate attributeName="x" values="6;14;6" dur="3.4s" repeatCount="indefinite" />
        </rect>
      </svg>
    );
  }
  if (number === 3) {
    return (
      <svg viewBox="0 0 64 40" className="lc-glyph" aria-hidden="true">
        <line x1="32" y1="20" x2="10" y2="9" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="32" y1="20" x2="54" y2="9" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="32" y1="20" x2="10" y2="31" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="32" y1="20" x2="54" y2="31" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <rect x="24" y="13" width="16" height="14" rx="4" fill="#0d1117" stroke={accent} strokeWidth="2" />
        <circle cx="10" cy="9" r="3.5" fill={accent} />
        <circle cx="54" cy="9" r="3.5" fill={accent} />
        <circle cx="10" cy="31" r="3.5" fill={accent} />
        <circle cx="54" cy="31" r="3.5" fill={accent} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 40" className="lc-glyph" aria-hidden="true">
      <path d="M8 28 Q24 8 32 20 T56 12" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.55" />
      <circle cx="8" cy="28" r="4" fill="#0d1117" stroke={accent} strokeWidth="2" />
      <circle cx="32" cy="20" r="4.5" fill="#0d1117" stroke={accent} strokeWidth="2" />
      <circle cx="56" cy="12" r="4" fill="#0d1117" stroke={accent} strokeWidth="2" />
      <circle r="3" fill={accent}>
        <animateMotion dur="2.8s" repeatCount="indefinite" path="M8 28 Q24 8 32 20 T56 12" />
      </circle>
    </svg>
  );
}

/** Live animated background topology inside the full-bleed Hero */
function LiveHeroNetwork() {
  return (
    <svg className="lc-hero-net" viewBox="0 0 560 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <filter id="glowCyan" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="glowGreen" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Links */}
      <g stroke="rgba(255,255,255,0.12)" strokeWidth="2" fill="none">
        <path id="p1" d="M 60 80 C 140 80, 140 160, 220 160" />
        <path id="p2" d="M 60 240 C 140 240, 140 160, 220 160" />
        <path id="p3" d="M 220 160 L 340 160" stroke="rgba(56,189,248,0.28)" strokeWidth="2.5" />
        <path id="p4" d="M 340 160 C 420 160, 420 80, 500 80" />
        <path id="p5" d="M 340 160 C 420 160, 420 240, 500 240" />
        <path id="p6" d="M 220 160 C 260 40, 300 40, 340 160" strokeDasharray="5 5" stroke="rgba(245,158,11,0.25)" />
      </g>

      {/* Animated live packets moving continuously */}
      <circle r="5" fill="#10b981" filter="url(#glowGreen)">
        <animateMotion dur="2.8s" repeatCount="indefinite" path="M 60 80 C 140 80, 140 160, 220 160 L 340 160 C 420 160, 420 80, 500 80" />
      </circle>
      <circle r="4.5" fill="#38bdf8" filter="url(#glowCyan)">
        <animateMotion dur="3.4s" begin="0.8s" repeatCount="indefinite" path="M 500 240 C 420 240, 420 160, 340 160 L 220 160 C 140 160, 140 240, 60 240" />
      </circle>
      <circle r="4" fill="#f59e0b">
        <animateMotion dur="3.1s" begin="1.4s" repeatCount="indefinite" path="M 220 160 C 260 40, 300 40, 340 160" />
      </circle>
      <circle r="3.5" fill="#a5b4fc" filter="url(#glowCyan)">
        <animateMotion dur="4.2s" begin="0.2s" repeatCount="indefinite" path="M 60 240 C 140 240, 140 160, 220 160 L 340 160 C 420 160, 420 80, 500 80" />
      </circle>

      {/* Nodes */}
      <g>
        <rect x="34" y="54" width="52" height="52" rx="14" fill="#0d1118" stroke="rgba(16,185,129,0.55)" strokeWidth="1.8" />
        <text x="60" y="84" textAnchor="middle" fill="#6ee7b7" fontSize="11" fontWeight="800" fontFamily="monospace">HOST</text>

        <rect x="34" y="214" width="52" height="52" rx="14" fill="#0d1118" stroke="rgba(165,180,252,0.45)" strokeWidth="1.8" />
        <text x="60" y="244" textAnchor="middle" fill="#c7d2fe" fontSize="11" fontWeight="800" fontFamily="monospace">LAP</text>

        <circle cx="220" cy="160" r="30" fill="#0d1118" stroke="rgba(56,189,248,0.65)" strokeWidth="2.2" />
        <text x="220" y="164" textAnchor="middle" fill="#7dd3fc" fontSize="10" fontWeight="800" fontFamily="monospace">SWITCH</text>

        <circle cx="340" cy="160" r="32" fill="#0d1118" stroke="rgba(245,158,11,0.65)" strokeWidth="2.2" />
        <text x="340" y="164" textAnchor="middle" fill="#fde68a" fontSize="10" fontWeight="800" fontFamily="monospace">ROUTER</text>

        <rect x="474" y="54" width="52" height="52" rx="14" fill="#0d1118" stroke="rgba(16,185,129,0.55)" strokeWidth="1.8" />
        <text x="500" y="84" textAnchor="middle" fill="#6ee7b7" fontSize="11" fontWeight="800" fontFamily="monospace">SRV</text>

        <rect x="474" y="214" width="52" height="52" rx="14" fill="#0d1118" stroke="rgba(56,189,248,0.45)" strokeWidth="1.8" />
        <text x="500" y="244" textAnchor="middle" fill="#7dd3fc" fontSize="11" fontWeight="800" fontFamily="monospace">DNS</text>
      </g>
    </svg>
  );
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
  const solvedChallenges = CHALLENGE_ARCHETYPES.filter(
    (c) => progress.challengeHistory[c.id]?.solved,
  ).length;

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
    <div className="lc-home-scroll">
      <div className="lc-home-inner">
        {/* FULL-BLEED INTERACTIVE HERO WITH LIVE ANIMATED NETWORK */}
        <section className="lc-hero" aria-label="Start or resume learning">
          <div className="lc-hero-copy">
            <div className="lc-live-badge">
              <span className="lc-live-dot" />
              <span>Interactive Network Simulator</span>
            </div>
            <h1>
              See how the internet<br />
              actually moves.
            </h1>
            <p className="lc-hero-sub">
              Wire cables, trigger failures, and watch real packets travel — no setup, no jargon wall.
            </p>
            <div className="lc-hero-actions">
              <button
                className="lc-btn-primary lc-btn-lg"
                onClick={hasResume ? onResume : () => onOpenLearnStep(nextChIdx, nextStIdx)}
              >
                <Play size={16} fill="currentColor" />
                {resumeLabel}
              </button>
              <button className="lc-btn-secondary lc-btn-lg" onClick={() => onOpenLearnStep(1, 2)}>
                <Layers size={16} /> Go-Back-N Lab
              </button>
            </div>

            <div className="lc-hero-inline-stats">
              <div><strong>{doneCount}/{totalSteps}</strong><span>Lessons</span></div>
              <div className="lc-stat-sep" />
              <div><strong>{avgMastery}%</strong><span>Mastery</span></div>
              <div className="lc-stat-sep" />
              <div><strong>{progress.xp} XP</strong><span>Lv.{levelInfo.level}</span></div>
              <div className="lc-stat-sep" />
              <div><strong>{solvedChallenges}/{CHALLENGE_ARCHETYPES.length}</strong><span>Challenges</span></div>
            </div>
          </div>

          <div className="lc-hero-visual">
            <LiveHeroNetwork />
          </div>
        </section>

        {/* REVIEW STRIP (gentle, only when needed) */}
        {reviewItems.length > 0 && (
          <section className="lc-review-strip" aria-label="Concepts to review">
            <div className="lc-review-head">
              <RefreshCw size={15} />
              <strong>Quick Review</strong>
            </div>
            <div className="lc-review-chips">
              {reviewItems.map(({ ci, si, step }) => (
                <button key={step.id} className="lc-review-chip" onClick={() => onOpenLearnStep(ci, si)}>
                  <span>{step.stepLabel} {step.title}</span>
                  <ArrowRight size={13} />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* BIG, CLEAN 5 MODES — 1 short hook each */}
        <section className="lc-section" aria-label="Explore modes">
          <div className="lc-mode-grid">
            <button className="lc-mode-card" onClick={() => onOpenLearnStep(nextChIdx, nextStIdx)}>
              <div className="lc-mode-icon blue"><Compass size={22} /></div>
              <div className="lc-mode-title">Guided Learn</div>
              <p>Step-by-step from 2 cables to full routing.</p>
              <span className="lc-mode-meta">{doneCount}/{totalSteps} done <ArrowRight size={14} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenMissions}>
              <div className="lc-mode-icon emerald"><FolderKanban size={22} /></div>
              <div className="lc-mode-title">Missions</div>
              <p>Fix broken campus networks under live load.</p>
              <span className="lc-mode-meta">{completedMissions}/{CAMPAIGN_MISSIONS.length} cleared <ArrowRight size={14} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenArqStudio}>
              <div className="lc-mode-icon indigo"><Layers size={22} /></div>
              <div className="lc-mode-title">ARQ Studio</div>
              <p>Play with Go-Back-N &amp; Selective Repeat live.</p>
              <span className="lc-mode-meta">Open studio <ArrowRight size={14} /></span>
            </button>

            <button className="lc-mode-card" onClick={onOpenFreeSandbox}>
              <div className="lc-mode-icon teal"><Wrench size={22} /></div>
              <div className="lc-mode-title">Free Sandbox</div>
              <p>Build any topology with zero limits.</p>
              <span className="lc-mode-meta">Open builder <ArrowRight size={14} /></span>
            </button>

            <button className="lc-mode-card challenge" onClick={onOpenChallengeHub}>
              <div className="lc-mode-icon red"><Flame size={22} /></div>
              <div className="lc-mode-title">Challenges</div>
              <p>Hard seeded puzzles to prove mastery.</p>
              <span className="lc-mode-meta">{solvedChallenges}/{CHALLENGE_ARCHETYPES.length} solved <ArrowRight size={14} /></span>
            </button>
          </div>
        </section>

        {/* INTERACTIVE COURSE BROWSER — BIG VISUAL CARDS + LEVEL FILTERS */}
        <section className="lc-section" aria-label="Browse courses">
          <div className="lc-section-head">
            <div>
              <h2>Browse Courses</h2>
              <span className="lc-section-sub">Pick any chapter — live simulator checks verify you actually got it.</span>
            </div>
            <div className="lc-filter-row" role="tablist" aria-label="Filter courses by level">
              {([
                ['all', 'All (10)'],
                ['beginner', 'Beginner'],
                ['intermediate', 'Intermediate'],
                ['advanced', 'Advanced'],
              ] as [FilterLevel, string][]).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={filter === key}
                  className={`lc-filter-chip ${filter === key ? 'active' : ''}`}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
              <button className="lc-filter-chip" onClick={onOpenRoadmap}>
                Full Map →
              </button>
            </div>
          </div>

          <div className="lc-course-grid">
            {visibleChapters.map(({ ch, idx }, cardIdx) => {
              const chDone = ch.steps.filter((s) => doneSet.has(s.id)).length;
              const chTotal = ch.steps.length;
              const pct = Math.round((chDone / Math.max(1, chTotal)) * 100);
              const firstIncompleteIdx = Math.max(0, ch.steps.findIndex((s) => !doneSet.has(s.id)));
              const targetStepIdx = chDone === chTotal ? 0 : firstIncompleteIdx;
              const isNext = idx === nextChIdx;
              const primaryRich = getLessonContent(ch.steps[0].id);
              const scope = primaryRich?.scopeStatus ?? 'implemented';

              return (
                <article
                  key={ch.id}
                  className={`lc-course-card ${isNext ? 'next' : ''} ${chDone === chTotal ? 'done' : ''}`}
                  style={{ animationDelay: `${cardIdx * 45}ms` }}
                  onClick={() => onOpenLearnStep(idx, targetStepIdx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenLearnStep(idx, targetStepIdx);
                    }
                  }}
                >
                  <div className="lc-course-top">
                    <span className="lc-course-num">CH {String(ch.number).padStart(2, '0')}</span>
                    <span className={`lc-dark-tag ${scope === 'implemented' ? 'live' : scope === 'simplified' ? 'model' : 'planned'}`}>
                      {scope === 'implemented' ? 'Live' : scope === 'simplified' ? 'Model' : 'Planned'}
                    </span>
                  </div>

                  <div className="lc-course-glyph-wrap">
                    <ChapterGlyph number={ch.number} />
                  </div>

                  <h3>{ch.title}</h3>
                  <p>{ch.whyHere}</p>

                  <div className="lc-course-steps-mini">
                    {ch.steps.map((s) => {
                      const d = doneSet.has(s.id);
                      const isPlanned = s.status === 'coming-soon';
                      return (
                        <span key={s.id} className={`lc-mini-dot ${d ? 'done' : ''}`} title={s.title}>
                          {d ? <CheckCircle2 size={12} /> : isPlanned ? <Lock size={11} /> : s.stepLabel}
                        </span>
                      );
                    })}
                  </div>

                  <div className="lc-course-foot">
                    <div className="lc-bar" style={{ flex: 1, marginTop: 0 }}>
                      <span style={{ width: `${pct}%` }} className={chDone === chTotal ? 'done' : ''} />
                    </div>
                    <span className="lc-course-cta">
                      {chDone === chTotal ? 'Replay' : chDone > 0 ? 'Continue' : 'Open'} <ArrowRight size={14} />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* COMPACT SKILL BAR STRIP (Clean, visual, full width) */}
        <section className="lc-section" aria-label="Skill mastery">
          <div className="lc-section-head">
            <h2>Your Skills</h2>
            <span className="lc-section-sub">Grows from passed checks &amp; quizzes — separate from XP.</span>
          </div>
          <div className="lc-skills-grid">
            {SKILL_CATALOG.map((sk) => {
              const m = progress.masteryBySkill[sk.id];
              const score = m?.score ?? 0;
              return (
                <div key={sk.id} className="lc-skill-chip-card">
                  <div className="lc-skill-top">
                    <span>{sk.shortLabel}</span>
                    <strong>{score}%</strong>
                  </div>
                  <div className="lc-bar">
                    <span style={{ width: `${score}%`, background: sk.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
