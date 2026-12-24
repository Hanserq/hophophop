import { generateChallenge } from '../src/engine/challengeSandbox.ts';
import { expect, it } from 'vitest';
import { ARQ_PROTOCOLS, simulateArqProtocol } from '../src/engine/arqLab.ts';
import { receiverAt, transfers } from '../src/engine/arqTimeline.ts';
const message = 'Meet at Quad 7pm!';
for (const { id: protocol } of ARQ_PROTOCOLS) {
  it(protocol + ' reveals only delivered chunks at every playback position', () => {
    for (const faults of [
      {},
      { dropFrameIndices: [1] },
      { corruptFrameIndices: [1] },
      { dropAckIndices: [3] },
    ]) {
      const sim = simulateArqProtocol({ protocol, message, faults });
      const attempts = transfers(sim.events).filter((t) => t.kind === 'data');
      expect(attempts).toHaveLength(sim.totalTransmissions);
      for (const t of attempts) expect(t.end?.frameIndex).toBe(t.start.frameIndex);
      const delivered: number[] = [];
      for (const e of sim.events) {
        expect(receiverAt(sim, e.step - 1).accepted).toEqual(delivered);
        if (e.kind === 'DELIVER') delivered.push(e.frameIndex!);
        const snapshot = receiverAt(sim, e.step);
        expect(snapshot.accepted).toEqual(delivered);
        expect(snapshot.states.flatMap((s, i) => (s === 'Delivered' ? [i] : []))).toEqual(delivered);
      }
      expect(receiverAt(sim, sim.events.length)).toMatchObject({
        sent: sim.totalTransmissions,
        retries: sim.retransmissions,
        discarded: sim.discardedOutOfOrder,
      });
    }
  });
}
it('keeps buffered F2 and F3 private until the missing F1 arrives', () => {
  const faults = { dropFrameIndices: [1] };
  const gbn = simulateArqProtocol({ message, protocol: 'go-back-n', faults });
  const sr = simulateArqProtocol({ message, protocol: 'selective-repeat', faults });
  expect(gbn).toMatchObject({ totalTransmissions: 7, retransmissions: 3, discardedOutOfOrder: 2 });
  expect(sr).toMatchObject({ totalTransmissions: 5, retransmissions: 1, deliveredMessage: message });
  expect(receiverAt(sr, sr.events.find((e) => e.kind === 'NAK_SEND')!.step).states).toEqual([
    'Delivered',
    'Lost',
    'Buffered',
    'Buffered',
  ]);
});
it('recovers a lost buffer ACK without delivering twice', () => {
  const sim = simulateArqProtocol({
    message,
    protocol: 'selective-repeat',
    faults: { dropFrameIndices: [1], dropAckIndices: [2] },
  });
  expect(sim.events.filter((e) => e.frameIndex === 2).map((e) => e.kind)).toEqual([
    'SEND',
    'BUFFER_OOO',
    'ACK_DROP',
    'TIMEOUT',
    'RETRANSMIT',
    'DUPLICATE_DISCARD',
    'ACK_RECV',
    'DELIVER',
  ]);
});

it('gives each diagnostic answer a unique value even when only one transmission is saved', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const params = generateChallenge('arq-diagnostics', seed).arqParams!;
    const ids = params.choices.map((choice) => choice.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(params.correctChoiceId);
  }
});
