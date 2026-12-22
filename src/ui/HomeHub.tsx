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
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <line x1="14" y1="22" x2="66" y2="22" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.45" />
        <rect x="6" y="14" width="16" height="16" rx="4" fill="#0d1117" stroke={accent} strokeWidth="1.8" />
        <rect x="58" y="14" width="16" height="16" rx="4" fill="#0d1117" stroke={accent} strokeWidth="1.8" />
        <circle cx="14" cy="22" r="3.5" fill={accent}>
          <animate attributeName="cx" values="20;60;20" dur="2.4s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  if (number === 2) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={9 + i * 13}
            y="13"
            width="10"
            height="18"
            rx="2.5"
            fill={i === 1 ? 'rgba(244,63,94,0.28)' : 'rgba(56,189,248,0.18)'}
            stroke={i === 1 ? '#f43f5e' : accent}
            strokeWidth="1.5"
          />
        ))}
        <rect x="7" y="9" width="40" height="26" rx="5" fill="none" stroke="#38bdf8" strokeWidth="1.6" strokeDasharray="4 3">
          <animate attributeName="x" values="7;20;7" dur="3.2s" repeatCount="indefinite" />
        </rect>
      </svg>
    );
  }
  if (number === 3) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <line x1="40" y1="22" x2="14" y2="9" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="40" y1="22" x2="66" y2="9" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="40" y1="22" x2="14" y2="35" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <line x1="40" y1="22" x2="66" y2="35" stroke={accent} strokeOpacity="0.45" strokeWidth="1.8" />
        <rect x="30" y="14" width="20" height="16" rx="4" fill="#0d1117" stroke={accent} strokeWidth="2" />
        <circle cx="40" cy="22" r="2.8" fill={accent}>
          <animate attributeName="r" values="2.5;4.5;2.5" dur="1.9s" repeatCount="indefinite" />
        </circle>
        <circle cx="14" cy="9" r="3.5" fill={accent} />
        <circle cx="66" cy="9" r="3.5" fill={accent} />
        <circle cx="14" cy="35" r="3.5" fill={accent} />
        <circle cx="66" cy="35" r="3.5" fill={accent} />
      </svg>
    );
  }
  if (number === 4) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={8 + i * 17}
            y="14"
            width="13"
            height="16"
            rx="3"
            fill={i < 3 ? 'rgba(16,185,129,0.22)' : 'rgba(56,189,248,0.22)'}
            stroke={i < 3 ? '#10b981' : '#38bdf8'}
            strokeWidth="1.6"
          />
        ))}
        <line x1="57" y1="8" x2="57" y2="36" stroke="#fafafa" strokeWidth="1.5" strokeDasharray="3 2" opacity="0.65">
          <animate attributeName="opacity" values="0.3;0.9;0.3" dur="2.2s" repeatCount="indefinite" />
        </line>
      </svg>
    );
  }
  if (number === 5) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <line x1="10" y1="22" x2="40" y2="22" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.45" />
        <line x1="40" y1="22" x2="70" y2="22" stroke="#10b981" strokeWidth="2" strokeOpacity="0.45" />
        <circle cx="40" cy="22" r="10" fill="#0d1117" stroke="#f59e0b" strokeWidth="2" />
        <path d="M36 22 L44 22 M41 19 L44 22 L41 25" stroke="#f59e0b" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="12" cy="22" r="3.5" fill="#38bdf8">
          <animate attributeName="cx" values="10;38;70" dur="2.6s" repeatCount="indefinite" />
          <animate attributeName="fill" values="#38bdf8;#f59e0b;#10b981" dur="2.6s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  if (number === 6) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <rect x="14" y="12" width="40" height="20" rx="4" fill="rgba(245,158,11,0.08)" stroke="#f59e0b" strokeWidth="1.5" />
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={18 + i * 9} y="16" width="6" height="12" rx="1.5" fill={i === 3 ? '#f43f5e' : '#f59e0b'}>
            <animate attributeName="opacity" values="0.25;1;0.25" dur="1.8s" begin={`${i * 0.28}s`} repeatCount="indefinite" />
          </rect>
        ))}
        <path d="M58 22 L72 22" stroke="#10b981" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (number === 7) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <line x1="10" y1="14" x2="70" y2="14" stroke="#f59e0b" strokeOpacity="0.3" strokeWidth="2" />
        <line x1="10" y1="30" x2="70" y2="30" stroke="#38bdf8" strokeOpacity="0.3" strokeWidth="2" />
        <circle cx="14" cy="14" r="3" fill="#f59e0b">
          <animate attributeName="cx" values="10;70" dur="1.1s" repeatCount="indefinite" />
        </circle>
        <circle cx="14" cy="14" r="3" fill="#f59e0b">
          <animate attributeName="cx" values="10;70" dur="1.1s" begin="0.55s" repeatCount="indefinite" />
        </circle>
        <circle cx="14" cy="30" r="3" fill="#38bdf8">
          <animate attributeName="cx" values="10;70;10" dur="2.6s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  if (number === 8) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <line x1="18" y1="8" x2="18" y2="36" stroke="#a5b4fc" strokeWidth="2" strokeOpacity="0.5" />
        <line x1="62" y1="8" x2="62" y2="36" stroke="#10b981" strokeWidth="2" strokeOpacity="0.5" />
        <line x1="20" y1="13" x2="60" y2="18" stroke="#38bdf8" strokeWidth="1.8" />
        <line x1="60" y1="22" x2="20" y2="27" stroke="#10b981" strokeWidth="1.8" strokeDasharray="3 2" />
        <line x1="20" y1="30" x2="60" y2="34" stroke="#a5b4fc" strokeWidth="1.8" />
        <circle cx="20" cy="13" r="2.8" fill="#38bdf8">
          <animate attributeName="cx" values="20;60;20" dur="2.2s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  if (number === 9) {
    return (
      <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
        <path d="M40 7 L54 12 V22 C54 30 47 35 40 38 C33 35 26 30 26 22 V12 Z" fill="rgba(244,63,94,0.12)" stroke="#f43f5e" strokeWidth="1.8" />
        <circle cx="10" cy="19" r="3" fill="#f43f5e">
          <animate attributeName="cx" values="8;26;8" dur="1.9s" repeatCount="indefinite" />
        </circle>
        <circle cx="10" cy="27" r="3" fill="#10b981">
          <animate attributeName="cx" values="8;72" dur="2.4s" repeatCount="indefinite" />
        </circle>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 44" className="lc-glyph" aria-hidden="true">
      <circle cx="40" cy="22" r="5" fill="#10b981" />
      <circle cx="40" cy="22" r="10" fill="none" stroke="#38bdf8" strokeWidth="1.6" opacity="0.7">
        <animate attributeName="r" values="6;18" dur="2.2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.9;0" dur="2.2s" repeatCount="indefinite" />
      </circle>
      <circle cx="40" cy="22" r="10" fill="none" stroke="#10b981" strokeWidth="1.6" opacity="0.7">
        <animate attributeName="r" values="6;18" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.9;0" dur="2.2s" begin="1.1s" repeatCount="indefinite" />
      </circle>
    </svg>
  );
}

/** Custom Nano Banana isometric fiber-optic hardware artwork with ambient motion */
function LiveHeroNetwork() {
  return (
    <div className="lc-hero-art-wrap" aria-hidden="true">
      <img src="/hero-network.jpg" alt="" className="lc-hero-art-img" />
      <div className="lc-hero-art-vignette" />
      <div className="lc-hero-art-pulse p1" />
      <div className="lc-hero-art-pulse p2" />
    </div>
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
