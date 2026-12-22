import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MousePointer2,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Scissors,
  StepForward,
} from 'lucide-react';
import {
  ARQ_PROTOCOLS,
  ArqProtocol,
  simulateArqProtocol,
} from '../engine/arqLab.ts';

type StudioTool = 'inspect' | 'scissor' | 'draw-ack';

interface DayStage {
  id: string;
  day: string;
  title: string;
  protocol: ArqProtocol;
  message: string;
  windowSize: number;
  initialDrop: number[];
  initialCorrupt: number[];
  initialDropAck: number[];
  prompt: string;
  /** Type of hands-on puzzle inside the diagram. */
  taskKind: 'order-frames' | 'draw-ack' | 'scissor-and-rewind' | 'selective-nak';
  taskHint: string;
  expectedAckFrame?: number;
  expectedAckLabel?: string;
  expectedRewindFrame?: number;
  xpReward: number;
}

const DAY_STAGES: DayStage[] = [
  {
    id: 'day-1',
    day: 'Day 1',
    title: 'How a Text Becomes Frames',
    protocol: 'simplest',
    message: 'Meet at Quad 7pm!',
    windowSize: 4,
    initialDrop: [],
    initialCorrupt: [],
    initialDropAck: [],
    prompt:
      'Before anything travels across a wire, your phone splits a message into numbered frames (F0–F3). In Simplest Protocol, Rakhib sends all frames with zero checks. Try slicing one arrow with the Scissor tool, then tap the frames in exact order below to rebuild Gungun\'s sentence.',
    taskKind: 'order-frames',
    taskHint: 'Click F0 → F1 → F2 → F3 in order to assemble "Meet at Quad 7pm!".',
    xpReward: 100,
  },
  {
    id: 'day-2',
    day: 'Day 2',
    title: 'Draw the Missing ACK Line',
    protocol: 'stop-and-wait-arq',
    message: 'See you at six',
    windowSize: 2,
    initialDrop: [],
    initialCorrupt: [],
    initialDropAck: [],
    prompt:
      'With Stop-and-Wait ARQ, Rakhib pauses after sending F1 until Gungun sends back an acknowledgement (ACK). We deliberately left out the ACK line for F1 below. Pick the Draw ACK tool, click Gungun\'s dot on F1, and drag/click to Rakhib\'s lane to complete the handshake!',
    taskKind: 'draw-ack',
    taskHint: 'Select "Draw ACK", then click the open dot on Gungun\'s side at F1 and connect it left to Rakhib\'s lane.',
    expectedAckFrame: 1,
    expectedAckLabel: 'ACK 0',
    xpReward: 120,
  },
  {
    id: 'day-3',
    day: 'Day 3',
    title: 'Go-Back-N: Cut & Rewind',
    protocol: 'go-back-n',
    message: 'Lab starts in five',
    windowSize: 4,
    initialDrop: [1],
    initialCorrupt: [],
    initialDropAck: [],
    prompt:
      'Rakhib sends a sliding window of 4 frames (F0–F3) without waiting. F1 was cut on the wire! Watch Gungun throw away F2 and F3 even though they arrived safely — Go-Back-N cannot save out-of-order frames. Decide which frame Rakhib must rewind back to, then draw the cumulative ACK line to confirm the window!',
    taskKind: 'scissor-and-rewind',
    taskHint: 'Select the frame where the gap started (F1), and use Scissor on any arrow if you want to test another cut.',
    expectedRewindFrame: 1,
    xpReward: 140,
  },
  {
    id: 'day-4',
    day: 'Day 4',
    title: 'Selective Repeat: Save Good Frames',
    protocol: 'selective-repeat',
    message: 'Bring the blue cable',
    windowSize: 4,
    initialDrop: [1],
    initialCorrupt: [],
    initialDropAck: [],
    prompt:
      'Unlike Go-Back-N, Selective Repeat keeps F2 and F3 safe inside Gungun\'s buffer slots! The dashed return arrow asking ONLY for F1 (NAK 1) is missing. Use Draw ACK/NAK to connect Gungun back to Rakhib for F1, and watch Gungun assemble the full sentence with zero wasted discards.',
    taskKind: 'selective-nak',
    taskHint: 'Pick "Draw ACK", click Gungun\'s dot beside the missing F1 row, and connect it left to Rakhib to request only F1.',
    expectedAckFrame: 1,
    expectedAckLabel: 'NAK 1',
    xpReward: 160,
  },
];

interface DiagramArrow {
  id: string;
  stepIndex: number;
  kind: 'data' | 'ack' | 'nak' | 'note';
  frameIndex: number;
  label: string;
  sub?: string;
  fromSide: 'alice' | 'bob';
  yStart: number;
  yEnd: number;
  status: 'normal' | 'dropped' | 'corrupt' | 'discarded' | 'buffered' | 'retransmit' | 'duplicate' | 'missing-ack';
  explanation: string;
  canCut: boolean;
}

const SVG_W = 680;
const ALICE_X = 112;
const BOB_X = 568;
const TOP_PAD = 64;

export function ArqStudioPage({
  completedStages,
  onCompleteStage,
  onBackToCampus,
}: {
  completedStages: Record<string, boolean>;
  onCompleteStage: (stageId: string, xp: number, title: string) => void;
  onBackToCampus: () => void;
}) {
  const [mode, setMode] = useState<'stages' | 'sandbox'>('stages');
  const [stageIdx, setStageIdx] = useState(0);
  const stage = DAY_STAGES[stageIdx];

  const [protocol, setProtocol] = useState<ArqProtocol>(stage.protocol);
  const [message, setMessage] = useState(stage.message);
  const [windowSize, setWindowSize] = useState(stage.windowSize);
  const [dropFrames, setDropFrames] = useState<number[]>(stage.initialDrop);
  const [corruptFrames, setCorruptFrames] = useState<number[]>(stage.initialCorrupt);
  const [dropAcks, setDropAcks] = useState<number[]>(stage.initialDropAck);

  const [tool, setTool] = useState<StudioTool>('inspect');
  const [playhead, setPlayhead] = useState(999);
  const [playing, setPlaying] = useState(false);
  const [selectedArrowId, setSelectedArrowId] = useState<string | null>(null);

  // Interactive puzzle states
  const [pickedOrder, setPickedOrder] = useState<number[]>([]);
  const [drawnAckKey, setDrawnAckKey] = useState<string | null>(null);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number; frameIndex: number; label: string } | null>(null);
  const [cursorSvg, setCursorSvg] = useState<{ x: number; y: number } | null>(null);
  const [pickedRewind, setPickedRewind] = useState<number | null>(null);
  const [stageFeedback, setStageFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [shuffledOrder, setShuffledOrder] = useState<number[]>([2, 0, 3, 1]);

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Load stage preset cleanly when switching stage or mode
  const selectStage = (idx: number) => {
    const s = DAY_STAGES[idx];
    setMode('stages');
    setStageIdx(idx);
    setProtocol(s.protocol);
    setMessage(s.message);
    setWindowSize(s.windowSize);
    setDropFrames([...s.initialDrop]);
    setCorruptFrames([...s.initialCorrupt]);
    setDropAcks([...s.initialDropAck]);
    setPickedOrder([]);
    setDrawnAckKey(null);
    setDrawStart(null);
    setPickedRewind(null);
    setStageFeedback(null);
    setSelectedArrowId(null);
    setTool(s.taskKind === 'draw-ack' || s.taskKind === 'selective-nak' ? 'draw-ack' : 'scissor');
    setPlayhead(999);
    setPlaying(false);
  };

  useEffect(() => {
    const chunkCount = Math.max(2, simulateArqProtocol({ protocol, message, windowSize }).chunks.length);
    const arr = Array.from({ length: chunkCount }, (_, i) => i);
    // Deterministic gentle shuffle so F0 isn't already first
    const rotated = arr.length >= 4 ? [arr[2], arr[0], arr[3], arr[1], ...arr.slice(4)] : [...arr].reverse();
    setShuffledOrder(rotated);
  }, [stageIdx, message, protocol, windowSize]);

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

  // Side-by-side comparison metrics for GBN vs SR
  const gbnRef = useMemo(
    () =>
      simulateArqProtocol({
        protocol: 'go-back-n',
        message,
        windowSize,
        faults: { dropFrameIndices: dropFrames, corruptFrameIndices: corruptFrames, dropAckIndices: dropAcks },
      }),
    [message, windowSize, dropFrames, corruptFrames, dropAcks],
  );
  const srRef = useMemo(
    () =>
      simulateArqProtocol({
        protocol: 'selective-repeat',
        message,
        windowSize,
        faults: { dropFrameIndices: dropFrames, corruptFrameIndices: corruptFrames, dropAckIndices: dropAcks },
      }),
    [message, windowSize, dropFrames, corruptFrames, dropAcks],
  );

  // Convert simulation events into clean diagonal ladder-diagram arrows
  const arrows = useMemo<DiagramArrow[]>(() => {
    const list: DiagramArrow[] = [];
    let y = TOP_PAD;
    const stepY = 48;

    const events = sim.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.kind === 'SEND' || ev.kind === 'RETRANSMIT') {
        const fi = ev.frameIndex ?? 0;
        const nextEv = events[i + 1];
        let status: DiagramArrow['status'] = ev.kind === 'RETRANSMIT' ? 'retransmit' : 'normal';
        let sub = ev.text ? `"${ev.text}"` : undefined;
        let explanation = ev.explanation;

        if (nextEv && nextEv.frameIndex === fi) {
          if (nextEv.kind === 'DROP_FRAME') {
            status = 'dropped';
            sub = 'CUT / DROPPED';
            explanation = nextEv.explanation;
          } else if (nextEv.kind === 'CORRUPT_CRC') {
            status = 'corrupt';
            sub = 'BAD CRC';
            explanation = nextEv.explanation;
          } else if (nextEv.kind === 'DISCARD_OOO') {
            status = 'discarded';
            sub = 'DISCARDED (OOO)';
            explanation = nextEv.explanation;
          } else if (nextEv.kind === 'BUFFER_OOO') {
            status = 'buffered';
            sub = 'BUFFERED AT GUNGUN';
            explanation = nextEv.explanation;
          } else if (nextEv.kind === 'DUPLICATE_DISCARD') {
            status = 'duplicate';
            sub = 'DUP DISCARDED';
            explanation = nextEv.explanation;
          }
        }

        list.push({
          id: `arr-${ev.step}`,
          stepIndex: ev.step,
          kind: 'data',
          frameIndex: fi,
          label: `${ev.seqLabel ?? `F${fi}`}${ev.kind === 'RETRANSMIT' ? ' (resend)' : ''}`,
          sub,
          fromSide: 'alice',
          yStart: y,
          yEnd: y + 32,
          status,
          explanation,
          canCut: ev.kind === 'SEND',
        });
        y += stepY;

        // Deliberately render an interactive missing ACK / NAK slot on Day 2 & Day 4 until solved!
        if (
          mode === 'stages' &&
          stage.taskKind === 'draw-ack' &&
          ev.kind === 'SEND' &&
          fi === stage.expectedAckFrame &&
          status === 'normal'
        ) {
          const solved = drawnAckKey === `${stage.id}-${fi}`;
          list.push({
            id: `missing-ack-${fi}`,
            stepIndex: ev.step + 0.5,
            kind: solved ? 'ack' : 'note',
            frameIndex: fi,
            label: solved ? (stage.expectedAckLabel ?? 'ACK') : 'Missing ACK — draw Gungun → Rakhib',
            fromSide: 'bob',
            yStart: y - 10,
            yEnd: y + 20,
            status: solved ? 'normal' : 'missing-ack',
            explanation: solved
              ? 'You drew the return ACK! Rakhib now knows F1 arrived and can send the next frame.'
              : 'Select "Draw ACK", click Gungun\'s dot on the right, and connect it left to Rakhib\'s dot.',
            canCut: false,
          });
          y += 40;
        }
      } else if (ev.kind === 'ACK_RECV' || ev.kind === 'ACK_DROP' || ev.kind === 'NAK_SEND') {
        const fi = ev.frameIndex ?? 0;
        const isMissingTarget =
          mode === 'stages' &&
          stage.taskKind === 'selective-nak' &&
          ev.kind === 'NAK_SEND' &&
          fi === stage.expectedAckFrame;

        if (isMissingTarget) {
          const solved = drawnAckKey === `${stage.id}-${fi}`;
          list.push({
            id: `missing-ack-${fi}`,
            stepIndex: ev.step,
            kind: solved ? 'nak' : 'note',
            frameIndex: fi,
            label: solved ? 'NAK 1 (resend only F1)' : 'Missing NAK 1 — draw Gungun → Rakhib',
            fromSide: 'bob',
            yStart: y,
            yEnd: y + 28,
            status: solved ? 'retransmit' : 'missing-ack',
            explanation: solved
              ? 'NAK 1 reached Rakhib! Because Gungun kept F2–F3 buffered, Rakhib retransmits ONLY F1.'
              : 'Pick "Draw ACK", click Gungun\'s right dot, and connect it left to Rakhib to request only F1.',
            canCut: false,
          });
          y += 42;
          continue;
        }

        // Skip auto-drawn ACK for Day 2 F1 since user draws it!
        if (
          mode === 'stages' &&
          stage.taskKind === 'draw-ack' &&
          ev.kind === 'ACK_RECV' &&
          fi === stage.expectedAckFrame
        ) {
          continue;
        }

        list.push({
          id: `arr-${ev.step}`,
          stepIndex: ev.step,
          kind: ev.kind === 'NAK_SEND' ? 'nak' : 'ack',
          frameIndex: fi,
          label: ev.seqLabel ?? 'ACK',
          sub: ev.kind === 'ACK_DROP' ? 'ACK CUT / LOST' : undefined,
          fromSide: 'bob',
          yStart: y,
          yEnd: y + 26,
          status: ev.kind === 'ACK_DROP' ? 'dropped' : ev.kind === 'NAK_SEND' ? 'retransmit' : 'normal',
          explanation: ev.explanation,
          canCut: ev.kind === 'ACK_RECV',
        });
        y += 40;
      } else if (ev.kind === 'TIMEOUT' || ev.kind === 'HANG_NOTE') {
        list.push({
          id: `arr-${ev.step}`,
          stepIndex: ev.step,
          kind: 'note',
          frameIndex: ev.frameIndex ?? 0,
          label: ev.kind === 'HANG_NOTE' ? 'Stalled — waiting forever (no timer)' : `Timer expired on ${ev.seqLabel ?? 'frame'}`,
          fromSide: 'alice',
          yStart: y,
          yEnd: y,
          status: 'dropped',
          explanation: ev.explanation,
          canCut: false,
        });
        y += 32;
      }
    }
    return list;
  }, [sim.events, mode, stage, drawnAckKey]);

  const svgHeight = Math.max(460, (arrows[arrows.length - 1]?.yEnd ?? 360) + 70);
  const clampedPlayhead = Math.min(arrows.length, playhead);
  const visibleArrows = arrows.slice(0, clampedPlayhead);
  const selectedArrow = arrows.find((a) => a.id === selectedArrowId) ?? visibleArrows[visibleArrows.length - 1];

  useEffect(() => {
    if (!playing) return;
    if (clampedPlayhead >= arrows.length) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setPlayhead((p) => p + 1), 620);
    return () => window.clearTimeout(timer);
  }, [playing, clampedPlayhead, arrows.length]);

  const toSvgCoords = (ev: React.MouseEvent<SVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * SVG_W,
      y: ((ev.clientY - rect.top) / rect.height) * svgHeight,
    };
  };

  const handleCutArrow = (arr: DiagramArrow) => {
    if (arr.kind === 'data') {
      setDropFrames((prev) =>
        prev.includes(arr.frameIndex)
          ? prev.filter((f) => f !== arr.frameIndex)
          : [...prev, arr.frameIndex],
      );
      setPlayhead(999);
    } else if (arr.kind === 'ack') {
      setDropAcks((prev) =>
        prev.includes(arr.frameIndex)
          ? prev.filter((f) => f !== arr.frameIndex)
          : [...prev, arr.frameIndex],
      );
      setPlayhead(999);
    }
  };

  const handleSvgMouseMove = (ev: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'draw-ack' && drawStart) {
      setCursorSvg(toSvgCoords(ev));
    }
  };

  const handleFinishDrawAtAlice = (targetFrameIndex: number) => {
    if (!drawStart) return;
    if (drawStart.frameIndex === targetFrameIndex) {
      setDrawnAckKey(`${stage.id}-${targetFrameIndex}`);
      setDrawStart(null);
      setCursorSvg(null);
      setStageFeedback({
        ok: true,
        text:
          stage.taskKind === 'selective-nak'
            ? 'NAK 1 connected! Rakhib retransmits only F1 while F2–F3 stay safe in Gungun\'s buffer.'
            : 'ACK line connected! Now Rakhib knows F1 arrived and completes the flow.',
      });
      onCompleteStage(stage.id, stage.xpReward, `${stage.day}: ${stage.title}`);
    } else {
      setDrawStart(null);
      setCursorSvg(null);
      setStageFeedback({
        ok: false,
        text: 'Connect Gungun\'s dot across to Rakhib\'s matching dot on the same dashed row.',
      });
    }
  };

  const handlePickOrderChunk = (idx: number) => {
    if (pickedOrder.includes(idx)) return;
    const expectedNext = pickedOrder.length;
    if (idx === expectedNext) {
      const next = [...pickedOrder, idx];
      setPickedOrder(next);
      if (next.length === sim.chunks.length) {
        setStageFeedback({ ok: true, text: `Reassembled "${sim.chunks.map((c) => c.text).join(' ')}" in exact frame order!` });
        onCompleteStage(stage.id, stage.xpReward, `${stage.day}: ${stage.title}`);
      } else {
        setStageFeedback(null);
      }
    } else {
      setStageFeedback({ ok: false, text: `Oops — expected F${expectedNext} next, not F${idx}. Frames must arrive in sequence!` });
    }
  };

  const handleCheckRewind = (fi: number) => {
    setPickedRewind(fi);
    if (fi === stage.expectedRewindFrame) {
      setStageFeedback({
        ok: true,
        text: `Spot on! Go-Back-N must rewind all the way back to F${fi} and replay F${fi}..F3 (${gbnRef.discardedOutOfOrder} out-of-order frame(s) were wasted).`,
      });
      onCompleteStage(stage.id, stage.xpReward, `${stage.day}: ${stage.title}`);
    } else {
      setStageFeedback({
        ok: false,
        text: `Not F${fi} — look at the first frame marked CUT/DROPPED on the diagram!`,
      });
    }
  };

  const meta = ARQ_PROTOCOLS.find((p) => p.id === protocol) ?? ARQ_PROTOCOLS[0];
  const doneCount = DAY_STAGES.filter((s) => completedStages[s.id]).length;

  return (
    <div className="arq-page">
      {/* Left Curriculum Sidebar */}
      <aside className="arq-sidebar">
        <div className="arq-side-head">
          <button className="btn btn-sm" onClick={onBackToCampus}>
            <ArrowLeft size={14} /> Campus
          </button>
          <span className="arq-progress-tag">{doneCount}/4 days done</span>
        </div>

        <div className="segmented" style={{ width: '100%' }}>
          <button
            style={{ flex: 1 }}
            className={mode === 'stages' ? 'active' : ''}
            onClick={() => selectStage(stageIdx)}
          >
            4-Day Guide
          </button>
          <button
            style={{ flex: 1 }}
            className={mode === 'sandbox' ? 'active' : ''}
            onClick={() => {
              setMode('sandbox');
              setStageFeedback(null);
            }}
          >
            Free Sandbox
          </button>
        </div>

        {mode === 'stages' ? (
          <div className="arq-day-list">
            {DAY_STAGES.map((s, idx) => {
              const done = Boolean(completedStages[s.id]);
              return (
                <button
                  key={s.id}
                  className={`arq-day-item ${idx === stageIdx ? 'active' : ''}`}
                  onClick={() => selectStage(idx)}
                >
                  <div className="arq-day-meta">
                    <span>{s.day}</span>
                    {done ? (
                      <span className="arq-done-check"><Check size={12} /> Done</span>
                    ) : (
                      <span>+{s.xpReward} XP</span>
                    )}
                  </div>
                  <div className="arq-day-title">{s.title}</div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="arq-sandbox-controls">
            <div className="field-row">
              <label>Protocol</label>
              <select value={protocol} onChange={(e) => setProtocol(e.target.value as ArqProtocol)}>
                {ARQ_PROTOCOLS.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <label>Text message</label>
              <input type="text" maxLength={40} value={message} onChange={(e) => setMessage(e.target.value)} />
            </div>
            {meta.supportsWindow && (
              <div className="field-row">
                <label>
                  <span>Window size N</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{windowSize}</span>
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
            <button
              className="btn btn-sm"
              onClick={() => {
                setDropFrames([]);
                setCorruptFrames([]);
                setDropAcks([]);
              }}
            >
              <RotateCcw size={13} /> Clear all cuts
            </button>
          </div>
        )}

        {/* Active Stage Task Card */}
        {mode === 'stages' && (
          <div className="studio-card">
            <div className="studio-eyebrow">{stage.day} Task</div>
            <h3 style={{ margin: '0 0 6px', fontSize: '15px' }}>{stage.title}</h3>
            <p className="studio-copy">{stage.prompt}</p>

            {stage.taskKind === 'order-frames' && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="studio-sub-label">Tap frames in order ({pickedOrder.length}/{sim.chunks.length}):</div>
                <div className="order-chips">
                  {shuffledOrder.map((fi) => {
                    const c = sim.chunks[fi];
                    if (!c) return null;
                    const used = pickedOrder.includes(fi);
                    return (
                      <button
                        key={fi}
                        className={`order-chip ${used ? 'used' : ''}`}
                        onClick={() => handlePickOrderChunk(fi)}
                        disabled={used}
                      >
                        <strong>{c.seqLabel}</strong> {c.text}
                      </button>
                    );
                  })}
                </div>
                <div className="reassemble-line">
                  {pickedOrder.length > 0
                    ? pickedOrder.map((i) => sim.chunks[i]?.text).join(' ')
                    : 'Your rebuilt message appears here…'}
                </div>
              </div>
            )}

            {stage.taskKind === 'scissor-and-rewind' && (
              <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="studio-sub-label">Which frame must Rakhib rewind back to?</div>
                <div className="pill-row">
                  {sim.chunks.map((c) => (
                    <button
                      key={c.index}
                      className={`btn btn-sm ${pickedRewind === c.index ? (c.index === stage.expectedRewindFrame ? 'btn-emerald' : 'btn-danger') : ''}`}
                      onClick={() => handleCheckRewind(c.index)}
                    >
                      {c.seqLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(stage.taskKind === 'draw-ack' || stage.taskKind === 'selective-nak') && (
              <div className="studio-hint-line">
                {stage.taskHint}
              </div>
            )}

            {stageFeedback && (
              <div className={`studio-feedback ${stageFeedback.ok ? 'ok' : 'err'}`}>
                {stageFeedback.text}
              </div>
            )}
          </div>
        )}

        {/* Comparison Readout */}
        <div className="studio-card">
          <div className="studio-eyebrow">Why Windowed ARQ Matters</div>
          <div className="compare-row">
            <span>Go-Back-N</span>
            <strong>{gbnRef.totalTransmissions} sent · {gbnRef.discardedOutOfOrder} wasted</strong>
          </div>
          <div className="compare-row">
            <span>Selective Repeat</span>
            <strong>{srRef.totalTransmissions} sent · 0 wasted</strong>
          </div>
          <div className="studio-copy" style={{ fontSize: '12px', marginTop: '6px' }}>
            {srRef.totalTransmissions < gbnRef.totalTransmissions
              ? `With these cuts, Selective Repeat saves ${gbnRef.totalTransmissions - srRef.totalTransmissions} extra frame resend(s).`
              : 'Use the Scissor tool on any arrow inside a window to see Selective Repeat pull ahead.'}
          </div>
        </div>
      </aside>

      {/* Center Interactive Ladder Diagram */}
      <main className="arq-canvas-area">
        <div className="arq-toolbar">
          <div className="segmented">
            <button className={tool === 'inspect' ? 'active' : ''} onClick={() => setTool('inspect')}>
              <MousePointer2 size={14} /> Inspect
            </button>
            <button
              className={tool === 'scissor' ? 'active' : ''}
              onClick={() => {
                setTool('scissor');
                setDrawStart(null);
              }}
              title="Click any diagonal arrow to slice/restore it"
            >
              <Scissors size={14} /> Scissor Cut
            </button>
            <button
              className={tool === 'draw-ack' ? 'active' : ''}
              onClick={() => setTool('draw-ack')}
              title="Draw missing return ACK / NAK line from Gungun to Rakhib"
            >
              <PenLine size={14} /> Draw ACK
            </button>
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <button
              className="btn btn-sm"
              onClick={() => {
                if (clampedPlayhead >= arrows.length) setPlayhead(1);
                setPlaying((p) => !p);
              }}
            >
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? 'Pause' : 'Animate'}
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                setPlaying(false);
                setPlayhead((p) => Math.min(arrows.length, (p >= arrows.length ? 0 : p) + 1));
              }}
            >
              <StepForward size={13} /> Step
            </button>
            <button
              className="btn btn-sm"
              onClick={() => {
                setPlaying(false);
                setPlayhead(arrows.length);
              }}
            >
              Show all
            </button>
          </div>

          <div className="arq-toolbar-status">
            <span className="arq-step-counter">
              Step {clampedPlayhead}/{arrows.length}
            </span>
          </div>
        </div>

        <div className="arq-diagram-scroll">
          <div className="arq-diagram-sheet">
            <div className="arq-sheet-caption">
              <div>
                <strong>{meta.name}</strong> — {meta.realLife}
              </div>
              <span className="studio-formula">{meta.formula}</span>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${svgHeight}`}
              className={`arq-svg tool-${tool}`}
              onMouseMove={handleSvgMouseMove}
              onClick={() => {
                if (drawStart) {
                  setDrawStart(null);
                  setCursorSvg(null);
                }
              }}
            >
              <defs>
                <marker id="arrow-ink" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#e4e4e7" />
                </marker>
                <marker id="arrow-blue" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#38bdf8" />
                </marker>
                <marker id="arrow-green" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#10b981" />
                </marker>
                <marker id="arrow-red" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#f43f5e" />
                </marker>
                <marker id="arrow-amber" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#f59e0b" />
                </marker>
                <marker id="arrow-teal" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="#2dd4bf" />
                </marker>
              </defs>

              {/* Lane headers */}
              <rect x={ALICE_X - 70} y={10} width={140} height={34} rx={8} fill="#171b24" stroke="rgba(56,189,248,0.4)" />
              <text x={ALICE_X} y={31} textAnchor="middle" fill="#f4f4f5" fontSize="13" fontWeight="700">
                Rakhib (Sender)
              </text>
              <rect x={BOB_X - 70} y={10} width={140} height={34} rx={8} fill="#171b24" stroke="rgba(16,185,129,0.4)" />
              <text x={BOB_X} y={31} textAnchor="middle" fill="#f4f4f5" fontSize="13" fontWeight="700">
                Gungun (Receiver)
              </text>

              {/* Vertical time axes */}
              <line x1={ALICE_X} y1={44} x2={ALICE_X} y2={svgHeight - 24} stroke="rgba(255,255,255,0.16)" strokeWidth="2.5" />
              <line x1={BOB_X} y1={44} x2={BOB_X} y2={svgHeight - 24} stroke="rgba(255,255,255,0.16)" strokeWidth="2.5" />
              <text x={ALICE_X} y={svgHeight - 8} textAnchor="middle" fill="#71717a" fontSize="10.5" fontFamily="monospace">
                time ↓
              </text>
              <text x={BOB_X} y={svgHeight - 8} textAnchor="middle" fill="#71717a" fontSize="10.5" fontFamily="monospace">
                time ↓
              </text>

              {/* Arrows */}
              {visibleArrows.map((arr) => {
                const isSelected = selectedArrow?.id === arr.id;
                if (arr.status === 'missing-ack') {
                  return (
                    <g key={arr.id}>
                      <line
                        x1={BOB_X}
                        y1={arr.yStart}
                        x2={ALICE_X}
                        y2={arr.yEnd}
                        stroke="#1d4ed8"
                        strokeWidth="2.5"
                        strokeDasharray="7 6"
                        opacity="0.7"
                      />
                      <rect
                        x={SVG_W / 2 - 118}
                        y={(arr.yStart + arr.yEnd) / 2 - 13}
                        width={236}
                        height={24}
                        rx={12}
                        fill="#eff6ff"
                        stroke="#93c5fd"
                      />
                      <text
                        x={SVG_W / 2}
                        y={(arr.yStart + arr.yEnd) / 2 + 3}
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="700"
                        fill="#1d4ed8"
                      >
                        {arr.label}
                      </text>
                      {/* Gungun interactive source dot */}
                      <circle
                        cx={BOB_X}
                        cy={arr.yStart}
                        r={drawStart?.frameIndex === arr.frameIndex ? 12 : 10}
                        fill="#1d4ed8"
                        stroke="#fff"
                        strokeWidth="3"
                        className="svg-interactive-dot"
                        onClick={(e) => {
                          e.stopPropagation();
                          setTool('draw-ack');
                          setDrawStart({ x: BOB_X, y: arr.yStart, frameIndex: arr.frameIndex, label: arr.label });
                          setCursorSvg({ x: BOB_X, y: arr.yStart });
                        }}
                      />
                      {/* Rakhib interactive target dot */}
                      <circle
                        cx={ALICE_X}
                        cy={arr.yEnd}
                        r={drawStart ? 12 : 9}
                        fill={drawStart ? '#15803d' : '#fff'}
                        stroke={drawStart ? '#fff' : '#1d4ed8'}
                        strokeWidth="3"
                        className="svg-interactive-dot"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFinishDrawAtAlice(arr.frameIndex);
                        }}
                      />
                    </g>
                  );
                }

                if (arr.kind === 'note') {
                  return (
                    <g key={arr.id} onClick={() => setSelectedArrowId(arr.id)} style={{ cursor: 'pointer' }}>
                      <rect
                        x={ALICE_X + 26}
                        y={arr.yStart - 12}
                        width={SVG_W - ALICE_X * 2 - 52}
                        height={24}
                        rx={6}
                        fill="#fef2f2"
                        stroke="#fecaca"
                      />
                      <text x={SVG_W / 2} y={arr.yStart + 4} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#b91c1c">
                        {arr.label}
                      </text>
                    </g>
                  );
                }

                const x1 = arr.fromSide === 'alice' ? ALICE_X : BOB_X;
                const x2Full = arr.fromSide === 'alice' ? BOB_X : ALICE_X;
                const midX = (x1 + x2Full) / 2;
                const midY = (arr.yStart + arr.yEnd) / 2;
                const isCut = arr.status === 'dropped' || arr.status === 'corrupt';
                const x2 = isCut ? midX + (arr.fromSide === 'alice' ? -12 : 12) : x2Full;
                const y2 = isCut ? midY : arr.yEnd;

                const stroke =
                  arr.status === 'dropped' || arr.status === 'corrupt' || arr.status === 'discarded'
                    ? '#f43f5e'
                    : arr.status === 'buffered'
                      ? '#2dd4bf'
                      : arr.status === 'retransmit'
                        ? '#38bdf8'
                        : arr.kind === 'ack'
                          ? '#10b981'
                          : arr.status === 'duplicate'
                            ? '#f59e0b'
                            : '#e4e4e7';

                const marker =
                  stroke === '#f43f5e'
                    ? 'url(#arrow-red)'
                    : stroke === '#2dd4bf'
                      ? 'url(#arrow-teal)'
                      : stroke === '#38bdf8'
                        ? 'url(#arrow-blue)'
                        : stroke === '#10b981'
                          ? 'url(#arrow-green)'
                          : stroke === '#f59e0b'
                            ? 'url(#arrow-amber)'
                            : 'url(#arrow-ink)';

                return (
                  <g
                    key={arr.id}
                    className={`svg-arrow-group ${tool === 'scissor' && arr.canCut ? 'cuttable' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (tool === 'scissor' && (arr.canCut || isCut)) {
                        handleCutArrow(arr);
                      } else {
                        setSelectedArrowId(arr.id);
                      }
                    }}
                  >
                    {/* Generous click hit line */}
                    <line x1={x1} y1={arr.yStart} x2={x2Full} y2={arr.yEnd} stroke="transparent" strokeWidth="18" />

                    {isSelected && (
                      <line
                        x1={x1}
                        y1={arr.yStart}
                        x2={x2}
                        y2={y2}
                        stroke="rgba(56,189,248,0.22)"
                        strokeWidth="12"
                        strokeLinecap="round"
                      />
                    )}

                    <line
                      x1={x1}
                      y1={arr.yStart}
                      x2={x2}
                      y2={y2}
                      stroke={stroke}
                      strokeWidth={isSelected ? 3.2 : 2.3}
                      strokeDasharray={arr.kind === 'ack' || arr.kind === 'nak' ? '6 4' : undefined}
                      markerEnd={isCut ? undefined : marker}
                    />

                    {/* Crisp scissor cut marker */}
                    {isCut && (
                      <g transform={`translate(${x2}, ${y2})`}>
                        <circle r={11} fill="#2a0d14" stroke="#f43f5e" strokeWidth="2" />
                        <path d="M-4,-4 L4,4 M4,-4 L-4,4" stroke="#fda4af" strokeWidth="2.2" strokeLinecap="round" />
                      </g>
                    )}

                    {/* Pill label */}
                    <rect
                      x={midX - 78}
                      y={midY - 19}
                      width={156}
                      height={20}
                      rx={5}
                      fill="#141821"
                      stroke={isSelected ? '#38bdf8' : 'rgba(255,255,255,0.14)'}
                      strokeWidth={isSelected ? 1.5 : 1}
                    />
                    <text x={midX} y={midY - 5} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={stroke} fontFamily="monospace">
                      {arr.label}
                    </text>

                    {arr.sub && (
                      <text
                        x={arr.fromSide === 'alice' ? BOB_X + 10 : ALICE_X - 10}
                        y={arr.yEnd + 3}
                        textAnchor={arr.fromSide === 'alice' ? 'start' : 'end'}
                        fontSize="9.5"
                        fontWeight="700"
                        fill={stroke}
                      >
                        {arr.sub}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Rubber-band draw ACK preview */}
              {drawStart && cursorSvg && (
                <line
                  x1={drawStart.x}
                  y1={drawStart.y}
                  x2={cursorSvg.x}
                  y2={cursorSvg.y}
                  stroke="#1d4ed8"
                  strokeWidth="3"
                  strokeDasharray="6 5"
                  pointerEvents="none"
                />
              )}
            </svg>
          </div>

          {/* Live Gungun Received Message Tray — large, full chart width, arrives frame by frame */}
          {(() => {
            const visibleSteps = new Set(visibleArrows.map((a) => Math.floor(a.stepIndex)));
            const arrivedSet = new Set<number>();
            const droppedSet = new Set<number>();
            const bufferedSet = new Set<number>();
            for (const ev of sim.events) {
              if (!visibleSteps.has(ev.step) && clampedPlayhead < arrows.length) continue;
              if (ev.kind === 'DELIVER' && ev.frameIndex !== undefined) arrivedSet.add(ev.frameIndex);
              if (ev.kind === 'DROP_FRAME' && ev.frameIndex !== undefined) droppedSet.add(ev.frameIndex);
              if (ev.kind === 'BUFFER_OOO' && ev.frameIndex !== undefined) bufferedSet.add(ev.frameIndex);
            }
            // Also reveal accepted chunks directly from arrow deliveries when stepping
            for (const arr of visibleArrows) {
              if (arr.kind === 'data' && arr.status === 'normal') arrivedSet.add(arr.frameIndex);
              if (arr.kind === 'data' && arr.status === 'retransmit') arrivedSet.add(arr.frameIndex);
              if (arr.kind === 'data' && (arr.status === 'dropped' || arr.status === 'corrupt')) {
                if (!arrivedSet.has(arr.frameIndex)) droppedSet.add(arr.frameIndex);
              }
              if (arr.kind === 'data' && arr.status === 'buffered') bufferedSet.add(arr.frameIndex);
            }
            return (
              <div className="arq-live-tray" aria-live="polite">
                <div className="arq-live-tray-head">
                  <div>
                    <span className="arq-tray-eyebrow">Gungun Received (Live Frame Reassembly)</span>
                    <div className="arq-tray-sentence">
                      {sim.chunks.map((c) =>
                        arrivedSet.has(c.index) ? (
                          <span key={c.index} className="arq-tray-word ok">{c.text}</span>
                        ) : (
                          <span key={c.index} className="arq-tray-word missing">___</span>
                        ),
                      )}
                    </div>
                  </div>
                  <div className="arq-tray-metrics">
                    <span>{arrivedSet.size}/{sim.chunks.length} delivered</span>
                    <strong>{sim.efficiencyPct}% efficiency</strong>
                  </div>
                </div>

                <div className="arq-tray-slots">
                  {sim.chunks.map((c) => {
                    const state = arrivedSet.has(c.index)
                      ? 'delivered'
                      : bufferedSet.has(c.index)
                        ? 'buffered'
                        : droppedSet.has(c.index)
                          ? 'dropped'
                          : 'pending';
                    return (
                      <div key={c.index} className={`arq-tray-slot ${state}`}>
                        <span className="arq-slot-seq">{c.seqLabel}</span>
                        <span className="arq-slot-text">
                          {state === 'delivered' || state === 'buffered' ? c.text : state === 'dropped' ? 'LOST' : '…'}
                        </span>
                        <span className="arq-slot-state">
                          {state === 'delivered'
                            ? 'Delivered'
                            : state === 'buffered'
                              ? 'Buffered'
                              : state === 'dropped'
                                ? 'Dropped'
                                : 'Waiting'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Bottom Selected Step Readout */}
        {selectedArrow && (
          <div className="arq-readout">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="studio-step-pill">{selectedArrow.label}</span>
              <span style={{ fontSize: '13.5px', color: '#f4f4f5', fontWeight: 500 }}>
                {selectedArrow.explanation}
              </span>
            </div>
            <div className="arq-readout-stats">
              <span>{sim.totalTransmissions} sent</span>
              <span>{sim.retransmissions} resent</span>
              <span>{sim.discardedOutOfOrder} wasted</span>
              <strong>{sim.efficiencyPct}% eff</strong>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
