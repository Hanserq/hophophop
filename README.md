# HOP HOP HOP

A playable 3D computer networking learning platform powered by a decoupled, deterministic discrete-event simulator.

Students build and modify a virtual campus network — placing PCs, hubs, switches, routers, and servers, wiring cables between ports, configuring IPv4 subnets and link capacities, generating traffic, and inspecting hop-by-hop behavior. Mission grading checks **live simulator behavior**, so alternate valid topologies pass.

> **Scope & Safety:** Synthetic simulation plus optional local capture-file analysis. Zero real-network scanning, zero external traffic, zero accounts or paid APIs.

---

## Quick Start

```bash
cd hop-hop-hop
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

### Test & Build Commands

```bash
npm test         # Run Vitest unit tests on the pure engine (no DOM / Three.js)
npm run typecheck # Run TypeScript strict checks (tsc --noEmit)
npm run build    # Typecheck + production bundle via Vite
npm run preview  # Serve production build locally on port 4173
```

---

## Source Layout

```text
hop-hop-hop/
├── src/
│   ├── engine/       # Pure TypeScript discrete-event simulator (zero DOM/Three.js imports)
│   │   ├── model.ts          # Documented virtual model types & wire-byte constants
│   │   ├── eventQueue.ts     # Deterministic min-heap ordered by (timeMs, seq)
│   │   ├── ip.ts             # IPv4 CIDR matching, LPM routing table, formatting helpers
│   │   ├── simulator.ts      # Hubs, switches, routers, ARP, ICMP, UDP stream, TLS model, queueing
│   │   ├── presets.ts        # Festival Rescue start, Working Example, and Sandbox topologies
│   │   ├── mission.ts        # 4-stage behavioral grader & constructive feedback
│   │   ├── serialization.ts  # Local JSON export/import & URL hash sharing
│   │   └── curriculum.ts     # Extensible roadmap (implemented / simplified / planned)
│   ├── app/
│   │   └── playback.ts       # Wall-clock → virtual-time driver (decoupled from engine)
│   ├── scene/
│   │   ├── campusScene.ts    # Three.js architectural campus diorama, cables & traffic overlay
│   │   └── textures.ts       # High-DPI projector-readable canvas sprites
│   ├── ui/
│   │   ├── MissionPanel.tsx      # 4-stage mission, predictions, checks & hints
│   │   ├── InspectorDrawer.tsx   # Device/Link/Packet inspector, Trace log & Metrics tab
│   │   ├── LayerStackPanel.tsx   # OSI ↔ TCP/IP layer mapping panel
│   │   ├── CurriculumModal.tsx   # Honest-scope curriculum roadmap viewer
│   │   ├── SaveLoadModal.tsx     # Browser save, JSON download/paste & share URL
│   │   └── OnboardingModal.tsx   # First-play intro modal
│   ├── App.tsx       # State wiring & animation loop
│   ├── styles.css    # Light frosted projector-ready UI styles
│   └── main.tsx      # React entry point
├── tests/
│   └── engine.test.ts        # Pure-engine tests (paths, hub vs switch, bottleneck, speed invariance, alternate solutions)
└── docs/
    ├── BUILD_PLAN.md         # Architecture, virtual model specification & curriculum roadmap
    └── PRESENTATION_SCRIPT.md # Timed 2-minute live demo script
```

---

## Modeled Wire-Byte Accounting

All metrics explicitly label **Modeled Wire Bytes** vs **Payload Bytes** and are clearly flagged as a **synthetic virtual model**:

- Ethernet overhead: `14 B` header + `4 B` FCS = `18 B` (preamble/SFD/IFG excluded)
- Minimum Ethernet frame: `64 B` (ARP frames = `28 B` message padded to `64 B` wire)
- IPv4 header: `20 B`
- ICMP header: `8 B` | UDP header: `8 B` | TCP-model header: `20 B` | TLS-model framing: `29 B`
- Separate metrics: **Link Capacity** (bps), **Interval Throughput** (trailing `1,000 ms` virtual window), and **Cumulative Session Bytes** (total since reset).

---

## Keyboard Shortcuts

- `Space` — Pause / Resume virtual clock
- `S` — Step to next discrete simulation event
- `Esc` — Return to Select tool

---

## Verification & Honest Limits

- **Unit tests (`tests/engine.test.ts`):** 8/8 passing (`vitest run`). Verified hop order, L2 MAC rewrite vs end-to-end L3 IP, TTL decrement, hub flooding vs switch MAC learning, missing/down link detection, direct cross-subnet bypass failure, 1 Mbps bottleneck `QUEUE_FULL` drops, bufferbloat detection, playback-speed invariance, alternate bypass-switch solution passing Stage 4, HTTPS teaching-model endpoint vs in-transit privacy boundary, and JSON round-trip validation.
- **Typecheck & build:** `tsc --noEmit` and `vite build` pass with 0 errors.
- **Browser QA (verified on `http://127.0.0.1:5173/`):**
  - Clean load, onboarding modal dismissal, Stage 1 fail (`ARP_UNRESOLVED`) before wiring, Ping + Trace inspection, Pause/Step clock freeze & advance, `0.25×`/`1×` toggles, Working Example load, Stage 1 pass (`52.4 ms` RTT), Stage 2 HTTPS Check showing endpoint plaintext vs opaque intermediate TLS record + OSI/TCP-IP layer mapping, Stage 3 competing `2.4 Mbps` stream + Metrics tab (`Synthetic Virtual Model`, wire vs payload counters, link bars) + pass (`0.4%` loss, `26.2 ms` RTT), Reset to clean start, Roadmap (`16` topics) & Save/Load JSON modals, and camera presets all verified with **0 JS/React/WebGL console errors**.
  - Post-polish visual check verified at `1440×900` (`0` console errors): full campus diorama and all 4 zone labels fit between side panels (`284px`/`308px`), `CAMPUS CORE` sits cleanly below the router ring, smaller device badges prevent overlap, and `Check My Network` is pinned in a sticky panel footer. Minor edge grazing remains on the far-left edge of `Ticket Desk` and far-right borders of `Ticket Server`/`Stream Laptop` (orbiting or collapsing panels reveals full margins).
- **Unverified limits / manual follow-ups:**
  - Drag-to-wire directly on WebGL canvas devices and dragging the 3D orbit camera were not exercised end-to-end by automated clicks (verified via Working Example + headless unit tests covering `connectPorts`, alternate bypass switch, and link cut/repair).
  - Running `npm test` / `npm run build` directly via npm script wrappers hit a sandbox exit-255 restriction in this environment; direct binaries (`./node_modules/.bin/tsc --noEmit`, `./node_modules/.bin/vitest run`, `./node_modules/.bin/vite build`) passed cleanly.
- **Current V1 Limits:**
  - TLS/HTTPS is a labeled conceptual teaching model (no real cryptography or handshake exchange).
  - TCP reliability/congestion control (cwnd, retransmissions) is not yet modeled; competing load uses constant-rate UDP.
  - Hubs do not model half-duplex CSMA/CD collisions; redundant L2 loops trigger a 16-hop loop guard instead of Spanning Tree (STP).
  - IPv6, DHCP, NAT, DNS, VLANs, Wi-Fi RSSI/roaming, dynamic routing protocols, and multi-player classroom sync are documented on the roadmap as **Planned**.

## Hands-on network lab

On Home choose **Explore this network** or **Free Sandbox**, then **Open Lab** in the toolbar. From **Challenge Sandbox**, start a campus challenge and choose **Open Lab**. Use **Sandbox** in the main navigation for Free Sandbox, Challenges or ARQ Studio. On smaller screens, **Tools** contains the view, playback and file controls available for the current lesson or mode. The Lab works in both Simple and Advanced view.

### First capture in Free Sandbox

1. Select Student PC A. Choose **Start capture**, select the suggested `ping 10.10.1.20` and press **Run**. PC B is already connected through a switch. Type `help` for commands.
2. Choose **Stop capture**. Enter `protocol=icmp event=tx_start` in the filter. Select a row to inspect the frame and IP header. On a phone, details follow the event list.
3. Choose **Back to network** or press Escape. The topology, playback state, terminal history and capture remain available when you reopen Lab on this network. Changing simulations resets this session. Offline file data is discarded on exit.
4. In Learn, use **Chapter** and **Lesson** beside **Example** to move between lessons. Try the task, request a hint, then check the step. In Missions, use the **Mission** and **Stage** dropdowns, expand the briefing for context and check your live network. Collapse the side panel to see more of the campus.
The terminal changes the current simulation. It never runs a shell. Save a topology before experimenting if you want to keep it.

### Restore an outage

1. From Home choose Challenges and start Multi-Subnet Outage & SLA. Choose **Open Lab**, start capture, then choose Prepare path test and Run. Leave playback running for up to 2,500 virtual ms for an unanswered ARP request. Filter by `protocol=arp`. Inspect a request and compare its target with the Core Router's `show` output.
2. Select Ops Console. Run `show` and `set gateway eth0 10.10.1.1`. Retry `ping 10.20.1.10`. Look for `event=link_down`. On Core Router run `status` and `link c-l2 up`.
3. From Ops Console run `traceroute 10.20.1.10`. Filter by `protocol=icmp event=tx_start`. Select each outgoing observation. Compare the TTL, end-to-end IPs, hop MACs and wire versus payload bytes. Traceroute reports recent observations of one echo request, including L2 arrivals. It does not implement a TTL sweep, ICMP Time Exceeded or per-router RTT.
4. Start load. Compare `link=c-l2` queue delays and drops with Metrics. Stop load. Select the Core–App cable in Inspect, increase capacity to 10 Mbps and try a 12-packet queue. Repeat the load test. **Grade Solution** measures behavior in a separate simulation. Captures and terminal history are independent of grading and XP.

### More fault isolation

* **Loop Storm & Hub Leak Audit** — inspect `event=forward_flood`, break the redundant loop and send two pings with Prepare path test. Look for ICMP at Auditor C. Replace the hub with a switch, reconnect devices, check `mac` and repeat. Grade for delivery and bystander isolation.
* **Service Resolution & ACL Defense** — check guest cabling with `status`. Connect it, request DHCP through Inspect and capture DHCP and DNS separately. Fix the missing A record and configure the firewall for the challenge's permitted service. Grade both allow and deny paths.
* **Campus Wireless & Static Route SLA** — inspect wireless reach, compare `route` on each router and check `event=no_route`. Configure forward and return routes in Inspect. Repeat the path and load tests before grading.

### Tool behavior

* Start records future synthetic events. One packet can produce many events. Stop freezes the buffer while playback continues. Clear affects only capture. The newest 1,000 events remain, newest first. A selected event stays pinned until cleared or filtered. Resetting the topology resets recording. Pause and step use the existing playback toolbar. Issuing a command while paused can generate initial events at the current virtual time. Scheduled work waits for step or resume.
* Space-separated filters are ANDed, case-insensitive. Bare words match substrings. Exact fields are `protocol`, `addr`, `src`, `dst`, `device`, `event`, `link`, `packet`, `probe`. Addresses include IP, MAC and directional device IDs when present. Event includes drop reasons. Use the engine's IDs, e.g. `device=rtr-core link=c-l2`.
* Type `help` for syntax. Use `show`, `ipconfig`, `ifconfig`, `arp`, `mac`, `route`, `status`. Echo probes use configured endpoints. Gateway edits require a host interface and an on-subnet address or `none`. Link changes require a locally attached link. Terminal retains 12 commands while mounted. Path observations age out of the simulator's 1,200-event trace independently of capture.
* **Offline file** reads a learner-selected Ethernet PCAP 2.4 or single-section PCAPNG 1 with Enhanced Packet Blocks (4 MiB, 2,000 frames). Search MAC, EtherType and available IPv4 headers. PCAP shows epoch seconds and PCAPNG shows raw interface ticks. Lengths are recorded captured/original lengths. No upload, persistence, live sniffing, replay or payload display. Leaving the file view discards results. Stop synthetic recording separately if desired.
* This is a teaching simulator with modeled TLS and TCP. Future work includes VLAN tags and access/trunk forwarding, NAT mappings, IPv6 neighbor discovery and TCP congestion windows with loss recovery. Each needs forwarding and timing tests before inclusion.

Run `npm ci`, `npm test`, `npm run typecheck` and `npm run build`. For the optional browser smoke test, install Python Playwright and its Chromium browser, run `npm run dev`, then run `python tests/lab-browser.py` in a second terminal. Set CHROMIUM_PATH to use a local Chromium executable.
