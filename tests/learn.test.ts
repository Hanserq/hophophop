import { describe, expect, it } from 'vitest';
import {
  ALL_LEARN_STEPS,
  LEARN_CHAPTERS,
  LearnEvidence,
} from '../src/engine/learnCourse.ts';
import { evaluateStage } from '../src/engine/mission.ts';
import { CAMPAIGN_MISSIONS } from '../src/engine/presets.ts';

const EMPTY_EVIDENCE: LearnEvidence = {
  sentCount: 0,
  completedArqDays: {},
  hasInspectedTrace: false,
  hasRequestedDhcp: false,
  hasRunDnsLookup: false,
  hasSentHttps: false,
  hasTestedPortProbe: false,
};

const ALL_DONE_EVIDENCE: LearnEvidence = {
  ...EMPTY_EVIDENCE,
  hasSentHttps: true,
  hasInspectedTrace: true,
  completedArqDays: { 'day-1': true, 'day-2': true, 'day-3': true, 'day-4': true },
};

describe('Learn Mode 10-chapter course & 8-mission campaign', () => {
  it('orders 10 chapters chronologically and hides IP labels until Chapter 4', () => {
    expect(LEARN_CHAPTERS.map((c) => c.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ALL_LEARN_STEPS.length).toBeGreaterThanOrEqual(22);

    for (const ch of LEARN_CHAPTERS.filter((c) => c.number <= 3)) {
      for (const s of ch.steps) {
        expect(s.ui.showIpLabels).toBe(false);
        expect(s.ui.showZoneSubnets).toBe(false);
      }
    }
    for (const ch of LEARN_CHAPTERS.filter((c) => c.number >= 4)) {
      for (const s of ch.steps) {
        expect(s.ui.showIpLabels).toBe(true);
      }
    }
  });

  it('starts Lesson 1.1 with just 2 PCs, zero cables, and minimal tools', () => {
    const first = LEARN_CHAPTERS[0].steps[0];
    const topo = first.createStartTopology();
    expect(topo.devices.length).toBe(2);
    expect(topo.links.length).toBe(0);
    expect(first.ui.showRightPanel).toBe('none');
    expect(first.ui.allowedTools).toEqual(['select', 'wire']);
  });

  it('fails every playable Learn lesson on start topology and passes on example topology', () => {
    for (const step of ALL_LEARN_STEPS) {
      if (step.status === 'coming-soon') continue;
      if (step.arqDayIds) {
        expect(step.verify(step.createStartTopology(), EMPTY_EVIDENCE).passed).toBe(false);
        expect(step.verify(step.createExampleTopology(), ALL_DONE_EVIDENCE).passed).toBe(true);
        continue;
      }
      const startRes = step.verify(step.createStartTopology(), EMPTY_EVIDENCE);
      const exRes = step.verify(step.createExampleTopology(), ALL_DONE_EVIDENCE);
      expect(startRes.passed, `${step.id} should FAIL on start`).toBe(false);
      expect(exRes.passed, `${step.id} should PASS on example`).toBe(true);
    }
  });

  it('registers all 8 campaign missions and passes/fails Missions 5–8 cleanly', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(8);
    const newIds = ['library-mesh', 'dorm-outage', 'lecture-wifi', 'campus-lockdown'];
    const baseEv = { hasInspectedTrace: true, hasSentHttps: true, stage4FaultApplied: true };
    for (const id of newIds) {
      const m = CAMPAIGN_MISSIONS.find((x) => x.id === id);
      expect(m, `mission ${id} exists`).toBeTruthy();
      for (const stage of m!.stages) {
        const failCheck = evaluateStage(stage.id, m!.createStartTopology(), baseEv);
        const passCheck = evaluateStage(stage.id, m!.createExampleTopology(), baseEv);
        expect(failCheck.passed, `${id}:${stage.id} start should FAIL`).toBe(false);
        expect(passCheck.passed, `${id}:${stage.id} example should PASS`).toBe(true);
      }
    }
  });
});
