export type ChapterLevel = 'Beginner' | 'Intermediate' | 'Medium' | 'Hard' | 'Advanced' | 'Mastery';

export type ChapterItemStatus = 'ready' | 'simplified' | 'planned';

export interface ChapterLesson {
  id: string;
  title: string;
  kind: 'lesson' | 'mission' | 'lab' | 'boss';
  status: ChapterItemStatus;
  xp: number;
  /** Real interactive target inside the app when ready. */
  launch?: { page: 'campus'; missionId: string } | { page: 'arq' };
  verifyRule: string;
}

export interface NetworkingChapter {
  number: number;
  id: string;
  level: ChapterLevel;
  title: string;
  goal: string;
  prerequisite: string;
  lessons: ChapterLesson[];
}

/**
 * Boot.dev-inspired chronological progression:
 * learn one mental model at a time, pass a real behavioral check, unlock the next layer.
 */
export const NETWORKING_CHAPTERS: NetworkingChapter[] = [
  {
    number: 1,
    id: 'ch-physical-frames',
    level: 'Beginner',
    title: 'Physical Links, Framing & Error Recovery',
    goal: 'Understand how a message turns into bytes and frames on a wire, why drops happen, and how ARQ fixes them.',
    prerequisite: 'None — start here from zero.',
    lessons: [
      {
        id: 'ch1-text-to-frames',
        title: '1.1 How a Text Message Becomes Frames (Simplest)',
        kind: 'lab',
        status: 'ready',
        xp: 100,
        launch: { page: 'arq' },
        verifyRule: 'Reassemble F0–F3 in exact order inside ARQ Studio Day 1.',
      },
      {
        id: 'ch1-stop-and-wait',
        title: '1.2 Stop-and-Wait ARQ: Draw the Missing ACK',
        kind: 'lab',
        status: 'ready',
        xp: 120,
        launch: { page: 'arq' },
        verifyRule: 'Draw the missing return ACK arrow on Day 2 to unblock Rakhib.',
      },
      {
        id: 'ch1-gbn-sr',
        title: '1.3 Go-Back-N vs Selective Repeat Sliding Windows',
        kind: 'boss',
        status: 'ready',
        xp: 300,
        launch: { page: 'arq' },
        verifyRule: 'Complete Day 3 (GBN rewind) and Day 4 (SR NAK 1) in ARQ Studio.',
      },
    ],
  },
  {
    number: 2,
    id: 'ch-ethernet-l2',
    level: 'Intermediate',
    title: 'Hubs, Switches, MAC Learning & Loops',
    goal: 'Contrast dumb Layer-1 repeaters with smart Layer-2 bridges and stop broadcast storms.',
    prerequisite: 'Chapter 1',
    lessons: [
      {
        id: 'ch2-hub-vs-switch',
        title: '2.1 Hub Flooding vs Switch Unicast',
        kind: 'mission',
        status: 'ready',
        xp: 100,
        launch: { page: 'campus', missionId: 'hub-loop-storm' },
        verifyRule: 'Verify Quad Kiosk stops receiving bystander unicast frames.',
      },
      {
        id: 'ch2-loop-storm',
        title: '2.2 Break the Redundant L2 Switch Loop',
        kind: 'boss',
        status: 'ready',
        xp: 150,
        launch: { page: 'campus', missionId: 'hub-loop-storm' },
        verifyRule: 'Eliminate LOOP_GUARD drops while keeping end-to-end delivery.',
      },
      {
        id: 'ch2-vlans-stp',
        title: '2.3 VLANs (802.1Q) & Spanning Tree (STP)',
        kind: 'lesson',
        status: 'planned',
        xp: 200,
        verifyRule: 'Isolate kiosk & admin ports on tagged trunks; converge ring topology.',
      },
    ],
  },
  {
    number: 3,
    id: 'ch-ipv4-routing',
    level: 'Medium',
    title: 'IPv4 Subnets, ARP & Multi-Hop Routing',
    goal: 'Separate end-to-end IPv4 addresses from hop-by-hop MAC headers and route across subnets.',
    prerequisite: 'Chapter 2',
    lessons: [
      {
        id: 'ch3-connect-subnets',
        title: '3.1 Wire Subnets & Follow ARP → ICMP',
        kind: 'mission',
        status: 'ready',
        xp: 100,
        launch: { page: 'campus', missionId: 'festival-rescue' },
        verifyRule: 'Ticket Desk (10.10.1.10/24) receives Echo Reply from 10.20.1.10/24.',
      },
      {
        id: 'ch3-static-routes',
        title: '3.2 Static Routing Between Campus Routers',
        kind: 'mission',
        status: 'ready',
        xp: 120,
        launch: { page: 'campus', missionId: 'campus-defense' },
        verifyRule: 'Add a valid route so Dorms (10.30.1.0/24) reach Ticket Server.',
      },
      {
        id: 'ch3-ipv6-nd',
        title: '3.3 IPv6 Addressing & Neighbor Discovery (NDP)',
        kind: 'lesson',
        status: 'planned',
        xp: 180,
        verifyRule: 'Resolve link-local next hop via ICMPv6 Neighbor Solicitation.',
      },
    ],
  },
  {
    number: 4,
    id: 'ch-performance',
    level: 'Hard',
    title: 'Bandwidth, Queueing, Bufferbloat & Cuts',
    goal: 'Diagnose congestion loss versus oversized buffers and design resilient paths.',
    prerequisite: 'Chapter 3',
    lessons: [
      {
        id: 'ch4-bottleneck',
        title: '4.1 Fix the 1 Mbps Bottleneck (Avoid Bufferbloat)',
        kind: 'mission',
        status: 'ready',
        xp: 150,
        launch: { page: 'campus', missionId: 'festival-rescue' },
        verifyRule: 'Sustain 2.4 Mbps load with ≤ 5% loss, RTT ≤ 80 ms, ≥ 1.5 Mbps goodput.',
      },
      {
        id: 'ch4-trunk-cut',
        title: '4.2 Survive a Severed Campus Trunk',
        kind: 'boss',
        status: 'ready',
        xp: 150,
        launch: { page: 'campus', missionId: 'festival-rescue' },
        verifyRule: 'Restore delivery via repair or alternate switch path under load.',
      },
      {
        id: 'ch4-tcp-cwnd',
        title: '4.3 TCP 3-Way Handshake & Congestion Control (cwnd)',
        kind: 'lesson',
        status: 'planned',
        xp: 220,
        verifyRule: 'Compare UDP drop rate vs TCP sawtooth recovery under loss.',
      },
    ],
  },
  {
    number: 5,
    id: 'ch-services-tls',
    level: 'Advanced',
    title: 'Core Services: DHCP, DNS & HTTPS/TLS',
    goal: 'Boot blank devices dynamically, resolve domain names, and inspect endpoint vs wire privacy.',
    prerequisite: 'Chapter 4',
    lessons: [
      {
        id: 'ch5-dhcp-dora',
        title: '5.1 DHCP DORA Lease Assignment',
        kind: 'mission',
        status: 'ready',
        xp: 120,
        launch: { page: 'campus', missionId: 'dns-dhcp-lab' },
        verifyRule: 'Blank Guest Laptop obtains IPv4 + gateway from pool via DORA.',
      },
      {
        id: 'ch5-dns-lookup',
        title: '5.2 DNS A-Records & Name Resolution',
        kind: 'mission',
        status: 'ready',
        xp: 120,
        launch: { page: 'campus', missionId: 'dns-dhcp-lab' },
        verifyRule: 'Resolve tickets.festival.edu → 10.20.1.10 and reach server.',
      },
      {
        id: 'ch5-tls-model',
        title: '5.3 Endpoint Plaintext vs Opaque TLS Transit',
        kind: 'mission',
        status: 'simplified',
        xp: 100,
        launch: { page: 'campus', missionId: 'festival-rescue' },
        verifyRule: 'Inspect endpoint DELIVERED vs mid-link TX_START TLS teaching record.',
      },
    ],
  },
  {
    number: 6,
    id: 'ch-security-mastery',
    level: 'Mastery',
    title: 'Firewalls, Wi-Fi Range, WAN & Architecture',
    goal: 'Segment campus security boundaries, handle wireless coverage, and prepare for full WAN design.',
    prerequisite: 'Chapter 5',
    lessons: [
      {
        id: 'ch6-firewall-acl',
        title: '6.1 Defensive Firewall ACL (Block :22, Allow :443)',
        kind: 'mission',
        status: 'ready',
        xp: 150,
        launch: { page: 'campus', missionId: 'campus-defense' },
        verifyRule: 'Deny TCP:22 SSH probes with ACL_DENY while keeping HTTPS :443 green.',
      },
      {
        id: 'ch6-wifi-range',
        title: '6.2 Wi-Fi AP Coverage & Distance Rate Bands',
        kind: 'boss',
        status: 'simplified',
        xp: 150,
        launch: { page: 'campus', missionId: 'campus-defense' },
        verifyRule: 'Drag Mobile Scanner inside AP radius (or tune radius) to stop OUT_OF_RANGE.',
      },
      {
        id: 'ch6-nat-wan-bgp',
        title: '6.3 NAT, Dual-ISP Failover, OSPF & BGP Basics',
        kind: 'lesson',
        status: 'planned',
        xp: 300,
        verifyRule: 'Fail over campus egress cleanly across two synthetic ISPs.',
      },
    ],
  },
];
