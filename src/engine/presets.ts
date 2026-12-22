import { generateMac } from './ip.ts';
import {
  CAMPUS_DEFENSE_STAGES,
  CAMPUS_LOCKDOWN_STAGES,
  DNS_DHCP_STAGES,
  DORM_OUTAGE_STAGES,
  HUB_LOOP_STAGES,
  LECTURE_WIFI_STAGES,
  LIBRARY_MESH_STAGES,
  MISSION_STAGES,
  MissionStage,
} from './mission.ts';
import { DeviceNode, Link, Topology } from './model.ts';
import { createDefaultPorts } from './simulator.ts';

export type MissionId =
  | 'festival-rescue'
  | 'dns-dhcp-lab'
  | 'hub-loop-storm'
  | 'campus-defense'
  | 'library-mesh'
  | 'dorm-outage'
  | 'lecture-wifi'
  | 'campus-lockdown';

export type MISSION_ID = MissionId;

export interface MissionDefinition {
  id: MissionId;
  title: string;
  subtitle: string;
  difficulty: 'Starter' | 'Intermediate' | 'Challenge';
  icon: string;
  stages: MissionStage[];
  createStartTopology: () => Topology;
  createExampleTopology: () => Topology;
}

// ---------------------------------------------------------------------------
// Mission 1: Festival Ticket Desk Rescue (Grander ~46x26 campus layout)
// ---------------------------------------------------------------------------

function buildCampusDevices(): DeviceNode[] {
  return [
    {
      id: 'pc-desk',
      name: 'Ticket Desk',
      type: 'pc',
      zone: 'quad',
      position: { x: -16.5, y: 0, z: 7.2 },
      removable: false,
      description: 'Festival ticket check-in laptop on the Quad subnet (10.10.1.0/24).',
      ports: [
        {
          id: 'eth0',
          name: 'eth0',
          label: 'NIC 0',
          kind: 'ethernet',
          mac: generateMac(1),
          localOffset: { x: 0, y: 0.45, z: 0 },
        },
      ],
      interfaces: [
        {
          portId: 'eth0',
          ip: '10.10.1.10',
          prefixLength: 24,
          defaultGateway: '10.10.1.1',
        },
      ],
    },
    {
      id: 'pc-kiosk',
      name: 'Quad Kiosk',
      type: 'pc',
      zone: 'quad',
      position: { x: -11.2, y: 0, z: 7.8 },
      removable: true,
      description: 'Bystander info kiosk sharing the Quad Hub — watch it overhear unicast frames!',
      ports: [
        {
          id: 'eth0',
          name: 'eth0',
          label: 'NIC 0',
          kind: 'ethernet',
          mac: generateMac(2),
          localOffset: { x: 0, y: 0.45, z: 0 },
        },
      ],
      interfaces: [
        {
          portId: 'eth0',
          ip: '10.10.1.30',
          prefixLength: 24,
          defaultGateway: '10.10.1.1',
        },
      ],
    },
    {
      id: 'hub-quad',
      name: 'Quad Hub',
      type: 'hub',
      zone: 'quad',
      position: { x: -13.8, y: 0, z: 4.1 },
      removable: true,
      description: 'Legacy L1 Hub (repeater). No MAC table: repeats every frame out every other port.',
      ports: createDefaultPorts('hub', 10),
      interfaces: [],
    },
    {
      id: 'pc-lib',
      name: 'Library PC',
      type: 'pc',
      zone: 'library',
      position: { x: -16.8, y: 0, z: -6.8 },
      removable: true,
      description: 'Reference desk workstation on the Library Switch (10.10.1.0/24).',
      ports: [
        {
          id: 'eth0',
          name: 'eth0',
          label: 'NIC 0',
          kind: 'ethernet',
          mac: generateMac(3),
          localOffset: { x: 0, y: 0.45, z: 0 },
        },
      ],
      interfaces: [
        {
          portId: 'eth0',
          ip: '10.10.1.20',
          prefixLength: 24,
          defaultGateway: '10.10.1.1',
        },
      ],
    },
    {
      id: 'sw-lib',
      name: 'Library Switch',
      type: 'switch',
      zone: 'library',
      position: { x: -11.4, y: 0, z: -4.4 },
      removable: false,
      description: 'L2 Switch serving the Library & Quad. Learns MAC addresses and unicasts known targets.',
      ports: createDefaultPorts('switch', 30),
      interfaces: [],
    },
    {
      id: 'rtr-core',
      name: 'Core Router',
      type: 'router',
      zone: 'core',
      position: { x: 0, y: 0, z: 0 },
      removable: false,
      description: 'Campus L3 Router bridging Library/Quad (10.10.1.0/24) and Eng Lab/Servers (10.20.1.0/24).',
      ports: createDefaultPorts('router', 50),
      interfaces: [
        { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
      ],
    },
    {
      id: 'sw-eng',
      name: 'Eng Lab Switch',
      type: 'switch',
      zone: 'englab',
      position: { x: 11.4, y: 0, z: -0.8 },
      removable: false,
      description: 'L2 Switch connecting Engineering Lab clients and the Festival Ticket Server.',
      ports: createDefaultPorts('switch', 70),
      interfaces: [],
    },
    {
      id: 'pc-eng',
      name: 'Stream Laptop',
      type: 'pc',
      zone: 'englab',
      position: { x: 16.0, y: 0, z: 6.2 },
      removable: true,
      description: 'Media club laptop broadcasting competing UDP Festival Livestream traffic.',
      ports: [
        {
          id: 'eth0',
          name: 'eth0',
          label: 'NIC 0',
          kind: 'ethernet',
          mac: generateMac(4),
          localOffset: { x: 0, y: 0.45, z: 0 },
        },
      ],
      interfaces: [
        {
          portId: 'eth0',
          ip: '10.20.1.20',
          prefixLength: 24,
          defaultGateway: '10.20.1.1',
        },
      ],
    },
    {
      id: 'srv-ticket',
      name: 'Ticket Server',
      type: 'server',
      zone: 'englab',
      position: { x: 16.6, y: 0, z: -5.6 },
      removable: false,
      description: 'Festival ticket verification server (10.20.1.10/24) in the Server Annex.',
      ports: [
        {
          id: 'eth0',
          name: 'eth0',
          label: 'NIC 0',
          kind: 'ethernet',
          mac: generateMac(5),
          localOffset: { x: 0, y: 0.8, z: 0 },
        },
        {
          id: 'eth1',
          name: 'eth1',
          label: 'NIC 1',
          kind: 'ethernet',
          mac: generateMac(6),
          localOffset: { x: 0.35, y: 0.8, z: 0 },
        },
      ],
      interfaces: [
        {
          portId: 'eth0',
          ip: '10.20.1.10',
          prefixLength: 24,
          defaultGateway: '10.20.1.1',
        },
      ],
    },
  ];
}

function buildBaseLinks(): Link[] {
  return [
    {
      id: 'link-desk-hub',
      label: 'Ticket Desk ↔ Quad Hub',
      a: { deviceId: 'pc-desk', portId: 'eth0' },
      b: { deviceId: 'hub-quad', portId: 'p1' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'link-kiosk-hub',
      label: 'Quad Kiosk ↔ Quad Hub',
      a: { deviceId: 'pc-kiosk', portId: 'eth0' },
      b: { deviceId: 'hub-quad', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'link-hub-lib',
      label: 'Quad Hub ↔ Library Switch',
      a: { deviceId: 'hub-quad', portId: 'p3' },
      b: { deviceId: 'sw-lib', portId: 'p1' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 2.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'link-libpc-libsw',
      label: 'Library PC ↔ Library Switch',
      a: { deviceId: 'pc-lib', portId: 'eth0' },
      b: { deviceId: 'sw-lib', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'link-core-eng',
      label: 'Core Router ↔ Eng Lab Switch',
      a: { deviceId: 'rtr-core', portId: 'eth1' },
      b: { deviceId: 'sw-eng', portId: 'p1' },
      bandwidthBps: 1_000_000,
      propagationDelayMs: 4,
      queueCapacityPackets: 6,
      up: true,
      cableKind: 'fiber',
      notes: 'Legacy 1 Mbps temporary trunk — prone to congestion drops under competing load.',
    },
    {
      id: 'link-engpc-engsw',
      label: 'Stream Laptop ↔ Eng Lab Switch',
      a: { deviceId: 'pc-eng', portId: 'eth0' },
      b: { deviceId: 'sw-eng', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'link-srv-engsw',
      label: 'Ticket Server ↔ Eng Lab Switch',
      a: { deviceId: 'srv-ticket', portId: 'eth0' },
      b: { deviceId: 'sw-eng', portId: 'p3' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 12,
      up: true,
      cableKind: 'copper',
    },
  ];
}

export function createFestivalMissionTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'Festival Ticket Desk Rescue',
    description:
      'Connect the Library Switch to the Core Router, inspect ARP/ICMP/TLS-model hops, fix the 1 Mbps bottleneck, and recover from a trunk cut.',
    devices: buildCampusDevices(),
    links: buildBaseLinks(),
  };
}

function createFestivalWorkingExampleTopology(): Topology {
  const links = buildBaseLinks();
  links.push({
    id: 'link-lib-core',
    label: 'Library Switch ↔ Core Router',
    a: { deviceId: 'sw-lib', portId: 'p3' },
    b: { deviceId: 'rtr-core', portId: 'eth0' },
    bandwidthBps: 100_000_000,
    propagationDelayMs: 3.5,
    queueCapacityPackets: 16,
    up: true,
    cableKind: 'fiber',
  });
  const coreEng = links.find((l) => l.id === 'link-core-eng');
  if (coreEng) {
    coreEng.bandwidthBps = 10_000_000;
    coreEng.queueCapacityPackets = 16;
    coreEng.notes = 'Upgraded 10 Mbps campus trunk.';
  }
  return {
    schemaVersion: 1,
    name: 'Festival Campus (Working Example)',
    description:
      'Complete working configuration: Library wired to Core Router, 10 Mbps Core ↔ Eng Lab trunk, all links up.',
    devices: buildCampusDevices(),
    links,
  };
}

// ---------------------------------------------------------------------------
// Mission 2: DNS & DHCP Launch Lab
// ---------------------------------------------------------------------------

function buildDnsDhcpDevices(includeTicketRecord: boolean): DeviceNode[] {
  return [
    {
      id: 'pc-guest',
      name: 'Guest Laptop',
      type: 'pc',
      zone: 'quad',
      position: { x: -15.4, y: 0, z: 6.8 },
      removable: false,
      description: 'Blank laptop with no IPv4 yet — wire it to the LAN and request a DHCP lease!',
      ports: createDefaultPorts('pc', 201),
      interfaces: [],
    },
    {
      id: 'pc-lib',
      name: 'Library PC',
      type: 'pc',
      zone: 'library',
      position: { x: -16.8, y: 0, z: -1.8 },
      removable: true,
      description: 'Static reference workstation (10.10.1.20/24) on Library Switch.',
      ports: createDefaultPorts('pc', 202),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.20', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
    {
      id: 'dhcp-lib',
      name: 'DHCP Server',
      type: 'dhcp',
      zone: 'library',
      position: { x: -15.2, y: 0, z: -7.6 },
      removable: false,
      description: 'DHCP DORA server (10.10.1.50/24) leasing 10.10.1.100–150 with gateway 10.10.1.1 and DNS 10.20.1.53.',
      ports: createDefaultPorts('dhcp', 205),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.50', prefixLength: 24, defaultGateway: '10.10.1.1' }],
      dhcpPool: {
        startIp: '10.10.1.100',
        endIp: '10.10.1.150',
        prefixLength: 24,
        gateway: '10.10.1.1',
        dnsIp: '10.20.1.53',
      },
    },
    {
      id: 'sw-lib',
      name: 'Library Switch',
      type: 'switch',
      zone: 'library',
      position: { x: -10.8, y: 0, z: -2.0 },
      removable: false,
      description: 'L2 Switch serving the Library & Quad broadcast domain (10.10.1.0/24).',
      ports: createDefaultPorts('switch', 210),
      interfaces: [],
    },
    {
      id: 'rtr-core',
      name: 'Core Router',
      type: 'router',
      zone: 'core',
      position: { x: 0, y: 0, z: 0 },
      removable: false,
      description: 'Bridges 10.10.1.0/24 (Library/Quad) and 10.20.1.0/24 (Eng Lab/Data Center).',
      ports: createDefaultPorts('router', 220),
      interfaces: [
        { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
      ],
    },
    {
      id: 'sw-eng',
      name: 'Eng Lab Switch',
      type: 'switch',
      zone: 'englab',
      position: { x: 11.0, y: 0, z: -0.6 },
      removable: false,
      description: 'L2 Switch serving Ticket Server and the Campus DNS resolver.',
      ports: createDefaultPorts('switch', 230),
      interfaces: [],
    },
    {
      id: 'dns-core',
      name: 'DNS Server',
      type: 'dns',
      zone: 'englab',
      position: { x: 16.4, y: 0, z: 6.4 },
      removable: false,
      description: 'Campus DNS resolver (10.20.1.53/24) answering UDP:53 A-record queries.',
      ports: createDefaultPorts('dns', 240),
      interfaces: [{ portId: 'eth0', ip: '10.20.1.53', prefixLength: 24, defaultGateway: '10.20.1.1' }],
      dnsRecords: includeTicketRecord
        ? [
            { hostname: 'status.festival.edu', ip: '10.20.1.10' },
            { hostname: 'tickets.festival.edu', ip: '10.20.1.10' },
          ]
        : [{ hostname: 'status.festival.edu', ip: '10.20.1.10' }],
    },
    {
      id: 'srv-ticket',
      name: 'Ticket Server',
      type: 'server',
      zone: 'englab',
      position: { x: 16.8, y: 0, z: -5.8 },
      removable: false,
      description: 'Festival ticket verification server (10.20.1.10/24).',
      ports: createDefaultPorts('server', 250),
      interfaces: [{ portId: 'eth0', ip: '10.20.1.10', prefixLength: 24, defaultGateway: '10.20.1.1' }],
    },
  ];
}

function buildDnsDhcpLinks(wireGuest: boolean): Link[] {
  const links: Link[] = [
    {
      id: 'dd-dhcp-sw',
      label: 'DHCP Server ↔ Library Switch',
      a: { deviceId: 'dhcp-lib', portId: 'eth0' },
      b: { deviceId: 'sw-lib', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'dd-libpc-sw',
      label: 'Library PC ↔ Library Switch',
      a: { deviceId: 'pc-lib', portId: 'eth0' },
      b: { deviceId: 'sw-lib', portId: 'p3' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'dd-lib-core',
      label: 'Library Switch ↔ Core Router',
      a: { deviceId: 'sw-lib', portId: 'p4' },
      b: { deviceId: 'rtr-core', portId: 'eth0' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 3,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'fiber',
    },
    {
      id: 'dd-core-eng',
      label: 'Core Router ↔ Eng Lab Switch',
      a: { deviceId: 'rtr-core', portId: 'eth1' },
      b: { deviceId: 'sw-eng', portId: 'p1' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 3,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'fiber',
    },
    {
      id: 'dd-dns-eng',
      label: 'DNS Server ↔ Eng Lab Switch',
      a: { deviceId: 'dns-core', portId: 'eth0' },
      b: { deviceId: 'sw-eng', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'dd-srv-eng',
      label: 'Ticket Server ↔ Eng Lab Switch',
      a: { deviceId: 'srv-ticket', portId: 'eth0' },
      b: { deviceId: 'sw-eng', portId: 'p3' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
  ];
  if (wireGuest) {
    links.unshift({
      id: 'dd-guest-sw',
      label: 'Guest Laptop ↔ Library Switch',
      a: { deviceId: 'pc-guest', portId: 'eth0' },
      b: { deviceId: 'sw-lib', portId: 'p1' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    });
  }
  return links;
}

function createDnsDhcpStartTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'DNS & DHCP Launch Lab',
    description:
      'Wire the blank Guest Laptop to get an automatic IP via DHCP DORA, then add tickets.festival.edu → 10.20.1.10 on the DNS Server.',
    devices: buildDnsDhcpDevices(false),
    links: buildDnsDhcpLinks(false),
  };
}

function createDnsDhcpExampleTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'DNS & DHCP Launch Lab (Working Example)',
    description:
      'Guest Laptop wired to Library Switch (ready for DHCP lease) and DNS Server configured with tickets.festival.edu → 10.20.1.10.',
    devices: buildDnsDhcpDevices(true),
    links: buildDnsDhcpLinks(true),
  };
}

// ---------------------------------------------------------------------------
// Mission 3: Hub Flood & Loop Storm
// ---------------------------------------------------------------------------

function buildHubLoopStartDevices(): DeviceNode[] {
  return [
    {
      id: 'pc-desk',
      name: 'Ticket Desk',
      type: 'pc',
      zone: 'quad',
      position: { x: -17.2, y: 0, z: 7.2 },
      removable: false,
      description: 'Check-in PC on 10.10.1.0/24 sending pings toward Ticket Server.',
      ports: createDefaultPorts('pc', 301),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
    {
      id: 'pc-kiosk',
      name: 'Quad Kiosk',
      type: 'pc',
      zone: 'quad',
      position: { x: -11.4, y: 0, z: 8.2 },
      removable: false,
      description: 'Bystander kiosk (10.10.1.30/24) overhearing flooded hub frames.',
      ports: createDefaultPorts('pc', 302),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.30', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
    {
      id: 'pc-stage',
      name: 'Stage Monitor',
      type: 'pc',
      zone: 'quad',
      position: { x: -18.4, y: 0, z: -1.4 },
      removable: false,
      description: 'Backstage monitor (10.10.1.40/24) flooded by West Hub B.',
      ports: createDefaultPorts('pc', 303),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.40', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
    {
      id: 'hub-quad',
      name: 'Quad Hub A',
      type: 'hub',
      zone: 'quad',
      position: { x: -14.0, y: 0, z: 4.0 },
      removable: true,
      description: 'Legacy L1 Hub causing bystander flooding AND part of the L2 cycle.',
      ports: createDefaultPorts('hub', 310),
      interfaces: [],
    },
    {
      id: 'hub-west',
      name: 'West Hub B',
      type: 'hub',
      zone: 'quad',
      position: { x: -14.0, y: 0, z: -1.6 },
      removable: true,
      description: 'Second legacy L1 Hub repeating frames toward Stage Monitor.',
      ports: createDefaultPorts('hub', 320),
      interfaces: [],
    },
    {
      id: 'sw-lib',
      name: 'Library Switch',
      type: 'switch',
      zone: 'library',
      position: { x: -9.8, y: 0, z: -5.2 },
      removable: false,
      description: 'L2 Switch participating in the redundant triangle loop.',
      ports: createDefaultPorts('switch', 330),
      interfaces: [],
    },
    {
      id: 'sw-north',
      name: 'North Switch',
      type: 'switch',
      zone: 'library',
      position: { x: -5.6, y: 0, z: -0.8 },
      removable: false,
      description: 'Core-facing switch with an extra cable back to Quad Hub A closing the loop!',
      ports: createDefaultPorts('switch', 340),
      interfaces: [],
    },
    {
      id: 'pc-lib',
      name: 'Library PC',
      type: 'pc',
      zone: 'library',
      position: { x: -14.4, y: 0, z: -8.2 },
      removable: true,
      description: 'Library workstation (10.10.1.20/24).',
      ports: createDefaultPorts('pc', 349),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.20', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
    {
      id: 'rtr-core',
      name: 'Core Router',
      type: 'router',
      zone: 'core',
      position: { x: 2.0, y: 0, z: 0 },
      removable: false,
      description: 'L3 Router bridging 10.10.1.0/24 and 10.20.1.0/24.',
      ports: createDefaultPorts('router', 350),
      interfaces: [
        { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
      ],
    },
    {
      id: 'sw-eng',
      name: 'Eng Lab Switch',
      type: 'switch',
      zone: 'englab',
      position: { x: 11.4, y: 0, z: -0.4 },
      removable: false,
      description: 'L2 Switch in the Engineering Lab.',
      ports: createDefaultPorts('switch', 360),
      interfaces: [],
    },
    {
      id: 'srv-ticket',
      name: 'Ticket Server',
      type: 'server',
      zone: 'englab',
      position: { x: 16.8, y: 0, z: -5.2 },
      removable: false,
      description: 'Ticket Server (10.20.1.10/24).',
      ports: createDefaultPorts('server', 370),
      interfaces: [{ portId: 'eth0', ip: '10.20.1.10', prefixLength: 24, defaultGateway: '10.20.1.1' }],
    },
  ];
}

function createHubLoopStartTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'Hub Flood & Loop Storm',
    description:
      'Break the redundant L2 loop hitting LOOP_GUARD, then swap/bypass both hubs onto L2 switches for clean unicast delivery.',
    devices: buildHubLoopStartDevices(),
    links: [
      {
        id: 'hl-desk-huba',
        label: 'Ticket Desk ↔ Quad Hub A',
        a: { deviceId: 'pc-desk', portId: 'eth0' },
        b: { deviceId: 'hub-quad', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-kiosk-huba',
        label: 'Quad Kiosk ↔ Quad Hub A',
        a: { deviceId: 'pc-kiosk', portId: 'eth0' },
        b: { deviceId: 'hub-quad', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-huba-hubb',
        label: 'Quad Hub A ↔ West Hub B',
        a: { deviceId: 'hub-quad', portId: 'p3' },
        b: { deviceId: 'hub-west', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-stage-hubb',
        label: 'Stage Monitor ↔ West Hub B',
        a: { deviceId: 'pc-stage', portId: 'eth0' },
        b: { deviceId: 'hub-west', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-hubb-swlib',
        label: 'West Hub B ↔ Library Switch',
        a: { deviceId: 'hub-west', portId: 'p3' },
        b: { deviceId: 'sw-lib', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-swlib-swnorth',
        label: 'Library Switch ↔ North Switch',
        a: { deviceId: 'sw-lib', portId: 'p2' },
        b: { deviceId: 'sw-north', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-loop-cable',
        label: 'North Switch ↔ Quad Hub A (LOOP!)',
        a: { deviceId: 'sw-north', portId: 'p2' },
        b: { deviceId: 'hub-quad', portId: 'p4' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
        notes: 'Closes an unprotected Layer-2 cycle causing broadcast storms and LOOP_GUARD drops.',
      },
      {
        id: 'hl-libpc-swlib',
        label: 'Library PC ↔ Library Switch',
        a: { deviceId: 'pc-lib', portId: 'eth0' },
        b: { deviceId: 'sw-lib', portId: 'p3' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-north-core',
        label: 'North Switch ↔ Core Router',
        a: { deviceId: 'sw-north', portId: 'p3' },
        b: { deviceId: 'rtr-core', portId: 'eth0' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'fiber',
      },
      {
        id: 'hl-core-eng',
        label: 'Core Router ↔ Eng Lab Switch',
        a: { deviceId: 'rtr-core', portId: 'eth1' },
        b: { deviceId: 'sw-eng', portId: 'p1' },
        bandwidthBps: 10_000_000,
        propagationDelayMs: 3,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'fiber',
      },
      {
        id: 'hl-srv-eng',
        label: 'Ticket Server ↔ Eng Lab Switch',
        a: { deviceId: 'srv-ticket', portId: 'eth0' },
        b: { deviceId: 'sw-eng', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
    ],
  };
}

function createHubLoopExampleTopology(): Topology {
  const devices = buildHubLoopStartDevices()
    .filter((d) => d.id !== 'hub-quad' && d.id !== 'hub-west')
    .concat([
      {
        id: 'sw-quad',
        name: 'Quad Switch',
        type: 'switch',
        zone: 'quad',
        position: { x: -14.0, y: 0, z: 2.2 },
        removable: true,
        description: 'Upgraded L2 Switch replacing both legacy hubs with MAC-learned unicast.',
        ports: createDefaultPorts('switch', 315),
        interfaces: [],
      },
    ]);
  return {
    schemaVersion: 1,
    name: 'Hub Flood & Loop Storm (Working Example)',
    description: 'Loop broken and both legacy hubs replaced by Quad Switch for clean loop-free unicast.',
    devices,
    links: [
      {
        id: 'hl-ex-desk',
        label: 'Ticket Desk ↔ Quad Switch',
        a: { deviceId: 'pc-desk', portId: 'eth0' },
        b: { deviceId: 'sw-quad', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-kiosk',
        label: 'Quad Kiosk ↔ Quad Switch',
        a: { deviceId: 'pc-kiosk', portId: 'eth0' },
        b: { deviceId: 'sw-quad', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-stage',
        label: 'Stage Monitor ↔ Quad Switch',
        a: { deviceId: 'pc-stage', portId: 'eth0' },
        b: { deviceId: 'sw-quad', portId: 'p3' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-quad-lib',
        label: 'Quad Switch ↔ Library Switch',
        a: { deviceId: 'sw-quad', portId: 'p4' },
        b: { deviceId: 'sw-lib', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-lib-north',
        label: 'Library Switch ↔ North Switch',
        a: { deviceId: 'sw-lib', portId: 'p2' },
        b: { deviceId: 'sw-north', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-libpc',
        label: 'Library PC ↔ Library Switch',
        a: { deviceId: 'pc-lib', portId: 'eth0' },
        b: { deviceId: 'sw-lib', portId: 'p3' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'hl-ex-north-core',
        label: 'North Switch ↔ Core Router',
        a: { deviceId: 'sw-north', portId: 'p3' },
        b: { deviceId: 'rtr-core', portId: 'eth0' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'fiber',
      },
      {
        id: 'hl-ex-core-eng',
        label: 'Core Router ↔ Eng Lab Switch',
        a: { deviceId: 'rtr-core', portId: 'eth1' },
        b: { deviceId: 'sw-eng', portId: 'p1' },
        bandwidthBps: 10_000_000,
        propagationDelayMs: 3,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'fiber',
      },
      {
        id: 'hl-ex-srv',
        label: 'Ticket Server ↔ Eng Lab Switch',
        a: { deviceId: 'srv-ticket', portId: 'eth0' },
        b: { deviceId: 'sw-eng', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 1.5,
        queueCapacityPackets: 16,
        up: true,
        cableKind: 'copper',
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Mission 4: Dorm Routing, Firewall & Wi-Fi (campus-defense)
// ---------------------------------------------------------------------------

function buildDefenseDevices(working: boolean): DeviceNode[] {
  return [
    {
      id: 'pc-dorm',
      name: 'Dorm Laptop',
      type: 'pc',
      zone: 'library',
      position: { x: -11.6, y: 0, z: -9.4 },
      removable: false,
      description: 'Resident laptop on the Dorms subnet (10.30.1.10/24, gateway 10.30.1.1).',
      ports: createDefaultPorts('pc', 401),
      interfaces: [{ portId: 'eth0', ip: '10.30.1.10', prefixLength: 24, defaultGateway: '10.30.1.1' }],
    },
    {
      id: 'rtr-dorm',
      name: 'Dorm Router',
      type: 'router',
      zone: 'core',
      position: { x: -3.2, y: 0, z: -8.8 },
      removable: false,
      description: 'Dorms gateway (10.30.1.1/24) forwarding upstream via transit link 10.40.1.2 → 10.40.1.1.',
      ports: createDefaultPorts('router', 410),
      interfaces: [
        { portId: 'eth0', ip: '10.30.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.40.1.2', prefixLength: 24 },
      ],
      staticRoutes: [
        {
          id: 'sr-dorm-default',
          prefix: '0.0.0.0',
          prefixLength: 0,
          nextHopIp: '10.40.1.1',
          egressPortId: 'eth1',
        },
      ],
    },
    {
      id: 'rtr-core',
      name: 'Core Router',
      type: 'router',
      zone: 'core',
      position: { x: 0.4, y: 0, z: -1.0 },
      removable: false,
      description: 'Central router linking Wi-Fi (10.10.1.1), Data Center (10.20.1.1), and Dorm transit (10.40.1.1).',
      ports: createDefaultPorts('router', 420),
      interfaces: [
        { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
        { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
        { portId: 'eth2', ip: '10.40.1.1', prefixLength: 24 },
      ],
      staticRoutes: working
        ? [
            {
              id: 'sr-core-dorms',
              prefix: '10.30.1.0',
              prefixLength: 24,
              nextHopIp: '10.40.1.2',
              egressPortId: 'eth2',
            },
          ]
        : [],
    },
    {
      id: 'fw-edge',
      name: 'Edge Firewall',
      type: 'firewall',
      zone: 'englab',
      position: { x: 6.4, y: 0, z: -0.8 },
      removable: false,
      description: 'Inline L3/L4 packet filter protecting Data Center services with ordered ACL rules.',
      ports: createDefaultPorts('firewall', 430),
      interfaces: [],
      aclRules: [
        {
          id: 'acl-ssh-dorms',
          label: 'Block Dorms SSH :22',
          action: 'deny',
          srcPrefix: '10.30.1.0',
          srcPrefixLength: 24,
          dstPrefix: '10.20.1.10',
          dstPrefixLength: 32,
          protocol: 'TCP_MODEL',
          dstPort: 22,
          enabled: working,
        },
      ],
    },
    {
      id: 'sw-eng',
      name: 'Data Center Switch',
      type: 'switch',
      zone: 'englab',
      position: { x: 12.2, y: 0, z: -0.8 },
      removable: false,
      description: 'Data Center L2 Switch behind the Edge Firewall.',
      ports: createDefaultPorts('switch', 440),
      interfaces: [],
    },
    {
      id: 'srv-ticket',
      name: 'Ticket Server',
      type: 'server',
      zone: 'englab',
      position: { x: 17.2, y: 0, z: -4.8 },
      removable: false,
      description: 'Protected Ticket Server (10.20.1.10/24). Block SSH :22 while keeping HTTPS :443 open!',
      ports: createDefaultPorts('server', 450),
      interfaces: [{ portId: 'eth0', ip: '10.20.1.10', prefixLength: 24, defaultGateway: '10.20.1.1' }],
    },
    {
      id: 'ap-quad',
      name: 'Courtyard Wi-Fi AP',
      type: 'ap',
      zone: 'quad',
      position: { x: -1.8, y: 0, z: 7.4 },
      removable: false,
      description: 'Simplified L2 wireless bridge (eth0 ↔ wlan0) with 9.0-unit coverage radius.',
      wifiRadius: 9.0,
      ports: createDefaultPorts('ap', 460),
      interfaces: [],
    },
    {
      id: 'pc-scan',
      name: 'Mobile Scanner',
      type: 'pc',
      zone: 'quad',
      position: working ? { x: -5.8, y: 0, z: 8.2 } : { x: -15.4, y: 0, z: 8.6 },
      removable: false,
      description: working
        ? 'Handheld ticket scanner (10.10.1.40/24) inside Courtyard Wi-Fi AP coverage!'
        : 'Handheld ticket scanner (10.10.1.40/24) standing outside the 9.0-unit Wi-Fi ring (OUT_OF_RANGE)!',
      ports: createDefaultPorts('pc', 470),
      interfaces: [{ portId: 'eth0', ip: '10.10.1.40', prefixLength: 24, defaultGateway: '10.10.1.1' }],
    },
  ];
}

function buildDefenseLinks(): Link[] {
  return [
    {
      id: 'df-dorm-rtr',
      label: 'Dorm Laptop ↔ Dorm Router',
      a: { deviceId: 'pc-dorm', portId: 'eth0' },
      b: { deviceId: 'rtr-dorm', portId: 'eth0' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'df-transit',
      label: 'Dorm Router ↔ Core Router',
      a: { deviceId: 'rtr-dorm', portId: 'eth1' },
      b: { deviceId: 'rtr-core', portId: 'eth2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 2.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'fiber',
    },
    {
      id: 'df-core-fw',
      label: 'Core Router ↔ Edge Firewall',
      a: { deviceId: 'rtr-core', portId: 'eth1' },
      b: { deviceId: 'fw-edge', portId: 'eth0' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 2,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'fiber',
    },
    {
      id: 'df-fw-eng',
      label: 'Edge Firewall ↔ Data Center Switch',
      a: { deviceId: 'fw-edge', portId: 'eth1' },
      b: { deviceId: 'sw-eng', portId: 'p1' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 2,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'fiber',
    },
    {
      id: 'df-srv-eng',
      label: 'Ticket Server ↔ Data Center Switch',
      a: { deviceId: 'srv-ticket', portId: 'eth0' },
      b: { deviceId: 'sw-eng', portId: 'p2' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 1.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'df-core-ap',
      label: 'Core Router ↔ Courtyard Wi-Fi AP',
      a: { deviceId: 'rtr-core', portId: 'eth0' },
      b: { deviceId: 'ap-quad', portId: 'eth0' },
      bandwidthBps: 100_000_000,
      propagationDelayMs: 2,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
    {
      id: 'df-ap-scan',
      label: 'Courtyard Wi-Fi AP ↔ Mobile Scanner',
      a: { deviceId: 'ap-quad', portId: 'wlan0' },
      b: { deviceId: 'pc-scan', portId: 'eth0' },
      bandwidthBps: 54_000_000,
      propagationDelayMs: 2.5,
      queueCapacityPackets: 16,
      up: true,
      cableKind: 'copper',
    },
  ];
}

function createDefenseStartTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'Dorm Routing, Firewall & Wi-Fi',
    description:
      'Add the missing Dorms static route, enforce a Firewall ACL blocking SSH :22 (while allowing HTTPS :443), and bring Mobile Scanner inside Wi-Fi AP range.',
    devices: buildDefenseDevices(false),
    links: buildDefenseLinks(),
  };
}

function createDefenseExampleTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'Dorm Routing, Firewall & Wi-Fi (Working Example)',
    description:
      'Static route 10.30.1.0/24 configured, SSH :22 ACL enabled, and Mobile Scanner inside AP range.',
    devices: buildDefenseDevices(true),
    links: buildDefenseLinks(),
  };
}

// ---------------------------------------------------------------------------
// Campaign registry & exported helpers
// ---------------------------------------------------------------------------

export const CAMPAIGN_MISSIONS: MissionDefinition[] = [
  {
    id: 'festival-rescue',
    title: 'Festival Ticket Desk Rescue',
    subtitle: 'Subnet uplinks, hop inspection, 1 Mbps bottleneck, and trunk cut recovery.',
    difficulty: 'Starter',
    icon: '🎪',
    stages: MISSION_STAGES,
    createStartTopology: createFestivalMissionTopology,
    createExampleTopology: createFestivalWorkingExampleTopology,
  },
  {
    id: 'dns-dhcp-lab',
    title: 'DNS & DHCP Launch Lab',
    subtitle: 'Auto-lease an IPv4 address via DORA and resolve tickets.festival.edu.',
    difficulty: 'Intermediate',
    icon: '🧭',
    stages: DNS_DHCP_STAGES,
    createStartTopology: createDnsDhcpStartTopology,
    createExampleTopology: createDnsDhcpExampleTopology,
  },
  {
    id: 'hub-loop-storm',
    title: 'Hub Flood & Loop Storm',
    subtitle: 'Break an L2 broadcast loop and replace hubs with unicast switching.',
    difficulty: 'Intermediate',
    icon: '🌀',
    stages: HUB_LOOP_STAGES,
    createStartTopology: createHubLoopStartTopology,
    createExampleTopology: createHubLoopExampleTopology,
  },
  {
    id: 'campus-defense',
    title: 'Dorm Routing, Firewall & Wi-Fi',
    subtitle: 'Static routes, SSH :22 vs HTTPS :443 ACLs, and Wi-Fi AP coverage.',
    difficulty: 'Challenge',
    icon: '🛡️',
    stages: CAMPUS_DEFENSE_STAGES,
    createStartTopology: createDefenseStartTopology,
    createExampleTopology: createDefenseExampleTopology,
  },
  {
    id: 'library-mesh',
    title: 'Library Reading Room',
    subtitle: 'Fix a wrong subnet IP and swap a leaking Hub for a Switch.',
    difficulty: 'Starter',
    icon: '📚',
    stages: LIBRARY_MESH_STAGES,
    createStartTopology: () => buildLibraryMesh(false),
    createExampleTopology: () => buildLibraryMesh(true),
  },
  {
    id: 'dorm-outage',
    title: 'Dormitory Blackout',
    subtitle: 'Repair a cut fiber trunk and restore two-way static routes.',
    difficulty: 'Intermediate',
    icon: '🏠',
    stages: DORM_OUTAGE_STAGES,
    createStartTopology: () => buildDormOutage(false),
    createExampleTopology: () => buildDormOutage(true),
  },
  {
    id: 'lecture-wifi',
    title: 'Lecture Hall Wi-Fi Rush',
    subtitle: 'Pull two wireless laptops in range and widen the 1 Mbps AP uplink.',
    difficulty: 'Intermediate',
    icon: '📶',
    stages: LECTURE_WIFI_STAGES,
    createStartTopology: () => buildLectureWifi(false),
    createExampleTopology: () => buildLectureWifi(true),
  },
  {
    id: 'campus-lockdown',
    title: 'Zero-Trust Campus Lockdown',
    subtitle: 'Block exposed SSH :22 while keeping HTTPS :443 and DNS live.',
    difficulty: 'Challenge',
    icon: '🔒',
    stages: CAMPUS_LOCKDOWN_STAGES,
    createStartTopology: () => buildCampusLockdown(false),
    createExampleTopology: () => buildCampusLockdown(true),
  },
];

// ---------- Missions 5–8 Topologies ----------

function buildLibraryMesh(solved: boolean): Topology {
  const center: DeviceNode = {
    id: solved ? 'sw-lib-room' : 'hub-lib-room',
    name: solved ? 'Reading Switch' : 'Reading Room Hub',
    type: solved ? 'switch' : 'hub',
    zone: 'library',
    position: { x: 0, y: 0, z: 0 },
    removable: true,
    description: solved ? 'MAC-learning L2 switch.' : 'Legacy hub repeating print traffic to Quiet Kiosk.',
    ports: createDefaultPorts(solved ? 'switch' : 'hub', solved ? 710 : 700),
    interfaces: [],
  };
  const desk: DeviceNode = {
    id: 'pc-lib-bad', name: 'Student Desk', type: 'pc', zone: 'library', position: { x: -8.0, y: 0, z: 3.2 }, removable: true,
    description: 'Set IP to 10.10.1.25/24 to join the Printer subnet.',
    ports: createDefaultPorts('pc', 720),
    interfaces: [{ portId: 'eth0', ip: solved ? '10.10.1.25' : '10.10.2.25', prefixLength: 24 }],
  };
  const kiosk: DeviceNode = {
    id: 'pc-kiosk-lib', name: 'Quiet Kiosk', type: 'pc', zone: 'library', position: { x: 0, y: 0, z: -5.6 }, removable: true,
    description: 'Bystander kiosk — must not receive private desk traffic.',
    ports: createDefaultPorts('pc', 730),
    interfaces: [{ portId: 'eth0', ip: '10.10.1.30', prefixLength: 24 }],
  };
  const srv: DeviceNode = {
    id: 'srv-print', name: 'Printer Server', type: 'server', zone: 'library', position: { x: 8.0, y: 0, z: 3.2 }, removable: false,
    description: 'Reading room print server (10.10.1.10/24).',
    ports: createDefaultPorts('server', 740),
    interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24 }],
  };
  return {
    schemaVersion: 1, name: solved ? 'Library Reading Room (Solved)' : 'Library Reading Room', description: 'Fix subnet mismatch and replace hub.',
    devices: [desk, kiosk, srv, center],
    links: [
      { id: 'lm-1', label: 'Desk ↔ Center', a: { deviceId: 'pc-lib-bad', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lm-2', label: 'Kiosk ↔ Center', a: { deviceId: 'pc-kiosk-lib', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lm-3', label: 'Printer ↔ Center', a: { deviceId: 'srv-print', portId: 'eth0' }, b: { deviceId: center.id, portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function buildDormOutage(solved: boolean): Topology {
  const pcDorm: DeviceNode = { id: 'pc-dorm-out', name: 'Dorm PC', type: 'pc', zone: 'library', position: { x: -12.0, y: 0, z: 0 }, removable: false, description: 'Dorm host (10.30.1.10/24).', ports: createDefaultPorts('pc', 750), interfaces: [{ portId: 'eth0', ip: '10.30.1.10', prefixLength: 24, defaultGateway: '10.30.1.1' }] };
  const rDorm: DeviceNode = {
    id: 'rtr-dorm', name: 'Dorm Router', type: 'router', zone: 'quad', position: { x: -4.8, y: 0, z: 0 }, removable: false,
    description: 'Dorm gateway (10.30.1.1 / 10.99.1.2).',
    ports: createDefaultPorts('router', 760),
    interfaces: [{ portId: 'eth0', ip: '10.30.1.1', prefixLength: 24 }, { portId: 'eth1', ip: '10.99.1.2', prefixLength: 24 }],
    staticRoutes: solved ? [{ id: 'do-r1', prefix: '10.20.1.0', prefixLength: 24, nextHopIp: '10.99.1.1', egressPortId: 'eth1' }] : [],
  };
  const rCore: DeviceNode = {
    id: 'rtr-core', name: 'Core Router', type: 'router', zone: 'core', position: { x: 4.0, y: 0, z: 0 }, removable: false,
    description: 'Campus core (10.99.1.1 / 10.20.1.1).',
    ports: createDefaultPorts('router', 770),
    interfaces: [{ portId: 'eth0', ip: '10.99.1.1', prefixLength: 24 }, { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 }],
    staticRoutes: solved ? [{ id: 'do-r2', prefix: '10.30.1.0', prefixLength: 24, nextHopIp: '10.99.1.2', egressPortId: 'eth0' }] : [],
  };
  const srv: DeviceNode = { id: 'srv-do', name: 'Ticket Server', type: 'server', zone: 'englab', position: { x: 12.0, y: 0, z: 0 }, removable: false, description: 'Ticket server (10.20.1.10/24).', ports: createDefaultPorts('server', 780), interfaces: [{ portId: 'eth0', ip: '10.20.1.10', prefixLength: 24, defaultGateway: '10.20.1.1' }] };
  return {
    schemaVersion: 1, name: solved ? 'Dormitory Blackout (Solved)' : 'Dormitory Blackout', description: 'Repair fiber cut and restore two-way static routes.',
    devices: [pcDorm, rDorm, rCore, srv],
    links: [
      { id: 'do-1', label: 'Dorm PC ↔ Dorm Router', a: { deviceId: 'pc-dorm-out', portId: 'eth0' }, b: { deviceId: 'rtr-dorm', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'do-2', label: 'Dorm Router ↔ Core Router', a: { deviceId: 'rtr-dorm', portId: 'eth1' }, b: { deviceId: 'rtr-core', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 3, queueCapacityPackets: 12, up: solved, cableKind: 'fiber' },
      { id: 'do-3', label: 'Core Router ↔ Ticket Server', a: { deviceId: 'rtr-core', portId: 'eth1' }, b: { deviceId: 'srv-do', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function buildLectureWifi(solved: boolean): Topology {
  const srv: DeviceNode = { id: 'srv-lec', name: 'Stream Server', type: 'server', zone: 'englab', position: { x: -12.0, y: 0, z: 0 }, removable: false, description: 'Lecture video server (10.10.1.10/24).', ports: createDefaultPorts('server', 790), interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24 }] };
  const sw: DeviceNode = { id: 'sw-lec', name: 'Lecture Switch', type: 'switch', zone: 'core', position: { x: -4.8, y: 0, z: 0 }, removable: false, description: 'Aggregates Front & Back Lecture APs onto one uplink.', ports: createDefaultPorts('switch', 795), interfaces: [] };
  const ap1: DeviceNode = { id: 'ap-front', name: 'Front AP', type: 'ap', zone: 'core', position: { x: 2.0, y: 0, z: -4.2 }, removable: false, wifiRadius: 8.5, description: 'Front-row Wi-Fi AP.', ports: createDefaultPorts('ap', 800), interfaces: [] };
  const ap2: DeviceNode = { id: 'ap-back', name: 'Back AP', type: 'ap', zone: 'core', position: { x: 2.0, y: 0, z: 4.2 }, removable: false, wifiRadius: 8.5, description: 'Back-row Wi-Fi AP.', ports: createDefaultPorts('ap', 805), interfaces: [] };
  const l1: DeviceNode = { id: 'pc-lec-1', name: 'Front Laptop', type: 'pc', zone: 'quad', position: { x: solved ? 6.4 : 13.6, y: 0, z: -4.2 }, removable: true, description: 'Drag inside Front AP cyan ring.', ports: createDefaultPorts('pc', 810), interfaces: [{ portId: 'eth0', ip: '10.10.1.21', prefixLength: 24 }] };
  const l2: DeviceNode = { id: 'pc-lec-2', name: 'Back Laptop', type: 'pc', zone: 'quad', position: { x: solved ? 6.4 : 13.6, y: 0, z: 4.2 }, removable: true, description: 'Drag inside Back AP cyan ring.', ports: createDefaultPorts('pc', 820), interfaces: [{ portId: 'eth0', ip: '10.10.1.22', prefixLength: 24 }] };
  return {
    schemaVersion: 1, name: solved ? 'Lecture Hall Wi-Fi (Solved)' : 'Lecture Hall Wi-Fi Rush', description: 'Pull wireless laptops into AP range and widen uplink.',
    devices: [srv, sw, ap1, ap2, l1, l2],
    links: [
      { id: 'lw-up', label: 'Lecture Switch ↔ Stream Server', a: { deviceId: 'sw-lec', portId: 'p1' }, b: { deviceId: 'srv-lec', portId: 'eth0' }, bandwidthBps: solved ? 10_000_000 : 1_000_000, propagationDelayMs: 3, queueCapacityPackets: 8, up: true, cableKind: 'fiber' },
      { id: 'lw-a1', label: 'Switch ↔ Front AP', a: { deviceId: 'sw-lec', portId: 'p2' }, b: { deviceId: 'ap-front', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 1.5, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lw-a2', label: 'Switch ↔ Back AP', a: { deviceId: 'sw-lec', portId: 'p3' }, b: { deviceId: 'ap-back', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 1.5, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lw-1', label: 'Front AP ↔ Front Laptop (Wi-Fi)', a: { deviceId: 'ap-front', portId: 'wlan0' }, b: { deviceId: 'pc-lec-1', portId: 'eth0' }, bandwidthBps: 54_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lw-2', label: 'Back AP ↔ Back Laptop (Wi-Fi)', a: { deviceId: 'ap-back', portId: 'wlan0' }, b: { deviceId: 'pc-lec-2', portId: 'eth0' }, bandwidthBps: 54_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

function buildCampusLockdown(solved: boolean): Topology {
  const pub: DeviceNode = { id: 'pc-pub', name: 'Public Kiosk', type: 'pc', zone: 'quad', position: { x: -10.4, y: 0, z: 0 }, removable: false, description: 'Public kiosk (10.10.1.10/24).', ports: createDefaultPorts('pc', 830), interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24 }] };
  const fw: DeviceNode = {
    id: 'fw-lock', name: 'Perimeter Firewall', type: 'firewall', zone: 'core', position: { x: -2.4, y: 0, z: 0 }, removable: false,
    description: 'Block SSH :22 to 10.10.1.20/32 while allowing HTTPS :443 & DNS :53.',
    ports: createDefaultPorts('firewall', 840), interfaces: [],
    aclRules: solved ? [{ id: 'lk-ssh', label: 'Deny SSH :22', action: 'deny', srcPrefix: '0.0.0.0', srcPrefixLength: 0, dstPrefix: '10.10.1.20', dstPrefixLength: 32, protocol: 'TCP_MODEL', dstPort: 22, enabled: true }] : [],
  };
  const sw: DeviceNode = { id: 'sw-lock', name: 'Server Switch', type: 'switch', zone: 'englab', position: { x: 4.8, y: 0, z: 0 }, removable: false, description: 'Connects DNS & Ticket Server behind firewall.', ports: createDefaultPorts('switch', 850), interfaces: [] };
  const dns: DeviceNode = {
    id: 'dns-lock', name: 'DNS Server', type: 'dns', zone: 'englab', position: { x: 10.4, y: 0, z: -4.2 }, removable: false,
    description: 'Internal DNS (10.10.1.53/24).', ports: createDefaultPorts('dns', 860), interfaces: [{ portId: 'eth0', ip: '10.10.1.53', prefixLength: 24 }],
    dnsRecords: solved ? [{ hostname: 'tickets.festival.edu', ip: '10.10.1.20' }] : [],
  };
  const srv: DeviceNode = { id: 'srv-lock', name: 'Ticket Server', type: 'server', zone: 'englab', position: { x: 10.4, y: 0, z: 4.0 }, removable: false, description: 'Protected server (10.10.1.20/24).', ports: createDefaultPorts('server', 870), interfaces: [{ portId: 'eth0', ip: '10.10.1.20', prefixLength: 24 }] };
  return {
    schemaVersion: 1, name: solved ? 'Campus Lockdown (Solved)' : 'Zero-Trust Campus Lockdown', description: 'Block SSH :22 and publish DNS.',
    devices: [pub, fw, sw, dns, srv],
    links: [
      { id: 'lk-1', label: 'Kiosk ↔ Firewall', a: { deviceId: 'pc-pub', portId: 'eth0' }, b: { deviceId: 'fw-lock', portId: 'eth0' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lk-2', label: 'Firewall ↔ Server Switch', a: { deviceId: 'fw-lock', portId: 'eth1' }, b: { deviceId: 'sw-lock', portId: 'p1' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lk-3', label: 'DNS ↔ Server Switch', a: { deviceId: 'dns-lock', portId: 'eth0' }, b: { deviceId: 'sw-lock', portId: 'p2' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
      { id: 'lk-4', label: 'Server ↔ Server Switch', a: { deviceId: 'srv-lock', portId: 'eth0' }, b: { deviceId: 'sw-lock', portId: 'p3' }, bandwidthBps: 100_000_000, propagationDelayMs: 2, queueCapacityPackets: 12, up: true, cableKind: 'copper' },
    ],
  };
}

export function createMissionTopology(id: MissionId): Topology {
  const mission = CAMPAIGN_MISSIONS.find((m) => m.id === id);
  return mission ? mission.createStartTopology() : createFestivalMissionTopology();
}

export function createWorkingExampleTopology(id?: MissionId): Topology {
  if (!id) return createFestivalWorkingExampleTopology();
  const mission = CAMPAIGN_MISSIONS.find((m) => m.id === id);
  return mission ? mission.createExampleTopology() : createFestivalWorkingExampleTopology();
}

export function createSandboxTopology(): Topology {
  return {
    schemaVersion: 1,
    name: 'Open Campus Sandbox',
    description:
      'Build any campus topology from scratch. Place PCs, servers, hubs, switches, routers, Wi-Fi APs, firewalls, DNS, and DHCP freely.',
    devices: [
      {
        id: 'pc-a',
        name: 'Student PC A',
        type: 'pc',
        zone: 'quad',
        position: { x: -15.5, y: 0, z: 6.2 },
        removable: true,
        description: 'Subnet A host (10.10.1.10/24).',
        ports: createDefaultPorts('pc', 101),
        interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24, defaultGateway: '10.10.1.1' }],
      },
      {
        id: 'pc-b',
        name: 'Student PC B',
        type: 'pc',
        zone: 'library',
        position: { x: -15.5, y: 0, z: -5.8 },
        removable: true,
        description: 'Subnet A host (10.10.1.20/24).',
        ports: createDefaultPorts('pc', 102),
        interfaces: [{ portId: 'eth0', ip: '10.10.1.20', prefixLength: 24, defaultGateway: '10.10.1.1' }],
      },
      {
        id: 'sw-1',
        name: 'Lab Switch',
        type: 'switch',
        zone: 'library',
        position: { x: -8.6, y: 0, z: 0 },
        removable: true,
        description: 'L2 Switch for sandbox experiments.',
        ports: createDefaultPorts('switch', 110),
        interfaces: [],
      },
      {
        id: 'rtr-1',
        name: 'Core Router',
        type: 'router',
        zone: 'core',
        position: { x: 0.6, y: 0, z: 0 },
        removable: true,
        description: 'L3 Router bridging 10.10.1.0/24 and 10.20.1.0/24.',
        ports: createDefaultPorts('router', 130),
        interfaces: [
          { portId: 'eth0', ip: '10.10.1.1', prefixLength: 24 },
          { portId: 'eth1', ip: '10.20.1.1', prefixLength: 24 },
        ],
      },
      {
        id: 'srv-1',
        name: 'App Server',
        type: 'server',
        zone: 'englab',
        position: { x: 14.5, y: 0, z: -1.5 },
        removable: true,
        description: 'Subnet B server (10.20.1.10/24).',
        ports: createDefaultPorts('server', 140),
        interfaces: [{ portId: 'eth0', ip: '10.20.1.10', prefixLength: 24, defaultGateway: '10.20.1.1' }],
      },
    ],
    links: [
      {
        id: 'sb-1',
        label: 'Student PC A ↔ Lab Switch',
        a: { deviceId: 'pc-a', portId: 'eth0' },
        b: { deviceId: 'sw-1', portId: 'p1' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
      {
        id: 'sb-2',
        label: 'Student PC B ↔ Lab Switch',
        a: { deviceId: 'pc-b', portId: 'eth0' },
        b: { deviceId: 'sw-1', portId: 'p2' },
        bandwidthBps: 100_000_000,
        propagationDelayMs: 2,
        queueCapacityPackets: 12,
        up: true,
        cableKind: 'copper',
      },
    ],
  };
}

export const BUILD_PADS: { x: number; z: number; zone: string }[] = [
  // Quad (South-West)
  { x: -19.5, z: 9.2, zone: 'Quad' },
  { x: -14.2, z: 9.6, zone: 'Quad' },
  { x: -8.6, z: 9.2, zone: 'Quad' },
  { x: -18.8, z: 2.8, zone: 'Quad' },
  { x: -8.4, z: 3.4, zone: 'Quad' },
  // Library (North-West)
  { x: -19.4, z: -9.2, zone: 'Library' },
  { x: -14.0, z: -9.6, zone: 'Library' },
  { x: -8.6, z: -9.0, zone: 'Library' },
  { x: -19.0, z: -3.4, zone: 'Library' },
  // West Path
  { x: -10.8, z: 0.2, zone: 'West Path' },
  { x: -5.8, z: 0.2, zone: 'West Path' },
  // Dorms (North-Center)
  { x: -4.8, z: -9.6, zone: 'Dorms' },
  { x: 0.4, z: -9.6, zone: 'Dorms' },
  { x: 5.6, z: -9.6, zone: 'Dorms' },
  // Core Plaza (Center)
  { x: -4.2, z: -4.2, zone: 'Core' },
  { x: 4.4, z: -4.2, zone: 'Core' },
  { x: -4.4, z: 4.4, zone: 'Core' },
  { x: 4.6, z: 4.4, zone: 'Core' },
  // Wi-Fi Courtyard (South-Center)
  { x: -4.6, z: 9.4, zone: 'Wi-Fi Courtyard' },
  { x: 0.6, z: 9.4, zone: 'Wi-Fi Courtyard' },
  { x: 5.8, z: 9.4, zone: 'Wi-Fi Courtyard' },
  // Eng Lab & Server Annex (East)
  { x: 8.8, z: 4.4, zone: 'Eng Lab' },
  { x: 8.8, z: -4.4, zone: 'Eng Lab' },
  { x: 13.8, z: -4.8, zone: 'Server Annex' },
  { x: 13.8, z: 4.8, zone: 'Eng Lab' },
  // Data Yard (South-East & Far East)
  { x: 12.6, z: 9.2, zone: 'Data Yard' },
  { x: 18.4, z: 9.2, zone: 'Data Yard' },
  { x: 19.2, z: 0.2, zone: 'East Path' },
];
