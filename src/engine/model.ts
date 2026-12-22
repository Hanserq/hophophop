export type DeviceType =
  | 'pc'
  | 'server'
  | 'hub'
  | 'switch'
  | 'router'
  | 'ap'
  | 'firewall'
  | 'dns'
  | 'dhcp';

export type CampusZone = 'quad' | 'library' | 'core' | 'englab' | 'sandbox';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Port {
  id: string;
  name: string;
  label: string;
  kind: 'ethernet' | 'wifi';
  mac: string;
  /** Local offset relative to device position for crisp 3D cable snapping. */
  localOffset: Vec3;
}

export interface InterfaceConfig {
  portId: string;
  ip: string;
  prefixLength: number;
  defaultGateway?: string;
}

export interface StaticRoute {
  id: string;
  prefix: string;
  prefixLength: number;
  nextHopIp?: string;
  egressPortId: string;
}

export interface DnsRecord {
  hostname: string;
  ip: string;
}

export interface DhcpPoolConfig {
  startIp: string;
  endIp: string;
  prefixLength: number;
  gateway: string;
  dnsIp?: string;
}

export interface DhcpLease {
  mac: string;
  ip: string;
  gateway: string;
  dnsIp?: string;
  leasedAtMs: number;
}

export interface AclRule {
  id: string;
  label: string;
  action: 'allow' | 'deny';
  srcPrefix: string;
  srcPrefixLength: number;
  dstPrefix: string;
  dstPrefixLength: number;
  protocol: 'ANY' | 'ICMP' | 'TCP_MODEL' | 'UDP' | 'DNS';
  dstPort?: number;
  enabled: boolean;
}

export interface DeviceNode {
  id: string;
  name: string;
  type: DeviceType;
  zone: CampusZone;
  position: Vec3;
  removable: boolean;
  description: string;
  ports: Port[];
  interfaces: InterfaceConfig[];
  staticRoutes?: StaticRoute[];
  wifiRadius?: number;
  dnsRecords?: DnsRecord[];
  dhcpPool?: DhcpPoolConfig;
  aclRules?: AclRule[];
}

export interface LinkEndpoint {
  deviceId: string;
  portId: string;
}

export type CableKind = 'copper' | 'fiber';

export interface Link {
  id: string;
  label: string;
  a: LinkEndpoint;
  b: LinkEndpoint;
  bandwidthBps: number;
  propagationDelayMs: number;
  queueCapacityPackets: number;
  up: boolean;
  cableKind: CableKind;
  notes?: string;
}

export interface Topology {
  schemaVersion: 1;
  name: string;
  description: string;
  devices: DeviceNode[];
  links: Link[];
}

/**
 * Explicit modeled wire-byte constants (documented for students and UI metrics).
 * Preamble (7B), SFD (1B), and Inter-Frame Gap (12B) are intentionally excluded
 * so frame sizes match standard L2 header + payload + FCS accounting.
 */
export const WIRE_CONSTANTS = {
  ETHERNET_HEADER_BYTES: 14,
  ETHERNET_FCS_BYTES: 4,
  ETHERNET_OVERHEAD_BYTES: 18,
  MIN_ETHERNET_FRAME_BYTES: 64,
  ARP_MESSAGE_BYTES: 28,
  IPV4_HEADER_BYTES: 20,
  ICMP_HEADER_BYTES: 8,
  UDP_HEADER_BYTES: 8,
  TCP_MODEL_HEADER_BYTES: 20,
  TLS_MODEL_OVERHEAD_BYTES: 29,
  DEFAULT_TTL: 64,
  MAC_AGING_MS: 300_000,
  ARP_TIMEOUT_MS: 2_500,
  ARP_MAX_PENDING_PER_IP: 8,
  INTERVAL_WINDOW_MS: 1_000,
  DNS_PORT: 53,
  DHCP_SERVER_PORT: 67,
  DHCP_CLIENT_PORT: 68,
  DEFAULT_WIFI_RADIUS: 8.5,
} as const;

export type PacketProtocol = 'ARP' | 'ICMP' | 'HTTPS_MODEL' | 'UDP_STREAM' | 'DNS' | 'DHCP';

export type DropReason =
  | 'LINK_DOWN'
  | 'NO_LINK'
  | 'QUEUE_FULL'
  | 'ARP_UNRESOLVED'
  | 'NO_ROUTE'
  | 'TTL_EXPIRED'
  | 'WRONG_L2_DEST'
  | 'NO_GATEWAY'
  | 'LOOP_GUARD'
  | 'ACL_DENY'
  | 'OUT_OF_RANGE';

export type LayerName = 'L1' | 'L2' | 'L3' | 'L4' | 'L7';

export type TraceEventKind =
  | 'GENERATED'
  | 'ENQUEUED'
  | 'TX_START'
  | 'RX_ARRIVE'
  | 'FORWARD_UNICAST'
  | 'FORWARD_FLOOD'
  | 'FORWARD_ROUTE'
  | 'ARP_REQUEST'
  | 'ARP_REPLY'
  | 'ARP_LEARN'
  | 'MAC_LEARN'
  | 'DNS_QUERY'
  | 'DNS_REPLY'
  | 'DHCP_DISCOVER'
  | 'DHCP_OFFER'
  | 'DHCP_REQUEST'
  | 'DHCP_ACK'
  | 'ACL_BLOCKED'
  | 'DELIVERED'
  | 'DROPPED';

export interface FrameHeader {
  srcMac: string;
  dstMac: string;
  ethertype: '0x0806' | '0x0800';
  wireBytes: number;
}

export interface IpHeader {
  srcIp: string;
  dstIp: string;
  ttl: number;
  protocol: 'ICMP' | 'TCP_MODEL' | 'UDP';
  payloadBytes: number;
}

export interface TransportInfo {
  kind: 'ICMP' | 'TCP_MODEL' | 'UDP' | 'NONE';
  srcPort?: number;
  dstPort?: number;
  icmpType?: 'ECHO_REQUEST' | 'ECHO_REPLY';
  seq?: number;
  label: string;
}

export interface AppInfo {
  summary: string;
  /** Visible only at originating or destination endpoint (teaching model). */
  endpointPlaintext?: string;
  /** Visible to devices and observers inspecting frames in transit. */
  inTransitView?: string;
  /** True when illustrating TLS protection conceptually without implementing crypto. */
  isEncryptedTeachingModel?: boolean;
}

export interface PacketRecord {
  id: string;
  flowId: string;
  protocol: PacketProtocol;
  frame: FrameHeader;
  arp?: {
    op: 'REQUEST' | 'REPLY';
    senderMac: string;
    senderIp: string;
    targetMac: string;
    targetIp: string;
  };
  dns?: {
    op: 'QUERY' | 'RESPONSE';
    hostname: string;
    resolvedIp?: string;
    found?: boolean;
  };
  dhcp?: {
    op: 'DISCOVER' | 'OFFER' | 'REQUEST' | 'ACK';
    clientMac: string;
    offeredIp?: string;
    gateway?: string;
    dnsIp?: string;
    prefixLength?: number;
  };
  ip?: IpHeader;
  transport: TransportInfo;
  app?: AppInfo;
  /** Pure user/protocol payload bytes (excluding Ethernet + IP + transport headers where separated). */
  payloadBytes: number;
  /** Total modeled Ethernet frame bytes including L2 header, L3/L4 headers, payload, and 4B FCS. */
  wireBytes: number;
  createdAtMs: number;
  hopCount: number;
  originDeviceId: string;
  targetDeviceIdHint?: string;
  /** Internal loop guard counter for L2 frames hitting cyclic topologies. */
  l2VisitedHops: number;
  isReply?: boolean;
  /** Optional probe correlation id for mission checks & UI RTT calculation. */
  probeId?: string;
  /** Virtual timestamp when the originating echo/request left the sender. */
  originSentAtMs: number;
  /** Optional metadata for ticket/stream label clarity. */
  colorTag: 'arp' | 'icmp' | 'https' | 'stream' | 'dns' | 'dhcp';
}

export interface TraceEvent {
  id: string;
  seq: number;
  timeMs: number;
  kind: TraceEventKind;
  packetId: string;
  flowId: string;
  probeId?: string;
  protocol: PacketProtocol;
  colorTag: PacketRecord['colorTag'];
  hopIndex: number;
  deviceId: string;
  portId?: string;
  linkId?: string;
  fromDeviceId?: string;
  fromPortId?: string;
  toDeviceId?: string;
  toPortId?: string;
  departTimeMs?: number;
  arriveTimeMs?: number;
  /** Next-hop L3 address if routed, distinct from end-to-end ip.dstIp. */
  nextHopIp?: string;
  nextHopMac?: string;
  frame: FrameHeader;
  ip?: IpHeader;
  dns?: PacketRecord['dns'];
  dhcp?: PacketRecord['dhcp'];
  transport: TransportInfo;
  app?: AppInfo;
  layersTouched: LayerName[];
  explanation: string;
  dropReason?: DropReason;
  payloadBytes: number;
  wireBytes: number;
  serializationMs?: number;
  propagationMs?: number;
  queueWaitMs?: number;
  queueDepthAfter?: number;
  queueCapacity?: number;
  isEndpointView: boolean;
}

export interface ActiveTransit {
  eventId: string;
  packetId: string;
  flowId: string;
  protocol: PacketProtocol;
  colorTag: PacketRecord['colorTag'];
  linkId: string;
  fromDeviceId: string;
  fromPortId: string;
  toDeviceId: string;
  toPortId: string;
  departTimeMs: number;
  arriveTimeMs: number;
  wireBytes: number;
  payloadBytes: number;
  label: string;
  isEncryptedTeachingModel?: boolean;
}

export interface MacTableEntry {
  mac: string;
  portId: string;
  learnedAtMs: number;
  expiresAtMs: number;
}

export interface ArpEntry {
  ip: string;
  mac: string;
  portId: string;
  learnedAtMs: number;
}

export interface RoutingTableEntry {
  prefix: string;
  prefixLength: number;
  nextHopIp: string | null;
  egressPortId: string;
  source: 'connected' | 'static';
}

export interface LinkDirectionMetrics {
  queueDepth: number;
  queueCapacity: number;
  txBusyUntilMs: number;
  intervalWireBytes: number;
  intervalPayloadBytes: number;
  intervalWireBps: number;
  intervalPayloadBps: number;
  cumulativeWireBytes: number;
  cumulativePayloadBytes: number;
  sentPackets: number;
  deliveredPackets: number;
  droppedPackets: number;
  dropsByReason: Partial<Record<DropReason, number>>;
}

export interface LinkMetrics {
  linkId: string;
  label: string;
  up: boolean;
  capacityBps: number;
  propagationDelayMs: number;
  queueCapacityPackets: number;
  aToB: LinkDirectionMetrics;
  bToA: LinkDirectionMetrics;
  /** Combined bidirectional view for quick inspection. */
  intervalTotalWireBps: number;
  intervalTotalPayloadBps: number;
  cumulativeWireBytes: number;
  cumulativePayloadBytes: number;
  utilizationRatio: number;
  droppedPackets: number;
  dropsByReason: Partial<Record<DropReason, number>>;
}

export interface FlowConfig {
  id: string;
  label: string;
  srcDeviceId: string;
  dstIp: string;
  protocol: 'UDP_STREAM' | 'ICMP';
  rateBps: number;
  payloadBytes: number;
  active: boolean;
  nextSeq: number;
  sentPackets: number;
  deliveredPackets: number;
  droppedPackets: number;
}

export interface ProbeResult {
  probeId: string;
  srcDeviceId: string;
  dstIp: string;
  protocol: 'ICMP' | 'HTTPS_MODEL' | 'DNS' | 'DHCP' | 'TCP_MODEL';
  sentAtMs: number;
  completedAtMs?: number;
  rttMs?: number;
  success: boolean;
  dropReason?: DropReason;
  dropDeviceId?: string;
  dropLinkId?: string;
  hopDevices: string[];
  hopLinks: string[];
  sawHubFlood: boolean;
  sawSwitchUnicast: boolean;
  sawRouterHop: boolean;
  httpSummary?: string;
  failureSummary?: string;
  resolvedIp?: string;
  hostname?: string;
  assignedIp?: string;
  blockedByAclRule?: string;
}

export interface SessionMetrics {
  virtualTimeMs: number;
  totalEventsProcessed: number;
  intervalWindowMs: number;
  cumulativeWireBytesDelivered: number;
  cumulativePayloadBytesDelivered: number;
  intervalWireBpsDelivered: number;
  intervalPayloadBpsDelivered: number;
  totalPacketsGenerated: number;
  totalPacketsDelivered: number;
  totalPacketsDropped: number;
  dropsByReason: Partial<Record<DropReason, number>>;
  links: LinkMetrics[];
}

export interface EngineSnapshot {
  virtualTimeMs: number;
  totalEventsProcessed: number;
  topology: Topology;
  macTables: Record<string, MacTableEntry[]>;
  arpTables: Record<string, ArpEntry[]>;
  routingTables: Record<string, RoutingTableEntry[]>;
  dhcpLeases: Record<string, DhcpLease[]>;
  flows: FlowConfig[];
  probes: ProbeResult[];
  activeTransits: ActiveTransit[];
  metrics: SessionMetrics;
  recentTrace: TraceEvent[];
  totalTraceCount: number;
}
