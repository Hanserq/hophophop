/**
 * Reusable structured lesson content schema for LearnComps / HOP HOP HOP.
 * Pure TypeScript — zero React / DOM / WebGL imports.
 *
 * Powers progressive disclosure: concise on-screen definition + analogy on the card,
 * plus an optional deep Learn More drawer with theory, worked numerical examples,
 * SVG diagram keys, protocol steps, comparisons, misconceptions, RFC references,
 * experiments, and comprehension checks.
 */

export type SkillId =
  | 'links-framing'
  | 'arq-recovery'
  | 'l2-switching'
  | 'ip-subnetting'
  | 'arp-routing'
  | 'queueing-perf'
  | 'transport-udp-tcp'
  | 'dhcp-dns'
  | 'security-tls-acl'
  | 'wireless-wan';

export interface SkillMeta {
  id: SkillId;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}

export const SKILL_CATALOG: SkillMeta[] = [
  { id: 'links-framing', label: 'Physical Links & Delay', shortLabel: 'Links', color: '#0284c7', description: 'Bandwidth, propagation delay, serialization, and link state.' },
  { id: 'arq-recovery', label: 'ARQ & Error Recovery', shortLabel: 'ARQ', color: '#4f46e5', description: 'Framing, sequence numbers, ACKs, timers, Go-Back-N, and Selective Repeat.' },
  { id: 'l2-switching', label: 'Ethernet, Hubs & Switches', shortLabel: 'L2 Switch', color: '#0d9488', description: 'Hub flooding vs MAC learning, star topologies, and L2 loop prevention.' },
  { id: 'ip-subnetting', label: 'IPv4 & CIDR Subnetting', shortLabel: 'IPv4', color: '#2563eb', description: 'Network prefixes, subnet masks, locality checks, and host addressing.' },
  { id: 'arp-routing', label: 'ARP & Multi-Hop Routing', shortLabel: 'Routing', color: '#7c3aed', description: 'IP-to-MAC resolution, gateways, TTL decrement, and static routes.' },
  { id: 'queueing-perf', label: 'Queueing & Bufferbloat', shortLabel: 'Queues', color: '#d97706', description: 'Drop-tail queues, congestion loss, latency vs throughput, and resilience.' },
  { id: 'transport-udp-tcp', label: 'Transport (UDP & TCP)', shortLabel: 'Transport', color: '#ea580c', description: 'Datagram pacing vs reliable byte streams and congestion control.' },
  { id: 'dhcp-dns', label: 'DHCP & DNS Services', shortLabel: 'Services', color: '#059669', description: 'Dynamic DORA IP assignment and hostname A-record resolution.' },
  { id: 'security-tls-acl', label: 'TLS Model & Firewall ACLs', shortLabel: 'Security', color: '#dc2626', description: 'Endpoint vs wire privacy and ordered first-match packet filtering.' },
  { id: 'wireless-wan', label: 'Wi-Fi Range & WAN Scale', shortLabel: 'Wi-Fi/WAN', color: '#475569', description: 'Distance-to-rate wireless modeling, NAT, ISP failover, and dynamic routing.' },
];

export type ScopeStatus = 'implemented' | 'simplified' | 'planned';

export type DiagramKind =
  | 'bandwidth-delay'
  | 'queue-drain'
  | 'sw-arq'
  | 'gbn-window'
  | 'sr-window'
  | 'hub-vs-switch'
  | 'subnet-mask'
  | 'router-rewrite'
  | 'dhcp-dora'
  | 'tls-boundary'
  | 'wifi-rings';

export interface ComparisonTable {
  leftLabel: string;
  rightLabel: string;
  thirdLabel?: string;
  rows: [string, string, string, string?][];
}

export interface WorkedExample {
  title: string;
  scenario: string;
  steps: string[];
  result: string;
}

export interface TheorySection {
  heading: string;
  body: string;
  bullets?: string[];
  formula?: string;
}

export interface Misconception {
  myth: string;
  truth: string;
}

export interface ReferenceItem {
  title: string;
  source: string;
  note: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
  correct: boolean;
  explanation: string;
}

export interface ExperimentPrompt {
  prompt: string;
  variableToChange: string;
  predictQuestion: string;
  predictOptions: ChoiceOption[];
  observationPrompt: string;
}

export interface ComprehensionCheck {
  id: string;
  question: string;
  options: ChoiceOption[];
}

export interface LessonRichContent {
  stepId: string;
  skill: SkillId;
  scopeStatus: ScopeStatus;
  scopeBoundary: string;
  objectives: string[];
  plainEnglish: string;
  shortDefinition: string;
  takeaway: string;
  comparison?: ComparisonTable;
  diagramKind?: DiagramKind;
  learnMore: {
    sections: TheorySection[];
    protocolSteps?: string[];
    workedExamples: WorkedExample[];
    misconceptions: Misconception[];
    analogies: string[];
    references: ReferenceItem[];
  };
  experiment?: ExperimentPrompt;
  comprehensionCheck: ComprehensionCheck;
}

export const LESSON_CONTENT: Record<string, LessonRichContent> = {
  // ---------------- CHAPTER 1: LINKS, BANDWIDTH, DELAY, QUEUES ----------------
  'l-1-1': {
    stepId: 'l-1-1',
    skill: 'links-framing',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models point-to-point bandwidth (bps), propagation delay (ms), serialization delay, and up/down state. Electrical/optical physics excluded.',
    objectives: [
      'Connect two endpoints with a physical link before sending traffic.',
      'Explain why an unconnected host drops messages immediately.',
    ],
    plainEnglish: 'Before two computers can exchange a single bit, they need a working path between their network ports.',
    shortDefinition: 'A physical link carries encoded signals between two network interfaces (NICs) and determines maximum bit rate and travel time.',
    takeaway: 'Connectivity is Layer 1: without an active link between ports, no protocol above it can deliver data.',
    comparison: {
      leftLabel: 'Disconnected (No Link)',
      rightLabel: 'Connected Link (UP)',
      rows: [
        ['Port state', 'Unplugged / no peer', 'Paired with peer port'],
        ['Packet outcome', 'Dropped immediately (NO_LINK)', 'Enters serialization + wire delay'],
        ['RTT', 'None (timeout)', '2 × (serialization + propagation)'],
      ],
    },
    diagramKind: 'bandwidth-delay',
    learnMore: {
      sections: [
        {
          heading: 'What a link actually carries',
          body: 'Network applications think in messages, images, or video. At the bottom of the stack, a link simply moves bits (0s and 1s) as electrical voltage pulses, light pulses, or radio waves between two ports.',
          bullets: [
            'Full-duplex links send and receive simultaneously in both directions.',
            'Each port has a unique MAC address (burned-in hardware identifier) used on the local wire.',
            'When a link is missing or administratively down, the simulator emits NO_LINK or LINK_DOWN before the frame leaves the host.',
          ],
        },
      ],
      workedExamples: [
        {
          title: 'First ping timing across a fresh cable',
          scenario: 'Rakhib PC sends a 56 B ICMP payload (98 B Ethernet wire frame) over a 10 Mbps, 8 ms propagation delay link.',
          steps: [
            'Serialization delay = (98 B × 8 bits) / 10,000,000 bps = 0.0784 ms.',
            'One-way travel time = 0.0784 ms + 8 ms = 8.0784 ms.',
            'Round-trip time (RTT) = 2 × 8.0784 ms ≈ 16.16 ms (excluding initial ARP).',
          ],
          result: 'On a fast short link, propagation delay dominates small packets like ping.',
        },
      ],
      misconceptions: [
        { myth: 'Wi-Fi or cables "stream" whole files at once.', truth: 'Links move sequential bits grouped into discrete frames, one bit at a time.' },
      ],
      analogies: ['Two tin cans joined by a taut string: until the string is attached, shouting into your can reaches nobody.'],
      references: [
        { title: 'IEEE 802.3 Ethernet Standard', source: 'IEEE', note: 'Defines physical layer signaling and point-to-point full-duplex links.' },
      ],
    },
    experiment: {
      prompt: 'Observe what happens before and after wiring Rakhib PC to Gungun PC.',
      variableToChange: 'Cable connection (none → connected)',
      predictQuestion: 'What happens if you press Send before plugging in a cable?',
      predictOptions: [
        { id: 'a', label: 'The message waits politely until a cable is plugged in.', correct: false, explanation: 'Unplugged interfaces do not hold messages indefinitely — they fail with a link error.' },
        { id: 'b', label: 'The message fails immediately because no physical path exists.', correct: true, explanation: 'Correct! Without an active link, Layer 1 cannot transmit any frame.' },
      ],
      observationPrompt: 'After wiring, press Send and watch the green ICMP packet travel across the wire and return.',
    },
    comprehensionCheck: {
      id: 'q-1-1',
      question: 'Which condition must be true before Layer 2 can transmit a frame between two PCs?',
      options: [
        { id: 'a', label: 'An active physical link connects both ports.', correct: true, explanation: 'Frames require a working Layer-1 path between source and destination ports.' },
        { id: 'b', label: 'Both PCs must have a DNS server configured.', correct: false, explanation: 'DNS is only needed to translate domain names into IP addresses.' },
        { id: 'c', label: 'A firewall must be placed between them.', correct: false, explanation: 'Firewalls filter traffic but are not required for basic connectivity.' },
      ],
    },
  },

  'l-1-2': {
    stepId: 'l-1-2',
    skill: 'links-framing',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models exact serialization delay (bits / bps) plus fixed per-link propagation delay (ms).',
    objectives: [
      'Distinguish bandwidth (bits per second) from propagation delay (milliseconds).',
      'Calculate serialization delay for a frame on a given link speed.',
    ],
    plainEnglish: 'Bandwidth is how wide the pipe is; delay is how long the pipe is. Making a pipe wider does not make light travel faster.',
    shortDefinition: 'Bandwidth (bps) limits throughput; propagation delay (ms) is the fixed physical travel time across distance.',
    takeaway: 'Total one-way delay = serialization delay (frame bits / bandwidth) + propagation delay (+ queueing delay if busy).',
    comparison: {
      leftLabel: 'Bandwidth (bps)',
      rightLabel: 'Propagation Delay (ms)',
      rows: [
        ['Analogy', 'Number of highway lanes', 'Length of the highway'],
        ['Effect on large downloads', 'Huge — shrinks transfer time', 'Small — mostly affects startup'],
        ['Effect on small ping RTT', 'Tiny above ~10 Mbps', 'Dominates RTT directly'],
        ['Formula role', 'Serialization = L / R', 'Fixed = distance / speed'],
      ],
    },
    diagramKind: 'bandwidth-delay',
    learnMore: {
      sections: [
        {
          heading: 'Why a 100 Mbps link can still feel "laggy"',
          body: 'Students often assume higher Mbps always lowers ping. In reality, a packet faces four distinct delays: processing, queueing, serialization (transmission), and propagation. If a satellite link is 100 Mbps but 35,000 km up, propagation delay stays ~240 ms one way regardless of bandwidth.',
          formula: 'd_total = d_proc + d_queue + (L / R) + d_prop',
        },
      ],
      workedExamples: [
        {
          title: '1,200 B video frame on 1 Mbps vs 100 Mbps',
          scenario: 'Compare serialization time (L / R) for a 1,242 B wire frame (9,936 bits) across 25 ms vs 5 ms propagation delay.',
          steps: [
            'At 1 Mbps: L/R = 9,936 / 1,000,000 = 9.94 ms. One-way = 9.94 + 25 = 34.94 ms (RTT ≈ 69.9 ms).',
            'At 100 Mbps: L/R = 9,936 / 100,000,000 = 0.099 ms. One-way = 0.099 + 5 = 5.10 ms (RTT ≈ 10.2 ms).',
          ],
          result: 'Bandwidth slashes serialization time 100×, while propagation delay sets the hard floor on RTT.',
        },
      ],
      misconceptions: [
        { myth: 'Doubling bandwidth cuts ping RTT in half.', truth: 'Bandwidth only shrinks serialization time (L/R). Propagation delay depends on physical distance and medium speed.' },
      ],
      analogies: ['A 10-lane highway lets more cars pass per minute (bandwidth), but a single car still takes the same time to drive 100 miles at 60 mph (propagation delay).'],
      references: [
        { title: 'Computer Networking: Delay, Loss, and Throughput', source: 'Kurose & Ross (standard model)', note: 'Classic four-component nodal delay decomposition.' },
      ],
    },
    experiment: {
      prompt: 'Change Speed and Delay one at a time, sending a message after each change.',
      variableToChange: 'Propagation delay (ms) vs Bandwidth (bps)',
      predictQuestion: 'If you raise Speed from 1 Mbps to 100 Mbps while leaving Delay at 25 ms, what will RTT be close to?',
      predictOptions: [
        { id: 'a', label: 'Under 1 ms', correct: false, explanation: 'Propagation delay is still 25 ms each way (50 ms round trip).' },
        { id: 'b', label: 'Slightly above 50 ms', correct: true, explanation: 'Right! 2 × 25 ms propagation delay sets the minimum RTT floor.' },
      ],
      observationPrompt: 'Now lower Delay from 25 ms to 4 ms and watch the packet animation and RTT drop dramatically.',
    },
    comprehensionCheck: {
      id: 'q-1-2',
      question: 'A 10,000-bit packet crosses a 10 Mbps link with 12 ms propagation delay. What is its serialization delay?',
      options: [
        { id: 'a', label: '1 ms', correct: true, explanation: '10,000 bits / 10,000,000 bps = 0.001 s = 1 ms.' },
        { id: 'b', label: '12 ms', correct: false, explanation: '12 ms is the propagation delay, not serialization delay.' },
        { id: 'c', label: '13 ms', correct: false, explanation: '13 ms is the total one-way delay (serialization + propagation).' },
      ],
    },
  },

  'l-1-3': {
    stepId: 'l-1-3',
    skill: 'queueing-perf',
    scopeStatus: 'implemented',
    scopeBoundary: 'Uses finite FIFO drop-tail queues per egress port with accurate QUEUE_FULL drop events.',
    objectives: [
      'Predict what happens when arrival rate exceeds link capacity.',
      'Explain why finite queues drop packets (QUEUE_FULL) instead of speeding up the wire.',
    ],
    plainEnglish: 'When packets arrive faster than a link can send them, they wait in line. When the waiting room fills up, newcomers are thrown away.',
    shortDefinition: 'A drop-tail queue buffers bursty packets awaiting transmission; sustained overload fills the queue and triggers packet loss.',
    takeaway: 'Traffic intensity ρ = arrival rate / link capacity. Whenever ρ > 1 persistently, loss is mathematically inevitable.',
    comparison: {
      leftLabel: 'Arrival < Capacity (ρ < 1)',
      rightLabel: 'Arrival > Capacity (ρ > 1)',
      rows: [
        ['Queue depth', 'Near empty (small bursts only)', 'Ramps to maximum capacity'],
        ['Packet loss', '0%', 'QUEUE_FULL drops occur continuously'],
        ['Latency', 'Close to baseline RTT', 'Spikes by full queue drain time'],
      ],
    },
    diagramKind: 'queue-drain',
    learnMore: {
      sections: [
        {
          heading: 'Why queues exist — and when they hurt',
          body: 'Queues absorb short, harmless bursts. A router receiving 20 packets in 1 ms can drain them smoothly over a slightly slower link. However, if a 2.4 Mbps livestream feeds a 1 Mbps link continuously, the queue fills completely and stays full: at least 1.4 Mbps (58%) must be dropped.',
          formula: 'ρ = (λ × L) / R   |   ρ > 1 ⇒ sustained queue growth & loss',
        },
      ],
      workedExamples: [
        {
          title: '2.4 Mbps stream into a 1 Mbps link',
          scenario: '6-packet FIFO queue, 1,242 B wire frames on a 1 Mbps link.',
          steps: [
            'Drain time per frame = (1,242 × 8) / 1,000,000 ≈ 9.94 ms (~100 frames/s).',
            'Arrival rate = 2.4 Mbps / 9,936 bits ≈ 241 frames/s.',
            'Net queue buildup = +141 frames/s. A 6-packet buffer overflows in ~42 ms!',
            'Worst-case extra queueing delay = 6 × 9.94 ms ≈ 59.6 ms each way.',
          ],
          result: 'Upgrading link capacity to ≥ 10 Mbps pushes ρ to 0.24, eliminating sustained drops and queue delay.',
        },
      ],
      misconceptions: [
        { myth: 'Making the queue larger fixes a slow link.', truth: 'A bigger buffer only hides drops longer while inflating latency — a problem known as bufferbloat.' },
      ],
      analogies: ['A single-lane toll booth serving 240 cars/hour when only 100 can pass: widening the parking lot just makes drivers wait longer before some are turned away.'],
      references: [
        { title: 'RFC 8290 / Bufferbloat (Gettys & Nichols)', source: 'IETF / ACM Queue', note: 'Documents why oversized FIFO queues degrade interactive latency.' },
      ],
    },
    experiment: {
      prompt: 'Start the 2.4 Mbps stream on the 1 Mbps link first, watch drops happen, then raise Speed.',
      variableToChange: 'Link bandwidth (1 Mbps → 10 Mbps)',
      predictQuestion: 'If arrival is 2.4 Mbps and the link is 1 Mbps, roughly what fraction of packets cannot fit?',
      predictOptions: [
        { id: 'a', label: 'About 58% must drop once the queue fills.', correct: true, explanation: '(2.4 − 1.0) / 2.4 ≈ 58.3% excess traffic exceeds physical link capacity.' },
        { id: 'b', label: '0% — the wire compresses them automatically.', correct: false, explanation: 'Ethernet links do not compress arbitrary traffic to exceed their bit rate.' },
      ],
      observationPrompt: 'Raise Bandwidth to 10 Mbps and verify loss drops to ≤ 5% while RTT stays snappy.',
    },
    comprehensionCheck: {
      id: 'q-1-3',
      question: 'A 2.4 Mbps UDP stream crosses a 1 Mbps bottleneck. What is the only fix that removes sustained congestion?',
      options: [
        { id: 'a', label: 'Increase link capacity above 2.4 Mbps (or reduce sending rate).', correct: true, explanation: 'Congestion ends only when link capacity exceeds sustained arrival rate (ρ < 1).' },
        { id: 'b', label: 'Increase queue size from 6 to 60 packets.', correct: false, explanation: 'That causes bufferbloat — latency spikes and the queue still fills.' },
        { id: 'c', label: 'Lower propagation delay to 1 ms.', correct: false, explanation: 'Propagation delay does not change how many bits/sec the wire can drain.' },
      ],
    },
  },

  // ---------------- CHAPTER 2: DEEP VERTICAL SLICE — FRAMING & ARQ ----------------
  'l-2-1': {
    stepId: 'l-2-1',
    skill: 'arq-recovery',
    scopeStatus: 'implemented',
    scopeBoundary: 'Interactive frame chunking and deterministic ordering in ARQ Studio. Preamble/IFG excluded; CRC corruption is injected deterministically.',
    objectives: [
      'Split a human message into discrete numbered frames (F0, F1, F2…).',
      'Explain why the Simplest Protocol fails whenever a frame is lost or corrupted.',
    ],
    plainEnglish: 'Networks chop long messages into small numbered frames. Without acknowledgements or timers, a single missing frame ruins the message forever.',
    shortDefinition: 'Framing wraps data with headers, sequence numbers, and error-check trailers (FCS/CRC) so receivers can detect order and damage.',
    takeaway: 'Simplest Protocol assumes a perfect, infinite-speed, zero-loss wire — realistic links need flow control and ARQ.',
    comparison: {
      leftLabel: 'Simplest Protocol',
      rightLabel: 'Stop-and-Wait (no ARQ)',
      rows: [
        ['Flow control', 'None (floods receiver)', '1 frame in flight at a time'],
        ['Error detection / retry', 'None', 'None (deadlocks on loss)'],
        ['Sequence numbers', 'None needed (ideal)', 'Still none'],
        ['Real-world use', 'Theory baseline only', 'Historic baseline only'],
      ],
    },
    diagramKind: 'sw-arq',
    learnMore: {
      sections: [
        {
          heading: 'Why slice a message into frames?',
          body: 'If you sent a 10 MB file as one giant uninterrupted stream and a single bit flipped near the end, you would have to resend all 10 MB. Slicing data into small frames isolates errors, lets multiple senders share a link fairly, and lets receivers spot gaps using sequence numbers.',
        },
        {
          heading: 'Error detection: FCS / CRC basics',
          body: 'Real Ethernet appends a 4-byte Frame Check Sequence (CRC-32) computed from the frame bits. The receiver recomputes CRC-32: if it disagrees, the frame was damaged in transit and is discarded.',
        },
      ],
      workedExamples: [
        {
          title: 'Message "Meet at Quad 7pm!" under Simplest Protocol',
          scenario: '4 frames (F0="Meet", F1="at", F2="Quad", F3="7pm!"). Drop F1 in transit.',
          steps: [
            'Rakhib sends F0, F1, F2, F3 back-to-back without pausing.',
            'F1 is dropped on the wire. Rakhib has no timer or ACK, so he never notices.',
            'Gungun receives F0, F2, F3 → "Meet [___] Quad 7pm!".',
          ],
          result: '25% of the message is permanently lost. Reliability requires feedback (ACKs) and timers.',
        },
      ],
      misconceptions: [
        { myth: 'If a frame arrives out of order, the receiver always fixes it automatically.', truth: 'Only protocols with sequence numbers and reordering buffers (like Selective Repeat or TCP) can reassemble out-of-order data.' },
      ],
      analogies: ['Mailing one numbered postcard per sentence: if postcard #2 falls behind a sorting machine, your friend receives #1, #3, #4 with a hole in the story.'],
      references: [
        { title: 'IEEE 802.3 Clause 3 (MAC Frame & FCS)', source: 'IEEE', note: 'Defines framing structure and 32-bit CRC trailer.' },
      ],
    },
    comprehensionCheck: {
      id: 'q-2-1',
      question: 'Why does the Simplest Protocol permanently lose data when a frame drops?',
      options: [
        { id: 'a', label: 'It has no ACKs, no timers, and no retransmission logic.', correct: true, explanation: 'Without receiver feedback and a timeout, the sender never discovers the loss.' },
        { id: 'b', label: 'It uses a window size of 4 instead of 1.', correct: false, explanation: 'Simplest Protocol has no sliding window or recovery mechanism.' },
        { id: 'c', label: 'Its CRC checksum repairs dropped frames automatically.', correct: false, explanation: 'CRC only detects corruption — it cannot recreate a vanished frame.' },
      ],
    },
  },

  'l-2-2': {
    stepId: 'l-2-2',
    skill: 'arq-recovery',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models 1-bit alternating sequence numbers (0/1), ACKs, timers, CRC corruption, and duplicate discard.',
    objectives: [
      'Trace Stop-and-Wait ARQ recovery for lost frames, corrupt frames, and lost ACKs.',
      'Explain why a 1-bit sequence number (0/1) prevents duplicate acceptance.',
      'Compute noiseless link utilization η = 1 / (1 + 2a).',
    ],
    plainEnglish: 'Send one frame, start a stopwatch, and wait for the receiver to say "got it". If the stopwatch runs out, resend — and use 0/1 labels so the receiver drops duplicates.',
    shortDefinition: 'Stop-and-Wait ARQ keeps 1 unacknowledged frame in flight using alternating 1-bit sequence numbers, ACKs, and a retransmission timer.',
    takeaway: 'Stop-and-Wait ARQ is rock-solid reliable, but wastes almost all bandwidth on high-delay links (η = 1 / (1 + 2a)).',
    comparison: {
      leftLabel: 'Stop-and-Wait (no ARQ)',
      rightLabel: 'Stop-and-Wait ARQ',
      rows: [
        ['Sequence numbers', 'None', '1-bit (0 and 1 alternating)'],
        ['Lost data frame', 'Deadlocks forever', 'Timer expires → resends frame'],
        ['Lost ACK', 'Deadlocks forever', 'Resends; receiver discards duplicate & re-ACKs'],
        ['Max utilization (ideal)', '1 / (1 + 2a)', '1 / (1 + 2a)'],
      ],
    },
    diagramKind: 'sw-arq',
    learnMore: {
      sections: [
        {
          heading: 'Why 1-bit sequence numbers (0 and 1) are enough',
          body: 'Because only one frame is ever in flight, the receiver only needs to answer one question: "Is this a NEW frame, or a duplicate retry of the frame I just accepted?" Alternating 0, 1, 0, 1 answers that completely.',
        },
        {
          heading: 'Why Stop-and-Wait wastes high-speed long-distance links',
          body: 'Let a = propagation delay / transmission delay (T_prop / T_trans). Every frame sits idle for one full round-trip (2 × T_prop) waiting for its ACK.',
          formula: 'η = 1 / (1 + 2a)   |   with loss prob p: η = (1 − p) / (1 + 2a)',
        },
      ],
      protocolSteps: [
        '1. Sender transmits F0[seq=0] and starts retransmission timer.',
        '2. Receiver verifies CRC. If valid & expected seq=0, delivers F0, flips expected to 1, and sends ACK 1.',
        '3. If ACK 1 is lost, sender times out and retransmits F0[seq=0].',
        '4. Receiver sees seq=0 while expecting 1 → discards duplicate data, re-sends ACK 1.',
        '5. Sender receives ACK 1, stops timer, and advances to F1[seq=1].',
      ],
      workedExamples: [
        {
          title: 'Lost ACK recovery',
          scenario: 'Rakhib sends F2[seq=0]. Gungun accepts it, sends ACK 1, but ACK 1 drops.',
          steps: [
            'Rakhib timer expires → retransmits F2[seq=0].',
            'Gungun expects seq=1, sees seq=0 → discards duplicate (does NOT write "Quad Quad" twice).',
            'Gungun re-sends ACK 1 → Rakhib moves cleanly to F3[seq=1].',
          ],
          result: '4 delivered frames, 5 transmissions, 1 duplicate discarded, 0 corrupted data.',
        },
        {
          title: 'Utilization on a long fiber link',
          scenario: 'T_trans = 1 ms, T_prop = 20 ms (so a = 20).',
          steps: [
            '1 + 2a = 1 + 40 = 41.',
            'η = 1 / 41 ≈ 2.4% of link capacity!',
          ],
          result: '97.6% of the expensive fiber sits completely idle waiting for ACKs — motivating sliding windows!',
        },
      ],
      misconceptions: [
        { myth: 'A dropped ACK means the receiver never got the data frame.', truth: 'The receiver already delivered the frame; only the confirmation was lost, which is why duplicate detection is mandatory.' },
      ],
      analogies: ['Sending one voice note and waiting for "got it!" before recording the next. If they forget to reply, you repeat the voice note and they laugh: "already heard that one!"'],
      references: [
        { title: 'RFC 1350 (TFTP — lock-step Stop-and-Wait)', source: 'IETF', note: 'Real-world protocol using simple lock-step block ACKs and timeouts.' },
      ],
    },
    comprehensionCheck: {
      id: 'q-2-2',
      question: 'Why does Stop-and-Wait ARQ include a 1-bit sequence number (0 or 1)?',
      options: [
        { id: 'a', label: 'So the receiver can distinguish a new frame from a duplicate retry.', correct: true, explanation: 'If an ACK drops, the sender retries the same frame; the 1-bit seq tells the receiver not to deliver it twice.' },
        { id: 'b', label: 'To allow sending up to 2 frames simultaneously.', correct: false, explanation: 'Stop-and-Wait ARQ allows only 1 unacknowledged frame in flight.' },
        { id: 'c', label: 'To encrypt the frame payload.', correct: false, explanation: 'Sequence numbers handle ordering and duplicate detection, not encryption.' },
      ],
    },
  },

  'l-2-3': {
    stepId: 'l-2-3',
    skill: 'arq-recovery',
    scopeStatus: 'implemented',
    scopeBoundary: 'Deterministic Go-Back-N sliding window model with cumulative ACKs, out-of-order discard, accurate first-send vs retransmission counting, and efficiency %.',
    objectives: [
      'Pipeline up to N unacknowledged frames in flight using a sender window.',
      'Explain how Go-Back-N handles a dropped or corrupt frame using cumulative ACKs and out-of-order discard.',
      'Compare Go-Back-N retransmissions and efficiency against Stop-and-Wait ARQ and Selective Repeat.',
      'Apply the sequence-number space rule: W_s ≤ 2^m − 1.',
    ],
    plainEnglish: 'Instead of waiting after every single frame, Go-Back-N keeps up to N frames moving on the wire at once. The tradeoff: the receiver stays simple and throws away any out-of-order frames, forcing the sender to replay from the gap.',
    shortDefinition: 'Go-Back-N (GBN) ARQ uses a sender window of size N, a receiver window of size 1, cumulative ACKs, and replays the entire window starting at the first missing frame.',
    takeaway: 'GBN beats Stop-and-Wait dramatically on clean high-delay links, but wastes bandwidth replaying valid frames whenever a frame drops.',
    comparison: {
      leftLabel: 'Stop-and-Wait ARQ',
      rightLabel: 'Go-Back-N ARQ',
      thirdLabel: 'Selective Repeat ARQ',
      rows: [
        ['Sender window (W_s)', '1', 'N (max 2^m − 1)', 'N (max 2^(m−1))'],
        ['Receiver window (W_r)', '1', '1 (strictly in order)', 'N (buffers out-of-order)'],
        ['ACK type', 'Single frame ACK', 'Cumulative ACK (up to k)', 'Individual ACK / optional NAK'],
        ['On lost F1 (window F0..F3)', 'Resends F1 (waits each RTT)', 'Discards F2, F3; replays F1, F2, F3', 'Buffers F2, F3; resends ONLY F1'],
        ['Receiver memory', 'Minimal', 'Minimal (1 slot)', 'Higher (window buffer)'],
        ['Retransmission cost', '1 frame (slow)', 'Up to N frames (wasteful)', '1 frame (optimal)'],
        ['Ideal efficiency (p=0)', '1 / (1 + 2a)', 'min(1, N / (1 + 2a))', 'min(1, N / (1 + 2a))'],
      ],
    },
    diagramKind: 'gbn-window',
    learnMore: {
      sections: [
        {
          heading: 'Sender vs Receiver Windows in Go-Back-N',
          body: 'The sender maintains three regions: already ACKed frames (< base), in-flight unACKed frames (base .. nextSeq − 1), and usable window slots waiting to be sent. The receiver window is always size 1 — it tracks just a single integer: expectedSeq.',
          bullets: [
            'Cumulative ACK k means: "I received every frame cleanly up through k−1; send k next."',
            'If a frame arrives with seq ≠ expectedSeq, GBN discards it immediately (no buffering!).',
            'If the base timer expires (or cumulative ACK is lost), the sender rewinds nextSeq back to base and replays all unACKed frames in the window.',
          ],
        },
        {
          heading: 'Why W_s ≤ 2^m − 1 (not 2^m)?',
          body: 'With m sequence-number bits, there are 2^m distinct labels (0 .. 2^m − 1). If W_s equaled 2^m and ALL cumulative ACKs were lost, the sender would resend the entire batch starting at seq=0 — and the receiver expecting the NEW seq=0 could not tell old from new! Limiting W_s to 2^m − 1 eliminates this wrap-around ambiguity.',
          formula: 'GBN Efficiency: η ≈ N(1 − p) / (1 + 2a + pN)   |   Sequence rule: N ≤ 2^m − 1',
        },
        {
          heading: 'Timer discipline & cumulative ACK resilience',
          body: 'GBN needs only ONE logical timer attached to the oldest unacknowledged frame (base). Because ACKs are cumulative, even if ACK 1 drops, receiving ACK 2 immediately confirms both F0 and F1 — avoiding unnecessary timeouts on clean links.',
        },
      ],
      protocolSteps: [
        '1. Rakhib pipelines frames F0, F1, F2, F3 (window N=4) without waiting.',
        '2. Suppose F1 drops in transit. F0 arrives cleanly → Gungun delivers F0, sends cumulative ACK 1.',
        '3. F2 arrives while Gungun expects F1 → Gungun DISCARDS F2 (no out-of-order buffer) and re-sends ACK 1.',
        '4. F3 arrives while Gungun expects F1 → Gungun DISCARDS F3 and re-sends ACK 1.',
        '5. Rakhib timer expires on F1 → rewinds window base to F1 and retransmits F1, F2, F3.',
        '6. F1, F2, F3 arrive in order → Gungun accepts all three and sends cumulative ACK 4.',
      ],
      workedExamples: [
        {
          title: 'Worked Loss Scenario 1: Drop F1 in a 6-frame message (N=4)',
          scenario: 'Message: "One Two Three Four Five Six" (F0..F5), window N=4, drop F1 on first try.',
          steps: [
            'Round 1 sends F0, F1, F2, F3 (4 transmissions, 0 retransmissions).',
            'F0 delivered. F1 dropped. F2 and F3 discarded out-of-order (2 OOO discards).',
            'Timeout on F1! Rewind to F1..F3 → retransmits F1, F2, F3 (3 retransmissions).',
            'Next window sends F4, F5 for the FIRST time (2 new sends, 0 retransmissions).',
            'Total transmissions = 4 + 3 + 2 = 9. Useful delivered = 6.',
          ],
          result: 'GBN efficiency = 6 / 9 = 67% (3 retransmissions, 2 discarded OOO). Compare Selective Repeat: 6 / 7 = 86%!',
        },
        {
          title: 'Worked Loss Scenario 2: Efficiency vs window size & loss rate',
          scenario: 'Link with 2a = 10, window N = 4, comparing p = 0% vs p = 5% loss.',
          steps: [
            'Noiseless (p=0): η = 4 / (1 + 10) = 36.4% (4× faster than Stop-and-Wait!).',
            'With 5% loss (p=0.05): η ≈ 4(0.95) / (1 + 10 + 0.05×4) = 3.8 / 11.2 = 33.9%.',
            'At high loss (p=0.20, N=16): GBN collapses rapidly because every single drop throws away ~15 valid frames!',
          ],
          result: 'High-delay + lossy links strongly favor Selective Repeat over Go-Back-N.',
        },
      ],
      misconceptions: [
        { myth: 'Go-Back-N always retransmits all N frames from F0.', truth: 'It only replays from the first UNACKNOWLEDGED frame (base), NOT frames that were already cumulatively ACKed.' },
        { myth: 'A newly sliding window frame sent after a retry is a retransmission.', truth: 'Only frames transmitted more than once count as retransmissions. First-time sends (like F4, F5 in Round 3) are new transmissions.' },
        { myth: 'Cumulative ACK 3 means "frame 3 arrived".', truth: 'In 0-indexed cumulative ACKs ("next expected"), ACK 3 means frames 0, 1, and 2 arrived in order; frame 3 is expected next.' },
      ],
      analogies: ['Reading a story aloud over spotty cell service: if your friend misses line 2, they cannot remember lines 3–5, so you rewind and read lines 2, 3, 4, and 5 all over again.'],
      references: [
        { title: 'RFC 9293 (TCP Specification — cumulative ACK heritage)', source: 'IETF', note: 'Modern TCP inherits cumulative ACK semantics paired with SACK (RFC 2018) to approach Selective Repeat.' },
        { title: 'HDLC (ISO/IEC 13239)', source: 'ISO/IEC', note: 'Classic Data-Link protocol implementing Go-Back-N (REJ) sliding windows.' },
      ],
    },
    comprehensionCheck: {
      id: 'q-2-3',
      question: 'With Go-Back-N (N=4), F0..F3 are sent. F0 arrives, F1 drops, and F2 and F3 arrive intact. What does the receiver do with F2 and F3?',
      options: [
        { id: 'a', label: 'Discards both F2 and F3 because it expects F1 and has receiver window size 1.', correct: true, explanation: 'GBN does not buffer out-of-order frames — it discards F2 and F3, forcing the sender to replay F1..F3.' },
        { id: 'b', label: 'Saves F2 and F3 in a buffer and asks only for F1.', correct: false, explanation: 'That behavior describes Selective Repeat ARQ, not Go-Back-N.' },
        { id: 'c', label: 'Delivers F2 and F3 immediately and skips F1.', correct: false, explanation: 'Reliable ordered delivery never skips a missing frame.' },
      ],
    },
  },

  'l-2-4': {
    stepId: 'l-2-4',
    skill: 'arq-recovery',
    scopeStatus: 'implemented',
    scopeBoundary: 'Deterministic Selective Repeat model with out-of-order receiver buffer, NAK/individual ACKs, contiguous draining, and exact efficiency %.',
    objectives: [
      'Buffer valid out-of-order frames and deliver them strictly in order once gaps fill.',
      'Explain why Selective Repeat requires W_s + W_r ≤ 2^m (so W ≤ 2^(m−1)).',
      'Quantify why Selective Repeat outperforms Go-Back-N under loss.',
    ],
    plainEnglish: 'Selective Repeat keeps the receiver smarter: it saves valid later frames in a waiting shelf and asks the sender to resend ONLY the missing piece.',
    shortDefinition: 'Selective Repeat (SR) ARQ gives both sender and receiver a window of size N, buffers out-of-order frames, and retransmits only lost or corrupt frames.',
    takeaway: 'SR achieves optimal retransmission efficiency — paying only for extra receiver buffer memory, per-frame timers, and tighter sequence-number limits (N ≤ 2^(m−1)).',
    comparison: {
      leftLabel: 'Go-Back-N ARQ',
      rightLabel: 'Selective Repeat ARQ',
      rows: [
        ['Receiver buffer', '1 frame (discards OOO)', 'N frames (buffers OOO)'],
        ['When F1 drops (F0..F3)', 'Replays F1, F2, F3 (3 retries)', 'Resends ONLY F1 (1 retry)'],
        ['Timers needed', '1 shared timer at base', '1 logical timer per in-flight frame'],
        ['Max window (m bits)', '2^m − 1', '2^(m−1) = half the seq space'],
        ['6-frame drop-F1 efficiency', '6/9 = 67%', '6/7 = 86%'],
      ],
    },
    diagramKind: 'sr-window',
    learnMore: {
      sections: [
        {
          heading: 'Why SR cuts the sequence space in half: N ≤ 2^(m−1)',
          body: 'Because the receiver window advances as frames arrive, its active range can overlap with old retransmissions if N is too large. For example, with m=2 bits (seq 0,1,2,3) and N=3, losing ACKs 0,1,2 causes the sender to resend seq=0 while the receiver is expecting NEW seq=0 (the 4th frame). Capping W_s = W_r ≤ 2^(m−1) guarantees zero overlap.',
          formula: 'SR Efficiency: η ≈ (1 − p) · min(1, N / (1 + 2a))   |   Rule: W_s = W_r ≤ 2^(m−1)',
        },
        {
          heading: 'Contiguous draining: order stays guaranteed',
          body: 'Buffering F2 and F3 never means delivering F2 before F1 to the application. The receiver holds F2 and F3 privately until F1 arrives — then drains F1, F2, F3 together in strict order and slides its window forward.',
        },
      ],
      workedExamples: [
        {
          title: 'Worked Loss Scenario: Drop F1 in "One Two Three Four Five Six" (N=4)',
          scenario: '6 frames, window N=4, drop F1 once.',
          steps: [
            'Round 1 sends F0, F1, F2, F3 (4 sends).',
            'F0 delivered. F1 dropped. F2 and F3 are BUFFERED (0 OOO discards!).',
            'Gungun sends NAK 1 requesting ONLY F1.',
            'Rakhib retransmits ONLY F1 (1 retransmission).',
            'Gungun delivers F1, immediately drains buffered F2 and F3 in order!',
            'Next window sends F4, F5 (2 sends). Total = 4 + 1 + 2 = 7 transmissions.',
          ],
          result: 'SR efficiency = 6 / 7 = 86% — saving 2 full frame transmissions vs Go-Back-N (67%)!',
        },
      ],
      misconceptions: [
        { myth: 'Selective Repeat delivers frames to the app out of order.', truth: 'It buffers out-of-order frames internally and always delivers them to the upper layer strictly in order.' },
      ],
      analogies: ['Texting numbered screenshots #1–#4: if #2 fails to send, your friend saves #3 and #4 on their phone and simply texts "resend just #2 please!"'],
      references: [
        { title: 'RFC 2018 (TCP Selective Acknowledgment — SACK)', source: 'IETF', note: 'Adds Selective Repeat-style gap reporting to TCP.' },
      ],
    },
    comprehensionCheck: {
      id: 'q-2-4',
      question: 'You have m = 3 sequence-number bits (8 labels: 0..7). What is the maximum safe window size for Selective Repeat ARQ?',
      options: [
        { id: 'a', label: '4 (which is 2^(3−1))', correct: true, explanation: 'Selective Repeat requires W_s + W_r ≤ 2^m, so each window is at most 2^(m−1) = 4.' },
        { id: 'b', label: '7 (which is 2^3 − 1)', correct: false, explanation: '7 is the maximum window for Go-Back-N, NOT Selective Repeat.' },
        { id: 'c', label: '8 (all labels)', correct: false, explanation: 'Using all 8 labels causes old retries to masquerade as new frames.' },
      ],
    },
  },

  // ---------------- CHAPTER 3: HUBS, SWITCHES, LOOPS ----------------
  'l-3-1': {
    stepId: 'l-3-1',
    skill: 'l2-switching',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models L2 switch MAC learning (300 s aging) and star topologies without CSMA/CD half-duplex collisions.',
    objectives: [
      'Compare cable count growth of direct full mesh vs star topology.',
      'Build a working central star switch connecting 4 hosts.',
    ],
    plainEnglish: 'Connecting every PC directly to every other PC explodes quickly. A single central switch cuts wiring from N(N−1)/2 cables down to just N.',
    shortDefinition: 'A star topology connects all hosts to a central switch, reducing cabling to O(N) and isolating links per device.',
    takeaway: '4 PCs need 6 mesh cables vs 4 star cables. 50 PCs need 1,225 mesh cables vs just 50 star cables.',
    diagramKind: 'hub-vs-switch',
    learnMore: {
      sections: [{ heading: 'Why mesh fails to scale', body: 'In a full mesh, every device adds a link to every existing device: N(N−1)/2 cables and N−1 ports per PC. A star topology centralizes switching so each PC needs just 1 port and 1 cable.' }],
      workedExamples: [{ title: 'Cable math: 10 desks', scenario: 'Compare full mesh vs star.', steps: ['Full mesh: 10 × 9 / 2 = 45 cables.', 'Star: 10 cables + 1 switch.'], result: 'Star saves 35 cables and lets you add desk #11 with just 1 wire.' }],
      misconceptions: [{ myth: 'A single switch creates a single failure point that nobody uses in real networks.', truth: 'Access layers use star wiring for simplicity, then pair core switches with redundant uplinks managed by STP or link aggregation.' }],
      analogies: ['Every classroom door opening onto one hallway instead of digging tunnels between every pair of classrooms.'],
      references: [{ title: 'IEEE 802.1D (MAC Bridges)', source: 'IEEE', note: 'Standardizes Ethernet bridging and self-learning tables.' }],
    },
    comprehensionCheck: {
      id: 'q-3-1',
      question: 'How many cables does a direct full mesh need to connect 6 PCs (without a switch)?',
      options: [
        { id: 'a', label: '15 cables', correct: true, explanation: '6 × (6 − 1) / 2 = 15 cables, compared to just 6 in a star topology.' },
        { id: 'b', label: '6 cables', correct: false, explanation: '6 cables is a star topology using a central switch.' },
        { id: 'c', label: '12 cables', correct: false, explanation: 'Formula is N(N−1)/2 = 30/2 = 15.' },
      ],
    },
  },
  'l-3-2': {
    stepId: 'l-3-2',
    skill: 'l2-switching',
    scopeStatus: 'implemented',
    scopeBoundary: 'Hub floods all non-ingress ports (no CSMA/CD collision modeling). Switch learns src MAC → port and unicasts known destinations.',
    objectives: ['Distinguish Layer-1 flooding (hub) from Layer-2 MAC-learned forwarding (switch).'],
    plainEnglish: 'A hub shouts every message out of every cable like a megaphone. A switch remembers who sits on each port and delivers privately.',
    shortDefinition: 'A hub repeats electrical signals blindly to all other ports; a switch learns source MAC addresses and forwards known unicast frames out only the destination port.',
    takeaway: 'After initial learning, a switch sends unicast frames only to the intended recipient — zero bystander leakage.',
    comparison: {
      leftLabel: 'Hub (Layer 1)',
      rightLabel: 'Switch (Layer 2)',
      rows: [
        ['Reads MAC addresses?', 'No', 'Yes (learns src MAC → port)'],
        ['Unicast forwarding', 'Floods EVERY other port', 'Forwards only to learned port'],
        ['Privacy on shared LAN', 'Bystanders see all traffic', 'Isolated per port after learning'],
      ],
    },
    diagramKind: 'hub-vs-switch',
    learnMore: {
      sections: [{ heading: 'How self-learning works', body: 'When a frame arrives at a switch on port p1 with source MAC A, the switch stores (A → p1). If destination MAC B is unknown, it floods once; the moment B replies on p2, the switch learns (B → p2) and every future A↔B frame goes strictly p1↔p2.' }],
      workedExamples: [{ title: 'Rakhib → Gungun with Charlie watching', scenario: 'Compare hub vs switch on ping #2.', steps: ['Hub: Charlie logs WRONG_L2_DEST (receives leaked frame).', 'Switch: After ping #1 learns MACs, ping #2 sends 0 frames to Charlie.'], result: 'Switch cuts wasted LAN traffic and keeps unicast private.' }],
      misconceptions: [{ myth: 'A switch never floods frames.', truth: 'Switches MUST flood broadcasts (FF:FF:FF:FF:FF:FF, like ARP) and unknown unicast destinations before learning them.' }],
      analogies: ['A hub is a megaphone in a library; a switch is a receptionist handing a sealed note to the exact desk.'],
      references: [{ title: 'IEEE 802.1Q / 802.1D Bridging', source: 'IEEE', note: 'Defines learning bridge forwarding and filtering databases.' }],
    },
    comprehensionCheck: {
      id: 'q-3-2',
      question: 'When does a Layer-2 switch still flood a frame out all other ports?',
      options: [
        { id: 'a', label: 'When the destination MAC is broadcast or not yet learned.', correct: true, explanation: 'Switches flood broadcasts (e.g., ARP) and unknown unicast addresses until they learn the port.' },
        { id: 'b', label: 'On every single unicast packet forever.', correct: false, explanation: 'That is how a hub behaves, not a switch.' },
      ],
    },
  },
  'l-3-3': {
    stepId: 'l-3-3',
    skill: 'l2-switching',
    scopeStatus: 'implemented',
    scopeBoundary: 'Redundant L2 loops trigger a 16-hop LOOP_GUARD drop instead of full Spanning Tree Protocol (STP) BPDU convergence (planned).',
    objectives: ['Explain why Ethernet frames have no TTL and why L2 switch triangles cause storms.'],
    plainEnglish: 'Unlike IP packets, Ethernet frames have no hop-limit counter. Give three switches a closed triangle and broadcasts spin around forever.',
    shortDefinition: 'An L2 switching loop circulates broadcast/unknown frames endlessly until a loop guard drops them or Spanning Tree (STP) blocks a redundant port.',
    takeaway: 'Keep active L2 topologies loop-free (a spanning tree). Break one link in a triangle to stop storms while keeping every host reachable.',
    learnMore: {
      sections: [{ heading: 'Why Ethernet loops hurt so fast', body: 'Ethernet frames carry no TTL field. In a switch triangle, one broadcast (like an ARP Request) replicates into copies that circulate indefinitely, consuming 100% of link bandwidth. Real networks run Spanning Tree Protocol (STP, IEEE 802.1D/802.1w) to logically block one port until a failure occurs.' }],
      workedExamples: [{ title: 'Triangle A–B–C', scenario: 'Removing link A–C leaves A–B–C open.', steps: ['With A–C up: loop guard trips after 16 L2 hops.', 'Remove A–C: path A→B→C still connects Rakhib and Gungun with 0 LOOP_GUARD drops.'], result: 'Loop-free spanning tree achieved.' }],
      misconceptions: [{ myth: 'Redundant cables automatically act as safe backups on plain switches.', truth: 'Without STP/RSTP, redundant L2 links immediately create broadcast storms.' }],
      analogies: ['Three friends in a circle repeating every rumor to each other nonstop.'],
      references: [{ title: 'IEEE 802.1D / 802.1w (STP / RSTP)', source: 'IEEE', note: 'Planned enhancement for automatic root-bridge election and blocked ports.' }],
    },
    comprehensionCheck: {
      id: 'q-3-3',
      question: 'Why does a Layer-2 switch loop become a broadcast storm instead of expiring after a few hops?',
      options: [
        { id: 'a', label: 'Ethernet frames have no TTL (hop limit) field.', correct: true, explanation: 'Only IP headers carry a TTL; plain Ethernet frames circulate indefinitely without STP.' },
        { id: 'b', label: 'Switches increment the IP TTL at every hop.', correct: false, explanation: 'Switches operate at Layer 2 and do not decrement IP TTL.' },
      ],
    },
  },

  // ---------------- CHAPTER 4: IPv4 SUBNETS ----------------
  'l-4-1': {
    stepId: 'l-4-1',
    skill: 'ip-subnetting',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models full IPv4 CIDR prefix matching and subnet locality checks.',
    objectives: ['Verify when two hosts share a subnet and can talk without a router.'],
    plainEnglish: 'IP addresses inside the same subnet neighborhood talk directly over Layer 2 — no router needed.',
    shortDefinition: 'A CIDR subnet (e.g., 10.10.1.0/24) defines which leading bits identify the network versus individual hosts.',
    takeaway: 'Same network prefix → send directly via ARP. Different prefix → forward to the default gateway router.',
    diagramKind: 'subnet-mask',
    learnMore: {
      sections: [{ heading: 'Reading /24 CIDR notation', body: 'An IPv4 address has 32 bits. /24 means the first 24 bits (three octets, 10.10.1) are the network ID and the last 8 bits identify hosts (256 total, 254 usable).' }],
      workedExamples: [{ title: 'Are 10.10.1.10/24 and 10.10.1.20/24 local?', scenario: 'Compare first 24 bits.', steps: ['10.10.1.10 & 255.255.255.0 = 10.10.1.0', '10.10.1.20 & 255.255.255.0 = 10.10.1.0'], result: 'Match! Direct ARP + L2 delivery works with no router.' }],
      misconceptions: [{ myth: 'Every network communication must pass through a router.', truth: 'Same-subnet traffic stays strictly at Layer 2 through cables/switches.' }],
      analogies: ['Houses on the same street walk letters straight across the road without visiting the city post office.'],
      references: [{ title: 'RFC 4632 (Classless Inter-Domain Routing)', source: 'IETF', note: 'Defines CIDR prefix notation.' }],
    },
    comprehensionCheck: {
      id: 'q-4-1',
      question: 'Host A is 10.10.1.10/24 and Host B is 10.10.1.200/24. Do they need a router to communicate?',
      options: [
        { id: 'a', label: 'No — both share the 10.10.1.0/24 subnet.', correct: true, explanation: 'Their first 24 bits match identically, so Host A ARPs for Host B directly.' },
        { id: 'b', label: 'Yes — .10 and .200 are too far apart.', correct: false, explanation: 'Subnet membership depends on the masked prefix, not numeric distance.' },
      ],
    },
  },
  'l-4-2': {
    stepId: 'l-4-2',
    skill: 'ip-subnetting',
    scopeStatus: 'implemented',
    scopeBoundary: 'Validates IPv4 syntax and CIDR prefixLength (0..32) live in simulator and JSON import.',
    objectives: ['Diagnose a subnet prefix or octet mismatch causing failed local delivery.'],
    plainEnglish: 'If two connected PCs disagree on their subnet boundary, one thinks the other is "out of town" and refuses to deliver locally.',
    shortDefinition: 'A subnet mismatch occurs when hosts on the same LAN use incompatible network prefixes or mask lengths.',
    takeaway: 'Both ends of a LAN segment must agree on the same network prefix and mask length.',
    diagramKind: 'subnet-mask',
    learnMore: {
      sections: [{ heading: 'Why /24 vs /28 breaks communication', body: 'With /24, 10.10.1.10 believes 10.10.1.20 is local. With /28 (block size 16), 10.10.1.20 belongs to 10.10.1.16/28 and thinks .10 is remote — so it looks for a gateway instead of replying directly.' }],
      workedExamples: [{ title: '10.10.1.10/24 vs 10.10.2.20/24', scenario: 'Third octet differs.', steps: ['Rakhib: 10.10.1.0/24', 'Gungun: 10.10.2.0/24 → different subnet!'], result: 'Changing Gungun to 10.10.1.20/24 restores direct L2 reachability.' }],
      misconceptions: [{ myth: 'A physical cable overrides IP subnet rules.', truth: 'IP still checks the subnet mask first; mismatched subnets need a router even over a 1-meter cable.' }],
      analogies: ['Two neighbors using different street-boundary maps who refuse to walk across the lawn.'],
      references: [{ title: 'RFC 791 (IPv4) & RFC 950 (Subnetting)', source: 'IETF', note: 'Standardizes IPv4 addressing and subnet masks.' }],
    },
    comprehensionCheck: {
      id: 'q-4-2',
      question: 'Host A (10.10.1.10/24) is wired directly to Host B (10.10.2.20/24). What happens on ping?',
      options: [
        { id: 'a', label: 'Fails because they are on different subnets with no router.', correct: true, explanation: 'Host A thinks 10.10.2.20 is remote and has no matching route/gateway.' },
        { id: 'b', label: 'Succeeds automatically because they share a cable.', correct: false, explanation: 'IPv4 subnet checks still enforce logical boundaries.' },
      ],
    },
  },

  // ---------------- CHAPTER 5: ARP & MULTI-HOP ROUTING ----------------
  'l-5-1': {
    stepId: 'l-5-1',
    skill: 'arp-routing',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models ARP Request/Reply, pending buffer, L2 MAC rewrite per hop, and IPv4 TTL decrement.',
    objectives: ['Explain what changes vs stays constant across a router hop (MAC rewrites; IP stays end-to-end).'],
    plainEnglish: 'A router connects different subnets. As your packet hops across it, the IP destination stays the same while the Layer-2 MAC envelope is rewritten for the next leg.',
    shortDefinition: 'Routers forward IP packets across subnets using longest-prefix match, decrementing TTL and rewriting source/destination MAC addresses at each hop.',
    takeaway: 'End-to-end IP = sender & final receiver. Hop-by-hop MAC = current sender & next hop.',
    diagramKind: 'router-rewrite',
    learnMore: {
      sections: [{ heading: 'ARP + Routing dance step by step', body: 'When Library PC (10.10.1.10/24) pings Ticket Server (10.20.1.10/24), it checks its mask, sees .20 is remote, ARPs for its gateway (10.10.1.1), and wraps the IP packet in an Ethernet frame addressed to the router MAC. The router strips the L2 header, decrements TTL, checks its routing table, ARPs for 10.20.1.10 if needed, and sends a fresh Ethernet frame out eth1.' }],
      workedExamples: [{ title: 'Header check before & after Core Router', scenario: 'TTL starts at 64.', steps: ['Leg 1: srcIP=10.10.1.10, dstIP=10.20.1.10, TTL=64, dstMAC=CoreRouter.eth0.', 'Leg 2: srcIP=10.10.1.10, dstIP=10.20.1.10, TTL=63, dstMAC=TicketServer.eth0.'], result: 'IP unchanged, TTL −1, MAC completely rewritten.' }],
      misconceptions: [{ myth: 'Routers rewrite destination IP to their own IP.', truth: 'Standard routers never change src/dst IP (that only happens with NAT, which is separate).' }],
      analogies: ['Same letter inside an envelope, carried by a new delivery truck between each city hub.'],
      references: [{ title: 'RFC 826 (ARP) & RFC 791 (IPv4)', source: 'IETF', note: 'Core IPv4 forwarding and address resolution.' }],
    },
    comprehensionCheck: {
      id: 'q-5-1',
      question: 'When a packet crosses a router (without NAT), which fields change?',
      options: [
        { id: 'a', label: 'Layer-2 MAC addresses are rewritten and IP TTL decrements by 1.', correct: true, explanation: 'Routers strip and rebuild the L2 header for the next link while decrementing IPv4 TTL.' },
        { id: 'b', label: 'Destination IP is replaced with the router IP.', correct: false, explanation: 'End-to-end IP addresses remain constant during normal routing.' },
      ],
    },
  },
  'l-5-2': {
    stepId: 'l-5-2',
    skill: 'arp-routing',
    scopeStatus: 'implemented',
    scopeBoundary: 'Implements static routes (including 0.0.0.0/0 default) and longest-prefix-match forwarding.',
    objectives: ['Add bidirectional static routes across two routers using next-hop IPs and egress ports.'],
    plainEnglish: 'A router only knows subnets plugged directly into it. To reach a distant subnet, both routers need signposts pointing forward AND back.',
    shortDefinition: 'A static route manually maps a destination prefix/length to a next-hop IP and egress interface in a router forwarding table.',
    takeaway: 'Reachability is a two-way street: a request reaching the server still fails if the return route is missing.',
    diagramKind: 'router-rewrite',
    learnMore: {
      sections: [{ heading: 'Longest-Prefix Match (LPM)', body: 'When multiple routes match a destination IP (e.g., 0.0.0.0/0 and 10.20.1.0/24), a router always picks the MOST specific match (largest prefixLength).' }],
      workedExamples: [{ title: 'Dorm Router ↔ Core Router', scenario: 'Transit subnet 10.99.1.0/24.', steps: ['On Dorm Router: 10.20.1.0/24 via 10.99.1.1 (eth1).', 'On Core Router: 10.30.1.0/24 via 10.99.1.2 (eth0).'], result: 'Both Echo Request and Echo Reply find a valid route.' }],
      misconceptions: [{ myth: 'Adding a route on only the sending router is enough.', truth: 'ICMP Echo Reply travels in reverse; missing the return route silently drops the reply.' }],
      analogies: ['Putting highway exit signs only in the northbound direction leaves drivers stranded coming home.'],
      references: [{ title: 'RFC 1812 (Requirements for IPv4 Routers)', source: 'IETF', note: 'Formalizes forwarding table lookup and LPM.' }],
    },
    comprehensionCheck: {
      id: 'q-5-2',
      question: 'A router matches both 0.0.0.0/0 and 10.20.1.0/24 for packet dst 10.20.1.10. Which route does it choose?',
      options: [
        { id: 'a', label: '10.20.1.0/24 (longest-prefix match)', correct: true, explanation: 'Routers always prefer the most specific matching prefix (/24 beats /0).' },
        { id: 'b', label: '0.0.0.0/0 (default route)', correct: false, explanation: 'The default route is used only when no more specific prefix matches.' },
      ],
    },
  },

  // ---------------- CHAPTER 6: BUFFERBLOAT & TRUNK CUT ----------------
  'l-6-1': {
    stepId: 'l-6-1',
    skill: 'queueing-perf',
    scopeStatus: 'implemented',
    scopeBoundary: 'Exposes live FIFO queue capacity, link bandwidth, RTT, and interval throughput.',
    objectives: ['Distinguish congestion loss from bufferbloat (excessive queueing latency).'],
    plainEnglish: 'A huge waiting line on a slow link makes every ping wait forever before packets even get sent — that is bufferbloat.',
    shortDefinition: 'Bufferbloat occurs when oversized FIFO queues absorb overload on a bottleneck link, driving latency sky-high without increasing throughput.',
    takeaway: 'Fix bottlenecks by matching capacity to demand (or shaping traffic), never by inflating queue buffers blindly.',
    diagramKind: 'queue-drain',
    learnMore: {
      sections: [{ heading: 'Calculating worst-case bufferbloat', body: 'With a 48-packet queue of 1,242 B frames on a 1 Mbps link, each packet takes ~9.94 ms to drain. A full queue adds 48 × 9.94 ms ≈ 477 ms one-way — nearly a full second of RTT!' }],
      workedExamples: [{ title: '48-packet queue at 1 Mbps vs 10 Mbps', scenario: '2.4 Mbps competing stream.', steps: ['1 Mbps + 48 queue: queue stays full → hundreds of ms RTT spike.', '10 Mbps + 12 queue: queue stays near 0 → crisp RTT < 20 ms, 0% loss.'], result: 'Capacity eliminates both loss and latency bloat.' }],
      misconceptions: [{ myth: '0% packet loss always means a fast, healthy network.', truth: 'A bloated buffer can report 0% loss while adding 500+ ms of lag.' }],
      analogies: ['Making a coffee shop line longer never brews espresso faster — it just ruins wait times for everyone behind the rush.'],
      references: [{ title: 'RFC 7567 (IETF AQM Recommendations)', source: 'IETF', note: 'Explains queue management trade-offs and bufferbloat.' }],
    },
    comprehensionCheck: {
      id: 'q-6-1',
      question: 'Why does raising queue capacity from 6 to 48 packets on a saturated 1 Mbps link hurt ping RTT?',
      options: [
        { id: 'a', label: 'Ping packets get trapped behind 48 slow frames before transmission.', correct: true, explanation: 'Every extra queued frame adds ~10 ms of wait time on a 1 Mbps link.' },
        { id: 'b', label: 'Larger queues double the physical distance of the cable.', correct: false, explanation: 'Propagation delay does not change; queueing delay explodes.' },
      ],
    },
  },
  'l-6-2': {
    stepId: 'l-6-2',
    skill: 'queueing-perf',
    scopeStatus: 'implemented',
    scopeBoundary: 'Models link up/down failures with immediate LINK_DOWN drops and alternate path rerouting.',
    objectives: ['Diagnose a severed trunk (LINK_DOWN) and restore service via repair or alternate path.'],
    plainEnglish: 'When a cable is cut, packets stop dead with LINK_DOWN. You either repair the link or build a detour around it.',
    shortDefinition: 'Link resilience restores reachability after physical failure by repairing the failed edge or rerouting across redundant infrastructure.',
    takeaway: 'Any valid connected path restores service — network grading checks reachability and metrics, not one hardcoded cable.',
    learnMore: {
      sections: [{ heading: 'Diagnosing LINK_DOWN vs NO_ROUTE', body: 'Check the Trace log first: LINK_DOWN means the forwarding table chose a valid egress port whose cable is down; NO_ROUTE means no route matched at all.' }],
      workedExamples: [{ title: 'Repair vs bypass', scenario: 'Core ↔ Ticket Server fiber severed.', steps: ['Option A: Repair link-core-eng back UP.', 'Option B: Wire a fresh healthy link around the cut.'], result: 'Both restore reachability cleanly.' }],
      misconceptions: [{ myth: 'There is only one correct cable fix.', truth: 'Any topology that delivers packets within SLA constraints is valid.' }],
      analogies: ['Repairing a washed-out bridge or opening a parallel detour road.'],
      references: [{ title: 'RFC 3344 / Enterprise Redundancy Principles', source: 'IETF / Design Guides', note: 'Core reliability goal: eliminate single points of failure.' }],
    },
    comprehensionCheck: {
      id: 'q-6-2',
      question: 'A Trace event shows dropReason = LINK_DOWN. What does that tell you?',
      options: [
        { id: 'a', label: 'A matching route exists, but the physical link on that path is down.', correct: true, explanation: 'LINK_DOWN specifically identifies a severed or disabled cable on the chosen path.' },
        { id: 'b', label: 'The destination IP is blocked by a firewall rule.', correct: false, explanation: 'Firewall blocks report ACL_DENY, not LINK_DOWN.' },
      ],
    },
  },

  // ---------------- CHAPTER 7: TRANSPORT (UDP vs TCP) ----------------
  'l-7-1': {
    stepId: 'l-7-1',
    skill: 'transport-udp-tcp',
    scopeStatus: 'simplified',
    scopeBoundary: 'UDP constant-rate stream pacing is implemented; TCP 3-way handshake and congestion control (cwnd) are planned.',
    objectives: ['Explain why UDP keeps transmitting at a fixed rate despite packet loss.'],
    plainEnglish: 'UDP fires datagrams at full speed with no handshake and no retries — great for live video where stale frames are useless.',
    shortDefinition: 'UDP (User Datagram Protocol) is connectionless and unreliable: it adds ports and checksum without ACKs, reordering, or congestion backoff.',
    takeaway: 'UDP trades reliability for minimal latency and header overhead (8 B vs TCP 20+ B).',
    learnMore: {
      sections: [{ heading: 'When loss is better than waiting', body: 'If a live voice call pauses 300 ms to retransmit a lost syllable, the conversation breaks down. UDP lets apps skip stale data and stay real-time.' }],
      workedExamples: [{ title: '2.4 Mbps UDP over 1 Mbps link', scenario: 'No congestion backoff.', steps: ['Unlike TCP, UDP never slows its sending rate.', 'Excess ~1.4 Mbps simply drops at the queue.'], result: 'Raising bandwidth or pacing the app removes loss.' }],
      misconceptions: [{ myth: 'UDP is "bad" because it drops packets.', truth: 'UDP is ideal for DNS queries, VoIP, gaming, and live streams where low latency beats perfect retry.' }],
      analogies: ['Live radio broadcast: if static swallows a word, the host keeps talking instead of rewinding.'],
      references: [{ title: 'RFC 768 (UDP)', source: 'IETF', note: 'Defines the 8-byte UDP header and connectionless datagram model.' }],
    },
    comprehensionCheck: {
      id: 'q-7-1',
      question: 'Why does a UDP livestream continue dropping packets at a high rate on a congested link?',
      options: [
        { id: 'a', label: 'UDP has no built-in congestion control to slow down its sender.', correct: true, explanation: 'UDP sends at whatever rate the application dictates.' },
        { id: 'b', label: 'UDP always retransmits dropped packets three times.', correct: false, explanation: 'UDP does not perform retransmissions.' },
      ],
    },
  },
  'l-7-2': {
    stepId: 'l-7-2',
    skill: 'transport-udp-tcp',
    scopeStatus: 'planned',
    scopeBoundary: 'Planned future simulation — TCP 3-way handshake, seq/ACK, and AIMD/cwnd sawtooth are explained here accurately but not yet simulated.',
    objectives: ['Describe the TCP 3-way handshake and AIMD congestion control at a conceptual level.'],
    plainEnglish: 'TCP checks that both sides are ready (SYN → SYN-ACK → ACK), guarantees ordered delivery, and backs off whenever congestion appears.',
    shortDefinition: 'TCP provides a reliable, ordered, congestion-controlled byte stream built on sequence numbers, cumulative ACKs, sliding windows, and cwnd adaptation.',
    takeaway: 'TCP combines ARQ-style reliability with adaptive rate control (slow start + AIMD) so shared links stay fair.',
    learnMore: {
      sections: [{ heading: '3-Way Handshake & Congestion Window (cwnd)', body: 'Before sending app data, client and server exchange SYN, SYN-ACK, ACK to agree on initial sequence numbers. During transfer, TCP probes capacity using cwnd: growing rapidly in Slow Start, increasing gently in Congestion Avoidance, and cutting cwnd sharply on loss.' }],
      workedExamples: [{ title: 'Additive Increase, Multiplicative Decrease (AIMD)', scenario: 'Classic Reno cwnd behavior.', steps: ['Each clean RTT: cwnd += 1 MSS.', 'On loss event: cwnd = cwnd / 2.'], result: 'Produces the famous TCP sawtooth sharing bandwidth fairly.' }],
      misconceptions: [{ myth: 'TCP sends at the maximum link speed immediately.', truth: 'TCP ramps up gradually from an initial window to avoid instant congestion.' }],
      analogies: ['Calling someone and waiting for "Hello? Yes, I hear you!" before starting — and talking slower whenever the line crackles.'],
      references: [{ title: 'RFC 9293 (TCP) & RFC 5681 (Congestion Control)', source: 'IETF', note: 'Authoritative TCP state machine and AIMD specification.' }],
    },
    comprehensionCheck: {
      id: 'q-7-2',
      question: 'In classic TCP AIMD congestion control, what happens to cwnd when packet loss signals congestion?',
      options: [
        { id: 'a', label: 'It decreases multiplicatively (roughly halved).', correct: true, explanation: 'Halving cwnd quickly drains congested queues and shares bandwidth fairly.' },
        { id: 'b', label: 'It doubles immediately to push past the queue.', correct: false, explanation: 'Doubling during congestion would cause collapse.' },
      ],
    },
  },

  // ---------------- CHAPTER 8: DHCP & DNS ----------------
  'l-8-1': {
    stepId: 'l-8-1',
    skill: 'dhcp-dns',
    scopeStatus: 'implemented',
    scopeBoundary: 'Implements full DISCOVER/OFFER/REQUEST/ACK lease flow. Lease expiry renewal and DHCP relay agents excluded.',
    objectives: ['Trace the 4-message DHCP DORA handshake that configures a blank host.'],
    plainEnglish: 'When a brand-new laptop joins a network with no IP, it shouts "Anyone have an address for me?" and receives an IP, mask, gateway, and DNS server automatically.',
    shortDefinition: 'DHCP (Dynamic Host Configuration Protocol) assigns IPv4 parameters dynamically via Discover → Offer → Request → Acknowledge.',
    takeaway: 'Remember DORA: Discover (client), Offer (server), Request (client), Ack (server).',
    diagramKind: 'dhcp-dora',
    learnMore: {
      protocolSteps: [
        '1. DISCOVER (Client → Broadcast): "Is there a DHCP server here?"',
        '2. OFFER (Server → Client): "I can lease you 10.10.1.100/24."',
        '3. REQUEST (Client → Broadcast): "Great, I accept 10.10.1.100!"',
        '4. ACK (Server → Client): "Confirmed — plus gateway & DNS IP."',
      ],
      sections: [{ heading: 'Why blank devices start at 0.0.0.0', body: 'Before receiving a lease, a client has no valid IPv4 address, so it relies on local broadcast frames inside its Layer-2 domain to reach the DHCP server.' }],
      workedExamples: [{ title: 'Guest Laptop boot', scenario: 'Pool 10.10.1.100–150, gw 10.10.1.1, dns 10.10.1.53.', steps: ['Wire Guest Laptop to switch.', 'Run DHCP Discover → server offers first free IP.', 'Laptop installs IP/mask/gateway/DNS on eth0.'], result: 'Ready to reach DNS and servers immediately.' }],
      misconceptions: [{ myth: 'DHCP assigns a permanent IP owned forever.', truth: 'DHCP assigns temporary leases with a configurable duration.' }],
      analogies: ['Checking into a hotel front desk to receive a temporary room number and keycard.'],
      references: [{ title: 'RFC 2131 (DHCP)', source: 'IETF', note: 'Defines DORA message exchange and pool leases.' }],
    },
    comprehensionCheck: {
      id: 'q-8-1',
      question: 'What is the correct order of the 4 DHCP lease messages?',
      options: [
        { id: 'a', label: 'Discover → Offer → Request → Ack', correct: true, explanation: 'DORA: client discovers, server offers, client requests, server acknowledges.' },
        { id: 'b', label: 'Request → Ack → Discover → Offer', correct: false, explanation: 'The client must discover a server before requesting an address.' },
      ],
    },
  },
  'l-8-2': {
    stepId: 'l-8-2',
    skill: 'dhcp-dns',
    scopeStatus: 'implemented',
    scopeBoundary: 'Implements authoritative case-insensitive A-record lookup and NXDOMAIN. Recursive caching excluded.',
    objectives: ['Add an A-record mapping a hostname to an IPv4 address and resolve NXDOMAIN errors.'],
    plainEnglish: 'Humans remember names like tickets.festival.edu; routers only route numeric IPs. DNS is the phonebook connecting the two.',
    shortDefinition: 'DNS translates human-readable domain names into IP addresses (A-records for IPv4), returning NXDOMAIN when no record exists.',
    takeaway: 'If a site fails by name but works by IP, suspect DNS (missing record, wrong server IP, or blocked UDP:53).',
    learnMore: {
      sections: [{ heading: 'Authoritative A-records & NXDOMAIN', body: 'When a client sends a DNS query over UDP port 53, the server looks up the matching record. If found, it returns the IPv4 address; if missing, it returns NXDOMAIN (Non-Existent Domain).' }],
      workedExamples: [{ title: 'Missing A-record fix', scenario: 'tickets.festival.edu → NXDOMAIN.', steps: ['Add record tickets.festival.edu → 10.10.1.10 on DNS Server.', 'Re-run lookup → returns 10.10.1.10 cleanly.'], result: 'Name resolution restored.' }],
      misconceptions: [{ myth: 'DNS carries the actual website payload.', truth: 'DNS only answers the lookup; the browser then connects directly to the returned IP.' }],
      analogies: ['Searching your phone contacts for "Mom" to find the numeric phone number before dialing.'],
      references: [{ title: 'RFC 1035 (Domain Names — Implementation)', source: 'IETF', note: 'Defines DNS message format, A records, and NXDOMAIN.' }],
    },
    comprehensionCheck: {
      id: 'q-8-2',
      question: 'A DNS query returns NXDOMAIN. What does that mean?',
      options: [
        { id: 'a', label: 'The queried hostname has no matching record on the DNS server.', correct: true, explanation: 'NXDOMAIN literally stands for Non-Existent Domain.' },
        { id: 'b', label: 'The Ethernet cable is unplugged.', correct: false, explanation: 'An unplugged cable produces NO_LINK before any DNS reply.' },
      ],
    },
  },

  // ---------------- CHAPTER 9: TLS & FIREWALL ACLs ----------------
  'l-9-1': {
    stepId: 'l-9-1',
    skill: 'security-tls-acl',
    scopeStatus: 'simplified',
    scopeBoundary: 'Conceptual teaching model only — illustrates endpoint plaintext vs opaque transit TLS record. Zero real cryptography or handshake.',
    objectives: ['Distinguish endpoint plaintext from opaque encrypted payload in transit.'],
    plainEnglish: 'HTTPS wraps web traffic in TLS so switches and routers in the middle can forward the envelope without reading the letter inside.',
    shortDefinition: 'TLS protects confidentiality and integrity in transit: endpoints see application data, while intermediate hops observe only opaque records.',
    takeaway: 'Encryption hides payload content in transit — IP headers and destination ports remain visible so routers can still forward packets.',
    diagramKind: 'tls-boundary',
    learnMore: {
      sections: [{ heading: 'What TLS hides vs leaves visible', body: 'When inspecting Trace rows, intermediate TX_START hops display an opaque TLS record label instead of readable HTTP text. The destination IP address and TCP port 443 stay visible for forwarding.' }],
      workedExamples: [{ title: 'HTTPS :443 Trace check', scenario: 'Compare endpoint DELIVERED vs mid-link TX_START.', steps: ['Endpoint: shows plaintext HTTP summary.', 'Mid-link hop: shows opaque encrypted record marker.'], result: 'Clear privacy boundary across the wire.' }],
      misconceptions: [{ myth: 'HTTPS hides the destination IP from your router.', truth: 'Routers must read the destination IP header to forward the packet.' }],
      analogies: ['Sealing a letter inside a locked briefcase before handing it to couriers: they read the delivery tag, never the letter.'],
      references: [{ title: 'RFC 8446 (TLS 1.3)', source: 'IETF', note: 'Reference standard for modern transport security (full handshake planned).' }],
    },
    comprehensionCheck: {
      id: 'q-9-1',
      question: 'On a normal HTTPS (TLS) connection, what can an intermediate router read?',
      options: [
        { id: 'a', label: 'Packet headers (src/dst IP, port) — NOT the encrypted HTTP payload.', correct: true, explanation: 'TLS encrypts the payload while leaving forwarding headers readable.' },
        { id: 'b', label: 'Both the plaintext HTTP body and passwords.', correct: false, explanation: 'TLS prevents intermediate hops from reading plaintext payloads.' },
      ],
    },
  },
  'l-9-2': {
    stepId: 'l-9-2',
    skill: 'security-tls-acl',
    scopeStatus: 'implemented',
    scopeBoundary: 'Purely defensive ordered first-match-wins synthetic ACL rules (allow/deny, CIDR, protocol/port) with ACL_DENY counters.',
    objectives: ['Write a defensive ACL rule denying SSH :22 while preserving permitted HTTPS :443 traffic.'],
    plainEnglish: 'A firewall checks packets against an ordered rule list from top to bottom. First match wins — block risky admin doors while keeping the front door open.',
    shortDefinition: 'An Access Control List (ACL) filters packets in order by source/destination CIDR, protocol, and destination port.',
    takeaway: 'Always verify both sides of a firewall policy: forbidden traffic must be denied (ACL_DENY) AND allowed traffic must still pass.',
    learnMore: {
      sections: [{ heading: 'First-match-wins rule ordering', body: 'Place specific allow/deny rules BEFORE broad catch-all rules. If rule #1 allows ANY traffic, a deny rule #2 below it will never trigger.' }],
      workedExamples: [{ title: 'Block SSH :22, keep HTTPS :443', scenario: 'Server at 10.10.1.20.', steps: ['Add rule: deny TCP_MODEL, dst 10.10.1.20/32, dstPort 22.', 'Probe :22 → ACL_DENY. Probe :443 → delivered OK.'], result: 'Least-privilege access achieved.' }],
      misconceptions: [{ myth: 'Rule order does not matter inside a firewall.', truth: 'First-match-wins evaluation makes order critical.' }],
      analogies: ['Concert security checking ticket stubs to allow guests in the front gate while keeping backstage locked.'],
      references: [{ title: 'NIST SP 800-41 (Firewall Policy Guide)', source: 'NIST', note: 'Best practices for ordered packet filtering.' }],
    },
    comprehensionCheck: {
      id: 'q-9-2',
      question: 'In a first-match-wins ACL, Rule 1 allows ANY TCP to 10.10.1.20 and Rule 2 denies TCP:22 to 10.10.1.20. What happens to SSH :22?',
      options: [
        { id: 'a', label: 'Allowed — Rule 1 matched first, so Rule 2 is never evaluated.', correct: true, explanation: 'Specific rules must always precede broader rules.' },
        { id: 'b', label: 'Denied — deny rules always override allow rules.', correct: false, explanation: 'Not in first-match-wins ordering.' },
      ],
    },
  },

  // ---------------- CHAPTER 10: WI-FI & WAN SCALE ----------------
  'l-10-1': {
    stepId: 'l-10-1',
    skill: 'wireless-wan',
    scopeStatus: 'simplified',
    scopeBoundary: 'Simplified distance-to-rate model (<=50% radius = 54 Mbps, <=80% = 24 Mbps, <=100% = 6 Mbps, >100% = OUT_OF_RANGE). No RF multipath or roaming.',
    objectives: ['Explain how distance from an AP steps down PHY rate and eventually drops packets (OUT_OF_RANGE).'],
    plainEnglish: 'The farther you walk from a Wi-Fi Access Point, the weaker the signal gets — stepping down speed until it drops completely.',
    shortDefinition: 'Wireless links trade data rate for robustness as signal-to-noise ratio drops with distance from the AP.',
    takeaway: 'Move clients inside the AP coverage radius (or increase coverage) to avoid OUT_OF_RANGE drops and restore usable rate.',
    diagramKind: 'wifi-rings',
    learnMore: {
      sections: [{ heading: 'Rate adaptation bands', body: 'This teaching model uses three clear rings: inner 50% (54 Mbps), middle 80% (24 Mbps), outer 100% (6 Mbps), and beyond 100% (OUT_OF_RANGE).' }],
      workedExamples: [{ title: 'Mobile Scanner at x=12.8 vs x=4.8', scenario: 'AP at x=0 with radius=8.5.', steps: ['x=12.8 > 8.5 → OUT_OF_RANGE.', 'Drag to x=4.8 (56% of radius) → connects cleanly at 24 Mbps band!'], result: 'Stable wireless connectivity.' }],
      misconceptions: [{ myth: 'Wi-Fi either gives full speed or zero signal.', truth: 'Real wireless stations step down through multiple modulation rates before disconnecting.' }],
      analogies: ['Walking away from a Bluetooth speaker: audio stays clear close up, gets choppy at the edge, then cuts out.'],
      references: [{ title: 'IEEE 802.11 (Wi-Fi)', source: 'IEEE', note: 'Defines multi-rate wireless physical layers.' }],
    },
    comprehensionCheck: {
      id: 'q-10-1',
      question: 'In the simulator Wi-Fi model (radius = 10), what happens to a client placed at distance 12?',
      options: [
        { id: 'a', label: 'Packets drop with OUT_OF_RANGE.', correct: true, explanation: 'Beyond 100% of wifiRadius, the simplified model drops wireless frames.' },
        { id: 'b', label: 'It connects at 54 Mbps.', correct: false, explanation: '54 Mbps requires distance ≤ 50% of wifiRadius.' },
      ],
    },
  },
  'l-10-2': {
    stepId: 'l-10-2',
    skill: 'wireless-wan',
    scopeStatus: 'planned',
    scopeBoundary: 'Planned roadmap capstone: NAT/PAT translation tables, dual-ISP failover, OSPF, and BGP are explained conceptually here.',
    objectives: ['Describe how NAT, OSPF, and BGP connect private campuses to the global Internet.'],
    plainEnglish: 'A campus shares a few public IP addresses using NAT, routes inside its buildings with OSPF, and picks backup ISPs using BGP.',
    shortDefinition: 'NAT maps private IP:port tuples to public addresses; OSPF exchanges intra-domain routes; BGP coordinates inter-domain ISP peering.',
    takeaway: 'Every layer you learned — frames, switches, subnets, routing, queues, services, and firewalls — composes into real Internet scale.',
    learnMore: {
      sections: [{ heading: 'Putting the whole stack together', body: 'When a campus laptop opens a site, it acquires an IP via DHCP, resolves the domain via DNS, encapsulates TCP/TLS over IPv4/Ethernet, traverses L2 switches and L3 routers, crosses a firewall, translates at NAT, and exits through an ISP peered via BGP.' }],
      workedExamples: [{ title: 'Dual-ISP failover overview', scenario: 'Primary ISP fiber cut.', steps: ['OSPF converges inside campus to backup edge router.', 'BGP withdraws failed prefix and shifts traffic to ISP-2.'], result: 'Campus stays online automatically.' }],
      misconceptions: [{ myth: 'NAT is a complete firewall replacement.', truth: 'NAT translates addresses; stateful firewall policies still control permitted ports and directions.' }],
      analogies: ['A company receptionist routing all outbound mail through one public street address using two backup post offices.'],
      references: [
        { title: 'RFC 3022 (NAT / PAT)', source: 'IETF', note: 'Address translation specification.' },
        { title: 'RFC 2328 (OSPFv2) & RFC 4271 (BGP-4)', source: 'IETF', note: 'Standard intra- and inter-domain routing protocols.' },
      ],
    },
    comprehensionCheck: {
      id: 'q-10-2',
      question: 'Which protocol is used for routing between independent ISPs (Autonomous Systems) on the global Internet?',
      options: [
        { id: 'a', label: 'BGP (Border Gateway Protocol)', correct: true, explanation: 'BGP-4 exchanges AS-path routing policies between Autonomous Systems.' },
        { id: 'b', label: 'ARP (Address Resolution Protocol)', correct: false, explanation: 'ARP operates strictly within a single local Layer-2 subnet.' },
      ],
    },
  },

  // ---------------- EXPANDED LESSONS FOR CHAPTERS 4–10 ----------------
  'l-4-3': {
    stepId: 'l-4-3', skill: 'ip-subnetting', scopeStatus: 'implemented',
    scopeBoundary: 'Full CIDR prefix matching (0..32) simulated live.',
    objectives: ['Slice a /24 network into four /26 subnets.', 'Compute total vs usable host addresses for any CIDR prefix.'],
    plainEnglish: 'A longer prefix like /26 steals 2 bits from the host part to create 4 smaller neighborhoods of 64 addresses each.',
    shortDefinition: 'CIDR /n allocates n network bits and (32−n) host bits: block size = 2^(32−n), usable hosts = 2^(32−n) − 2.',
    takeaway: 'Every +1 on the prefix cuts subnet size in half and doubles the number of subnets.',
    diagramKind: 'subnet-mask',
    learnMore: {
      sections: [{ heading: 'Fast mental subnetting table', body: '/24 = 256 (254 usable) · /25 = 128 (126) · /26 = 64 (62) · /27 = 32 (30) · /28 = 16 (14) · /30 = 4 (2, ideal for point-to-point router links).', formula: 'Usable hosts = 2^(32 − prefix) − 2' }],
      workedExamples: [{ title: '10.10.1.0/26 blocks', scenario: 'Divide 10.10.1.0/24 into /26 subnets.', steps: ['Block 1: 10.10.1.0–63 (usable .1–.62)', 'Block 2: 10.10.1.64–127 (usable .65–.126)', 'Notice .10 and .100 sit in DIFFERENT /26 blocks!'], result: 'Moving Gungun to 10.10.1.20/26 aligns both hosts inside Block 1.' }],
      misconceptions: [{ myth: '10.10.1.10 and 10.10.1.100 are always on the same subnet.', truth: 'Only if the mask is /24 or /25. With /26 they are in separate subnets!' }],
      analogies: ['Splitting one huge floor into four smaller meeting rooms with separate doors.'],
      references: [{ title: 'RFC 4632 (CIDR)', source: 'IETF', note: 'Variable-length subnet masking & prefix arithmetic.' }],
    },
    comprehensionCheck: {
      id: 'q-4-3', question: 'How many usable host IPv4 addresses fit inside a /26 subnet?',
      options: [
        { id: 'a', label: '62 usable hosts', correct: true, explanation: '2^(32−26) − 2 = 64 − 2 = 62 usable addresses (excluding network & broadcast).' },
        { id: 'b', label: '254 usable hosts', correct: false, explanation: '254 usable hosts is a /24 subnet.' },
      ],
    },
  },
  'l-4-4': {
    stepId: 'l-4-4', skill: 'ip-subnetting', scopeStatus: 'implemented',
    scopeBoundary: 'Models host default gateway lookup and ARP resolution failure on wrong gateway IP.',
    objectives: ['Diagnose a bad default gateway breaking remote-subnet traffic while local traffic still works.'],
    plainEnglish: 'Your Default Gateway is the local router IP your PC hands remote packets to. Get one digit wrong and every off-subnet message hits a dead end.',
    shortDefinition: 'A default gateway must belong to the host\'s own subnet and match an active router interface IP.',
    takeaway: 'Local pings OK + remote pings failing → check the Default Gateway first.',
    learnMore: {
      sections: [{ heading: 'Why the gateway MUST be on your local subnet', body: 'To send a frame to the gateway, your host uses ARP — which only works inside the local Layer-2 subnet.' }],
      workedExamples: [{ title: 'Library PC with gateway 10.10.1.99', scenario: 'Core Router eth0 is 10.10.1.1.', steps: ['PC ARPs for 10.10.1.99 → nobody replies (ARP_UNRESOLVED).', 'Fix gateway to 10.10.1.1 → Core Router replies immediately!'], result: 'Cross-subnet reachability restored.' }],
      misconceptions: [{ myth: 'A host can set its default gateway to the destination server IP.', truth: 'A gateway must be a local router on the same subnet.' }],
      analogies: ['Dropping mail in a mailbox that does not exist on your street.'],
      references: [{ title: 'RFC 1122 (Host Requirements)', source: 'IETF', note: 'Defines host next-hop and default gateway selection.' }],
    },
    comprehensionCheck: {
      id: 'q-4-4', question: 'Host A (10.10.1.10/24) needs to reach 10.20.1.10. Which default gateway is valid?',
      options: [
        { id: 'a', label: '10.10.1.1 (local router interface)', correct: true, explanation: 'The gateway must sit on the host\'s own 10.10.1.0/24 subnet.' },
        { id: 'b', label: '10.20.1.1 (remote router interface)', correct: false, explanation: 'Host A cannot ARP directly across a different subnet.' },
      ],
    },
  },
  'l-5-3': {
    stepId: 'l-5-3', skill: 'arp-routing', scopeStatus: 'implemented',
    scopeBoundary: 'Full ARP Request broadcast, Reply unicast, pending packet buffer, and cache reuse.',
    objectives: ['Distinguish cold ARP (broadcast lookup + wait) from warm ARP (instant cache hit).'],
    plainEnglish: 'The first time your PC talks to a neighbor, it broadcasts "Who has this IP?" and caches the MAC address so future packets skip the shout.',
    shortDefinition: 'ARP maps a local IPv4 address to its 48-bit MAC address using broadcast requests and unicast replies cached temporarily.',
    takeaway: 'Cold first pings always carry extra ARP RTT overhead; warm pings hit cache immediately.',
    learnMore: {
      sections: [{ heading: 'ARP broadcast vs unicast reply', body: 'ARP Request uses destination MAC FF:FF:FF:FF:FF:FF so every host in the LAN receives it. Only the owner answers with a unicast ARP Reply containing its MAC.' }],
      workedExamples: [{ title: 'Cold vs warm ping trace', scenario: 'Rakhib → Gungun fresh topology.', steps: ['Ping #1: ARP_REQUEST → ARP_REPLY → ICMP Echo.', 'Ping #2: Skips ARP completely → immediate ICMP Echo!'], result: 'Lower first-packet overhead after warm-up.' }],
      misconceptions: [{ myth: 'ARP traverses routers onto the Internet.', truth: 'ARP is strictly Layer-2 local — it stops at every router interface.' }],
      analogies: ['Calling out a name in a classroom once, then remembering where they sit for the rest of the lecture.'],
      references: [{ title: 'RFC 826 (ARP)', source: 'IETF', note: 'Address Resolution Protocol specification.' }],
    },
    comprehensionCheck: {
      id: 'q-5-3', question: 'Why is an ARP Request sent as a Layer-2 broadcast while an ARP Reply is unicast?',
      options: [
        { id: 'a', label: 'The sender does not know the target MAC yet, whereas the replier already knows the sender MAC.', correct: true, explanation: 'The request carries the sender MAC, so the reply goes straight back.' },
        { id: 'b', label: 'ARP Replies are encrypted.', correct: false, explanation: 'ARP has no encryption.' },
      ],
    },
  },
  'l-5-4': {
    stepId: 'l-5-4', skill: 'arp-routing', scopeStatus: 'implemented',
    scopeBoundary: 'Models 0.0.0.0/0 default routes and longest-prefix-match selection.',
    objectives: ['Configure a default route 0.0.0.0/0 and verify longest-prefix-match priority.'],
    plainEnglish: 'Instead of listing every website on Earth, edge routers use one catch-all rule: 0.0.0.0/0 means "send anything unknown toward the core."',
    shortDefinition: 'A default route (0.0.0.0/0) matches every IPv4 destination with prefix length 0 — always chosen last after any more specific route.',
    takeaway: 'Specific routes (/24, /32) always beat default routes (/0).',
    learnMore: {
      sections: [{ heading: 'Why /0 scales the entire Internet', body: 'Your home router does not store millions of routes. It has its local /24 and a single 0.0.0.0/0 pointing to your ISP.' }],
      workedExamples: [{ title: 'Dorm Router default route', scenario: 'Send unknown traffic to Core Router.', steps: ['Dorm Router: 0.0.0.0/0 via 10.99.1.1 (eth1).', 'Core Router still needs return route 10.30.1.0/24 via 10.99.1.2!'], result: 'Clean round-trip routing.' }],
      misconceptions: [{ myth: 'A default route handles both outbound and return traffic automatically.', truth: 'The far router still needs a route back to the source subnet.' }],
      analogies: ['A town signpost saying "Everywhere Else → Highway 1".'],
      references: [{ title: 'RFC 1812 (IPv4 Router Forwarding)', source: 'IETF', note: 'Defines LPM and default-route semantics.' }],
    },
    comprehensionCheck: {
      id: 'q-5-4', question: 'When is a 0.0.0.0/0 default route selected by a router?',
      options: [
        { id: 'a', label: 'Only when no more specific matching prefix exists in the routing table.', correct: true, explanation: 'Prefix length 0 is the least specific possible match.' },
        { id: 'b', label: 'Always first before checking /24 routes.', correct: false, explanation: 'Longest-prefix match always checks most specific prefixes first.' },
      ],
    },
  },
  'l-6-3': {
    stepId: 'l-6-3', skill: 'queueing-perf', scopeStatus: 'implemented',
    scopeBoundary: 'Models exact per-link propagation delay (ms) plus FIFO queueing delay.',
    objectives: ['Separate propagation delay (distance) from queueing delay (congestion).'],
    plainEnglish: 'High ping comes from either a long cable (propagation) or a backed-up waiting line (queueing). Fixing the wrong one wastes time.',
    shortDefinition: 'Total latency sums physical propagation delay (fixed per km) and dynamic queueing delay (spikes under load).',
    takeaway: 'Check idle ping first to measure propagation; compare loaded ping to reveal queueing delay.',
    diagramKind: 'queue-drain',
    learnMore: {
      sections: [{ heading: 'Loaded vs idle ping test', body: 'An idle ping shows pure propagation + serialization delay. Subtract idle RTT from loaded RTT to isolate pure queueing (bufferbloat) lag!' }],
      workedExamples: [{ title: '35 ms delay + 1 Mbps link', scenario: 'Both problems combined.', steps: ['Lowering delay 35 → 4 ms cuts 62 ms off RTT immediately.', 'Raising capacity 1 → 10 Mbps wipes out queue buildup.'], result: 'Ultra-crisp RTT under 20 ms.' }],
      misconceptions: [{ myth: 'Upgrading bandwidth lowers propagation delay.', truth: 'Bandwidth only fixes serialization and queueing delays.' }],
      analogies: ['Highway length (propagation) vs rush-hour tollbooth backup (queueing).'],
      references: [{ title: 'RFC 7567 (AQM & Latency)', source: 'IETF', note: 'Best practices for low-latency queueing.' }],
    },
    comprehensionCheck: {
      id: 'q-6-3', question: 'Idle ping is 8 ms, but ping during a download jumps to 240 ms. What is the dominant cause?',
      options: [
        { id: 'a', label: 'Queueing delay (bufferbloat) on a congested link.', correct: true, explanation: 'The sudden jump under load reveals packets waiting in a full FIFO queue.' },
        { id: 'b', label: 'The fiber cable physically stretched longer.', correct: false, explanation: 'Propagation delay does not grow during downloads.' },
      ],
    },
  },
  'l-6-4': {
    stepId: 'l-6-4', skill: 'queueing-perf', scopeStatus: 'implemented',
    scopeBoundary: 'Models cut links (LINK_DOWN) and high-capacity restoration.',
    objectives: ['Restore both availability and SLA bandwidth simultaneously on a failed trunk.'],
    plainEnglish: 'Fixing a downed cable at 1 Mbps still leaves users buffering. Recovery means restoring both link UP state AND adequate capacity.',
    shortDefinition: 'High-availability recovery verifies connectivity, packet loss, and latency under realistic production load.',
    takeaway: 'Never declare an outage fixed on an idle ping alone — test under load.',
    learnMore: {
      sections: [{ heading: 'Post-outage load verification', body: 'A single ping passes on a 1 Mbps trunk. Once real traffic returns, loss hits 58% unless capacity matches demand.' }],
      workedExamples: [{ title: 'Cut 1 Mbps trunk under 2.4 Mbps load', scenario: 'Repair + upgrade.', steps: ['Set link UP and upgrade to ≥ 10 Mbps.', 'Verify loss ≤ 5% and RTT ≤ 80 ms.'], result: 'Full SLA restored.' }],
      misconceptions: [{ myth: 'Ping succeeds = outage completely solved.', truth: 'Always verify throughput, loss, and latency under realistic load.' }],
      analogies: ['Reopening a collapsed 4-lane bridge as 1 lane still causes gridlock.'],
      references: [{ title: 'SRE Workbook (SLA / Error Budgets)', source: 'Google SRE', note: 'Verify availability and latency SLOs under load.' }],
    },
    comprehensionCheck: {
      id: 'q-6-4', question: 'Why should you re-test with background load after repairing a severed campus trunk?',
      options: [
        { id: 'a', label: 'An idle ping cannot expose capacity bottlenecks or bufferbloat.', correct: true, explanation: 'Load testing confirms loss and RTT stay inside SLA limits.' },
        { id: 'b', label: 'Pings do not work on repaired cables.', correct: false, explanation: 'Pings work on idle links, they just hide congestion.' },
      ],
    },
  },
  'l-7-3': {
    stepId: 'l-7-3', skill: 'transport-udp-tcp', scopeStatus: 'implemented',
    scopeBoundary: 'Models TCP_MODEL port probes (:22, :443) and UDP :53 DNS.',
    objectives: ['Explain how port numbers multiplex multiple apps over a single IP address.'],
    plainEnglish: 'One server IP can run a website, DNS, and SSH at the exact same time because every packet carries a destination port number.',
    shortDefinition: 'Transport ports (1–65535) identify specific services on a host: e.g., :22 SSH, :53 DNS, :80 HTTP, :443 HTTPS.',
    takeaway: 'IP finds the building; port finds the exact app inside.',
    learnMore: {
      sections: [{ heading: 'The 5-tuple connection ID', body: 'OS kernels separate simultaneous flows using (srcIP, srcPort, dstIP, dstPort, protocol).' }],
      workedExamples: [{ title: 'Single server running 3 services', scenario: 'Server at 10.10.1.20.', steps: ['Browser → :443 HTTPS.', 'Admin → :22 SSH.', 'Resolver → :53 UDP DNS.'], result: 'Zero collisions on the same IP.' }],
      misconceptions: [{ myth: 'Every app on a server needs its own IP address.', truth: 'Ports let thousands of services share one IP.' }],
      analogies: ['One apartment building street address (IP) with numbered unit doors (ports).'],
      references: [{ title: 'IANA Service Name and Port Registry', source: 'IANA', note: 'Official registry of well-known ports (0–1023).' }],
    },
    comprehensionCheck: {
      id: 'q-7-3', question: 'What allows one server IP to handle HTTPS web requests and SSH logins at the same time?',
      options: [
        { id: 'a', label: 'Different destination port numbers (:443 vs :22).', correct: true, explanation: 'Transport ports demultiplex incoming packets to the correct process.' },
        { id: 'b', label: 'Different MAC addresses per application.', correct: false, explanation: 'All apps on a NIC share the same MAC address.' },
      ],
    },
  },
  'l-7-4': {
    stepId: 'l-7-4', skill: 'transport-udp-tcp', scopeStatus: 'planned',
    scopeBoundary: 'Conceptual guide only — TCP rwnd/cwnd state machine planned for future simulation.',
    objectives: ['Distinguish flow control (rwnd) from congestion control (cwnd).'],
    plainEnglish: 'Flow control protects a slow receiver from overflowing; congestion control protects the routers in the middle from collapsing.',
    shortDefinition: 'TCP caps in-flight unACKed bytes at min(rwnd, cwnd), dynamically adapting to both endpoint buffer space and network congestion.',
    takeaway: 'rwnd = receiver capacity; cwnd = network capacity. Always respect the smaller one.',
    learnMore: {
      sections: [{ heading: 'Two independent brakes', body: 'Even on a 10 Gbps empty fiber, a slow phone advertises a tiny rwnd. Even with a giant server rwnd, a crowded Wi-Fi hop shrinks cwnd via AIMD.' }],
      workedExamples: [{ title: 'min(rwnd, cwnd)', scenario: 'rwnd = 16 KB, cwnd = 64 KB.', steps: ['Effective window = min(16 KB, 64 KB) = 16 KB.', 'If loss hits, cwnd halves to 32 KB → effective still 16 KB.'], result: 'Both receiver and network stay protected.' }],
      misconceptions: [{ myth: 'Flow control and congestion control are the same thing.', truth: 'Flow control is end-to-end (receiver); congestion control protects shared intermediate links.' }],
      analogies: ['Walking no faster than your friend can read signs (rwnd) AND no faster than the crowd allows (cwnd).'],
      references: [{ title: 'RFC 5681 (TCP Congestion Control)', source: 'IETF', note: 'Defines slow start, AIMD, and cwnd vs rwnd.' }],
    },
    comprehensionCheck: {
      id: 'q-7-4', question: 'If TCP rwnd = 12 KB and cwnd = 48 KB, how much unACKed data may the sender keep in flight?',
      options: [
        { id: 'a', label: '12 KB (min of rwnd and cwnd)', correct: true, explanation: 'TCP never exceeds either receiver space or network congestion budget.' },
        { id: 'b', label: '60 KB (sum of both)', correct: false, explanation: 'Exceeding rwnd would overflow the receiver buffer.' },
      ],
    },
  },
  'l-8-3': {
    stepId: 'l-8-3', skill: 'dhcp-dns', scopeStatus: 'implemented',
    scopeBoundary: 'Chains live DHCP DORA → DNS A-record lookup → ICMP Echo in one verification.',
    objectives: ['Verify the complete startup sequence of a real network client.'],
    plainEnglish: 'When you open your laptop on campus Wi-Fi, three silent steps happen in under a second: get an IP (DHCP), look up the name (DNS), and connect (Ping/HTTP).',
    shortDefinition: 'Client bootstrapping chains L2 link → DHCP DORA → DNS lookup → application transport.',
    takeaway: 'Troubleshoot from bottom up: physical link → DHCP IP → DNS name → server reachability.',
    diagramKind: 'dhcp-dora',
    learnMore: {
      sections: [{ heading: 'Bottom-up triage checklist', body: 'When a student says "the website is broken," test Layer 1 cable, then DHCP lease, then DNS query, then direct IP ping.' }],
      workedExamples: [{ title: 'Blank laptop → Ticket Server', scenario: 'Two missing pieces.', steps: ['1. Wire laptop so DHCP leases 10.10.1.100.', '2. Add DNS record tickets.festival.edu → 10.10.1.10.', '3. Ping resolves and succeeds!'], result: 'Full end-to-end startup verified.' }],
      misconceptions: [{ myth: 'DNS works even before a host has an IP address.', truth: 'A host must acquire an IP (via DHCP or static config) before sending UDP:53 DNS queries.' }],
      analogies: ['Unlocking your hotel room (DHCP), reading the restaurant address card (DNS), then walking over (Ping).'],
      references: [{ title: 'RFC 2131 & RFC 1035', source: 'IETF', note: 'Core DHCP + DNS client boot standards.' }],
    },
    comprehensionCheck: {
      id: 'q-8-3', question: 'What is the correct order when a blank laptop joins a network and opens a website by name?',
      options: [
        { id: 'a', label: 'Link UP → DHCP DORA → DNS Lookup → Connect to Server IP', correct: true, explanation: 'Each stage unlocks the parameters needed by the next.' },
        { id: 'b', label: 'DNS Lookup → DHCP DORA → Link UP', correct: false, explanation: 'You cannot query DNS without a working link and IP.' },
      ],
    },
  },
  'l-8-4': {
    stepId: 'l-8-4', skill: 'dhcp-dns', scopeStatus: 'implemented',
    scopeBoundary: 'Models DNS link outage vs NXDOMAIN response accurately.',
    objectives: ['Distinguish DNS server unreachable (timeout / LINK_DOWN) from missing record (NXDOMAIN).'],
    plainEnglish: 'No reply from DNS means the path or server is down; an NXDOMAIN reply means DNS is alive and healthy — just missing that name.',
    shortDefinition: 'Timeout = transport/server outage; NXDOMAIN = reachable server with no matching DNS record.',
    takeaway: 'An error reply (NXDOMAIN) actually proves connectivity to the DNS server works!',
    learnMore: {
      sections: [{ heading: 'Reading failure signatures fast', body: 'NXDOMAIN immediately rules out cables, switches, and firewalls blocking UDP:53.' }],
      workedExamples: [{ title: 'Severed DNS cable', scenario: 'DNS record exists, cable DOWN.', steps: ['Query times out with LINK_DOWN.', 'Repair DNS ↔ Switch cable → lookup returns 10.10.1.10 instantly.'], result: 'Zero record changes needed.' }],
      misconceptions: [{ myth: 'Every failed domain lookup means the DNS record was deleted.', truth: 'A cut link or down server also breaks domain resolution.' }],
      analogies: ['Dead phone line (no reply) vs operator saying "no listing under that name" (NXDOMAIN).'],
      references: [{ title: 'RFC 1035 Section 4.1.1 (RCODE)', source: 'IETF', note: 'Defines NXDOMAIN (RCODE=3).' }],
    },
    comprehensionCheck: {
      id: 'q-8-4', question: 'You receive an instant NXDOMAIN reply from 10.10.1.53. What does that prove?',
      options: [
        { id: 'a', label: 'The DNS server is reachable, but the requested record does not exist.', correct: true, explanation: 'Only a live DNS server can reply NXDOMAIN.' },
        { id: 'b', label: 'The cable to the DNS server is unplugged.', correct: false, explanation: 'An unplugged cable never returns NXDOMAIN.' },
      ],
    },
  },
  'l-9-3': {
    stepId: 'l-9-3', skill: 'security-tls-acl', scopeStatus: 'implemented',
    scopeBoundary: 'Models ordered first-match-wins synthetic ACL evaluation.',
    objectives: ['Debug an ACL rule-order bug where a broad ALLOW shadows a specific DENY.'],
    plainEnglish: 'A firewall stops checking the instant a rule matches. Putting "Allow Everything" at the top turns every block rule below it into dead text.',
    shortDefinition: 'First-match-wins ACL evaluation requires ordering rules from most specific to least specific.',
    takeaway: 'Specific DENY rules always go ABOVE broad ALLOW rules.',
    learnMore: {
      sections: [{ heading: 'Why shadowed rules are dangerous', body: 'Admins look at rule #2 ("Deny SSH :22") and assume they are safe — forgetting rule #1 ("Allow ALL") matched first and let SSH straight through!' }],
      workedExamples: [{ title: 'Shadowed SSH block', scenario: 'Rule 1: allow ANY. Rule 2: deny TCP:22.', steps: ['Probe :22 hits Rule 1 → ALLOWED.', 'Delete/disable Rule 1 → Probe :22 hits Rule 2 → ACL_DENY!'], result: 'Least privilege enforced.' }],
      misconceptions: [{ myth: 'Firewalls scan all rules and pick the strictest one.', truth: 'Standard ACLs stop at the very first matching rule.' }],
      analogies: ['A bouncer reading a checklist from top to bottom and waving everyone in on line 1.'],
      references: [{ title: 'NIST SP 800-41 Rev.1', source: 'NIST', note: 'ACL ordering and rule shadowing prevention.' }],
    },
    comprehensionCheck: {
      id: 'q-9-3', question: 'To block SSH :22 while allowing HTTPS :443, where must the DENY :22 rule be placed?',
      options: [
        { id: 'a', label: 'Above any broader ALLOW ANY rule.', correct: true, explanation: 'First-match-wins evaluates top-to-bottom.' },
        { id: 'b', label: 'At the very bottom below ALLOW ANY.', correct: false, explanation: 'A broad rule above it would shadow the DENY forever.' },
      ],
    },
  },
  'l-9-4': {
    stepId: 'l-9-4', skill: 'security-tls-acl', scopeStatus: 'implemented',
    scopeBoundary: 'Models protocol-specific ACL filtering (ICMP vs TCP_MODEL).',
    objectives: ['Filter diagnostic ICMP without breaking production HTTPS web access.'],
    plainEnglish: 'Blocking ping makes a host quieter to casual probes while leaving web traffic completely unaffected — remember ping failing does not always mean a server is offline!',
    shortDefinition: 'Protocol-scoped ACL rules can drop ICMP while permitting TCP:443 independently.',
    takeaway: 'Never assume a server is down solely because ICMP ping is blocked — test the actual service port.',
    learnMore: {
      sections: [{ heading: 'Why ping ≠ health check', body: 'Many production servers silently drop ICMP echo requests for policy reasons while serving millions of HTTPS requests.' }],
      workedExamples: [{ title: 'Drop ICMP, keep :443', scenario: 'Server 10.10.1.20.', steps: ['Add deny ICMP rule → ping reports ACL_DENY.', 'Probe HTTPS :443 → succeeds cleanly.'], result: 'Targeted filtering verified.' }],
      misconceptions: [{ myth: 'If ping fails, the website must be down.', truth: 'ICMP is frequently filtered separately from TCP:443.' }],
      analogies: ['Turning off the front doorbell while leaving the shop door unlocked.'],
      references: [{ title: 'RFC 4890 (ICMP Filtering Guidance)', source: 'IETF', note: 'Trade-offs of filtering diagnostic ICMP.' }],
    },
    comprehensionCheck: {
      id: 'q-9-4', question: 'A ping to a web server drops with ACL_DENY, yet the website loads fine. Why?',
      options: [
        { id: 'a', label: 'The firewall blocks ICMP while allowing TCP:443.', correct: true, explanation: 'ACL rules filter protocols independently.' },
        { id: 'b', label: 'Websites use ICMP instead of TCP.', correct: false, explanation: 'HTTPS uses TCP port 443, not ICMP.' },
      ],
    },
  },
  'l-10-3': {
    stepId: 'l-10-3', skill: 'wireless-wan', scopeStatus: 'simplified',
    scopeBoundary: 'Simplified distance-to-rate AP coverage ring model (no RF multipath).',
    objectives: ['Tune AP coverage radius to remove wireless dead zones for distant clients.'],
    plainEnglish: 'When a stationary device sits just outside the coverage ring, increasing AP range eliminates the dead zone without moving hardware.',
    shortDefinition: 'Wireless coverage links distance d to AP radius R: d ≤ R connects (rate steps down near edge); d > R drops with OUT_OF_RANGE.',
    takeaway: 'Balance coverage radius carefully — larger radii cover more clients but share airtime in real Wi-Fi.',
    diagramKind: 'wifi-rings',
    learnMore: {
      sections: [{ heading: 'Coverage vs capacity in real Wi-Fi', body: 'Boosting transmit power can reach distant devices, but real clients also need sufficient power to talk BACK to the AP.' }],
      workedExamples: [{ title: 'Scanner at x=12.8', scenario: 'Raise AP radius 8.5 → 15.', steps: ['12.8 / 15 = 85% → inside outer 6 Mbps band.', 'Zero OUT_OF_RANGE drops!'], result: 'Dead zone eliminated.' }],
      misconceptions: [{ myth: 'Wi-Fi range only depends on the AP.', truth: 'Communication is two-way: client transmit power matters too.' }],
      analogies: ['Raising a lantern higher so light reaches the far corner of a courtyard.'],
      references: [{ title: 'IEEE 802.11 Wireless LAN Design', source: 'IEEE', note: 'Cell sizing and rate-adaptation principles.' }],
    },
    comprehensionCheck: {
      id: 'q-10-3', question: 'In the simulator model, when does a client transition from connected to OUT_OF_RANGE?',
      options: [
        { id: 'a', label: 'When its distance exceeds 100% of wifiRadius.', correct: true, explanation: 'Beyond wifiRadius, frames drop with OUT_OF_RANGE.' },
        { id: 'b', label: 'When its distance exceeds 50% of wifiRadius.', correct: false, explanation: 'At 50–80%, it steps down from 54 Mbps to 24 Mbps but stays connected.' },
      ],
    },
  },
  'l-10-4': {
    stepId: 'l-10-4', skill: 'wireless-wan', scopeStatus: 'planned',
    scopeBoundary: 'Planned architecture guide — dynamic BGP/OSPF peering is explained accurately, not yet simulated.',
    objectives: ['Explain how Autonomous Systems peer via BGP-4 and maintain redundant Internet paths.'],
    plainEnglish: 'The Internet has no single center. Independent networks (ISPs, clouds, universities) share route maps via BGP so traffic automatically routes around cut ocean cables.',
    shortDefinition: 'BGP-4 exchanges AS-path reachability and policy between Autonomous Systems; OSPF computes shortest paths inside one organization.',
    takeaway: 'OSPF inside your campus, BGP between organizations.',
    learnMore: {
      sections: [{ heading: 'Interior vs Exterior routing', body: 'IGPs like OSPF optimize raw link cost inside one network. EGPs like BGP exchange policy-driven reachability across independent organizations with different business rules.' }],
      workedExamples: [{ title: 'Dual-ISP campus edge', scenario: 'Primary ISP-A link severed.', steps: ['BGP withdraws broken path through ISP-A.', 'Campus advertises and receives traffic via backup ISP-B.'], result: 'Global reachability survives ISP failure.' }],
      misconceptions: [{ myth: 'BGP always picks the physically shortest cable.', truth: 'BGP picks the best path based on policy (local pref, AS-path length), not pure kilometers.' }],
      analogies: ['Airlines sharing partner route maps so passengers reroute when one airport closes.'],
      references: [{ title: 'RFC 4271 (BGP-4) & RFC 2328 (OSPFv2)', source: 'IETF', note: 'Core Internet routing architecture.' }],
    },
    comprehensionCheck: {
      id: 'q-10-4', question: 'Which statement accurately contrasts OSPF and BGP?',
      options: [
        { id: 'a', label: 'OSPF routes inside one organization; BGP routes between independent Autonomous Systems.', correct: true, explanation: 'OSPF is an Interior Gateway Protocol (IGP); BGP is an Exterior Gateway Protocol (EGP).' },
        { id: 'b', label: 'BGP is used strictly inside a single home LAN.', correct: false, explanation: 'BGP connects large Autonomous Systems across the Internet.' },
      ],
    },
  },
};

export function getLessonContent(stepId: string): LessonRichContent | undefined {
  return LESSON_CONTENT[stepId];
}
