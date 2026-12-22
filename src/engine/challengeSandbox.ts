/**
 * Challenge Sandbox — hard, seeded, validated mastery scenarios.
 * Pure TypeScript — zero React / DOM / WebGL imports.
 *
 * Every generated challenge is verified solvable before presentation:
 *   1. Start topology fails grading.
 *   2. Reference solution topology passes grading.
 *   3. Both topologies pass strict serialization validation.
 * Grading checks LIVE SIMULATOR BEHAVIOR so alternate valid solutions pass.
 */

import { simulateArqProtocol } from './arqLab.ts';
import { createDefaultPorts, NetworkSimulator } from './simulator.ts';
import { DeviceNode, Link, Topology } from './model.ts';
import { parseTopologyFromJson } from './serialization.ts';
import { SkillId } from './lessonContent.ts';

export type ChallengeArchetypeId =
  | 'multi-subnet-outage'
  | 'loop-storm-audit'
  | 'service-defense'
  | 'arq-diagnostics'
  | 'campus-sla-wireless';

export interface ChallengeConstraintResult {
  id: string;
  label: string;
  passed: boolean;
  measured: string;
  target: string;
}

export interface ChallengeGradeResult {
  passed: boolean;
  headline: string;
  summary: string;
  constraints: ChallengeConstraintResult[];
  debrief: string;
}

export interface ChallengeInstance {
  id: ChallengeArchetypeId;
  seed: number;
  title: string;
  subtitle: string;
  difficulty: 3 | 4 | 5;
  estimatedMin: number;
  skills: SkillId[];
  kind: 'campus' | 'arq';
  brief: string;
  objectives: string[];
  hints: [string, string, string];
  debrief: string;
  /** Default host/target metadata for UI test buttons. */
  defaultSrcId?: string;
  defaultDstIp?: string;
  streamConfig?: { srcDeviceId: string; dstIp: string; rateBps: number };
  /** ARQ challenge payload when kind === 'arq'. */
  arqParams?: {
    message: string;
    windowSize: number;
    dropFrameIndex: number;
    dropAckIndex: number;
    question: string;
    correctChoiceId: string;
    choices: { id: string; label: string }[];
  };
  createStartTopology: () => Topology;
  createReferenceSolution: () => Topology;
  evaluate: (topology: Topology, extra?: { arqChoiceId?: string }) => ChallengeGradeResult;
}

// Deterministic mulberry32 PRNG
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePc(
  id: string,
  name: string,
  x: number,
  z: number,
  ip: string,
  macSeed: number,
  prefixLength = 24,
  defaultGateway?: string,
): DeviceNode {
  return {
    id,
    name,
    type: 'pc',
    zone: 'quad',
    position: { x, y: 0, z },
    removable: true,
    description: 'Challenge endpoint.',
    ports: createDefaultPorts('pc', macSeed),
    interfaces: ip ? [{ portId: 'eth0', ip, prefixLength, defaultGateway }] : [],
  };
}

function makeServer(
  id: string,
  name: string,
  x: number,
  z: number,
  ip: string,
  macSeed: number,
  defaultGateway?: string,
): DeviceNode {
  return {
    id,
    name,
    type: 'server',
    zone: 'englab',
    position: { x, y: 0, z },
    removable: false,
    description: 'Critical campus service host.',
    ports: createDefaultPorts('server', macSeed),
    interfaces: [{ portId: 'eth0', ip, prefixLength: 24, defaultGateway }],
  };
}

function measureStream(topo: Topology, srcId: string, dstIp: string, rateBps: number) {
  const sim = new NetworkSimulator(topo);
  sim.sendPing(srcId, dstIp, 56, 'warmup');
  sim.advanceTo(800);
  const flow = sim.startTrafficFlow({
    id: 'ch-stream',
    label: 'Competing Stream',
    srcDeviceId: srcId,
    dstIp,
    rateBps,
    payloadBytes: 1200,
  });
  sim.advanceTo(2_400);
  const pid = sim.sendPing(srcId, dstIp, 56, 'probe');
  sim.advanceTo(4_200);
  const snap = sim.getSnapshot(40);
  const f = snap.flows.find((x) => x.id === flow.id);
  const p = snap.probes.find((x) => x.probeId === pid);
  const sent = f?.sentPackets ?? 0;
  const deliv = f?.deliveredPackets ?? 0;
  const dropRate = sent > 0 ? (sent - deliv) / sent : 1;
  return { ok: Boolean(p?.success), rttMs: p?.rttMs, dropRate };
}

export const CHALLENGE_ARCHETYPES: {
  id: ChallengeArchetypeId;
  title: string;
  difficulty: 3 | 4 | 5;
  estimatedMin: number;
  skills: SkillId[];
  kind: 'campus' | 'arq';
  summary: string;
}[] = [
  {
    id: 'multi-subnet-outage',
    title: 'Multi-Subnet Outage & SLA',
    difficulty: 4,
    estimatedMin: 8,
    skills: ['ip-subnetting', 'arp-routing', 'queueing-perf'],
    kind: 'campus',
    summary: 'Invalid gateway + severed trunk + competing UDP load under strict latency and loss limits.',
  },
  {
    id: 'loop-storm-audit',
    title: 'Loop Storm & Hub Leak Audit',
    difficulty: 4,
    estimatedMin: 7,
    skills: ['l2-switching'],
    kind: 'campus',
    summary: 'Eliminate both broadcast LOOP_GUARD storms and bystander hub leaks while preserving connectivity.',
  },
  {
    id: 'service-defense',
    title: 'Service Resolution & ACL Defense',
    difficulty: 5,
    estimatedMin: 10,
    skills: ['dhcp-dns', 'security-tls-acl'],
    kind: 'campus',
    summary: 'Restore DHCP lease, missing DNS A-record, block SSH :22, and keep HTTPS :443 alive.',
  },
  {
    id: 'arq-diagnostics',
    title: 'ARQ Recovery Diagnostics',
    difficulty: 3,
    estimatedMin: 6,
    skills: ['arq-recovery'],
    kind: 'arq',
    summary: 'Diagnose seeded frame & ACK loss across Go-Back-N vs Selective Repeat with measured evidence.',
  },
  {
    id: 'campus-sla-wireless',
    title: 'Campus Wireless & Static Route SLA',
    difficulty: 5,
    estimatedMin: 12,
    skills: ['arp-routing', 'wireless-wan', 'queueing-perf'],
    kind: 'campus',
    summary: 'Multi-constraint scenario uniting two-router static routes, Wi-Fi coverage range, and queue capacity.',
  },
];

export function generateChallenge(id: ChallengeArchetypeId, seed = 42): ChallengeInstance {
  const rng = mulberry32(seed);

  if (id === 'multi-subnet-outage') {
    const streamMbps = 2.4 + Math.round(rng() * 12) * 0.1; // 2.4 .. 3.6 Mbps
    const streamBps = Math.round(streamMbps * 1_000_000);
    const maxRttMs = 60 + Math.round(rng() * 20); // 60 .. 80 ms
    const trunkBwChoices = [1_000_000, 1_500_000];
    const startTrunkBw = trunkBwChoices[Math.floor(rng() * trunkBwChoices.length)];
    const badGw = rng() > 0.5 ? '10.10.1.99' : '10.10.9.1';

    const build = (fixed: boolean): Topology => {
      const pc = makePc('pc-desk', 'Ops Console', -9.2, 1.8, '10.10.1.10', 901, 24, fixed ? '10.10.1.1' : badGw);
      const rtr: DeviceNode = {
        id: 'rtr-core',
        name: 'Core Router',
        type: 'router',
        zone: 'core',
        position: { x: 0, y: 0, z: 0 },
        removable: false,
        description: 'Bridges 10.10.1.0/24 and 10.20.1.0/24.',
        ports: createDefaultPorts('router', 902),
        interfaces: [
          { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
          { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
        ],
      };
      const srv = makeServer('srv-app', 'App Server', 9.2, 0, '10.20.1.10', 903, '10.20.1.1');
      const links: Link[] = [
        { id: 'c-l1', label: 'Ops ↔ Core', a: { deviceId: 'pc-desk', portId: 'eth0' }, b: { deviceId: 'rtr-core', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 3, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'c-l2', label: 'Core ↔ App', a: { deviceId: 'rtr-core', portId: 'eth1' }, b: { deviceId: 'srv-app', portId: 'eth0' }, bandwidthBps: fixed ? 10_000_000 : startTrunkBw, propagationDelayMs: 4, queueCapacityPackets: fixed ? 12 : 48, up: fixed, cableKind: 'fiber' },
      ];
      return { schemaVersion: 1, name: `Outage SLA #${seed}`, description: 'Restore cross-subnet SLA under load.', devices: [pc, rtr, srv], links };
    };

    return {
      id,
      seed,
      title: `Multi-Subnet Outage & SLA (#${seed})`,
      subtitle: '3 layered faults · live competing traffic',
      difficulty: 4,
      estimatedMin: 8,
      skills: ['ip-subnetting', 'arp-routing', 'queueing-perf'],
      kind: 'campus',
      brief: `Ops Console (10.10.1.10/24) cannot reach App Server (10.20.1.10/24). Under a ${streamMbps.toFixed(1)} Mbps competing stream, restore connectivity with ≤ 5% loss and RTT ≤ ${maxRttMs} ms.`,
      objectives: [
        'Restore end-to-end reachability between Ops Console and App Server.',
        `Keep packet loss ≤ 5% under ${streamMbps.toFixed(1)} Mbps synthetic UDP load.`,
        `Maintain ping RTT ≤ ${maxRttMs} ms (avoid bufferbloat).`,
      ],
      hints: [
        'Check three independent layers: host default gateway, physical link UP state, and bottleneck capacity.',
        `Ops Console has gateway ${badGw}, but Core Router eth0 is 10.10.1.1.`,
        'Repair Core ↔ App (UP) and upgrade its bandwidth to ≥ 10 Mbps (and avoid keeping a huge 48-packet queue on a slow link).',
      ],
      debrief: 'Real outages rarely have a single root cause. Separating L1 (link up), L3 (gateway), and queueing/capacity (SLA) keeps troubleshooting systematic.',
      defaultSrcId: 'pc-desk',
      defaultDstIp: '10.20.1.10',
      streamConfig: { srcDeviceId: 'pc-desk', dstIp: '10.20.1.10', rateBps: streamBps },
      createStartTopology: () => build(false),
      createReferenceSolution: () => build(true),
      evaluate: (topo) => {
        const res = measureStream(topo, 'pc-desk', '10.20.1.10', streamBps);
        const constraints: ChallengeConstraintResult[] = [
          { id: 'reach', label: 'End-to-end reachability', passed: res.ok, measured: res.ok ? 'OK' : 'Failed', target: 'Echo Reply received' },
          { id: 'loss', label: 'Packet loss under load', passed: res.dropRate <= 0.05, measured: `${(res.dropRate * 100).toFixed(1)}%`, target: '≤ 5.0%' },
          { id: 'rtt', label: 'Latency (RTT) SLA', passed: res.ok && (res.rttMs ?? 999) <= maxRttMs, measured: res.rttMs !== undefined ? `${res.rttMs.toFixed(1)} ms` : 'Timeout', target: `≤ ${maxRttMs} ms` },
        ];
        const passed = constraints.every((c) => c.passed);
        return {
          passed,
          headline: passed ? 'SLA Restored!' : 'SLA Constraints Failing',
          summary: passed
            ? `All 3 SLA constraints passed under ${streamMbps.toFixed(1)} Mbps load.`
            : `${constraints.filter((c) => !c.passed).length} constraint(s) still failing.`,
          constraints,
          debrief: 'Notice how fixing only the cable or only the gateway still leaves the SLA broken — every layer must satisfy its contract.',
        };
      },
    };
  }

  if (id === 'loop-storm-audit') {
    const hostSuffix = 20 + Math.floor(rng() * 20);
    const build = (fixed: boolean): Topology => {
      const a = makePc('pc-a', 'Sender A', -9.8, 2.0, '10.10.1.10', 911);
      const b = makePc('pc-b', 'Receiver B', 9.8, 2.0, `10.10.1.${hostSuffix}`, 912);
      const c = makePc('pc-c', 'Auditor C', 0, -6.2, '10.10.1.90', 913);
      const sw1: DeviceNode = { id: 'sw-1', name: 'Switch A', type: 'switch', zone: 'quad', position: { x: -4.4, y: 0, z: 2.0 }, removable: true, description: 'Access switch A', ports: createDefaultPorts('switch', 914), interfaces: [] };
      const sw2: DeviceNode = { id: 'sw-2', name: 'Switch B', type: 'switch', zone: 'library', position: { x: 0, y: 0, z: -2.0 }, removable: true, description: 'Access switch B', ports: createDefaultPorts('switch', 915), interfaces: [] };
      const center: DeviceNode = {
        id: fixed ? 'sw-3' : 'hub-3',
        name: fixed ? 'Switch C' : 'Legacy Hub C',
        type: fixed ? 'switch' : 'hub',
        zone: 'englab',
        position: { x: 4.4, y: 0, z: 2.0 },
        removable: true,
        description: fixed ? 'MAC-learning switch.' : 'Repeats every frame to Auditor C!',
        ports: createDefaultPorts(fixed ? 'switch' : 'hub', 916),
        interfaces: [],
      };
      const links: Link[] = [
        { id: 'la', label: 'A ↔ Switch A', a: { deviceId: 'pc-a', portId: 'eth0' }, b: { deviceId: 'sw-1', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'lb', label: 'B ↔ Center C', a: { deviceId: 'pc-b', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'lc', label: 'Auditor C ↔ Center C', a: { deviceId: 'pc-c', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'l12', label: 'Switch A ↔ Switch B', a: { deviceId: 'sw-1', portId: 'p2' }, b: { deviceId: 'sw-2', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'l23', label: 'Switch B ↔ Center C', a: { deviceId: 'sw-2', portId: 'p2' }, b: { deviceId: center.id, portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      ];
      if (!fixed) {
        links.push({ id: 'l13', label: 'Switch A ↔ Center C (loop)', a: { deviceId: 'sw-1', portId: 'p3' }, b: { deviceId: center.id, portId: 'p4' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' });
      }
      return { schemaVersion: 1, name: `L2 Audit #${seed}`, description: 'Stop loops and hub leakage.', devices: [a, b, c, sw1, sw2, center], links };
    };

    const dstIp = `10.10.1.${hostSuffix}`;
    return {
      id,
      seed,
      title: `Loop Storm & Hub Leak Audit (#${seed})`,
      subtitle: 'Dual L2 fault · zero bystander leakage',
      difficulty: 4,
      estimatedMin: 7,
      skills: ['l2-switching'],
      kind: 'campus',
      brief: `Eliminate all LOOP_GUARD drops in the A–B–C triangle AND prevent Auditor C from overhearing private unicast pings between Sender A and Receiver B (${dstIp}).`,
      objectives: [
        'Keep Sender A ↔ Receiver B reachable.',
        'Achieve 0 LOOP_GUARD drops (break the redundant L2 cycle).',
        'Ensure Auditor C sees 0 leaked ICMP frames on the second ping (replace Legacy Hub C with a Switch).',
      ],
      hints: [
        'Count the edges between Switch A, Switch B, and Legacy Hub C — three edges form a cycle.',
        'Break any single edge in the triangle while leaving a connected path between A and B.',
        'Remove Legacy Hub C, place a Switch, and rewire B, Auditor C, and Switch B to it.',
      ],
      debrief: 'Layer-2 hygiene combines a loop-free spanning tree with MAC-learning switches so unicast frames stay efficient and private.',
      defaultSrcId: 'pc-a',
      defaultDstIp: dstIp,
      createStartTopology: () => build(false),
      createReferenceSolution: () => build(true),
      evaluate: (topo) => {
        const sim = new NetworkSimulator(topo);
        sim.sendPing('pc-a', dstIp, 56, 'warm');
        sim.advanceTo(1_000);
        const startIdx = sim.getFullTrace().length;
        const pid = sim.sendPing('pc-a', dstIp, 56, 'audit');
        sim.advanceTo(2_600);
        const trace = sim.getFullTrace();
        const second = trace.slice(startIdx);
        const probe = sim.getProbes().find((p) => p.probeId === pid);
        const loops = trace.filter((e) => e.dropReason === 'LOOP_GUARD').length;
        const leaks = second.filter((e) => e.deviceId === 'pc-c' && e.protocol === 'ICMP').length;

        const constraints: ChallengeConstraintResult[] = [
          { id: 'reach', label: 'A ↔ B connectivity', passed: Boolean(probe?.success), measured: probe?.success ? 'OK' : 'Failed', target: 'Echo Reply received' },
          { id: 'loops', label: 'LOOP_GUARD drops', passed: loops === 0, measured: `${loops} drops`, target: '0 drops' },
          { id: 'leak', label: 'Auditor C unicast leak', passed: leaks === 0, measured: `${leaks} leaked`, target: '0 leaked' },
        ];
        const passed = constraints.every((c) => c.passed);
        return {
          passed,
          headline: passed ? 'L2 Fabric Clean!' : 'L2 Faults Remain',
          summary: passed ? 'Loop eliminated and unicast privacy verified.' : `${constraints.filter((c) => !c.passed).length} L2 check(s) failing.`,
          constraints,
          debrief: 'Even after breaking the loop, leaving a hub in the path still broadcasts private unicast frames to every neighbor.',
        };
      },
    };
  }

  if (id === 'service-defense') {
    const names = ['tickets.festival.edu', 'portal.campus.edu', 'api.learncomps.edu'];
    const hostname = names[Math.floor(rng() * names.length)];
    const build = (fixed: boolean): Topology => {
      const guest = makePc('pc-guest', 'Guest Client', -9.0, 2.2, '', 921, 24);
      const sw: DeviceNode = { id: 'sw-c', name: 'Access Switch', type: 'switch', zone: 'core', position: { x: -3.2, y: 0, z: 0 }, removable: false, description: 'Connects guest, DHCP, DNS, firewall.', ports: createDefaultPorts('switch', 922), interfaces: [] };
      const dhcp: DeviceNode = {
        id: 'dhcp-c', name: 'DHCP Server', type: 'dhcp', zone: 'library', position: { x: -4.2, y: 0, z: -4.6 }, removable: false, description: 'DORA lease pool.',
        ports: createDefaultPorts('dhcp', 923), interfaces: [{ portId: 'eth0', ip: '10.10.1.50', prefixLength: 24 }],
        dhcpPool: { startIp: '10.10.1.100', endIp: '10.10.1.150', prefixLength: 24, gateway: '10.10.1.1', dnsIp: '10.10.1.53' },
      };
      const dns: DeviceNode = {
        id: 'dns-c', name: 'DNS Server', type: 'dns', zone: 'englab', position: { x: -1.6, y: 0, z: 4.8 }, removable: false, description: 'Authoritative DNS.',
        ports: createDefaultPorts('dns', 924), interfaces: [{ portId: 'eth0', ip: '10.10.1.53', prefixLength: 24 }],
        dnsRecords: fixed ? [{ hostname, ip: '10.10.1.20' }] : [],
      };
      const fw: DeviceNode = {
        id: 'fw-c', name: 'Edge Firewall', type: 'firewall', zone: 'core', position: { x: 3.0, y: 0, z: 0 }, removable: false, description: 'Filter SSH :22, allow HTTPS :443.',
        ports: createDefaultPorts('firewall', 925), interfaces: [],
        aclRules: fixed ? [{ id: 'deny-ssh-22', label: 'Block SSH :22', action: 'deny', srcPrefix: '0.0.0.0', srcPrefixLength: 0, dstPrefix: '10.10.1.20', dstPrefixLength: 32, protocol: 'TCP_MODEL', dstPort: 22, enabled: true }] : [],
      };
      const srv = makeServer('srv-c', 'Web Server', 9.0, 0, '10.10.1.20', 926);
      const links: Link[] = [
        { id: 'sd1', label: 'DHCP ↔ Switch', a: { deviceId: 'dhcp-c', portId: 'eth0' }, b: { deviceId: 'sw-c', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'sd2', label: 'DNS ↔ Switch', a: { deviceId: 'dns-c', portId: 'eth0' }, b: { deviceId: 'sw-c', portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'sd3', label: 'Switch ↔ Firewall', a: { deviceId: 'sw-c', portId: 'p3' }, b: { deviceId: 'fw-c', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'sd4', label: 'Firewall ↔ Web', a: { deviceId: 'fw-c', portId: 'eth1' }, b: { deviceId: 'srv-c', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      ];
      if (fixed) {
        links.push({ id: 'sdg', label: 'Guest ↔ Switch', a: { deviceId: 'pc-guest', portId: 'eth0' }, b: { deviceId: 'sw-c', portId: 'p4' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' });
      }
      return { schemaVersion: 1, name: `Service Defense #${seed}`, description: 'DHCP + DNS + Firewall ACL.', devices: [guest, sw, dhcp, dns, fw, srv], links };
    };

    return {
      id,
      seed,
      title: `Service Resolution & ACL Defense (#${seed})`,
      subtitle: 'DHCP + DNS + Firewall least privilege',
      difficulty: 5,
      estimatedMin: 10,
      skills: ['dhcp-dns', 'security-tls-acl'],
      kind: 'campus',
      brief: `Bring Guest Client online via DHCP, make "${hostname}" resolve to 10.10.1.20, deny SSH (:22), and keep HTTPS (:443) working.`,
      objectives: [
        'Guest Client acquires an IPv4 lease via DHCP DORA.',
        `DNS resolves ${hostname} → 10.10.1.20.`,
        'TCP:22 SSH probe is blocked with ACL_DENY.',
        'HTTPS :443 check succeeds.',
      ],
      hints: [
        'Start from the bottom up: wire Guest Client to Access Switch so DHCP DORA can reach the server.',
        `Select DNS Server → Records tab and add ${hostname} → 10.10.1.20.`,
        'Select Edge Firewall → ACL tab and add: deny TCP_MODEL dst 10.10.1.20/32 port 22.',
      ],
      debrief: 'Production security relies on layered checks: dynamic addressing, accurate name resolution, and strict least-privilege firewalling.',
      defaultSrcId: 'pc-guest',
      defaultDstIp: '10.10.1.20',
      createStartTopology: () => build(false),
      createReferenceSolution: () => build(true),
      evaluate: (topo) => {
        const sim = new NetworkSimulator(topo);
        const dId = sim.requestDhcpLease('pc-guest', 'd');
        sim.advanceTo(1_500);
        const dProbe = sim.getProbes().find((p) => p.probeId === dId);
        const qId = sim.sendDnsLookup('pc-guest', '10.10.1.53', hostname, 'q');
        const sshId = sim.sendTcpPortProbe('pc-guest', '10.10.1.20', 22, 'SSH', 's');
        const httpsId = sim.sendHttpModelCheck('pc-guest', '10.10.1.20');
        sim.advanceTo(3_800);
        const qProbe = sim.getProbes().find((p) => p.probeId === qId);
        const sshProbe = sim.getProbes().find((p) => p.probeId === sshId);
        const httpsProbe = sim.getProbes().find((p) => p.probeId === httpsId);

        const constraints: ChallengeConstraintResult[] = [
          { id: 'dhcp', label: 'DHCP DORA lease', passed: Boolean(dProbe?.success), measured: dProbe?.assignedIp ?? 'No lease', target: 'Valid IPv4 from pool' },
          { id: 'dns', label: `DNS ${hostname}`, passed: qProbe?.resolvedIp === '10.10.1.20', measured: qProbe?.resolvedIp ?? 'NXDOMAIN', target: '10.10.1.20' },
          { id: 'ssh', label: 'Block SSH :22', passed: sshProbe?.dropReason === 'ACL_DENY', measured: sshProbe?.dropReason ?? 'ALLOWED', target: 'ACL_DENY' },
          { id: 'https', label: 'Allow HTTPS :443', passed: Boolean(httpsProbe?.success), measured: httpsProbe?.success ? 'OK' : 'Blocked', target: 'Delivered OK' },
        ];
        const passed = constraints.every((c) => c.passed);
        return {
          passed,
          headline: passed ? 'All Services & Policy Verified!' : 'Policy Checks Incomplete',
          summary: passed ? 'DHCP, DNS, ACL block, and HTTPS allow all pass.' : `${constraints.filter((c) => !c.passed).length} check(s) remaining.`,
          constraints,
          debrief: 'Verify both negative controls (blocked SSH) and positive controls (allowed HTTPS + DNS) whenever touching firewall rules.',
        };
      },
    };
  }

  if (id === 'arq-diagnostics') {
    const messages = [
      'One Two Three Four Five Six',
      'Ack Timers Save Lost Data Now',
      'Slide Win Fast Drop One Frame',
    ];
    const message = messages[Math.floor(rng() * messages.length)];
    const dropFrameIndex = 1 + Math.floor(rng() * 2); // 1 or 2
    const dropAckIndex = 3;
    const windowSize = 4;
    const gbn = simulateArqProtocol({ protocol: 'go-back-n', message, windowSize, faults: { dropFrameIndices: [dropFrameIndex] } });
    const sr = simulateArqProtocol({ protocol: 'selective-repeat', message, windowSize, faults: { dropFrameIndices: [dropFrameIndex] } });
    const saved = gbn.totalTransmissions - sr.totalTransmissions;

    const emptyTopo: Topology = {
      schemaVersion: 1,
      name: `ARQ Lab #${seed}`,
      description: 'Compare Go-Back-N vs Selective Repeat recovery.',
      devices: [makePc('pc-r', 'Rakhib', -5, 0, '10.10.1.10', 931), makePc('pc-g', 'Gungun', 5, 0, '10.10.1.20', 932)],
      links: [{ id: 'la', label: 'Rakhib ↔ Gungun', a: { deviceId: 'pc-r', portId: 'eth0' }, b: { deviceId: 'pc-g', portId: 'eth0' }, bandwidthBps: 10_000_000, propagationDelayMs: 5, queueCapacityPackets: 12, up: true, cableKind: 'copper' }],
    };

    return {
      id,
      seed,
      title: `ARQ Recovery Diagnostics (#${seed})`,
      subtitle: 'Measured GBN vs SR comparison',
      difficulty: 3,
      estimatedMin: 6,
      skills: ['arq-recovery'],
      kind: 'arq',
      brief: `Frame F${dropFrameIndex} drops in a 6-frame message with window N=${windowSize}. Inspect the measured Go-Back-N (${gbn.totalTransmissions} sent, ${gbn.discardedOutOfOrder} discarded OOO, ${gbn.efficiencyPct}%) vs Selective Repeat (${sr.totalTransmissions} sent, ${sr.efficiencyPct}%) traces and identify exactly how many frame transmissions Selective Repeat saves.`,
      objectives: [
        'Compare total transmissions, retransmissions, and out-of-order discards.',
        'Explain why GBN replays valid frames after a single loss.',
        `Select the exact transmission savings when switching GBN → SR (drop F${dropFrameIndex}, N=${windowSize}).`,
      ],
      hints: [
        `In GBN with N=${windowSize}, losing F${dropFrameIndex} forces the sender to replay from F${dropFrameIndex} to F${windowSize - 1}.`,
        `Count GBN total transmissions (${gbn.totalTransmissions}) minus SR total transmissions (${sr.totalTransmissions}).`,
        `GBN discards ${gbn.discardedOutOfOrder} out-of-order frame(s) that SR keeps safely buffered.`,
      ],
      debrief: `On this loss scenario, Selective Repeat saves ${saved} frame transmission(s) (${sr.efficiencyPct}% vs ${gbn.efficiencyPct}% efficiency) by buffering out-of-order frames instead of discarding them.`,
      arqParams: {
        message,
        windowSize,
        dropFrameIndex,
        dropAckIndex,
        question: `With F${dropFrameIndex} dropped and N=${windowSize}, how many frame transmissions does Selective Repeat save compared to Go-Back-N?`,
        correctChoiceId: `save-${saved}`,
        choices: [
          { id: `save-${saved}`, label: `${saved} frame(s) saved (GBN ${gbn.totalTransmissions} → SR ${sr.totalTransmissions})` },
          { id: 'save-0', label: `0 frames saved (identical transmissions)` },
          { id: `save-${saved + 2}`, label: `${saved + 2} frame(s) saved` },
          { id: `save-${Math.max(1, saved - 1)}`, label: `${Math.max(1, saved - 1)} frame(s) saved` },
        ].filter((v, idx, arr) => arr.findIndex((x) => x.id === v.id) === idx),
      },
      createStartTopology: () => emptyTopo,
      createReferenceSolution: () => emptyTopo,
      evaluate: (_topo, extra) => {
        const picked = extra?.arqChoiceId;
        const ok = picked === `save-${saved}`;
        return {
          passed: ok,
          headline: ok ? 'Exact Diagnosis!' : 'Check Your Transmission Count',
          summary: ok
            ? `Correct: GBN sent ${gbn.totalTransmissions} (${gbn.retransmissions} retx, ${gbn.discardedOutOfOrder} OOO discarded) vs SR ${sr.totalTransmissions} (${sr.retransmissions} retx, 0 OOO discarded).`
            : `Compare GBN retransmissions (${gbn.retransmissions}) vs SR retransmissions (${sr.retransmissions}) when F${dropFrameIndex} drops.`,
          constraints: [
            { id: 'gbn-ooo', label: 'GBN out-of-order discards', passed: gbn.discardedOutOfOrder > 0, measured: `${gbn.discardedOutOfOrder}`, target: 'Measured > 0' },
            { id: 'sr-ooo', label: 'SR out-of-order discards', passed: sr.discardedOutOfOrder === 0, measured: `${sr.discardedOutOfOrder}`, target: '0 buffered' },
            { id: 'ans', label: 'Savings diagnosis', passed: ok, measured: picked ? picked.replace('save-', '') : 'Unanswered', target: `${saved} saved` },
          ],
          debrief: `Remember: Go-Back-N retransmissions only count frames sent MORE than once — new frames in later windows are first-time sends.`,
        };
      },
    };
  }

  // campus-sla-wireless
  const streamBps = 2_400_000;
  const build = (fixed: boolean): Topology => {
    const scan = makePc('pc-scan', 'Field Tablet', fixed ? -8.6 : -14.8, 0, '10.30.1.10', 941, 24, '10.30.1.1');
    const ap: DeviceNode = {
      id: 'ap-c', name: 'Field Wi-Fi AP', type: 'ap', zone: 'quad', position: { x: -7.0, y: 0, z: 0 }, removable: false, wifiRadius: 6.0, description: 'Covers x ∈ [-13, -1].',
      ports: createDefaultPorts('ap', 942), interfaces: [],
    };
    const rA: DeviceNode = {
      id: 'r-edge', name: 'Field Router', type: 'router', zone: 'quad', position: { x: -2.4, y: 0, z: 0 }, removable: false, description: 'Connects 10.30.1.0/24 ↔ 10.99.1.0/24.',
      ports: createDefaultPorts('router', 943),
      interfaces: [{ portId: 'eth0', ip: '10.30.1.1', prefixLength: 24 }, { portId: 'eth1', ip: '10.99.1.2', prefixLength: 24 }],
      staticRoutes: fixed ? [{ id: 'sr-f', prefix: '10.20.1.0', prefixLength: 24, nextHopIp: '10.99.1.1', egressPortId: 'eth1' }] : [],
    };
    const rB: DeviceNode = {
      id: 'r-core', name: 'Core Router', type: 'router', zone: 'core', position: { x: 3.4, y: 0, z: 0 }, removable: false, description: 'Connects 10.99.1.0/24 ↔ 10.20.1.0/24.',
      ports: createDefaultPorts('router', 944),
      interfaces: [{ portId: 'eth0', ip: '10.99.1.1', prefixLength: 24 }, { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 }],
      staticRoutes: fixed ? [{ id: 'sr-c', prefix: '10.30.1.0', prefixLength: 24, nextHopIp: '10.99.1.2', egressPortId: 'eth0' }] : [],
    };
    const srv = makeServer('srv-dc', 'Data Server', 9.8, 0, '10.20.1.10', 945, '10.20.1.1');
    return {
      schemaVersion: 1,
      name: `Wireless & Route SLA #${seed}`,
      description: 'Wi-Fi range + bidirectional static routes + bottleneck SLA.',
      devices: [scan, ap, rA, rB, srv],
      links: [
        { id: 'w1', label: 'Tablet ↔ AP (Wi-Fi)', a: { deviceId: 'pc-scan', portId: 'eth0' }, b: { deviceId: 'ap-c', portId: 'wlan0' }, bandwidthBps: 54_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'w2', label: 'AP ↔ Field Router', a: { deviceId: 'ap-c', portId: 'eth0' }, b: { deviceId: 'r-edge', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'w3', label: 'Field ↔ Core Trunk', a: { deviceId: 'r-edge', portId: 'eth1' }, b: { deviceId: 'r-core', portId: 'eth0' }, bandwidthBps: fixed ? 10_000_000 : 1_000_000, propagationDelayMs: 4, queueCapacityPackets: fixed ? 12 : 48, up: true, cableKind: 'fiber' },
        { id: 'w4', label: 'Core ↔ Data Server', a: { deviceId: 'r-core', portId: 'eth1' }, b: { deviceId: 'srv-dc', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      ],
    };
  };

  return {
    id,
    seed,
    title: `Campus Wireless & Static Route SLA (#${seed})`,
    subtitle: 'Wi-Fi range + 2-router routes + queue SLA',
    difficulty: 5,
    estimatedMin: 12,
    skills: ['arp-routing', 'wireless-wan', 'queueing-perf'],
    kind: 'campus',
    brief: 'Field Tablet is outside AP range, both routers lack static routes, and the Field ↔ Core trunk is stuck at 1 Mbps with a 48-packet queue. Restore full connectivity at ≤ 5% loss and RTT ≤ 80 ms under a 2.4 Mbps stream.',
    objectives: [
      'Bring Field Tablet inside Field Wi-Fi AP coverage (0 OUT_OF_RANGE drops).',
      'Add bidirectional static routes between Field Router and Core Router.',
      'Upgrade Field ↔ Core trunk so loss ≤ 5% and RTT ≤ 80 ms under 2.4 Mbps load.',
    ],
    hints: [
      'Drag Field Tablet closer to Field Wi-Fi AP (or increase AP wifiRadius).',
      'Field Router needs 10.20.1.0/24 via 10.99.1.1 (eth1). Core Router needs 10.30.1.0/24 via 10.99.1.2 (eth0).',
      'Raise Field ↔ Core Trunk bandwidth to ≥ 10 Mbps to eliminate bufferbloat and drops.',
    ],
    debrief: 'You combined wireless range modeling, two-way static routing, and bottleneck capacity tuning in one end-to-end SLA.',
    defaultSrcId: 'pc-scan',
    defaultDstIp: '10.20.1.10',
    streamConfig: { srcDeviceId: 'pc-scan', dstIp: '10.20.1.10', rateBps: streamBps },
    createStartTopology: () => build(false),
    createReferenceSolution: () => build(true),
    evaluate: (topo) => {
      const sim = new NetworkSimulator(topo);
      const pid = sim.sendPing('pc-scan', '10.20.1.10', 56, 'base');
      sim.advanceTo(2_000);
      const p = sim.getProbes().find((x) => x.probeId === pid);
      const outOfRange = sim.getFullTrace().some((e) => e.dropReason === 'OUT_OF_RANGE');
      const res = measureStream(topo, 'pc-scan', '10.20.1.10', streamBps);

      const constraints: ChallengeConstraintResult[] = [
        { id: 'wifi', label: 'Wi-Fi range coverage', passed: !outOfRange, measured: outOfRange ? 'OUT_OF_RANGE' : 'In range', target: '0 OUT_OF_RANGE' },
        { id: 'route', label: 'Bidirectional routing', passed: Boolean(p?.success), measured: p?.success ? 'OK' : p?.dropReason ?? 'NO_ROUTE', target: 'Echo Reply received' },
        { id: 'loss', label: 'Loss under 2.4 Mbps', passed: res.dropRate <= 0.05, measured: `${(res.dropRate * 100).toFixed(1)}%`, target: '≤ 5.0%' },
        { id: 'rtt', label: 'RTT ≤ 80 ms SLA', passed: res.ok && (res.rttMs ?? 999) <= 80, measured: res.rttMs !== undefined ? `${res.rttMs.toFixed(1)} ms` : 'Timeout', target: '≤ 80 ms' },
      ];
      const passed = constraints.every((c) => c.passed);
      return {
        passed,
        headline: passed ? 'Campus SLA Mastered!' : 'Multi-Layer Constraints Failing',
        summary: passed ? 'Wireless, routing, and throughput SLA all green.' : `${constraints.filter((c) => !c.passed).length} constraint(s) failing.`,
        constraints,
        debrief: 'Complex network incidents often cross physical wireless, Layer-3 routing, and queueing layers simultaneously.',
      };
    },
  };
}

/** Validates solvability & JSON schema integrity for any generated challenge. */
export function validateChallenge(challenge: ChallengeInstance): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const start = challenge.createStartTopology();
  const solved = challenge.createReferenceSolution();

  const startJson = parseTopologyFromJson(JSON.stringify(start));
  if (!startJson.ok) errors.push(`Start topology invalid JSON: ${startJson.error}`);

  const solvedJson = parseTopologyFromJson(JSON.stringify(solved));
  if (!solvedJson.ok) errors.push(`Reference solution invalid JSON: ${solvedJson.error}`);

  if (challenge.kind === 'campus') {
    const startEval = challenge.evaluate(start);
    if (startEval.passed) errors.push(`Challenge ${challenge.id} (seed=${challenge.seed}) unexpectedly PASSED on start topology.`);
    const solvedEval = challenge.evaluate(solved);
    if (!solvedEval.passed) errors.push(`Challenge ${challenge.id} (seed=${challenge.seed}) FAILED on reference solution: ${solvedEval.summary}`);
  } else if (challenge.arqParams) {
    const wrongEval = challenge.evaluate(start, { arqChoiceId: 'wrong-choice' });
    if (wrongEval.passed) errors.push(`ARQ challenge ${challenge.id} passed on wrong choice.`);
    const rightEval = challenge.evaluate(solved, { arqChoiceId: challenge.arqParams.correctChoiceId });
    if (!rightEval.passed) errors.push(`ARQ challenge ${challenge.id} failed on correct choice.`);
  }

  return { ok: errors.length === 0, errors };
}
