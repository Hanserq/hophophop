import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Lightbulb,
  Lock,
  Play,
  Radio,
  Search,
  Send,
  Sparkles,
  Terminal,
  Unlock,
} from 'lucide-react';
import { useState } from 'react';
import { formatBps } from '../engine/ip.ts';
import {
  LEARN_CHAPTERS,
  LearnCheckResult,
  StartingLevel,
} from '../engine/learnCourse.ts';
import { Link } from '../engine/model.ts';

const BW_STEPS = [1_000_000, 5_000_000, 10_000_000, 50_000_000, 100_000_000];

export function LearnPanel({
  startingLevel,
  chapterIdx,
  stepIdx,
  completedSteps,
  lastCheck,
  primaryLink,
  streamActive,
  collapsed,
  hasRightPanel,
  onToggleCollapse,
  onSelectChapter,
  onSelectStep,
  onChangeLevel,
  onSendAction,
  onToggleStream,
  onOpenArqStudio,
  onOpenLearnMore,
  onUpdateLink,
  onCheck,
  onNext,
  onShowExample,
}: {
  startingLevel: StartingLevel;
  chapterIdx: number;
  stepIdx: number;
  completedSteps: string[];
  lastCheck: LearnCheckResult | null;
  primaryLink?: Link;
  streamActive: boolean;
  collapsed: boolean;
  hasRightPanel?: boolean;
  onToggleCollapse: () => void;
  onSelectChapter: (idx: number) => void;
  onSelectStep: (idx: number) => void;
  onChangeLevel: () => void;
  onSendAction: (kind: 'send' | 'ping' | 'https' | 'dhcp' | 'dns' | 'ssh') => void;
  onToggleStream: () => void;
  onOpenArqStudio: () => void;
  onOpenLearnMore?: () => void;
  onUpdateLink: (linkId: string, patch: { bandwidthBps?: number; delayMs?: number }) => void;
  onCheck: () => void;
  onNext: () => void;
  onShowExample: () => void;
}) {
  const [showHint, setShowHint] = useState(false);

  const chapter = LEARN_CHAPTERS[Math.min(chapterIdx, LEARN_CHAPTERS.length - 1)];
  const step = chapter.steps[Math.min(stepIdx, chapter.steps.length - 1)];
  const doneSet = new Set(completedSteps);
  const stepDone = doneSet.has(step.id);

  const totalSteps = LEARN_CHAPTERS.reduce((a, c) => a + c.steps.length, 0);
  const totalDone = LEARN_CHAPTERS.reduce(
    (a, c) => a + c.steps.filter((s) => doneSet.has(s.id)).length,
    0,
  );
  const hasNext =
    stepIdx < chapter.steps.length - 1 || chapterIdx < LEARN_CHAPTERS.length - 1;

  if (collapsed) {
    return (
      <button
        className="learn-dock-pill"
        onClick={onToggleCollapse}
        title="Expand chapter & lesson dock"
      >
        <span className={`mission-dot ${stepDone ? 'pass' : ''}`} />
        <strong>Ch.{chapter.number} · {step.stepLabel}</strong>
        <span>{step.title}</span>
        <span className="learn-pill-count">({totalDone}/{totalSteps})</span>
        <ChevronDown size={15} />
      </button>
    );
  }

  return (
    <section className={`learn-dock ${hasRightPanel ? 'with-right' : ''}`} aria-label="Chapter and lesson dock">
      {/* Slim Top Strip: Progress + All 10 Chapters + Lesson Pills + Collapse */}
      <div className="learn-dock-bar">
        <span className="learn-dock-badge">Learn ({totalDone}/{totalSteps})</span>

        <div className="learn-ch-row" role="tablist" aria-label="Chapters">
          {LEARN_CHAPTERS.map((ch, idx) => {
            const allDone = ch.steps.every((s) => doneSet.has(s.id));
            return (
              <button
                key={ch.id}
                role="tab"
                aria-selected={idx === chapterIdx}
                className={`learn-ch-btn ${idx === chapterIdx ? 'active' : ''} ${allDone ? 'done' : ''}`}
                onClick={() => {
                  onSelectChapter(idx);
                  setShowHint(false);
                }}
                title={`Ch. ${ch.number}: ${ch.title} (${ch.levelTag})`}
              >
                {allDone ? <Check size={12} /> : ch.number}
              </button>
            );
          })}
        </div>

        <div className="toolbar-sep" style={{ height: '18px' }} />

        <div className="learn-step-row" role="tablist" aria-label="Lessons in chapter">
          {chapter.steps.map((s, idx) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={idx === stepIdx}
              className={`learn-step-btn ${idx === stepIdx ? 'active' : ''} ${doneSet.has(s.id) ? 'done' : ''}`}
              onClick={() => {
                onSelectStep(idx);
                setShowHint(false);
              }}
            >
              {doneSet.has(s.id) ? '✓ ' : ''}
              {s.stepLabel}
            </button>
          ))}
        </div>

        <div className="learn-bar-spacer" />

        <button className="btn btn-sm" onClick={onChangeLevel} title="Switch starting level">
          Lv.{startingLevel}
        </button>
        <button className="btn btn-sm" onClick={onToggleCollapse} title="Hide lesson dock">
          <ChevronUp size={14} /> Hide
        </button>
      </div>

      {/* Two Side-by-Side Readable Boxes: Chapter (Left) + Lesson & Task (Right) */}
      <div className="learn-dock-grid">
        {/* Box 1: Chapter Overview */}
        <div className="learn-box">
          <div className="learn-box-eyebrow">
            Chapter {chapter.number} · {chapter.levelTag}
          </div>
          <h3 className="learn-box-title">{chapter.title}</h3>
          <p className="learn-box-text">{chapter.whyHere}</p>
        </div>

        {/* Box 2: Active Lesson + Task + Actions */}
        <div className="learn-box learn-box-lesson">
          <div className="learn-lesson-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="learn-box-eyebrow" style={{ margin: 0 }}>
                Lesson {step.stepLabel}
              </span>
              <h3 className="learn-box-title" style={{ margin: 0 }}>{step.title}</h3>
            </div>
            {stepDone ? (
              <span className="badge badge-emerald">Passed</span>
            ) : step.status === 'coming-soon' ? (
              <span className="badge badge-slate">Coming soon</span>
            ) : (
              <span className="badge badge-slate">+{step.xp} XP</span>
            )}
          </div>

          <p className="learn-box-text">
            {step.concept} <span style={{ color: '#52525b', fontStyle: 'italic' }}>{step.analogy}</span>
          </p>

          <div className="learn-task-line">
            <strong>Task:</strong> {step.task}
          </div>

          {/* Inline compact bandwidth & delay row when unlocked */}
          {step.ui.showLinkSpeedControl && primaryLink && (
            <div className="learn-inline-link">
              <div className="learn-inline-group">
                <span className="learn-inline-lbl">Speed</span>
                <div className="pill-row">
                  {BW_STEPS.map((bps) => (
                    <button
                      key={bps}
                      className={`chip ${primaryLink.bandwidthBps === bps ? 'active' : ''}`}
                      onClick={() => onUpdateLink(primaryLink.id, { bandwidthBps: bps })}
                    >
                      {bps >= 1_000_000 ? `${bps / 1_000_000}M` : formatBps(bps)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="learn-inline-group">
                <span className="learn-inline-lbl">Delay {primaryLink.propagationDelayMs.toFixed(0)} ms</span>
                <input
                  type="range"
                  min={1}
                  max={40}
                  step={1}
                  value={primaryLink.propagationDelayMs}
                  onChange={(e) => onUpdateLink(primaryLink.id, { delayMs: Number(e.target.value) })}
                  style={{ width: '110px' }}
                />
              </div>
            </div>
          )}

          {/* Action Row */}
          <div className="learn-actions-row">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
              {step.ui.allowedTraffic.includes('send') && !step.arqDayIds && (
                <button className="btn btn-emerald btn-sm" onClick={() => onSendAction('send')}>
                  <Send size={13} /> Send
                </button>
              )}
              {step.streamConfig && (
                <button
                  className={`btn btn-sm ${streamActive ? 'btn-orange active' : 'btn-amber'}`}
                  onClick={onToggleStream}
                >
                  <Radio size={13} /> {streamActive ? 'Stop Stream' : 'Start 2.4M Stream'}
                </button>
              )}
              {step.arqDayIds && (
                <button className="btn btn-primary btn-sm" onClick={onOpenArqStudio}>
                  <Layers size={13} /> Open ARQ Studio
                </button>
              )}
              {step.id === 'l-8-1' || step.id === 'l-8-2' ? (
                <>
                  <button className="btn btn-sky btn-sm" onClick={() => onSendAction('dhcp')}>
                    <Sparkles size={13} /> DHCP
                  </button>
                  <button className="btn btn-violet btn-sm" onClick={() => onSendAction('dns')}>
                    <Search size={13} /> DNS
                  </button>
                </>
              ) : null}
              {step.id === 'l-9-1' || step.id === 'l-9-2' ? (
                <>
                  <button className="btn btn-danger btn-sm" onClick={() => onSendAction('ssh')}>
                    <Terminal size={13} /> SSH :22
                  </button>
                  <button className="btn btn-indigo btn-sm" onClick={() => onSendAction('https')}>
                    <Lock size={13} /> HTTPS :443
                  </button>
                </>
              ) : null}
              {step.id === 'l-10-1' && (
                <button className="btn btn-emerald btn-sm" onClick={() => onSendAction('ping')}>
                  <Play size={13} /> Test Scanner
                </button>
              )}
              <button className="btn btn-sm" onClick={onShowExample}>
                Show Solved
              </button>
              {step.unlockLabel && !stepDone && (
                <span className="learn-unlock-hint">
                  <Unlock size={12} /> Unlocks: {step.unlockLabel}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              {onOpenLearnMore && (
                <button className="btn btn-sm" onClick={onOpenLearnMore} title="Open deep theory, worked examples, diagrams & quiz">
                  <BookOpen size={13} /> Learn More
                </button>
              )}
              <button className="btn btn-icon btn-sm" onClick={() => setShowHint((h) => !h)} title="Toggle hint">
                <Lightbulb size={15} color="#b45309" />
              </button>
              <button className="btn btn-primary btn-sm" onClick={onCheck}>
                Check Step
              </button>
              {stepDone && hasNext && (
                <button className="btn btn-emerald btn-sm" onClick={onNext}>
                  Next <ArrowRight size={13} />
                </button>
              )}
            </div>
          </div>

          {showHint && <div className="hint-box" style={{ padding: '6px 10px', fontSize: '12.5px' }}>{step.hint}</div>}

          {lastCheck && (
            <div className={`studio-feedback ${lastCheck.passed ? 'ok' : 'err'}`} style={{ marginTop: 0, padding: '6px 10px', fontSize: '12.5px' }}>
              <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {lastCheck.passed && <CheckCircle2 size={14} />}
                {lastCheck.headline}:
              </strong>{' '}
              {lastCheck.detail}
              {!lastCheck.passed && lastCheck.suggestion ? ` — ${lastCheck.suggestion}` : ''}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
