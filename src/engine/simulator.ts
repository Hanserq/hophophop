import { Capture } from './lab.ts';
import { DeterministicEventQueue } from './eventQueue.ts';
import {
  BROADCAST_MAC,
  buildRoutingTable,
  formatBps,
  generateMac,
  intToIpv4,
  ipv4ToInt,
  isSameSubnet,
  isValidIpv4,
  lookupLongestPrefix,
  matchesPrefix,
  networkAddress,
} from './ip.ts';
import {
  AclRule,
  ActiveTransit,
  AppInfo,
  ArpEntry,
  DeviceNode,
  DeviceType,
  DhcpLease,
  DhcpPoolConfig,
  DnsRecord,
  DropReason,
  EngineSnapshot,
  FlowConfig,
  LayerName,
  Link,
  LinkDirectionMetrics,
  LinkMetrics,
  MacTableEntry,
  PacketRecord,
  Port,
  ProbeResult,
  RoutingTableEntry,
  SessionMetrics,
  TraceEvent,
  TraceEventKind,
  Vec3,
  WIRE_CONSTANTS,
} from './model.ts';

type DirKey = 'aToB' | 'bToA';

interface QueuedFrame {
  packet: PacketRecord;
  enqueuedAtMs: number;
}

interface ByteSample {
  timeMs: number;
  wireBytes: number;
  payloadBytes: number;
}

interface DirState {
  queue: QueuedFrame[];
  txBusyUntilMs: number;
  intervalSamples: ByteSample[];
  cumulativeWireBytes: number;
  cumulativePayloadBytes: number;
  sentPackets: number;
  deliveredPackets: number;
  droppedPackets: number;
  dropsByReason: Partial<Record<DropReason, number>>;
}

interface PendingArpBucket {
  packets: PacketRecord[];
  portId: string;
  expiresAtMs: number;
}

type SimEvent =
  | {
      type: 'TX_COMPLETE';
      linkId: string;
      dir: DirKey;
      packetId: string;
    }
  | {
      type: 'RX_ARRIVE';
      linkId: string;
      dir: DirKey;
      fromDeviceId: string;
      fromPortId: string;
      toDeviceId: string;
      toPortId: string;
      departTimeMs: number;
      arriveTimeMs: number;
      packet: PacketRecord;
    }
  | {
      type: 'ARP_TIMEOUT';
      deviceId: string;
      targetIp: string;
      expiresAtMs: number;
    }
  | {
      type: 'FLOW_TICK';
      flowId: string;
    };

export function cloneTopology<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function emptyDirState(): DirState {
  return {
    queue: [],
    txBusyUntilMs: 0,
    intervalSamples: [],
    cumulativeWireBytes: 0,
    cumulativePayloadBytes: 0,
    sentPackets: 0,
    deliveredPackets: 0,
    droppedPackets: 0,
    dropsByReason: {},
  };
}

function addDropReason(map: Partial<Record<DropReason, number>>, reason: DropReason): void {
  map[reason] = (map[reason] ?? 0) + 1;
}

function pruneSamples(samples: ByteSample[], nowMs: number): void {
  const cutoff = nowMs - WIRE_CONSTANTS.INTERVAL_WINDOW_MS;
  while (samples.length > 0 && samples[0].timeMs < cutoff) {
    samples.shift();
  }
}

function sumSamples(samples: ByteSample[]): { wireBytes: number; payloadBytes: number } {
  let wireBytes = 0;
  let payloadBytes = 0;
  for (const s of samples) {
    wireBytes += s.wireBytes;
    payloadBytes += s.payloadBytes;
  }
  return { wireBytes, payloadBytes };
}

function isHostLikeType(type: DeviceType): boolean {
  return type === 'pc' || type === 'server' || type === 'dns' || type === 'dhcp';
}

export function createDefaultPorts(type: DeviceType, macSeedBase: number): Port[] {
  if (type === 'pc' || type === 'dns' || type === 'dhcp') {
    return [
      {
        id: 'eth0',
        name: 'eth0',
        label: 'NIC 0',
        kind: 'ethernet',
        mac: generateMac(macSeedBase),
        localOffset: { x: 0, y: type === 'pc' ? 0.45 : 0.75, z: 0 },
      },
    ];
  }
  if (type === 'ap') {
    return [
      {
        id: 'eth0',
        name: 'eth0',
        label: 'Uplink',
        kind: 'ethernet',
        mac: generateMac(macSeedBase),
        localOffset: { x: -0.45, y: 0.48, z: 0 },
      },
      {
        id: 'wlan0',
        name: 'wlan0',
        label: 'Wi-Fi',
        kind: 'wifi',
        mac: generateMac(macSeedBase + 1),
        localOffset: { x: 0.35, y: 1.05, z: 0 },
      },
    ];
  }
  if (type === 'firewall') {
    return [
      {
        id: 'eth0',
        name: 'eth0',
        label: 'eth0 (Side A)',
        kind: 'ethernet',
        mac: generateMac(macSeedBase),
        localOffset: { x: -0.75, y: 0.65, z: 0 },
      },
      {
        id: 'eth1',
        name: 'eth1',
        label: 'eth1 (Side B)',
        kind: 'ethernet',
        mac: generateMac(macSeedBase + 1),
        localOffset: { x: 0.75, y: 0.65, z: 0 },
      },
    ];
  }
  if (type === 'server') {
    return [
      {
        id: 'eth0',
        name: 'eth0',
        label: 'NIC 0',
        kind: 'ethernet',
        mac: generateMac(macSeedBase),
        localOffset: { x: 0, y: 0.8, z: 0 },
      },
      {
        id: 'eth1',
        name: 'eth1',
        label: 'NIC 1',
        kind: 'ethernet',
        mac: generateMac(macSeedBase + 1),
        localOffset: { x: 0.35, y: 0.8, z: 0 },
      },
    ];
  }
  if (type === 'hub' || type === 'switch') {
    const offsets: Vec3[] = [
      { x: -0.9, y: 0.42, z: -0.22 },
      { x: -0.3, y: 0.42, z: -0.22 },
      { x: 0.3, y: 0.42, z: -0.22 },
      { x: 0.9, y: 0.42, z: -0.22 },
      { x: -0.6, y: 0.42, z: 0.22 },
      { x: 0.6, y: 0.42, z: 0.22 },
    ];
    return offsets.map((localOffset, i) => ({
      id: `p${i + 1}`,
      name: `p${i + 1}`,
      label: `Port ${i + 1}`,
      kind: 'ethernet',
      mac: generateMac(macSeedBase + i),
      localOffset,
    }));
  }
  // router
  const offsets: Vec3[] = [
    { x: -0.85, y: 0.72, z: 0 },
    { x: 0.85, y: 0.72, z: 0 },
    { x: 0, y: 0.72, z: -0.85 },
    { x: 0, y: 0.72, z: 0.85 },
  ];
  return offsets.map((localOffset, i) => ({
    id: `eth${i}`,
    name: `eth${i}`,
    label: `eth${i}`,
    kind: 'ethernet',
    mac: generateMac(macSeedBase + i),
    localOffset,
  }));
}

export class NetworkSimulator {
  private topology: { schemaVersion: 1; name: string; description: string; devices: DeviceNode[]; links: Link[] };
  private queue = new DeterministicEventQueue<SimEvent>();
  private virtualTimeMs = 0;
  private totalEventsProcessed = 0;
  private nextPacketNum = 1;
  private nextTraceNum = 1;
  private nextProbeNum = 1;
  private nextFlowNum = 1;
  private nextLinkNum = 1;
  private nextRouteNum = 1;
  private nextAclNum = 1;
  private nextMacSeed = 200;

  private macTables = new Map<string, Map<string, MacTableEntry>>();
  private arpTables = new Map<string, Map<string, ArpEntry>>();
  private dhcpLeases = new Map<string, Map<string, DhcpLease>>();
  private pendingArp = new Map<string, Map<string, PendingArpBucket>>();
  private linkStates = new Map<string, { aToB: DirState; bToA: DirState }>();
  private activeTransits = new Map<string, ActiveTransit>();
  private flows = new Map<string, FlowConfig>();
  private probes = new Map<string, ProbeResult>();
  capture = new Capture();
  labSession = 0;
  private trace: TraceEvent[] = [];
  private maxTraceHistory = 1200;

  private deliveredSamples: ByteSample[] = [];
  private cumulativeWireBytesDelivered = 0;
  private cumulativePayloadBytesDelivered = 0;
  private totalPacketsGenerated = 0;
  private totalPacketsDelivered = 0;
  private totalPacketsDropped = 0;
  private globalDropsByReason: Partial<Record<DropReason, number>> = {};

  constructor(initialTopology: { schemaVersion: 1; name: string; description: string; devices: DeviceNode[]; links: Link[] }) {
    this.topology = cloneTopology(initialTopology);
    this.rebuildLinkStates();
    this.syncCountersFromTopology();
  }

  private syncCountersFromTopology(): void {
    this.nextLinkNum = this.topology.links.length + 10;
    this.nextMacSeed = 200 + this.topology.devices.length * 16;
    let routeCount = 0;
    let aclCount = 0;
    for (const dev of this.topology.devices) {
      routeCount += dev.staticRoutes?.length ?? 0;
      aclCount += dev.aclRules?.length ?? 0;
    }
    this.nextRouteNum = routeCount + 10;
    this.nextAclNum = aclCount + 10;
  }

  private rebuildLinkStates(): void {
    this.linkStates.clear();
    for (const link of this.topology.links) {
      this.linkStates.set(link.id, { aToB: emptyDirState(), bToA: emptyDirState() });
    }
  }

  reset(topology?: typeof this.topology): void {
    if (topology) {
      this.topology = cloneTopology(topology);
    }
    this.queue.clear();
    this.virtualTimeMs = 0;
    this.totalEventsProcessed = 0;
    this.nextPacketNum = 1;
    this.nextTraceNum = 1;
    this.nextProbeNum = 1;
    this.nextFlowNum = 1;
    this.macTables.clear();
    this.arpTables.clear();
    this.dhcpLeases.clear();
    this.pendingArp.clear();
    this.activeTransits.clear();
    this.flows.clear();
    this.probes.clear();
    this.trace = [];
    this.capture = new Capture();
    this.labSession++;
    this.deliveredSamples = [];
    this.cumulativeWireBytesDelivered = 0;
    this.cumulativePayloadBytesDelivered = 0;
    this.totalPacketsGenerated = 0;
    this.totalPacketsDelivered = 0;
    this.totalPacketsDropped = 0;
    this.globalDropsByReason = {};
    this.rebuildLinkStates();
    this.syncCountersFromTopology();
  }

  getVirtualTimeMs(): number {
    return this.virtualTimeMs;
  }

  getTopology(): typeof this.topology {
    return cloneTopology(this.topology);
  }

  getFullTrace(): TraceEvent[] {
    return [...this.trace];
  }

  getProbes(): ProbeResult[] {
    return Array.from(this.probes.values());
  }

  getDhcpLeases(): Record<string, DhcpLease[]> {
    const out: Record<string, DhcpLease[]> = {};
    for (const [serverId, map] of this.dhcpLeases.entries()) {
      out[serverId] = Array.from(map.values()).map((lease) => ({ ...lease }));
    }
    return out;
  }

  getDevice(deviceId: string): DeviceNode | undefined {
    return this.topology.devices.find((d) => d.id === deviceId);
  }

  getLink(linkId: string): Link | undefined {
    return this.topology.links.find((l) => l.id === linkId);
  }

  private getPort(device: DeviceNode, portId: string): Port | undefined {
    return device.ports.find((p) => p.id === portId);
  }

  private findLinkByPort(deviceId: string, portId: string): { link: Link; dir: DirKey; peer: { deviceId: string; portId: string } } | undefined {
    for (const link of this.topology.links) {
      if (link.a.deviceId === deviceId && link.a.portId === portId) {
        return { link, dir: 'aToB', peer: link.b };
      }
      if (link.b.deviceId === deviceId && link.b.portId === portId) {
        return { link, dir: 'bToA', peer: link.a };
      }
    }
    return undefined;
  }

  isPortConnected(deviceId: string, portId: string): boolean {
    return Boolean(this.findLinkByPort(deviceId, portId));
  }

  findFreePort(deviceId: string): Port | undefined {
    const dev = this.getDevice(deviceId);
    if (!dev) return undefined;
    return dev.ports.find((p) => !this.isPortConnected(deviceId, p.id));
  }

  // --- Topology mutations (used by Build Mode & Mission controls) ---

  addDevice(params: {
    id?: string;
    name: string;
    type: DeviceType;
    zone?: DeviceNode['zone'];
    position: Vec3;
    ip?: string;
    prefixLength?: number;
    defaultGateway?: string;
    description?: string;
    removable?: boolean;
    wifiRadius?: number;
    dnsRecords?: DnsRecord[];
    dhcpPool?: DhcpPoolConfig;
    aclRules?: AclRule[];
  }): DeviceNode {
    const seed = this.nextMacSeed;
    this.nextMacSeed += 12;
    const id = params.id ?? `${params.type}-${Math.floor(seed / 12)}`;
    const ports = createDefaultPorts(params.type, seed);
    const interfaces =
      isHostLikeType(params.type)
        ? params.ip && isValidIpv4(params.ip)
          ? [
              {
                portId: ports[0].id,
                ip: params.ip,
                prefixLength: params.prefixLength ?? 24,
                defaultGateway: params.defaultGateway,
              },
            ]
          : []
        : [];
    const defaultDesc =
      params.type === 'hub'
        ? 'Player-placed L1 Hub (repeats signals to all other ports).'
        : params.type === 'switch'
          ? 'Player-placed L2 Switch (learns MAC addresses and unicasts).'
          : params.type === 'router'
            ? 'Player-placed L3 Router (forwards IPv4 across subnets).'
            : params.type === 'ap'
              ? 'Simplified Wi-Fi AP L2 bridge (distance-to-rate teaching model; no RF physics).'
              : params.type === 'firewall'
                ? 'Inline/routed L3/L4 Firewall appliance (evaluates ordered allow/deny ACL rules).'
                : params.type === 'dns'
                  ? 'DNS resolver/authoritative server (UDP:53 A-record lookup).'
                  : params.type === 'dhcp'
                    ? 'DHCP server (UDP:67/68 DORA address leasing).'
                    : 'Player-placed host endpoint.';
    const node: DeviceNode = {
      id,
      name: params.name,
      type: params.type,
      zone: params.zone ?? 'sandbox',
      position: { ...params.position },
      removable: params.removable ?? true,
      description: params.description ?? defaultDesc,
      ports,
      interfaces,
      ...(params.type === 'ap'
        ? { wifiRadius: params.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS }
        : params.wifiRadius !== undefined
          ? { wifiRadius: params.wifiRadius }
          : {}),
      ...(params.type === 'dns'
        ? { dnsRecords: params.dnsRecords ? cloneTopology(params.dnsRecords) : [] }
        : params.dnsRecords
          ? { dnsRecords: cloneTopology(params.dnsRecords) }
          : {}),
      ...(params.dhcpPool ? { dhcpPool: cloneTopology(params.dhcpPool) } : {}),
      ...(params.type === 'firewall'
        ? { aclRules: params.aclRules ? cloneTopology(params.aclRules) : [] }
        : params.aclRules
          ? { aclRules: cloneTopology(params.aclRules) }
          : {}),
    };
    this.topology.devices.push(node);
    return cloneTopology(node);
  }

  removeDevice(deviceId: string): { ok: boolean; error?: string } {
    const idx = this.topology.devices.findIndex((d) => d.id === deviceId);
    if (idx === -1) return { ok: false, error: 'Device not found.' };
    if (!this.topology.devices[idx].removable) {
      return { ok: false, error: 'Core mission landmark device cannot be removed.' };
    }
    const attached = this.topology.links.filter((l) => l.a.deviceId === deviceId || l.b.deviceId === deviceId);
    for (const link of attached) {
      this.disconnectLink(link.id);
    }
    for (const flow of this.flows.values()) {
      if (flow.srcDeviceId === deviceId) {
        flow.active = false;
      }
    }
    this.topology.devices.splice(idx, 1);
    this.macTables.delete(deviceId);
    this.arpTables.delete(deviceId);
    this.dhcpLeases.delete(deviceId);
    this.pendingArp.delete(deviceId);
    return { ok: true };
  }

  moveDevice(deviceId: string, position: Vec3): void {
    const dev = this.getDevice(deviceId);
    if (dev) {
      dev.position = { ...position };
    }
  }

  configureInterface(
    deviceId: string,
    portId: string,
    config: { ip: string; prefixLength: number; defaultGateway?: string },
  ): { ok: boolean; error?: string } {
    const dev = this.getDevice(deviceId);
    if (!dev) return { ok: false, error: 'Device not found.' };
    if (!this.getPort(dev, portId)) return { ok: false, error: 'Port not found.' };
    if (!isValidIpv4(config.ip)) return { ok: false, error: `Invalid IPv4 address: ${config.ip}` };
    if (config.defaultGateway && !isValidIpv4(config.defaultGateway)) {
      return { ok: false, error: `Invalid gateway IPv4: ${config.defaultGateway}` };
    }
    if (config.prefixLength < 1 || config.prefixLength > 30) {
      return { ok: false, error: 'Prefix length must be between 1 and 30.' };
    }
    const existing = dev.interfaces.find((i) => i.portId === portId);
    if (existing) {
      existing.ip = config.ip.trim();
      existing.prefixLength = config.prefixLength;
      existing.defaultGateway = config.defaultGateway?.trim() || undefined;
    } else {
      dev.interfaces.push({
        portId,
        ip: config.ip.trim(),
        prefixLength: config.prefixLength,
        defaultGateway: config.defaultGateway?.trim() || undefined,
      });
    }
    this.arpTables.delete(deviceId);
    return { ok: true };
  }

  connectPorts(params: {
    deviceAId: string;
    portAId?: string;
    deviceBId: string;
    portBId?: string;
    bandwidthBps?: number;
    propagationDelayMs?: number;
    queueCapacityPackets?: number;
    label?: string;
    cableKind?: Link['cableKind'];
  }): { ok: boolean; link?: Link; error?: string } {
    if (params.deviceAId === params.deviceBId) {
      return { ok: false, error: 'Cannot connect a device to itself.' };
    }
    const devA = this.getDevice(params.deviceAId);
    const devB = this.getDevice(params.deviceBId);
    if (!devA || !devB) return { ok: false, error: 'One or both devices do not exist.' };

    const portA = params.portAId ? this.getPort(devA, params.portAId) : this.findFreePort(devA.id);
    const portB = params.portBId ? this.getPort(devB, params.portBId) : this.findFreePort(devB.id);
    if (!portA) return { ok: false, error: `${devA.name} has no free port available.` };
    if (!portB) return { ok: false, error: `${devB.name} has no free port available.` };
    if (this.isPortConnected(devA.id, portA.id)) {
      return { ok: false, error: `${devA.name}:${portA.name} is already connected.` };
    }
    if (this.isPortConnected(devB.id, portB.id)) {
      return { ok: false, error: `${devB.name}:${portB.name} is already connected.` };
    }

    const dx = devA.position.x - devB.position.x;
    const dz = devA.position.z - devB.position.z;
    const dist = Math.hypot(dx, dz);
    const defaultDelay = Math.max(1.5, Math.min(25, Math.round((dist * 0.45 + 1.5) * 10) / 10));

    const isWifiLink = portA.kind === 'wifi' || portB.kind === 'wifi';
    const id = `link-${this.nextLinkNum++}`;
    const link: Link = {
      id,
      label: params.label ?? `${devA.name} ↔ ${devB.name}`,
      a: { deviceId: devA.id, portId: portA.id },
      b: { deviceId: devB.id, portId: portB.id },
      bandwidthBps: params.bandwidthBps ?? (isWifiLink ? 54_000_000 : 10_000_000),
      propagationDelayMs: params.propagationDelayMs ?? defaultDelay,
      queueCapacityPackets: params.queueCapacityPackets ?? 8,
      up: true,
      cableKind: params.cableKind ?? 'copper',
    };
    this.topology.links.push(link);
    this.linkStates.set(link.id, { aToB: emptyDirState(), bToA: emptyDirState() });
    return { ok: true, link: cloneTopology(link) };
  }

  disconnectLink(linkId: string): boolean {
    const idx = this.topology.links.findIndex((l) => l.id === linkId);
    if (idx === -1) return false;
    const link = this.topology.links[idx];
    const state = this.linkStates.get(linkId);
    if (state) {
      this.flushQueueAsDropped(link, 'aToB', state.aToB, 'LINK_DOWN', 'Cable disconnected while queued.');
      this.flushQueueAsDropped(link, 'bToA', state.bToA, 'LINK_DOWN', 'Cable disconnected while queued.');
    }
    this.topology.links.splice(idx, 1);
    this.linkStates.delete(linkId);
    return true;
  }

  setLinkUp(linkId: string, up: boolean): boolean {
    const link = this.getLink(linkId);
    if (!link) return false;
    link.up = up;
    if (!up) {
      const state = this.linkStates.get(linkId);
      if (state) {
        this.flushQueueAsDropped(link, 'aToB', state.aToB, 'LINK_DOWN', 'Link went down while packet was queued.');
        this.flushQueueAsDropped(link, 'bToA', state.bToA, 'LINK_DOWN', 'Link went down while packet was queued.');
      }
      // Drop visual transits immediately on link-down for crisp feedback; RX_ARRIVE handler also drops them.
      for (const [eventId, tr] of this.activeTransits.entries()) {
        if (tr.linkId === linkId) {
          this.activeTransits.delete(eventId);
        }
      }
    }
    return true;
  }

  setLinkBandwidth(linkId: string, bandwidthBps: number): boolean {
    const link = this.getLink(linkId);
    if (!link) return false;
    link.bandwidthBps = Math.max(100_000, Math.min(10_000_000_000, Math.round(bandwidthBps)));
    return true;
  }

  setLinkPropagationDelay(linkId: string, delayMs: number): boolean {
    const link = this.getLink(linkId);
    if (!link) return false;
    link.propagationDelayMs = Math.max(0.2, Math.min(250, Number(delayMs)));
    return true;
  }

  setLinkQueueCapacity(linkId: string, packets: number): boolean {
    const link = this.getLink(linkId);
    if (!link) return false;
    link.queueCapacityPackets = Math.max(1, Math.min(128, Math.round(packets)));
    return true;
  }

  clearCaches(): void {
    this.macTables.clear();
    this.arpTables.clear();
  }

  addStaticRoute(
    deviceId: string,
    route: { prefix: string; prefixLength: number; nextHopIp?: string; egressPortId: string },
  ): { ok: boolean; error?: string } {
    const dev = this.getDevice(deviceId);
    if (!dev) return { ok: false, error: 'Device not found.' };
    if (!isValidIpv4(route.prefix)) {
      return { ok: false, error: `Invalid route prefix IPv4: ${route.prefix}` };
    }
    if (!Number.isInteger(route.prefixLength) || route.prefixLength < 0 || route.prefixLength > 32) {
      return { ok: false, error: 'Prefix length must be an integer between 0 and 32.' };
    }
    if (route.nextHopIp && !isValidIpv4(route.nextHopIp)) {
      return { ok: false, error: `Invalid next-hop IPv4: ${route.nextHopIp}` };
    }
    if (!this.getPort(dev, route.egressPortId)) {
      return { ok: false, error: `Port ${route.egressPortId} not found on ${dev.name}.` };
    }
    if (!dev.staticRoutes) dev.staticRoutes = [];
    const existingIds = new Set(dev.staticRoutes.map((r) => r.id));
    let routeId = `route-${this.nextRouteNum++}`;
    while (existingIds.has(routeId)) {
      routeId = `route-${this.nextRouteNum++}`;
    }
    dev.staticRoutes.push({
      id: routeId,
      prefix: networkAddress(route.prefix, route.prefixLength),
      prefixLength: route.prefixLength,
      nextHopIp: route.nextHopIp?.trim() || undefined,
      egressPortId: route.egressPortId,
    });
    return { ok: true };
  }

  removeStaticRoute(deviceId: string, routeId: string): void {
    const dev = this.getDevice(deviceId);
    if (!dev?.staticRoutes) return;
    dev.staticRoutes = dev.staticRoutes.filter((r) => r.id !== routeId);
  }

  addDnsRecord(deviceId: string, hostname: string, ip: string): { ok: boolean; error?: string } {
    const dev = this.getDevice(deviceId);
    if (!dev) return { ok: false, error: 'Device not found.' };
    const cleanHost = hostname.trim().toLowerCase();
    if (!cleanHost) return { ok: false, error: 'Hostname cannot be empty.' };
    if (!isValidIpv4(ip)) return { ok: false, error: `Invalid IPv4 address: ${ip}` };
    if (!dev.dnsRecords) dev.dnsRecords = [];
    const existing = dev.dnsRecords.find((r) => r.hostname.toLowerCase() === cleanHost);
    if (existing) {
      existing.hostname = cleanHost;
      existing.ip = ip.trim();
    } else {
      dev.dnsRecords.push({ hostname: cleanHost, ip: ip.trim() });
    }
    return { ok: true };
  }

  removeDnsRecord(deviceId: string, hostname: string): void {
    const dev = this.getDevice(deviceId);
    if (!dev?.dnsRecords) return;
    const cleanHost = hostname.trim().toLowerCase();
    dev.dnsRecords = dev.dnsRecords.filter((r) => r.hostname.toLowerCase() !== cleanHost);
  }

  addAclRule(deviceId: string, rule: Omit<AclRule, 'id'>): { ok: boolean; error?: string } {
    const dev = this.getDevice(deviceId);
    if (!dev) return { ok: false, error: 'Device not found.' };
    if (!isValidIpv4(rule.srcPrefix)) {
      return { ok: false, error: `Invalid source prefix IPv4: ${rule.srcPrefix}` };
    }
    if (!isValidIpv4(rule.dstPrefix)) {
      return { ok: false, error: `Invalid destination prefix IPv4: ${rule.dstPrefix}` };
    }
    if (!Number.isInteger(rule.srcPrefixLength) || rule.srcPrefixLength < 0 || rule.srcPrefixLength > 32) {
      return { ok: false, error: 'Source prefix length must be between 0 and 32.' };
    }
    if (!Number.isInteger(rule.dstPrefixLength) || rule.dstPrefixLength < 0 || rule.dstPrefixLength > 32) {
      return { ok: false, error: 'Destination prefix length must be between 0 and 32.' };
    }
    if (rule.dstPort !== undefined && (!Number.isInteger(rule.dstPort) || rule.dstPort < 1 || rule.dstPort > 65535)) {
      return { ok: false, error: 'Destination port must be an integer between 1 and 65535.' };
    }
    if (!dev.aclRules) dev.aclRules = [];
    const existingIds = new Set(dev.aclRules.map((r) => r.id));
    let ruleId = `acl-${this.nextAclNum++}`;
    while (existingIds.has(ruleId)) {
      ruleId = `acl-${this.nextAclNum++}`;
    }
    dev.aclRules.push({
      ...rule,
      id: ruleId,
      label: rule.label.trim() || `${rule.action.toUpperCase()} ${rule.protocol}${rule.dstPort ? `:${rule.dstPort}` : ''}`,
      srcPrefix: networkAddress(rule.srcPrefix, rule.srcPrefixLength),
      dstPrefix: networkAddress(rule.dstPrefix, rule.dstPrefixLength),
    });
    return { ok: true };
  }

  toggleAclRule(deviceId: string, ruleId: string, enabled: boolean): void {
    const dev = this.getDevice(deviceId);
    const rule = dev?.aclRules?.find((r) => r.id === ruleId);
    if (rule) {
      rule.enabled = enabled;
    }
  }

  removeAclRule(deviceId: string, ruleId: string): void {
    const dev = this.getDevice(deviceId);
    if (!dev?.aclRules) return;
    dev.aclRules = dev.aclRules.filter((r) => r.id !== ruleId);
  }

  setWifiRadius(deviceId: string, radius: number): void {
    const dev = this.getDevice(deviceId);
    if (!dev) return;
    const numeric = Number(radius);
    if (!Number.isFinite(numeric)) return;
    dev.wifiRadius = Math.max(1, Math.min(40, numeric));
  }

  private flushQueueAsDropped(
    link: Link,
    dir: DirKey,
    state: DirState,
    reason: DropReason,
    explanation: string,
  ): void {
    const from = dir === 'aToB' ? link.a : link.b;
    const to = dir === 'aToB' ? link.b : link.a;
    while (state.queue.length > 0) {
      const q = state.queue.shift()!;
      state.droppedPackets += 1;
      addDropReason(state.dropsByReason, reason);
      this.recordDrop(q.packet, from.deviceId, from.portId, link.id, reason, explanation, to.deviceId, to.portId);
    }
  }

  // --- Traffic generation ---

  sendPing(srcDeviceId: string, dstIp: string, payloadBytes = 56, probeIdOverride?: string): string {
    const probeId = probeIdOverride ?? `probe-${this.nextProbeNum++}`;
    const dev = this.getDevice(srcDeviceId);
    const iface = dev?.interfaces[0];
    if (!dev || !iface) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp,
        protocol: 'ICMP',
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_GATEWAY',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: `${dev?.name ?? srcDeviceId} does not have an IPv4 interface configured.`,
      });
      return probeId;
    }

    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.ICMP_HEADER_BYTES +
        payloadBytes,
    );
    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: `ping-${probeId}`,
      protocol: 'ICMP',
      frame: {
        srcMac: this.getPort(dev, iface.portId)!.mac,
        dstMac: '00:00:00:00:00:00',
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: iface.ip,
        dstIp,
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'ICMP',
        payloadBytes: WIRE_CONSTANTS.ICMP_HEADER_BYTES + payloadBytes,
      },
      transport: {
        kind: 'ICMP',
        icmpType: 'ECHO_REQUEST',
        seq: this.nextProbeNum - 1,
        label: `ICMP Echo Request seq=${this.nextProbeNum - 1}`,
      },
      app: {
        summary: `Ping ${iface.ip} → ${dstIp} (${payloadBytes} B ICMP payload)`,
      },
      payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: srcDeviceId,
      l2VisitedHops: 0,
      probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'icmp',
    };

    this.probes.set(probeId, {
      probeId,
      srcDeviceId,
      dstIp,
      protocol: 'ICMP',
      sentAtMs: this.virtualTimeMs,
      success: false,
      hopDevices: [srcDeviceId],
      hopLinks: [],
      sawHubFlood: false,
      sawSwitchUnicast: false,
      sawRouterHop: false,
    });

    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'GENERATED',
      packet,
      deviceId: srcDeviceId,
      portId: iface.portId,
      layersTouched: ['L3', 'L4'],
      explanation: `${dev.name} created ICMP Echo Request to ${dstIp} (${payloadBytes} B payload, ${wireBytes} B modeled wire frame).`,
      isEndpointView: true,
    });
    this.originateIpPacket(dev, packet);
    return probeId;
  }

  sendHttpModelCheck(srcDeviceId: string, dstIp: string, path = '/api/tickets/FEST-042'): string {
    const probeId = `probe-${this.nextProbeNum++}`;
    const dev = this.getDevice(srcDeviceId);
    const iface = dev?.interfaces[0];
    if (!dev || !iface) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp,
        protocol: 'HTTPS_MODEL',
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_GATEWAY',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: `${dev?.name ?? srcDeviceId} does not have an IPv4 interface configured.`,
      });
      return probeId;
    }

    const payloadBytes = 128;
    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES +
        WIRE_CONSTANTS.TLS_MODEL_OVERHEAD_BYTES +
        payloadBytes,
    );
    const app: AppInfo = {
      summary: `HTTPS Ticket Check (${path})`,
      endpointPlaintext: `GET ${path} HTTP/1.1  (Ticket Desk kiosk verification)`,
      inTransitView: 'TLS 1.3 Application Data [opaque encrypted record — teaching model; no cipher implemented]',
      isEncryptedTeachingModel: true,
    };

    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: `https-${probeId}`,
      protocol: 'HTTPS_MODEL',
      frame: {
        srcMac: this.getPort(dev, iface.portId)!.mac,
        dstMac: '00:00:00:00:00:00',
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: iface.ip,
        dstIp,
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'TCP_MODEL',
        payloadBytes: WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES + WIRE_CONSTANTS.TLS_MODEL_OVERHEAD_BYTES + payloadBytes,
      },
      transport: {
        kind: 'TCP_MODEL',
        srcPort: 51420,
        dstPort: 443,
        seq: 1,
        label: 'TCP:443 (TLS teaching model)',
      },
      app,
      payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: srcDeviceId,
      l2VisitedHops: 0,
      probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'https',
    };

    this.probes.set(probeId, {
      probeId,
      srcDeviceId,
      dstIp,
      protocol: 'HTTPS_MODEL',
      sentAtMs: this.virtualTimeMs,
      success: false,
      hopDevices: [srcDeviceId],
      hopLinks: [],
      sawHubFlood: false,
      sawSwitchUnicast: false,
      sawRouterHop: false,
      httpSummary: `GET ${path}`,
    });

    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'GENERATED',
      packet,
      deviceId: srcDeviceId,
      portId: iface.portId,
      layersTouched: ['L3', 'L4', 'L7'],
      explanation: `${dev.name} prepared HTTPS Ticket Check (teaching model). Endpoint sees HTTP plaintext; intermediate hops see only an opaque TLS record.`,
      isEndpointView: true,
    });
    this.originateIpPacket(dev, packet);
    return probeId;
  }

  sendDnsLookup(srcDeviceId: string, dnsIp: string, hostname: string, probeIdOverride?: string): string {
    const probeId = probeIdOverride ?? `probe-${this.nextProbeNum++}`;
    const dev = this.getDevice(srcDeviceId);
    const iface = dev?.interfaces[0];
    const cleanHost = hostname.trim().toLowerCase();
    if (!dev || !iface) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp: dnsIp,
        protocol: 'DNS',
        hostname: cleanHost,
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_GATEWAY',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: `${dev?.name ?? srcDeviceId} does not have an IPv4 interface configured.`,
      });
      return probeId;
    }
    if (!cleanHost || !isValidIpv4(dnsIp)) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp: dnsIp,
        protocol: 'DNS',
        hostname: cleanHost,
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_ROUTE',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: !cleanHost ? 'Hostname cannot be empty.' : `Invalid DNS server IPv4: ${dnsIp}`,
      });
      return probeId;
    }

    const seq = this.nextProbeNum - 1;
    const payloadBytes = 12 + cleanHost.length + 6;
    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.UDP_HEADER_BYTES +
        payloadBytes,
    );
    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: `dns-${probeId}`,
      protocol: 'DNS',
      frame: {
        srcMac: this.getPort(dev, iface.portId)!.mac,
        dstMac: '00:00:00:00:00:00',
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: iface.ip,
        dstIp: dnsIp.trim(),
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'UDP',
        payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
      },
      dns: {
        op: 'QUERY',
        hostname: cleanHost,
      },
      transport: {
        kind: 'UDP',
        srcPort: 53000 + (seq % 1000),
        dstPort: WIRE_CONSTANTS.DNS_PORT,
        seq,
        label: `DNS A? ${cleanHost}`,
      },
      app: {
        summary: `DNS Query: resolve ${cleanHost} via ${dnsIp.trim()}`,
      },
      payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: srcDeviceId,
      l2VisitedHops: 0,
      probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'dns',
    };

    this.probes.set(probeId, {
      probeId,
      srcDeviceId,
      dstIp: dnsIp.trim(),
      protocol: 'DNS',
      hostname: cleanHost,
      sentAtMs: this.virtualTimeMs,
      success: false,
      hopDevices: [srcDeviceId],
      hopLinks: [],
      sawHubFlood: false,
      sawSwitchUnicast: false,
      sawRouterHop: false,
    });

    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'DNS_QUERY',
      packet,
      deviceId: srcDeviceId,
      portId: iface.portId,
      layersTouched: ['L3', 'L4', 'L7'],
      explanation: `${dev.name} sent a UDP:53 DNS query to ${dnsIp.trim()} asking for the IPv4 address of "${cleanHost}".`,
      isEndpointView: true,
    });
    this.originateIpPacket(dev, packet);
    return probeId;
  }

  requestDhcpLease(srcDeviceId: string, probeIdOverride?: string): string {
    const probeId = probeIdOverride ?? `probe-${this.nextProbeNum++}`;
    const dev = this.getDevice(srcDeviceId);
    const port = dev?.ports[0];
    if (!dev || !port) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp: '255.255.255.255',
        protocol: 'DHCP',
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_LINK',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: `${dev?.name ?? srcDeviceId} does not exist or has no network port.`,
      });
      return probeId;
    }

    const payloadBytes = 244;
    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.UDP_HEADER_BYTES +
        payloadBytes,
    );
    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: `dhcp-${probeId}`,
      protocol: 'DHCP',
      frame: {
        srcMac: port.mac,
        dstMac: BROADCAST_MAC,
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: '0.0.0.0',
        dstIp: '255.255.255.255',
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'UDP',
        payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
      },
      dhcp: {
        op: 'DISCOVER',
        clientMac: port.mac,
      },
      transport: {
        kind: 'UDP',
        srcPort: WIRE_CONSTANTS.DHCP_CLIENT_PORT,
        dstPort: WIRE_CONSTANTS.DHCP_SERVER_PORT,
        seq: 1,
        label: `DHCP DISCOVER (${port.mac})`,
      },
      app: {
        summary: `DHCP DISCOVER broadcast from ${dev.name} (${port.mac})`,
      },
      payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: srcDeviceId,
      l2VisitedHops: 0,
      probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'dhcp',
    };

    this.probes.set(probeId, {
      probeId,
      srcDeviceId,
      dstIp: '255.255.255.255',
      protocol: 'DHCP',
      sentAtMs: this.virtualTimeMs,
      success: false,
      hopDevices: [srcDeviceId],
      hopLinks: [],
      sawHubFlood: false,
      sawSwitchUnicast: false,
      sawRouterHop: false,
    });

    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'DHCP_DISCOVER',
      packet,
      deviceId: srcDeviceId,
      portId: port.id,
      layersTouched: ['L2', 'L3', 'L4', 'L7'],
      explanation: `${dev.name} broadcast a DHCP DISCOVER (UDP:68 → 255.255.255.255:67) asking any local DHCP server for an IPv4 lease.`,
      isEndpointView: true,
    });
    this.enqueueTx(dev.id, port.id, packet);
    return probeId;
  }

  sendTcpPortProbe(
    srcDeviceId: string,
    dstIp: string,
    dstPort: number,
    label?: string,
    probeIdOverride?: string,
  ): string {
    const probeId = probeIdOverride ?? `probe-${this.nextProbeNum++}`;
    const dev = this.getDevice(srcDeviceId);
    const iface = dev?.interfaces[0];
    const portLabel =
      label ??
      (dstPort === 22
        ? 'SSH Check (TCP:22 model)'
        : dstPort === 443
          ? 'HTTPS Check (TCP:443 model)'
          : `TCP:${dstPort} Probe`);
    if (!dev || !iface) {
      this.probes.set(probeId, {
        probeId,
        srcDeviceId,
        dstIp,
        protocol: 'TCP_MODEL',
        sentAtMs: this.virtualTimeMs,
        completedAtMs: this.virtualTimeMs,
        success: false,
        dropReason: 'NO_GATEWAY',
        dropDeviceId: srcDeviceId,
        hopDevices: [srcDeviceId],
        hopLinks: [],
        sawHubFlood: false,
        sawSwitchUnicast: false,
        sawRouterHop: false,
        failureSummary: `${dev?.name ?? srcDeviceId} does not have an IPv4 interface configured.`,
      });
      return probeId;
    }

    const seq = this.nextProbeNum - 1;
    const isEncrypted = dstPort === 22 || dstPort === 443;
    const payloadBytes = 96;
    const extraTls = isEncrypted ? WIRE_CONSTANTS.TLS_MODEL_OVERHEAD_BYTES : 0;
    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES +
        extraTls +
        payloadBytes,
    );
    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: `tcp-${probeId}`,
      protocol: 'HTTPS_MODEL',
      frame: {
        srcMac: this.getPort(dev, iface.portId)!.mac,
        dstMac: '00:00:00:00:00:00',
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: iface.ip,
        dstIp: dstIp.trim(),
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'TCP_MODEL',
        payloadBytes: WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES + extraTls + payloadBytes,
      },
      transport: {
        kind: 'TCP_MODEL',
        srcPort: 51500 + (seq % 1000),
        dstPort,
        seq: 1,
        label: `TCP:${dstPort} (${portLabel})`,
      },
      app: {
        summary: portLabel,
        endpointPlaintext:
          dstPort === 22
            ? `SSH-2.0 client connect request → ${dstIp.trim()}:22 (teaching model)`
            : dstPort === 443
              ? `GET /api/tickets/FEST-042 HTTP/1.1 → ${dstIp.trim()}:443`
              : `TCP connect probe → ${dstIp.trim()}:${dstPort}`,
        inTransitView: isEncrypted
          ? `Encrypted TCP:${dstPort} session record [teaching model; no cipher implemented]`
          : `TCP:${dstPort} synthetic probe payload`,
        isEncryptedTeachingModel: isEncrypted,
      },
      payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: srcDeviceId,
      l2VisitedHops: 0,
      probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'https',
    };

    this.probes.set(probeId, {
      probeId,
      srcDeviceId,
      dstIp: dstIp.trim(),
      protocol: 'TCP_MODEL',
      sentAtMs: this.virtualTimeMs,
      success: false,
      hopDevices: [srcDeviceId],
      hopLinks: [],
      sawHubFlood: false,
      sawSwitchUnicast: false,
      sawRouterHop: false,
      httpSummary: portLabel,
    });

    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'GENERATED',
      packet,
      deviceId: srcDeviceId,
      portId: iface.portId,
      layersTouched: ['L3', 'L4', 'L7'],
      explanation: `${dev.name} sent ${portLabel} to ${dstIp.trim()}:${dstPort} (modeled TCP_MODEL segment, no 3-way handshake).`,
      isEndpointView: true,
    });
    this.originateIpPacket(dev, packet);
    return probeId;
  }

  startTrafficFlow(params: {
    id?: string;
    label: string;
    srcDeviceId: string;
    dstIp: string;
    rateBps: number;
    payloadBytes?: number;
  }): FlowConfig {
    const id = params.id ?? `flow-${this.nextFlowNum++}`;
    const existing = this.flows.get(id);
    if (existing) {
      existing.active = true;
      existing.rateBps = params.rateBps;
      existing.payloadBytes = params.payloadBytes ?? existing.payloadBytes;
      this.scheduleNextFlowTick(existing, 0);
      return { ...existing };
    }
    const flow: FlowConfig = {
      id,
      label: params.label,
      srcDeviceId: params.srcDeviceId,
      dstIp: params.dstIp,
      protocol: 'UDP_STREAM',
      rateBps: Math.max(50_000, params.rateBps),
      payloadBytes: params.payloadBytes ?? 1200,
      active: true,
      nextSeq: 1,
      sentPackets: 0,
      deliveredPackets: 0,
      droppedPackets: 0,
    };
    this.flows.set(id, flow);
    this.scheduleNextFlowTick(flow, 0);
    return { ...flow };
  }

  stopTrafficFlow(flowId: string): void {
    const flow = this.flows.get(flowId);
    if (flow) {
      flow.active = false;
    }
  }

  setFlowRate(flowId: string, rateBps: number): void {
    const flow = this.flows.get(flowId);
    if (flow) {
      flow.rateBps = Math.max(50_000, rateBps);
    }
  }

  private scheduleNextFlowTick(flow: FlowConfig, delayMs: number): void {
    this.queue.push(this.virtualTimeMs + delayMs, { type: 'FLOW_TICK', flowId: flow.id });
  }

  // --- Event Loop ---

  peekNextEventTimeMs(): number | undefined {
    return this.queue.peek()?.timeMs;
  }

  stepNextEvent(): TraceEvent | undefined {
    const ev = this.queue.peek();
    if (!ev) return undefined;
    const prevTraceCount = this.trace.length;
    const prevSeq = this.nextTraceNum;
    this.processOneEvent();
    if (this.nextTraceNum > prevSeq && this.trace.length > prevTraceCount) {
      return this.trace[this.trace.length - 1];
    }
    return this.trace[this.trace.length - 1];
  }

  /**
   * Advances simulation strictly up to targetVirtualMs.
   * Processing events identically regardless of step granularity guarantees that
   * playback speed NEVER affects packet order, drops, bytes, or RTT.
   */
  advanceTo(targetVirtualMs: number, maxEvents = 50_000): number {
    const clampedTarget = Math.max(this.virtualTimeMs, targetVirtualMs);
    let processed = 0;
    while (processed < maxEvents) {
      const next = this.queue.peek();
      if (!next || next.timeMs > clampedTarget) break;
      this.processOneEvent();
      processed += 1;
    }
    this.virtualTimeMs = clampedTarget;
    this.pruneAllIntervals();
    return processed;
  }

  private processOneEvent(): void {
    const scheduled = this.queue.pop();
    if (!scheduled) return;
    this.virtualTimeMs = scheduled.timeMs;
    this.totalEventsProcessed += 1;
    const ev = scheduled.payload;

    switch (ev.type) {
      case 'TX_COMPLETE': {
        this.handleTxComplete(ev.linkId, ev.dir);
        break;
      }
      case 'RX_ARRIVE': {
        this.handleRxArrive(ev);
        break;
      }
      case 'ARP_TIMEOUT': {
        this.handleArpTimeout(ev.deviceId, ev.targetIp, ev.expiresAtMs);
        break;
      }
      case 'FLOW_TICK': {
        this.handleFlowTick(ev.flowId);
        break;
      }
    }
  }

  private handleFlowTick(flowId: string): void {
    const flow = this.flows.get(flowId);
    if (!flow || !flow.active) return;
    const dev = this.getDevice(flow.srcDeviceId);
    const iface = dev?.interfaces[0];
    if (!dev || !iface) {
      flow.active = false;
      return;
    }
    const wireBytes = Math.max(
      WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
        WIRE_CONSTANTS.IPV4_HEADER_BYTES +
        WIRE_CONSTANTS.UDP_HEADER_BYTES +
        flow.payloadBytes,
    );
    const seq = flow.nextSeq++;
    const packet: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: flow.id,
      protocol: 'UDP_STREAM',
      frame: {
        srcMac: this.getPort(dev, iface.portId)!.mac,
        dstMac: '00:00:00:00:00:00',
        ethertype: '0x0800',
        wireBytes,
      },
      ip: {
        srcIp: iface.ip,
        dstIp: flow.dstIp,
        ttl: WIRE_CONSTANTS.DEFAULT_TTL,
        protocol: 'UDP',
        payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + flow.payloadBytes,
      },
      transport: {
        kind: 'UDP',
        srcPort: 49200,
        dstPort: 5004,
        seq,
        label: `UDP stream #${seq} (${flow.payloadBytes} B payload)`,
      },
      app: {
        summary: `${flow.label} chunk #${seq}`,
      },
      payloadBytes: flow.payloadBytes,
      wireBytes,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: dev.id,
      l2VisitedHops: 0,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'stream',
    };
    flow.sentPackets += 1;
    this.totalPacketsGenerated += 1;
    this.originateIpPacket(dev, packet);

    // Interval derived strictly from wireBytes so target rateBps matches modeled wire load.
    const intervalMs = Math.max(2, ((wireBytes * 8) / flow.rateBps) * 1000);
    this.scheduleNextFlowTick(flow, intervalMs);
  }

  private originateIpPacket(dev: DeviceNode, packet: PacketRecord): void {
    const ip = packet.ip;
    if (!ip) return;

    // Loopback to self?
    const selfIface = dev.interfaces.find((i) => i.ip === ip.dstIp);
    if (selfIface) {
      this.handleHostDelivery(dev, selfIface.portId, packet);
      return;
    }

    // Check directly connected subnet interfaces first
    const directIface = dev.interfaces.find((i) => isSameSubnet(i.ip, ip.dstIp, i.prefixLength));
    let egressPortId: string;
    let nextHopIp: string;
    if (directIface) {
      egressPortId = directIface.portId;
      nextHopIp = ip.dstIp;
    } else if (dev.staticRoutes && dev.staticRoutes.length > 0) {
      const route = lookupLongestPrefix(buildRoutingTable(dev.interfaces, dev.staticRoutes), ip.dstIp);
      if (route) {
        egressPortId = route.egressPortId;
        nextHopIp = route.nextHopIp ?? ip.dstIp;
      } else {
        const gwIface = dev.interfaces.find((i) => i.defaultGateway);
        if (!gwIface || !gwIface.defaultGateway) {
          this.recordDrop(
            packet,
            dev.id,
            dev.interfaces[0]?.portId,
            undefined,
            'NO_GATEWAY',
            `${dev.name} cannot reach remote subnet ${ip.dstIp} because no default gateway or matching static route is configured.`,
          );
          return;
        }
        egressPortId = gwIface.portId;
        nextHopIp = gwIface.defaultGateway;
      }
    } else {
      const gwIface = dev.interfaces.find((i) => i.defaultGateway);
      if (!gwIface || !gwIface.defaultGateway) {
        this.recordDrop(
          packet,
          dev.id,
          dev.interfaces[0]?.portId,
          undefined,
          'NO_GATEWAY',
          `${dev.name} cannot reach remote subnet ${ip.dstIp} because no default gateway is configured.`,
        );
        return;
      }
      egressPortId = gwIface.portId;
      nextHopIp = gwIface.defaultGateway;
    }

    const egressPort = this.getPort(dev, egressPortId);
    if (!egressPort) return;
    packet.frame.srcMac = egressPort.mac;
    this.resolveArpAndSend(dev, egressPortId, nextHopIp, packet);
  }

  private resolveArpAndSend(
    dev: DeviceNode,
    egressPortId: string,
    nextHopIp: string,
    packet: PacketRecord,
  ): void {
    // Verify the port actually has a live link before doing ARP so students get an immediate clear drop.
    const attachment = this.findLinkByPort(dev.id, egressPortId);
    if (!attachment) {
      this.recordDrop(
        packet,
        dev.id,
        egressPortId,
        undefined,
        'NO_LINK',
        `${dev.name}:${egressPortId} has no cable plugged in. Connect a link first.`,
      );
      return;
    }
    if (!attachment.link.up) {
      this.recordDrop(
        packet,
        dev.id,
        egressPortId,
        attachment.link.id,
        'LINK_DOWN',
        `Link ${attachment.link.label} is DOWN (cut or disabled). Repair or route around it.`,
        attachment.peer.deviceId,
        attachment.peer.portId,
      );
      return;
    }

    const wifiInfo = this.getWifiLinkInfo(attachment.link);
    if (
      wifiInfo &&
      (wifiInfo.clientDev.type === 'pc' || wifiInfo.clientDev.type === 'server') &&
      wifiInfo.distance > wifiInfo.radius
    ) {
      this.recordDrop(
        packet,
        dev.id,
        egressPortId,
        attachment.link.id,
        'OUT_OF_RANGE',
        `${wifiInfo.clientDev.name} is ${wifiInfo.distance.toFixed(1)} units from Wi-Fi AP ${wifiInfo.apDev.name} (coverage radius ${wifiInfo.radius.toFixed(1)} units). Move the client closer or widen wifiRadius.`,
        attachment.peer.deviceId,
        attachment.peer.portId,
      );
      return;
    }

    const table = this.arpTables.get(dev.id);
    const cached = table?.get(nextHopIp);
    if (cached) {
      packet.frame.dstMac = cached.mac;
      this.enqueueTx(dev.id, egressPortId, packet, nextHopIp);
      return;
    }

    // Buffer packet waiting for ARP resolution
    let devPending = this.pendingArp.get(dev.id);
    if (!devPending) {
      devPending = new Map();
      this.pendingArp.set(dev.id, devPending);
    }
    const existing = devPending.get(nextHopIp);
    if (existing) {
      if (existing.packets.length < WIRE_CONSTANTS.ARP_MAX_PENDING_PER_IP) {
        existing.packets.push(packet);
      } else {
        this.recordDrop(
          packet,
          dev.id,
          egressPortId,
          attachment.link.id,
          'ARP_UNRESOLVED',
          `${dev.name} ARP queue for ${nextHopIp} is full while waiting for a reply.`,
        );
      }
      return;
    }

    const expiresAtMs = this.virtualTimeMs + WIRE_CONSTANTS.ARP_TIMEOUT_MS;
    devPending.set(nextHopIp, {
      packets: [packet],
      portId: egressPortId,
      expiresAtMs,
    });
    this.queue.push(expiresAtMs, {
      type: 'ARP_TIMEOUT',
      deviceId: dev.id,
      targetIp: nextHopIp,
      expiresAtMs,
    });

    const senderIface = dev.interfaces.find((i) => i.portId === egressPortId);
    const senderPort = this.getPort(dev, egressPortId);
    if (!senderIface || !senderPort) return;

    const arpFrame: PacketRecord = {
      id: `pkt-${this.nextPacketNum++}`,
      flowId: packet.flowId,
      protocol: 'ARP',
      frame: {
        srcMac: senderPort.mac,
        dstMac: BROADCAST_MAC,
        ethertype: '0x0806',
        wireBytes: WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      },
      arp: {
        op: 'REQUEST',
        senderMac: senderPort.mac,
        senderIp: senderIface.ip,
        targetMac: '00:00:00:00:00:00',
        targetIp: nextHopIp,
      },
      transport: {
        kind: 'NONE',
        label: `ARP Request: who has ${nextHopIp}?`,
      },
      app: {
        summary: `ARP Request asking who owns ${nextHopIp}`,
      },
      payloadBytes: WIRE_CONSTANTS.ARP_MESSAGE_BYTES,
      wireBytes: WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
      createdAtMs: this.virtualTimeMs,
      hopCount: 0,
      originDeviceId: dev.id,
      l2VisitedHops: 0,
      probeId: packet.probeId,
      originSentAtMs: this.virtualTimeMs,
      colorTag: 'arp',
    };
    this.totalPacketsGenerated += 1;
    this.emitTrace({
      kind: 'ARP_REQUEST',
      packet: arpFrame,
      deviceId: dev.id,
      portId: egressPortId,
      nextHopIp,
      layersTouched: ['L2'],
      explanation: `${dev.name} needs the MAC for next hop ${nextHopIp}${packet.ip && packet.ip.dstIp !== nextHopIp ? ` (to reach end-to-end ${packet.ip.dstIp})` : ''}, so it broadcasts an ARP Request.`,
      isEndpointView: true,
    });
    this.enqueueTx(dev.id, egressPortId, arpFrame, nextHopIp);
  }

  private handleArpTimeout(deviceId: string, targetIp: string, expiresAtMs: number): void {
    const devPending = this.pendingArp.get(deviceId);
    const bucket = devPending?.get(targetIp);
    if (!bucket || bucket.expiresAtMs !== expiresAtMs) return;
    devPending!.delete(targetIp);
    const dev = this.getDevice(deviceId);
    for (const pkt of bucket.packets) {
      this.recordDrop(
        pkt,
        deviceId,
        bucket.portId,
        undefined,
        'ARP_UNRESOLVED',
        `${dev?.name ?? deviceId} received no ARP reply for next hop ${targetIp} after ${WIRE_CONSTANTS.ARP_TIMEOUT_MS} ms. Check cabling, switch/router links, and IP/gateway settings.`,
      );
    }
  }

  private learnArp(deviceId: string, ip: string, mac: string, portId: string, packet: PacketRecord): void {
    let table = this.arpTables.get(deviceId);
    if (!table) {
      table = new Map();
      this.arpTables.set(deviceId, table);
    }
    const existing = table.get(ip);
    const changed = !existing || existing.mac !== mac || existing.portId !== portId;
    table.set(ip, { ip, mac, portId, learnedAtMs: this.virtualTimeMs });

    if (changed) {
      const dev = this.getDevice(deviceId);
      this.emitTrace({
        kind: 'ARP_LEARN',
        packet,
        deviceId,
        portId,
        nextHopIp: ip,
        nextHopMac: mac,
        layersTouched: ['L2'],
        explanation: `${dev?.name ?? deviceId} cached ARP entry ${ip} → ${mac} on ${portId}.`,
        isEndpointView: true,
      });
    }

    const devPending = this.pendingArp.get(deviceId);
    const bucket = devPending?.get(ip);
    if (bucket) {
      devPending!.delete(ip);
      for (const waiting of bucket.packets) {
        waiting.frame.dstMac = mac;
        this.enqueueTx(deviceId, bucket.portId, waiting, ip);
      }
    }
  }

  private getWifiLinkInfo(link: Link): {
    apDev: DeviceNode;
    clientDev: DeviceNode;
    distance: number;
    radius: number;
    rateBps: number;
  } | null {
    const devA = this.getDevice(link.a.deviceId);
    const devB = this.getDevice(link.b.deviceId);
    if (!devA || !devB) return null;
    const portA = this.getPort(devA, link.a.portId);
    const portB = this.getPort(devB, link.b.portId);
    let apDev: DeviceNode | undefined;
    let clientDev: DeviceNode | undefined;
    if (devA.type === 'ap' && (link.a.portId === 'wlan0' || portA?.kind === 'wifi')) {
      apDev = devA;
      clientDev = devB;
    } else if (devB.type === 'ap' && (link.b.portId === 'wlan0' || portB?.kind === 'wifi')) {
      apDev = devB;
      clientDev = devA;
    }
    if (!apDev || !clientDev) return null;
    const radius = apDev.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS;
    const distance = Math.hypot(apDev.position.x - clientDev.position.x, apDev.position.z - clientDev.position.z);
    const ratio = radius > 0 ? distance / radius : Infinity;
    const rateBps = ratio <= 0.5 ? 54_000_000 : ratio <= 0.8 ? 24_000_000 : 6_000_000;
    return { apDev, clientDev, distance, radius, rateBps };
  }

  private enqueueTx(
    fromDeviceId: string,
    fromPortId: string,
    packet: PacketRecord,
    nextHopIp?: string,
  ): void {
    const attachment = this.findLinkByPort(fromDeviceId, fromPortId);
    if (!attachment) {
      this.recordDrop(packet, fromDeviceId, fromPortId, undefined, 'NO_LINK', `Port ${fromDeviceId}:${fromPortId} is not connected to a cable.`);
      return;
    }
    const { link, dir, peer } = attachment;
    const state = this.linkStates.get(link.id);
    if (!state) return;
    const dirState = state[dir];

    if (!link.up) {
      dirState.droppedPackets += 1;
      addDropReason(dirState.dropsByReason, 'LINK_DOWN');
      this.recordDrop(
        packet,
        fromDeviceId,
        fromPortId,
        link.id,
        'LINK_DOWN',
        `Link ${link.label} is DOWN. Repair or reroute to deliver this packet.`,
        peer.deviceId,
        peer.portId,
      );
      return;
    }

    const wifiInfo = this.getWifiLinkInfo(link);
    if (wifiInfo && (wifiInfo.clientDev.type === 'pc' || wifiInfo.clientDev.type === 'server') && wifiInfo.distance > wifiInfo.radius) {
      dirState.droppedPackets += 1;
      addDropReason(dirState.dropsByReason, 'OUT_OF_RANGE');
      this.recordDrop(
        packet,
        fromDeviceId,
        fromPortId,
        link.id,
        'OUT_OF_RANGE',
        `${wifiInfo.clientDev.name} is ${wifiInfo.distance.toFixed(1)} units from Wi-Fi AP ${wifiInfo.apDev.name} (coverage radius ${wifiInfo.radius.toFixed(1)} units). Move the client closer or widen wifiRadius.`,
        peer.deviceId,
        peer.portId,
      );
      return;
    }

    const wireCopy: PacketRecord = cloneTopology(packet);

    if (this.virtualTimeMs >= dirState.txBusyUntilMs && dirState.queue.length === 0) {
      this.startSerialization(link, dir, dirState, wireCopy, 0, nextHopIp);
      return;
    }

    if (dirState.queue.length >= link.queueCapacityPackets) {
      dirState.droppedPackets += 1;
      addDropReason(dirState.dropsByReason, 'QUEUE_FULL');
      this.recordDrop(
        wireCopy,
        fromDeviceId,
        fromPortId,
        link.id,
        'QUEUE_FULL',
        `Drop-tail queue full on ${link.label} (${dirState.queue.length}/${link.queueCapacityPackets} packets) at ${formatBps(link.bandwidthBps)}. Upgrade link capacity or reduce competing load.`,
        peer.deviceId,
        peer.portId,
        dirState.queue.length,
        link.queueCapacityPackets,
      );
      return;
    }

    dirState.queue.push({ packet: wireCopy, enqueuedAtMs: this.virtualTimeMs });
    this.emitTrace({
      kind: 'ENQUEUED',
      packet: wireCopy,
      deviceId: fromDeviceId,
      portId: fromPortId,
      linkId: link.id,
      fromDeviceId,
      fromPortId,
      toDeviceId: peer.deviceId,
      toPortId: peer.portId,
      nextHopIp,
      nextHopMac: wireCopy.frame.dstMac,
      layersTouched: ['L1', 'L2'],
      explanation: `Queued on ${link.label} (${dirState.queue.length}/${link.queueCapacityPackets}) waiting for serializer busy until ${(dirState.txBusyUntilMs / 1000).toFixed(3)} s.`,
      queueDepthAfter: dirState.queue.length,
      queueCapacity: link.queueCapacityPackets,
      isEndpointView: false,
    });
  }

  private startSerialization(
    link: Link,
    dir: DirKey,
    dirState: DirState,
    packet: PacketRecord,
    queueWaitMs: number,
    nextHopIp?: string,
  ): void {
    const from = dir === 'aToB' ? link.a : link.b;
    const to = dir === 'aToB' ? link.b : link.a;
    const wifiInfo = this.getWifiLinkInfo(link);
    const effectiveBps = wifiInfo ? Math.min(link.bandwidthBps, wifiInfo.rateBps) : link.bandwidthBps;
    const serializationMs = ((packet.wireBytes * 8) / effectiveBps) * 1000;
    const propagationMs = link.propagationDelayMs;
    const departTimeMs = this.virtualTimeMs;
    const txEndTimeMs = departTimeMs + serializationMs;
    const arriveTimeMs = txEndTimeMs + propagationMs;

    dirState.txBusyUntilMs = txEndTimeMs;
    dirState.sentPackets += 1;

    const wifiNote = wifiInfo
      ? ` [Simplified Wi-Fi rate: ${formatBps(effectiveBps)} at ${wifiInfo.distance.toFixed(1)}/${wifiInfo.radius.toFixed(1)} units]`
      : '';

    const txEvent = this.emitTrace({
      kind: 'TX_START',
      packet,
      deviceId: from.deviceId,
      portId: from.portId,
      linkId: link.id,
      fromDeviceId: from.deviceId,
      fromPortId: from.portId,
      toDeviceId: to.deviceId,
      toPortId: to.portId,
      departTimeMs,
      arriveTimeMs,
      nextHopIp,
      nextHopMac: packet.frame.dstMac,
      layersTouched: ['L1'],
      explanation: `Serializing ${packet.wireBytes} B wire frame (${packet.payloadBytes} B payload) on ${link.label} at ${formatBps(effectiveBps)}: ${serializationMs.toFixed(2)} ms serialization + ${propagationMs.toFixed(2)} ms propagation.${wifiNote}`,
      serializationMs,
      propagationMs,
      queueWaitMs,
      queueDepthAfter: dirState.queue.length,
      queueCapacity: link.queueCapacityPackets,
      isEndpointView: false,
    });

    this.activeTransits.set(txEvent.id, {
      eventId: txEvent.id,
      packetId: packet.id,
      flowId: packet.flowId,
      protocol: packet.protocol,
      colorTag: packet.colorTag,
      linkId: link.id,
      fromDeviceId: from.deviceId,
      fromPortId: from.portId,
      toDeviceId: to.deviceId,
      toPortId: to.portId,
      departTimeMs,
      arriveTimeMs,
      wireBytes: packet.wireBytes,
      payloadBytes: packet.payloadBytes,
      label: packet.transport.label,
      isEncryptedTeachingModel: packet.app?.isEncryptedTeachingModel,
    });

    this.queue.push(txEndTimeMs, {
      type: 'TX_COMPLETE',
      linkId: link.id,
      dir,
      packetId: packet.id,
    });

    this.queue.push(arriveTimeMs, {
      type: 'RX_ARRIVE',
      linkId: link.id,
      dir,
      fromDeviceId: from.deviceId,
      fromPortId: from.portId,
      toDeviceId: to.deviceId,
      toPortId: to.portId,
      departTimeMs,
      arriveTimeMs,
      packet,
    });
  }

  private handleTxComplete(linkId: string, dir: DirKey): void {
    const link = this.getLink(linkId);
    const state = this.linkStates.get(linkId);
    if (!link || !state || !link.up) return;
    const dirState = state[dir];
    if (dirState.queue.length === 0) return;
    const next = dirState.queue.shift()!;
    const queueWaitMs = Math.max(0, this.virtualTimeMs - next.enqueuedAtMs);
    this.startSerialization(link, dir, dirState, next.packet, queueWaitMs);
  }

  private handleRxArrive(ev: Extract<SimEvent, { type: 'RX_ARRIVE' }>): void {
    // Clear active transit matching this packet/link/depart time.
    for (const [key, tr] of this.activeTransits.entries()) {
      if (tr.packetId === ev.packet.id && tr.linkId === ev.linkId && tr.departTimeMs === ev.departTimeMs) {
        this.activeTransits.delete(key);
        break;
      }
    }

    const link = this.getLink(ev.linkId);
    const state = this.linkStates.get(ev.linkId);
    if (!link || !link.up || !state) {
      if (state) {
        const dirState = state[ev.dir];
        dirState.droppedPackets += 1;
        addDropReason(dirState.dropsByReason, 'LINK_DOWN');
      }
      this.recordDrop(
        ev.packet,
        ev.toDeviceId,
        ev.toPortId,
        ev.linkId,
        'LINK_DOWN',
        'Link went down before frame finished arriving.',
      );
      return;
    }

    const dirState = state[ev.dir];
    dirState.deliveredPackets += 1;
    dirState.cumulativeWireBytes += ev.packet.wireBytes;
    dirState.cumulativePayloadBytes += ev.packet.payloadBytes;
    dirState.intervalSamples.push({
      timeMs: this.virtualTimeMs,
      wireBytes: ev.packet.wireBytes,
      payloadBytes: ev.packet.payloadBytes,
    });
    pruneSamples(dirState.intervalSamples, this.virtualTimeMs);

    const dev = this.getDevice(ev.toDeviceId);
    if (!dev) return;

    const packet = cloneTopology(ev.packet);
    packet.hopCount += 1;

    // Record probe forwarding path progression (exclude bystander hosts that only overhear floods)
    if (packet.probeId) {
      const probe = this.probes.get(packet.probeId);
      const isIntendedHost =
        isHostLikeType(dev.type) &&
        Boolean(packet.ip && dev.interfaces.some((i) => i.ip === packet.ip!.dstIp));
      const isDhcpServerHit = packet.protocol === 'DHCP' && dev.type === 'dhcp';
      if (probe && !packet.isReply && packet.protocol !== 'ARP') {
        if (!isHostLikeType(dev.type) || isIntendedHost || isDhcpServerHit) {
          if (!probe.hopLinks.includes(ev.linkId)) probe.hopLinks.push(ev.linkId);
          if (!probe.hopDevices.includes(dev.id)) probe.hopDevices.push(dev.id);
        }
      }
    }

    this.emitTrace({
      kind: 'RX_ARRIVE',
      packet,
      deviceId: dev.id,
      portId: ev.toPortId,
      linkId: ev.linkId,
      fromDeviceId: ev.fromDeviceId,
      fromPortId: ev.fromPortId,
      toDeviceId: ev.toDeviceId,
      toPortId: ev.toPortId,
      departTimeMs: ev.departTimeMs,
      arriveTimeMs: ev.arriveTimeMs,
      layersTouched: dev.type === 'hub' ? ['L1'] : ['L1', 'L2'],
      explanation: `${dev.name}:${ev.toPortId} received frame from ${ev.fromDeviceId}:${ev.fromPortId}.`,
      isEndpointView: isHostLikeType(dev.type),
    });

    if (dev.type === 'hub') {
      this.handleHubReceive(dev, ev.toPortId, packet);
    } else if (dev.type === 'switch') {
      this.handleSwitchReceive(dev, ev.toPortId, packet);
    } else if (dev.type === 'ap') {
      this.handleApReceive(dev, ev.toPortId, packet);
    } else if (dev.type === 'firewall') {
      this.handleFirewallReceive(dev, ev.toPortId, packet);
    } else if (dev.type === 'router') {
      this.handleRouterReceive(dev, ev.toPortId, packet);
    } else {
      this.handleHostReceive(dev, ev.toPortId, packet);
    }
  }

  private handleApReceive(ap: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    packet.l2VisitedHops += 1;
    if (packet.l2VisitedHops > 16) {
      this.recordDrop(
        packet,
        ap.id,
        ingressPortId,
        undefined,
        'LOOP_GUARD',
        `${ap.name} dropped frame after 16 L2 hops (loop guard).`,
      );
      return;
    }

    const targets = ap.ports.filter((p) => p.id !== ingressPortId && this.isPortConnected(ap.id, p.id));
    if (targets.length === 0) return;

    const radius = ap.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS;
    this.emitTrace({
      kind: 'FORWARD_UNICAST',
      packet,
      deviceId: ap.id,
      portId: targets[0].id,
      layersTouched: ['L1', 'L2'],
      explanation: `Wi-Fi AP ${ap.name} [simplified L2 bridge — radius ${radius.toFixed(1)} units, distance-to-rate model] bridged frame from ${ingressPortId} → ${targets.map((t) => t.id).join(', ')}.`,
      isEndpointView: false,
    });

    targets.forEach((port, idx) => {
      const branch = cloneTopology(packet);
      if (targets.length > 1 && idx > 0) {
        branch.id = `${packet.id}-ap${idx}`;
      }
      this.enqueueTx(ap.id, port.id, branch);
    });
  }

  private matchesAclRule(rule: AclRule, packet: PacketRecord): boolean {
    if (!rule.enabled || !packet.ip) return false;
    if (!matchesPrefix(packet.ip.srcIp, rule.srcPrefix, rule.srcPrefixLength)) return false;
    if (!matchesPrefix(packet.ip.dstIp, rule.dstPrefix, rule.dstPrefixLength)) return false;
    if (rule.protocol === 'ICMP' && packet.ip.protocol !== 'ICMP') return false;
    if (rule.protocol === 'TCP_MODEL' && packet.ip.protocol !== 'TCP_MODEL') return false;
    if (rule.protocol === 'UDP' && packet.ip.protocol !== 'UDP') return false;
    if (
      rule.protocol === 'DNS' &&
      packet.protocol !== 'DNS' &&
      !(packet.ip.protocol === 'UDP' && (packet.transport.dstPort === 53 || packet.transport.srcPort === 53))
    ) {
      return false;
    }
    if (rule.dstPort !== undefined && packet.transport.dstPort !== rule.dstPort) return false;
    return true;
  }

  private handleFirewallReceive(fw: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    packet.l2VisitedHops += 1;
    if (packet.l2VisitedHops > 16) {
      this.recordDrop(
        packet,
        fw.id,
        ingressPortId,
        undefined,
        'LOOP_GUARD',
        `${fw.name} dropped frame after 16 L2 hops (loop guard).`,
      );
      return;
    }

    const ingressPort = this.getPort(fw, ingressPortId);
    const ingressIface = fw.interfaces.find((i) => i.portId === ingressPortId);
    if (!ingressPort) return;

    // Handle ARP destined for firewall's own interface if configured; otherwise bridge ARP transparently.
    if (packet.protocol === 'ARP' && packet.arp) {
      if (ingressIface && packet.arp.targetIp === ingressIface.ip) {
        this.handleArpPacket(fw, ingressPort, ingressIface.ip, packet);
        return;
      }
      const otherPorts = fw.ports.filter((p) => p.id !== ingressPortId && this.isPortConnected(fw.id, p.id));
      otherPorts.forEach((port, idx) => {
        const branch = cloneTopology(packet);
        if (otherPorts.length > 1 && idx > 0) branch.id = `${packet.id}-fw${idx}`;
        this.enqueueTx(fw.id, port.id, branch);
      });
      return;
    }

    const ip = packet.ip;
    if (ip) {
      const localIface = fw.interfaces.find((i) => i.ip === ip.dstIp);
      if (localIface) {
        this.handleHostDelivery(fw, ingressPortId, packet);
        return;
      }

      // Evaluate ordered ACL rules (first match wins; default policy allow).
      for (const rule of fw.aclRules ?? []) {
        if (!this.matchesAclRule(rule, packet)) continue;
        if (rule.action === 'deny') {
          if (packet.probeId && packet.protocol !== 'ARP') {
            const probe = this.probes.get(packet.probeId);
            if (probe && !probe.success) {
              probe.blockedByAclRule = rule.label;
            }
          }
          this.recordDrop(
            packet,
            fw.id,
            ingressPortId,
            undefined,
            'ACL_DENY',
            `Firewall ${fw.name} blocked ${ip.srcIp} → ${ip.dstIp} (${packet.transport.label}) by ACL rule "${rule.label}".`,
            undefined,
            undefined,
            undefined,
            undefined,
            'ACL_BLOCKED',
          );
          return;
        }
        // First match was 'allow' — stop scanning further rules.
        break;
      }
    }

    // Routed mode if packet specifically targets firewall's own MAC and firewall has L3 interfaces configured.
    if (ip && ingressIface && packet.frame.dstMac === ingressPort.mac && fw.interfaces.length >= 2) {
      this.handleRouterReceive(fw, ingressPortId, packet);
      return;
    }

    // Default inline bump-in-the-wire L2/L3 filter forwarding between eth0 <-> eth1.
    const egressPorts = fw.ports.filter((p) => p.id !== ingressPortId && this.isPortConnected(fw.id, p.id));
    if (egressPorts.length === 0) {
      this.recordDrop(
        packet,
        fw.id,
        ingressPortId,
        undefined,
        'NO_LINK',
        `Firewall ${fw.name} has no cable plugged into its other port to forward traffic.`,
      );
      return;
    }

    this.emitTrace({
      kind: 'FORWARD_UNICAST',
      packet,
      deviceId: fw.id,
      portId: egressPorts[0].id,
      layersTouched: ['L2', 'L3', 'L4'],
      explanation: `Firewall ${fw.name} inspected ${ip ? `${ip.srcIp} → ${ip.dstIp} (${packet.transport.label})` : 'frame'} — allowed by ACL policy (first match wins, default allow).`,
      isEndpointView: false,
    });
    this.enqueueTx(fw.id, egressPorts[0].id, packet);
  }

  private handleHubReceive(hub: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    packet.l2VisitedHops += 1;
    if (packet.l2VisitedHops > 16) {
      this.recordDrop(
        packet,
        hub.id,
        ingressPortId,
        undefined,
        'LOOP_GUARD',
        `${hub.name} dropped frame after 16 L2 hops (loop guard — STP not enabled in v1 model).`,
      );
      return;
    }

    const targets = hub.ports.filter((p) => p.id !== ingressPortId && this.isPortConnected(hub.id, p.id));
    if (targets.length === 0) return;

    if (packet.probeId && packet.protocol !== 'ARP') {
      const probe = this.probes.get(packet.probeId);
      if (probe && targets.length > 1) probe.sawHubFlood = true;
    }

    this.emitTrace({
      kind: 'FORWARD_FLOOD',
      packet,
      deviceId: hub.id,
      portId: ingressPortId,
      layersTouched: ['L1'],
      explanation: `HUB ${hub.name} operates at L1 only — it has NO MAC table, so it repeats this signal out all ${targets.length} other connected ports (even for unicast frames).`,
      isEndpointView: false,
    });

    targets.forEach((port, idx) => {
      const branch = cloneTopology(packet);
      if (targets.length > 1 && idx > 0) {
        branch.id = `${packet.id}-h${idx}`;
      }
      this.enqueueTx(hub.id, port.id, branch);
    });
  }

  private handleSwitchReceive(sw: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    packet.l2VisitedHops += 1;
    if (packet.l2VisitedHops > 16) {
      this.recordDrop(
        packet,
        sw.id,
        ingressPortId,
        undefined,
        'LOOP_GUARD',
        `${sw.name} dropped frame after 16 L2 hops (loop guard — Spanning Tree Protocol is planned in roadmap; avoid unsegmented switch loops).`,
      );
      return;
    }

    // 1. Learn source MAC address on ingress port
    if (packet.frame.srcMac !== BROADCAST_MAC) {
      let table = this.macTables.get(sw.id);
      if (!table) {
        table = new Map();
        this.macTables.set(sw.id, table);
      }
      const existing = table.get(packet.frame.srcMac);
      const changed = !existing || existing.portId !== ingressPortId;
      table.set(packet.frame.srcMac, {
        mac: packet.frame.srcMac,
        portId: ingressPortId,
        learnedAtMs: this.virtualTimeMs,
        expiresAtMs: this.virtualTimeMs + WIRE_CONSTANTS.MAC_AGING_MS,
      });
      if (changed) {
        this.emitTrace({
          kind: 'MAC_LEARN',
          packet,
          deviceId: sw.id,
          portId: ingressPortId,
          layersTouched: ['L2'],
          explanation: `${sw.name} learned MAC ${packet.frame.srcMac} lives behind ${ingressPortId}.`,
          isEndpointView: false,
        });
      }
    }

    const otherPorts = sw.ports.filter((p) => p.id !== ingressPortId && this.isPortConnected(sw.id, p.id));
    if (otherPorts.length === 0) return;

    // 2. Broadcast or unknown unicast -> flood
    const table = this.macTables.get(sw.id);
    const known =
      packet.frame.dstMac !== BROADCAST_MAC ? table?.get(packet.frame.dstMac) : undefined;
    const isFresh = known && known.expiresAtMs > this.virtualTimeMs;

    if (packet.frame.dstMac === BROADCAST_MAC || !isFresh) {
      const reason =
        packet.frame.dstMac === BROADCAST_MAC
          ? 'Broadcast frame (ff:ff:ff:ff:ff:ff) — switch floods all other connected ports.'
          : `Unknown unicast MAC ${packet.frame.dstMac} — switch floods until it learns the destination port.`;
      this.emitTrace({
        kind: 'FORWARD_FLOOD',
        packet,
        deviceId: sw.id,
        portId: ingressPortId,
        layersTouched: ['L1', 'L2'],
        explanation: `${sw.name}: ${reason}`,
        isEndpointView: false,
      });
      otherPorts.forEach((port, idx) => {
        const branch = cloneTopology(packet);
        if (otherPorts.length > 1 && idx > 0) {
          branch.id = `${packet.id}-s${idx}`;
        }
        this.enqueueTx(sw.id, port.id, branch);
      });
      return;
    }

    // 3. Known unicast
    if (known.portId === ingressPortId) {
      // Destination resides on same port segment; switch filters.
      return;
    }
    if (!this.isPortConnected(sw.id, known.portId)) {
      return;
    }

    if (packet.probeId && packet.protocol !== 'ARP') {
      const probe = this.probes.get(packet.probeId);
      if (probe) probe.sawSwitchUnicast = true;
    }

    this.emitTrace({
      kind: 'FORWARD_UNICAST',
      packet,
      deviceId: sw.id,
      portId: known.portId,
      layersTouched: ['L1', 'L2'],
      explanation: `${sw.name} matched MAC ${packet.frame.dstMac} → ${known.portId} and unicasted only out that port.`,
      isEndpointView: false,
    });
    this.enqueueTx(sw.id, known.portId, packet);
  }

  private handleRouterReceive(router: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    const ingressPort = this.getPort(router, ingressPortId);
    const ingressIface = router.interfaces.find((i) => i.portId === ingressPortId);
    if (!ingressPort) return;

    // L2 destination check
    if (packet.frame.dstMac !== ingressPort.mac && packet.frame.dstMac !== BROADCAST_MAC) {
      this.recordDrop(
        packet,
        router.id,
        ingressPortId,
        undefined,
        'WRONG_L2_DEST',
        `${router.name}:${ingressPortId} discarded frame because destination MAC ${packet.frame.dstMac} does not match ${ingressPort.mac}.`,
      );
      return;
    }

    if (packet.protocol === 'ARP' && packet.arp) {
      if (ingressIface) {
        this.handleArpPacket(router, ingressPort, ingressIface.ip, packet);
      }
      return;
    }

    const ip = packet.ip;
    if (!ip) return;

    // Do not forward L2 limited broadcasts (e.g. DHCP DISCOVER/REQUEST) across routers.
    if (ip.dstIp === '255.255.255.255') {
      return;
    }

    // Addressed to one of this router's own interfaces?
    const localIface = router.interfaces.find((i) => i.ip === ip.dstIp);
    if (localIface) {
      this.handleHostDelivery(router, ingressPortId, packet);
      return;
    }

    // L3 routing: decrement TTL and lookup longest prefix match
    ip.ttl -= 1;
    if (ip.ttl <= 0) {
      this.recordDrop(
        packet,
        router.id,
        ingressPortId,
        undefined,
        'TTL_EXPIRED',
        `${router.name} dropped packet because IPv4 TTL reached 0 (routing loop guard).`,
      );
      return;
    }

    const routingTable = buildRoutingTable(router.interfaces, router.staticRoutes);
    const route = lookupLongestPrefix(routingTable, ip.dstIp);
    if (!route) {
      this.recordDrop(
        packet,
        router.id,
        ingressPortId,
        undefined,
        'NO_ROUTE',
        `${router.name} has no route to ${ip.dstIp} in its routing table.`,
      );
      return;
    }

    const egressPort = this.getPort(router, route.egressPortId);
    if (!egressPort) return;
    const nextHopIp = route.nextHopIp ?? ip.dstIp;

    if (packet.probeId) {
      const probe = this.probes.get(packet.probeId);
      if (probe) probe.sawRouterHop = true;
    }

    const forwarded = cloneTopology(packet);
    forwarded.frame.srcMac = egressPort.mac;
    forwarded.l2VisitedHops = 0;

    this.emitTrace({
      kind: 'FORWARD_ROUTE',
      packet: forwarded,
      deviceId: router.id,
      portId: route.egressPortId,
      nextHopIp,
      layersTouched: ['L1', 'L2', 'L3'],
      explanation: `Router ${router.name} kept end-to-end IP ${ip.srcIp} → ${ip.dstIp} (TTL now ${ip.ttl}), matched ${route.prefix}/${route.prefixLength} out ${egressPort.name}, and will rewrite Layer-2 MACs for next hop ${nextHopIp}.`,
      isEndpointView: false,
    });

    this.resolveArpAndSend(router, route.egressPortId, nextHopIp, forwarded);
  }

  private handleHostReceive(host: DeviceNode, ingressPortId: string, packet: PacketRecord): void {
    const port = this.getPort(host, ingressPortId);
    const iface = host.interfaces.find((i) => i.portId === ingressPortId);
    if (!port) return;

    if (packet.frame.dstMac !== port.mac && packet.frame.dstMac !== BROADCAST_MAC) {
      this.emitTrace({
        kind: 'DROPPED',
        packet,
        deviceId: host.id,
        portId: ingressPortId,
        layersTouched: ['L2'],
        dropReason: 'WRONG_L2_DEST',
        explanation: `${host.name} overheard a frame meant for MAC ${packet.frame.dstMac} (not its own ${port.mac}) and discarded it at Layer 2. (Classic Hub flooding symptom!)`,
        isEndpointView: false,
      });
      return;
    }

    if (packet.protocol === 'ARP' && packet.arp) {
      if (iface) {
        this.handleArpPacket(host, port, iface.ip, packet);
      }
      return;
    }

    // DHCP rides broadcast UDP before a host has an IPv4 address configured.
    if (packet.protocol === 'DHCP' && packet.dhcp) {
      this.handleDhcpPacket(host, port, packet);
      return;
    }

    if (!packet.ip || !iface || packet.ip.dstIp !== iface.ip) {
      return;
    }

    this.handleHostDelivery(host, ingressPortId, packet);
  }

  private allocateDhcpIp(server: DeviceNode, clientMac: string): DhcpLease | undefined {
    const pool = server.dhcpPool;
    if (!pool || !isValidIpv4(pool.startIp) || !isValidIpv4(pool.endIp) || !isValidIpv4(pool.gateway)) {
      return undefined;
    }
    let map = this.dhcpLeases.get(server.id);
    if (!map) {
      map = new Map();
      this.dhcpLeases.set(server.id, map);
    }
    const existing = map.get(clientMac);
    if (existing) {
      return existing;
    }
    const used = new Set<string>();
    for (const lease of map.values()) used.add(lease.ip);
    for (const iface of server.interfaces) used.add(iface.ip);
    used.add(pool.gateway);

    const start = ipv4ToInt(pool.startIp);
    const end = ipv4ToInt(pool.endIp);
    if (start > end) return undefined;
    for (let addr = start; addr <= end; addr += 1) {
      const candidate = intToIpv4(addr);
      if (!used.has(candidate)) {
        const lease: DhcpLease = {
          mac: clientMac,
          ip: candidate,
          gateway: pool.gateway,
          dnsIp: pool.dnsIp,
          leasedAtMs: this.virtualTimeMs,
        };
        map.set(clientMac, lease);
        return lease;
      }
    }
    return undefined;
  }

  private handleDhcpPacket(host: DeviceNode, port: Port, packet: PacketRecord): void {
    const dhcp = packet.dhcp;
    if (!dhcp) return;

    // Server side: handle DISCOVER and REQUEST on DHCP servers.
    if (dhcp.op === 'DISCOVER' && host.type === 'dhcp') {
      const serverIface = host.interfaces.find((i) => i.portId === port.id) ?? host.interfaces[0];
      const pool = host.dhcpPool;
      if (!serverIface || !pool) return;
      const lease = this.allocateDhcpIp(host, dhcp.clientMac);
      if (!lease) {
        this.recordDrop(
          packet,
          host.id,
          port.id,
          undefined,
          'NO_ROUTE',
          `DHCP server ${host.name} has no free addresses left in pool ${pool.startIp}–${pool.endIp}.`,
        );
        return;
      }
      const payloadBytes = 244;
      const wireBytes = Math.max(
        WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
          WIRE_CONSTANTS.IPV4_HEADER_BYTES +
          WIRE_CONSTANTS.UDP_HEADER_BYTES +
          payloadBytes,
      );
      const offer: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'DHCP',
        frame: {
          srcMac: port.mac,
          dstMac: dhcp.clientMac,
          ethertype: '0x0800',
          wireBytes,
        },
        ip: {
          srcIp: serverIface.ip,
          dstIp: '255.255.255.255',
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'UDP',
          payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
        },
        dhcp: {
          op: 'OFFER',
          clientMac: dhcp.clientMac,
          offeredIp: lease.ip,
          gateway: lease.gateway,
          dnsIp: lease.dnsIp,
          prefixLength: pool.prefixLength,
        },
        transport: {
          kind: 'UDP',
          srcPort: WIRE_CONSTANTS.DHCP_SERVER_PORT,
          dstPort: WIRE_CONSTANTS.DHCP_CLIENT_PORT,
          seq: 2,
          label: `DHCP OFFER ${lease.ip}/${pool.prefixLength}`,
        },
        app: {
          summary: `DHCP OFFER ${lease.ip}/${pool.prefixLength} (gw ${lease.gateway}${lease.dnsIp ? `, dns ${lease.dnsIp}` : ''})`,
        },
        payloadBytes,
        wireBytes,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        isReply: true,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'dhcp',
      };
      this.totalPacketsGenerated += 1;
      this.emitTrace({
        kind: 'DHCP_OFFER',
        packet: offer,
        deviceId: host.id,
        portId: port.id,
        layersTouched: ['L2', 'L3', 'L4', 'L7'],
        explanation: `DHCP server ${host.name} offered ${lease.ip}/${pool.prefixLength} (gw ${lease.gateway}${lease.dnsIp ? `, dns ${lease.dnsIp}` : ''}) to MAC ${dhcp.clientMac}.`,
        isEndpointView: true,
      });
      this.enqueueTx(host.id, port.id, offer);
      return;
    }

    if (dhcp.op === 'REQUEST' && host.type === 'dhcp') {
      const serverIface = host.interfaces.find((i) => i.portId === port.id) ?? host.interfaces[0];
      const pool = host.dhcpPool;
      const map = this.dhcpLeases.get(host.id);
      const lease = map?.get(dhcp.clientMac);
      if (!serverIface || !pool || !lease) return;
      lease.leasedAtMs = this.virtualTimeMs;

      const payloadBytes = 244;
      const wireBytes = Math.max(
        WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
          WIRE_CONSTANTS.IPV4_HEADER_BYTES +
          WIRE_CONSTANTS.UDP_HEADER_BYTES +
          payloadBytes,
      );
      const ack: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'DHCP',
        frame: {
          srcMac: port.mac,
          dstMac: dhcp.clientMac,
          ethertype: '0x0800',
          wireBytes,
        },
        ip: {
          srcIp: serverIface.ip,
          dstIp: '255.255.255.255',
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'UDP',
          payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
        },
        dhcp: {
          op: 'ACK',
          clientMac: dhcp.clientMac,
          offeredIp: lease.ip,
          gateway: lease.gateway,
          dnsIp: lease.dnsIp,
          prefixLength: pool.prefixLength,
        },
        transport: {
          kind: 'UDP',
          srcPort: WIRE_CONSTANTS.DHCP_SERVER_PORT,
          dstPort: WIRE_CONSTANTS.DHCP_CLIENT_PORT,
          seq: 4,
          label: `DHCP ACK ${lease.ip}/${pool.prefixLength}`,
        },
        app: {
          summary: `DHCP ACK lease confirmed: ${lease.ip}/${pool.prefixLength}`,
        },
        payloadBytes,
        wireBytes,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        isReply: true,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'dhcp',
      };
      this.totalPacketsGenerated += 1;
      this.emitTrace({
        kind: 'DHCP_ACK',
        packet: ack,
        deviceId: host.id,
        portId: port.id,
        layersTouched: ['L2', 'L3', 'L4', 'L7'],
        explanation: `DHCP server ${host.name} confirmed lease ${lease.ip}/${pool.prefixLength} for MAC ${dhcp.clientMac} (DHCP ACK).`,
        isEndpointView: true,
      });
      this.enqueueTx(host.id, port.id, ack);
      return;
    }

    // Client side: ignore DHCP replies addressed to another client's MAC.
    if (dhcp.clientMac !== port.mac) return;

    if (dhcp.op === 'OFFER' && dhcp.offeredIp) {
      const payloadBytes = 244;
      const wireBytes = Math.max(
        WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
          WIRE_CONSTANTS.IPV4_HEADER_BYTES +
          WIRE_CONSTANTS.UDP_HEADER_BYTES +
          payloadBytes,
      );
      const req: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'DHCP',
        frame: {
          srcMac: port.mac,
          dstMac: BROADCAST_MAC,
          ethertype: '0x0800',
          wireBytes,
        },
        ip: {
          srcIp: '0.0.0.0',
          dstIp: '255.255.255.255',
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'UDP',
          payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
        },
        dhcp: {
          op: 'REQUEST',
          clientMac: port.mac,
          offeredIp: dhcp.offeredIp,
          gateway: dhcp.gateway,
          dnsIp: dhcp.dnsIp,
          prefixLength: dhcp.prefixLength,
        },
        transport: {
          kind: 'UDP',
          srcPort: WIRE_CONSTANTS.DHCP_CLIENT_PORT,
          dstPort: WIRE_CONSTANTS.DHCP_SERVER_PORT,
          seq: 3,
          label: `DHCP REQUEST ${dhcp.offeredIp}`,
        },
        app: {
          summary: `DHCP REQUEST confirming offered IP ${dhcp.offeredIp}`,
        },
        payloadBytes,
        wireBytes,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'dhcp',
      };
      this.totalPacketsGenerated += 1;
      this.emitTrace({
        kind: 'DHCP_REQUEST',
        packet: req,
        deviceId: host.id,
        portId: port.id,
        layersTouched: ['L2', 'L3', 'L4', 'L7'],
        explanation: `${host.name} broadcast DHCP REQUEST accepting offered IP ${dhcp.offeredIp}/${dhcp.prefixLength ?? 24}.`,
        isEndpointView: true,
      });
      this.enqueueTx(host.id, port.id, req);
      return;
    }

    if (dhcp.op === 'ACK' && dhcp.offeredIp) {
      const prefixLength = dhcp.prefixLength ?? 24;
      this.configureInterface(host.id, port.id, {
        ip: dhcp.offeredIp,
        prefixLength,
        defaultGateway: dhcp.gateway,
      });
      this.totalPacketsDelivered += 1;
      this.cumulativeWireBytesDelivered += packet.wireBytes;
      this.cumulativePayloadBytesDelivered += packet.payloadBytes;
      this.deliveredSamples.push({
        timeMs: this.virtualTimeMs,
        wireBytes: packet.wireBytes,
        payloadBytes: packet.payloadBytes,
      });
      pruneSamples(this.deliveredSamples, this.virtualTimeMs);

      this.emitTrace({
        kind: 'DELIVERED',
        packet,
        deviceId: host.id,
        portId: port.id,
        layersTouched: ['L2', 'L3', 'L4', 'L7'],
        explanation: `${host.name}:${port.id} applied DHCP lease ${dhcp.offeredIp}/${prefixLength}${dhcp.gateway ? ` (gateway ${dhcp.gateway})` : ''}${dhcp.dnsIp ? `, DNS ${dhcp.dnsIp}` : ''}.`,
        isEndpointView: true,
      });
      if (packet.probeId) {
        const probe = this.probes.get(packet.probeId);
        if (probe && !probe.success) {
          probe.success = true;
          probe.assignedIp = dhcp.offeredIp;
          probe.completedAtMs = this.virtualTimeMs;
          probe.rttMs = this.virtualTimeMs - packet.originSentAtMs;
          probe.failureSummary = undefined;
        }
      }
    }
  }

  private handleArpPacket(dev: DeviceNode, port: Port, myIp: string, packet: PacketRecord): void {
    const arp = packet.arp!;
    if (arp.targetIp !== myIp) return;

    // Learn sender's mapping first
    this.learnArp(dev.id, arp.senderIp, arp.senderMac, port.id, packet);

    if (arp.op === 'REQUEST') {
      const reply: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'ARP',
        frame: {
          srcMac: port.mac,
          dstMac: arp.senderMac,
          ethertype: '0x0806',
          wireBytes: WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        },
        arp: {
          op: 'REPLY',
          senderMac: port.mac,
          senderIp: myIp,
          targetMac: arp.senderMac,
          targetIp: arp.senderIp,
        },
        transport: {
          kind: 'NONE',
          label: `ARP Reply: ${myIp} is at ${port.mac}`,
        },
        app: {
          summary: `ARP Reply telling ${arp.senderIp} that ${myIp} is at ${port.mac}`,
        },
        payloadBytes: WIRE_CONSTANTS.ARP_MESSAGE_BYTES,
        wireBytes: WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: dev.id,
        l2VisitedHops: 0,
        probeId: packet.probeId,
        originSentAtMs: this.virtualTimeMs,
        colorTag: 'arp',
      };
      this.totalPacketsGenerated += 1;
      this.emitTrace({
        kind: 'ARP_REPLY',
        packet: reply,
        deviceId: dev.id,
        portId: port.id,
        nextHopIp: arp.senderIp,
        nextHopMac: arp.senderMac,
        layersTouched: ['L2'],
        explanation: `${dev.name} owns ${myIp} and replied unicast to ${arp.senderMac}: "${myIp} is at ${port.mac}".`,
        isEndpointView: true,
      });
      this.enqueueTx(dev.id, port.id, reply, arp.senderIp);
    }
  }

  private handleHostDelivery(host: DeviceNode, portId: string, packet: PacketRecord): void {
    this.totalPacketsDelivered += 1;
    this.cumulativeWireBytesDelivered += packet.wireBytes;
    this.cumulativePayloadBytesDelivered += packet.payloadBytes;
    this.deliveredSamples.push({
      timeMs: this.virtualTimeMs,
      wireBytes: packet.wireBytes,
      payloadBytes: packet.payloadBytes,
    });
    pruneSamples(this.deliveredSamples, this.virtualTimeMs);

    const flow = this.flows.get(packet.flowId);
    if (flow) flow.deliveredPackets += 1;

    const layers: LayerName[] =
      packet.protocol === 'HTTPS_MODEL' || packet.protocol === 'DNS' || packet.protocol === 'DHCP'
        ? ['L1', 'L2', 'L3', 'L4', 'L7']
        : ['L1', 'L2', 'L3', 'L4'];

    this.emitTrace({
      kind: 'DELIVERED',
      packet,
      deviceId: host.id,
      portId,
      layersTouched: layers,
      explanation:
        packet.protocol === 'HTTPS_MODEL'
          ? `${host.name} endpoint decrypted the modeled TLS record and processed: ${packet.app?.endpointPlaintext ?? packet.app?.summary}.`
          : `${host.name} delivered ${packet.transport.label} (${packet.payloadBytes} B payload, ${packet.wireBytes} B wire).`,
      isEndpointView: true,
    });

    const ip = packet.ip;
    if (!ip) return;

    // Handle DNS Query -> Response (UDP:53)
    if (packet.protocol === 'DNS' && packet.dns?.op === 'QUERY' && host.type === 'dns') {
      const hostname = packet.dns.hostname.trim().toLowerCase();
      const record = (host.dnsRecords ?? []).find((r) => r.hostname.toLowerCase() === hostname);
      const found = Boolean(record);
      const resolvedIp = record?.ip;
      const payloadBytes = 28 + hostname.length;
      const wireBytes = Math.max(
        WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
          WIRE_CONSTANTS.IPV4_HEADER_BYTES +
          WIRE_CONSTANTS.UDP_HEADER_BYTES +
          payloadBytes,
      );
      const reply: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'DNS',
        frame: {
          srcMac: this.getPort(host, portId)!.mac,
          dstMac: '00:00:00:00:00:00',
          ethertype: '0x0800',
          wireBytes,
        },
        ip: {
          srcIp: ip.dstIp,
          dstIp: ip.srcIp,
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'UDP',
          payloadBytes: WIRE_CONSTANTS.UDP_HEADER_BYTES + payloadBytes,
        },
        dns: {
          op: 'RESPONSE',
          hostname,
          resolvedIp,
          found,
        },
        transport: {
          kind: 'UDP',
          srcPort: WIRE_CONSTANTS.DNS_PORT,
          dstPort: packet.transport.srcPort ?? 53000,
          seq: packet.transport.seq,
          label: found ? `DNS A ${hostname} → ${resolvedIp}` : `DNS NXDOMAIN ${hostname}`,
        },
        app: {
          summary: found
            ? `DNS Answer: ${hostname} → ${resolvedIp}`
            : `DNS NXDOMAIN: no A record for ${hostname}`,
        },
        payloadBytes,
        wireBytes,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        isReply: true,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'dns',
      };
      this.totalPacketsGenerated += 1;
      this.emitTrace({
        kind: 'DNS_REPLY',
        packet: reply,
        deviceId: host.id,
        portId,
        layersTouched: ['L3', 'L4', 'L7'],
        explanation: found
          ? `DNS server ${host.name} matched A record "${hostname}" → ${resolvedIp} and replied to ${ip.srcIp}.`
          : `DNS server ${host.name} has no record for "${hostname}" and replied NXDOMAIN to ${ip.srcIp}.`,
        isEndpointView: true,
      });
      this.originateIpPacket(host, reply);
      return;
    }

    if (packet.protocol === 'DNS' && packet.dns?.op === 'RESPONSE' && packet.probeId) {
      const probe = this.probes.get(packet.probeId);
      if (probe && !probe.completedAtMs) {
        probe.completedAtMs = this.virtualTimeMs;
        probe.rttMs = this.virtualTimeMs - packet.originSentAtMs;
        probe.hostname = packet.dns.hostname;
        if (packet.dns.found && packet.dns.resolvedIp) {
          probe.success = true;
          probe.resolvedIp = packet.dns.resolvedIp;
          probe.failureSummary = undefined;
        } else {
          probe.success = false;
          probe.failureSummary = `DNS NXDOMAIN: "${packet.dns.hostname}" was not found on DNS server ${ip.srcIp}.`;
        }
      }
      return;
    }

    // Handle ICMP Echo Request -> Reply
    if (packet.protocol === 'ICMP' && packet.transport.icmpType === 'ECHO_REQUEST') {
      const replyPayload = packet.payloadBytes;
      const replyWire = packet.wireBytes;
      const reply: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'ICMP',
        frame: {
          srcMac: this.getPort(host, portId)!.mac,
          dstMac: '00:00:00:00:00:00',
          ethertype: '0x0800',
          wireBytes: replyWire,
        },
        ip: {
          srcIp: ip.dstIp,
          dstIp: ip.srcIp,
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'ICMP',
          payloadBytes: WIRE_CONSTANTS.ICMP_HEADER_BYTES + replyPayload,
        },
        transport: {
          kind: 'ICMP',
          icmpType: 'ECHO_REPLY',
          seq: packet.transport.seq,
          label: `ICMP Echo Reply seq=${packet.transport.seq ?? 0}`,
        },
        app: {
          summary: `Ping reply ${ip.dstIp} → ${ip.srcIp}`,
        },
        payloadBytes: replyPayload,
        wireBytes: replyWire,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        isReply: true,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'icmp',
      };
      this.totalPacketsGenerated += 1;
      this.originateIpPacket(host, reply);
      return;
    }

    // Handle ICMP Echo Reply -> complete probe
    if (packet.protocol === 'ICMP' && packet.transport.icmpType === 'ECHO_REPLY' && packet.probeId) {
      const probe = this.probes.get(packet.probeId);
      if (probe && !probe.success) {
        probe.success = true;
        probe.completedAtMs = this.virtualTimeMs;
        probe.rttMs = this.virtualTimeMs - packet.originSentAtMs;
        probe.failureSummary = undefined;
      }
      return;
    }

    // Handle HTTPS_MODEL / TCP_MODEL request -> response
    if (packet.protocol === 'HTTPS_MODEL' && !packet.isReply) {
      const reqPort = packet.transport.dstPort ?? 443;
      const isHttps = reqPort === 443;
      const isEncrypted = reqPort === 22 || reqPort === 443;
      const respPayload = 160;
      const extraTls = isEncrypted ? WIRE_CONSTANTS.TLS_MODEL_OVERHEAD_BYTES : 0;
      const respWire = Math.max(
        WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES,
        WIRE_CONSTANTS.ETHERNET_OVERHEAD_BYTES +
          WIRE_CONSTANTS.IPV4_HEADER_BYTES +
          WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES +
          extraTls +
          respPayload,
      );
      const replySummary = isHttps
        ? '200 OK — {"ticket":"FEST-042","status":"VALID"}'
        : reqPort === 22
          ? 'SSH-2.0-ModelBanner (teaching model — no session/auth implemented)'
          : `TCP:${reqPort} ACK (teaching model)`;
      const reply: PacketRecord = {
        id: `pkt-${this.nextPacketNum++}`,
        flowId: packet.flowId,
        protocol: 'HTTPS_MODEL',
        frame: {
          srcMac: this.getPort(host, portId)!.mac,
          dstMac: '00:00:00:00:00:00',
          ethertype: '0x0800',
          wireBytes: respWire,
        },
        ip: {
          srcIp: ip.dstIp,
          dstIp: ip.srcIp,
          ttl: WIRE_CONSTANTS.DEFAULT_TTL,
          protocol: 'TCP_MODEL',
          payloadBytes: WIRE_CONSTANTS.TCP_MODEL_HEADER_BYTES + extraTls + respPayload,
        },
        transport: {
          kind: 'TCP_MODEL',
          srcPort: reqPort,
          dstPort: packet.transport.srcPort ?? 51420,
          seq: 2,
          label: isHttps ? 'TCP:443 → 200 OK (TLS teaching model)' : `TCP:${reqPort} → ${replySummary}`,
        },
        app: {
          summary: isHttps ? 'HTTPS 200 OK Ticket Confirmed' : replySummary,
          endpointPlaintext: isHttps
            ? 'HTTP/1.1 200 OK  {"ticket":"FEST-042","status":"VALID","gate":"North"}'
            : replySummary,
          inTransitView: isEncrypted
            ? `Encrypted TCP:${reqPort} Application Data [opaque record — teaching model; no cipher implemented]`
            : replySummary,
          isEncryptedTeachingModel: isEncrypted,
        },
        payloadBytes: respPayload,
        wireBytes: respWire,
        createdAtMs: this.virtualTimeMs,
        hopCount: 0,
        originDeviceId: host.id,
        l2VisitedHops: 0,
        isReply: true,
        probeId: packet.probeId,
        originSentAtMs: packet.originSentAtMs,
        colorTag: 'https',
      };
      this.totalPacketsGenerated += 1;
      this.originateIpPacket(host, reply);
      return;
    }

    if (packet.protocol === 'HTTPS_MODEL' && packet.isReply && packet.probeId) {
      const probe = this.probes.get(packet.probeId);
      if (probe && !probe.success) {
        const reqPort = packet.transport.srcPort ?? 443;
        probe.success = true;
        probe.completedAtMs = this.virtualTimeMs;
        probe.rttMs = this.virtualTimeMs - packet.originSentAtMs;
        probe.httpSummary =
          reqPort === 443
            ? '200 OK — {"ticket":"FEST-042","status":"VALID"}'
            : packet.app?.summary;
        probe.failureSummary = undefined;
      }
    }
  }

  private recordDrop(
    packet: PacketRecord,
    deviceId: string,
    portId: string | undefined,
    linkId: string | undefined,
    reason: DropReason,
    explanation: string,
    toDeviceId?: string,
    toPortId?: string,
    queueDepthAfter?: number,
    queueCapacity?: number,
    traceKind: TraceEventKind = 'DROPPED',
  ): void {
    this.totalPacketsDropped += 1;
    addDropReason(this.globalDropsByReason, reason);
    const flow = this.flows.get(packet.flowId);
    if (flow) flow.droppedPackets += 1;

    if (packet.probeId && packet.protocol !== 'ARP') {
      const probe = this.probes.get(packet.probeId);
      if (probe && !probe.success && !probe.dropReason) {
        probe.dropReason = reason;
        probe.dropDeviceId = deviceId;
        probe.dropLinkId = linkId;
        probe.completedAtMs = this.virtualTimeMs;
        probe.failureSummary = explanation;
      }
    }

    this.emitTrace({
      kind: traceKind,
      packet,
      deviceId,
      portId,
      linkId,
      toDeviceId,
      toPortId,
      dropReason: reason,
      layersTouched:
        reason === 'NO_ROUTE' || reason === 'TTL_EXPIRED' || reason === 'NO_GATEWAY'
          ? ['L3']
          : reason === 'ACL_DENY'
            ? ['L3', 'L4']
            : ['L1', 'L2'],
      explanation,
      queueDepthAfter,
      queueCapacity,
      isEndpointView: false,
    });
  }

  private emitTrace(params: {
    kind: TraceEventKind;
    packet: PacketRecord;
    deviceId: string;
    portId?: string;
    linkId?: string;
    fromDeviceId?: string;
    fromPortId?: string;
    toDeviceId?: string;
    toPortId?: string;
    departTimeMs?: number;
    arriveTimeMs?: number;
    nextHopIp?: string;
    nextHopMac?: string;
    layersTouched: LayerName[];
    explanation: string;
    dropReason?: DropReason;
    serializationMs?: number;
    propagationMs?: number;
    queueWaitMs?: number;
    queueDepthAfter?: number;
    queueCapacity?: number;
    isEndpointView: boolean;
  }): TraceEvent {
    const seq = this.nextTraceNum++;
    const ev: TraceEvent = {
      id: `tr-${seq}`,
      seq,
      timeMs: this.virtualTimeMs,
      kind: params.kind,
      packetId: params.packet.id,
      flowId: params.packet.flowId,
      probeId: params.packet.probeId,
      protocol: params.packet.protocol,
      colorTag: params.packet.colorTag,
      hopIndex: params.packet.hopCount,
      deviceId: params.deviceId,
      portId: params.portId,
      linkId: params.linkId,
      fromDeviceId: params.fromDeviceId,
      fromPortId: params.fromPortId,
      toDeviceId: params.toDeviceId,
      toPortId: params.toPortId,
      departTimeMs: params.departTimeMs,
      arriveTimeMs: params.arriveTimeMs,
      nextHopIp: params.nextHopIp,
      nextHopMac: params.nextHopMac,
      frame: { ...params.packet.frame },
      ip: params.packet.ip ? { ...params.packet.ip } : undefined,
      dns: params.packet.dns ? { ...params.packet.dns } : undefined,
      dhcp: params.packet.dhcp ? { ...params.packet.dhcp } : undefined,
      transport: { ...params.packet.transport },
      app: params.packet.app ? { ...params.packet.app } : undefined,
      layersTouched: params.layersTouched,
      explanation: params.explanation,
      dropReason: params.dropReason,
      payloadBytes: params.packet.payloadBytes,
      wireBytes: params.packet.wireBytes,
      serializationMs: params.serializationMs,
      propagationMs: params.propagationMs,
      queueWaitMs: params.queueWaitMs,
      queueDepthAfter: params.queueDepthAfter,
      queueCapacity: params.queueCapacity,
      isEndpointView: params.isEndpointView,
    };
    this.trace.push(ev);
    this.capture.observe(ev);
    if (this.trace.length > this.maxTraceHistory) {
      this.trace.splice(0, this.trace.length - this.maxTraceHistory);
    }
    return ev;
  }

  private pruneAllIntervals(): void {
    pruneSamples(this.deliveredSamples, this.virtualTimeMs);
    for (const state of this.linkStates.values()) {
      pruneSamples(state.aToB.intervalSamples, this.virtualTimeMs);
      pruneSamples(state.bToA.intervalSamples, this.virtualTimeMs);
    }
  }

  getMetricsSnapshot(): SessionMetrics {
    this.pruneAllIntervals();
    const windowSec = WIRE_CONSTANTS.INTERVAL_WINDOW_MS / 1000;
    const globalInterval = sumSamples(this.deliveredSamples);

    const links: LinkMetrics[] = this.topology.links.map((link) => {
      const state = this.linkStates.get(link.id) ?? { aToB: emptyDirState(), bToA: emptyDirState() };
      const buildDir = (d: DirState): LinkDirectionMetrics => {
        const s = sumSamples(d.intervalSamples);
        return {
          queueDepth: d.queue.length,
          queueCapacity: link.queueCapacityPackets,
          txBusyUntilMs: d.txBusyUntilMs,
          intervalWireBytes: s.wireBytes,
          intervalPayloadBytes: s.payloadBytes,
          intervalWireBps: (s.wireBytes * 8) / windowSec,
          intervalPayloadBps: (s.payloadBytes * 8) / windowSec,
          cumulativeWireBytes: d.cumulativeWireBytes,
          cumulativePayloadBytes: d.cumulativePayloadBytes,
          sentPackets: d.sentPackets,
          deliveredPackets: d.deliveredPackets,
          droppedPackets: d.droppedPackets,
          dropsByReason: { ...d.dropsByReason },
        };
      };
      const aToB = buildDir(state.aToB);
      const bToA = buildDir(state.bToA);
      const dropsByReason: Partial<Record<DropReason, number>> = { ...aToB.dropsByReason };
      for (const [k, v] of Object.entries(bToA.dropsByReason) as [DropReason, number][]) {
        dropsByReason[k] = (dropsByReason[k] ?? 0) + v;
      }
      const peakDirWireBps = Math.max(aToB.intervalWireBps, bToA.intervalWireBps);
      return {
        linkId: link.id,
        label: link.label,
        up: link.up,
        capacityBps: link.bandwidthBps,
        propagationDelayMs: link.propagationDelayMs,
        queueCapacityPackets: link.queueCapacityPackets,
        aToB,
        bToA,
        intervalTotalWireBps: aToB.intervalWireBps + bToA.intervalWireBps,
        intervalTotalPayloadBps: aToB.intervalPayloadBps + bToA.intervalPayloadBps,
        cumulativeWireBytes: aToB.cumulativeWireBytes + bToA.cumulativeWireBytes,
        cumulativePayloadBytes: aToB.cumulativePayloadBytes + bToA.cumulativePayloadBytes,
        utilizationRatio: Math.min(1, peakDirWireBps / link.bandwidthBps),
        droppedPackets: aToB.droppedPackets + bToA.droppedPackets,
        dropsByReason,
      };
    });

    return {
      virtualTimeMs: this.virtualTimeMs,
      totalEventsProcessed: this.totalEventsProcessed,
      intervalWindowMs: WIRE_CONSTANTS.INTERVAL_WINDOW_MS,
      cumulativeWireBytesDelivered: this.cumulativeWireBytesDelivered,
      cumulativePayloadBytesDelivered: this.cumulativePayloadBytesDelivered,
      intervalWireBpsDelivered: (globalInterval.wireBytes * 8) / windowSec,
      intervalPayloadBpsDelivered: (globalInterval.payloadBytes * 8) / windowSec,
      totalPacketsGenerated: this.totalPacketsGenerated,
      totalPacketsDelivered: this.totalPacketsDelivered,
      totalPacketsDropped: this.totalPacketsDropped,
      dropsByReason: { ...this.globalDropsByReason },
      links,
    };
  }

  getSnapshot(recentTraceLimit = 250): EngineSnapshot {
    const macTables: Record<string, MacTableEntry[]> = {};
    for (const [devId, table] of this.macTables.entries()) {
      macTables[devId] = Array.from(table.values());
    }
    const arpTables: Record<string, ArpEntry[]> = {};
    for (const [devId, table] of this.arpTables.entries()) {
      arpTables[devId] = Array.from(table.values());
    }
    const routingTables: Record<string, RoutingTableEntry[]> = {};
    for (const dev of this.topology.devices) {
      if (dev.type === 'router' || (dev.type === 'firewall' && dev.interfaces.length > 0)) {
        routingTables[dev.id] = buildRoutingTable(dev.interfaces, dev.staticRoutes);
      }
    }
    return {
      virtualTimeMs: this.virtualTimeMs,
      totalEventsProcessed: this.totalEventsProcessed,
      topology: cloneTopology(this.topology),
      macTables,
      arpTables,
      routingTables,
      dhcpLeases: this.getDhcpLeases(),
      flows: Array.from(this.flows.values()).map((f) => ({ ...f })),
      probes: Array.from(this.probes.values()).map((p) => ({
        ...p,
        hopDevices: [...p.hopDevices],
        hopLinks: [...p.hopLinks],
      })),
      activeTransits: Array.from(this.activeTransits.values()).map((t) => ({ ...t })),
      metrics: this.getMetricsSnapshot(),
      recentTrace: this.trace.slice(-recentTraceLimit),
      totalTraceCount: this.trace.length,
    };
  }
}
