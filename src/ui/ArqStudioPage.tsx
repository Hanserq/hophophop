import { createPortal } from 'react-dom';
import { ToolbarPicker } from './ToolbarPicker.tsx';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import { ArqPlayback } from './ArqPlayback.tsx';
import { ARQ_PROTOCOLS, ArqProtocol, simulateArqProtocol } from '../engine/arqLab.ts';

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
      "Before anything travels across a wire, your phone splits a message into numbered frames (F0–F3). In Simplest Protocol, Rakhib sends all frames with zero checks. Try slicing one arrow with the Scissor tool, then tap the frames in exact order below to rebuild Gungun's sentence.",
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
      'With Stop-and-Wait ARQ, Rakhib pauses after sending F1 until Gungun sends back an acknowledgement (ACK). We deliberately left out the ACK line for F1 below. Choose Draw ACK, then connect the receiver to the sender.',
    taskKind: 'draw-ack',
    taskHint:
      'Select "Draw ACK", then click the open dot on Gungun\'s side at F1 and connect it left to Rakhib\'s lane.',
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
      'Rakhib sends a sliding window of 4 frames (F0–F3) without waiting. F1 was cut on the wire! Watch Gungun throw away F2 and F3 even though they arrived safely — Go-Back-N cannot save out-of-order frames. Decide which frame Rakhib must rewind back to, then follow the cumulative ACK on the chart.',
    taskKind: 'scissor-and-rewind',
    taskHint:
      'Select the frame where the gap started (F1), and use Scissor on any arrow if you want to test another cut.',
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
      "Unlike Go-Back-N, Selective Repeat keeps F2 and F3 safe inside Gungun's buffer slots! The dashed return arrow asking ONLY for F1 (NAK 1) is missing. Use Draw ACK/NAK to connect Gungun back to Rakhib for F1, and watch Gungun assemble the full sentence with zero wasted discards.",
    taskKind: 'selective-nak',
    taskHint:
      'Pick "Draw NAK", click Gungun\'s dot beside the missing F1 row, and connect it left to Rakhib to request only F1.',
    expectedAckFrame: 1,
    expectedAckLabel: 'NAK 1',
    xpReward: 160,
  },
];

export function ArqStudioPage({
  preset,
  children,
  toolbar,
  completedStages,
  onCompleteStage,
  onBackToCampus,
}: {
  preset?: { message: string; windowSize: number; dropFrameIndex: number };
  children?: React.ReactNode;
  toolbar: HTMLDivElement | null;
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

  // Interactive puzzle states
  const [pickedOrder, setPickedOrder] = useState<number[]>([]);
  const [drawnAckKey, setDrawnAckKey] = useState<string | null>(null);
  const [pickedRewind, setPickedRewind] = useState<number | null>(null);
  const [stageFeedback, setStageFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [shuffledOrder, setShuffledOrder] = useState<number[]>([2, 0, 3, 1]);

  // Diagnosis is graded against this seed's single frame loss, with intact ACKs.
  useEffect(() => {
    if (!preset) return;
    setMode('sandbox');
    setProtocol('go-back-n');
    setWindowSize(preset.windowSize);
    setMessage(preset.message);
    setDropFrames([preset.dropFrameIndex]);
    setCorruptFrames([]);
    setDropAcks([]);
    setStageFeedback(null);
  }, [preset]);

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
    setPickedRewind(null);
    setStageFeedback(null);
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
        faults: {
          dropFrameIndices: dropFrames,
          corruptFrameIndices: corruptFrames,
          dropAckIndices: dropAcks,
        },
      }),
    [message, windowSize, dropFrames, corruptFrames, dropAcks],
  );
  const srRef = useMemo(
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

  const handlePickOrderChunk = (idx: number) => {
    if (pickedOrder.includes(idx)) return;
    const expectedNext = pickedOrder.length;
    if (idx === expectedNext) {
      const next = [...pickedOrder, idx];
      setPickedOrder(next);
      if (next.length === sim.chunks.length) {
        setStageFeedback({
          ok: true,
          text: `Reassembled "${sim.chunks.map((c) => c.text).join(' ')}" in exact frame order!`,
        });
        onCompleteStage(stage.id, stage.xpReward, `${stage.day}: ${stage.title}`);
      } else {
        setStageFeedback(null);
      }
    } else {
      setStageFeedback({
        ok: false,
        text: `Oops — expected F${expectedNext} next, not F${idx}. Frames must arrive in sequence!`,
      });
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
        text: `Not F${fi} — look at the first frame marked Lost on the diagram!`,
      });
    }
  };

  const meta = ARQ_PROTOCOLS.find((p) => p.id === protocol) ?? ARQ_PROTOCOLS[0];
  const doneCount = DAY_STAGES.filter((s) => completedStages[s.id]).length;

  const exercise =
    mode === 'stages'
      ? sim.events.find(
          (e) =>
            e.frameIndex === stage.expectedAckFrame &&
            ((stage.taskKind === 'draw-ack' && e.kind === 'ACK_RECV') ||
              (stage.taskKind === 'selective-nak' && e.kind === 'NAK_SEND')),
        )
      : undefined;
  const solve = () => {
    if (!exercise || drawnAckKey === stage.id) return;
    setDrawnAckKey(stage.id);
    setStageFeedback({
      ok: true,
      text:
        stage.taskKind === 'draw-ack'
          ? 'ACK connected. The sender can advance to the next sequence number.'
          : 'NAK connected. Only F1 needs another transmission.',
    });
    onCompleteStage(stage.id, stage.xpReward, `${stage.day}: ${stage.title}`);
  };
  const toggle = (values: number[], i: number) =>
    values.includes(i) ? values.filter((x) => x !== i) : [...values, i];
  const ackTargets = new Set(
    sim.events.filter((e) => e.kind === 'ACK_DROP' || e.kind === 'ACK_RECV').map((e) => e.frameIndex),
  );
  const toggleData = (i: number, crc: boolean) => {
    if (crc) {
      setCorruptFrames(toggle(corruptFrames, i));
      setDropFrames(dropFrames.filter((n) => n !== i));
    } else {
      setDropFrames(toggle(dropFrames, i));
      setCorruptFrames(corruptFrames.filter((n) => n !== i));
    }
  };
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

        <button
          className="btn chart-jump"
          onClick={() => {
            const player = document.getElementById('arq-playback');
            player?.scrollIntoView({ block: 'start' });
            player?.querySelector('button')?.focus({ preventScroll: true });
          }}
        >
          Go to sequence chart ↓
        </button>
        {children}
        {toolbar &&
          createPortal(
            <>
              <ToolbarPicker
                name="ARQ mode"
                caption={mode === 'stages' ? '4-Day Guide' : 'Sandbox'}
                value={mode}
                onSelect={(value) => {
                  if (value === 'stages') selectStage(stageIdx);
                  else {
                    setMode('sandbox');
                    setStageFeedback(null);
                  }
                }}
              >
                <option value="stages">4-Day Guide</option>
                <option value="sandbox">Free Sandbox</option>
              </ToolbarPicker>
              {mode === 'stages' ? (
                <ToolbarPicker
                  name="ARQ lesson"
                  caption={stage.day}
                  title={stage.title}
                  value={stageIdx}
                  onSelect={(idx) => selectStage(Number(idx))}
                >
                  {DAY_STAGES.map((s, i) => (
                    <option key={s.id} value={i}>
                      {completedStages[s.id] ? '✓ ' : ''}
                      {s.day} · {s.title} · {s.xpReward} XP
                    </option>
                  ))}
                </ToolbarPicker>
              ) : (
                <ToolbarPicker
                  name="Protocol"
                  caption={meta.shortName}
                  title={meta.name}
                  value={protocol}
                  onSelect={(id) => setProtocol(id as ArqProtocol)}
                >
                  {ARQ_PROTOCOLS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </ToolbarPicker>
              )}
            </>,
            toolbar,
          )}
        <section className="studio-card">
          <h2>{meta.name}</h2>
          <p className="studio-copy">{meta.summary}</p>
          <details className="arq-depth">
            <summary>Learn more</summary>
            <p>{meta.realLife}</p>
            <h4>Why number frames?</h4>
            <p>
              A sequence number identifies the next expected frame. If an ACK is lost, a retry can carry a
              copy of data already delivered. The number lets the receiver discard that copy.
            </p>
            <h4>Feedback and timeouts</h4>
            <p>
              An ACK confirms progress. A NAK requests a repair. Without a timer, silence can leave a sender
              waiting indefinitely. A timeout allows a retry even when feedback was lost.
            </p>
            <h4>Try losing F1</h4>
            <p>
              With four frames in flight, Go-Back-N discards F2 and F3, then resends F1–F3. Selective Repeat
              stores F2 and F3, requests F1 and releases the buffered frames in order. This costs memory but
              saves two sends.
            </p>
            <h4>Efficiency</h4>
            <p>
              The counter divides unique delivered frames by data transmissions, including retries. Four
              deliveries from seven sends give 57%. ACKs and waiting time are excluded.
            </p>
            <p>
              For comparison, ideal link utilization is limited by propagation. {meta.formula}. Here a is
              one-way propagation time divided by frame transmission time, N is the window size and p is
              independent frame loss probability. These teaching estimates assume equal frames and negligible
              ACK and processing time. Utilization cannot exceed 100%.
            </p>
          </details>
        </section>
        {mode === 'sandbox' && (
          <div className="arq-sandbox-controls">
            <div className="field-row">
              <label htmlFor="arq-message">Text message</label>
              <input
                id="arq-message"
                type="text"
                placeholder="Meet at Quad 7pm!"
                maxLength={40}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            {meta.supportsWindow && (
              <div className="field-row">
                <label>
                  <span>Window size N</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{windowSize}</span>
                </label>
                <input
                  aria-label="Window size"
                  type="range"
                  min={2}
                  max={Math.max(2, sim.chunks.length)}
                  value={windowSize}
                  onChange={(e) => setWindowSize(Number(e.target.value))}
                />
              </div>
            )}
            <fieldset className="fault-picker">
              <legend>First-attempt faults</legend>
              {sim.chunks.map((c) => (
                <div key={c.index}>
                  <strong>{c.seqLabel}</strong>
                  <button
                    aria-label={'Drop ' + c.seqLabel}
                    aria-pressed={dropFrames.includes(c.index)}
                    onClick={() => toggleData(c.index, false)}
                  >
                    Drop
                  </button>
                  <button
                    aria-label={'Corrupt ' + c.seqLabel}
                    aria-pressed={corruptFrames.includes(c.index)}
                    onClick={() => toggleData(c.index, true)}
                  >
                    CRC
                  </button>
                  <button
                    aria-label={'Lose ACK for ' + c.seqLabel}
                    aria-pressed={dropAcks.includes(c.index)}
                    disabled={!ackTargets.has(c.index) && !dropAcks.includes(c.index)}
                    onClick={() => setDropAcks(toggle(dropAcks, c.index))}
                  >
                    ACK loss
                  </button>
                </div>
              ))}
              <small>ACK loss is available only for feedback sent in this run. Changes reset playback.</small>
            </fieldset>
            <button
              className="btn btn-sm"
              onClick={() => {
                setDropFrames([]);
                setCorruptFrames([]);
                setDropAcks([]);
              }}
            >
              <RotateCcw size={13} /> Clear faults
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
                <div className="studio-sub-label">
                  Tap frames in order ({pickedOrder.length}/{sim.chunks.length}):
                </div>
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
              <div className="studio-hint-line">{stage.taskHint}</div>
            )}

            {stageFeedback && (
              <div className={`studio-feedback ${stageFeedback.ok ? 'ok' : 'err'}`}>{stageFeedback.text}</div>
            )}
          </div>
        )}

        {/* Comparison Readout */}
        <div className="studio-card">
          <div className="studio-eyebrow">Full-run comparison · same faults</div>
          <div className="compare-row">
            <span>Go-Back-N</span>
            <strong>
              {gbnRef.totalTransmissions} sent · {gbnRef.discardedOutOfOrder} wasted
            </strong>
          </div>
          <div className="compare-row">
            <span>Selective Repeat</span>
            <strong>
              {srRef.totalTransmissions} sent · {srRef.discardedOutOfOrder} wasted
            </strong>
          </div>
          <div className="studio-copy" style={{ fontSize: '12px', marginTop: '6px' }}>
            {srRef.totalTransmissions < gbnRef.totalTransmissions
              ? `With these cuts, Selective Repeat saves ${gbnRef.totalTransmissions - srRef.totalTransmissions} extra frame resend(s).`
              : 'Try a frame loss inside a window and compare the resend counts.'}
          </div>
        </div>
      </aside>

      <ArqPlayback
        key={JSON.stringify([
          mode,
          stage.id,
          protocol,
          message,
          windowSize,
          dropFrames,
          corruptFrames,
          dropAcks,
        ])}
        sim={sim}
        exercise={exercise}
        solved={drawnAckKey === stage.id}
        onSolve={solve}
        onCut={(event) => {
          if (event.frameIndex === undefined) return;
          if (event.kind === 'SEND') toggleData(event.frameIndex, false);
          else setDropAcks(toggle(dropAcks, event.frameIndex));
        }}
      />
    </div>
  );
}
