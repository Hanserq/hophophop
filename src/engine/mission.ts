import { formatBps } from './ip.ts';
import { Topology } from './model.ts';
import { NetworkSimulator } from './simulator.ts';

export interface PredictionOption {
  id: string;
  label: string;
  feedback: string;
  isBest: boolean;
}

export interface MissionStage {
  id: string;
  index: number;
  title: string;
  shortGoal: string;
  problem: string;
  hint: string;
  prediction: {
    prompt: string;
    options: PredictionOption[];
  };
  objectiveLabel: string;
}

export interface MissionEvidence {
  hasInspectedTrace: boolean;
  hasSentHttps: boolean;
  stage4FaultApplied: boolean;
  hasRequestedDhcp?: boolean;
  hasRunDnsLookup?: boolean;
  hasTestedPortProbe?: boolean;
}

export interface StageCheckResult {
  stageId: string;
  passed: boolean;
  headline: string;
  detail: string;
  metricsSummary: string[];
  suggestion?: string;
}

export const MISSION_TARGET = {
  deskId: 'pc-desk',
  deskIp: '10.10.1.10',
  serverId: 'srv-ticket',
  serverIp: '10.20.1.10',
  streamerId: 'pc-eng',
  /** 2.4 Mbps synthetic competing UDP livestream sent from Stream Laptop to Ticket Server. */
  competingRateBps: 2_400_000,
  competingStreamTargetDropRate: 0.05,
  maxProbeRttMs: 80,
  minDeliveredPayloadBps: 1_500_000,
} as const;

export const DNS_DHCP_TARGET = {
  guestId: 'pc-guest',
  libPcId: 'pc-lib',
  dhcpId: 'dhcp-lib',
  dnsId: 'dns-core',
  dnsIp: '10.20.1.53',
  hostname: 'tickets.festival.edu',
  expectedIp: '10.20.1.10',
} as const;

export const LOOP_STORM_TARGET = {
  deskId: 'pc-desk',
  kioskId: 'pc-kiosk',
  kioskIp: '10.10.1.30',
  stageId: 'pc-stage',
  stageIp: '10.10.1.40',
  serverIp: '10.20.1.10',
} as const;

export const DEFENSE_TARGET = {
  dormPcId: 'pc-dorm',
  dormIp: '10.30.1.10',
  dormRouterId: 'rtr-dorm',
  coreRouterId: 'rtr-core',
  firewallId: 'fw-edge',
  apId: 'ap-quad',
  scannerId: 'pc-scan',
  serverIp: '10.20.1.10',
} as const;

/**
 * Returns the competing Festival Livestream endpoints so it always crosses
 * the Core Router <-> Eng Lab Switch trunk!
 */
export const FESTIVAL_STREAM_CONFIG = {
  id: 'festival-stream',
  label: 'Festival Livestream (UDP)',
  srcDeviceId: 'pc-eng',
  dstIp: '10.10.1.20', // Library PC — crosses sw-eng -> rtr-core -> sw-lib!
  rateBps: MISSION_TARGET.competingRateBps,
  payloadBytes: 1200,
} as const;

// ---------------------------------------------------------------------------
// Mission 1: Festival Ticket Desk Rescue (4 stages)
// ---------------------------------------------------------------------------

export const MISSION_STAGES: MissionStage[] = [
  {
    id: 'stage-connect',
    index: 1,
    title: 'Connect the Campus Subnets',
    shortGoal: 'Wire the Library side to the Core Router so Ticket Desk reaches Ticket Server.',
    problem:
      'Festival check-in opens in 20 minutes, but Ticket Desk (10.10.1.10/24) cannot ping Ticket Server (10.20.1.10/24). The Library Switch has no uplink cable to the Core Router yet.',
    hint: 'Pick the Wire tool (W), click Library Switch, then click Core Router. Any free port works (eth0 owns 10.10.1.1/24!).',
    prediction: {
      prompt: 'Before wiring: when Ticket Desk pings 10.20.1.10, what MAC address goes in the first Ethernet frame?',
      options: [
        {
          id: 'server-mac',
          label: 'Ticket Server MAC (10.20.1.10)',
          feedback:
            'Not quite! Ethernet frames only carry the next-hop MAC on the local subnet. Because 10.20.1.10 is in a different subnet, Ticket Desk ARPs for its default gateway (10.10.1.1).',
          isBest: false,
        },
        {
          id: 'gateway-mac',
          label: 'Default Gateway Router MAC (10.10.1.1)',
          feedback:
            'Exactly right! End-to-end IP stays 10.10.1.10 → 10.20.1.10, while Layer-2 dst MAC targets the local router interface (10.10.1.1).',
          isBest: true,
        },
        {
          id: 'broadcast-ip',
          label: 'Broadcast MAC forever',
          feedback:
            'Only the initial ARP Request uses ff:ff:ff:ff:ff:ff. Once resolved, the IP packet uses the router MAC directly.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Ticket Desk receives an ICMP Echo Reply from 10.20.1.10 across Layer-3 routing.',
  },
  {
    id: 'stage-inspect',
    index: 2,
    title: 'Inspect Hops & TLS Model',
    shortGoal: 'Slow playback to 0.25× or Step, run HTTPS Check, and click any trace row or packet.',
    problem:
      'Packets are flowing! Before scaling for festival crowds, verify who sees what on the wire: the Quad Hub repeats unicast traffic to the bystander Kiosk, the Core Router rewrites MACs, and the TLS teaching model hides ticket contents in transit.',
    hint: 'Click "HTTPS Check", switch speed to 0.25× (or click Step), then click any moving packet or row in the Trace tab.',
    prediction: {
      prompt: 'If someone taps the cable between Core Router and Eng Lab Switch, what can they read inside the HTTPS Check packet?',
      options: [
        {
          id: 'plaintext',
          label: 'The full HTTP ticket JSON in plaintext',
          feedback:
            'No — with HTTPS/TLS, the HTTP request and JSON ticket stay encrypted in transit and are visible only at the client and server endpoints.',
          isBest: false,
        },
        {
          id: 'opaque',
          label: 'Only packet metadata & an opaque TLS record',
          feedback:
            'Spot on! In our labeled teaching model (no real cipher implemented), endpoints view plaintext HTTP while intermediate hops see only an opaque TLS record plus L2/L3/L4 headers.',
          isBest: true,
        },
        {
          id: 'nothing',
          label: 'Not even the IP or MAC addresses',
          feedback:
            'Switches and routers still need L2 MACs and L3 IPs to forward packets; TLS protects the application payload, not routing headers.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Send an HTTPS Ticket Check and inspect at least one event in the Trace or 3D scene while routed connectivity stays healthy.',
  },
  {
    id: 'stage-bottleneck',
    index: 3,
    title: 'Fix the 1 Mbps Bottleneck',
    shortGoal: 'Start Festival Stream, watch drops fill the queue, then upgrade link capacity.',
    problem:
      'The media club turned on a 2.4 Mbps UDP Festival Livestream from Stream Laptop to Library PC! The Core Router ↔ Eng Lab trunk is only 1 Mbps with a 6-packet queue, causing heavy tail-drops and latency spikes.',
    hint: 'Click the Core Router ↔ Eng Lab Switch cable and raise its bandwidth from 1 Mbps to 10 Mbps (note: increasing only queue size causes bufferbloat and high RTT!).',
    prediction: {
      prompt: 'If you keep the link at 1 Mbps and only raise its queue limit from 6 to 64 packets, what happens under 2.4 Mbps load?',
      options: [
        {
          id: 'faster',
          label: 'Throughput rises to 2.4 Mbps',
          feedback:
            'Queues cannot invent bandwidth! Output stays capped at 1 Mbps while waiting time balloons.',
          isBest: false,
        },
        {
          id: 'bufferbloat',
          label: 'Queues stay full, latency balloons (bufferbloat), and drops resume once full',
          feedback:
            'Right! Adding buffer depth without bandwidth only delays congestion drops and pushes RTT way up.',
          isBest: true,
        },
        {
          id: 'zero-latency',
          label: 'Zero drops and lower RTT',
          feedback:
            'Packets wait longer in line behind a larger FIFO buffer, so RTT increases instead of shrinking.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Under 2.4 Mbps competing load: ≤ 5% drops, probe RTT ≤ 80 ms, delivered payload ≥ 1.5 Mbps.',
  },
  {
    id: 'stage-repair',
    index: 4,
    title: 'Recover From the Trunk Cut',
    shortGoal: 'Repair the cut link or build an alternate valid path so the festival stays online.',
    problem:
      'A campus crew accidentally severed the trunk link between the Core Router and Eng Lab Switch! Restore end-to-end connectivity with low loss under load — repairing the cut cable OR building a valid alternate route both pass.',
    hint: 'Click the red dashed cut cable and toggle "Repair Link", OR plug a new cable from a free port (or via a new Switch) from Core Router to Eng Lab Switch.',
    prediction: {
      prompt: 'What happens if you try to bypass the Core Router by plugging Ticket Desk directly into Ticket Server?',
      options: [
        {
          id: 'works-faster',
          label: 'Works even faster with fewer hops',
          feedback:
            'Not with these IPv4 subnets! 10.10.1.10/24 and 10.20.1.10/24 are different subnets, so Ticket Desk still sends ARP for its gateway 10.10.1.1 — which fails without the router.',
          isBest: false,
        },
        {
          id: 'fails-arp',
          label: 'Fails because Ticket Desk looks for default gateway 10.10.1.1 across L2',
          feedback:
            'Correct! Subnets define the Layer-3 boundary. Without a router holding 10.10.1.1 and 10.20.1.1, cross-subnet IPv4 fails ARP.',
          isBest: true,
        },
        {
          id: 'auto-reip',
          label: 'The cable automatically changes both IP addresses',
          feedback:
            'Cables are Layer-1 media and never reconfigure IP addresses.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Connectivity restored and sustains 2.4 Mbps load with ≤ 5% drop rate and RTT ≤ 80 ms via any valid topology.',
  },
];

// ---------------------------------------------------------------------------
// Mission 2: DNS & DHCP Launch Lab (3 stages)
// ---------------------------------------------------------------------------

export const DNS_DHCP_STAGES: MissionStage[] = [
  {
    id: 'dns-wire-dhcp',
    index: 1,
    title: 'Wire & Lease IP via DHCP',
    shortGoal: 'Connect Guest Laptop to the Library Switch so it can obtain an IPv4 lease via DHCP DORA.',
    problem:
      'A brand-new Guest Laptop has no IP address and no cable! Wire it into the Library Switch LAN where the DHCP Server (10.10.1.50/24) hands out addresses from 10.10.1.100–150.',
    hint: 'Use Wire Mode (W) to connect Guest Laptop to Library Switch, then try "Request DHCP" to watch DISCOVER → OFFER → REQUEST → ACK.',
    prediction: {
      prompt: 'When Guest Laptop starts with no IP address, how does it reach the DHCP Server?',
      options: [
        {
          id: 'broadcast',
          label: 'Sends a Layer-2/Layer-3 broadcast DHCP DISCOVER (ff:ff:ff:ff:ff:ff)',
          feedback:
            'Right! Because the client has no IP yet and may not know the DHCP server address, it broadcasts DISCOVER on the local LAN.',
          isBest: true,
        },
        {
          id: 'dns-first',
          label: 'Asks DNS for the DHCP server hostname first',
          feedback:
            'Without an IP address or default gateway yet, a host cannot send unicast DNS queries across the network.',
          isBest: false,
        },
        {
          id: 'router-magic',
          label: 'Wait for Ticket Server to push a random IP across subnets',
          feedback:
            'Servers never push IPv4 leases proactively without a client DHCP DISCOVER.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Guest Laptop completes DHCP DORA and receives an IPv4 lease with gateway.',
  },
  {
    id: 'dns-add-record',
    index: 2,
    title: 'Publish tickets.festival.edu',
    shortGoal: 'Add the missing DNS A-record mapping tickets.festival.edu → 10.20.1.10.',
    problem:
      'Festival guests want to visit tickets.festival.edu instead of typing raw IP numbers, but DNS Server (10.20.1.53) only has status.festival.edu. Queries for tickets.festival.edu return NXDOMAIN!',
    hint: 'Select DNS Server in Advanced View and add a record: hostname "tickets.festival.edu" → IP "10.20.1.10".',
    prediction: {
      prompt: 'What happens if a DNS Server cannot find a requested hostname in its records?',
      options: [
        {
          id: 'guesses',
          label: 'It forwards traffic to a random server in 10.20.1.0/24',
          feedback:
            'DNS never guesses an IP! It explicitly responds that the domain was not found (NXDOMAIN / found: false).',
          isBest: false,
        },
        {
          id: 'nxdomain',
          label: 'It returns a negative response (NXDOMAIN / not found)',
          feedback:
            'Correct! The DNS query completes over UDP:53 with found: false, so the client stops before sending any HTTP/ICMP traffic.',
          isBest: true,
        },
        {
          id: 'dhcp-fixes',
          label: 'DHCP automatically invents the A-record',
          feedback:
            'In this campus model, DHCP configures client IPs while DNS records must be registered on the DNS Server.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'DNS lookup to 10.20.1.53 resolves tickets.festival.edu to 10.20.1.10.',
  },
  {
    id: 'dns-resolve-reach',
    index: 3,
    title: 'Resolve & Reach Ticket Server',
    shortGoal: 'Verify full onboarding: DHCP lease → DNS lookup → routed ping to Ticket Server.',
    problem:
      'Now verify the complete guest onboarding sequence from Guest Laptop: obtain an automatic IP via DHCP, resolve tickets.festival.edu via DNS (10.20.1.53), and reach the resolved IP across the Core Router!',
    hint: 'Check that Guest Laptop is wired to the 10.10.1.0/24 LAN, DHCP Server is connected, DNS Server has tickets.festival.edu → 10.20.1.10, and both switches connect to Core Router.',
    prediction: {
      prompt: 'Which protocol and destination port carry a standard DNS query in our simulator?',
      options: [
        {
          id: 'udp-53',
          label: 'UDP port 53',
          feedback:
            'Exactly right! Classic DNS lookups ride lightweight UDP datagrams to port 53.',
          isBest: true,
        },
        {
          id: 'tcp-22',
          label: 'TCP port 22',
          feedback:
            'Port 22 is SSH remote shell, not DNS name resolution.',
          isBest: false,
        },
        {
          id: 'icmp-0',
          label: 'ICMP echo without ports',
          feedback:
            'ICMP has no ports and only tests reachability — DNS uses UDP:53 (and sometimes TCP:53 for large replies).',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Guest Laptop gets DHCP lease, resolves tickets.festival.edu → 10.20.1.10, and receives ICMP Echo Reply across L3 routing.',
  },
];

// ---------------------------------------------------------------------------
// Mission 3: Hub Flood & Loop Storm (3 stages)
// ---------------------------------------------------------------------------

export const HUB_LOOP_STAGES: MissionStage[] = [
  {
    id: 'loop-break',
    index: 1,
    title: 'Break the L2 Triangle Loop',
    shortGoal: 'Remove or disconnect the redundant cable closing the switching loop.',
    problem:
      'The Festival Quad has a redundant ring linking Quad Hub A ↔ West Hub B ↔ Library Switch ↔ North Switch ↔ Quad Hub A! Without Spanning Tree (STP), frames spin endlessly and hit LOOP_GUARD drops.',
    hint: 'Click one redundant cable closing the loop (for example, North Switch ↔ Quad Hub A) and remove or cut it so traffic has a single loop-free path.',
    prediction: {
      prompt: 'Why is an unprotected Layer-2 cycle dangerous even when only one PC sends a single ARP Request?',
      options: [
        {
          id: 'broadcast-storm',
          label: 'Broadcast frames lack a TTL and get multiplied around the cycle forever',
          feedback:
            'Spot on! Unlike IPv4 packets (which decrement TTL), Ethernet headers have no TTL — so hubs and switches repeat broadcasts around loops indefinitely.',
          isBest: true,
        },
        {
          id: 'ttl-stops',
          label: 'Switches decrement Ethernet TTL every hop so loops stop at 64',
          feedback:
            'Ethernet L2 frames have no TTL field; only L3 IPv4 packets carry TTL.',
          isBest: false,
        },
        {
          id: 'faster-load',
          label: 'Traffic automatically load-balances at double speed',
          feedback:
            'Without STP or LACP/routing protocols, redundant L2 links cause forwarding loops and broadcast storms instead of load sharing.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Ticket Desk reaches Ticket Server with zero LOOP_GUARD drops.',
  },
  {
    id: 'loop-replace-hub',
    index: 2,
    title: 'Eliminate Hub Flooding',
    shortGoal: 'Replace or bypass the legacy hubs onto L2 switches so bystanders never overhear unicast.',
    problem:
      'With the loop broken, packets still traverse Quad Hub A and West Hub B. Legacy hubs have zero MAC table and flood every unicast frame to Quad Kiosk and Stage Monitor (WRONG_L2_DEST drops)!',
    hint: 'Add a Switch (or wire directly to Library Switch), connect Ticket Desk, Quad Kiosk, and Stage Monitor to switch ports, and bypass both hubs. Keep Kiosk & Stage Monitor connected!',
    prediction: {
      prompt: 'After MAC learning finishes, what does an L2 Switch do with a unicast frame whose destination MAC is known?',
      options: [
        {
          id: 'flood-all',
          label: 'Repeats it out every port like a hub',
          feedback:
            'That describes a Layer-1 Hub (or a Switch facing an unknown destination). Once learned, a Switch forwards only out the matching port.',
          isBest: false,
        },
        {
          id: 'unicast-one',
          label: 'Forwards it ONLY out the single egress port matching that MAC',
          feedback:
            'Correct! Bystander PCs stay completely quiet and never drop WRONG_L2_DEST frames.',
          isBest: true,
        },
        {
          id: 'rewrites-ip',
          label: 'Rewrites the IP addresses to hide the sender',
          feedback:
            'Switches operate at Layer 2 and never alter IPv4 headers.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Ticket Desk, Quad Kiosk, and Stage Monitor stay reachable with zero LOOP_GUARD drops and zero bystander WRONG_L2_DEST drops on unicast traffic.',
  },
  {
    id: 'loop-verify-unicast',
    index: 3,
    title: 'Verify Clean Switch Unicast',
    shortGoal: 'Confirm pure MAC-learned unicast switching across the entire Quad LAN.',
    problem:
      'Run the final clean-LAN audit: Ticket Desk must reach Ticket Server, Quad Kiosk, and Stage Monitor with switch unicast forwarding confirmed, zero hub flooding, and zero loop drops.',
    hint: 'If any bystander PC still sees WRONG_L2_DEST drops or hubs remain in the path, move that device onto an L2 Switch port.',
    prediction: {
      prompt: 'What happens if you keep a hub between Ticket Desk and Library Switch even after removing the loop?',
      options: [
        {
          id: 'still-floods',
          label: 'Any bystander plugged into that hub still overhears unicast frames',
          feedback:
            'Yes! The Library Switch can unicast downstream, but the hub itself has no MAC table and still repeats every frame to all its ports.',
          isBest: true,
        },
        {
          id: 'switch-teaches',
          label: 'The switch disables flooding inside the upstream hub',
          feedback:
            'Switches cannot give a passive Layer-1 repeater a MAC table.',
          isBest: false,
        },
        {
          id: 'auto-upgrade',
          label: 'The hub automatically upgrades to a switch after 2 pings',
          feedback:
            'Hardware stays L1 until you physically rewire or replace it.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Switch unicast verified (sawSwitchUnicast: true), sawHubFlood: false, zero LOOP_GUARD drops, zero WRONG_L2_DEST drops.',
  },
];

// ---------------------------------------------------------------------------
// Mission 4: Dorm Routing, Firewall & Wi-Fi (3 stages)
// ---------------------------------------------------------------------------

export const CAMPUS_DEFENSE_STAGES: MissionStage[] = [
  {
    id: 'defense-static-route',
    index: 1,
    title: 'Route the Dorms Subnet',
    shortGoal: 'Add a static route on Core Router so return packets reach Dorms (10.30.1.0/24).',
    problem:
      'Dorm Laptop (10.30.1.10/24) sends packets through Dorm Router (10.40.1.2) to Core Router (10.40.1.1), but Core Router has no route back to 10.30.1.0/24! Replies drop with NO_ROUTE.',
    hint: 'Select Core Router in Advanced View and add a Static Route: prefix 10.30.1.0, /24, next-hop 10.40.1.2, egress port eth2.',
    prediction: {
      prompt: 'When Core Router checks its routing table for 10.30.1.10 without a static route to 10.30.1.0/24, what happens?',
      options: [
        {
          id: 'no-route',
          label: 'Core Router drops the reply packet with NO_ROUTE',
          feedback:
            'Exactly! Routers only know directly connected subnets automatically. Remote subnets behind another router require static or dynamic routes.',
          isBest: true,
        },
        {
          id: 'floods-all',
          label: 'Core Router floods IPv4 packets out every port like a hub',
          feedback:
            'Routers never flood unknown unicast IP packets out all interfaces — they drop them with NO_ROUTE.',
          isBest: false,
        },
        {
          id: 'arp-solves',
          label: 'Core Router ARPs for 10.30.1.10 on every subnet',
          feedback:
            'ARP only resolves Layer-2 MAC addresses for directly attached subnets.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Dorm Laptop (10.30.1.10) completes a routed ping to Ticket Server (10.20.1.10) and back.',
  },
  {
    id: 'defense-firewall-acl',
    index: 2,
    title: 'Block SSH :22, Allow HTTPS :443',
    shortGoal: 'Enable or add a Firewall ACL rule denying TCP port 22 from Dorms while keeping HTTPS port 443 open.',
    problem:
      'Security audit alert! Dorms hosts can currently SSH into Ticket Server on TCP:22. Configure the Edge Firewall inline before the Data Center to drop TCP:22 (ACL_DENY) while allowing TCP:443 web check-in.',
    hint: 'Select Edge Firewall in Advanced View. Either toggle ON the starter rule "Block Dorms SSH :22" OR add a deny rule: src 10.30.1.0/24 → dst 10.20.1.10/32, protocol TCP_MODEL, port 22.',
    prediction: {
      prompt: 'How do ordered Firewall ACL rules decide whether to allow or drop a packet?',
      options: [
        {
          id: 'first-match',
          label: 'Top-to-bottom evaluation: the first enabled matching rule wins',
          feedback:
            'Right! Rule order matters. A broad "deny all" placed above "allow HTTPS :443" blocks HTTPS before the allow rule is ever reached.',
          isBest: true,
        },
        {
          id: 'alphabetical',
          label: 'Sorted alphabetically by rule label',
          feedback:
            'Firewall ACLs evaluate by list order (top to bottom), never alphabetically.',
          isBest: false,
        },
        {
          id: 'mac-only',
          label: 'By ignoring IP ports and checking only cable color',
          feedback:
            'Stateful/stateless L3/L4 firewalls inspect IP prefixes, transport protocols, and ports.',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Dorm Laptop → Ticket Server TCP:22 is blocked with ACL_DENY while TCP:443 succeeds.',
  },
  {
    id: 'defense-wifi-range',
    index: 3,
    title: 'Bring Scanner Into Wi-Fi Range',
    shortGoal: 'Expand Courtyard Wi-Fi AP coverage to reach Mobile Scanner so wireless HTTPS works.',
    problem:
      'The gate Mobile Scanner (pc-scan) is linked to Courtyard Wi-Fi AP (wifiRadius 9.0), but it is standing too far away across the Quad (~13.7 units)! Frames drop with OUT_OF_RANGE.',
    hint: 'Select Courtyard Wi-Fi AP, switch to Advanced View, and raise its Wi-Fi radius slider above ~14.0 units until Mobile Scanner falls inside the cyan coverage ring.',
    prediction: {
      prompt: 'In this simplified Wi-Fi AP distance model, what happens as a client gets closer to the AP within range?',
      options: [
        {
          id: 'better-rate',
          label: 'Frames succeed and link rate steps up (6 → 24 → 54 Mbps)',
          feedback:
            'Correct! Closer wireless clients stay inside coverage and receive higher modeled link rates than clients near the edge.',
          isBest: true,
        },
        {
          id: 'same-forever',
          label: 'Distance never affects wireless frames or range',
          feedback:
            'Real Wi-Fi attenuates with distance. Our simplified teaching model enforces an explicit coverage radius (OUT_OF_RANGE beyond it) and distance-tiered link rates.',
          isBest: false,
        },
        {
          id: 'turns-into-router',
          label: 'The AP turns into a DNS server at close range',
          feedback:
            'A Wi-Fi AP acts as a Layer-2 bridge between wireless clients (wlan0) and the wired uplink (eth0).',
          isBest: false,
        },
      ],
    },
    objectiveLabel: 'Mobile Scanner pings 10.20.1.10 and completes TCP:443 HTTPS probe through the AP with zero OUT_OF_RANGE drops.',
  },
];

// ---------------------------------------------------------------------------
// Headless grading helpers (strictly simulated — never hardcoded link IDs!)
// ---------------------------------------------------------------------------

function runHeadlessProbe(topology: Topology, srcId: string, dstIp: string): {
  success: boolean;
  rttMs?: number;
  dropReason?: string;
  dropDeviceName?: string;
  dropLinkLabel?: string;
  sawRouterHop: boolean;
  sawHubFlood: boolean;
  sawSwitchUnicast: boolean;
  failureSummary?: string;
  hopDeviceNames: string[];
  blockedByAclRule?: string;
  resolvedIp?: string;
  assignedIp?: string;
} {
  const sim = new NetworkSimulator(topology);
  const probeId = sim.sendPing(srcId, dstIp, 56, 'grader-ping');
  sim.advanceTo(3_500);
  const probe = sim.getProbes().find((p) => p.probeId === probeId);
  const nameOf = (id?: string) => topology.devices.find((d) => d.id === id)?.name ?? id ?? 'unknown device';
  const linkLabelOf = (id?: string) => topology.links.find((l) => l.id === id)?.label ?? id;

  if (!probe) {
    return {
      success: false,
      sawRouterHop: false,
      sawHubFlood: false,
      sawSwitchUnicast: false,
      hopDeviceNames: [],
      failureSummary: `Could not run probe from ${nameOf(srcId)}.`,
    };
  }
  return {
    success: probe.success,
    rttMs: probe.rttMs,
    dropReason: probe.dropReason,
    dropDeviceName: probe.dropDeviceId ? nameOf(probe.dropDeviceId) : undefined,
    dropLinkLabel: probe.dropLinkId ? linkLabelOf(probe.dropLinkId) : undefined,
    sawRouterHop: probe.sawRouterHop,
    sawHubFlood: probe.sawHubFlood,
    sawSwitchUnicast: probe.sawSwitchUnicast,
    failureSummary: probe.failureSummary,
    hopDeviceNames: probe.hopDevices.map(nameOf),
    blockedByAclRule: probe.blockedByAclRule,
    resolvedIp: probe.resolvedIp,
    assignedIp: probe.assignedIp,
  };
}

function runHeadlessStressTest(topology: Topology): {
  pingSuccess: boolean;
  pingRttMs?: number;
  streamSent: number;
  streamDelivered: number;
  streamDropped: number;
  dropRate: number;
  deliveredPayloadBps: number;
  worstCongestedLink?: string;
  worstCongestedCapBps?: number;
  queueFullDrops: number;
  pingFailure?: string;
} {
  const sim = new NetworkSimulator(topology);
  const warmup = sim.sendPing(MISSION_TARGET.deskId, MISSION_TARGET.serverIp, 56, 'warmup-ping');
  sim.advanceTo(1_000);
  const warmupProbe = sim.getProbes().find((p) => p.probeId === warmup);
  if (!warmupProbe?.success) {
    return {
      pingSuccess: false,
      streamSent: 0,
      streamDelivered: 0,
      streamDropped: 0,
      dropRate: 1,
      deliveredPayloadBps: 0,
      queueFullDrops: 0,
      pingFailure: warmupProbe?.failureSummary ?? 'Ticket Desk cannot reach Ticket Server.',
    };
  }

  const hasEng = topology.devices.some((d) => d.id === 'pc-eng');
  const hasLib = topology.devices.some((d) => d.id === 'pc-lib');
  const srcId = hasEng ? 'pc-eng' : hasLib ? 'pc-lib' : MISSION_TARGET.deskId;
  const dstIp = hasEng
    ? hasLib
      ? '10.10.1.20'
      : MISSION_TARGET.deskIp
    : MISSION_TARGET.serverIp;
  const flow = sim.startTrafficFlow({
    id: 'grader-stream',
    label: 'Festival Livestream',
    srcDeviceId: srcId,
    dstIp,
    rateBps: MISSION_TARGET.competingRateBps,
    payloadBytes: 1200,
  });

  sim.advanceTo(2_500);
  const loadPingId = sim.sendPing(MISSION_TARGET.deskId, MISSION_TARGET.serverIp, 56, 'load-ping');
  sim.advanceTo(4_500);

  const snap = sim.getSnapshot(20);
  const finalFlow = snap.flows.find((f) => f.id === flow.id);
  const loadPing = snap.probes.find((p) => p.probeId === loadPingId);
  const sent = finalFlow?.sentPackets ?? 0;
  const delivered = finalFlow?.deliveredPackets ?? 0;
  const dropped = finalFlow?.droppedPackets ?? 0;
  const dropRate = sent > 0 ? (sent - delivered) / sent : 1;
  const deliveredPayloadBps = snap.metrics.intervalPayloadBpsDelivered;

  let worstCongestedLink: string | undefined;
  let worstCongestedCapBps: number | undefined;
  let worstDrops = 0;
  let queueFullDrops = 0;
  for (const lm of snap.metrics.links) {
    const qDrops = lm.dropsByReason.QUEUE_FULL ?? 0;
    queueFullDrops += qDrops;
    if (qDrops > worstDrops) {
      worstDrops = qDrops;
      worstCongestedLink = lm.label;
      worstCongestedCapBps = lm.capacityBps;
    }
  }

  return {
    pingSuccess: Boolean(loadPing?.success),
    pingRttMs: loadPing?.rttMs,
    streamSent: sent,
    streamDelivered: delivered,
    streamDropped: dropped,
    dropRate,
    deliveredPayloadBps,
    worstCongestedLink,
    worstCongestedCapBps,
    queueFullDrops,
    pingFailure: loadPing?.failureSummary,
  };
}

function evaluateDnsDhcpStage(stageId: string, topology: Topology): StageCheckResult {
  const nameOf = (id?: string) => topology.devices.find((d) => d.id === id)?.name ?? id ?? 'unknown';

  if (stageId === 'dns-wire-dhcp') {
    const sim = new NetworkSimulator(topology);
    const probeId = sim.requestDhcpLease(DNS_DHCP_TARGET.guestId, 'grader-dhcp');
    sim.advanceTo(3_500);
    const probe = sim.getProbes().find((p) => p.probeId === probeId);
    if (probe?.success && probe.assignedIp) {
      return {
        stageId,
        passed: true,
        headline: `DHCP lease acquired: ${probe.assignedIp}`,
        detail: `Guest Laptop completed DISCOVER → OFFER → REQUEST → ACK and configured ${probe.assignedIp}.`,
        metricsSummary: [
          `Assigned IP: ${probe.assignedIp}`,
          `RTT: ${(probe.rttMs ?? 0).toFixed(1)} ms`,
          `Path: ${probe.hopDevices.map(nameOf).join(' → ')}`,
        ],
      };
    }
    return {
      stageId,
      passed: false,
      headline: `No DHCP lease (${probe?.dropReason ?? 'NO_OFFER'})`,
      detail: probe?.failureSummary ?? 'Guest Laptop did not receive a DHCP OFFER/ACK on the LAN.',
      metricsSummary: [
        `Drop reason: ${probe?.dropReason ?? 'ARP_UNRESOLVED / NO_LINK'}`,
        `Last hop: ${nameOf(probe?.dropDeviceId)}`,
      ],
      suggestion: 'Wire Guest Laptop to Library Switch (same Layer-2 broadcast domain as the DHCP Server).',
    };
  }

  if (stageId === 'dns-add-record') {
    const sim = new NetworkSimulator(topology);
    const guest = sim.getTopology().devices.find((d) => d.id === DNS_DHCP_TARGET.guestId);
    let clientId: string = DNS_DHCP_TARGET.libPcId;
    if (guest && guest.interfaces.length > 0) {
      clientId = DNS_DHCP_TARGET.guestId;
    } else if (guest) {
      const dId = sim.requestDhcpLease(DNS_DHCP_TARGET.guestId, 'grader-dhcp-pre');
      sim.advanceTo(2_000);
      const dProbe = sim.getProbes().find((p) => p.probeId === dId);
      if (dProbe?.success) clientId = DNS_DHCP_TARGET.guestId;
    }
    const dnsId = sim.sendDnsLookup(clientId, DNS_DHCP_TARGET.dnsIp, DNS_DHCP_TARGET.hostname, 'grader-dns');
    sim.advanceTo(5_500);
    const dnsProbe = sim.getProbes().find((p) => p.probeId === dnsId);
    if (dnsProbe?.success && dnsProbe.resolvedIp === DNS_DHCP_TARGET.expectedIp) {
      return {
        stageId,
        passed: true,
        headline: `DNS resolved ${DNS_DHCP_TARGET.hostname} → ${dnsProbe.resolvedIp}`,
        detail: `UDP:53 query from ${nameOf(clientId)} matched the A-record on DNS Server.`,
        metricsSummary: [
          `Hostname: ${DNS_DHCP_TARGET.hostname}`,
          `Resolved IP: ${dnsProbe.resolvedIp}`,
          `RTT: ${(dnsProbe.rttMs ?? 0).toFixed(1)} ms`,
        ],
      };
    }
    if (dnsProbe?.resolvedIp && dnsProbe.resolvedIp !== DNS_DHCP_TARGET.expectedIp) {
      return {
        stageId,
        passed: false,
        headline: `Wrong DNS record (${dnsProbe.resolvedIp})`,
        detail: `${DNS_DHCP_TARGET.hostname} resolved to ${dnsProbe.resolvedIp}, expected Ticket Server IP ${DNS_DHCP_TARGET.expectedIp}.`,
        metricsSummary: [`Resolved IP: ${dnsProbe.resolvedIp}`, `Expected: ${DNS_DHCP_TARGET.expectedIp}`],
        suggestion: `Update ${DNS_DHCP_TARGET.hostname} on DNS Server to point to ${DNS_DHCP_TARGET.expectedIp}.`,
      };
    }
    return {
      stageId,
      passed: false,
      headline: dnsProbe?.dropReason ? `DNS unreachable (${dnsProbe.dropReason})` : 'DNS record missing (NXDOMAIN)',
      detail:
        dnsProbe?.failureSummary ??
        `${DNS_DHCP_TARGET.dnsIp} returned no matching record for ${DNS_DHCP_TARGET.hostname}.`,
      metricsSummary: [
        `Client: ${nameOf(clientId)}`,
        `Query: ${DNS_DHCP_TARGET.hostname}`,
        `Result: ${dnsProbe?.dropReason ?? 'NXDOMAIN'}`,
      ],
      suggestion: `Select DNS Server (Advanced View) and add A-record ${DNS_DHCP_TARGET.hostname} → ${DNS_DHCP_TARGET.expectedIp}.`,
    };
  }

  // dns-resolve-reach
  const sim = new NetworkSimulator(topology);
  let assignedIp = sim.getTopology().devices.find((d) => d.id === DNS_DHCP_TARGET.guestId)?.interfaces[0]?.ip;
  if (!assignedIp) {
    const dId = sim.requestDhcpLease(DNS_DHCP_TARGET.guestId, 'grader-dhcp-final');
    sim.advanceTo(2_000);
    const dProbe = sim.getProbes().find((p) => p.probeId === dId);
    if (!dProbe?.success || !dProbe.assignedIp) {
      return {
        stageId,
        passed: false,
        headline: 'Step 1 failed: Guest Laptop has no DHCP lease',
        detail: dProbe?.failureSummary ?? 'Guest Laptop could not obtain an IPv4 address from DHCP Server.',
        metricsSummary: ['DHCP: Failed', 'DNS: Skipped', 'Ping: Skipped'],
        suggestion: 'Wire Guest Laptop to Library Switch so it can reach the DHCP Server.',
      };
    }
    assignedIp = dProbe.assignedIp;
  }

  const dnsId = sim.sendDnsLookup(
    DNS_DHCP_TARGET.guestId,
    DNS_DHCP_TARGET.dnsIp,
    DNS_DHCP_TARGET.hostname,
    'grader-dns-final',
  );
  sim.advanceTo(4_500);
  const dnsProbe = sim.getProbes().find((p) => p.probeId === dnsId);
  if (!dnsProbe?.success || dnsProbe.resolvedIp !== DNS_DHCP_TARGET.expectedIp) {
    return {
      stageId,
      passed: false,
      headline: dnsProbe?.resolvedIp
        ? `Step 2 failed: wrong DNS IP (${dnsProbe.resolvedIp})`
        : 'Step 2 failed: DNS lookup did not resolve',
      detail:
        dnsProbe?.failureSummary ??
        `Expected ${DNS_DHCP_TARGET.hostname} → ${DNS_DHCP_TARGET.expectedIp}.`,
      metricsSummary: [
        `DHCP IP: ${assignedIp}`,
        `DNS: ${dnsProbe?.resolvedIp ?? 'NXDOMAIN / timeout'}`,
        'Ping: Skipped',
      ],
      suggestion: `Add ${DNS_DHCP_TARGET.hostname} → ${DNS_DHCP_TARGET.expectedIp} on DNS Server and check Library ↔ Core ↔ Eng Lab links.`,
    };
  }

  const pingId = sim.sendPing(DNS_DHCP_TARGET.guestId, dnsProbe.resolvedIp, 56, 'grader-ping-final');
  sim.advanceTo(7_500);
  const pingProbe = sim.getProbes().find((p) => p.probeId === pingId);
  if (!pingProbe?.success) {
    return {
      stageId,
      passed: false,
      headline: `Step 3 failed: ping dropped (${pingProbe?.dropReason ?? 'TIMEOUT'})`,
      detail: pingProbe?.failureSummary ?? `Guest Laptop could not reach ${dnsProbe.resolvedIp}.`,
      metricsSummary: [
        `DHCP IP: ${assignedIp}`,
        `DNS: ${dnsProbe.resolvedIp}`,
        `Ping: ${pingProbe?.dropReason ?? 'timeout'}`,
      ],
      suggestion: 'Check that Core Router links both 10.10.1.0/24 and 10.20.1.0/24 subnets.',
    };
  }

  return {
    stageId,
    passed: true,
    headline: 'Full DHCP → DNS → Routed Ping verified!',
    detail: `Guest Laptop leased ${assignedIp}, resolved ${DNS_DHCP_TARGET.hostname} → ${dnsProbe.resolvedIp}, and reached Ticket Server in ${(pingProbe.rttMs ?? 0).toFixed(1)} ms.`,
    metricsSummary: [
      `DHCP IP: ${assignedIp}`,
      `DNS: ${DNS_DHCP_TARGET.hostname} → ${dnsProbe.resolvedIp}`,
      `Ping RTT: ${(pingProbe.rttMs ?? 0).toFixed(1)} ms`,
      `Path: ${pingProbe.hopDevices.map(nameOf).join(' → ')}`,
    ],
  };
}

function evaluateHubLoopStage(stageId: string, topology: Topology): StageCheckResult {
  const sim = new NetworkSimulator(topology);
  const nameOf = (id?: string) => topology.devices.find((d) => d.id === id)?.name ?? id ?? 'unknown';

  const warmupId = sim.sendPing(LOOP_STORM_TARGET.deskId, LOOP_STORM_TARGET.serverIp, 56, 'loop-warmup');
  sim.advanceTo(2_000);
  const warmup = sim.getProbes().find((p) => p.probeId === warmupId);
  const snap1 = sim.getSnapshot(10);
  const loopDrops = snap1.metrics.dropsByReason.LOOP_GUARD ?? 0;

  if (loopDrops > 0) {
    return {
      stageId,
      passed: false,
      headline: `Switching loop active (${loopDrops} LOOP_GUARD drops!)`,
      detail: 'Frames are circulating endlessly around a redundant Layer-2 cycle without STP.',
      metricsSummary: [
        `LOOP_GUARD drops: ${loopDrops}`,
        `Ticket Server ping: ${warmup?.success ? 'OK' : 'Failed'}`,
      ],
      suggestion: 'Disconnect or remove one redundant cable closing the ring (e.g., North Switch ↔ Quad Hub A).',
    };
  }

  if (!warmup?.success) {
    return {
      stageId,
      passed: false,
      headline: `Connectivity broken (${warmup?.dropReason ?? 'UNREACHABLE'})`,
      detail: warmup?.failureSummary ?? 'Ticket Desk cannot reach Ticket Server.',
      metricsSummary: [`LOOP_GUARD drops: 0`, `Drop reason: ${warmup?.dropReason ?? 'UNREACHABLE'}`],
      suggestion: 'Keep a single valid loop-free path from Ticket Desk to Core Router and Eng Lab Switch.',
    };
  }

  if (stageId === 'loop-break') {
    return {
      stageId,
      passed: true,
      headline: 'Loop eliminated — zero LOOP_GUARD drops!',
      detail: `Frames traversed ${warmup.hopDevices.map(nameOf).join(' → ')} cleanly in ${(warmup.rttMs ?? 0).toFixed(1)} ms.`,
      metricsSummary: [
        `LOOP_GUARD drops: 0`,
        `RTT: ${(warmup.rttMs ?? 0).toFixed(1)} ms`,
        `Path: ${warmup.hopDevices.map(nameOf).join(' → ')}`,
      ],
    };
  }

  // Stage 2 & 3: also ensure bystander PCs stay reachable, and measure steady-state unicast ping #2!
  const hasKiosk = topology.devices.some((d) => d.id === LOOP_STORM_TARGET.kioskId);
  const hasStage = topology.devices.some((d) => d.id === LOOP_STORM_TARGET.stageId);
  if (hasKiosk) {
    const kId = sim.sendPing(LOOP_STORM_TARGET.deskId, LOOP_STORM_TARGET.kioskIp, 56, 'loop-kiosk-check');
    sim.advanceTo(3_000);
    const kProbe = sim.getProbes().find((p) => p.probeId === kId);
    if (!kProbe?.success) {
      return {
        stageId,
        passed: false,
        headline: 'Quad Kiosk is disconnected from the LAN',
        detail: 'Reconnect Quad Kiosk to an L2 Switch so you solve hub flooding instead of unplugging bystanders.',
        metricsSummary: ['LOOP_GUARD drops: 0', 'Quad Kiosk reachable: No'],
        suggestion: 'Wire Quad Kiosk to a Switch port alongside Ticket Desk.',
      };
    }
  }
  if (hasStage) {
    const stId = sim.sendPing(LOOP_STORM_TARGET.deskId, LOOP_STORM_TARGET.stageIp, 56, 'loop-stage-check');
    sim.advanceTo(4_000);
    const stProbe = sim.getProbes().find((p) => p.probeId === stId);
    if (!stProbe?.success) {
      return {
        stageId,
        passed: false,
        headline: 'Stage Monitor is disconnected from the LAN',
        detail: 'Reconnect Stage Monitor to an L2 Switch so every Quad host stays online.',
        metricsSummary: ['LOOP_GUARD drops: 0', 'Stage Monitor reachable: No'],
        suggestion: 'Wire Stage Monitor to a Switch port.',
      };
    }
  }

  // Ping #2 after ARP and MAC tables are populated
  const traceStart = sim.getFullTrace().length;
  const secondId = sim.sendPing(LOOP_STORM_TARGET.deskId, LOOP_STORM_TARGET.serverIp, 56, 'loop-second');
  sim.advanceTo(6_000);
  const second = sim.getProbes().find((p) => p.probeId === secondId);
  const secondTrace = sim.getFullTrace().slice(traceStart);
  const wrongL2Events = secondTrace.filter(
    (e) => e.protocol === 'ICMP' && e.kind === 'DROPPED' && e.dropReason === 'WRONG_L2_DEST',
  );
  const finalLoopDrops = sim.getSnapshot(10).metrics.dropsByReason.LOOP_GUARD ?? 0;

  if (finalLoopDrops > 0) {
    return {
      stageId,
      passed: false,
      headline: `Loop detected (${finalLoopDrops} LOOP_GUARD drops)`,
      detail: 'A redundant L2 cycle is still active somewhere in the topology.',
      metricsSummary: [`LOOP_GUARD drops: ${finalLoopDrops}`],
      suggestion: 'Remove the redundant link closing the loop.',
    };
  }

  if (!second?.success) {
    return {
      stageId,
      passed: false,
      headline: `Steady-state ping failed (${second?.dropReason ?? 'TIMEOUT'})`,
      detail: second?.failureSummary ?? 'Ticket Desk lost connectivity to Ticket Server.',
      metricsSummary: [`LOOP_GUARD drops: 0`, `Drop: ${second?.dropReason ?? 'timeout'}`],
    };
  }

  if (wrongL2Events.length > 0 || second.sawHubFlood) {
    const victims = Array.from(new Set(wrongL2Events.map((e) => nameOf(e.deviceId)))).join(', ');
    return {
      stageId,
      passed: false,
      headline: `Hub flooding detected (${wrongL2Events.length} WRONG_L2_DEST drops)`,
      detail: victims
        ? `Legacy hub repeated unicast ICMP frames to bystanders: ${victims}.`
        : 'Unicast traffic is still traversing an L1 hub repeater.',
      metricsSummary: [
        `LOOP_GUARD drops: 0`,
        `Bystander WRONG_L2_DEST: ${wrongL2Events.length}`,
        `Saw hub flood: ${second.sawHubFlood ? 'Yes' : 'No'}`,
      ],
      suggestion: 'Place an L2 Switch in the Quad and wire Ticket Desk, Quad Kiosk, and Stage Monitor to the switch instead of the hubs.',
    };
  }

  if (stageId === 'loop-verify-unicast' && !second.sawSwitchUnicast) {
    return {
      stageId,
      passed: false,
      headline: 'Switch unicast forwarding not observed',
      detail: 'Traffic reached Ticket Server, but no L2 Switch forwarded a learned unicast frame.',
      metricsSummary: ['Switch unicast: No', 'Hub flood: No', 'LOOP_GUARD drops: 0'],
      suggestion: 'Route the Quad devices through an L2 Switch (e.g., Quad Switch or Library Switch).',
    };
  }

  return {
    stageId,
    passed: true,
    headline:
      stageId === 'loop-verify-unicast'
        ? 'Clean MAC-learned switch unicast verified!'
        : 'Hubs bypassed — zero bystander flooding!',
    detail: `Steady-state ping traversed ${second.hopDevices.map(nameOf).join(' → ')} with 0 LOOP_GUARD and 0 WRONG_L2_DEST drops.`,
    metricsSummary: [
      `LOOP_GUARD drops: 0`,
      `Bystander WRONG_L2_DEST: 0`,
      `Switch unicast: ${second.sawSwitchUnicast ? 'Yes' : 'No'}`,
      `RTT: ${(second.rttMs ?? 0).toFixed(1)} ms`,
    ],
  };
}

function evaluateDefenseStage(stageId: string, topology: Topology): StageCheckResult {
  const nameOf = (id?: string) => topology.devices.find((d) => d.id === id)?.name ?? id ?? 'unknown';

  if (stageId === 'defense-static-route') {
    const p = runHeadlessProbe(topology, DEFENSE_TARGET.dormPcId, DEFENSE_TARGET.serverIp);
    if (p.success && p.sawRouterHop) {
      return {
        stageId,
        passed: true,
        headline: 'Dorms subnet routed end-to-end!',
        detail: `Dorm Laptop reached Ticket Server and received its reply via ${p.hopDeviceNames.join(' → ')} in ${(p.rttMs ?? 0).toFixed(1)} ms.`,
        metricsSummary: [
          `Path: ${p.hopDeviceNames.join(' → ')}`,
          `RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`,
          `Router hop verified: Yes`,
        ],
      };
    }
    return {
      stageId,
      passed: false,
      headline: `Dorms blocked at ${p.dropDeviceName ?? 'router'} (${p.dropReason ?? 'NO_ROUTE'})`,
      detail: p.failureSummary ?? 'Return traffic to 10.30.1.0/24 could not be routed back from Core Router.',
      metricsSummary: [
        `Drop reason: ${p.dropReason ?? 'NO_ROUTE'}`,
        `Last hop: ${p.dropDeviceName ?? '—'}`,
      ],
      suggestion:
        'Select Core Router (Advanced View) and add Static Route: prefix 10.30.1.0, /24, next-hop 10.40.1.2, egress port eth2.',
    };
  }

  if (stageId === 'defense-firewall-acl') {
    const sim = new NetworkSimulator(topology);
    const warmId = sim.sendPing(DEFENSE_TARGET.dormPcId, DEFENSE_TARGET.serverIp, 56, 'acl-warmup');
    sim.advanceTo(2_000);
    const warm = sim.getProbes().find((p) => p.probeId === warmId);
    if (!warm?.success) {
      return {
        stageId,
        passed: false,
        headline: `Dorms cannot reach Ticket Server (${warm?.dropReason ?? 'NO_ROUTE'})`,
        detail:
          warm?.dropReason === 'ACL_DENY'
            ? `Your firewall ACL blocked even ICMP ping (${warm.blockedByAclRule ?? 'deny rule'}). Narrow the rule to TCP:22!`
            : warm?.failureSummary ?? 'Fix Dorms static routing before verifying firewall rules.',
        metricsSummary: [`Ping: ${warm?.dropReason ?? 'timeout'}`],
        suggestion:
          warm?.dropReason === 'ACL_DENY'
            ? 'Set the deny rule protocol to TCP_MODEL and dstPort 22 so HTTPS/ICMP remain allowed.'
            : 'Add static route 10.30.1.0/24 via 10.40.1.2 on Core Router (eth2).',
      };
    }

    const sshId = sim.sendTcpPortProbe(DEFENSE_TARGET.dormPcId, DEFENSE_TARGET.serverIp, 22, 'SSH :22 Audit', 'acl-ssh');
    const httpsId = sim.sendTcpPortProbe(DEFENSE_TARGET.dormPcId, DEFENSE_TARGET.serverIp, 443, 'HTTPS :443 Check', 'acl-https');
    sim.advanceTo(5_000);
    const ssh = sim.getProbes().find((p) => p.probeId === sshId);
    const https = sim.getProbes().find((p) => p.probeId === httpsId);

    if (ssh?.success) {
      return {
        stageId,
        passed: false,
        headline: 'Security fail: SSH TCP:22 is still allowed!',
        detail: 'Dorm Laptop completed a TCP:22 probe to Ticket Server. The firewall let SSH straight through.',
        metricsSummary: [
          'SSH :22: ALLOWED (should be ACL_DENY)',
          `HTTPS :443: ${https?.success ? 'Allowed' : https?.dropReason ?? 'Failed'}`,
        ],
        suggestion:
          'Select Edge Firewall (Advanced View) and enable or add a deny rule for src 10.30.1.0/24 → dst 10.20.1.10/32, TCP_MODEL, port 22.',
      };
    }

    if (ssh?.dropReason !== 'ACL_DENY') {
      return {
        stageId,
        passed: false,
        headline: `SSH :22 failed for wrong reason (${ssh?.dropReason ?? 'TIMEOUT'})`,
        detail: ssh?.failureSummary ?? 'Expected an explicit Firewall ACL_DENY drop.',
        metricsSummary: [
          `SSH :22: ${ssh?.dropReason ?? 'timeout'}`,
          `HTTPS :443: ${https?.success ? 'Allowed' : https?.dropReason ?? 'Failed'}`,
        ],
        suggestion: 'Ensure Edge Firewall is wired inline between Core Router and Data Center Switch.',
      };
    }

    if (!https?.success) {
      return {
        stageId,
        passed: false,
        headline: `HTTPS TCP:443 was blocked (${https?.dropReason ?? 'TIMEOUT'})`,
        detail: https?.blockedByAclRule
          ? `Rule "${https.blockedByAclRule}" blocked legitimate HTTPS :443 traffic as well as SSH :22.`
          : https?.failureSummary ?? 'HTTPS :443 probe did not reach Ticket Server.',
        metricsSummary: [
          `SSH :22: ACL_DENY (${ssh.blockedByAclRule ?? 'rule'})`,
          `HTTPS :443: ${https?.dropReason ?? 'timeout'}`,
        ],
        suggestion: 'Restrict your deny rule to destination port 22 (or place an allow rule for port 443 above it).',
      };
    }

    return {
      stageId,
      passed: true,
      headline: 'Firewall policy enforced: SSH blocked, HTTPS allowed!',
      detail: `Rule "${ssh.blockedByAclRule ?? 'ACL deny'}" dropped TCP:22 with ACL_DENY while TCP:443 completed in ${(https.rttMs ?? 0).toFixed(1)} ms.`,
      metricsSummary: [
        `SSH :22: ACL_DENY (${ssh.blockedByAclRule ?? 'matched'})`,
        `HTTPS :443: Allowed (${(https.rttMs ?? 0).toFixed(1)} ms)`,
      ],
    };
  }

  // defense-wifi-range
  const sim = new NetworkSimulator(topology);
  const pingId = sim.sendPing(DEFENSE_TARGET.scannerId, DEFENSE_TARGET.serverIp, 56, 'wifi-ping');
  const httpsId = sim.sendTcpPortProbe(DEFENSE_TARGET.scannerId, DEFENSE_TARGET.serverIp, 443, 'Scanner HTTPS', 'wifi-https');
  sim.advanceTo(4_500);
  const ping = sim.getProbes().find((p) => p.probeId === pingId);
  const https = sim.getProbes().find((p) => p.probeId === httpsId);

  const ap = topology.devices.find((d) => d.id === DEFENSE_TARGET.apId) ?? topology.devices.find((d) => d.type === 'ap');
  const scanner = topology.devices.find((d) => d.id === DEFENSE_TARGET.scannerId);
  let distInfo = '';
  if (ap && scanner) {
    const dx = scanner.position.x - ap.position.x;
    const dz = scanner.position.z - ap.position.z;
    const dist = Math.hypot(dx, dz);
    const radius = ap.wifiRadius ?? 8.5;
    distInfo = `Distance: ${dist.toFixed(1)} / radius ${radius.toFixed(1)}`;
  }

  if (ping?.dropReason === 'OUT_OF_RANGE' || https?.dropReason === 'OUT_OF_RANGE') {
    return {
      stageId,
      passed: false,
      headline: 'Mobile Scanner is OUT_OF_RANGE of the Wi-Fi AP',
      detail: `${distInfo ? `${distInfo}. ` : ''}Wireless frames are dropped because the scanner sits outside the AP coverage ring.`,
      metricsSummary: [
        ...(distInfo ? [distInfo] : []),
        `Ping: ${ping?.dropReason ?? '—'}`,
        `HTTPS :443: ${https?.dropReason ?? '—'}`,
      ],
      suggestion: 'Select Courtyard Wi-Fi AP in Advanced View and raise its Wi-Fi radius slider so Mobile Scanner sits inside the cyan ring.',
    };
  }

  if (!ping?.success || !https?.success) {
    return {
      stageId,
      passed: false,
      headline: `Wireless scanner probe failed (${!ping?.success ? ping?.dropReason ?? 'TIMEOUT' : https?.dropReason ?? 'TIMEOUT'})`,
      detail: !ping?.success
        ? ping?.failureSummary ?? 'Mobile Scanner ping failed.'
        : https?.failureSummary ?? 'Mobile Scanner HTTPS :443 probe failed.',
      metricsSummary: [
        ...(distInfo ? [distInfo] : []),
        `Ping: ${ping?.success ? 'OK' : ping?.dropReason ?? 'timeout'}`,
        `HTTPS :443: ${https?.success ? 'OK' : https?.dropReason ?? 'timeout'}`,
      ],
      suggestion: 'Check that Mobile Scanner links to Courtyard Wi-Fi AP (wlan0) and the AP links to Core Router (eth0).',
    };
  }

  return {
    stageId,
    passed: true,
    headline: 'Mobile Scanner online inside Wi-Fi AP coverage!',
    detail: `Wireless ping and HTTPS :443 reached Ticket Server via ${ping.hopDevices.map(nameOf).join(' → ')} (${(https.rttMs ?? 0).toFixed(1)} ms).`,
    metricsSummary: [
      ...(distInfo ? [distInfo] : []),
      `Ping RTT: ${(ping.rttMs ?? 0).toFixed(1)} ms`,
      `HTTPS :443 RTT: ${(https.rttMs ?? 0).toFixed(1)} ms`,
    ],
  };
}

export function evaluateStage(
  stageId: string,
  topology: Topology,
  evidence: MissionEvidence,
): StageCheckResult {
  if (stageId === 'stage-connect') {
    const p = runHeadlessProbe(topology, MISSION_TARGET.deskId, MISSION_TARGET.serverIp);
    if (p.success) {
      return {
        stageId,
        passed: true,
        headline: 'Subnets connected across Layer-3 routing!',
        detail: `ICMP Echo Reply returned via ${p.hopDeviceNames.join(' → ')} in ${(p.rttMs ?? 0).toFixed(1)} ms.`,
        metricsSummary: [
          `Path: ${p.hopDeviceNames.join(' → ')}`,
          `RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`,
          `Router hop verified: ${p.sawRouterHop ? 'Yes' : 'No'}`,
        ],
      };
    }
    return {
      stageId,
      passed: false,
      headline: `Blocked at ${p.dropDeviceName ?? 'network'} (${p.dropReason ?? 'UNREACHABLE'})`,
      detail: p.failureSummary ?? 'Ticket Desk received no reply from 10.20.1.10.',
      metricsSummary: [`Drop reason: ${p.dropReason ?? 'ARP_UNRESOLVED'}`, `Last hop: ${p.dropDeviceName ?? '—'}`],
      suggestion:
        'Connect any free port on Library Switch to a free port on Core Router (eth0 owns 10.10.1.1/24), or wire through an intermediate switch.',
    };
  }

  if (stageId === 'stage-inspect') {
    const p = runHeadlessProbe(topology, MISSION_TARGET.deskId, MISSION_TARGET.serverIp);
    if (!p.success) {
      return {
        stageId,
        passed: false,
        headline: 'Connectivity broken — restore routing first',
        detail: p.failureSummary ?? 'Ticket Desk cannot reach Ticket Server.',
        metricsSummary: [`Drop reason: ${p.dropReason ?? 'UNREACHABLE'}`],
        suggestion: 'Ensure Library Switch still connects to Core Router and Core Router connects to Eng Lab Switch.',
      };
    }
    if (!evidence.hasSentHttps || !evidence.hasInspectedTrace) {
      return {
        stageId,
        passed: false,
        headline: 'Almost there — run and inspect an HTTPS Check',
        detail: `Routing works (${(p.rttMs ?? 0).toFixed(1)} ms), but ${!evidence.hasSentHttps ? 'send an HTTPS Check' : 'click any packet or Trace row to inspect its headers and OSI mapping'}.`,
        metricsSummary: [
          `HTTPS Check sent: ${evidence.hasSentHttps ? 'Yes' : 'No'}`,
          `Trace/Packet inspected: ${evidence.hasInspectedTrace ? 'Yes' : 'No'}`,
        ],
        suggestion: 'Press "HTTPS Check", then click any moving packet or row in the Trace tab.',
      };
    }
    return {
      stageId,
      passed: true,
      headline: 'Hop-by-hop headers & TLS model verified!',
      detail: `Confirmed Layer-3 routing via ${p.hopDeviceNames.join(' → ')}, endpoint-vs-wire TLS view, and live inspection.`,
      metricsSummary: [`RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`, `Router hop: Yes`, `HTTPS inspected: Yes`],
    };
  }

  if (stageId === 'stage-bottleneck' || stageId === 'stage-repair') {
    if (stageId === 'stage-repair' && !evidence.stage4FaultApplied) {
      return {
        stageId,
        passed: false,
        headline: 'Trigger the construction cut first',
        detail: 'Press "Simulate Trunk Cut" to test fault recovery on your topology.',
        metricsSummary: ['Waiting for trunk fault event'],
      };
    }
    const s = runHeadlessStressTest(topology);
    const dropPct = (s.dropRate * 100).toFixed(1);
    const summary = [
      `Stream drop rate: ${dropPct}% (${s.streamDropped}/${s.streamSent} lost)`,
      `Load probe RTT: ${s.pingRttMs !== undefined ? `${s.pingRttMs.toFixed(1)} ms` : 'timeout'}`,
      `Delivered payload: ${formatBps(s.deliveredPayloadBps)}`,
    ];

    if (!s.pingSuccess) {
      if (s.queueFullDrops > 0) {
        return {
          stageId,
          passed: false,
          headline: `Congested: ${dropPct}% stream dropped (ping also dropped!)`,
          detail: s.worstCongestedLink
            ? `${s.queueFullDrops} QUEUE_FULL drops hit ${s.worstCongestedLink} (${formatBps(s.worstCongestedCapBps ?? 0)} capacity vs ${formatBps(MISSION_TARGET.competingRateBps)} competing load).`
            : `${s.queueFullDrops} packets were tail-dropped under congestion.`,
          metricsSummary: summary,
          suggestion:
            'Click the bottleneck cable and raise capacity to ≥ 5 Mbps (10 Mbps recommended), or add a higher-capacity link.',
        };
      }
      return {
        stageId,
        passed: false,
        headline: 'Connectivity lost under test',
        detail: s.pingFailure ?? 'Ticket Desk ping failed during the stress test.',
        metricsSummary: summary,
        suggestion:
          stageId === 'stage-repair'
            ? 'Repair the red cut cable OR add an alternate valid cable/switch between Core Router and Eng Lab Switch.'
            : 'Reconnect any broken path between Ticket Desk and Ticket Server.',
      };
    }

    if (s.dropRate > MISSION_TARGET.competingStreamTargetDropRate) {
      return {
        stageId,
        passed: false,
        headline: `Congested: ${dropPct}% packets dropped`,
        detail: s.worstCongestedLink
          ? `QUEUE_FULL drops hit ${s.worstCongestedLink} (${formatBps(s.worstCongestedCapBps ?? 0)} capacity vs ${formatBps(MISSION_TARGET.competingRateBps)} competing load).`
          : `Delivered ${formatBps(s.deliveredPayloadBps)} with too many queue drops.`,
        metricsSummary: summary,
        suggestion: 'Click the bottleneck cable and raise capacity to ≥ 5 Mbps (10 Mbps recommended), or add a higher-capacity link.',
      };
    }

    if ((s.pingRttMs ?? Infinity) > MISSION_TARGET.maxProbeRttMs) {
      return {
        stageId,
        passed: false,
        headline: `Bufferbloat detected (${(s.pingRttMs ?? 0).toFixed(1)} ms RTT)`,
        detail:
          'Packet loss looks low, but ping RTT exceeded 80 ms because packets sat waiting in an oversized buffer on a slow link!',
        metricsSummary: summary,
        suggestion: 'Increase link bandwidth (capacity), not just queue depth.',
      };
    }

    if (s.deliveredPayloadBps < MISSION_TARGET.minDeliveredPayloadBps) {
      return {
        stageId,
        passed: false,
        headline: `Goodput too low (${formatBps(s.deliveredPayloadBps)})`,
        detail: `Competing flow needs ≥ ${formatBps(MISSION_TARGET.minDeliveredPayloadBps)} delivered payload throughput.`,
        metricsSummary: summary,
        suggestion: 'Upgrade the slowest link along the Core Router ↔ Eng Lab path.',
      };
    }

    return {
      stageId,
      passed: true,
      headline:
        stageId === 'stage-repair'
          ? 'Campus recovered and resilient under load!'
          : 'Bottleneck solved — smooth low-loss delivery!',
      detail: `Sustained ${formatBps(MISSION_TARGET.competingRateBps)} competing traffic with ${dropPct}% loss and ${(s.pingRttMs ?? 0).toFixed(1)} ms RTT.`,
      metricsSummary: summary,
    };
  }

  if (stageId.startsWith('dns-')) {
    return evaluateDnsDhcpStage(stageId, topology);
  }

  if (stageId.startsWith('loop-')) {
    return evaluateHubLoopStage(stageId, topology);
  }

  if (stageId.startsWith('defense-')) {
    return evaluateDefenseStage(stageId, topology);
  }

  if (stageId.startsWith('lib-') || stageId.startsWith('dorm-') || stageId.startsWith('wifi-') || stageId.startsWith('lock-')) {
    return evaluateExtraMissionStage(stageId, topology);
  }

  return {
    stageId,
    passed: false,
    headline: 'Unknown stage',
    detail: 'Stage definition missing.',
    metricsSummary: [],
  };
}

// ---------------------------------------------------------------------------
// Missions 5–8: Library Subnet/Switch, Dorm Outage, Lecture Wi-Fi, Zero-Trust
// ---------------------------------------------------------------------------

export const LIBRARY_MESH_STAGES: MissionStage[] = [
  {
    id: 'lib-subnet-fix',
    index: 1,
    title: 'Fix the Wrong Subnet Desk',
    shortGoal: 'Re-IP Misconfigured Student Desk from 10.10.2.25/24 to 10.10.1.25/24.',
    problem: 'One Library desk cannot reach the Reading Room Printer Server (10.10.1.10/24). Someone typed 10.10.2.25/24 instead of 10.10.1.25/24!',
    hint: 'Select Student Desk in Advanced View → IPv4 tab → set IP 10.10.1.25, prefix 24.',
    prediction: {
      prompt: 'Why does a PC on 10.10.2.25/24 fail to talk directly to 10.10.1.10/24 over the same switch?',
      options: [
        { id: 'diff-subnet', label: 'Different /24 network prefixes — tries to send via a gateway', feedback: 'Yes! The third octet differs (2 vs 1), so IP treats it as a remote subnet.', isBest: true },
        { id: 'bad-cable', label: 'Switches reject odd IP addresses', feedback: 'Switches operate at Layer 2 and do not inspect IP octets.', isBest: false },
      ],
    },
    objectiveLabel: 'Student Desk reaches Printer Server (10.10.1.10) directly over L2.',
  },
  {
    id: 'lib-swap-hub',
    index: 2,
    title: 'Silence the Library Hub',
    shortGoal: 'Replace Reading Room Hub with a Switch so bystander desks stop hearing private frames.',
    problem: 'Every print job repeats out to the Quiet Kiosk because the room runs on a legacy Layer-1 Hub.',
    hint: 'Remove Reading Room Hub, place + Switch, wire Student Desk, Quiet Kiosk, and Printer Server to it.',
    prediction: {
      prompt: 'After swapping a Hub for a Switch, what happens on the second ping between Desk and Server?',
      options: [
        { id: 'unicast', label: 'Switch unicasts strictly between Desk and Server ports', feedback: 'Correct! MAC learning keeps Quiet Kiosk silent.', isBest: true },
        { id: 'still-floods', label: 'Every port still gets a copy', feedback: 'Only hubs and unknown-unicast/broadcast frames flood.', isBest: false },
      ],
    },
    objectiveLabel: 'Printer reachable AND Quiet Kiosk receives 0 leaked unicast ICMP frames.',
  },
];

export const DORM_OUTAGE_STAGES: MissionStage[] = [
  {
    id: 'dorm-repair-uplink',
    index: 1,
    title: 'Repair the Cut Dorm Trunk',
    shortGoal: 'Bring the severed Dorm Router ↔ Core Router cable back UP.',
    problem: 'Maintenance severed the fiber trunk leaving Dorms (10.30.1.0/24) isolated from the campus core.',
    hint: 'Click the red dashed cable between Dorm Router and Core Router → Repair Link (Up).',
    prediction: {
      prompt: 'What drop reason appears when sending toward a link marked DOWN?',
      options: [
        { id: 'link-down', label: 'LINK_DOWN', feedback: 'Exact match — dropped immediately before serialization.', isBest: true },
        { id: 'ttl', label: 'TTL_EXPIRED', feedback: 'TTL only hits 0 when packets bounce between routing loops.', isBest: false },
      ],
    },
    objectiveLabel: 'Dorm Router ↔ Core Router trunk UP and forwarding.',
  },
  {
    id: 'dorm-add-routes',
    index: 2,
    title: 'Restore Two-Way Static Routes',
    shortGoal: 'Teach Dorm Router how to reach 10.20.1.0/24 and Core Router how to return to 10.30.1.0/24.',
    problem: 'The cable is up, yet pings still fail with NO_ROUTE because both routers lost their static entries.',
    hint: 'Add 10.20.1.0/24 via 10.99.1.1 (eth1) on Dorm Router and 10.30.1.0/24 via 10.99.1.2 (eth0) on Core Router.',
    prediction: {
      prompt: 'Why is a one-way static route to 10.20.1.0/24 NOT enough for ping to succeed?',
      options: [
        { id: 'return-path', label: 'Echo Reply needs a reverse route back to 10.30.1.0/24', feedback: 'Yes! Routing is always checked independently in each direction.', isBest: true },
        { id: 'one-way-ok', label: 'Ping automatically remembers the reverse path', feedback: 'IPv4 routers are stateless per packet and never cache ping return paths.', isBest: false },
      ],
    },
    objectiveLabel: 'Dorm PC (10.30.1.10) completes round-trip ICMP ping to Server (10.20.1.10).',
  },
];

export const LECTURE_WIFI_STAGES: MissionStage[] = [
  {
    id: 'wifi-bring-range',
    index: 1,
    title: 'Bring Lecture Laptops Inside Signal',
    shortGoal: 'Drag both laptops inside the AP cyan ring (or widen AP radius) to eliminate OUT_OF_RANGE.',
    problem: 'Two wireless laptops in the Lecture Hall sit outside the AP coverage ring and fail to connect.',
    hint: 'Drag Front Laptop and Back Laptop closer to Lecture AP (or tune AP Signal Radius).',
    prediction: {
      prompt: 'In our simplified distance model, what happens to rate as a laptop moves closer to the AP?',
      options: [
        { id: 'steps-up', label: 'Rate steps up (6 → 24 → 54 Mbps)', feedback: 'Correct! Closer signal gives stronger modeled PHY rate tiers.', isBest: true },
        { id: 'constant', label: 'Rate is infinite regardless of distance', feedback: 'Wireless throughput drops with range and disconnects past radius.', isBest: false },
      ],
    },
    objectiveLabel: 'Both Lecture laptops ping Stream Server (10.10.1.10) cleanly.',
  },
  {
    id: 'wifi-clear-congestion',
    index: 2,
    title: 'Widen the 1 Mbps Lecture Uplink',
    shortGoal: 'Upgrade Lecture AP ↔ Stream Server uplink from 1 Mbps to ≥ 5 Mbps under 2.4 Mbps load.',
    problem: 'Even in wireless range, the shared wired uplink behind the AP is stuck at 1 Mbps and tail-drops video.',
    hint: 'Click the AP ↔ Stream Server cable and raise Bandwidth to 10 Mbps.',
    prediction: {
      prompt: 'When Wi-Fi clients are close (54 Mbps) but the AP uplink is 1 Mbps, where is the bottleneck?',
      options: [
        { id: 'uplink', label: 'The 1 Mbps wired uplink (slowest hop wins)', feedback: 'Exactly! End-to-end throughput is capped by the narrowest link.', isBest: true },
        { id: 'wifi-fast', label: 'Wi-Fi magically averages out to 27 Mbps', feedback: 'Pipelines cannot exceed their narrowest pipe.', isBest: false },
      ],
    },
    objectiveLabel: '2.4 Mbps stream sustains ≤ 5% drop rate and RTT ≤ 80 ms.',
  },
];

export const CAMPUS_LOCKDOWN_STAGES: MissionStage[] = [
  {
    id: 'lock-deny-ssh',
    index: 1,
    title: 'Block External SSH :22',
    shortGoal: 'Add a Firewall ACL denying TCP_MODEL port 22 to Server (10.10.1.20/32).',
    problem: 'Admin SSH (:22) on the Ticket Server is exposed directly to the Public Kiosk across the inline Firewall.',
    hint: 'Click Perimeter Firewall → ACL tab → deny TCP_MODEL dst 10.10.1.20/32 port 22.',
    prediction: {
      prompt: 'Which drop reason logs when a Firewall ACL blocks an SSH probe?',
      options: [
        { id: 'acl-deny', label: 'ACL_DENY', feedback: 'Spot on! Logged as ACL_BLOCKED in the Trace tab.', isBest: true },
        { id: 'no-link', label: 'NO_LINK', feedback: 'The cable is up — policy denied the packet.', isBest: false },
      ],
    },
    objectiveLabel: 'SSH :22 dropped with ACL_DENY while HTTPS :443 stays allowed.',
  },
  {
    id: 'lock-dns-fix',
    index: 2,
    title: 'Publish Secure Ticket DNS Record',
    shortGoal: 'Add tickets.festival.edu → 10.10.1.20 on DNS Server while keeping firewall policy active.',
    problem: 'Public Kiosk can reach HTTPS :443 by IP, but cannot resolve tickets.festival.edu yet!',
    hint: 'Select DNS Server → Records tab → add tickets.festival.edu → 10.10.1.20.',
    prediction: {
      prompt: 'Does blocking TCP :22 on the Firewall stop UDP :53 DNS lookups?',
      options: [
        { id: 'no', label: 'No — ACL only matches TCP_MODEL port 22', feedback: 'Right! Least-privilege rules block only risky ports.', isBest: true },
        { id: 'yes', label: 'Yes — firewall drops every packet', feedback: 'Default policy is allow; only matching deny rules drop.', isBest: false },
      ],
    },
    objectiveLabel: 'DNS resolves tickets.festival.edu → 10.10.1.20 AND SSH :22 stays denied.',
  },
];

function evaluateExtraMissionStage(stageId: string, topology: Topology): StageCheckResult {
  if (stageId === 'lib-subnet-fix') {
    const desk = topology.devices.find((d) => d.id === 'pc-lib-bad');
    const ip = desk?.interfaces[0]?.ip;
    const p = runHeadlessProbe(topology, 'pc-lib-bad', '10.10.1.10');
    return p.success
      ? { stageId, passed: true, headline: 'Subnet fixed!', detail: `Student Desk (${ip}/24) reached Printer Server in ${(p.rttMs ?? 0).toFixed(1)} ms.`, metricsSummary: [`IP: ${ip}/24`, `RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`] }
      : { stageId, passed: false, headline: 'Still mismatched', detail: `Student Desk is on ${ip ?? 'no IP'}. Change it to 10.10.1.25/24.`, metricsSummary: [`Current IP: ${ip ?? 'none'}`], suggestion: 'Select Student Desk → IPv4 tab → 10.10.1.25 /24.' };
  }

  if (stageId === 'lib-swap-hub') {
    const sim = new NetworkSimulator(topology);
    sim.sendPing('pc-lib-bad', '10.10.1.10', 56);
    sim.advanceTo(1_000);
    const before = sim.getFullTrace().length;
    const pid = sim.sendPing('pc-lib-bad', '10.10.1.10', 56);
    sim.advanceTo(2_000);
    const p = sim.getProbes().find((x) => x.probeId === pid);
    const leaked = sim.getFullTrace().slice(before).some((e) => e.deviceId === 'pc-kiosk-lib' && e.protocol === 'ICMP');
    return p?.success && !leaked
      ? { stageId, passed: true, headline: 'Hub replaced with private Switch!', detail: 'Quiet Kiosk received 0 leaked frames.', metricsSummary: ['Leaked frames: 0', `RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`] }
      : { stageId, passed: false, headline: leaked ? 'Hub still leaking to Quiet Kiosk!' : 'Printer unreachable', detail: 'Replace Reading Room Hub with a Switch.', metricsSummary: [`Leaked: ${leaked ? 'Yes' : 'No'}`, `Ping: ${p?.success ? 'OK' : 'FAIL'}`] };
  }

  if (stageId === 'dorm-repair-uplink') {
    const link = topology.links.find((l) => (l.a.deviceId === 'rtr-dorm' && l.b.deviceId === 'rtr-core') || (l.b.deviceId === 'rtr-dorm' && l.a.deviceId === 'rtr-core'));
    return link?.up
      ? { stageId, passed: true, headline: 'Dorm fiber trunk repaired!', detail: 'Physical link between Dorm Router and Core Router is UP.', metricsSummary: ['Link state: UP'] }
      : { stageId, passed: false, headline: 'Trunk still down', detail: 'Repair the red dashed cable between Dorm Router and Core Router.', metricsSummary: ['Link state: DOWN'] };
  }

  if (stageId === 'dorm-add-routes') {
    const p = runHeadlessProbe(topology, 'pc-dorm-out', '10.20.1.10');
    return p.success
      ? { stageId, passed: true, headline: 'Two-way static routing restored!', detail: `RTT ${(p.rttMs ?? 0).toFixed(1)} ms across Dorm Router & Core Router.`, metricsSummary: [`RTT: ${(p.rttMs ?? 0).toFixed(1)} ms`] }
      : { stageId, passed: false, headline: `Blocked (${p.dropReason ?? 'NO_ROUTE'})`, detail: p.failureSummary ?? 'One or both routers lack static routes.', metricsSummary: [`Drop: ${p.dropReason ?? 'NO_ROUTE'}`], suggestion: 'Add 10.20.1.0/24 via 10.99.1.1 on Dorm Router and 10.30.1.0/24 via 10.99.1.2 on Core Router.' };
  }

  if (stageId === 'wifi-bring-range') {
    const p1 = runHeadlessProbe(topology, 'pc-lec-1', '10.10.1.10');
    const p2 = runHeadlessProbe(topology, 'pc-lec-2', '10.10.1.10');
    return p1.success && p2.success
      ? { stageId, passed: true, headline: 'Both lecture laptops online!', detail: 'Zero OUT_OF_RANGE drops.', metricsSummary: [`Front: ${(p1.rttMs ?? 0).toFixed(1)} ms`, `Back: ${(p2.rttMs ?? 0).toFixed(1)} ms`] }
      : { stageId, passed: false, headline: 'Laptop(s) still out of range', detail: `Front: ${p1.dropReason ?? 'OK'} · Back: ${p2.dropReason ?? 'OK'}.`, metricsSummary: ['Drag laptops closer to Lecture AP or raise radius.'] };
  }

  if (stageId === 'wifi-clear-congestion') {
    const sim = new NetworkSimulator(topology);
    sim.sendPing('pc-lec-1', '10.10.1.10', 56);
    sim.advanceTo(800);
    const f = sim.startTrafficFlow({ id: 'ws', label: 'Lecture', srcDeviceId: 'pc-lec-1', dstIp: '10.10.1.10', rateBps: 2_400_000, payloadBytes: 1200 });
    sim.advanceTo(2_200);
    const pid = sim.sendPing('pc-lec-2', '10.10.1.10', 56, 'wp');
    sim.advanceTo(4_000);
    const snap = sim.getSnapshot(10);
    const fl = snap.flows.find((x) => x.id === f.id);
    const pr = snap.probes.find((x) => x.probeId === pid);
    const dropRate = fl && fl.sentPackets > 0 ? (fl.sentPackets - fl.deliveredPackets) / fl.sentPackets : 1;
    return pr?.success && dropRate <= 0.05 && (pr.rttMs ?? 999) <= 80
      ? { stageId, passed: true, headline: 'Smooth lecture stream!', detail: `Loss ${(dropRate * 100).toFixed(1)}% · RTT ${(pr.rttMs ?? 0).toFixed(1)} ms.`, metricsSummary: [`Loss: ${(dropRate * 100).toFixed(1)}%`] }
      : { stageId, passed: false, headline: `Uplink congested (${(dropRate * 100).toFixed(1)}% dropped)`, detail: 'Upgrade Lecture AP ↔ Stream Server bandwidth to 10 Mbps.', metricsSummary: [`Loss: ${(dropRate * 100).toFixed(1)}%`] };
  }

  if (stageId === 'lock-deny-ssh' || stageId === 'lock-dns-fix') {
    const sim = new NetworkSimulator(topology);
    const ssh = sim.sendTcpPortProbe('pc-pub', '10.10.1.20', 22, 'SSH', 'lssh');
    const https = sim.sendHttpModelCheck('pc-pub', '10.10.1.20');
    const dns = stageId === 'lock-dns-fix' ? sim.sendDnsLookup('pc-pub', '10.10.1.53', 'tickets.festival.edu', 'ldns') : undefined;
    sim.advanceTo(2_500);
    const sp = sim.getProbes().find((p) => p.probeId === ssh);
    const hp = sim.getProbes().find((p) => p.probeId === https);
    const dp = dns ? sim.getProbes().find((p) => p.probeId === dns) : undefined;
    const aclOk = sp?.dropReason === 'ACL_DENY' && Boolean(hp?.success);
    const dnsOk = !dns || (Boolean(dp?.success) && dp?.resolvedIp === '10.10.1.20');
    return aclOk && dnsOk
      ? { stageId, passed: true, headline: stageId === 'lock-dns-fix' ? 'Lockdown complete!' : 'SSH :22 blocked, HTTPS :443 open!', detail: 'Defensive ACL verified.', metricsSummary: ['SSH :22: ACL_DENY', 'HTTPS :443: OK', ...(dns ? ['DNS: 10.10.1.20'] : [])] }
      : { stageId, passed: false, headline: 'Policy check incomplete', detail: `SSH: ${sp?.dropReason ?? 'ALLOWED'} · HTTPS: ${hp?.success ? 'OK' : 'FAIL'}${dns ? ` · DNS: ${dp?.resolvedIp ?? 'NXDOMAIN'}` : ''}.`, metricsSummary: ['Block TCP_MODEL :22 to 10.10.1.20/32'] };
  }

  return { stageId, passed: false, headline: 'Unknown stage', detail: 'Missing grader.', metricsSummary: [] };
}
