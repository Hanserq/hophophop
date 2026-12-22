# HOP HOP HOP — Two-Minute Presentation Script

> Use `1280×720` or `1440×900` full-screen browser window. Open `http://127.0.0.1:5173/`.

---

### 0:00 – 0:20 · Hook & Problem
- Start on the onboarding modal → click **Start Festival Mission →**.
- Say: *"This is HOP HOP HOP — a virtual campus network where the cables you plug in run a real discrete-event simulator. The festival opens in 20 minutes, and the Ticket Desk on `10.10.1.10` can't reach the Ticket Server on `10.20.1.10`."*
- Click **Check My Network** on Stage 1 (expect red failure card: `ARP_UNRESOLVED` / blocked at Ticket Desk). Point out that failure feedback comes from a real probe, not canned text.

### 0:20 – 0:45 · Build & Route (L1 → L3)
- Select **Wire** in the bottom bar → click **Library Switch** → click **Core Router** (cable snaps cleanly onto `eth0`). *(Backup: click **Working Example** in top bar.)*
- Click **Check My Network** → green pass! Click **Next Stage →**.
- Point to the campus zones: *"Yellow **Quad Hub** repeats everything to the bystander Kiosk at Layer 1; teal **Switches** learn MACs at Layer 2; the blue **Core Router** bridges `10.10.1.0/24` and `10.20.1.0/24` at Layer 3."*

### 0:45 – 1:15 · Slow Playback, Hop Trace & TLS Teaching Model
- Click **0.25×** speed (or **Pause** + **Step**). Click **HTTPS Check**.
- Click a `TX_START` row vs a `DELIVERED` row in the **Trace** tab.
- Say: *"Watch two key distinctions: end-to-end IP stays `10.10.1.10 → 10.20.1.10`, while Layer-2 MACs rewrite at the router. And in our clearly labeled TLS teaching model, endpoints see plaintext HTTP while intermediate hops see only an opaque record — no cipher faked, no implied interception."*
- Highlight the **OSI ↔ TCP/IP Layer Mapping** panel lighting up live.

### 1:15 – 1:45 · Bottleneck, Bufferbloat & Metrics
- Advance to **Stage 3** (2.4 Mbps Festival Livestream starts across the `1 Mbps` trunk!).
- Switch to **1×** speed and open **Metrics**. Point out:
  - Orange/busy trunk cable & crimson drop rings.
  - `"Synthetic virtual model"` badge and separate **Capacity**, **Interval Throughput**, and **Cumulative Bytes** (`wire` vs `payload`).
- Click **Check My Network** → fails congested! Click the `Core Router ↔ Eng Lab Switch` cable, upgrade **1 Mbps → 10 Mbps** (mentioning: *"Raising only queue size causes bufferbloat — our grader checks RTT too!"*). Re-check → **PASS**!

### 1:45 – 2:00 · Trunk Cut & Roadmap Wrap
- Advance to **Stage 4** (cable turns red dashed `CUT · DOWN`). Click the cut cable → **Repair Link (Up)** *(or unplug & wire through a brand-new Switch — alternate valid designs pass!)*.
- Open **Roadmap** modal briefly: *"Every topic is strictly labeled: implemented, simplified, or planned. Students build the network — and the simulator's real behavior is what they see and learn from."*
