# HOP HOP HOP — Build Plan & Virtual Model Spec

## 1. Design Principles

1. **Simulator owns truth:** `src/engine/` is pure TypeScript with zero rendering imports. Animations never decide packet paths, drops, or timestamps.
2. **Virtual time vs wall time:** `PlaybackController` maps wall delta to virtual milliseconds. Slowing to `0.25×` or stepping one event at a time never changes delivered bytes, drop counts, or RTT over simulated time.
3. **Grade behavior, not diagrams:** `mission.ts` clones the student's live topology into a headless simulator and runs probes + competing-load stress tests. Any valid topology that satisfies routing, drop rate, RTT, and throughput passes.
4. **Honest scope labels:** Every topic carries one of three tags: **Visibly implemented**, **Simplified and labeled**, or **Planned roadmap**.

---

## 2. Virtual Model Specification (`src/engine/model.ts`)

| Entity | Key Fields | Notes |
| --- | --- | --- |
| `DeviceNode` | `id`, `name`, `type` (`pc`/`server`/`hub`/`switch`/`router`), `zone`, `position`, `ports[]`, `interfaces[]`, `staticRoutes?` | L1/L2 devices hold no IP interfaces; hosts and routers bind IPv4 CIDR configs per port. |
| `Port` | `id`, `name`, `label`, `kind`, `mac`, `localOffset` | Unique locally administered MAC (`02:48:4f:00:xx:xx`); `localOffset` drives 3D cable jack snapping. |
| `Link` | `id`, `a`, `b`, `bandwidthBps`, `propagationDelayMs`, `queueCapacityPackets`, `up`, `cableKind` | Bidirectional full-duplex model with independent FIFO drop-tail egress queue per direction. |
| `PacketRecord` | `id`, `flowId`, `protocol`, `frame`, `arp?`, `ip?`, `transport`, `app?`, `payloadBytes`, `wireBytes`, `hopCount`, `l2VisitedHops` | Tracks modeled wire size alongside user payload size for honest accounting. |
| `TraceEvent` | `seq`, `timeMs`, `kind`, `deviceId`, `portId?`, `linkId?`, `departTimeMs?`, `arriveTimeMs?`, `nextHopIp?`, `nextHopMac?`, `layersTouched`, `dropReason?`, `isEndpointView` | Single source of truth for the Trace log, Packet Inspector, OSI ↔ TCP/IP mapping, and 3D packet interpolation. |

### Drop Reasons Enforced by the Engine

- `NO_LINK` — Port has no cable attached.
- `LINK_DOWN` — Cable is cut or disabled (`link.up = false`).
- `QUEUE_FULL` — Finite FIFO egress queue reached `queueCapacityPackets` (tail-drop).
- `ARP_UNRESOLVED` — Pending ARP bucket timed out after `2,500 ms` virtual time.
- `NO_GATEWAY` — Host attempted off-subnet IPv4 without a default gateway.
- `NO_ROUTE` — Router longest-prefix lookup found no matching connected/static route.
- `TTL_EXPIRED` — Router decremented IPv4 TTL to `0`.
- `WRONG_L2_DEST` — Host/router NIC discarded an overheard unicast frame (e.g., flooded by a hub).
- `LOOP_GUARD` — L2 frame exceeded `16` L2 hops (guards cyclic switch/hub topologies until STP is built).

---

## 3. Mission Architecture ("Festival Ticket Desk Rescue")

1. **Stage 1 — Connect the Campus Subnets:** Starting topology omits `Library Switch ↔ Core Router`. Student wires any free port (or via a new switch) to restore L3 routing.
2. **Stage 2 — Inspect Hops & TLS Model:** Student sends an `HTTPS Check`, steps or slows playback, and clicks a packet/trace row to compare end-to-end L3 IP vs hop-by-hop L2 MAC and endpoint plaintext vs opaque TLS record.
3. **Stage 3 — Fix the 1 Mbps Bottleneck:** `2.4 Mbps` synthetic UDP Festival Livestream (`Stream Laptop → Library PC`) saturates `Core Router ↔ Eng Lab Switch` (`1 Mbps`, queue `6`). Student observes `QUEUE_FULL` drops and upgrades capacity (raising queue only triggers bufferbloat failure: RTT > `80 ms`).
4. **Stage 4 — Recover From the Trunk Cut:** Primary trunk goes `DOWN`. Repairing it OR unplugging and routing through an alternate port/switch both pass the headless stress check.

---

## 4. Extensible Curriculum Roadmap

See the interactive **Roadmap** modal inside the running app (`src/engine/curriculum.ts`) for the full 16-topic map covering:
- **Visibly implemented:** Physical links & media, hubs vs switches, MAC learning, IPv4 ARP, subnetting & L3 routing, ICMP echo, queueing/congestion/loss/latency/throughput.
- **Simplified & labeled:** Ethernet frame error/FCS accounting, HTTP/HTTPS normal TLS privacy model (no cipher), constant-rate UDP stream vs planned TCP.
- **Planned:** CRC corruption injection, IPv6 ND/SLAAC, VLANs (802.1Q) & STP, DHCP/NAT/DNS, TCP handshake & congestion control, Wi-Fi association & scoped signal/rate model, WAN/ISP hops, OSPF/BGP basics, defensive ACLs & monitoring, and teacher-authored rubric editor.

---

## 5. Next Best Improvements (Post-V1)

1. **Interactive per-port wiring popup:** Let students choose exact ports (`eth0` vs `eth2`) directly on a device when multiple free ports exist, plus add a static-route editor on routers.
2. **TCP congestion control module:** Add a real simplified 3-way handshake, sequence/ACK numbers, loss retransmission, and cwnd sawtooth chart to contrast against UDP under the Stage 3 bottleneck.
3. **VLAN & STP lab mission:** Second campaign mission isolating Festival kiosks from student traffic and letting students safely build redundant ring links.
