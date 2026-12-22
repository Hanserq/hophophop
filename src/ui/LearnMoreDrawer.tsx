import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { DiagramKind, LessonRichContent } from '../engine/lessonContent.ts';

function ProtocolDiagram({ kind }: { kind: DiagramKind }) {
  if (kind === 'gbn-window') {
    return (
      <figure className="lc-diagram" aria-label="Go-Back-N sliding window diagram">
        <svg viewBox="0 0 460 156" role="img" aria-label="Go-Back-N sender window discards out-of-order frames F2 and F3 when F1 drops">
          <rect x="0" y="0" width="460" height="156" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <text x="16" y="22" fontSize="11" fontWeight="700" fill="#0f172a">Go-Back-N (N = 4): Drop F1 → Discard F2, F3 &amp; Replay F1..F3</text>
          {/* Sender Row */}
          <text x="16" y="54" fontSize="10" fontWeight="600" fill="#475569">Sender</text>
          <rect x="74" y="38" width="52" height="28" rx="6" fill="#d1fae5" stroke="#059669" />
          <text x="100" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">F0 ✓</text>
          {/* Window bracket around F1..F4 */}
          <rect x="132" y="33" width="224" height="38" rx="8" fill="none" stroke="#2563eb" strokeWidth="2" strokeDasharray="5 3" />
          <rect x="136" y="38" width="52" height="28" rx="6" fill="#fee2e2" stroke="#dc2626" />
          <text x="162" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991b1b">F1 ✕</text>
          <rect x="192" y="38" width="52" height="28" rx="6" fill="#fef3c7" stroke="#d97706" />
          <text x="218" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#92400e">F2</text>
          <rect x="248" y="38" width="52" height="28" rx="6" fill="#fef3c7" stroke="#d97706" />
          <text x="274" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#92400e">F3</text>
          <rect x="304" y="38" width="48" height="28" rx="6" fill="#e2e8f0" stroke="#94a3b8" />
          <text x="328" y="56" textAnchor="middle" fontSize="11" fontWeight="600" fill="#475569">F4</text>
          <text x="244" y="84" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#2563eb">Window base = F1 (timeout replays F1, F2, F3)</text>
          {/* Receiver Row */}
          <text x="16" y="118" fontSize="10" fontWeight="600" fill="#475569">Receiver</text>
          <rect x="74" y="102" width="52" height="28" rx="6" fill="#d1fae5" stroke="#059669" />
          <text x="100" y="120" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">F0 ✓</text>
          <rect x="136" y="102" width="52" height="28" rx="6" fill="#fff" stroke="#dc2626" strokeDasharray="4 2" />
          <text x="162" y="120" textAnchor="middle" fontSize="10" fontWeight="700" fill="#dc2626">exp F1</text>
          <rect x="192" y="102" width="52" height="28" rx="6" fill="#fee2e2" stroke="#dc2626" />
          <text x="218" y="120" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#991b1b">DROP</text>
          <rect x="248" y="102" width="52" height="28" rx="6" fill="#fee2e2" stroke="#dc2626" />
          <text x="274" y="120" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#991b1b">DROP</text>
          <text x="366" y="115" fontSize="9.5" fill="#475569">W_r = 1</text>
          <text x="366" y="127" fontSize="9" fill="#dc2626">no buffer!</text>
          <text x="16" y="146" fontSize="9.5" fill="#64748b">Cumulative ACK 1 confirms F0 only. GBN replays F1..F3; F4, F5 later are first-time sends.</text>
        </svg>
      </figure>
    );
  }
  if (kind === 'sr-window') {
    return (
      <figure className="lc-diagram" aria-label="Selective Repeat sliding window diagram">
        <svg viewBox="0 0 460 156" role="img" aria-label="Selective Repeat buffers F2 and F3 and retransmits only F1">
          <rect x="0" y="0" width="460" height="156" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <text x="16" y="22" fontSize="11" fontWeight="700" fill="#0f172a">Selective Repeat (N = 4): Buffer F2, F3 &amp; Resend ONLY F1</text>
          <text x="16" y="54" fontSize="10" fontWeight="600" fill="#475569">Sender</text>
          <rect x="74" y="38" width="52" height="28" rx="6" fill="#d1fae5" stroke="#059669" />
          <text x="100" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">F0 ✓</text>
          <rect x="136" y="38" width="52" height="28" rx="6" fill="#fee2e2" stroke="#dc2626" />
          <text x="162" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991b1b">F1 ↻</text>
          <rect x="192" y="38" width="52" height="28" rx="6" fill="#dbeafe" stroke="#2563eb" />
          <text x="218" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e40af">F2 ACK</text>
          <rect x="248" y="38" width="52" height="28" rx="6" fill="#dbeafe" stroke="#2563eb" />
          <text x="274" y="56" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e40af">F3 ACK</text>
          <text x="316" y="56" fontSize="10" fontWeight="700" fill="#059669">→ only F1 retried!</text>
          <text x="16" y="114" fontSize="10" fontWeight="600" fill="#475569">Receiver</text>
          <rect x="74" y="98" width="52" height="28" rx="6" fill="#d1fae5" stroke="#059669" />
          <text x="100" y="116" textAnchor="middle" fontSize="11" fontWeight="700" fill="#065f46">F0 ✓</text>
          <rect x="136" y="98" width="52" height="28" rx="6" fill="#fff" stroke="#4f46e5" strokeDasharray="4 2" />
          <text x="162" y="116" textAnchor="middle" fontSize="10" fontWeight="700" fill="#4f46e5">NAK 1</text>
          <rect x="192" y="98" width="52" height="28" rx="6" fill="#e0e7ff" stroke="#4f46e5" />
          <text x="218" y="116" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#3730a3">BUF F2</text>
          <rect x="248" y="98" width="52" height="28" rx="6" fill="#e0e7ff" stroke="#4f46e5" />
          <text x="274" y="116" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#3730a3">BUF F3</text>
          <text x="316" y="115" fontSize="9.5" fill="#475569">W_r = N (buffers)</text>
          <text x="16" y="144" fontSize="9.5" fill="#64748b">Once F1 arrives, receiver drains F1 → F2 → F3 in strict order (0 discarded out-of-order).</text>
        </svg>
      </figure>
    );
  }
  if (kind === 'sw-arq') {
    return (
      <figure className="lc-diagram" aria-label="Stop-and-Wait ARQ timeline">
        <svg viewBox="0 0 460 120" role="img" aria-label="Stop-and-Wait ARQ sends one frame and waits for ACK before sending next">
          <rect x="0" y="0" width="460" height="120" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <text x="16" y="20" fontSize="11" fontWeight="700" fill="#0f172a">Stop-and-Wait ARQ: 1-bit seq (0 / 1) + Timeout</text>
          <line x1="70" y1="36" x2="70" y2="108" stroke="#2563eb" strokeWidth="2" />
          <line x1="390" y1="36" x2="390" y2="108" stroke="#059669" strokeWidth="2" />
          <text x="70" y="32" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#2563eb">Rakhib</text>
          <text x="390" y="32" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#059669">Gungun</text>
          <line x1="72" y1="46" x2="384" y2="62" stroke="#2563eb" strokeWidth="2" />
          <text x="230" y="48" textAnchor="middle" fontSize="9.5" fill="#1e40af">F0 [seq=0] →</text>
          <line x1="388" y1="68" x2="76" y2="82" stroke="#059669" strokeWidth="2" />
          <text x="230" y="72" textAnchor="middle" fontSize="9.5" fill="#065f46">← ACK 1 (ready for seq=1)</text>
          <line x1="72" y1="88" x2="384" y2="102" stroke="#2563eb" strokeWidth="2" />
          <text x="230" y="92" textAnchor="middle" fontSize="9.5" fill="#1e40af">F1 [seq=1] →</text>
        </svg>
      </figure>
    );
  }
  if (kind === 'bandwidth-delay') {
    return (
      <figure className="lc-diagram" aria-label="Bandwidth vs propagation delay">
        <svg viewBox="0 0 460 96" role="img" aria-label="Bandwidth controls pipe width while propagation delay controls pipe length">
          <rect x="0" y="0" width="460" height="96" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <rect x="44" y="28" width="372" height="32" rx="16" fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
          <text x="230" y="48" textAnchor="middle" fontSize="11" fontWeight="700" fill="#1e40af">Length = Propagation Delay (ms) · distance / speed</text>
          <text x="230" y="78" textAnchor="middle" fontSize="10" fill="#475569">Pipe Width = Bandwidth (bps) · serialization = frame bits / bps</text>
        </svg>
      </figure>
    );
  }
  if (kind === 'queue-drain') {
    return (
      <figure className="lc-diagram" aria-label="FIFO drop-tail queue">
        <svg viewBox="0 0 460 96" role="img" aria-label="Packets fill queue when arrival exceeds link drain rate">
          <rect x="0" y="0" width="460" height="96" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <text x="16" y="22" fontSize="10.5" fontWeight="700" fill="#d97706">2.4 Mbps in →</text>
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={115 + i * 32} y={32} width="26" height="28" rx="4" fill={i === 4 ? '#fee2e2' : '#fef3c7'} stroke={i === 4 ? '#dc2626' : '#d97706'} />
          ))}
          <text x="192" y="76" textAnchor="middle" fontSize="9.5" fill="#64748b">FIFO drop-tail queue (QUEUE_FULL when full)</text>
          <text x="302" y="50" fontSize="11" fontWeight="700" fill="#0f172a">→ 1 Mbps out</text>
        </svg>
      </figure>
    );
  }
  if (kind === 'hub-vs-switch') {
    return (
      <figure className="lc-diagram" aria-label="Hub vs switch forwarding">
        <svg viewBox="0 0 460 112" role="img" aria-label="Hub floods all ports while switch sends only to learned destination port">
          <rect x="0" y="0" width="460" height="112" rx="10" fill="#f8fafc" stroke="#e2e8f0" />
          <text x="115" y="22" textAnchor="middle" fontSize="11" fontWeight="700" fill="#dc2626">Hub (L1): Floods ALL</text>
          <circle cx="115" cy="64" r="18" fill="#fee2e2" stroke="#dc2626" />
          <line x1="45" y1="64" x2="97" y2="64" stroke="#dc2626" strokeWidth="2" />
          <line x1="133" y1="54" x2="185" y2="40" stroke="#dc2626" strokeWidth="2" strokeDasharray="4 2" />
          <line x1="133" y1="74" x2="185" y2="88" stroke="#dc2626" strokeWidth="2" />
          <text x="188" y="42" fontSize="9" fill="#dc2626">leaked!</text>
          <text x="345" y="22" textAnchor="middle" fontSize="11" fontWeight="700" fill="#059669">Switch (L2): Learned Unicast</text>
          <rect x="325" y="48" width="40" height="30" rx="6" fill="#d1fae5" stroke="#059669" />
          <line x1="275" y1="64" x2="325" y2="64" stroke="#059669" strokeWidth="2" />
          <line x1="365" y1="72" x2="415" y2="88" stroke="#059669" strokeWidth="2" />
          <text x="385" y="44" fontSize="9" fill="#64748b">0 leak</text>
        </svg>
      </figure>
    );
  }
  return null;
}

export function LearnMoreDrawer({
  title,
  stepLabel,
  content,
  onQuizAnswer,
  onClose,
}: {
  title: string;
  stepLabel: string;
  content: LessonRichContent;
  onQuizAnswer: (quizId: string, passed: boolean) => void;
  onClose: () => void;
}) {
  const [selectedOpt, setSelectedOpt] = useState<string | null>(null);
  const [tab, setTab] = useState<'theory' | 'examples' | 'check'>('theory');

  const quiz = content.comprehensionCheck;
  const chosen = quiz.options.find((o) => o.id === selectedOpt);

  const handlePickQuiz = (optId: string) => {
    setSelectedOpt(optId);
    const opt = quiz.options.find((o) => o.id === optId);
    if (opt) onQuizAnswer(quiz.id, opt.correct);
  };

  return (
    <aside className="lc-drawer" role="dialog" aria-label={`Learn More: ${title}`}>
      <div className="lc-drawer-head">
        <div>
          <div className="lc-drawer-eyebrow">
            <span>Lesson {stepLabel}</span>
            <span className={`lc-scope-tag ${content.scopeStatus}`}>
              {content.scopeStatus === 'implemented' ? 'Implemented' : content.scopeStatus === 'simplified' ? 'Simplified Model' : 'Planned'}
            </span>
          </div>
          <h2>{title}</h2>
        </div>
        <button className="btn btn-icon btn-sm" onClick={onClose} aria-label="Close Learn More drawer">
          <X size={15} />
        </button>
      </div>

      <div className="lc-drawer-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'theory'} className={tab === 'theory' ? 'active' : ''} onClick={() => setTab('theory')}>
          <BookMarked size={13} /> Theory
        </button>
        <button role="tab" aria-selected={tab === 'examples'} className={tab === 'examples' ? 'active' : ''} onClick={() => setTab('examples')}>
          <FlaskConical size={13} /> Worked Examples
        </button>
        <button role="tab" aria-selected={tab === 'check'} className={tab === 'check' ? 'active' : ''} onClick={() => setTab('check')}>
          <HelpCircle size={13} /> Quick Check
        </button>
      </div>

      <div className="lc-drawer-body">
        {tab === 'theory' && (
          <>
            <div className="lc-card-block">
              <div className="lc-mini-head">Learning objectives</div>
              <ul className="lc-list">
                {content.objectives.map((obj, i) => <li key={i}>{obj}</li>)}
              </ul>
            </div>

            <div className="lc-card-block soft-blue">
              <div className="lc-mini-head">Plain English</div>
              <p>{content.plainEnglish}</p>
            </div>

            {content.diagramKind && <ProtocolDiagram kind={content.diagramKind} />}

            {content.comparison && (
              <div className="lc-card-block">
                <div className="lc-mini-head">Comparison</div>
                <div className="lc-table-wrap">
                  <table className="lc-table">
                    <thead>
                      <tr>
                        <th>Aspect</th>
                        <th>{content.comparison.leftLabel}</th>
                        <th>{content.comparison.rightLabel}</th>
                        {content.comparison.thirdLabel && <th>{content.comparison.thirdLabel}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {content.comparison.rows.map(([aspect, left, right, third], i) => (
                        <tr key={i}>
                          <td><strong>{aspect}</strong></td>
                          <td>{left}</td>
                          <td>{right}</td>
                          {content.comparison?.thirdLabel && <td>{third ?? ''}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {content.learnMore.sections.map((sec, i) => (
              <div key={i} className="lc-card-block">
                <h3>{sec.heading}</h3>
                <p>{sec.body}</p>
                {sec.formula && <pre className="lc-formula">{sec.formula}</pre>}
                {sec.bullets && (
                  <ul className="lc-list">
                    {sec.bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                  </ul>
                )}
              </div>
            ))}

            {content.learnMore.protocolSteps && (
              <div className="lc-card-block">
                <div className="lc-mini-head">Protocol steps</div>
                <ol className="lc-ol">
                  {content.learnMore.protocolSteps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              </div>
            )}

            <div className="lc-scope-box">
              <strong>Modeling boundary:</strong> {content.scopeBoundary}
            </div>
          </>
        )}

        {tab === 'examples' && (
          <>
            {content.learnMore.workedExamples.map((ex, i) => (
              <div key={i} className="lc-card-block">
                <h3>{ex.title}</h3>
                <p className="lc-muted">{ex.scenario}</p>
                <ol className="lc-ol">
                  {ex.steps.map((s, si) => <li key={si}>{s}</li>)}
                </ol>
                <div className="lc-result-box"><strong>Result:</strong> {ex.result}</div>
              </div>
            ))}

            {content.learnMore.misconceptions.length > 0 && (
              <div className="lc-card-block">
                <div className="lc-mini-head"><AlertTriangle size={12} style={{ verticalAlign: '-1px', marginRight: '4px' }} />Common misconceptions</div>
                {content.learnMore.misconceptions.map((m, i) => (
                  <div key={i} className="lc-myth-row">
                    <div><span className="lc-myth-tag">Myth</span> {m.myth}</div>
                    <div><span className="lc-truth-tag">Truth</span> {m.truth}</div>
                  </div>
                ))}
              </div>
            )}

            {content.learnMore.analogies.length > 0 && (
              <div className="lc-card-block soft-amber">
                <div className="lc-mini-head"><Lightbulb size={12} style={{ verticalAlign: '-1px', marginRight: '4px' }} />Analogy</div>
                {content.learnMore.analogies.map((a, i) => <p key={i}>{a}</p>)}
              </div>
            )}

            <div className="lc-card-block">
              <div className="lc-mini-head">Primary references</div>
              <ul className="lc-refs">
                {content.learnMore.references.map((r, i) => (
                  <li key={i}>
                    <strong>{r.title}</strong> ({r.source}) — {r.note}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {tab === 'check' && (
          <div className="lc-card-block">
            <div className="lc-mini-head">Comprehension Check</div>
            <p className="lc-quiz-q">{quiz.question}</p>
            <div className="lc-quiz-opts">
              {quiz.options.map((opt) => {
                const picked = selectedOpt === opt.id;
                const stateClass = picked ? (opt.correct ? 'correct' : 'wrong') : '';
                return (
                  <button
                    key={opt.id}
                    className={`lc-quiz-opt ${stateClass}`}
                    onClick={() => handlePickQuiz(opt.id)}
                  >
                    <span>{opt.label}</span>
                    {picked && (opt.correct ? <CheckCircle2 size={15} /> : <XCircle size={15} />)}
                  </button>
                );
              })}
            </div>
            {chosen && (
              <div className={`lc-quiz-fb ${chosen.correct ? 'ok' : 'bad'}`}>
                <strong>{chosen.correct ? 'Correct!' : 'Not quite — try again.'}</strong> {chosen.explanation}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
