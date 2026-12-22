import { describe, expect, it } from 'vitest';
import { getLevelInfo, grantXp, defaultProgress } from '../src/app/progress.ts';
import { chunkTextMessage, simulateArqProtocol } from '../src/engine/arqLab.ts';

describe('Data Comm & ARQ Lab simulator', () => {
  it('chunks real-life text message into numbered frames', () => {
    const chunks = chunkTextMessage('Meet at Quad 7pm!');
    expect(chunks.length).toBe(4);
    expect(chunks.map((c) => c.seqLabel)).toEqual(['F0', 'F1', 'F2', 'F3']);
    expect(chunks.map((c) => c.text).join(' ')).toBe('Meet at Quad 7pm!');
  });

  it('shows Simplest loses dropped frames while Stop-and-Wait stalls without ARQ', () => {
    const simplest = simulateArqProtocol({
      protocol: 'simplest',
      message: 'Hello world from lab',
      faults: { dropFrameIndices: [1] },
    });
    expect(simplest.complete).toBe(false);
    expect(simplest.droppedFrames).toBe(1);
    expect(simplest.deliveredMessage).toContain('[___]');

    const saw = simulateArqProtocol({
      protocol: 'stop-and-wait',
      message: 'Hello world from lab',
      faults: { dropFrameIndices: [1] },
    });
    expect(saw.complete).toBe(false);
    expect(saw.events.some((e) => e.kind === 'HANG_NOTE')).toBe(true);
  });

  it('recovers lost frame and lost ACK with duplicate discard in Stop-and-Wait ARQ', () => {
    const res = simulateArqProtocol({
      protocol: 'stop-and-wait-arq',
      message: 'Meet at Quad 7pm!',
      faults: { dropFrameIndices: [1], dropAckIndices: [2] },
    });
    expect(res.complete).toBe(true);
    expect(res.droppedFrames).toBe(1);
    expect(res.droppedAcks).toBe(1);
    expect(res.duplicatesDiscarded).toBe(1);
    expect(res.retransmissions).toBe(2);
    expect(res.deliveredMessage).toBe('Meet at Quad 7pm!');
  });

  it('proves Selective Repeat saves retransmissions and avoids OOO discards vs Go-Back-N', () => {
    const msg = 'One Two Three Four Five Six';
    const gbn = simulateArqProtocol({
      protocol: 'go-back-n',
      message: msg,
      windowSize: 4,
      faults: { dropFrameIndices: [1] },
    });
    const sr = simulateArqProtocol({
      protocol: 'selective-repeat',
      message: msg,
      windowSize: 4,
      faults: { dropFrameIndices: [1] },
    });

    expect(gbn.complete).toBe(true);
    expect(sr.complete).toBe(true);
    expect(gbn.discardedOutOfOrder).toBeGreaterThan(0);
    expect(sr.discardedOutOfOrder).toBe(0);
    expect(sr.retransmissions).toBe(1);
    expect(sr.totalTransmissions).toBeLessThan(gbn.totalTransmissions);
    expect(sr.efficiencyPct).toBeGreaterThan(gbn.efficiencyPct);
    expect(sr.deliveredMessage).toBe(msg);
  });

  it('handles CRC corruption recovery cleanly in Go-Back-N and Selective Repeat', () => {
    const res = simulateArqProtocol({
      protocol: 'selective-repeat',
      message: 'Check CRC bits now',
      windowSize: 4,
      faults: { corruptFrameIndices: [0] },
    });
    expect(res.complete).toBe(true);
    expect(res.corruptedFrames).toBe(1);
    expect(res.retransmissions).toBe(1);
    expect(res.deliveredMessage).toBe('Check CRC bits now');
  });

  it('completes clean multi-window Selective Repeat runs without early exit', () => {
    const msg = 'Meet at Quad main gate 7pm';
    const res = simulateArqProtocol({
      protocol: 'selective-repeat',
      message: msg,
      windowSize: 4,
      faults: {},
    });
    expect(res.complete).toBe(true);
    expect(res.deliveredCount).toBe(6);
    expect(res.totalTransmissions).toBe(6);
    expect(res.retransmissions).toBe(0);
    expect(res.efficiencyPct).toBe(100);
    expect(res.deliveredMessage).toBe(msg);
  });

  it('recovers a lost ACK across multiple windows in Selective Repeat vs Go-Back-N', () => {
    const msg = 'Meet at Quad main gate 7pm';
    const gbn = simulateArqProtocol({
      protocol: 'go-back-n',
      message: msg,
      windowSize: 4,
      faults: { dropAckIndices: [3] },
    });
    const sr = simulateArqProtocol({
      protocol: 'selective-repeat',
      message: msg,
      windowSize: 4,
      faults: { dropAckIndices: [3] },
    });
    expect(gbn.complete).toBe(true);
    expect(sr.complete).toBe(true);
    expect(sr.deliveredCount).toBe(6);
    expect(sr.droppedAcks).toBe(1);
    expect(sr.retransmissions).toBe(1);
    expect(sr.duplicatesDiscarded).toBe(1);
    expect(sr.totalTransmissions).toBe(7);
    expect(sr.efficiencyPct).toBe(86);
    expect(sr.totalTransmissions).toBeLessThan(gbn.totalTransmissions);
    expect(sr.efficiencyPct).toBeGreaterThan(gbn.efficiencyPct);
    expect(sr.deliveredMessage).toBe(msg);
  });

  it('grants XP once per milestone and computes levels accurately', () => {
    const p0 = defaultProgress();
    const r1 = grantXp(p0, 'stage-1', 100, 'Stage 1');
    const r2 = grantXp(r1.next, 'stage-1', 100, 'Stage 1');
    expect(r1.granted).toBe(true);
    expect(r2.granted).toBe(false);
    expect(r2.next.xp).toBe(100);
    expect(getLevelInfo(0).level).toBe(1);
    expect(getLevelInfo(220).level).toBe(2);
    expect(getLevelInfo(1500).level).toBe(5);
  });
});
