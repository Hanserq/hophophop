import { describe, expect, it } from 'vitest';
import {
  defaultProgress,
  recordChallengeAttempt,
  recordQuizResult,
  recordSkillOutcome,
} from '../src/app/progress.ts';
import { simulateArqProtocol } from '../src/engine/arqLab.ts';
import {
  CHALLENGE_ARCHETYPES,
  generateChallenge,
  validateChallenge,
} from '../src/engine/challengeSandbox.ts';
import { ALL_LEARN_STEPS } from '../src/engine/learnCourse.ts';
import { getLessonContent } from '../src/engine/lessonContent.ts';
import { parseTopologyFromJson } from '../src/engine/serialization.ts';

describe('Engine bug fixes (dev)', () => {
  it('counts Go-Back-N retransmissions accurately without mislabeling first-time sends', () => {
    const res = simulateArqProtocol({
      protocol: 'go-back-n',
      message: 'One Two Three Four Five Six',
      windowSize: 4,
      faults: { dropFrameIndices: [1] },
    });
    // Window 1 sends F0..F3 (4 first sends). F1 drops -> retries F1..F3 (3 retries).
    // Next window sends F4, F5 for the FIRST time (2 first sends, 0 retries).
    // Total = 9, retransmissions = 3 (NOT 5!).
    expect(res.complete).toBe(true);
    expect(res.totalTransmissions).toBe(9);
    expect(res.retransmissions).toBe(3);
    const f4Events = res.events.filter((e) => e.frameIndex === 4 && (e.kind === 'SEND' || e.kind === 'RETRANSMIT'));
    const f5Events = res.events.filter((e) => e.frameIndex === 5 && (e.kind === 'SEND' || e.kind === 'RETRANSMIT'));
    expect(f4Events.length).toBe(1);
    expect(f4Events[0].kind).toBe('SEND');
    expect(f5Events.length).toBe(1);
    expect(f5Events[0].kind).toBe('SEND');
  });

  it('rejects invalid CIDR prefixLength, bad gateway, unknown port IDs, and duplicate link IDs', () => {
    const base = {
      schemaVersion: 1,
      name: 'Validation Test',
      description: 'Test',
      devices: [
        {
          id: 'pc-1',
          name: 'PC1',
          type: 'pc',
          zone: 'quad',
          position: { x: 0, y: 0, z: 0 },
          removable: true,
          description: '',
          ports: [{ id: 'eth0', name: 'eth0', label: 'eth0', kind: 'ethernet', mac: '02:00:00:00:00:01', localOffset: { x: 0, y: 0, z: 0 } }],
          interfaces: [{ portId: 'eth0', ip: '10.10.1.10', prefixLength: 24 }],
          staticRoutes: [],
        },
        {
          id: 'pc-2',
          name: 'PC2',
          type: 'pc',
          zone: 'quad',
          position: { x: 2, y: 0, z: 0 },
          removable: true,
          description: '',
          ports: [{ id: 'eth0', name: 'eth0', label: 'eth0', kind: 'ethernet', mac: '02:00:00:00:00:02', localOffset: { x: 0, y: 0, z: 0 } }],
          interfaces: [{ portId: 'eth0', ip: '10.10.1.20', prefixLength: 24 }],
        },
      ],
      links: [
        {
          id: 'l1',
          label: 'l1',
          a: { deviceId: 'pc-1', portId: 'eth0' },
          b: { deviceId: 'pc-2', portId: 'eth0' },
          bandwidthBps: 10_000_000,
          propagationDelayMs: 2,
          queueCapacityPackets: 8,
          up: true,
          cableKind: 'copper',
        },
      ],
    };

    // Sanity check valid topology
    expect(parseTopologyFromJson(JSON.stringify(base)).ok).toBe(true);

    // Invalid CIDR prefixLength
    const badPrefix = structuredClone(base);
    badPrefix.devices[0].interfaces[0].prefixLength = 33;
    expect(parseTopologyFromJson(JSON.stringify(badPrefix)).ok).toBe(false);

    // Invalid defaultGateway
    const badGw = structuredClone(base);
    (badGw.devices[0].interfaces[0] as { defaultGateway?: string }).defaultGateway = '999.0.0.1';
    expect(parseTopologyFromJson(JSON.stringify(badGw)).ok).toBe(false);

    // Unknown interface portId
    const badIfacePort = structuredClone(base);
    badIfacePort.devices[0].interfaces[0].portId = 'eth99';
    expect(parseTopologyFromJson(JSON.stringify(badIfacePort)).ok).toBe(false);

    // Unknown static route egressPortId
    const badRoutePort = structuredClone(base);
    (badRoutePort.devices[0].staticRoutes as unknown[]).push({
      id: 'r1', prefix: '10.20.1.0', prefixLength: 24, nextHopIp: '10.10.1.1', egressPortId: 'ghost0',
    });
    expect(parseTopologyFromJson(JSON.stringify(badRoutePort)).ok).toBe(false);

    // Unknown link endpoint portId
    const badLinkPort = structuredClone(base);
    badLinkPort.links[0].b.portId = 'p99';
    expect(parseTopologyFromJson(JSON.stringify(badLinkPort)).ok).toBe(false);

    // Duplicate link ID
    const dupLink = structuredClone(base);
    dupLink.links.push(structuredClone(dupLink.links[0]));
    expect(parseTopologyFromJson(JSON.stringify(dupLink)).ok).toBe(false);
  });
});

describe('Structured lesson content schema & Go-Back-N vertical slice', () => {
  it('provides rich content and valid comprehension checks for every lesson step', () => {
    for (const step of ALL_LEARN_STEPS) {
      const content = getLessonContent(step.id);
      expect(content, `content missing for ${step.id}`).toBeDefined();
      expect(content!.objectives.length).toBeGreaterThanOrEqual(1);
      expect(content!.plainEnglish.length).toBeGreaterThan(20);
      expect(content!.shortDefinition.length).toBeGreaterThan(20);
      expect(content!.learnMore.sections.length).toBeGreaterThanOrEqual(1);
      expect(content!.learnMore.workedExamples.length).toBeGreaterThanOrEqual(1);
      expect(content!.learnMore.references.length).toBeGreaterThanOrEqual(1);

      const q = content!.comprehensionCheck;
      expect(q.options.some((o) => o.correct)).toBe(true);
      expect(q.options.some((o) => !o.correct)).toBe(true);
    }
  });

  it('ships complete Go-Back-N vertical slice with 3-way comparison, diagram, and worked loss scenarios', () => {
    const gbn = getLessonContent('l-2-3');
    expect(gbn).toBeDefined();
    expect(gbn!.diagramKind).toBe('gbn-window');
    expect(gbn!.comparison?.thirdLabel).toContain('Selective Repeat');
    expect(gbn!.learnMore.workedExamples.length).toBeGreaterThanOrEqual(2);
    expect(gbn!.learnMore.misconceptions.length).toBeGreaterThanOrEqual(3);
    expect(gbn!.learnMore.protocolSteps?.length).toBeGreaterThanOrEqual(5);
  });
});

describe('Challenge Sandbox seeded generator & validator', () => {
  it('validates solvability and JSON integrity for all 5 archetypes across 3 seeds each', () => {
    const seeds = [11, 42, 99];
    for (const arch of CHALLENGE_ARCHETYPES) {
      for (const seed of seeds) {
        const ch = generateChallenge(arch.id, seed);
        const validation = validateChallenge(ch);
        expect(validation.ok, `${arch.id}#${seed}: ${validation.errors.join('; ')}`).toBe(true);
      }
    }
  });

  it('accepts alternate legitimate solutions (e.g., 100 Mbps fiber vs 10 Mbps) in multi-subnet-outage', () => {
    const ch = generateChallenge('multi-subnet-outage', 42);
    const alt = ch.createReferenceSolution();
    const trunk = alt.links.find((l) => l.id === 'c-l2')!;
    trunk.bandwidthBps = 100_000_000;
    trunk.queueCapacityPackets = 24;
    expect(ch.evaluate(alt).passed).toBe(true);
  });
});

describe('Mastery, quiz, review queue, and challenge tracking', () => {
  it('separates skill mastery from XP and updates review queue on missed checks', () => {
    let p = defaultProgress();
    p = recordQuizResult(p, 'q-2-3', 'arq-recovery', false, 'l-2-3');
    expect(p.reviewQueue).toContain('l-2-3');
    expect(p.masteryBySkill['arq-recovery']?.checksFailed).toBe(1);
    expect(p.xp).toBe(0);

    p = recordQuizResult(p, 'q-2-3', 'arq-recovery', true, 'l-2-3');
    expect(p.reviewQueue).not.toContain('l-2-3');
    expect(p.masteryBySkill['arq-recovery']?.checksPassed).toBe(1);
    expect((p.masteryBySkill['arq-recovery']?.score ?? 0)).toBeGreaterThan(0);

    p = recordSkillOutcome(p, 'arq-recovery', true, 'l-2-4');
    expect((p.masteryBySkill['arq-recovery']?.score ?? 0)).toBeGreaterThan(50);

    p = recordChallengeAttempt(p, 'multi-subnet-outage', 42, true, 120, 1);
    expect(p.challengeHistory['multi-subnet-outage']?.solved).toBe(true);
    expect(p.challengeHistory['multi-subnet-outage']?.bestTimeSec).toBe(120);
  });
});
