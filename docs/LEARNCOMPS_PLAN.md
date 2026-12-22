# LearnComps / HOP HOP HOP — Architecture & Implementation Plan (`dev`)

> Branch: `dev` (branched cleanly from `main` at `99cd2c7`). `main` and its deployment remain untouched.

## 1. Current-State Audit

| Area | Current State | Key Gap |
| --- | --- | --- |
| **Entry & Navigation** | Opens `LevelGateModal` directly over 3D Mission Mode. Top bar exposes `Learn`, `Mission`, `Sandbox`, `ARQ Studio` as peer tabs. | Feels like disconnected demos. No unified Home Hub, no single Next Action / Resume flow, unclear distinction between modes. |
| **Curriculum** | Split across 3 unaligned files: `chapters.ts` (6 ch / 18 items), `learnCourse.ts` (10 ch / 20 steps), `curriculum.ts` (19 topics). | Lessons contain 1-line concept/analogy/task only. No worked examples, diagrams, misconceptions, RFC references, or comprehension checks. |
| **Simulation & ARQ** | Pure TS discrete-event simulator (`src/engine/simulator.ts`) + ARQ Lab (`src/engine/arqLab.ts`). 29/29 Vitest tests pass. | **Bug 1:** GBN `retransmissions` uses `firstRound` flag, mislabeling first-time sends in later rounds as retries. **Bug 2:** `serialization.ts` does not validate interface CIDR `prefixLength`, `defaultGateway`, or referenced port IDs on interfaces, static routes, and links. |
| **Sandbox** | Single unrestricted `createSandboxTopology()` mode. | No hard, seeded, behavior-graded **Challenge Sandbox** for mastery. |
| **Progression** | `src/app/progress.ts` stores flat XP, `awardedKeys`, `completedLearnSteps`, `stageHistory`. | XP is conflated with understanding. No skill map, no resume pointer, no quiz mastery, no spaced review queue, no challenge attempt tracking. |

## 2. Learning Product Research & Original Design Solutions

- **Boot.dev:** Structured prerequisite path, single Resume / Next Lesson action, short bite-sized steps with instant automated checks, RPG-style motivation.
  - *Failure mode avoided:* Over-indexing on XP/streaks without verifying deep comprehension.
  - *LearnComps solution:* Separate XP (activity) from Skill Mastery (comprehension checks + behavioral verification + Challenge Sandbox solves).
- **CodeCrafters (Build Your Own Redis):** Incremental stages building toward a real system, spec-driven reading, fast deterministic test feedback, optional post-attempt solutions.
  - *Failure mode avoided:* Abrupt walls when learners miss prerequisite mental models.
  - *LearnComps solution:* Progressive disclosure via `LearnMoreDrawer` (worked examples, protocol steps, SVG diagrams, RFCs) + 3-tier hints in Challenge Sandbox.
- **Evidence-Based Learning Principles Applied:**
  1. **Worked Examples** — step-by-step numerical & trace examples (e.g., GBN vs SR loss recovery) before independent practice.
  2. **Predict → Vary One Variable → Observe → Explain** — embedded experiment prompts in Learn Mode.
  3. **Active Recall & Immediate Explanatory Feedback** — comprehension checks with per-option feedback explaining *why* right/wrong.
  4. **Spaced Review** — failed quizzes/stages surface in a gentle Review Weak Concepts strip on Home Hub (no nagging notifications).
  5. **Transfer** — Challenge Sandbox tests combined concepts across unfamiliar seeded topologies using behavioral grading.

## 3. Design System & Information Architecture

- **Aesthetic:** Crisp Light Architectural Lab — clean `#f8fafc`/`#ffffff` elevated surfaces, `#0f172a` high-contrast ink, `#2563eb` cobalt primary, `#059669` emerald pass, `#d97706` amber warning, `#dc2626` crimson fault, `#4f46e5` indigo TLS/theory accent. Mono (`JetBrains Mono`) for IPs, CIDRs, sequence numbers, and virtual clock.
- **Motion:** Subtle 140–220 ms CSS transitions (`transform`, `opacity`), fully disabled under `prefers-reduced-motion: reduce`.
- **Route Map (`AppPage`):**
  - `home` — Unified **LearnComps Hub**: Hero Next Action + Resume, Curriculum Path (10 chapters, prerequisite & scope badges), Skill Mastery bars, Review Queue, Mode Cards (Learn, Missions, ARQ Studio, Free Sandbox, Challenge Sandbox).
  - `campus` (modes: `learn`, `mission`, `sandbox`, `challenge`) — Live 3D Campus Simulator with adaptive overlays and non-blocking `LearnMoreDrawer`.
  - `arq` — Full-page ARQ & Data-Link Ladder Studio (upgraded with Go-Back-N / SR theory & live metric comparison).
  - `challenges` — **Challenge Sandbox** hub listing 5 seeded, validated hard scenarios, difficulty ratings, attempts, hints, and launch controls.

## 4. Engine Bug Fixes & Technical Plan

1. **Fix `src/engine/arqLab.ts` (GBN counter):** Replace `firstRound` boolean with `sentOnce = new Set<number>()`. Mark a transmission as `RETRANSMIT` iff `sentOnce.has(i)`.
2. **Fix `src/engine/serialization.ts` (strict validation):** Validate interface `prefixLength` (integer `0..32`), `defaultGateway` (if set, valid IPv4), `iface.portId` ∈ `dev.ports`, `route.egressPortId` ∈ `dev.ports`, `link.a.portId` / `link.b.portId` ∈ referenced device's `ports`, and reject duplicate `link.id`.
3. **Add `src/engine/lessonContent.ts`:** Reusable structured lesson content schema covering all 10 chapters, with deep vertical slice on **Chapter 2 (ARQ: Simplest, Stop-and-Wait, Go-Back-N, Selective Repeat)**.
4. **Add `src/engine/challengeSandbox.ts`:** Seeded deterministic PRNG (`mulberry32`) + 5 hard multi-step challenge generators + automatic `validateChallenge()` solvability check + behavioral grading (multiple valid solutions pass).
5. **Upgrade `src/app/progress.ts`:** Backward-compatible v1 → v2 migration adding `lastActive`, `masteryBySkill`, `quizResults`, `reviewQueue`, `challengeHistory`, `seenTheoryIds`.
6. **Build UI:** `HomeHub.tsx`, `LearnMoreDrawer.tsx`, `CompletionSummary.tsx`, `ChallengeSandboxPage.tsx`, upgraded `LearnPanel.tsx` and `App.tsx`, responsive/accessible CSS.
7. **Verification:** Unit + learner-journey + challenge-generator + validation tests via Vitest, `tsc --noEmit`, `vite build`, and live browser inspection across desktop and mobile viewports.

## 5. Honest Scope Boundaries

| Status | Meaning |
| --- | --- |
| **Implemented** | Real deterministic engine behavior verified by automated tests (links, hubs, switches, MAC learning, ARP, IPv4/CIDR, ICMP, static routing, UDP stream, drop-tail queues, DHCP DORA, DNS A-records, Firewall ACLs, ARQ Lab). |
| **Simplified** | Conceptual teaching model with explicit boundaries (Ethernet wire-byte accounting without preamble/IFG, HTTPS/TLS endpoint-vs-transit privacy without real ciphers, Wi-Fi distance-to-rate ring without RF physics). |
| **Planned** | Accurately explained in curriculum & `LearnMoreDrawer` without claiming live simulation (VLAN 802.1Q / STP, IPv6 / NDP, TCP 3-way handshake / cwnd, NAT/PAT, OSPF/BGP dual-ISP failover). |

## 6. Key Acceptance Criteria

- [ ] All work committed on `dev`; `main` untouched.
- [ ] `arqLab.ts` GBN retransmission counter verified on multi-window retry case.
- [ ] `serialization.ts` rejects bad CIDR prefixes, bad gateways, unknown ports, and duplicate link IDs.
- [ ] Home Hub displays single clear Next Action / Resume, all 5 modes, curriculum path, skill mastery, and review queue.
- [ ] Every playable lesson opens progressive-disclosure `LearnMoreDrawer` with theory, worked examples, misconceptions, RFC references, and comprehension check.
- [ ] Chapter 2 (ARQ) ships full deep vertical slice with interactive GBN vs SR comparison diagrams.
- [ ] Challenge Sandbox generates 5 seeded, validated, hard scenarios that fail on start, pass on reference solution, and pass on alternate valid fixes.
- [ ] Progress migrates safely and resumes exact lesson/mode across reload.
- [ ] `tsc --noEmit`, `vitest run`, and `vite build` pass with 0 errors.
