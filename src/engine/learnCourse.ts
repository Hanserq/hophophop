import { formatBps, generateMac } from './ip.ts';
import { DeviceNode, Link, Topology } from './model.ts';
import { createDefaultPorts, NetworkSimulator } from './simulator.ts';

export type StartingLevel = 1 | 2 | 3;

export type LearnToolId =
  | 'select'
  | 'wire'
  | 'place-pc'
  | 'place-hub'
  | 'place-switch'
  | 'place-router'
  | 'place-server'
  | 'place-ap'
  | 'place-firewall'
  | 'place-dns'
  | 'place-dhcp';

export type LearnTrafficId = 'send' | 'ping' | 'stream' | 'https' | 'dhcp' | 'dns' | 'ssh';

export interface LearnUiCapabilities {
  allowedTools: LearnToolId[];
  allowedTraffic: LearnTrafficId[];
  showLinkSpeedControl: boolean;
  showPlaybackControls: boolean;
  showViewToggle: boolean;
  showArqButton: boolean;
  showRightPanel: 'none' | 'simple' | 'advanced';
  showIpLabels: boolean;
  showZoneSubnets: boolean;
}

export interface LearnEvidence {
  sentCount: number;
  completedArqDays: Record<string, boolean>;
  hasInspectedTrace: boolean;
  hasRequestedDhcp: boolean;
  hasRunDnsLookup: boolean;
  hasSentHttps: boolean;
  hasTestedPortProbe: boolean;
}

export interface LearnCheckResult {
  passed: boolean;
  headline: string;
  detail: string;
  suggestion?: string;
}

export interface LearnStep {
  id: string;
  chapterNumber: number;
  stepLabel: string;
  title: string;
  status: 'playable' | 'simplified' | 'coming-soon';
  xp: number;
  unlockLabel?: string;
  concept: string;
  analogy: string;
  task: string;
  hint: string;
  ui: LearnUiCapabilities;
  streamConfig?: { srcDeviceId: string; dstIp: string; rateBps: number };
  primaryLinkId?: string;
  defaultSrcId?: string;
  defaultDstIp?: string;
  defaultHostname?: string;
  arqDayIds?: string[];
  /** Device ids to auto-focus camera on when starting this lesson. */
  focusDeviceIds?: string[];
  createStartTopology: () => Topology;
  createExampleTopology: () => Topology;
  verify: (topology: Topology, evidence: LearnEvidence) => LearnCheckResult;
}

export interface LearnChapter {
  number: number;
  id: string;
  levelTag: string;
  title: string;
  whyHere: string;
  steps: LearnStep[];
}

// ---------- Micro-topology helpers ----------

function makePc(
  id: string,
  name: string,
  x: number,
  z: number,
  ip: string,
  macSeed: number,
  prefixLength = 24,
  gw?: string,
  description = 'Learning workstation.',
): DeviceNode {
  return {
    id,
    name,
    type: 'pc',
    zone: 'quad',
    position: { x, y: 0, z },
    removable: true,
    description,
    ports: [
      { id: 'eth0', name: 'eth0', label: 'NIC 0', kind: 'ethernet', mac: generateMac(macSeed), localOffset: { x: 0, y: 0.45, z: 0 } },
    ],
    interfaces: ip ? [{ portId: 'eth0', ip, prefixLength, defaultGateway: gw }] : [],
  };
}

function makeServer(id: string, name: string, x: number, z: number, ip: string, macSeed: number, gw?: string): DeviceNode {
  return {
    id,
    name,
    type: 'server',
    zone: 'englab',
    position: { x, y: 0, z },
    removable: false,
    description: 'Server responding to student checks.',
    ports: [
      { id: 'eth0', name: 'eth0', label: 'NIC 0', kind: 'ethernet', mac: generateMac(macSeed), localOffset: { x: 0, y: 0.8, z: 0 } },
    ],
    interfaces: [{ portId: 'eth0', ip, prefixLength: 24, defaultGateway: gw }],
  };
}

function twoPcTopology(connected: boolean, bwBps = 10_000_000, delayMs = 8, queuePackets = 8, maskB = 24, ipB = '10.10.1.20'): Topology {
  const devices: DeviceNode[] = [
    makePc('pc-alice', 'Rakhib PC', -5.6, 0, '10.10.1.10', 301, 24, undefined, 'Sender computer.'),
    makePc('pc-bob', 'Gungun PC', 5.6, 0, ipB, 302, maskB, undefined, 'Receiver computer.'),
  ];
  const links: Link[] = connected
    ? [
        {
          id: 'link-ab',
          label: 'Rakhib ↔ Gungun',
          a: { deviceId: 'pc-alice', portId: 'eth0' },
          b: { deviceId: 'pc-bob', portId: 'eth0' },
          bandwidthBps: bwBps,
          propagationDelayMs: delayMs,
          queueCapacityPackets: queuePackets,
          up: true,
          cableKind: 'copper',
        },
      ]
    : [];
  return { schemaVersion: 1, name: 'Two-PC Link Lab', description: 'Direct link between Rakhib and Gungun.', devices, links };
}

function fourPcStarTopology(withSwitch: boolean): Topology {
  const devices: DeviceNode[] = [
    makePc('pc-1', 'Desk A', -6.4, -3.2, '10.10.1.10', 601),
    makePc('pc-2', 'Desk B', 6.4, -3.2, '10.10.1.20', 602),
    makePc('pc-3', 'Desk C', -6.4, 3.2, '10.10.1.30', 603),
    makePc('pc-4', 'Desk D', 6.4, 3.2, '10.10.1.40', 604),
  ];
  if (!withSwitch) {
    return { schemaVersion: 1, name: 'Mesh vs Star', description: 'Connect 4 desks cleanly.', devices, links: [] };
  }
  const sw: DeviceNode = { id: 'sw-star', name: 'Room Switch', type: 'switch', zone: 'core', position: { x: 0, y: 0, z: 0 }, removable: true, description: 'Central star switch.', ports: createDefaultPorts('switch', 610), interfaces: [] };
  devices.push(sw);
  return {
    schemaVersion: 1,
    name: 'Star Switch Topology',
    description: '4 desks wired into 1 switch.',
    devices,
    links: [
      { id: 's1', label: 'A ↔ Switch', a: { deviceId: 'pc-1', portId: 'eth0' }, b: { deviceId: sw.id, portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 's2', label: 'B ↔ Switch', a: { deviceId: 'pc-2', portId: 'eth0' }, b: { deviceId: sw.id, portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 's3', label: 'C ↔ Switch', a: { deviceId: 'pc-3', portId: 'eth0' }, b: { deviceId: sw.id, portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 's4', label: 'D ↔ Switch', a: { deviceId: 'pc-4', portId: 'eth0' }, b: { deviceId: sw.id, portId: 'p4' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function threePcHubTopology(useSwitch: boolean): Topology {
  const center: DeviceNode = {
    id: useSwitch ? 'sw-room' : 'hub-room',
    name: useSwitch ? 'Room Switch' : 'Room Hub',
    type: useSwitch ? 'switch' : 'hub',
    zone: 'quad',
    position: { x: 0, y: 0, z: 0 },
    removable: true,
    description: useSwitch ? 'Learns MAC addresses to keep chats private.' : 'Repeats every frame out every other port.',
    ports: createDefaultPorts(useSwitch ? 'switch' : 'hub', useSwitch ? 330 : 320),
    interfaces: [],
  };
  const devices = [
    makePc('pc-a', 'Rakhib', -6.4, 2.8, '10.10.1.10', 311),
    makePc('pc-b', 'Gungun', 6.4, 2.8, '10.10.1.20', 312),
    makePc('pc-c', 'Charlie', 0, -4.8, '10.10.1.30', 313, 24, undefined, 'Bystander — should NOT hear private chats.'),
    center,
  ];
  return {
    schemaVersion: 1,
    name: useSwitch ? 'Switch Room' : 'Hub Room',
    description: 'Hub vs Switch experiment.',
    devices,
    links: [
      { id: 'l-a', label: 'Rakhib ↔ Center', a: { deviceId: 'pc-a', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'l-b', label: 'Gungun ↔ Center', a: { deviceId: 'pc-b', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'l-c', label: 'Charlie ↔ Center', a: { deviceId: 'pc-c', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function loopTopology(breakLoop: boolean): Topology {
  const sw1: DeviceNode = { id: 'sw-1', name: 'Switch A', type: 'switch', zone: 'quad', position: { x: -4.4, y: 0, z: 2.2 }, removable: true, description: 'Switch A', ports: createDefaultPorts('switch', 340), interfaces: [] };
  const sw2: DeviceNode = { id: 'sw-2', name: 'Switch B', type: 'switch', zone: 'library', position: { x: 0, y: 0, z: -4.4 }, removable: true, description: 'Switch B', ports: createDefaultPorts('switch', 350), interfaces: [] };
  const sw3: DeviceNode = { id: 'sw-3', name: 'Switch C', type: 'switch', zone: 'englab', position: { x: 4.4, y: 0, z: 2.2 }, removable: true, description: 'Switch C', ports: createDefaultPorts('switch', 360), interfaces: [] };
  const devices = [makePc('pc-a', 'Rakhib', -10.0, 2.2, '10.10.1.10', 361), makePc('pc-b', 'Gungun', 10.0, 2.2, '10.10.1.20', 362), sw1, sw2, sw3];
  const links: Link[] = [
    { id: 'la', label: 'Rakhib ↔ Switch A', a: { deviceId: 'pc-a', portId: 'eth0' }, b: { deviceId: 'sw-1', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    { id: 'lb', label: 'Gungun ↔ Switch C', a: { deviceId: 'pc-b', portId: 'eth0' }, b: { deviceId: 'sw-3', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    { id: 'l12', label: 'Switch A ↔ Switch B', a: { deviceId: 'sw-1', portId: 'p2' }, b: { deviceId: 'sw-2', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    { id: 'l23', label: 'Switch B ↔ Switch C', a: { deviceId: 'sw-2', portId: 'p2' }, b: { deviceId: 'sw-3', portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
  ];
  if (!breakLoop) {
    links.push({ id: 'l13', label: 'Switch A ↔ Switch C (loop!)', a: { deviceId: 'sw-1', portId: 'p3' }, b: { deviceId: 'sw-3', portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' });
  }
  return { schemaVersion: 1, name: 'Switch Loop Lab', description: 'Break redundant switch triangle.', devices, links };
}

function twoSubnetTopology(opts: { routed: boolean; linkBw?: number; trunkUp?: boolean; queueCap?: number; withSecondRouter?: boolean; staticRouteAdded?: boolean }): Topology {
  const pcA = makePc('pc-a', 'Library PC', -9.6, 0, '10.10.1.10', 401, 24, '10.10.1.1');
  const srvB = makeServer('srv-b', 'Ticket Server', 9.6, 0, '10.20.1.10', 402, '10.20.1.1');
  const rtr: DeviceNode = {
    id: 'rtr-core',
    name: 'Core Router',
    type: 'router',
    zone: 'core',
    position: { x: 0, y: 0, z: 0 },
    removable: false,
    description: 'Bridges 10.10.1.0/24 and 10.20.1.0/24.',
    ports: createDefaultPorts('router', 410),
    interfaces: [
      { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
      { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
    ],
  };

  if (opts.withSecondRouter) {
    const rDorm: DeviceNode = {
      id: 'rtr-dorm',
      name: 'Dorm Router',
      type: 'router',
      zone: 'quad',
      position: { x: -5.6, y: 0, z: 0 },
      removable: false,
      description: 'Connects Dorms (10.30.1.0/24) to Core via 10.99.1.0/24.',
      ports: createDefaultPorts('router', 430),
      interfaces: [
        { portId: 'eth0', ip: '10.30.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.99.1.2', prefixLength: 24 },
      ],
      staticRoutes: opts.staticRouteAdded ? [{ id: 'sr-dorm', prefix: '10.20.1.0', prefixLength: 24, nextHopIp: '10.99.1.1', egressPortId: 'eth1' }] : [],
    };
    const rCore2: DeviceNode = {
      ...rtr,
      position: { x: 2.4, y: 0, z: 0 },
      interfaces: [
        { portId: 'eth0', ip: '10.99.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
      ],
      staticRoutes: opts.staticRouteAdded ? [{ id: 'sr-core', prefix: '10.30.1.0', prefixLength: 24, nextHopIp: '10.99.1.2', egressPortId: 'eth0' }] : [],
    };
    const pcDorm = makePc('pc-dorm', 'Dorm PC', -12.0, 0, '10.30.1.10', 440, 24, '10.30.1.1');
    return {
      schemaVersion: 1,
      name: 'Static Route Lab',
      description: 'Connect Dorms (10.30.1.0/24) to Ticket Server across two routers.',
      devices: [pcDorm, rDorm, rCore2, srvB],
      links: [
        { id: 'ld1', label: 'Dorm PC ↔ Dorm Router', a: { deviceId: 'pc-dorm', portId: 'eth0' }, b: { deviceId: 'rtr-dorm', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'ld2', label: 'Dorm Router ↔ Core Router', a: { deviceId: 'rtr-dorm', portId: 'eth1' }, b: { deviceId: 'rtr-core', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 3, queueCapacityPackets: 12, up: true, cableKind: 'fiber' },
        { id: 'ld3', label: 'Core Router ↔ Ticket Server', a: { deviceId: 'rtr-core', portId: 'eth1' }, b: { deviceId: 'srv-b', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      ],
    };
  }

  const links: Link[] = opts.routed
    ? [
        { id: 'lr1', label: 'Library PC ↔ Core Router', a: { deviceId: 'pc-a', portId: 'eth0' }, b: { deviceId: 'rtr-core', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 3, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
        { id: 'lr2', label: 'Core Router ↔ Ticket Server', a: { deviceId: 'rtr-core', portId: 'eth1' }, b: { deviceId: 'srv-b', portId: 'eth0' }, bandwidthBps: opts.linkBw ?? 100_000_000, propagationDelayMs: 4, queueCapacityPackets: opts.queueCap ?? 6, up: opts.trunkUp ?? true, cableKind: 'fiber' },
      ]
    : [
        { id: 'l-direct', label: 'Direct Wire (Wrong Subnet!)', a: { deviceId: 'pc-a', portId: 'eth0' }, b: { deviceId: 'srv-b', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      ];
  return { schemaVersion: 1, name: 'Routing Lab', description: 'Two subnets connected via Core Router.', devices: [pcA, rtr, srvB], links };
}

function dhcpDnsTopology(wiredGuest: boolean, hasDnsRecord: boolean): Topology {
  const sw: DeviceNode = { id: 'sw-l', name: 'Campus Switch', type: 'switch', zone: 'core', position: { x: 0, y: 0, z: 0 }, removable: false, description: 'Connects guest, DHCP, DNS, and server.', ports: createDefaultPorts('switch', 470), interfaces: [] };
  const guest = makePc('pc-guest', 'Blank Laptop', -8.0, 2.8, '', 481, 24, undefined, 'Starts with NO IP address.');
  const dhcp: DeviceNode = {
    id: 'dhcp-1',
    name: 'DHCP Server',
    type: 'dhcp',
    zone: 'library',
    position: { x: -6.4, y: 0, z: -4.2 },
    removable: false,
    description: 'Assigns IPv4 addresses via DORA.',
    ports: createDefaultPorts('dhcp', 490),
    interfaces: [{ portId: 'eth0', ip: '10.10.1.50', prefixLength: 24 }],
    dhcpPool: { startIp: '10.10.1.100', endIp: '10.10.1.150', prefixLength: 24, gateway: '10.10.1.1', dnsIp: '10.10.1.53' },
  };
  const dns: DeviceNode = {
    id: 'dns-1',
    name: 'DNS Server',
    type: 'dns',
    zone: 'englab',
    position: { x: 6.4, y: 0, z: -4.2 },
    removable: false,
    description: 'Maps hostnames to IPv4 addresses.',
    ports: createDefaultPorts('dns', 500),
    interfaces: [{ portId: 'eth0', ip: '10.10.1.53', prefixLength: 24 }],
    dnsRecords: hasDnsRecord ? [{ hostname: 'tickets.festival.edu', ip: '10.10.1.10' }] : [],
  };
  const srv = makeServer('srv-t', 'Ticket Server', 8.0, 2.8, '10.10.1.10', 510);
  const links: Link[] = [
    { id: 'ls-d', label: 'DHCP ↔ Switch', a: { deviceId: 'dhcp-1', portId: 'eth0' }, b: { deviceId: 'sw-l', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    { id: 'ls-n', label: 'DNS ↔ Switch', a: { deviceId: 'dns-1', portId: 'eth0' }, b: { deviceId: 'sw-l', portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    { id: 'ls-s', label: 'Server ↔ Switch', a: { deviceId: 'srv-t', portId: 'eth0' }, b: { deviceId: 'sw-l', portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
  ];
  if (wiredGuest) {
    links.push({ id: 'ls-g', label: 'Guest ↔ Switch', a: { deviceId: 'pc-guest', portId: 'eth0' }, b: { deviceId: 'sw-l', portId: 'p4' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' });
  }
  return { schemaVersion: 1, name: 'DHCP & DNS Lab', description: 'Dynamic addressing and naming.', devices: [guest, sw, dhcp, dns, srv], links };
}

function firewallLabTopology(withRule: boolean): Topology {
  const pc = makePc('pc-user', 'Campus PC', -8.0, 0, '10.10.1.10', 521);
  const fw: DeviceNode = {
    id: 'fw-main',
    name: 'Campus Firewall',
    type: 'firewall',
    zone: 'core',
    position: { x: 0, y: 0, z: 0 },
    removable: false,
    description: 'Inline filter inspecting TCP ports.',
    ports: createDefaultPorts('firewall', 530),
    interfaces: [],
    aclRules: withRule
      ? [{ id: 'deny-ssh', label: 'Block SSH :22', action: 'deny', srcPrefix: '0.0.0.0', srcPrefixLength: 0, dstPrefix: '10.10.1.20', dstPrefixLength: 32, protocol: 'TCP_MODEL', dstPort: 22, enabled: true }]
      : [],
  };
  const srv = makeServer('srv-sec', 'Ticket Server', 8.0, 0, '10.10.1.20', 540);
  return {
    schemaVersion: 1,
    name: 'Firewall ACL Lab',
    description: 'Block port 22 SSH while allowing HTTPS 443.',
    devices: [pc, fw, srv],
    links: [
      { id: 'lf1', label: 'PC ↔ Firewall', a: { deviceId: 'pc-user', portId: 'eth0' }, b: { deviceId: 'fw-main', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lf2', label: 'Firewall ↔ Server', a: { deviceId: 'fw-main', portId: 'eth1' }, b: { deviceId: 'srv-sec', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function wifiLabTopology(inRange: boolean): Topology {
  const ap: DeviceNode = {
    id: 'ap-1',
    name: 'Courtyard Wi-Fi AP',
    type: 'ap',
    zone: 'core',
    position: { x: 0, y: 0, z: 0 },
    removable: false,
    wifiRadius: 8.5,
    description: 'Drag Mobile Scanner inside the cyan ring.',
    ports: createDefaultPorts('ap', 550),
    interfaces: [],
  };
  const scan = makePc('pc-scan', 'Mobile Scanner', inRange ? 4.8 : 12.8, 0, '10.10.1.30', 560, 24, undefined, 'Drag closer to AP!');
  const srv = makeServer('srv-w', 'Ticket Server', -8.8, 0, '10.10.1.10', 570);
  return {
    schemaVersion: 1,
    name: 'Wi-Fi Range Lab',
    description: 'Drag Mobile Scanner into the AP coverage ring.',
    devices: [srv, ap, scan],
    links: [
      { id: 'lw1', label: 'Server ↔ AP uplink', a: { deviceId: 'srv-w', portId: 'eth0' }, b: { deviceId: 'ap-1', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lw2', label: 'AP ↔ Mobile Scanner (Wi-Fi)', a: { deviceId: 'ap-1', portId: 'wlan0' }, b: { deviceId: 'pc-scan', portId: 'eth0' }, bandwidthBps: 54_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

// ---------- Capability Presets ----------

const UI_CH1_WIRE: LearnUiCapabilities = { allowedTools: ['select', 'wire'], allowedTraffic: ['send'], showLinkSpeedControl: false, showPlaybackControls: false, showViewToggle: false, showArqButton: false, showRightPanel: 'none', showIpLabels: false, showZoneSubnets: false };
const UI_CH1_SPEED: LearnUiCapabilities = { ...UI_CH1_WIRE, showLinkSpeedControl: true, showPlaybackControls: true };
const UI_CH1_CONGEST: LearnUiCapabilities = { ...UI_CH1_SPEED, allowedTraffic: ['send', 'stream'] };
const UI_CH2_ARQ: LearnUiCapabilities = { ...UI_CH1_CONGEST, showArqButton: true };
const UI_CH3_SWITCH: LearnUiCapabilities = { allowedTools: ['select', 'wire', 'place-pc', 'place-hub', 'place-switch'], allowedTraffic: ['send', 'ping'], showLinkSpeedControl: true, showPlaybackControls: true, showViewToggle: false, showArqButton: true, showRightPanel: 'simple', showIpLabels: false, showZoneSubnets: false };
const UI_CH4_IP: LearnUiCapabilities = { allowedTools: ['select', 'wire', 'place-pc', 'place-hub', 'place-switch', 'place-router', 'place-server'], allowedTraffic: ['send', 'ping'], showLinkSpeedControl: true, showPlaybackControls: true, showViewToggle: true, showArqButton: true, showRightPanel: 'advanced', showIpLabels: true, showZoneSubnets: true };
const UI_FULL: LearnUiCapabilities = { allowedTools: ['select', 'wire', 'place-pc', 'place-hub', 'place-switch', 'place-router', 'place-server', 'place-ap', 'place-firewall', 'place-dns', 'place-dhcp'], allowedTraffic: ['send', 'ping', 'stream', 'https', 'dhcp', 'dns', 'ssh'], showLinkSpeedControl: true, showPlaybackControls: true, showViewToggle: true, showArqButton: true, showRightPanel: 'advanced', showIpLabels: true, showZoneSubnets: true };

function quickPingCheck(topo: Topology, srcId: string, dstIp: string) {
  const sim = new NetworkSimulator(topo);
  const pid = sim.sendPing(srcId, dstIp, 56, 'learn-ping');
  sim.advanceTo(3_500);
  return { probe: sim.getProbes().find((p) => p.probeId === pid), sim };
}

function quickStreamCheck(topo: Topology, srcId: string, dstIp: string) {
  const sim = new NetworkSimulator(topo);
  sim.sendPing(srcId, dstIp, 56, 'w');
  sim.advanceTo(800);
  const flow = sim.startTrafficFlow({ id: 'lf', label: 'Stream', srcDeviceId: srcId, dstIp, rateBps: 2_400_000, payloadBytes: 1200 });
  sim.advanceTo(2_200);
  const pid = sim.sendPing(srcId, dstIp, 56, 'lp');
  sim.advanceTo(4_000);
  const snap = sim.getSnapshot(20);
  const f = snap.flows.find((x) => x.id === flow.id);
  const p = snap.probes.find((x) => x.probeId === pid);
  const sent = f?.sentPackets ?? 0;
  const deliv = f?.deliveredPackets ?? 0;
  return { dropRate: sent > 0 ? (sent - deliv) / sent : 1, rttMs: p?.rttMs, success: Boolean(p?.success) };
}

// ---------- FULL 10-CHAPTER · 28-LESSON CHRONOLOGICAL COURSE ----------

export const LEARN_CHAPTERS: LearnChapter[] = [
  {
    number: 1,
    id: 'ch-1-links',
    levelTag: 'Beginner',
    title: 'What Is a Network?',
    whyHere: 'Start from zero: two PCs, one cable, speed, delay, and crowded queues.',
    steps: [
      {
        id: 'l-1-1', chapterNumber: 1, stepLabel: '1.1', title: 'Your First Wire', status: 'playable', xp: 50, unlockLabel: 'Bandwidth & Delay sliders',
        concept: 'A computer network connects two or more devices over a link so messages can travel back and forth.',
        analogy: 'Stretching a string between two tin cans — until connected, nothing moves.',
        task: 'Pick Wire, connect Rakhib PC to Gungun PC, then press Send Message.',
        hint: 'Click Wire (W), click Rakhib PC, then click Gungun PC.',
        ui: UI_CH1_WIRE, defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => twoPcTopology(false), createExampleTopology: () => twoPcTopology(true),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-alice', '10.10.1.20');
          return probe?.success
            ? { passed: true, headline: 'Connected!', detail: `Message crossed the wire (${(probe.rttMs ?? 0).toFixed(1)} ms RTT).` }
            : { passed: false, headline: 'No link between Rakhib and Gungun', detail: 'Messages need a physical wire.', suggestion: 'Select Wire (W) and connect Rakhib PC to Gungun PC.' };
        },
      },
      {
        id: 'l-1-2', chapterNumber: 1, stepLabel: '1.2', title: 'Bandwidth vs Travel Delay', status: 'playable', xp: 70, unlockLabel: 'Competing Stream tool',
        concept: 'Bandwidth is pipe width (bps). Propagation delay is how long one bit takes to cross the physical distance.',
        analogy: 'Highway lanes = bandwidth; highway length = delay.',
        task: 'Raise Bandwidth to ≥ 50 Mbps and lower Travel Delay to ≤ 10 ms.',
        hint: 'Use the inline sliders right inside the Learn card.',
        ui: UI_CH1_SPEED, primaryLinkId: 'link-ab', defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => twoPcTopology(true, 1_000_000, 25, 8), createExampleTopology: () => twoPcTopology(true, 100_000_000, 4, 8),
        verify: (topo) => {
          const l = topo.links[0];
          if (!l || !l.up) return { passed: false, headline: 'Cable missing or cut', detail: 'Reconnect Rakhib ↔ Gungun first.' };
          return l.bandwidthBps >= 50_000_000 && l.propagationDelayMs <= 10
            ? { passed: true, headline: 'Fast low-delay link!', detail: `${formatBps(l.bandwidthBps)} · ${l.propagationDelayMs.toFixed(1)} ms delay.` }
            : { passed: false, headline: 'Still slow or high delay', detail: `Current: ${formatBps(l.bandwidthBps)} · ${l.propagationDelayMs.toFixed(1)} ms.`, suggestion: 'Set ≥ 50 Mbps and ≤ 10 ms.' };
        },
      },
      {
        id: 'l-1-3', chapterNumber: 1, stepLabel: '1.3', title: 'Crowded Pipes Drop Packets', status: 'playable', xp: 90, unlockLabel: 'ARQ Studio (Ch. 2)',
        concept: 'Packets wait in a finite queue when traffic exceeds link speed. Once full, new packets drop.',
        analogy: 'A single-lane toll booth backs up during rush hour and turns extra cars away.',
        task: 'Under a 2.4 Mbps stream on a 1 Mbps wire, raise capacity until loss ≤ 5% and RTT ≤ 80 ms.',
        hint: 'Raise Bandwidth to 10 Mbps or higher.',
        ui: UI_CH1_CONGEST, primaryLinkId: 'link-ab', defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        streamConfig: { srcDeviceId: 'pc-alice', dstIp: '10.10.1.20', rateBps: 2_400_000 },
        createStartTopology: () => twoPcTopology(true, 1_000_000, 4, 6), createExampleTopology: () => twoPcTopology(true, 10_000_000, 4, 12),
        verify: (topo) => {
          const s = quickStreamCheck(topo, 'pc-alice', '10.10.1.20');
          return s.success && s.dropRate <= 0.05 && (s.rttMs ?? 999) <= 80
            ? { passed: true, headline: 'Zero congestion!', detail: `Loss ${(s.dropRate * 100).toFixed(1)}% · RTT ${(s.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: `Congested (${(s.dropRate * 100).toFixed(1)}% dropped)`, detail: `RTT: ${s.rttMs?.toFixed(1) ?? 'dropped'} ms.`, suggestion: 'Raise Bandwidth to 10 Mbps+.' };
        },
      },
    ],
  },
  {
    number: 2,
    id: 'ch-2-arq',
    levelTag: 'Beginner+',
    title: 'Framing & ARQ Recovery',
    whyHere: 'Since links drop packets, Data Link protocols slice messages into frames and recover lost ones.',
    steps: [
      {
        id: 'l-2-1', chapterNumber: 2, stepLabel: '2.1', title: 'Text Becomes Frames (Simplest)', status: 'playable', xp: 100,
        concept: 'Messages break into numbered frames (F0, F1, F2…) so receivers track order and spot gaps.',
        analogy: 'Mailing one numbered postcard per sentence.',
        task: 'Open ARQ Studio → Day 1 and tap F0 → F1 → F2 → F3 in order.',
        hint: 'Click Open ARQ Studio and finish Day 1.',
        ui: UI_CH2_ARQ, arqDayIds: ['arq-day-1'],
        createStartTopology: () => twoPcTopology(true), createExampleTopology: () => twoPcTopology(true),
        verify: (_, ev) => (ev.completedArqDays['day-1'] ? { passed: true, headline: 'Day 1 complete!', detail: 'Frame ordering verified.' } : { passed: false, headline: 'Finish Day 1 in ARQ Studio', detail: 'Order F0 → F3.' }),
      },
      {
        id: 'l-2-2', chapterNumber: 2, stepLabel: '2.2', title: 'Stop-and-Wait ARQ (Draw ACK)', status: 'playable', xp: 120,
        concept: 'Wait for ACK after each frame; resend if a timer expires.',
        analogy: 'Waiting for "got it!" before sending the next voice note.',
        task: 'Open ARQ Studio → Day 2 and draw Gungun\'s missing ACK return line.',
        hint: 'Pick Draw ACK, click Gungun\'s dot, connect left to Rakhib.',
        ui: UI_CH2_ARQ, arqDayIds: ['arq-day-2'],
        createStartTopology: () => twoPcTopology(true), createExampleTopology: () => twoPcTopology(true),
        verify: (_, ev) => (ev.completedArqDays['day-2'] ? { passed: true, headline: 'Day 2 complete!', detail: 'ACK flow complete.' } : { passed: false, headline: 'Draw missing ACK on Day 2', detail: 'Connect Gungun → Rakhib on F1.' }),
      },
      {
        id: 'l-2-3', chapterNumber: 2, stepLabel: '2.3', title: 'Go-Back-N Rewind Window', status: 'playable', xp: 140,
        concept: 'GBN pipelines N frames at once, but drops out-of-order arrivals and replays the whole window on loss.',
        analogy: 'Re-reading lines 2–5 aloud after your friend misses line 2.',
        task: 'Open ARQ Studio → Day 3 and pick which frame Rakhib must rewind to.',
        hint: 'Spot the first red CUT frame.',
        ui: UI_CH2_ARQ, arqDayIds: ['arq-day-3'],
        createStartTopology: () => twoPcTopology(true), createExampleTopology: () => twoPcTopology(true),
        verify: (_, ev) => (ev.completedArqDays['day-3'] ? { passed: true, headline: 'Day 3 complete!', detail: 'GBN rewind verified.' } : { passed: false, headline: 'Finish Day 3 in ARQ Studio', detail: 'Pick the rewind frame.' }),
      },
      {
        id: 'l-2-4', chapterNumber: 2, stepLabel: '2.4', title: 'Selective Repeat (NAK 1)', status: 'playable', xp: 160, unlockLabel: 'Switches & Simple Panel (Ch. 3)',
        concept: 'SR buffers valid out-of-order frames and resends ONLY the missing frame.',
        analogy: 'Saving screenshots #3 and #4 while asking only for missing #2.',
        task: 'Open ARQ Studio → Day 4 and draw NAK 1 back to Rakhib.',
        hint: 'Connect Gungun\'s missing NAK 1 dot left to Rakhib.',
        ui: UI_CH2_ARQ, arqDayIds: ['arq-day-4'],
        createStartTopology: () => twoPcTopology(true), createExampleTopology: () => twoPcTopology(true),
        verify: (_, ev) => (ev.completedArqDays['day-4'] ? { passed: true, headline: 'Day 4 complete!', detail: 'SR NAK verified.' } : { passed: false, headline: 'Finish Day 4 in ARQ Studio', detail: 'Draw NAK 1 on Day 4.' }),
      },
    ],
  },
  {
    number: 3,
    id: 'ch-3-l2',
    levelTag: 'Intermediate',
    title: 'Hubs, Switches & Loops',
    whyHere: 'Direct cables explode as devices grow: 4 PCs need 6 cables, 50 PCs need 1,225!',
    steps: [
      {
        id: 'l-3-1', chapterNumber: 3, stepLabel: '3.1', title: 'Star Topology vs Direct Mesh', status: 'playable', xp: 80,
        concept: 'One central Switch links every computer in a star using only N cables instead of N×(N−1)/2.',
        analogy: 'Every classroom door opens onto one hallway instead of tunnels between every pair of rooms.',
        task: 'Place a Switch in the center and connect all 4 desks (Desk A–D) to it.',
        hint: 'Click + Switch, drop it in the center, press W and wire A, B, C, D to it.',
        ui: UI_CH3_SWITCH, defaultSrcId: 'pc-1', defaultDstIp: '10.10.1.40',
        createStartTopology: () => fourPcStarTopology(false), createExampleTopology: () => fourPcStarTopology(true),
        verify: (topo) => {
          const hasSw = topo.devices.some((d) => d.type === 'switch');
          const { probe } = quickPingCheck(topo, 'pc-1', '10.10.1.40');
          const p2 = quickPingCheck(topo, 'pc-2', '10.10.1.30').probe;
          return hasSw && probe?.success && p2?.success
            ? { passed: true, headline: 'Star topology working!', detail: 'All 4 desks communicate through 1 central switch.' }
            : { passed: false, headline: 'Wire all 4 desks through a central Switch', detail: 'Use + Switch and Wire (W).' };
        },
      },
      {
        id: 'l-3-2', chapterNumber: 3, stepLabel: '3.2', title: 'Hubs Leak Private Chats', status: 'playable', xp: 90,
        concept: 'A Hub works at Layer 1 — no memory, so it shouts every frame out of every other cable.',
        analogy: 'A megaphone in a library — everyone hears a private message.',
        task: 'Replace Room Hub with a Switch so Charlie stops overhearing Rakhib → Gungun.',
        hint: 'Remove Room Hub, place + Switch, wire Rakhib, Gungun, and Charlie.',
        ui: UI_CH3_SWITCH, defaultSrcId: 'pc-a', defaultDstIp: '10.10.1.20',
        createStartTopology: () => threePcHubTopology(false), createExampleTopology: () => threePcHubTopology(true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          sim.sendPing('pc-a', '10.10.1.20', 56);
          sim.advanceTo(1_000);
          const before = sim.getFullTrace().length;
          const pid = sim.sendPing('pc-a', '10.10.1.20', 56);
          sim.advanceTo(2_000);
          const second = sim.getFullTrace().slice(before);
          const probe = sim.getProbes().find((p) => p.probeId === pid);
          const leaked = second.some((e) => e.deviceId === 'pc-c' && e.protocol === 'ICMP');
          return probe?.success && !leaked
            ? { passed: true, headline: 'Private switch unicast!', detail: 'Charlie received 0 leaked frames.' }
            : { passed: false, headline: leaked ? 'Hub is still leaking to Charlie' : 'Disconnected', detail: 'Swap the Hub for a Switch.' };
        },
      },
      {
        id: 'l-3-3', chapterNumber: 3, stepLabel: '3.3', title: 'Break the Switch Loop', status: 'playable', xp: 120, unlockLabel: 'IPv4 & Subnet Labels (Ch. 4)',
        concept: 'Redundant switch triangles spin broadcasts forever until Spanning Tree blocks one port.',
        analogy: 'Three people repeating every rumor in an endless circle.',
        task: 'Remove one cable from the A–B–C switch triangle so zero LOOP_GUARD drops occur.',
        hint: 'Click Switch A ↔ Switch C and remove it.',
        ui: UI_CH3_SWITCH, defaultSrcId: 'pc-a', defaultDstIp: '10.10.1.20',
        createStartTopology: () => loopTopology(false), createExampleTopology: () => loopTopology(true),
        verify: (topo) => {
          const { probe, sim } = quickPingCheck(topo, 'pc-a', '10.10.1.20');
          const loops = sim.getFullTrace().filter((e) => e.dropReason === 'LOOP_GUARD').length;
          return probe?.success && loops === 0
            ? { passed: true, headline: 'Loop storm cleared!', detail: 'Clean forwarding restored.' }
            : { passed: false, headline: loops > 0 ? `${loops} LOOP_GUARD drops` : 'Path broken', detail: 'Break only 1 redundant link.' };
        },
      },
    ],
  },
  {
    number: 4,
    id: 'ch-4-ip',
    levelTag: 'Medium',
    title: 'IPv4 Addressing & Subnets',
    whyHere: 'Flat networks break across big campuses. IPv4 groups devices into logical neighborhoods called subnets.',
    steps: [
      {
        id: 'l-4-1', chapterNumber: 4, stepLabel: '4.1', title: 'Same Subnet Works Locally', status: 'playable', xp: 80,
        concept: 'Devices sharing the same subnet prefix (10.10.1.x/24) reach each other directly over Layer 2.',
        analogy: 'Houses on the same street walk notes straight to each other.',
        task: 'Verify Rakhib (10.10.1.10/24) reaches Gungun (10.10.1.20/24) after connecting them.',
        hint: 'Wire Rakhib PC to Gungun PC and press Ping.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => twoPcTopology(false), createExampleTopology: () => twoPcTopology(true),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-alice', '10.10.1.20');
          return probe?.success ? { passed: true, headline: 'Local subnet ping OK!', detail: 'Same /24 delivered without a router.' } : { passed: false, headline: 'Not connected', detail: 'Wire Rakhib ↔ Gungun.' };
        },
      },
      {
        id: 'l-4-2', chapterNumber: 4, stepLabel: '4.2', title: 'Fix Subnet Mask Mismatch', status: 'playable', xp: 110,
        concept: 'The /24 prefix mask defines which bits are "my street". If Gungun has /28, Rakhib and Gungun disagree on locality!',
        analogy: 'Two neighbors reading different street-boundary maps.',
        task: 'Gungun PC is misconfigured on 10.10.1.20/28 instead of /24 (or wrong IP 10.10.2.20). Change Gungun\'s IP to 10.10.1.20/24.',
        hint: 'Select Gungun PC → Advanced → IPv4 tab → set IP 10.10.1.20 and prefix 24.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => twoPcTopology(true, 100_000_000, 2, 12, 24, '10.10.2.20'),
        createExampleTopology: () => twoPcTopology(true, 100_000_000, 2, 12, 24, '10.10.1.20'),
        verify: (topo) => {
          const bob = topo.devices.find((d) => d.id === 'pc-bob');
          const ip = bob?.interfaces[0]?.ip;
          if (!ip) return { passed: false, headline: 'Gungun has no IP', detail: 'Assign 10.10.1.20/24.' };
          const { probe } = quickPingCheck(topo, 'pc-alice', ip);
          return probe?.success
            ? { passed: true, headline: 'Subnets aligned!', detail: `Rakhib reached Gungun on ${ip}/24.` }
            : { passed: false, headline: 'Subnet mismatch blocks delivery', detail: `Gungun is on ${ip}/${bob?.interfaces[0]?.prefixLength} while Rakhib is on 10.10.1.10/24.`, suggestion: 'Set Gungun to 10.10.1.20 /24.' };
        },
      },
      {
        id: 'l-4-3', chapterNumber: 4, stepLabel: '4.3', title: 'CIDR Prefix Sizing (/26 vs /24)', status: 'playable', xp: 120,
        concept: 'A /26 subnet splits a /24 into 4 smaller blocks of 64 addresses (62 usable hosts each) — tighter masks limit broadcast scope.',
        analogy: 'Turning one giant open office into four numbered team rooms.',
        task: 'Gungun is on 10.10.1.100/26 while Rakhib is on 10.10.1.10/26. Move Gungun into Rakhib\'s /26 block (10.10.1.20/26).',
        hint: 'Set Gungun IP to 10.10.1.20 with prefix 26 so both share 10.10.1.0/26.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => {
          const t = twoPcTopology(true, 100_000_000, 2, 12, 26, '10.10.1.100');
          t.devices[0].interfaces[0].prefixLength = 26;
          return t;
        },
        createExampleTopology: () => {
          const t = twoPcTopology(true, 100_000_000, 2, 12, 26, '10.10.1.20');
          t.devices[0].interfaces[0].prefixLength = 26;
          return t;
        },
        verify: (topo) => {
          const bob = topo.devices.find((d) => d.id === 'pc-bob');
          const alice = topo.devices.find((d) => d.id === 'pc-alice');
          const ip = bob?.interfaces[0]?.ip;
          if (!ip || !alice?.interfaces[0]) return { passed: false, headline: 'Missing IP config', detail: 'Configure both hosts in 10.10.1.0/26.' };
          const { probe } = quickPingCheck(topo, 'pc-alice', ip);
          return probe?.success && bob.interfaces[0].prefixLength === 26
            ? { passed: true, headline: 'Same /26 block!', detail: `Both hosts share 10.10.1.0/26 (${ip}/26).` }
            : { passed: false, headline: 'Different /26 blocks', detail: `Gungun is ${ip}/${bob.interfaces[0].prefixLength} — outside 10.10.1.0–63.`, suggestion: 'Use 10.10.1.20/26.' };
        },
      },
      {
        id: 'l-4-4', chapterNumber: 4, stepLabel: '4.4', title: 'Fix Invalid Default Gateway', status: 'playable', xp: 120,
        concept: 'Hosts send remote-subnet packets to their Default Gateway IP. A wrong gateway silently breaks off-subnet reachability even when cables are green.',
        analogy: 'Addressing an international parcel to the wrong post office street number.',
        task: 'Library PC (10.10.1.10/24) has gateway 10.10.1.99 instead of Core Router (10.10.1.1). Fix its gateway to reach Ticket Server (10.20.1.10).',
        hint: 'Click Library PC → IPv4 tab → set Default Gateway to 10.10.1.1.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        createStartTopology: () => {
          const t = twoSubnetTopology({ routed: true });
          const pc = t.devices.find((d) => d.id === 'pc-a');
          if (pc) pc.interfaces[0].defaultGateway = '10.10.1.99';
          return t;
        },
        createExampleTopology: () => twoSubnetTopology({ routed: true }),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-a', '10.20.1.10');
          return probe?.success
            ? { passed: true, headline: 'Gateway fixed!', detail: `Remote reply received in ${(probe.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: 'Gateway unreachable', detail: 'Library PC cannot hand off packets to Core Router.', suggestion: 'Set default gateway to 10.10.1.1.' };
        },
      },
    ],
  },
  {
    number: 5,
    id: 'ch-5-routing',
    levelTag: 'Medium+',
    title: 'ARP & Multi-Hop Routing',
    whyHere: 'Once subnets split the campus, routers glue them back together hop by hop.',
    steps: [
      {
        id: 'l-5-1', chapterNumber: 5, stepLabel: '5.1', title: 'Direct Wire Fails Across Subnets', status: 'playable', xp: 110,
        concept: 'End-to-end IP stays fixed, while Layer-2 MAC headers rewrite at every router hop.',
        analogy: 'Same envelope address, new delivery truck at each city hub.',
        task: 'Library PC (10.10.1.10/24) cannot bypass Core Router to reach 10.20.1.10/24. Route both through Core Router!',
        hint: 'Remove the direct wire, then plug Library PC → Core Router → Ticket Server.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        createStartTopology: () => twoSubnetTopology({ routed: false }), createExampleTopology: () => twoSubnetTopology({ routed: true }),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-a', '10.20.1.10');
          return probe?.success && probe.sawRouterHop
            ? { passed: true, headline: 'Cross-subnet routing works!', detail: 'Core Router decremented TTL and rewrote L2 MACs.' }
            : { passed: false, headline: 'Cannot cross subnets directly', detail: probe?.failureSummary ?? 'Needs Core Router in the middle.' };
        },
      },
      {
        id: 'l-5-2', chapterNumber: 5, stepLabel: '5.2', title: 'Two-Router Static Routing', status: 'playable', xp: 140,
        concept: 'Routers only know directly connected networks until static or dynamic routes teach them distant prefixes.',
        analogy: 'Placing highway signposts at each town exit.',
        task: 'Add 10.20.1.0/24 via 10.99.1.1 on Dorm Router and 10.30.1.0/24 via 10.99.1.2 on Core Router.',
        hint: 'Select each router → Routes tab in Advanced View.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-dorm', defaultDstIp: '10.20.1.10',
        createStartTopology: () => twoSubnetTopology({ routed: true, withSecondRouter: true, staticRouteAdded: false }),
        createExampleTopology: () => twoSubnetTopology({ routed: true, withSecondRouter: true, staticRouteAdded: true }),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-dorm', '10.20.1.10');
          return probe?.success
            ? { passed: true, headline: 'Multi-hop static routing verified!', detail: `RTT ${(probe.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: `Blocked (${probe?.dropReason ?? 'NO_ROUTE'})`, detail: 'Add routes in BOTH directions.' };
        },
      },
      {
        id: 'l-5-3', chapterNumber: 5, stepLabel: '5.3', title: 'Cold vs Warm ARP Resolution', status: 'playable', xp: 110,
        concept: 'On the first ping, a host broadcasts an ARP Request to discover the peer MAC address. Subsequent pings reuse the cached MAC (warm ARP).',
        analogy: 'Asking a room "Who is Sarah?" once, then remembering her face all day.',
        task: 'Wire Rakhib PC to Gungun PC, send Ping, and inspect Trace to verify ARP Request precedes ICMP Echo.',
        hint: 'Use Wire (W) to connect both PCs, then check Trace in Advanced View.',
        ui: UI_CH4_IP, defaultSrcId: 'pc-alice', defaultDstIp: '10.10.1.20',
        createStartTopology: () => twoPcTopology(false),
        createExampleTopology: () => twoPcTopology(true),
        verify: (topo) => {
          const { probe, sim } = quickPingCheck(topo, 'pc-alice', '10.10.1.20');
          const sawArp = sim.getFullTrace().some((e) => e.protocol === 'ARP');
          return probe?.success && sawArp
            ? { passed: true, headline: 'ARP → ICMP verified!', detail: 'Cold ARP resolved MAC before ICMP left the host.' }
            : { passed: false, headline: 'No ARP resolution yet', detail: 'Connect Rakhib and Gungun first.' };
        },
      },
      {
        id: 'l-5-4', chapterNumber: 5, stepLabel: '5.4', title: 'Default Route (0.0.0.0/0) & LPM', status: 'playable', xp: 140,
        concept: 'A default route (0.0.0.0/0) catches all unknown destinations — routers always prefer a more specific /24 prefix over /0 via longest-prefix match.',
        analogy: 'A highway "All Other Destinations" sign used only when no city exit matches.',
        task: 'Add a default route 0.0.0.0/0 via 10.99.1.1 (eth1) on Dorm Router and return route 10.30.1.0/24 via 10.99.1.2 (eth0) on Core Router.',
        hint: 'Select Dorm Router → Routes → 0.0.0.0 / 0 via 10.99.1.1 (eth1).',
        ui: UI_CH4_IP, defaultSrcId: 'pc-dorm', defaultDstIp: '10.20.1.10',
        createStartTopology: () => twoSubnetTopology({ routed: true, withSecondRouter: true, staticRouteAdded: false }),
        createExampleTopology: () => {
          const t = twoSubnetTopology({ routed: true, withSecondRouter: true, staticRouteAdded: false });
          t.devices.find((d) => d.id === 'rtr-dorm')!.staticRoutes = [
            { id: 'sr-def', prefix: '0.0.0.0', prefixLength: 0, nextHopIp: '10.99.1.1', egressPortId: 'eth1' },
          ];
          t.devices.find((d) => d.id === 'rtr-core')!.staticRoutes = [
            { id: 'sr-ret', prefix: '10.30.1.0', prefixLength: 24, nextHopIp: '10.99.1.2', egressPortId: 'eth0' },
          ];
          return t;
        },
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-dorm', '10.20.1.10');
          return probe?.success
            ? { passed: true, headline: 'Default route + return path live!', detail: `RTT ${(probe.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: 'Route missing', detail: 'Add 0.0.0.0/0 on Dorm Router and return route on Core Router.' };
        },
      },
    ],
  },
  {
    number: 6,
    id: 'ch-6-perf',
    levelTag: 'Hard',
    title: 'Bottlenecks & Resilience',
    whyHere: 'Real trunks saturate under video load and get severed during construction.',
    steps: [
      {
        id: 'l-6-1', chapterNumber: 6, stepLabel: '6.1', title: 'Fix Bufferbloat (Capacity vs Queue)', status: 'playable', xp: 140,
        concept: 'Huge queues on slow links trap packets and spike RTT (bufferbloat). True throughput needs bandwidth.',
        analogy: 'Making a coffee line longer never brews coffee faster.',
        task: 'Core → Server is stuck at 1 Mbps with a giant 48-packet queue. Upgrade bandwidth to ≥ 5 Mbps!',
        hint: 'Raise Bandwidth slider on Core Router ↔ Ticket Server to 10 Mbps.',
        ui: UI_FULL, primaryLinkId: 'lr2', defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        streamConfig: { srcDeviceId: 'pc-a', dstIp: '10.20.1.10', rateBps: 2_400_000 },
        createStartTopology: () => twoSubnetTopology({ routed: true, linkBw: 1_000_000, queueCap: 48 }),
        createExampleTopology: () => twoSubnetTopology({ routed: true, linkBw: 10_000_000, queueCap: 12 }),
        verify: (topo) => {
          const s = quickStreamCheck(topo, 'pc-a', '10.20.1.10');
          return s.success && s.dropRate <= 0.05 && (s.rttMs ?? 999) <= 80
            ? { passed: true, headline: 'Bufferbloat eliminated!', detail: `Loss ${(s.dropRate * 100).toFixed(1)}% · RTT ${(s.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: `Still bloated or dropping (${(s.dropRate * 100).toFixed(1)}%)`, detail: `RTT: ${s.rttMs?.toFixed(1) ?? 'timeout'} ms.`, suggestion: 'Upgrade Bandwidth to 10 Mbps.' };
        },
      },
      {
        id: 'l-6-2', chapterNumber: 6, stepLabel: '6.2', title: 'Repair a Severed Fiber Trunk', status: 'playable', xp: 130,
        concept: 'When a link goes DOWN, packets drop immediately with LINK_DOWN until repaired or rerouted.',
        analogy: 'Rebuilding a washed-out bridge or taking a detour.',
        task: 'Repair the red cut cable between Core Router and Ticket Server (or rewire around it).',
        hint: 'Click the red dashed cable → Repair Link (Up).',
        ui: UI_FULL, defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        createStartTopology: () => twoSubnetTopology({ routed: true, trunkUp: false }),
        createExampleTopology: () => twoSubnetTopology({ routed: true, trunkUp: true }),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-a', '10.20.1.10');
          return probe?.success ? { passed: true, headline: 'Trunk restored!', detail: `RTT ${(probe.rttMs ?? 0).toFixed(1)} ms.` } : { passed: false, headline: 'Link still down', detail: 'Click the red cut cable and repair it.' };
        },
      },
      {
        id: 'l-6-3', chapterNumber: 6, stepLabel: '6.3', title: 'Propagation Delay vs Queue Latency', status: 'playable', xp: 140,
        concept: 'High latency comes from two different sources: long physical distance (propagation delay) or saturated queues (bufferbloat). Diagnose which one dominates.',
        analogy: 'Waiting in a traffic jam (queue) vs driving across a long desert highway (propagation).',
        task: 'Lower Core → Server propagation delay from 35 ms to ≤ 8 ms AND raise capacity above 5 Mbps.',
        hint: 'Click Core Router ↔ Ticket Server → set Delay ≤ 8 ms and Bandwidth ≥ 10 Mbps.',
        ui: UI_FULL, primaryLinkId: 'lr2', defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        streamConfig: { srcDeviceId: 'pc-a', dstIp: '10.20.1.10', rateBps: 2_400_000 },
        createStartTopology: () => {
          const t = twoSubnetTopology({ routed: true, linkBw: 1_000_000, queueCap: 24 });
          t.links[1].propagationDelayMs = 35;
          return t;
        },
        createExampleTopology: () => {
          const t = twoSubnetTopology({ routed: true, linkBw: 10_000_000, queueCap: 12 });
          t.links[1].propagationDelayMs = 4;
          return t;
        },
        verify: (topo) => {
          const s = quickStreamCheck(topo, 'pc-a', '10.20.1.10');
          return s.success && s.dropRate <= 0.05 && (s.rttMs ?? 999) <= 35
            ? { passed: true, headline: 'Low-latency trunk achieved!', detail: `RTT ${(s.rttMs ?? 0).toFixed(1)} ms · Loss ${(s.dropRate * 100).toFixed(1)}%.` }
            : { passed: false, headline: 'Still slow or congested', detail: `RTT: ${s.rttMs?.toFixed(1) ?? 'dropped'} ms.`, suggestion: 'Set Delay ≤ 8 ms and Bandwidth ≥ 10 Mbps.' };
        },
      },
      {
        id: 'l-6-4', chapterNumber: 6, stepLabel: '6.4', title: 'Build a High-Speed Fiber Bypass', status: 'playable', xp: 150,
        concept: 'Resilient networks do not wait on a slow damaged link — they install a parallel healthy path that carries the full load.',
        analogy: 'Opening a new express bridge around a flooded one-lane road.',
        task: 'Replace or upgrade the cut 1 Mbps link so Ticket Server stays reachable at ≤ 5% loss under 2.4 Mbps load.',
        hint: 'Repair Core Router ↔ Ticket Server and raise its bandwidth to 10 Mbps+.',
        ui: UI_FULL, primaryLinkId: 'lr2', defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        streamConfig: { srcDeviceId: 'pc-a', dstIp: '10.20.1.10', rateBps: 2_400_000 },
        createStartTopology: () => twoSubnetTopology({ routed: true, linkBw: 1_000_000, trunkUp: false }),
        createExampleTopology: () => twoSubnetTopology({ routed: true, linkBw: 10_000_000, trunkUp: true }),
        verify: (topo) => {
          const s = quickStreamCheck(topo, 'pc-a', '10.20.1.10');
          return s.success && s.dropRate <= 0.05 && (s.rttMs ?? 999) <= 80
            ? { passed: true, headline: 'Resilient high-speed path verified!', detail: `Loss ${(s.dropRate * 100).toFixed(1)}% · RTT ${(s.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: 'Path down or overloaded', detail: `Loss: ${(s.dropRate * 100).toFixed(1)}%.`, suggestion: 'Restore link UP and raise speed to ≥ 10 Mbps.' };
        },
      },
    ],
  },
  {
    number: 7,
    id: 'ch-7-transport',
    levelTag: 'Hard+',
    title: 'Transport Layer: UDP vs TCP',
    whyHere: 'Apps choose between raw speed (UDP) and guaranteed ordered streams (TCP).',
    steps: [
      {
        id: 'l-7-1', chapterNumber: 7, stepLabel: '7.1', title: 'UDP Keeps Pushing Despite Loss', status: 'simplified', xp: 100,
        concept: 'UDP sends datagrams without handshake or retransmits — ideal for live video where stale frames hurt more than tiny gaps.',
        analogy: 'Live radio broadcast: if static swallows a word, the host never rewinds.',
        task: 'Start the 2.4 Mbps UDP stream on the 1 Mbps link, check Metrics for drops, then upgrade to 10 Mbps.',
        hint: 'Use the inline Bandwidth slider or click the cable.',
        ui: UI_FULL, primaryLinkId: 'lr2', defaultSrcId: 'pc-a', defaultDstIp: '10.20.1.10',
        streamConfig: { srcDeviceId: 'pc-a', dstIp: '10.20.1.10', rateBps: 2_400_000 },
        createStartTopology: () => twoSubnetTopology({ routed: true, linkBw: 1_000_000 }),
        createExampleTopology: () => twoSubnetTopology({ routed: true, linkBw: 10_000_000 }),
        verify: (topo) => {
          const s = quickStreamCheck(topo, 'pc-a', '10.20.1.10');
          return s.dropRate <= 0.05 ? { passed: true, headline: 'Clean UDP stream!', detail: `Loss ${(s.dropRate * 100).toFixed(1)}%.` } : { passed: false, headline: `UDP lost ${(s.dropRate * 100).toFixed(1)}% (no retry)`, detail: 'Upgrade bandwidth to 10 Mbps.' };
        },
      },
      {
        id: 'l-7-2', chapterNumber: 7, stepLabel: '7.2', title: 'TCP Handshake & cwnd (Roadmap)', status: 'coming-soon', xp: 0,
        concept: 'TCP establishes sessions via SYN/SYN-ACK/ACK and adapts sending rate with AIMD congestion control.',
        analogy: 'Checking your friend hears you before talking, and slowing down when the line gets fuzzy.',
        task: 'Planned future simulation — current engine models UDP streams and TCP port probes.',
        hint: 'Press Check Step to mark read.',
        ui: UI_FULL,
        createStartTopology: () => twoSubnetTopology({ routed: true }), createExampleTopology: () => twoSubnetTopology({ routed: true }),
        verify: () => ({ passed: true, headline: 'Noted!', detail: 'TCP cwnd planned in roadmap.' }),
      },
      {
        id: 'l-7-3', chapterNumber: 7, stepLabel: '7.3', title: 'Port Multiplexing (:22 vs :53 vs :443)', status: 'playable', xp: 110,
        concept: 'Transport-layer port numbers let a single IP address serve web (:443), DNS (:53), and admin SSH (:22) simultaneously without mixing packets.',
        analogy: 'Apartment numbers inside one street address so mail reaches the right person.',
        task: 'Ensure Campus PC reaches Ticket Server cleanly on HTTPS (:443) across the firewall.',
        hint: 'Connect or inspect Firewall ACLs and run Check Step.',
        ui: UI_FULL, defaultSrcId: 'pc-user', defaultDstIp: '10.10.1.20',
        createStartTopology: () => {
          const t = firewallLabTopology(false);
          t.links[1].up = false;
          return t;
        },
        createExampleTopology: () => firewallLabTopology(false),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const pid = sim.sendHttpModelCheck('pc-user', '10.10.1.20');
          sim.advanceTo(2_000);
          const p = sim.getProbes().find((x) => x.probeId === pid);
          return p?.success
            ? { passed: true, headline: 'Port :443 delivered!', detail: `HTTPS reachable at ${(p.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: 'Port :443 unreachable', detail: 'Repair the Firewall ↔ Server link.' };
        },
      },
      {
        id: 'l-7-4', chapterNumber: 7, stepLabel: '7.4', title: 'Flow Control vs Congestion Control', status: 'coming-soon', xp: 0,
        concept: 'Flow control protects a slow receiver (rwnd), while congestion control protects the network core (cwnd). TCP obeys min(rwnd, cwnd).',
        analogy: 'Driving no faster than your friend can read signs (rwnd) OR the highway speed limit (cwnd).',
        task: 'Read the full comparison in Learn More, then press Check Step.',
        hint: 'Open Learn More for worked rwnd/cwnd examples.',
        ui: UI_FULL,
        createStartTopology: () => twoSubnetTopology({ routed: true }), createExampleTopology: () => twoSubnetTopology({ routed: true }),
        verify: () => ({ passed: true, headline: 'Concept reviewed!', detail: 'TCP rwnd vs cwnd planned for interactive simulation.' }),
      },
    ],
  },
  {
    number: 8,
    id: 'ch-8-services',
    levelTag: 'Advanced',
    title: 'DHCP & DNS Services',
    whyHere: 'Nobody types IP addresses by hand when joining campus Wi-Fi.',
    steps: [
      {
        id: 'l-8-1', chapterNumber: 8, stepLabel: '8.1', title: 'Boot Blank Laptop (DHCP DORA)', status: 'playable', xp: 120,
        concept: 'DHCP leases an IP, mask, gateway, and DNS server automatically via Discover → Offer → Request → Ack.',
        analogy: 'Getting a room key at hotel check-in.',
        task: 'Wire Blank Laptop to Campus Switch so it can obtain an IPv4 lease via DHCP.',
        hint: 'Use Wire (W) to connect Blank Laptop to Campus Switch.',
        ui: UI_FULL, defaultSrcId: 'pc-guest', defaultDstIp: '10.10.1.10',
        createStartTopology: () => dhcpDnsTopology(false, true), createExampleTopology: () => dhcpDnsTopology(true, true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const d = sim.requestDhcpLease('pc-guest', 'ldhcp');
          sim.advanceTo(2_000);
          const p = sim.getProbes().find((x) => x.probeId === d);
          return p?.success ? { passed: true, headline: `Leased ${p.assignedIp}!`, detail: 'Full DORA completed.' } : { passed: false, headline: 'No DHCP lease', detail: 'Wire Blank Laptop to Campus Switch.' };
        },
      },
      {
        id: 'l-8-2', chapterNumber: 8, stepLabel: '8.2', title: 'Fix Missing DNS A-Record', status: 'playable', xp: 120,
        concept: 'DNS translates human domain names into IPv4 addresses; missing records return NXDOMAIN.',
        analogy: 'Updating your phone contacts directory.',
        task: 'Add tickets.festival.edu → 10.10.1.10 inside DNS Server → Records tab.',
        hint: 'Select DNS Server in Advanced View → Records tab.',
        ui: UI_FULL, defaultSrcId: 'pc-guest', defaultDstIp: '10.10.1.10', defaultHostname: 'tickets.festival.edu',
        createStartTopology: () => dhcpDnsTopology(true, false), createExampleTopology: () => dhcpDnsTopology(true, true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          sim.requestDhcpLease('pc-guest', 'd');
          sim.advanceTo(1_500);
          const q = sim.sendDnsLookup('pc-guest', '10.10.1.53', 'tickets.festival.edu', 'q');
          sim.advanceTo(3_000);
          const p = sim.getProbes().find((x) => x.probeId === q);
          return p?.success && p.resolvedIp === '10.10.1.10'
            ? { passed: true, headline: 'Resolved to 10.10.1.10!', detail: 'DNS A-record works.' }
            : { passed: false, headline: 'NXDOMAIN — record missing', detail: 'Add tickets.festival.edu → 10.10.1.10.' };
        },
      },
      {
        id: 'l-8-3', chapterNumber: 8, stepLabel: '8.3', title: 'Full Boot: DHCP → DNS → Ping', status: 'playable', xp: 150,
        concept: 'Real laptops chain three protocols at startup: DHCP gets network config, DNS resolves names, then ICMP/HTTP reaches the service.',
        analogy: 'Check in at a hotel (DHCP), look up the restaurant address (DNS), then walk there (Ping/HTTP).',
        task: 'Wire Blank Laptop AND add tickets.festival.edu → 10.10.1.10 on DNS Server.',
        hint: 'Connect Blank Laptop → Campus Switch, then add the DNS A-record.',
        ui: UI_FULL, defaultSrcId: 'pc-guest', defaultDstIp: '10.10.1.10', defaultHostname: 'tickets.festival.edu',
        createStartTopology: () => dhcpDnsTopology(false, false),
        createExampleTopology: () => dhcpDnsTopology(true, true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const d = sim.requestDhcpLease('pc-guest', 'd');
          sim.advanceTo(1_500);
          const dp = sim.getProbes().find((x) => x.probeId === d);
          const q = sim.sendDnsLookup('pc-guest', '10.10.1.53', 'tickets.festival.edu', 'q');
          sim.advanceTo(3_000);
          const qp = sim.getProbes().find((x) => x.probeId === q);
          if (!dp?.success) return { passed: false, headline: 'Step 1 failed: No DHCP lease', detail: 'Wire Blank Laptop to Campus Switch.' };
          if (qp?.resolvedIp !== '10.10.1.10') return { passed: false, headline: 'Step 2 failed: DNS NXDOMAIN', detail: 'Add tickets.festival.edu → 10.10.1.10.' };
          const ping = sim.sendPing('pc-guest', qp.resolvedIp, 56, 'p');
          sim.advanceTo(4_500);
          const pp = sim.getProbes().find((x) => x.probeId === ping);
          return pp?.success
            ? { passed: true, headline: 'Full boot chain passed!', detail: `DHCP ${dp.assignedIp} → DNS 10.10.1.10 → Ping OK.` }
            : { passed: false, headline: 'Ping failed after DNS', detail: 'Check Ticket Server link.' };
        },
      },
      {
        id: 'l-8-4', chapterNumber: 8, stepLabel: '8.4', title: 'Triage DNS Outage vs Missing Record', status: 'playable', xp: 140,
        concept: 'If DNS times out completely, check the link to the DNS server; if it replies NXDOMAIN, the server is alive but the record is missing.',
        analogy: 'No phone signal (link down) vs the number not saved in contacts (NXDOMAIN).',
        task: 'Repair the severed DNS Server ↔ Campus Switch cable so lookups succeed.',
        hint: 'Click the red dashed link on DNS Server and bring it UP.',
        ui: UI_FULL, defaultSrcId: 'pc-guest', defaultDstIp: '10.10.1.10', defaultHostname: 'tickets.festival.edu',
        createStartTopology: () => {
          const t = dhcpDnsTopology(true, true);
          t.links[1].up = false;
          return t;
        },
        createExampleTopology: () => dhcpDnsTopology(true, true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          sim.requestDhcpLease('pc-guest', 'd');
          sim.advanceTo(1_500);
          const q = sim.sendDnsLookup('pc-guest', '10.10.1.53', 'tickets.festival.edu', 'q');
          sim.advanceTo(3_000);
          const qp = sim.getProbes().find((x) => x.probeId === q);
          return qp?.resolvedIp === '10.10.1.10'
            ? { passed: true, headline: 'DNS server back online!', detail: 'Resolved tickets.festival.edu → 10.10.1.10.' }
            : { passed: false, headline: 'DNS unreachable', detail: 'Repair DNS Server ↔ Campus Switch link.' };
        },
      },
    ],
  },
  {
    number: 9,
    id: 'ch-9-security',
    levelTag: 'Advanced+',
    title: 'TLS Privacy & Firewall ACLs',
    whyHere: 'Public cables need encrypted application data and strict port-level access rules.',
    steps: [
      {
        id: 'l-9-1', chapterNumber: 9, stepLabel: '9.1', title: 'HTTPS/TLS Teaching Model', status: 'simplified', xp: 100,
        concept: 'TLS keeps HTTP payload readable only at client/server endpoints; intermediate hops see opaque records.',
        analogy: 'Putting a letter inside a locked briefcase before handing it to couriers.',
        task: 'Click Test HTTPS :443 and inspect Trace rows (endpoint DELIVERED vs mid-link TX_START).',
        hint: 'Open Advanced → Trace tab after clicking Test HTTPS :443.',
        ui: UI_FULL, defaultSrcId: 'pc-user', defaultDstIp: '10.10.1.20',
        createStartTopology: () => firewallLabTopology(false), createExampleTopology: () => firewallLabTopology(false),
        verify: (topo, ev) => {
          const { probe } = quickPingCheck(topo, 'pc-user', '10.10.1.20');
          return probe?.success && ev.hasSentHttps
            ? { passed: true, headline: 'HTTPS path inspected!', detail: 'Teaching model verified (no real cipher).' }
            : { passed: false, headline: 'Run Test HTTPS :443 first', detail: 'Click Test HTTPS :443 in the Learn card.' };
        },
      },
      {
        id: 'l-9-2', chapterNumber: 9, stepLabel: '9.2', title: 'Block SSH :22, Allow HTTPS :443', status: 'playable', xp: 160,
        concept: 'Ordered ACL rules drop risky admin ports while leaving public web services reachable.',
        analogy: 'Venue security letting ticket holders through the front door while locking backstage.',
        task: 'Add a Firewall ACL denying TCP_MODEL port 22 to 10.10.1.20/32.',
        hint: 'Click Campus Firewall → ACL tab → Add rule: deny TCP_MODEL dst 10.10.1.20/32 port 22.',
        ui: UI_FULL, defaultSrcId: 'pc-user', defaultDstIp: '10.10.1.20',
        createStartTopology: () => firewallLabTopology(false), createExampleTopology: () => firewallLabTopology(true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const ssh = sim.sendTcpPortProbe('pc-user', '10.10.1.20', 22, 'SSH', 'ssh');
          const https = sim.sendHttpModelCheck('pc-user', '10.10.1.20');
          sim.advanceTo(2_500);
          const sp = sim.getProbes().find((p) => p.probeId === ssh);
          const hp = sim.getProbes().find((p) => p.probeId === https);
          return sp?.dropReason === 'ACL_DENY' && hp?.success
            ? { passed: true, headline: 'Zero-trust policy verified!', detail: 'SSH :22 denied, HTTPS :443 allowed.' }
            : { passed: false, headline: 'ACL incomplete', detail: `SSH: ${sp?.dropReason ?? 'ALLOWED'} · HTTPS: ${hp?.success ? 'OK' : 'blocked'}.` };
        },
      },
      {
        id: 'l-9-3', chapterNumber: 9, stepLabel: '9.3', title: 'ACL Order Trap (First-Match-Wins)', status: 'playable', xp: 160,
        concept: 'Firewalls read rules top-to-bottom and stop at the first match. A broad ALLOW placed above a specific DENY silently defeats your block.',
        analogy: 'A bouncer with "Let everyone in" written on line 1 never reads "Except VIP backstage" on line 2.',
        task: 'Remove the overly broad top ALLOW ANY rule on Campus Firewall so the DENY SSH :22 rule actually takes effect while HTTPS :443 stays open.',
        hint: 'Click Campus Firewall → ACL tab → delete the "Allow ALL" rule sitting above "Block SSH :22".',
        ui: UI_FULL, defaultSrcId: 'pc-user', defaultDstIp: '10.10.1.20',
        createStartTopology: () => {
          const t = firewallLabTopology(true);
          t.devices.find((d) => d.id === 'fw-main')!.aclRules!.unshift({
            id: 'broad-allow', label: 'Allow ALL (trap!)', action: 'allow',
            srcPrefix: '0.0.0.0', srcPrefixLength: 0, dstPrefix: '10.10.1.20', dstPrefixLength: 32, protocol: 'ANY', enabled: true,
          });
          return t;
        },
        createExampleTopology: () => firewallLabTopology(true),
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const ssh = sim.sendTcpPortProbe('pc-user', '10.10.1.20', 22, 'SSH', 'ssh');
          const https = sim.sendHttpModelCheck('pc-user', '10.10.1.20');
          sim.advanceTo(2_500);
          const sp = sim.getProbes().find((p) => p.probeId === ssh);
          const hp = sim.getProbes().find((p) => p.probeId === https);
          return sp?.dropReason === 'ACL_DENY' && hp?.success
            ? { passed: true, headline: 'Rule order fixed!', detail: 'First-match-wins now blocks SSH :22 and passes HTTPS :443.' }
            : { passed: false, headline: 'Broad rule still overriding DENY', detail: `SSH: ${sp?.dropReason ?? 'ALLOWED'}.`, suggestion: 'Remove or disable the top Allow ALL rule.' };
        },
      },
      {
        id: 'l-9-4', chapterNumber: 9, stepLabel: '9.4', title: 'Keep Web Alive While Blocking ICMP', status: 'playable', xp: 150,
        concept: 'Selective filtering can drop diagnostic ICMP pings while allowing production HTTPS :443 traffic cleanly.',
        analogy: 'Disabling doorbells after hours while keeping the side ticket window open.',
        task: 'Add an ACL rule denying ICMP to 10.10.1.20/32 while preserving HTTPS :443.',
        hint: 'Campus Firewall → ACL tab → deny ICMP dst 10.10.1.20/32.',
        ui: UI_FULL, defaultSrcId: 'pc-user', defaultDstIp: '10.10.1.20',
        createStartTopology: () => firewallLabTopology(false),
        createExampleTopology: () => {
          const t = firewallLabTopology(false);
          t.devices.find((d) => d.id === 'fw-main')!.aclRules = [{
            id: 'deny-icmp', label: 'Drop ICMP', action: 'deny',
            srcPrefix: '0.0.0.0', srcPrefixLength: 0, dstPrefix: '10.10.1.20', dstPrefixLength: 32, protocol: 'ICMP', enabled: true,
          }];
          return t;
        },
        verify: (topo) => {
          const sim = new NetworkSimulator(topo);
          const ping = sim.sendPing('pc-user', '10.10.1.20', 56, 'icmp');
          const https = sim.sendHttpModelCheck('pc-user', '10.10.1.20');
          sim.advanceTo(2_500);
          const pp = sim.getProbes().find((p) => p.probeId === ping);
          const hp = sim.getProbes().find((p) => p.probeId === https);
          return pp?.dropReason === 'ACL_DENY' && hp?.success
            ? { passed: true, headline: 'Selective ICMP block verified!', detail: 'Ping dropped with ACL_DENY, HTTPS :443 still green.' }
            : { passed: false, headline: 'Policy incomplete', detail: `ICMP: ${pp?.dropReason ?? 'ALLOWED'} · HTTPS: ${hp?.success ? 'OK' : 'blocked'}.` };
        },
      },
    ],
  },
  {
    number: 10,
    id: 'ch-10-mastery',
    levelTag: 'Mastery',
    title: 'Wireless & Internet Scale',
    whyHere: 'Bring mobile clients online cleanly and see how campuses link to the global Internet.',
    steps: [
      {
        id: 'l-10-1', chapterNumber: 10, stepLabel: '10.1', title: 'Wi-Fi AP Coverage (Drag!)', status: 'simplified', xp: 160,
        concept: 'Wireless links step down rate with distance and drop outside coverage range (simplified model).',
        analogy: 'Stepping closer to a Bluetooth speaker restores clear audio.',
        task: 'Drag Mobile Scanner left into the cyan AP ring so it connects with 0 OUT_OF_RANGE drops.',
        hint: 'Click and drag Mobile Scanner toward Courtyard Wi-Fi AP.',
        ui: UI_FULL, defaultSrcId: 'pc-scan', defaultDstIp: '10.10.1.10',
        createStartTopology: () => wifiLabTopology(false), createExampleTopology: () => wifiLabTopology(true),
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-scan', '10.10.1.10');
          return probe?.success
            ? { passed: true, headline: 'Connected inside AP ring!', detail: `RTT ${(probe.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: `Out of range (${probe?.dropReason ?? 'OUT_OF_RANGE'})`, detail: 'Drag Mobile Scanner closer to Courtyard Wi-Fi AP.' };
        },
      },
      {
        id: 'l-10-2', chapterNumber: 10, stepLabel: '10.2', title: 'NAT, Dual-ISP, OSPF & BGP (Roadmap)', status: 'coming-soon', xp: 0,
        concept: 'Enterprise campuses translate private IPs with NAT and fail over across dual ISPs using OSPF/BGP.',
        analogy: 'A company receptionist routing all outbound mail through two backup post offices.',
        task: 'Roadmap capstone — try the 8 full Campus Missions or build anything in Sandbox!',
        hint: 'Press Check Step to complete the guided track.',
        ui: UI_FULL,
        createStartTopology: () => wifiLabTopology(true), createExampleTopology: () => wifiLabTopology(true),
        verify: () => ({ passed: true, headline: 'Course track complete!', detail: 'Explore Mission Mode and open Sandbox next.' }),
      },
      {
        id: 'l-10-3', chapterNumber: 10, stepLabel: '10.3', title: 'Expand Wi-Fi AP Radius', status: 'simplified', xp: 140,
        concept: 'Instead of moving stationary devices, network engineers also tune AP placement and coverage radius to eliminate dead zones.',
        analogy: 'Raising a lamp higher so it lights the far corner of the room.',
        task: 'Keep Mobile Scanner at x=12.8 and raise Courtyard Wi-Fi AP radius until connectivity passes with 0 OUT_OF_RANGE drops.',
        hint: 'Click Courtyard Wi-Fi AP → raise Wi-Fi Radius slider above 13.',
        ui: UI_FULL, defaultSrcId: 'pc-scan', defaultDstIp: '10.10.1.10',
        createStartTopology: () => wifiLabTopology(false),
        createExampleTopology: () => {
          const t = wifiLabTopology(false);
          t.devices.find((d) => d.id === 'ap-1')!.wifiRadius = 15;
          return t;
        },
        verify: (topo) => {
          const { probe } = quickPingCheck(topo, 'pc-scan', '10.10.1.10');
          return probe?.success
            ? { passed: true, headline: 'Dead zone covered!', detail: `Scanner reachable at ${(probe.rttMs ?? 0).toFixed(1)} ms.` }
            : { passed: false, headline: 'Still out of range', detail: 'Increase AP radius or move scanner closer.' };
        },
      },
      {
        id: 'l-10-4', chapterNumber: 10, stepLabel: '10.4', title: 'ISP Peering & Autonomous Systems', status: 'coming-soon', xp: 0,
        concept: 'The global Internet is tens of thousands of Autonomous Systems (ASes) peering via BGP-4 to exchange reachability prefixes and failover paths.',
        analogy: 'International airlines sharing flight routes across partner airports when one runway closes.',
        task: 'Read the full BGP/OSPF/NAT architecture guide in Learn More, then press Check Step.',
        hint: 'Open Learn More for the end-to-end packet journey.',
        ui: UI_FULL,
        createStartTopology: () => wifiLabTopology(true), createExampleTopology: () => wifiLabTopology(true),
        verify: () => ({ passed: true, headline: 'All 10 chapters explored!', detail: 'Try Challenge Sandbox to test mastery across combined layers.' }),
      },
    ],
  },
];

export const ALL_LEARN_STEPS: LearnStep[] = LEARN_CHAPTERS.flatMap((c) => c.steps);

export function getStartingLessonForLevel(level: StartingLevel): { chapterIdx: number; stepIdx: number } {
  if (level === 1) return { chapterIdx: 0, stepIdx: 0 }; // Ch 1.1
  if (level === 2) return { chapterIdx: 3, stepIdx: 0 }; // Ch 4.1
  return { chapterIdx: 0, stepIdx: 0 };
}
