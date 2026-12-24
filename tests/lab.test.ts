import { expect, it } from 'vitest';
import { NetworkSimulator } from '../src/engine/simulator.ts';
import { command, matches, evidence } from '../src/engine/lab.ts';
import { decodeCapture, fileLimit } from '../src/engine/offline.ts';
import { generateChallenge } from '../src/engine/challengeSandbox.ts';
import { PlaybackController } from '../src/app/playback.ts';

const challenge = generateChallenge('multi-subnet-outage');
const pc = 'pc-desk';
const probe = 'traceroute 10.20.1.10';

it('captures exact virtual events across pause, step, stop, restart, clear and reset', () => {
  const sim = new NetworkSimulator(challenge.createReferenceSolution());
  const playback = new PlaybackController(sim);
  playback.setPaused(true);
  sim.capture.running = true;
  command(sim, pc, probe);
  const n = sim.capture.rows.length;
  playback.tick(0.05);
  expect(sim.capture.rows).toHaveLength(n);
  playback.stepNextEvent();
  expect(sim.capture.rows).toEqual(sim.getFullTrace());
  sim.capture.running = false;
  const stopped = sim.capture.rows.length;
  sim.advanceTo(1000);
  expect(sim.capture.rows).toHaveLength(stopped);
  sim.capture.clear();
  sim.capture.running = true;
  command(sim, pc, probe);
  expect(sim.capture.rows[0].timeMs).toBe(1000);
  sim.reset();
  expect(sim.capture.rows).toEqual([]);
  expect(sim.capture.running).toBe(false);
});

it('retains headers and real path evidence without changing playback', () => {
  const run = (record: boolean) => {
    const sim = new NetworkSimulator(challenge.createReferenceSolution());
    sim.capture.running = record;
    command(sim, pc, probe);
    sim.advanceTo(500);
    return sim;
  };
  const sim = run(true);
  expect(sim.getSnapshot()).toEqual(run(false).getSnapshot());
  const events = sim.capture.rows;
  const tx = events.filter((e) => matches(e, 'protocol=icmp src=10.10.1.10 dst=10.20.1.10 event=tx_start'));
  expect(tx).toHaveLength(2);
  expect(tx[1].ip!.ttl).toBe(tx[0].ip!.ttl - 1);
  expect(tx[1].frame.srcMac).not.toBe(tx[0].frame.srcMac);
  expect(tx[1].wireBytes).toBeGreaterThan(tx[1].payloadBytes);
  expect(matches(tx[1], 'link=c-l2 addr=10.20.1.10')).toBe(true);
  expect(matches(tx[1], 'src=10.10.1.1')).toBe(false);
  expect(evidence(sim.getProbes()[0], events, true)).toContain('rtr-core');
  expect(command(sim, pc, 'arp').message).toContain('10.10.1.1');
  for (let i = 0; i < 1001; i++) sim.capture.observe(tx[0]);
  expect(sim.capture.rows).toHaveLength(1000);
});

it('repairs actual challenge faults with scoped commands and verifies the existing SLA grader', () => {
  const sim = new NetworkSimulator(challenge.createStartTopology());
  const before = structuredClone(sim.getTopology());
  for (const input of [
    'set gateway eth0 10.10.1.255',
    'set gateway eth0 10.10.2.1',
    'link c-l2 up',
    'ping 1..2.3',
    'ping 10.20.1.10 extra',
  ])
    command(sim, pc, input);
  expect(sim.getTopology()).toEqual(before);
  expect(sim.getProbes()).toHaveLength(0);
  expect(challenge.evaluate(before).passed).toBe(false);
  command(sim, pc, 'set gateway eth0 10.10.1.1');
  command(sim, 'rtr-core', 'link c-l2 up');
  sim.setLinkBandwidth('c-l2', 10000000);
  sim.setLinkQueueCapacity('c-l2', 12);
  expect(challenge.evaluate(sim.getTopology()).passed).toBe(true);
});

it('reads Ethernet PCAP and PCAPNG locally and rejects truncated or oversized input', () => {
  const buf = new ArrayBuffer(54);
  const d = new DataView(buf);
  d.setUint32(0, 0xa1b2c3d4);
  d.setUint32(4, 0x00020004);
  d.setUint32(16, 65535);
  d.setUint32(20, 1);
  d.setUint32(32, 14);
  d.setUint32(36, 64);
  d.setUint16(52, 0x806);
  expect(decodeCapture(buf)[0]).toContain('0x806');
  expect(() => decodeCapture(buf.slice(0, 53))).toThrow();
  expect(() => decodeCapture(new ArrayBuffer(fileLimit + 1))).toThrow();
  const ng = new ArrayBuffer(96);
  const view = new DataView(ng);
  for (const [offset, value] of [
    [0, 0x0a0d0d0a],
    [4, 28],
    [8, 0x1a2b3c4d],
    [24, 28],
    [28, 1],
    [32, 20],
    [44, 20],
    [48, 6],
    [52, 48],
    [64, 123],
    [68, 14],
    [72, 14],
    [92, 48],
  ])
    view.setUint32(offset, value, true);
  view.setUint16(12, 1, true);
  view.setUint16(36, 1, true);
  expect(decodeCapture(ng)[0]).toContain('ticks 123');
  view.setUint32(92, 0, true);
  expect(() => decodeCapture(ng)).toThrow();
});
