import { useEffect, useMemo, useRef, useState } from 'react';
import type { ArqEvent, ArqSimulationResult } from '../engine/arqLab.ts';
import { receiverAt, transfers, type Transfer } from '../engine/arqTimeline.ts';

type Control = 'playing' | 'paused' | 'step';

function useTimeline(events: ArqEvent[], exercise?: number) {
  const [count, setCount] = useState(0);
  const [progress, setProgress] = useState(0);
  const [control, setControl] = useState<Control>('paused');
  const elapsed = useRef(0);
  const next = events[count];
  const seek = (n: number) => {
    setControl('paused');
    elapsed.current = 0;
    setProgress(0);
    setCount(Math.max(0, Math.min(events.length, n)));
  };
  useEffect(() => {
    if (control === 'paused' || !next) return;
    const duration = next.kind === 'SEND' ? 420 : 800;
    let previous = performance.now();
    let request = 0;
    const tick = (now: number) => {
      elapsed.current += Math.min(100, Math.max(0, now - previous));
      previous = now;
      if (elapsed.current < duration) {
        setProgress(Math.max(0, elapsed.current) / duration);
        request = requestAnimationFrame(tick);
        return;
      }
      elapsed.current = control === 'playing' && next.step !== exercise ? -500 : 0;
      setProgress(0);
      setCount(next.step);
      if (control === 'step' || next.step === events.length || next.step === exercise) setControl('paused');
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [next, control, exercise, events.length]);
  const start = (mode: Control) => {
    if (!next) seek(0);
    setControl(mode);
  };
  return { count, progress, running: control !== 'paused', seek, start, pause: () => setControl('paused') };
}

function note(event: ArqEvent) {
  if (event.kind === 'DELIVER') return 'Release ' + event.seqLabel + ' from buffer';
  if (event.kind === 'TIMEOUT') return 'Timeout · ' + event.seqLabel;
  if (event.kind === 'HANG_NOTE') return 'Stalled · no timer';
  return 'End of trace';
}

const outcomes: Partial<Record<ArqEvent['kind'], string>> = {
  DROP_FRAME: 'Lost',
  ACK_DROP: 'ACK lost',
  CORRUPT_CRC: 'Bad CRC',
  BUFFER_OOO: 'Buffered',
  DISCARD_OOO: 'Discarded',
  DUPLICATE_DISCARD: 'Duplicate',
  DELIVER: 'Delivered',
  ACK_RECV: 'Acknowledged',
  NAK_SEND: 'Retry requested',
};

function TransferLine({
  row,
  count,
  progress,
  cut,
  onCut,
  seek,
}: {
  row: Transfer;
  count: number;
  progress: number;
  cut: boolean;
  onCut: (event: ArqEvent) => void;
  seek: (step: number) => void;
}) {
  const { start, end, kind } = row;
  const clock = count + progress;
  const reverse = kind === 'control';
  const result = end ?? start;
  const done = count >= result.step;
  const lost = ['DROP_FRAME', 'ACK_DROP', 'CORRUPT_CRC'].includes(result.kind);
  const stop = lost ? 0.55 : 1;
  // Send advances to the in-flight position. Only the matched outcome
  // advances the marker through the remaining part of this attempt.
  const phase = (e: ArqEvent) => Math.min(1, Math.max(0, clock - e.step + 1));
  const amount = end ? 0.23 * phase(start) + (stop - 0.23) * phase(end) : stop * phase(start);
  const x1 = reverse ? 85 : 15;
  const x2 = x1 + (reverse ? -70 : 70) * amount;
  const y2 = 10 + 27 * amount;
  const label = (start.seqLabel ?? start.kind) + (start.kind === 'RETRANSMIT' ? ' · retry' : '');
  const status = done ? outcomes[result.kind] : 'In flight';
  const color =
    done && (lost || result.kind === 'DISCARD_OOO')
      ? 'fail'
      : done && (result.kind === 'BUFFER_OOO' || result.kind === 'DUPLICATE_DISCARD')
        ? 'wait'
        : reverse && start.kind === 'ACK_RECV'
          ? 'success'
          : 'data';
  const canCut = start.kind === 'SEND' || start.kind === 'ACK_RECV' || start.kind === 'ACK_DROP';
  return (
    <button
      className={'transfer ' + color}
      data-outcome={done ? result.kind : 'pending'}
      disabled={cut && !canCut}
      aria-label={(cut ? 'Toggle loss for ' : 'Inspect ') + label + ' · ' + status}
      onClick={() => (cut ? onCut(start) : seek(done ? result.step : start.step))}
    >
      <svg width="100%" height="48" aria-hidden="true">
        <line
          x1={x1 + '%'}
          x2={x2 + '%'}
          y1={10}
          y2={y2}
          stroke="currentColor"
          strokeWidth={2}
          strokeDasharray={reverse ? '6 4' : undefined}
        />
        <svg x={x2 + '%'} y={y2} overflow="visible" width="1" height="1">
          {done && lost ? (
            <g>
              <circle r="10" fill="#bb2435" />
              <path d="M-4 -4L4 4M-4 4L4 -4" stroke="white" strokeWidth="2.4" />
            </g>
          ) : done ? (
            <path
              d="M0 0L-11 -5L-11 5Z"
              transform={reverse ? 'rotate(180)' : undefined}
              fill="currentColor"
            />
          ) : (
            <circle r="6" fill="currentColor" stroke="white" strokeWidth="2" />
          )}
        </svg>
      </svg>
      <span className="transfer-label">{label}</span>
      <span className="transfer-state">{status}</span>
    </button>
  );
}

export function ArqPlayback({
  sim,
  exercise,
  solved,
  onSolve,
  onCut,
}: {
  sim: ArqSimulationResult;
  exercise?: ArqEvent;
  solved: boolean;
  onSolve: () => void;
  onCut: (event: ArqEvent) => void;
}) {
  const rows = useMemo(() => transfers(sim.events), [sim]);
  const { count, progress, running, start, pause, seek } = useTimeline(
    sim.events,
    solved ? undefined : exercise?.step,
  );
  const [cut, setCut] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const current = sim.events[count - 1];
  const next = sim.events[count];
  const moving = progress > 0;
  const active = moving ? next : current;
  const snapshot = receiverAt(sim, count);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const visible = rows.filter((row) => row.start.step <= count + (moving ? 1 : 0));
  const focusStep = active?.step;
  const isTask = !solved && exercise && count === exercise.step && !moving;
  useEffect(() => {
    const pane = scroll.current;
    if (!pane) return;
    if (!focusStep) {
      pane.scrollTop = 0;
      return;
    }
    const row = pane.querySelector<HTMLElement>('[data-current=true]');
    if (!row) return;
    const follow = () => {
      const offset = row.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      if (offset < 52 || offset + row.offsetHeight > pane.clientHeight - 6)
        pane.scrollTop += offset - pane.clientHeight / 2;
    };
    follow();
    const observer = new ResizeObserver(follow);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [focusStep]);
  const control = (n: number) => {
    setDrawing(false);
    seek(n);
  };
  const begin = (mode: Control) => {
    setDrawing(false);
    setCut(false);
    start(mode);
  };
  return (
    <main id="arq-playback" className="arq-player">
      <div className="transport-controls">
        <button className="primary" onClick={() => (running ? pause() : begin('playing'))}>
          {running ? 'Pause' : !next ? 'Replay' : count || moving ? 'Resume' : 'Play'}
        </button>
        <button onClick={() => control(moving ? count : count - 1)} disabled={!count && !moving}>
          Back
        </button>
        <button onClick={() => begin('step')} disabled={running || !next}>
          Step
        </button>
        <button onClick={() => control(0)}>Reset</button>
        <button onClick={() => control(sim.events.length)}>Show all</button>
        <span>
          Event {count}/{sim.events.length}
        </span>
        <button
          aria-pressed={cut}
          onClick={() => {
            pause();
            setCut(!cut);
          }}
        >
          {cut ? 'Done cutting' : 'Scissor cut'}
        </button>
        {exercise && !solved && (
          <button onClick={() => control(exercise.step)}>
            Draw {exercise.kind === 'NAK_SEND' ? 'NAK' : 'ACK'}
          </button>
        )}
      </div>
      <div className="arq-track" ref={scroll} tabIndex={0} aria-label="Sequence chart">
        <section className="sequence">
          <div className="lane-head">
            <strong>
              Rakhib<small>Sender</small>
            </strong>
            <span>Time ↓</span>
            <strong>
              Gungun<small>Receiver</small>
            </strong>
          </div>
          <div className="ladder">
            {!visible.length && (
              <div className="starting">
                <strong>Ready to send</strong>
                <div>
                  {sim.chunks.map((c) => (
                    <span key={c.index}>
                      {c.seqLabel} · {c.text}
                    </span>
                  ))}
                </div>
                <p>
                  {cut
                    ? 'Choose Show all, then select a data or ACK arrow to toggle a loss.'
                    : 'Press Play to follow the message, or Step through one event at a time.'}
                </p>
              </div>
            )}
            {visible.map((row) => {
              const e = row.start;
              const highlight = e === active || row.end === active;
              const missing = exercise === e && !solved;
              return (
                <div key={e.step} className="sequence-row" data-current={highlight}>
                  {missing ? (
                    <div className="ack-task">
                      <button
                        aria-label="Finish at sender"
                        disabled={!drawing}
                        onClick={() => {
                          setDrawing(false);
                          onSolve();
                        }}
                      >
                        ●
                      </button>
                      <span>{drawing ? '← Finish at sender' : 'Start at receiver →'}</span>
                      <button
                        aria-label="Start at receiver"
                        onClick={() => {
                          pause();
                          setDrawing(true);
                        }}
                      >
                        ●
                      </button>
                    </div>
                  ) : row.kind === 'note' ? (
                    <div className={'local-event ' + e.kind}>{note(e)}</div>
                  ) : (
                    <TransferLine
                      row={row}
                      count={count}
                      progress={reduced ? 0 : progress}
                      cut={cut}
                      onCut={onCut}
                      seek={control}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <section className="receiver" aria-label="Receiver message">
        <div className="event-readout" role="status">
          {isTask
            ? 'Complete the missing return path from receiver to sender.'
            : moving
              ? next?.kind === 'TIMEOUT'
                ? 'Waiting for timer…'
                : 'Processing event ' + next?.step + '…'
              : (current?.explanation ?? 'Nothing has arrived yet.')}
        </div>
        <div className="receiver-line">
          <strong>Received by Gungun</strong>
          <span>
            {snapshot.accepted.length}/{sim.chunks.length} delivered
          </span>
        </div>
        <div className="receiver-slots">
          {sim.chunks.map((c) => {
            const state = snapshot.states[c.index];
            return (
              <div key={c.index} data-state={state}>
                <small>
                  {c.seqLabel} · {state}
                </small>
                {state === 'Delivered' ? <b>{c.text}</b> : <span aria-label="Not delivered">—</span>}
              </div>
            );
          })}
        </div>
        <small>
          {snapshot.sent} sent · {snapshot.retries} retries · {snapshot.discarded} out of order discards ·{' '}
          {snapshot.sent ? snapshot.efficiency + '%' : '—'} delivery efficiency
        </small>
      </section>
    </main>
  );
}
