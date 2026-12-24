import type { ArqEvent, ArqSimulationResult } from './arqLab.ts';

export interface Transfer {
  start: ArqEvent;
  end?: ArqEvent;
  kind: 'data' | 'control' | 'note';
}

// A window may send several frames before any outcome. Match each attempt once.
// Releasing an already buffered frame is a local event, never a second transfer.
export function transfers(events: ArqEvent[]) {
  const rows: Transfer[] = [];
  const pending = new Map<number, Transfer>();
  for (const event of events) {
    const i = event.frameIndex;
    if ((event.kind === 'SEND' || event.kind === 'RETRANSMIT') && i !== undefined) {
      const row: Transfer = { start: event, kind: 'data' };
      rows.push(row);
      pending.set(i, row);
    } else if (event.kind.startsWith('ACK_') || event.kind === 'NAK_SEND') {
      rows.push({ start: event, kind: 'control' });
    } else {
      const attempt = i === undefined ? undefined : pending.get(i);
      if (
        attempt &&
        i !== undefined &&
        ['DELIVER', 'BUFFER_OOO', 'DISCARD_OOO', 'DUPLICATE_DISCARD', 'DROP_FRAME', 'CORRUPT_CRC'].includes(
          event.kind,
        )
      ) {
        attempt.end = event;
        pending.delete(i);
      } else {
        rows.push({ start: event, kind: 'note' });
      }
    }
  }
  return rows;
}

export function receiverAt(sim: ArqSimulationResult, count: number) {
  const states = sim.chunks.map((): string => 'Waiting');
  let sent = 0,
    retries = 0,
    discarded = 0;
  const events = sim.events.slice(0, Math.max(0, count));
  for (const event of events) {
    const i = event.frameIndex;
    if (i === undefined) continue;
    switch (event.kind) {
      case 'RETRANSMIT':
      case 'SEND':
        sent++;
        if (event.kind === 'RETRANSMIT') retries++;
        if (states[i] !== 'Delivered' && states[i] !== 'Buffered') states[i] = 'In flight';
        break;
      case 'DROP_FRAME':
        states[i] = 'Lost';
        break;
      case 'CORRUPT_CRC':
        states[i] = 'Bad CRC';
        break;
      case 'DISCARD_OOO':
        states[i] = 'Discarded';
        discarded++;
        break;
      case 'BUFFER_OOO':
        states[i] = 'Buffered';
        break;
      case 'DELIVER':
        states[i] = 'Delivered';
        break;
    }
  }
  const accepted = events.at(-1)?.acceptedIndices ?? [];
  const efficiency = sent ? Math.round((100 * accepted.length) / sent) : 0;
  return { states, accepted, sent, retries, discarded, efficiency };
}
