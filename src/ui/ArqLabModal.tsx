import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Trophy,
  X,
} from 'lucide-react';
import {
  ARQ_PROTOCOLS,
  ArqEvent,
  ArqProtocol,
  simulateArqProtocol,
} from '../engine/arqLab.ts';

const EVENT_BADGE: Record<ArqEvent['kind'], { label: string; cls: string }> = {
  SEND: { label: 'SEND', cls: 'badge-blue' },
  RETRANSMIT: { label: 'RESEND', cls: 'badge-indigo' },
  DELIVER: { label: 'DELIVERED', cls: 'badge-emerald' },
  DROP_FRAME: { label: 'DROPPED', cls: 'badge-red' },
  CORRUPT_CRC: { label: 'CRC FAIL', cls: 'badge-orange' },
  BUFFER_OOO: { label: 'BUFFERED', cls: 'badge-teal' },
  DISCARD_OOO: { label: 'DISCARDED', cls: 'badge-red' },
  DUPLICATE_DISCARD: { label: 'DUP DROP', cls: 'badge-amber' },
  ACK_SEND: { label: 'ACK', cls: 'badge-emerald' },
  ACK_DROP: { label: 'ACK LOST', cls: 'badge-red' },
  ACK_RECV: { label: 'ACK OK', cls: 'badge-emerald' },
  NAK_SEND: { label: 'NAK', cls: 'badge-amber' },
  TIMEOUT: { label: 'TIMEOUT', cls: 'badge-orange' },
  HANG_NOTE: { label: 'STALLED', cls: 'badge-red' },
  COMPLETE: { label: 'DONE', cls: 'badge-emerald' },
};

export function ArqLabModal({
  onAwardQuizXp,
  onClose,
}: {
  onAwardQuizXp: () => void;
  onClose: () => void;
}) {
  const [protocol, setProtocol] = useState<ArqProtocol>('go-back-n');
  const [message, setMessage] = useState('Meet at Quad 7pm!');
  const [windowSize, setWindowSize] = useState(4);
  const [dropFrames, setDropFrames] = useState<number[]>([2]);
  const [corruptFrames, setCorruptFrames] = useState<number[]>([]);
  const [dropAcks, setDropAcks] = useState<number[]>([]);

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [quizAnswer, setQuizAnswer] = useState<string | null>(null);

  const meta = ARQ_PROTOCOLS.find((p) => p.id === protocol) ?? ARQ_PROTOCOLS[0];

  const sim = useMemo(
    () =>
      simulateArqProtocol({
        protocol,
        message,
        windowSize,
        faults: {
          dropFrameIndices: dropFrames,
          corruptFrameIndices: corruptFrames,
          dropAckIndices: dropAcks,
        },
      }),
    [protocol, message, windowSize, dropFrames, corruptFrames, dropAcks],
  );

  // Live side-by-side comparison vs Selective Repeat when running Go-Back-N (or vice versa)
  const srCompare = useMemo(
    () =>
      simulateArqProtocol({
        protocol: 'selective-repeat',
        message,
        windowSize,
        faults: {
          dropFrameIndices: dropFrames,
          corruptFrameIndices: corruptFrames,
          dropAckIndices: dropAcks,
        },
      }),
    [message, windowSize, dropFrames, corruptFrames, dropAcks],
  );
  const gbnCompare = useMemo(
    () =>
      simulateArqProtocol({
        protocol: 'go-back-n',
        message,
        windowSize,
        faults: {
          dropFrameIndices: dropFrames,
          corruptFrameIndices: corruptFrames,
          dropAckIndices: dropAcks,
        },
      }),
    [message, windowSize, dropFrames, corruptFrames, dropAcks],
  );

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [protocol, message, windowSize, dropFrames, corruptFrames, dropAcks]);

  useEffect(() => {
    if (!playing) return;
    if (stepIdx >= sim.events.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(sim.events.length - 1, prev + 1));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [playing, stepIdx, sim.events.length]);

  const currentEvent = sim.events[Math.min(stepIdx, sim.events.length - 1)];
  const visibleEvents = sim.events.slice(0, stepIdx + 1);
  const acceptedSet = new Set(currentEvent?.acceptedIndices ?? []);
  const bufferedSet = new Set(currentEvent?.receiverBuffered ?? []);

  const toggleIndex = (list: number[], setter: (next: number[]) => void, idx: number) => {
    setter(list.includes(idx) ? list.filter((i) => i !== idx) : [...list, idx]);
  };

  const reassembled = sim.chunks.map((c) => (acceptedSet.has(c.index) ? c.text : '___')).join(' ');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal arq-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Data Communication and ARQ Lab"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>Data Comm &amp; ARQ Lab (Real-Life Text Message)</h2>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
              Deterministic Layer-2 teaching engine — inject a dropped frame, bad CRC, or lost ACK and watch every frame&apos;s exact fate.
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close ARQ Lab">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Protocol selector */}
          <div className="arq-proto-strip">
            {ARQ_PROTOCOLS.map((p) => (
              <button
                key={p.id}
                className={`arq-proto-btn ${protocol === p.id ? 'active' : ''}`}
                onClick={() => setProtocol(p.id)}
              >
                <div className="arq-proto-name">{p.shortName}</div>
                <div className="arq-proto-layer">{p.osiLayer}</div>
              </button>
            ))}
          </div>

          <div className="arq-explainer">
            <div>
              <strong>{meta.name}:</strong> {meta.summary}
              <div style={{ marginTop: '4px', color: '#0f766e', fontSize: '12px' }}>
                <MessageSquare size={12} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
                <strong>Real-life analogy:</strong> {meta.realLife}
              </div>
            </div>
            <span className="badge badge-indigo" style={{ alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>
              {meta.formula}
            </span>
          </div>

          {/* Controls */}
          <div className="arq-controls-grid">
            <div className="field-row">
              <label>Rakhib&apos;s text message (auto-split into frames)</label>
              <input
                type="text"
                maxLength={48}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Meet at Quad 7pm!"
              />
            </div>
            {meta.supportsWindow && (
              <div className="field-row">
                <label>
                  <span>Window Size N</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{windowSize} frames</span>
                </label>
                <input
                  type="range"
                  min={2}
                  max={Math.max(2, sim.chunks.length)}
                  value={windowSize}
                  onChange={(e) => setWindowSize(Number(e.target.value))}
                />
              </div>
            )}
          </div>

          {/* Interactive Fault Injection Per Frame */}
          <div className="card">
            <div className="card-title">Inject Faults Per Frame (first attempt only)</div>
            <div className="arq-chunks-row">
              {sim.chunks.map((c) => {
                const isDrop = dropFrames.includes(c.index);
                const isCorrupt = corruptFrames.includes(c.index);
                const isAckDrop = dropAcks.includes(c.index);
                const isAccepted = acceptedSet.has(c.index);
                const isBuffered = bufferedSet.has(c.index);
                return (
                  <div
                    key={c.index}
                    className={`arq-chunk-card ${isAccepted ? 'accepted' : isBuffered ? 'buffered' : ''}`}
                  >
                    <div className="arq-chunk-top">
                      <strong>{c.seqLabel}</strong>
                      <span className="arq-chunk-text">&ldquo;{c.text}&rdquo;</span>
                    </div>
                    <div className="arq-fault-toggles">
                      <button
                        className={`chip ${isDrop ? 'fault-active' : ''}`}
                        onClick={() => toggleIndex(dropFrames, setDropFrames, c.index)}
                        title="Drop frame on wire"
                      >
                        Drop
                      </button>
                      <button
                        className={`chip ${isCorrupt ? 'fault-active' : ''}`}
                        onClick={() => toggleIndex(corruptFrames, setCorruptFrames, c.index)}
                        title="Corrupt CRC checksum"
                      >
                        CRC
                      </button>
                      <button
                        className={`chip ${isAckDrop ? 'fault-active' : ''}`}
                        onClick={() => toggleIndex(dropAcks, setDropAcks, c.index)}
                        title="Drop receiver ACK"
                      >
                        ACK✕
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Playback + Live Reassembly */}
          <div className="arq-stage-bar">
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (stepIdx >= sim.events.length - 1) setStepIdx(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? <Pause size={13} /> : <Play size={13} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx((prev) => Math.min(sim.events.length - 1, prev + 1));
                }}
                disabled={stepIdx >= sim.events.length - 1}
              >
                <StepForward size={13} /> Step
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx(sim.events.length - 1);
                }}
              >
                Jump End
              </button>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setPlaying(false);
                  setStepIdx(0);
                }}
              >
                <RotateCcw size={13} /> Reset
              </button>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: '#475569' }}>
                Step {stepIdx + 1}/{sim.events.length}
              </span>
            </div>

            <div className="arq-reassembly">
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#475569' }}>GUNGUN&apos;S SCREEN:</span>{' '}
              <code>{reassembled}</code>
            </div>
          </div>

          {/* Event Timeline */}
          <div className="arq-timeline">
            {visibleEvents.map((ev) => {
              const badge = EVENT_BADGE[ev.kind];
              const isCurrent = ev.step === currentEvent?.step;
              return (
                <div key={ev.step} className={`arq-event-row ${isCurrent ? 'current' : ''}`}>
                  <span className="arq-step-num">#{ev.step}</span>
                  <span className={`badge ${badge.cls}`}>{badge.label}</span>
                  <span className="arq-arrow">
                    {ev.kind.startsWith('ACK') || ev.kind === 'NAK_SEND' ? 'Gungun → Rakhib' : 'Rakhib → Gungun'}
                  </span>
                  <span className="arq-ev-text">{ev.explanation}</span>
                </div>
              );
            })}
          </div>

          {/* Metrics & GBN vs SR Comparison */}
          <div className="arq-metrics-grid">
            <div className="card">
              <div className="card-title">This Run ({meta.shortName})</div>
              <div className="kv-grid">
                <span className="kv-key">Frames Sent</span>
                <span className="kv-val">{sim.totalTransmissions}</span>
                <span className="kv-key">Retransmissions</span>
                <span className="kv-val">{sim.retransmissions}</span>
                <span className="kv-key">Discarded (OOO)</span>
                <span className="kv-val">{sim.discardedOutOfOrder}</span>
                <span className="kv-key">Dup Discarded</span>
                <span className="kv-val">{sim.duplicatesDiscarded}</span>
                <span className="kv-key">Efficiency</span>
                <span className="kv-val" style={{ fontWeight: 800, color: sim.efficiencyPct >= 75 ? '#059669' : '#d97706' }}>
                  {sim.efficiencyPct}% ({sim.deliveredCount}/{sim.chunks.length} ok)
                </span>
              </div>
            </div>

            <div className="card">
              <div className="card-title">Go-Back-N vs Selective Repeat (Same Faults)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span><strong>Go-Back-N:</strong> {gbnCompare.totalTransmissions} sent · {gbnCompare.discardedOutOfOrder} wasted OOO</span>
                  <span className="badge badge-amber">{gbnCompare.efficiencyPct}% eff</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span><strong>Selective Repeat:</strong> {srCompare.totalTransmissions} sent · 0 wasted OOO</span>
                  <span className="badge badge-emerald">{srCompare.efficiencyPct}% eff</span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569' }}>
                  {srCompare.totalTransmissions < gbnCompare.totalTransmissions
                    ? `Selective Repeat saved ${gbnCompare.totalTransmissions - srCompare.totalTransmissions} extra frame transmission(s) by buffering out-of-order chunks!`
                    : 'Drop a frame inside a sliding window (e.g. F2) to see Selective Repeat save retransmissions vs Go-Back-N.'}
                </div>
              </div>
            </div>
          </div>

          {/* Mini Predict Challenge (+120 XP) */}
          <div className="predict-box">
            <div className="predict-label">
              <Trophy size={12} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
              ARQ Quick Challenge (+120 XP)
            </div>
            <div className="predict-prompt">
              Window N = 4. Frame F2 drops on the wire while F3, F4, F5 arrive undamaged. Which protocol keeps F3–F5 buffered and resends ONLY F2?
            </div>
            <div className="pill-row">
              {[
                { id: 'simplest', label: 'Simplest Protocol' },
                { id: 'gbn', label: 'Go-Back-N ARQ' },
                { id: 'sr', label: 'Selective Repeat ARQ' },
              ].map((opt) => {
                const picked = quizAnswer === opt.id;
                const ok = opt.id === 'sr';
                return (
                  <button
                    key={opt.id}
                    className={`btn btn-sm ${picked ? (ok ? 'btn-emerald' : 'btn-danger') : ''}`}
                    onClick={() => {
                      setQuizAnswer(opt.id);
                      if (ok) onAwardQuizXp();
                    }}
                  >
                    {picked && (ok ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />)}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {quizAnswer && (
              <div className="predict-feedback">
                {quizAnswer === 'sr'
                  ? 'Correct! Selective Repeat buffers valid out-of-order frames F3–F5 and retransmits only F2 (+120 XP awarded once).'
                  : 'Not quite — try Go-Back-N vs Selective Repeat with F2 dropped above and compare "Discarded (OOO)"!'}
              </div>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Back to Campus <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
