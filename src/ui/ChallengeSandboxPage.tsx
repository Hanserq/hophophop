import { createPortal } from 'react-dom';
import { ToolbarPicker } from './ToolbarPicker.tsx';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Dices,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { ChallengeRecord } from '../app/progress.ts';
import {
  CHALLENGE_ARCHETYPES,
  ChallengeArchetypeId,
  ChallengeGradeResult,
  ChallengeInstance,
} from '../engine/challengeSandbox.ts';

export function ChallengeSandboxHub({
  toolbar,
  history,
  onLaunchChallenge,
  onBackHome,
}: {
  toolbar: HTMLDivElement | null;
  history: Record<string, ChallengeRecord>;
  onLaunchChallenge: (id: ChallengeArchetypeId, seed: number) => void;
  onBackHome: () => void;
}) {
  const [seeds, setSeeds] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const c of CHALLENGE_ARCHETYPES) init[c.id] = 42;
    return init;
  });

  const reroll = (id: string) => {
    setSeeds((prev) => ({
      ...prev,
      [id]: Math.floor(10 + Math.random() * 980),
    }));
  };

  return (
    <div className="lc-home-scroll">
      {toolbar && createPortal(
        <ToolbarPicker name="Start challenge" caption="Start challenge" value=""
          onSelect={(id) => onLaunchChallenge(id as ChallengeArchetypeId, seeds[id])}>
          <option value="" disabled>Choose a challenge</option>
          {CHALLENGE_ARCHETYPES.map((c, i) => (
            <option key={c.id} value={c.id}>{history[c.id]?.solved ? '✓ ' : ''}{i + 1}. {c.title} · Seed {seeds[c.id]}</option>
          ))}
        </ToolbarPicker>, toolbar
      )}
      <div className="lc-home-inner">
        <div className="lc-challenge-header">
          <button className="btn btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Hub
          </button>
          <div>
            <h1>Challenge Sandbox</h1>
            <p className="lc-hero-sub">
              Start a network challenge, then choose Open Lab to trace the fault. Grade your repair against the scenario objectives.
            </p>
          </div>
        </div>

        <div className="lc-challenge-grid">
          {CHALLENGE_ARCHETYPES.map((c) => {
            const rec = history[c.id];
            const seed = seeds[c.id] ?? 42;
            return (
              <article key={c.id} className={`lc-ch-card ${rec?.solved ? 'solved' : ''}`}>
                <div className="lc-ch-card-top">
                  <span>Difficulty {c.difficulty} / 5</span>
                  {rec?.solved ? (
                    <span className="badge badge-emerald">
                      <CheckCircle2 size={11} style={{ verticalAlign: '-1px', marginRight: '3px' }} />
                      Solved
                    </span>
                  ) : (
                    <span className="badge badge-slate">
                      <Clock size={11} style={{ verticalAlign: '-1px', marginRight: '3px' }} />
                      ~{c.estimatedMin} min
                    </span>
                  )}
                </div>

                <h3>{c.title}</h3>
                <p>{c.summary}</p>

                <div className="lc-ch-seed-row">
                  <span className="lc-seed-pill">Seed #{seed}</span>
                  <button className="btn btn-sm" onClick={() => reroll(c.id)} title="Generate a new validated seed">
                    <Dices size={13} /> New Seed
                  </button>
                </div>

                {rec && (
                  <div className="lc-ch-stats">
                    <span>{rec.attempts} attempt(s)</span>
                    {rec.bestTimeSec !== undefined && <span>Best {rec.bestTimeSec}s</span>}
                    <span>{rec.hintsUsed} hint(s)</span>
                  </div>
                )}

                <button
                  className="primary"
                  style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}
                  onClick={() => onLaunchChallenge(c.id, seed)}
                >
                  <Play size={14} fill="currentColor" />
                  {rec?.solved ? 'Replay Challenge' : 'Start Challenge'}
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChallengeActivePanel({
  challenge,
  lastGrade,
  hintsRevealed,
  arqChoiceId,
  onPickArqChoice,
  onRevealHint,
  onCheck,
  onReset,
  onExit,
}: {
  challenge: ChallengeInstance;
  lastGrade: ChallengeGradeResult | null;
  hintsRevealed: number;
  arqChoiceId?: string;
  onPickArqChoice: (id: string) => void;
  onRevealHint: () => void;
  onCheck: () => void;
  onReset: () => void;
  onExit: () => void;
}) {
  return (
    <aside className="lc-challenge-panel" aria-label="Active Challenge objectives">
      <div className="lc-cp-head">
        <div>
          <div className="lc-drawer-eyebrow">
            <span style={{ color: '#dc2626', fontWeight: 800 }}>CHALLENGE</span>
            <span>Seed #{challenge.seed}</span>
          </div>
          <h3>{challenge.title}</h3>
        </div>
        <button className="btn btn-sm" onClick={onExit} title="Back to Challenge Sandbox">
          <ArrowLeft size={13} /> Exit
        </button>
      </div>

      <p className="lc-cp-brief">{challenge.brief}</p>
      {challenge.kind === "campus" && <p>Choose Open Lab to capture traffic and test repairs from a device terminal.</p>}

      <div className="lc-cp-obj">
        <div className="lc-mini-head">Constraints</div>
        <ul>
          {challenge.objectives.map((o, i) => (
            <li key={i}>{o}</li>
          ))}
        </ul>
      </div>

      {challenge.kind === 'arq' && challenge.arqParams && (
        <div className="lc-cp-arq">
          <div className="lc-mini-head">Diagnosis Question</div>
          <p>{challenge.arqParams.question}</p>
          <div className="lc-quiz-opts">
            {challenge.arqParams.choices.map((ch) => (
              <button
                key={ch.id}
                className={`lc-quiz-opt ${arqChoiceId === ch.id ? 'selected' : ''}`}
                onClick={() => onPickArqChoice(ch.id)}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {lastGrade && (
        <div className={`lc-cp-grade ${lastGrade.passed ? 'ok' : 'bad'}`}>
          <div className="lc-cp-grade-head">
            {lastGrade.passed ? <ShieldCheck size={16} /> : <AlertTriangle size={16} />}
            <strong>{lastGrade.headline}</strong>
          </div>
          <div className="lc-cp-constraints">
            {lastGrade.constraints.map((c) => (
              <div key={c.id} className="lc-cp-c-row">
                {c.passed ? <CheckCircle2 size={13} color="#059669" /> : <XCircle size={13} color="#dc2626" />}
                <span className="lc-cp-c-label">{c.label}</span>
                <span className="lc-cp-c-val">{c.measured} / {c.target}</span>
              </div>
            ))}
          </div>
          {lastGrade.passed && (
            <div className="lc-cp-debrief">
              <strong>Debrief:</strong> {lastGrade.debrief}
            </div>
          )}
        </div>
      )}

      {hintsRevealed > 0 && (
        <div className="lc-cp-hints">
          {challenge.hints.slice(0, hintsRevealed).map((h, i) => (
            <div key={i} className="lc-hint-item">
              <Lightbulb size={12} /> <span><strong>Hint {i + 1}:</strong> {h}</span>
            </div>
          ))}
        </div>
      )}

      <div className="lc-cp-actions">
        <button className="btn btn-emerald btn-sm" onClick={onCheck}>
          <CheckCircle2 size={13} /> Grade Solution
        </button>
        {hintsRevealed < challenge.hints.length && (
          <button className="btn btn-sm" onClick={onRevealHint}>
            <Lightbulb size={13} /> Hint ({hintsRevealed}/{challenge.hints.length})
          </button>
        )}
        <button className="btn btn-sm" onClick={onReset} title="Reset challenge">
          <RotateCcw size={13} /> Reset
        </button>
      </div>
    </aside>
  );
}
