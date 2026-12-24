import { SandboxMenu } from './ui/SandboxMenu.tsx';
import { ToolbarPicker } from './ui/ToolbarPicker.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cable,
  FolderKanban,
  Lock,
  MousePointer2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  StepForward,
  X,
} from 'lucide-react';
import { PlaybackController, PlaybackSpeed } from './app/playback.ts';
import {
  defaultProgress,
  getLevelInfo,
  grantXp,
  loadProgress,
  PlayerProgress,
  recordChallengeAttempt,
  recordQuizResult,
  recordSkillOutcome,
  saveProgress,
} from './app/progress.ts';
import {
  CHALLENGE_ARCHETYPES,
  ChallengeArchetypeId,
  ChallengeGradeResult,
  ChallengeInstance,
  generateChallenge,
} from './engine/challengeSandbox.ts';
import { formatMs } from './engine/ip.ts';
import {
  getStartingLessonForLevel,
  LEARN_CHAPTERS,
  LearnCheckResult,
  LearnEvidence,
  StartingLevel,
} from './engine/learnCourse.ts';
import { getLessonContent, SKILL_CATALOG } from './engine/lessonContent.ts';
import {
  DNS_DHCP_TARGET,
  evaluateStage,
  FESTIVAL_STREAM_CONFIG,
  MISSION_TARGET,
  MissionEvidence,
  StageCheckResult,
} from './engine/mission.ts';
import {
  AclRule,
  ActiveTransit,
  DeviceType,
  EngineSnapshot,
  Topology,
  TraceEvent,
  WIRE_CONSTANTS,
} from './engine/model.ts';
import {
  CAMPAIGN_MISSIONS,
  createMissionTopology,
  createSandboxTopology,
  createWorkingExampleTopology,
  MissionId,
} from './engine/presets.ts';
import { decodeTopologyFromHash } from './engine/serialization.ts';
import { NetworkSimulator } from './engine/simulator.ts';
import { CameraPreset, CampusScene, SelectionState, ToolMode } from './scene/campusScene.ts';
import { ArqStudioPage } from './ui/ArqStudioPage.tsx';
import { ChallengeActivePanel, ChallengeSandboxHub } from './ui/ChallengeSandboxPage.tsx';
import { CompletionSummary } from './ui/CompletionSummary.tsx';
import { CurriculumModal } from './ui/CurriculumModal.tsx';
import { HomeHub } from './ui/HomeHub.tsx';
import { Lab } from './ui/Lab.tsx';
import { InspectorDrawer, InspectorTab, PacketInspector } from './ui/InspectorDrawer.tsx';
import { LearnMoreDrawer } from './ui/LearnMoreDrawer.tsx';
import { LearnPanel } from './ui/LearnPanel.tsx';
import { LevelGateModal } from './ui/LevelGateModal.tsx';
import { MissionBanner } from './ui/MissionBanner.tsx';
import { MissionPanel } from './ui/MissionPanel.tsx';
import { OnboardingModal } from './ui/OnboardingModal.tsx';
import { ProfilePopover } from './ui/ProfilePopover.tsx';
import { SaveLoadModal } from './ui/SaveLoadModal.tsx';
import { SimplePanel } from './ui/SimplePanel.tsx';

type AppMode = 'learn' | 'mission' | 'sandbox' | 'challenge';
type ViewMode = 'simple' | 'advanced';
type AppPage = 'home' | 'campus' | 'arq' | 'challenges';

const CAMERA_PRESET_LABELS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'quad', label: 'Quad' },
  { id: 'library', label: 'Library' },
  { id: 'core', label: 'Core' },
  { id: 'englab', label: 'Eng Lab' },
  { id: 'dorms', label: 'Dorms' },
  { id: 'datacenter', label: 'Data Yard' },
];

function getInitialTopology(): { topo: Topology; fromHash: boolean } {
  const fromHash = decodeTopologyFromHash(window.location.hash);
  if (fromHash) return { topo: fromHash, fromHash: true };
  return { topo: createMissionTopology('festival-rescue'), fromHash: false };
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<NetworkSimulator | null>(null);
  const playbackRef = useRef<PlaybackController | null>(null);
  const sceneRef = useRef<CampusScene | null>(null);

  if (!simRef.current) {
    const init = getInitialTopology();
    simRef.current = new NetworkSimulator(init.topo);
    playbackRef.current = new PlaybackController(simRef.current);
  }

  const [snapshot, setSnapshot] = useState<EngineSnapshot>(() => simRef.current!.getSnapshot(260));
  const [mode, setMode] = useState<AppMode>(() => (window.location.hash.startsWith('#topo=') ? 'sandbox' : 'learn'));
  const [page, setPage] = useState<AppPage>(() => (window.location.hash.startsWith('#topo=') ? 'campus' : 'home'));
  const [viewMode, setViewMode] = useState<ViewMode>('simple');
  const viewModeRef = useRef<ViewMode>('simple');
  viewModeRef.current = viewMode;

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [toolsOpen, setToolsOpen] = useState(false);
  useEffect(() => {
    if (!toolsOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.workspace-tools')) setToolsOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [toolsOpen]);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const labDialog = useRef<HTMLDialogElement>(null);
  const [labOpen,setLabOpen] = useState(false);
  const openLab = () => {
    labDialog.current?.showModal();
    setLabOpen(true);
  };
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('inspect');

  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [selectedTrace, setSelectedTrace] = useState<TraceEvent | null>(null);

  const [activeMissionId, setActiveMissionId] = useState<MissionId>('festival-rescue');
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [passedStages, setPassedStages] = useState<Record<string, boolean>>({});
  const [lastCheck, setLastCheck] = useState<StageCheckResult | null>(null);
  const [evidence, setEvidence] = useState<MissionEvidence>({
    hasInspectedTrace: false,
    hasSentHttps: false,
    stage4FaultApplied: false,
  });

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showLevelGate, setShowLevelGate] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(false);
  const [showSaveLoad, setShowSaveLoad] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showLearnMore, setShowLearnMore] = useState(false);
  const [showCompletion, setShowCompletion] = useState(false);
  const [bannerMinimized, setBannerMinimized] = useState(true);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [learnChapterIdx, setLearnChapterIdx] = useState(0);
  const [learnStepIdx, setLearnStepIdx] = useState(0);
  const [learnCheck, setLearnCheck] = useState<LearnCheckResult | null>(null);
  const [learnSentCount, setLearnSentCount] = useState(0);
  // Challenge Sandbox state
  const [activeChallenge, setActiveChallenge] = useState<ChallengeInstance | null>(null);
  const [challengeGrade, setChallengeGrade] = useState<ChallengeGradeResult | null>(null);
  const [challengeHints, setChallengeHints] = useState(0);
  const [challengeArqChoice, setChallengeArqChoice] = useState<string | undefined>(undefined);
  const challengeStartMsRef = useRef<number>(Date.now());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const activeLearnChapter = LEARN_CHAPTERS[Math.min(learnChapterIdx, LEARN_CHAPTERS.length - 1)];
  const activeLearnStep = activeLearnChapter.steps[Math.min(learnStepIdx, activeLearnChapter.steps.length - 1)];
  const activeLearnRich = getLessonContent(activeLearnStep.id);
  const learnUi = mode === 'learn' ? activeLearnStep.ui : null;

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const awardXp = useCallback((key: string, amount: number, label: string) => {
    setProgress((prev) => {
      const { next, granted } = grantXp(prev, key, amount, label);
      if (granted) {
        setToast(`+${amount} XP — ${label}`);
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 3200);
      }
      return next;
    });
  }, []);

  const activeMission = CAMPAIGN_MISSIONS.find((m) => m.id === activeMissionId) ?? CAMPAIGN_MISSIONS[0];

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const syncSnapshot = useCallback(() => {
    if (!simRef.current) return;
    setSnapshot(simRef.current.getSnapshot(260));
  }, []);

  const selectDevice = useCallback((deviceId: string) => {
    setSelection({ kind: 'device', id: deviceId });
    setInspectorTab('inspect');
    setRightOpen(true);
  }, []);

  const selectLink = useCallback((linkId: string) => {
    setSelection({ kind: 'link', id: linkId });
    setInspectorTab('inspect');
    setRightOpen(true);
  }, []);

  const selectPacket = useCallback((transit: ActiveTransit) => {
    const sim = simRef.current;
    if (!sim) return;
    const match = [...sim.getFullTrace()]
      .reverse()
      .find((ev) => ev.packetId === transit.packetId && ev.linkId === transit.linkId);
    setSelection({ kind: 'packet', id: transit.packetId, eventId: transit.eventId });
    if (match) {
      setSelectedTrace(match);
    }
    setEvidence((prev) => ({ ...prev, hasInspectedTrace: true }));
    setInspectorTab('inspect');
    setRightOpen(true);
  }, []);

  const handleSelectTrace = useCallback((ev: TraceEvent) => {
    setSelectedTrace(ev);
    setSelection({ kind: 'packet', id: ev.packetId, eventId: ev.id });
    setEvidence((prev) => ({ ...prev, hasInspectedTrace: true }));
    setInspectorTab('inspect');
    setRightOpen(true);
  }, []);

  const handleWireComplete = useCallback(
    (deviceAId: string, deviceBId: string) => {
      const sim = simRef.current!;
      const res = sim.connectPorts({
        deviceAId,
        deviceBId,
        bandwidthBps: 100_000_000,
        queueCapacityPackets: 12,
      });
      if (!res.ok || !res.link) {
        notify(res.error ?? 'Could not connect cable.');
        return;
      }
      const aDev = sim.getDevice(res.link.a.deviceId);
      const bDev = sim.getDevice(res.link.b.deviceId);
      const uncfgRouterPort =
        (aDev?.type === 'router' && !aDev.interfaces.some((i) => i.portId === res.link!.a.portId)) ||
        (bDev?.type === 'router' && !bDev.interfaces.some((i) => i.portId === res.link!.b.portId));
      notify(
        uncfgRouterPort
          ? `Connected ${res.link.label}. Assign an IPv4 subnet on the router port in Advanced View to route through it.`
          : `Connected ${res.link.label} — click two more devices or press W/Esc to exit Wire Mode.`,
      );
      // Sticky Wire Mode: keep toolMode === 'wire' so users can wire multiple pairs continuously!
      awardXp(`first-wire-${res.link.a.deviceId}-${res.link.b.deviceId}`.slice(0, 32), 10, `Wired ${res.link.a.deviceId} ↔ ${res.link.b.deviceId}`);
      setSelection({ kind: 'link', id: res.link.id });
      syncSnapshot();
    },
    [awardXp, notify, syncSnapshot],
  );

  const handlePlaceDevice = useCallback(
    (type: DeviceType, position: { x: number; y: number; z: number }) => {
      const sim = simRef.current!;
      const count = sim.getTopology().devices.filter((d) => d.type === type).length + 1;
      const onLeft = position.x < 0;
      const needsIp = type === 'pc' || type === 'server' || type === 'dns' || type === 'dhcp';
      const defaultIp = needsIp
        ? onLeft
          ? `10.10.1.${40 + count}`
          : `10.20.1.${40 + count}`
        : undefined;
      const defaultGw = needsIp ? (onLeft ? '10.10.1.1' : '10.20.1.1') : undefined;
      const labelMap: Record<DeviceType, string> = {
        pc: `PC-${count}`,
        server: `Server-${count}`,
        hub: `Hub-${count}`,
        switch: `Switch-${count}`,
        router: `Router-${count}`,
        ap: `Wi-Fi AP-${count}`,
        firewall: `Firewall-${count}`,
        dns: `DNS-${count}`,
        dhcp: `DHCP-${count}`,
      };
      const node = sim.addDevice({
        name: labelMap[type],
        type,
        position,
        ip: defaultIp,
        prefixLength: defaultIp ? 24 : undefined,
        defaultGateway: defaultGw,
        wifiRadius: type === 'ap' ? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS : undefined,
        dnsRecords: type === 'dns' ? [] : undefined,
        dhcpPool:
          type === 'dhcp'
            ? {
                startIp: onLeft ? '10.10.1.150' : '10.20.1.150',
                endIp: onLeft ? '10.10.1.199' : '10.20.1.199',
                prefixLength: 24,
                gateway: onLeft ? '10.10.1.1' : '10.20.1.1',
                dnsIp: '10.20.1.53',
              }
            : undefined,
        aclRules: type === 'firewall' ? [] : undefined,
      });
      notify(`Placed ${node.name}. Drag to move or press W to wire!`);
      setToolMode('select');
      setSelection({ kind: 'device', id: node.id });
      syncSnapshot();
    },
    [notify, syncSnapshot],
  );

  const handleMoveDevice = useCallback(
    (deviceId: string, position: { x: number; y: number; z: number }) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.moveDevice(deviceId, position);
      syncSnapshot();
    },
    [syncSnapshot],
  );

  // Mount Three.js CampusScene once
  useEffect(() => {
    if (!mountRef.current) return;
    const scene = new CampusScene(mountRef.current, {
      onSelectDevice: selectDevice,
      onSelectLink: selectLink,
      onSelectPacket: selectPacket,
      onWireComplete: handleWireComplete,
      onPlaceDevice: handlePlaceDevice,
      onMoveDevice: handleMoveDevice,
      onExpandCampus: ({ width, depth }) => notify(`Expanded campus field to ${width} × ${depth}!`),
      onClearSelection: () => setSelection(null),
    });
    scene.setSimpleMode(viewModeRef.current === 'simple');
    sceneRef.current = scene;

    let rafId = 0;
    let lastTime = performance.now();
    let uiAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const playback = playbackRef.current!;
      const sim = simRef.current!;
      playback.tick(dt);
      const snap = sim.getSnapshot(260);
      scene.render(snap, playback.getSpeed(), playback.isPaused(), dt, viewModeRef.current === 'simple');

      uiAccum += dt;
      if (uiAccum >= 0.1) {
        uiAccum = 0;
        setSnapshot(snap);
      }
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [handleMoveDevice, handlePlaceDevice, handleWireComplete, selectDevice, selectLink, selectPacket]);

  useEffect(() => {
    sceneRef.current?.setToolMode(toolMode);
  }, [toolMode]);

  useEffect(() => {
    sceneRef.current?.setSelection(selection);
  }, [selection]);

  useEffect(() => {
    sceneRef.current?.setSimpleMode(viewMode === 'simple');
  }, [viewMode]);

  useEffect(() => {
    if (mode === 'learn' && activeLearnStep) {
      sceneRef.current?.setLearnPrivacy({
        hideIpLabels: !activeLearnStep.ui.showIpLabels,
        hideZoneSubnets: !activeLearnStep.ui.showZoneSubnets,
      });
    } else {
      sceneRef.current?.setLearnPrivacy({ hideIpLabels: false, hideZoneSubnets: false });
    }
  }, [mode, activeLearnStep]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (labDialog.current?.open) return;
      if (
        ((ev.target instanceof HTMLButtonElement || ev.target instanceof HTMLElement && ev.target.tagName === "SUMMARY") && ev.code === "Space") ||
        ev.target instanceof HTMLInputElement ||
        ev.target instanceof HTMLTextAreaElement ||
        ev.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const key = ev.key.toLowerCase();
      if (ev.code === 'Space') {
        ev.preventDefault();
        const next = playbackRef.current!.togglePause();
        setPaused(next);
      } else if (key === 's') {
        playbackRef.current!.stepNextEvent();
        setPaused(true);
        syncSnapshot();
      } else if (key === 'w') {
        setToolMode((prev) => {
          const next = prev === 'wire' ? 'select' : 'wire';
          if (next === 'select') notify('Exited Wire Mode.');
          return next;
        });
      } else if (key === 'v' || ev.key === 'Escape') {
        setToolMode('select');
      } else if (key === 'a') {
        setRightOpen(true);
        setViewMode((prev) => {
          const next = prev === 'simple' ? 'advanced' : 'simple';
          notify(next === 'simple' ? 'Switched to Simple View.' : 'Switched to Advanced View.');
          return next;
        });
      } else if (ev.key === '+' || ev.key === '=') {
        sceneRef.current?.zoomBy(0.8);
      } else if (ev.key === '-' || ev.key === '_') {
        sceneRef.current?.zoomBy(1.25);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notify, syncSnapshot]);

  // --- Controls ---
  const handleTogglePause = () => {
    const next = playbackRef.current!.togglePause();
    setPaused(next);
  };

  const handleSpeed = (s: PlaybackSpeed) => {
    playbackRef.current!.setSpeed(s);
    setSpeed(s);
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.setPaused(false);
      setPaused(false);
    }
  };

  const handleStep = () => {
    const ev = playbackRef.current!.stepNextEvent();
    setPaused(true);
    if (ev) {
      setSelectedTrace(ev);
      setSelection({ kind: 'packet', id: ev.packetId, eventId: ev.id });
      setEvidence((prev) => ({ ...prev, hasInspectedTrace: true }));
    }
    syncSnapshot();
  };

  const loadTopology = useCallback(
    (topo: Topology, targetMode: AppMode, notice: string, opts?: { keepPassed?: boolean; missionId?: MissionId }) => {
      simRef.current!.reset(topo);
      playbackRef.current!.setPaused(false);
      setPaused(false);
      setMode(targetMode);
      setLeftOpen(true);
      setRightOpen(false);
      setBannerMinimized(true);
      if (opts?.missionId) setActiveMissionId(opts.missionId);
      setSelection(null);
      setSelectedTrace(null);
      setLastCheck(null);
      if (!opts?.keepPassed) {
        setPassedStages({});
      }
      setCurrentStageIdx(0);
      setEvidence({ hasInspectedTrace: false, hasSentHttps: false, stage4FaultApplied: false });
      setToolMode('select');
      setTimeout(() => sceneRef.current?.focusOnDevices(topo.devices), 40);
      syncSnapshot();
      notify(notice);
    },
    [notify, syncSnapshot],
  );

  const handleSelectMission = useCallback(
    (id: MissionId) => {
      const mission = CAMPAIGN_MISSIONS.find((m) => m.id === id) ?? CAMPAIGN_MISSIONS[0];
      setShowCompletion(false);
      setShowLearnMore(false);
      setPage('campus');
      setProgress((prev) => ({
        ...prev,
        lastActive: { page: 'campus', mode: 'mission', missionId: id, updatedAt: Date.now() },
      }));
      loadTopology(mission.createStartTopology(), 'mission', `Loaded "${mission.title}".`, {
        keepPassed: true,
        missionId: mission.id,
      });
    },
    [loadTopology],
  );

  const handleLaunchChallenge = useCallback(
    (id: ChallengeArchetypeId, seed: number) => {
      const ch = generateChallenge(id, seed);
      setActiveChallenge(ch);
      setChallengeGrade(null);
      setChallengeHints(0);
      setChallengeArqChoice(undefined);
      setShowCompletion(false);
      setShowLearnMore(false);
      challengeStartMsRef.current = Date.now();
      setProgress((prev) => ({
        ...prev,
        lastActive: { page: 'campus', mode: 'challenge', challengeId: id, challengeSeed: seed, updatedAt: Date.now() },
      }));
      if (ch.kind === 'campus') {
        const topo = ch.createStartTopology();
        setPage('campus');
        simRef.current!.reset(topo);
        playbackRef.current!.setPaused(false);
        setPaused(false);
        setMode('challenge');
        setSelection(null);
        setSelectedTrace(null);
        setViewMode('advanced');
        setRightOpen(!window.matchMedia('(max-width: 900px)').matches);
        setTimeout(() => sceneRef.current?.focusOnDevices(topo.devices), 40);
        syncSnapshot();
      } else {
        setMode('challenge');
        setPage('arq');
      }
      notify(`Challenge started: ${ch.title}`);
    },
    [notify, syncSnapshot],
  );

  const handleCheckChallenge = () => {
    if (!activeChallenge) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - challengeStartMsRef.current) / 1000));
    const grade = activeChallenge.evaluate(simRef.current!.getTopology(), {
      arqChoiceId: challengeArqChoice,
    });
    setChallengeGrade(grade);
    setProgress((prev) => {
      let next = recordChallengeAttempt(prev, activeChallenge.id, activeChallenge.seed, grade.passed, elapsedSec, challengeHints);
      for (const sk of activeChallenge.skills) {
        next = recordSkillOutcome(next, sk, grade.passed);
      }
      return next;
    });
    if (grade.passed) {
      awardXp(`challenge-${activeChallenge.id}`, 250, `Solved Challenge: ${activeChallenge.title}`);
      notify(`Challenge solved! ${grade.headline}`);
    } else {
      notify(grade.headline);
    }
  };

  const loadLearnStep = useCallback(
    (chIdx: number, stIdx: number, useExample = false) => {
      const ch = LEARN_CHAPTERS[Math.min(chIdx, LEARN_CHAPTERS.length - 1)];
      const st = ch.steps[Math.min(stIdx, ch.steps.length - 1)];
      setLearnChapterIdx(chIdx);
      setLearnStepIdx(stIdx);
      setLearnCheck(null);
      setShowCompletion(false);
      setLearnSentCount(0);
      setPage('campus');
      const topo = useExample ? st.createExampleTopology() : st.createStartTopology();
      simRef.current!.reset(topo);
      playbackRef.current!.setPaused(false);
      setPaused(false);
      setMode('learn');
      setSelection(null);
      setSelectedTrace(null);
      setToolMode('select');
      setLeftOpen(true);
      setRightOpen(st.ui.showRightPanel !== 'none' && !window.matchMedia('(max-width: 900px)').matches);
      setViewMode(st.ui.showRightPanel === 'advanced' ? 'advanced' : 'simple');
      setProgress((prev) => ({
        ...prev,
        lastActive: { page: 'campus', mode: 'learn', chapterIdx: chIdx, stepIdx: stIdx, updatedAt: Date.now() },
      }));
      // Auto-focus camera straight onto the active lesson's devices (user stays free to move after!)
      setTimeout(() => sceneRef.current?.focusOnDevices(topo.devices), 40);
      syncSnapshot();
      notify(`Lesson ${st.stepLabel}: ${st.title}`);
    },
    [notify, syncSnapshot],
  );

  const handleResume = useCallback(() => {
    const la = progress.lastActive;
    if (!la || la.page === 'home') {
      loadLearnStep(learnChapterIdx, learnStepIdx);
      return;
    }
    if (la.page === 'arq') {
      setPage('arq');
      return;
    }
    if (la.page === 'challenges') {
      setPage('challenges');
      return;
    }
    if (la.mode === 'challenge' && la.challengeId) {
      handleLaunchChallenge(la.challengeId, la.challengeSeed ?? 42);
      return;
    }
    if (la.mode === 'sandbox') {
      setPage('campus');
      loadTopology(createSandboxTopology(), 'sandbox', 'Resumed Free Sandbox.', { keepPassed: true });
      return;
    }
    if (la.mode === 'mission' && la.missionId) {
      handleSelectMission(la.missionId as MissionId);
      return;
    }
    loadLearnStep(la.chapterIdx ?? 0, la.stepIdx ?? 0);
  }, [handleLaunchChallenge, handleSelectMission, learnChapterIdx, learnStepIdx, loadLearnStep, loadTopology, progress.lastActive]);

  const handlePickStartingLevel = useCallback(
    (level: StartingLevel) => {
      setProgress((prev) => ({ ...prev, startingLevel: level, levelPicked: true }));
      setShowLevelGate(false);
      if (level === 3) {
        setPage('campus');
        handleSelectMission('festival-rescue');
        notify('Level 3: Full Access unlocked!');
        return;
      }
      const start = getStartingLessonForLevel(level);
      loadLearnStep(start.chapterIdx, start.stepIdx);
    },
    [handleSelectMission, loadLearnStep, notify],
  );

  const handleCheckLearnStep = () => {
    const ev: LearnEvidence = {
      sentCount: learnSentCount,
      completedArqDays: {
        'day-1': progress.awardedKeys.includes('arq-day-1'),
        'day-2': progress.awardedKeys.includes('arq-day-2'),
        'day-3': progress.awardedKeys.includes('arq-day-3'),
        'day-4': progress.awardedKeys.includes('arq-day-4'),
      },
      hasInspectedTrace: evidence.hasInspectedTrace,
      hasRequestedDhcp: Boolean(evidence.hasRequestedDhcp),
      hasRunDnsLookup: Boolean(evidence.hasRunDnsLookup),
      hasSentHttps: evidence.hasSentHttps,
      hasTestedPortProbe: Boolean(evidence.hasTestedPortProbe),
    };
    const res = activeLearnStep.verify(simRef.current!.getTopology(), ev);
    setLearnCheck(res);
    setProgress((prev) => {
      const skill = activeLearnRich?.skill;
      let next: PlayerProgress = res.passed
        ? {
            ...prev,
            completedLearnSteps: prev.completedLearnSteps.includes(activeLearnStep.id)
              ? prev.completedLearnSteps
              : [...prev.completedLearnSteps, activeLearnStep.id],
          }
        : prev;
      if (skill) {
        next = recordSkillOutcome(next, skill, res.passed, activeLearnStep.id);
      }
      return next;
    });
    if (res.passed) {
      setShowCompletion(true);
      if (activeLearnStep.xp > 0) {
        awardXp(`learn-${activeLearnStep.id}`, activeLearnStep.xp, `Lesson ${activeLearnStep.stepLabel}: ${activeLearnStep.title}`);
      }
      notify(activeLearnStep.unlockLabel ? `Passed! Unlocked: ${activeLearnStep.unlockLabel}` : `Lesson ${activeLearnStep.stepLabel} passed!`);
    } else {
      notify(res.headline);
    }
  };

  const handleNextLearnStep = () => {
    if (learnStepIdx < activeLearnChapter.steps.length - 1) {
      loadLearnStep(learnChapterIdx, learnStepIdx + 1);
    } else if (learnChapterIdx < LEARN_CHAPTERS.length - 1) {
      loadLearnStep(learnChapterIdx + 1, 0);
    }
  };

  const handleReset = () => {
    if (mode === 'challenge' && activeChallenge) {
      handleLaunchChallenge(activeChallenge.id, activeChallenge.seed);
    } else if (mode === 'learn') {
      loadLearnStep(learnChapterIdx, learnStepIdx);
    } else if (mode === 'mission') {
      loadTopology(
        createMissionTopology(activeMissionId),
        'mission',
        `Reset "${activeMission.title}" to starting state.`,
        { keepPassed: true, missionId: activeMissionId },
      );
    } else {
      loadTopology(createSandboxTopology(), 'sandbox', 'Sandbox reset.', {keepPassed:true});
    }
  };

  const handleLoadExample = () => {
    setShowOnboarding(false);
    const id = mode === 'mission' ? activeMissionId : 'festival-rescue';
    const mission = CAMPAIGN_MISSIONS.find((m) => m.id === id) ?? CAMPAIGN_MISSIONS[0];
    loadTopology(
      createWorkingExampleTopology(id),
      'mission',
      `Loaded Working Example for "${mission.title}".`,
      { keepPassed: true, missionId: id },
    );
  };

  const resolveDefaultHost = (preferredId?: string): string | undefined => {
    const sim = simRef.current!;
    if (preferredId && sim.getDevice(preferredId)) return preferredId;
    if (activeMissionId === 'dns-dhcp-lab' && sim.getDevice(DNS_DHCP_TARGET.guestId)) {
      return DNS_DHCP_TARGET.guestId;
    }
    if (activeMissionId === 'campus-defense' && sim.getDevice('pc-dorm')) {
      return 'pc-dorm';
    }
    if (sim.getDevice(MISSION_TARGET.deskId)) return MISSION_TARGET.deskId;
    return sim.getTopology().devices.find((d) => d.type === 'pc')?.id;
  };

  const handlePing = (srcId?: string) => {
    const sim = simRef.current!;
    const from = resolveDefaultHost(srcId);
    if (!from) return;
    sim.sendPing(from, MISSION_TARGET.serverIp, 56);
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.stepNextEvent();
    }
    syncSnapshot();
    notify(`Sent connection test (ICMP Ping) from ${sim.getDevice(from)?.name} → ${MISSION_TARGET.serverIp}.`);
  };

  const handleHttps = (srcId?: string) => {
    const sim = simRef.current!;
    const from = resolveDefaultHost(srcId);
    if (!from) return;
    sim.sendHttpModelCheck(from, MISSION_TARGET.serverIp);
    setEvidence((prev) => ({ ...prev, hasSentHttps: true, hasTestedPortProbe: true }));
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.stepNextEvent();
    }
    syncSnapshot();
    notify('Sent secure website check (HTTPS :443 TLS teaching model).');
  };

  const handleSsh = (srcId?: string) => {
    const sim = simRef.current!;
    const from = resolveDefaultHost(srcId);
    if (!from) return;
    sim.sendTcpPortProbe(from, MISSION_TARGET.serverIp, 22, 'SSH Check (TCP:22 model)');
    setEvidence((prev) => ({ ...prev, hasTestedPortProbe: true }));
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.stepNextEvent();
    }
    syncSnapshot();
    notify(`Sent SSH probe (TCP:22 model) from ${sim.getDevice(from)?.name} → ${MISSION_TARGET.serverIp}:22.`);
  };

  const handleRequestDhcp = (srcId?: string) => {
    const sim = simRef.current!;
    const from = resolveDefaultHost(srcId);
    if (!from) return;
    sim.requestDhcpLease(from);
    setEvidence((prev) => ({ ...prev, hasRequestedDhcp: true }));
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.stepNextEvent();
    }
    syncSnapshot();
    notify(`Sent DHCP Discover from ${sim.getDevice(from)?.name} to get an IPv4 address.`);
  };

  const handleDnsLookup = (srcId?: string, hostname?: string) => {
    const sim = simRef.current!;
    const from = resolveDefaultHost(srcId);
    if (!from) return;
    const dnsDev = sim.getTopology().devices.find((d) => d.type === 'dns');
    const dnsIp = dnsDev?.interfaces[0]?.ip ?? DNS_DHCP_TARGET.dnsIp;
    const targetName = (hostname ?? DNS_DHCP_TARGET.hostname).trim() || DNS_DHCP_TARGET.hostname;
    sim.sendDnsLookup(from, dnsIp, targetName);
    setEvidence((prev) => ({ ...prev, hasRunDnsLookup: true }));
    if (playbackRef.current!.isPaused()) {
      playbackRef.current!.stepNextEvent();
    }
    syncSnapshot();
    notify(`Asked DNS (${dnsIp}) to look up ${targetName}.`);
  };

  const streamActive = snapshot.flows.some((f) => f.id === FESTIVAL_STREAM_CONFIG.id && f.active);

  const handleToggleStream = () => {
    const sim = simRef.current!;
    if (streamActive) {
      sim.stopTrafficFlow(FESTIVAL_STREAM_CONFIG.id);
      notify('Festival Livestream stopped.');
    } else {
      if (!sim.getDevice(FESTIVAL_STREAM_CONFIG.srcDeviceId)) {
        notify('Stream Laptop not present in this mission topology.');
        return;
      }
      sim.startTrafficFlow({
        ...FESTIVAL_STREAM_CONFIG,
      });
      notify('Started 2.4 Mbps synthetic UDP Festival Livestream (crosses Core ↔ Eng trunk!).');
    }
    syncSnapshot();
  };

  const handleTriggerFault = () => {
    const sim = simRef.current!;
    const trunk =
      sim.getLink('link-core-eng') ??
      sim.getTopology().links.find((l) => l.a.deviceId === 'rtr-core' || l.b.deviceId === 'rtr-core');
    if (!trunk) {
      notify('No trunk link found to cut.');
      return;
    }
    sim.setLinkUp(trunk.id, false);
    setEvidence((prev) => ({ ...prev, stage4FaultApplied: true }));
    setSelection({ kind: 'link', id: trunk.id });
    syncSnapshot();
    notify(`Trunk cut! ${trunk.label} is now DOWN. Repair it or route around it!`);
  };

  const handleCheckStage = () => {
    const stage = activeMission.stages[Math.min(currentStageIdx, activeMission.stages.length - 1)];
    const result = evaluateStage(stage.id, simRef.current!.getTopology(), evidence);
    setLastCheck(result);
    if (result.passed) {
      const nextPassed = { ...passedStages, [stage.id]: true };
      setPassedStages(nextPassed);
      setProgress((prev) => ({
        ...prev,
        stageHistory: {
          ...prev.stageHistory,
          [stage.id]: { passedOnce: true, failStreak: 0 },
        },
      }));
      const missionDone = activeMission.stages.every((s) => nextPassed[s.id]);
      if (missionDone) {
        awardXp(`mission-${activeMission.id}`, 150, `Completed ${activeMission.title}!`);
      } else {
        awardXp(`stage-${stage.id}`, 100, `Passed Stage ${stage.index}: ${stage.title}`);
      }
      notify(`Stage ${stage.index} passed!`);
    } else {
      setProgress((prev) => {
        const cur = prev.stageHistory[stage.id] ?? { passedOnce: false, failStreak: 0 };
        return {
          ...prev,
          stageHistory: {
            ...prev.stageHistory,
            [stage.id]: {
              passedOnce: cur.passedOnce,
              failStreak: cur.failStreak + 1,
              lastFailedHeadline: result.headline,
            },
          },
        };
      });
      notify(`Stage ${stage.index}: ${result.headline}`);
    }
  };

  const handleNextStage = () => {
    const nextIdx = Math.min(activeMission.stages.length - 1, currentStageIdx + 1);
    setCurrentStageIdx(nextIdx);
    setLastCheck(null);
    const nextStage = activeMission.stages[nextIdx];
    if (nextStage.id === 'stage-bottleneck' && !streamActive) {
      handleToggleStream();
    }
    if (nextStage.id === 'stage-repair' && !evidence.stage4FaultApplied) {
      handleTriggerFault();
    }
  };

  const handleUpdateLink = (
    linkId: string,
    patch: { bandwidthBps?: number; delayMs?: number; queuePackets?: number },
  ) => {
    const sim = simRef.current!;
    if (patch.bandwidthBps !== undefined) sim.setLinkBandwidth(linkId, patch.bandwidthBps);
    if (patch.delayMs !== undefined) sim.setLinkPropagationDelay(linkId, patch.delayMs);
    if (patch.queuePackets !== undefined) sim.setLinkQueueCapacity(linkId, patch.queuePackets);
    syncSnapshot();
  };

  const handleToggleLinkUp = (linkId: string, up: boolean) => {
    simRef.current!.setLinkUp(linkId, up);
    syncSnapshot();
    notify(up ? 'Cable fixed (UP).' : 'Cable cut (DOWN).');
  };

  const handleDisconnectLink = (linkId: string) => {
    simRef.current!.disconnectLink(linkId);
    setSelection(null);
    syncSnapshot();
    notify('Cable removed.');
  };

  const handleUpdateInterface = (
    deviceId: string,
    portId: string,
    cfg: { ip: string; prefixLength: number; defaultGateway?: string },
  ) => {
    const res = simRef.current!.configureInterface(deviceId, portId, cfg);
    if (!res.ok) {
      notify(res.error ?? 'Invalid IP configuration.');
      return;
    }
    syncSnapshot();
    notify(`Updated ${deviceId}:${portId} → ${cfg.ip}/${cfg.prefixLength}.`);
  };

  const handleAddStaticRoute = (
    deviceId: string,
    route: { prefix: string; prefixLength: number; nextHopIp?: string; egressPortId: string },
  ) => {
    const res = simRef.current!.addStaticRoute(deviceId, route);
    if (!res.ok) {
      notify(res.error ?? 'Could not add static route.');
      return;
    }
    syncSnapshot();
    notify(`Added static route ${route.prefix}/${route.prefixLength} via ${route.egressPortId}.`);
  };

  const handleRemoveStaticRoute = (deviceId: string, routeId: string) => {
    simRef.current!.removeStaticRoute(deviceId, routeId);
    syncSnapshot();
    notify('Static route removed.');
  };

  const handleAddDnsRecord = (deviceId: string, hostname: string, ip: string) => {
    const res = simRef.current!.addDnsRecord(deviceId, hostname, ip);
    if (!res.ok) {
      notify(res.error ?? 'Could not add DNS record.');
      return;
    }
    syncSnapshot();
    notify(`Saved DNS record ${hostname} → ${ip}.`);
  };

  const handleRemoveDnsRecord = (deviceId: string, hostname: string) => {
    simRef.current!.removeDnsRecord(deviceId, hostname);
    syncSnapshot();
    notify(`Removed DNS record ${hostname}.`);
  };

  const handleAddAclRule = (deviceId: string, rule: Omit<AclRule, 'id'>) => {
    const res = simRef.current!.addAclRule(deviceId, rule);
    if (!res.ok) {
      notify(res.error ?? 'Could not add ACL rule.');
      return;
    }
    syncSnapshot();
    notify(`Added ACL rule "${rule.label || rule.action}".`);
  };

  const handleToggleAclRule = (deviceId: string, ruleId: string, enabled: boolean) => {
    simRef.current!.toggleAclRule(deviceId, ruleId, enabled);
    syncSnapshot();
    notify(enabled ? 'ACL rule enabled.' : 'ACL rule disabled.');
  };

  const handleRemoveAclRule = (deviceId: string, ruleId: string) => {
    simRef.current!.removeAclRule(deviceId, ruleId);
    syncSnapshot();
    notify('ACL rule removed.');
  };

  const handleSetWifiRadius = (deviceId: string, radius: number) => {
    simRef.current!.setWifiRadius(deviceId, radius);
    syncSnapshot();
  };

  const handleRemoveDevice = (deviceId: string) => {
    const res = simRef.current!.removeDevice(deviceId);
    if (!res.ok) {
      notify(res.error ?? 'Cannot remove device.');
      return;
    }
    setSelection(null);
    syncSnapshot();
    notify('Device removed.');
  };

  return (
    <div className="app-shell" data-page={page} data-mode={mode}>
      {page === 'campus' && <dialog ref={labDialog} className="lab-window" aria-label="Network lab" onClose={()=>setLabOpen(false)}>
        <header>
          <button onClick={()=>labDialog.current?.close()}>← Back to network</button>
          <h2>Network lab</h2>
          <div>
            <button onClick={handleTogglePause}>{paused?'Play':'Pause'}</button>
            <button onClick={handleStep}>Step</button>
          </div>
        </header>
        <Lab key={simRef.current!.labSession} sim={simRef.current!} snapshot={snapshot}
          visible={labOpen} sync={syncSnapshot} challenge={mode==='challenge'?activeChallenge??undefined:undefined}
          renderPacket={trace=><PacketInspector trace={trace} devName={id=>snapshot.topology.devices.find(d=>d.id===id)?.name??id??'—'}/>}/>
      </dialog>}
      <div
        ref={mountRef}
        className="canvas-mount"
        style={{ visibility: page === 'campus' ? 'visible' : 'hidden', pointerEvents: page === 'campus' ? 'auto' : 'none' }}
      />

      {/* Top Bar (Single crisp row — adapts cleanly to Obsidian dark on Home, Challenges & ARQ Studio) */}
      <header
        className={`topbar ${page === 'home' || page === 'challenges' || page === 'arq' ? 'lc-dark-topbar' : ''}`}
      >
        <div className="brand">
          <img src="/favicon.svg" alt="H³ Logo" className="brand-icon-img" />
          <div>
            <div className="brand-title">HOP HOP HOP</div>
            <div className="brand-sub">Virtual Network Lab</div>
          </div>
        </div>

        <nav className="workspace-menu segmented" aria-label="Workspace">
          <button
            className={page === 'home' ? 'active' : ''}
            onClick={() => {
              setPage('home');
              setShowLearnMore(false);
              setShowCompletion(false);
            }}
          >
            Home
          </button>
          <button
            className={page === 'campus' && mode === 'learn' ? 'active' : ''}
            onClick={() => loadLearnStep(learnChapterIdx, learnStepIdx)}
          >
            Learn
          </button>
          <button
            className={page === 'campus' && mode === 'mission' ? 'active' : ''}
            onClick={() => {
              setPage('campus');
              if (mode !== 'mission') handleSelectMission(activeMissionId);
            }}
          >
            Missions
          </button>
          <SandboxMenu
            active={
              page === 'arq' ||
              page === 'challenges' ||
              (page === 'campus' && (mode === 'sandbox' || mode === 'challenge'))
            }
          >
            <button
              className={page === 'campus' && mode === 'sandbox' ? 'active' : ''}
              onClick={() => {
                if (page === 'campus' && mode === 'sandbox') return;
                setPage('campus');
                setShowLearnMore(false);
                setProgress((prev) => ({
                  ...prev,
                  lastActive: { page: 'campus', mode: 'sandbox', updatedAt: Date.now() },
                }));
                loadTopology(createSandboxTopology(), 'sandbox', 'Switched to Free Sandbox.', {
                  keepPassed: true,
                });
              }}
            >
              Free Sandbox
            </button>
            <button
              className={page === 'challenges' || (page === 'campus' && mode === 'challenge') ? 'active' : ''}
              onClick={() => {
                setPage('challenges');
                setShowLearnMore(false);
                setProgress((prev) => ({
                  ...prev,
                  lastActive: { page: 'challenges', updatedAt: Date.now() },
                }));
              }}
              title="Hard, seeded, multi-constraint Challenge Sandbox"
            >
              Challenges
            </button>
            <button
              className={page === 'arq' ? 'active' : ''}
              onClick={() => {
                setPage('arq');
                setShowLearnMore(false);
                setProgress((prev) => ({
                  ...prev,
                  lastActive: { page: 'arq', updatedAt: Date.now() },
                }));
              }}
              title="Full-page Data Communication & ARQ Ladder Diagram Studio"
            >
              ARQ Studio
            </button>
          </SandboxMenu>
        </nav>
        {page === 'campus' &&
          (mode === 'sandbox' ||
            mode === 'challenge' ||
            mode === 'mission' ||
            learnUi?.showRightPanel === 'advanced') && (
            <button className="primary launch-lab" onClick={openLab}>
              Open Lab
            </button>
          )}
        <div
          className="workspace-tools"
          onBlur={(e) => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setToolsOpen(false);
          }}
          onKeyDown={(e) => {
            if (toolsOpen && e.key === 'Escape') {
              e.stopPropagation();
              setToolsOpen(false);
              e.currentTarget.querySelector<HTMLButtonElement>('.tools-toggle')?.focus();
            }
          }}
        >
          <div className="topbar-spacer" />

          <div className="topbar-actions mode-controls">
            <div className="toolbar-slot" ref={setToolbarSlot} />
            {page === 'campus' && mode === 'learn' && (
              <>
                <ToolbarPicker
                  name="Chapter"
                  caption={`Chapter ${activeLearnChapter.number}`}
                  title={activeLearnChapter.title}
                  value={learnChapterIdx}
                  onSelect={(idx) => loadLearnStep(Number(idx), 0)}
                >
                  {LEARN_CHAPTERS.map((chapter, i) => (
                    <option key={chapter.id} value={i}>
                      {chapter.steps.every((step) => progress.completedLearnSteps.includes(step.id)) ? '✓ ' : ''}
                      {chapter.number}. {chapter.title}
                    </option>
                  ))}
                </ToolbarPicker>
                <ToolbarPicker
                  name="Lesson"
                  caption={`Lesson ${activeLearnStep.stepLabel}`}
                  title={activeLearnStep.title}
                  value={learnStepIdx}
                  onSelect={(idx) => loadLearnStep(learnChapterIdx, Number(idx))}
                >
                  {activeLearnChapter.steps.map((step, i) => (
                    <option key={step.id} value={i}>
                      {progress.completedLearnSteps.includes(step.id) ? '✓ ' : ''}
                      {step.stepLabel} · {step.title}
                    </option>
                  ))}
                </ToolbarPicker>
              </>
            )}
            {page === 'campus' && mode === 'mission' && (
              <>
                <ToolbarPicker
                  name="Campaign mission"
                  caption={`Mission ${CAMPAIGN_MISSIONS.indexOf(activeMission) + 1}`}
                  title={activeMission.title}
                  value={activeMission.id}
                  onSelect={(id) => handleSelectMission(id as MissionId)}
                >
                  {CAMPAIGN_MISSIONS.map((m, i) => (
                    <option key={m.id} value={m.id}>
                      {i + 1}. {m.title} · {m.difficulty} · {m.stages.filter((st) => passedStages[st.id]).length}/
                      {m.stages.length}
                    </option>
                  ))}
                </ToolbarPicker>
                <ToolbarPicker
                  name="Stage"
                  caption={`Stage ${currentStageIdx + 1}`}
                  title={activeMission.stages[currentStageIdx]?.title}
                  value={currentStageIdx}
                  onSelect={(idx) => {
                    setCurrentStageIdx(Number(idx));
                    setLastCheck(null);
                    setLeftOpen(true);
                  }}
                >
                  {activeMission.stages.map((stage, i) => (
                    <option key={stage.id} value={i}>
                      {passedStages[stage.id] ? '✓ ' : ''}
                      {stage.index}. {stage.title}
                    </option>
                  ))}
                </ToolbarPicker>
              </>
            )}
            {(page === 'campus' || page === 'arq') && mode === 'challenge' && activeChallenge && (
              <ToolbarPicker
                name="Challenge"
                caption={`Challenge ${CHALLENGE_ARCHETYPES.findIndex((c) => c.id === activeChallenge.id) + 1}`}
                title={activeChallenge.title}
                value={activeChallenge.id}
                onSelect={(id) => handleLaunchChallenge(id as ChallengeArchetypeId, activeChallenge.seed)}
              >
                {CHALLENGE_ARCHETYPES.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {progress.challengeHistory[c.id]?.solved ? '✓ ' : ''}
                    {i + 1}. {c.title}
                  </option>
                ))}
              </ToolbarPicker>
            )}
            {page === 'campus' && (
              <>
                {mode !== 'challenge' && (
                  <button
                    className="btn btn-sm"
                    onClick={
                      mode === 'learn'
                        ? () => loadLearnStep(learnChapterIdx, learnStepIdx, true)
                        : handleLoadExample
                    }
                    title="Load solved example for the active mission"
                  >
                    <Sparkles size={13} color="#15803d" /> Example
                  </button>
                )}
              </>
            )}
          </div>
          <button
            className="btn btn-sm tools-toggle"
            aria-expanded={toolsOpen}
            aria-controls="network-tools"
            onClick={() => setToolsOpen(!toolsOpen)}
          >
            Tools
          </button>
          <div
            id="network-tools"
            onClick={(e) => {
              if ((e.target as Element).closest('button')) setToolsOpen(false);
            }}
          >
            {page === 'campus' && (!learnUi || learnUi.showViewToggle) && (
              <div
                className="segmented view-options"
                title="Switch between beginner-friendly Simple View and full Advanced View (Shortcut: A)"
              >
                <button
                  className={viewMode === 'simple' ? 'active' : ''}
                  onClick={() => {
                    setViewMode('simple');
                    setRightOpen(true);
                  }}
                >
                  Simple
                </button>
                <button
                  className={viewMode === 'advanced' ? 'active' : ''}
                  onClick={() => {
                    setViewMode('advanced');
                    setRightOpen(true);
                  }}
                >
                  Advanced
                </button>
              </div>
            )}

            {page === 'campus' && (!learnUi || learnUi.showPlaybackControls) && (
              <div className="playback-cluster">
                <button className="btn btn-sm" onClick={handleTogglePause} title="Pause / Resume (Space)">
                  {paused ? <Play size={13} /> : <Pause size={13} />}
                  {paused ? 'Play' : 'Pause'}
                </button>
                <button className="btn btn-sm" onClick={handleStep} title="Step next event (S)">
                  <StepForward size={13} /> Step
                </button>
                <div className="segmented">
                  {([0.25, 1, 2] as PlaybackSpeed[]).map((s) => (
                    <button key={s} className={speed === s ? 'active' : ''} onClick={() => handleSpeed(s)}>
                      {s}×
                    </button>
                  ))}
                </div>
                {viewMode === 'advanced' && (
                  <div
                    className="clock-pill"
                    title="Simulated virtual time (independent of animation frame rate)"
                  >
                    {formatMs(snapshot.virtualTimeMs)}
                  </div>
                )}
              </div>
            )}

            <div className="topbar-actions">
              {page === 'campus' && (
                <>
                  <button className="btn btn-icon btn-sm" onClick={handleReset} title="Reset current mission">
                    <RotateCcw size={14} />
                  </button>
                  <button
                    className="btn btn-icon btn-sm"
                    onClick={() => setShowSaveLoad(true)}
                    title="Save / Load JSON locally"
                  >
                    <Save size={14} />
                  </button>
                </>
              )}
              <button className="btn btn-sm" onClick={() => setShowCurriculum(true)}>
                <BookOpen size={13} /> Roadmap
              </button>
              <button
                className="profile-chip"
                onClick={() => setShowProfile((p) => !p)}
                title="Player XP, Badges & Guide"
              >
                <span className="profile-avatar">L{getLevelInfo(progress.xp).level}</span>
                <span className="profile-chip-meta">
                  <span className="profile-chip-xp">{progress.xp} XP</span>
                  <span className="profile-mini-track">
                    <span className="profile-mini-fill" style={{ width: `${getLevelInfo(progress.xp).pct}%` }} />
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Unified LearnComps Home Hub */}
      {page === 'home' && (
        <div key="view-home" className="lc-view-enter">
          <HomeHub
            progress={progress}
            completedMissions={CAMPAIGN_MISSIONS.filter((m) => m.stages.every((s) => passedStages[s.id])).length}
            onResume={handleResume}
            onOpenLearnStep={(ci, si) => loadLearnStep(ci, si)}
            onOpenMissions={() => handleSelectMission(activeMissionId)}
            onOpenArqStudio={() => {
              setPage('arq');
              setProgress((prev) => ({ ...prev, lastActive: { page: 'arq', updatedAt: Date.now() } }));
            }}
            onOpenFreeSandbox={() => {
              setPage('campus');
              setProgress((prev) => ({ ...prev, lastActive: { page: 'campus', mode: 'sandbox', updatedAt: Date.now() } }));
              loadTopology(createSandboxTopology(), 'sandbox', 'Opened Free Sandbox.', { keepPassed: true });
            }}
            onOpenChallengeHub={() => {
              setPage('challenges');
              setProgress((prev) => ({ ...prev, lastActive: { page: 'challenges', updatedAt: Date.now() } }));
            }}
            onOpenRoadmap={() => setShowCurriculum(true)}
          />
        </div>
      )}

      {/* Challenge Sandbox Hub */}
      {page === 'challenges' && (
        <div key="view-challenges" className="lc-view-enter">
          <ChallengeSandboxHub
            toolbar={toolbarSlot}
            history={progress.challengeHistory}
            onLaunchChallenge={handleLaunchChallenge}
            onBackHome={() => setPage('home')}
          />
        </div>
      )}

      {/* Full-Page ARQ & Data-Link Ladder Studio */}
      {page === 'arq' && (
        <>
          <ArqStudioPage
            preset={mode === 'challenge' ? activeChallenge?.arqParams : undefined}
            toolbar={toolbarSlot}
            completedStages={{
              'day-1': progress.awardedKeys.includes('arq-day-1'),
              'day-2': progress.awardedKeys.includes('arq-day-2'),
              'day-3': progress.awardedKeys.includes('arq-day-3'),
              'day-4': progress.awardedKeys.includes('arq-day-4'),
            }}
            onCompleteStage={(stageId, xp, title) => awardXp(`arq-${stageId}`, xp, title)}
            onBackToCampus={() => setPage('campus')}
          >
            {mode === 'challenge' && activeChallenge && activeChallenge.kind === 'arq' && (
              <ChallengeActivePanel
                challenge={activeChallenge}
                lastGrade={challengeGrade}
                hintsRevealed={challengeHints}
                arqChoiceId={challengeArqChoice}
                onPickArqChoice={setChallengeArqChoice}
                onRevealHint={() => setChallengeHints((h) => Math.min(activeChallenge.hints.length, h + 1))}
                onCheck={handleCheckChallenge}
                onReset={() => handleLaunchChallenge(activeChallenge.id, activeChallenge.seed)}
                onExit={() => {
                  setActiveChallenge(null);
                  setMode('learn');
                  setPage('challenges');
                }}
              />
            )}
          </ArqStudioPage>
        </>
      )}

      {/* Active Campus Challenge Panel */}
      {page === 'campus' && mode === 'challenge' && activeChallenge && activeChallenge.kind === 'campus' && (
        <ChallengeActivePanel
          challenge={activeChallenge}
          lastGrade={challengeGrade}
          hintsRevealed={challengeHints}
          arqChoiceId={challengeArqChoice}
          onPickArqChoice={setChallengeArqChoice}
          onRevealHint={() => setChallengeHints((h) => Math.min(activeChallenge.hints.length, h + 1))}
          onCheck={handleCheckChallenge}
          onReset={() => handleLaunchChallenge(activeChallenge.id, activeChallenge.seed)}
          onExit={() => {
            setActiveChallenge(null);
            setMode('learn');
            setPage('challenges');
          }}
        />
      )}

      {/* Compact briefing when the mission sidebar is collapsed */}
      {page === 'campus' && mode === 'mission' && !leftOpen && (
        <MissionBanner
          mission={activeMission}
          stage={activeMission.stages[Math.min(currentStageIdx, activeMission.stages.length - 1)]}
          totalStages={activeMission.stages.length}
          minimized={bannerMinimized}
          isPassed={Boolean(passedStages[activeMission.stages[Math.min(currentStageIdx, activeMission.stages.length - 1)].id])}
          lastCheck={lastCheck}
          history={progress.stageHistory[activeMission.stages[Math.min(currentStageIdx, activeMission.stages.length - 1)].id]}
          streamActive={streamActive}
          faultApplied={evidence.stage4FaultApplied}
          onToggleMinimize={() => setBannerMinimized((m) => !m)}
          onPingNow={handlePing}
          onHttpsNow={handleHttps}
          onSshNow={handleSsh}
          onRequestDhcpNow={handleRequestDhcp}
          onDnsLookupNow={handleDnsLookup}
          onToggleStream={handleToggleStream}
          onTriggerFault={handleTriggerFault}
          onCheckStage={handleCheckStage}
        />
      )}

      {/* Profile Popover (holds moved Guide & Shortcuts!) */}
      {showProfile && (
        <ProfilePopover
          progress={progress}
          completedMissions={CAMPAIGN_MISSIONS.filter((m) => m.stages.every((s) => passedStages[s.id])).length}
          totalMissions={CAMPAIGN_MISSIONS.length}
          completedStages={CAMPAIGN_MISSIONS.reduce(
            (sum, m) => sum + m.stages.filter((s) => passedStages[s.id]).length,
            0,
          )}
          totalStages={CAMPAIGN_MISSIONS.reduce((sum, m) => sum + m.stages.length, 0)}
          onOpenGuide={() => setShowOnboarding(true)}
          onOpenArqLab={() => setPage('arq')}
          onChangeLevel={() => setShowLevelGate(true)}
          onResetProgress={() => {
            setProgress(defaultProgress());
            notify('XP and adaptive history reset.');
          }}
          onClose={() => setShowProfile(false)}
        />
      )}

      {/* Sticky Wire Mode Banner */}
      {page === 'campus' && toolMode === 'wire' && (
        <div className="wire-banner" role="status" aria-live="polite">
          <span className="wire-banner-dot" />
          <span>WIRE MODE (Sticky) — Click two devices to connect · Press W or Esc to finish</span>
          <button
            className="btn btn-icon btn-sm"
            style={{ background: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.22)', color: '#fff', padding: '2px' }}
            onClick={() => setToolMode('select')}
            title="Exit Wire Mode"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && <div className={`toast ${toolMode === 'wire' ? 'with-banner' : ''}`}>{toast}</div>}

      {page === 'campus' && mode === 'learn' && (
        <LearnPanel
          key={activeLearnStep.id}
          startingLevel={progress.startingLevel}
          chapterIdx={learnChapterIdx}
          stepIdx={learnStepIdx}
          completedSteps={progress.completedLearnSteps}
          lastCheck={learnCheck}
          primaryLink={
            activeLearnStep.primaryLinkId
              ? snapshot.topology.links.find((l) => l.id === activeLearnStep.primaryLinkId)
              : snapshot.topology.links[0]
          }
          streamActive={snapshot.flows.some((f) => f.active)}
          collapsed={!leftOpen}
          hasRightPanel={rightOpen && Boolean(learnUi && learnUi.showRightPanel !== 'none')}
          onToggleCollapse={() => setLeftOpen((o) => !o)}
          onChangeLevel={() => setShowLevelGate(true)}
          onSendAction={(kind) => {
            const sim = simRef.current!;
            const src = activeLearnStep.defaultSrcId;
            const dst = activeLearnStep.defaultDstIp;
            setLearnSentCount((c) => c + 1);
            if (kind === 'send' || kind === 'ping') {
              if (src && dst) {
                sim.sendPing(src, dst, 56);
                if (playbackRef.current!.isPaused()) playbackRef.current!.stepNextEvent();
                syncSnapshot();
                notify(kind === 'send' ? 'Message sent across the wire!' : `Sent ping to ${dst}.`);
              } else {
                handlePing(src);
              }
            } else if (kind === 'https') {
              if (src && dst) {
                sim.sendHttpModelCheck(src, dst);
                syncSnapshot();
                notify('Sent HTTPS :443 check.');
              } else handleHttps(src);
            } else if (kind === 'ssh') {
              if (src && dst) {
                sim.sendTcpPortProbe(src, dst, 22, 'SSH Check');
                syncSnapshot();
                notify('Sent SSH :22 probe.');
              } else handleSsh(src);
            } else if (kind === 'dhcp') {
              handleRequestDhcp(src);
            } else if (kind === 'dns') {
              handleDnsLookup(src, activeLearnStep.defaultHostname);
            }
          }}
          onToggleStream={() => {
            const sim = simRef.current!;
            const cfg = activeLearnStep.streamConfig;
            if (!cfg) return;
            const active = sim.getSnapshot(10).flows.some((f) => f.id === 'learn-stream' && f.active);
            if (active) {
              sim.stopTrafficFlow('learn-stream');
              notify('Stream stopped.');
            } else {
              sim.startTrafficFlow({
                id: 'learn-stream',
                label: 'Competing Stream',
                srcDeviceId: cfg.srcDeviceId,
                dstIp: cfg.dstIp,
                rateBps: cfg.rateBps,
                payloadBytes: 1200,
              });
              notify('Started 2.4 Mbps competing stream!');
            }
            syncSnapshot();
          }}
          onOpenArqStudio={() => setPage('arq')}
          onOpenLearnMore={activeLearnRich ? () => setShowLearnMore((s) => !s) : undefined}
          onUpdateLink={handleUpdateLink}
          onCheck={handleCheckLearnStep}
          onNext={handleNextLearnStep}
          onShowExample={() => loadLearnStep(learnChapterIdx, learnStepIdx, true)}
        />
      )}

      {/* Progressive-disclosure Learn More drawer (theory, worked examples, SVG diagrams, quiz) */}
      {page === 'campus' && mode === 'learn' && showLearnMore && activeLearnRich && (
        <LearnMoreDrawer
          title={activeLearnStep.title}
          stepLabel={activeLearnStep.stepLabel}
          content={activeLearnRich}
          onQuizAnswer={(quizId, passed) => {
            setProgress((prev) => recordQuizResult(prev, quizId, activeLearnRich.skill, passed, activeLearnStep.id));
            if (passed) {
              awardXp(`quiz-${quizId}`, 25, `Mastery check: ${activeLearnStep.stepLabel}`);
            }
          }}
          onClose={() => setShowLearnMore(false)}
        />
      )}

      {/* Completion Summary card after passing a Learn lesson */}
      {page === 'campus' && mode === 'learn' && showCompletion && (
        <CompletionSummary
          title={`Lesson ${activeLearnStep.stepLabel} Passed!`}
          accomplished={learnCheck?.detail || 'Verified on the live deterministic simulator.'}
          takeaway={activeLearnRich?.takeaway ?? activeLearnStep.concept}
          xpEarned={activeLearnStep.xp}
          skillLabel={SKILL_CATALOG.find((s) => s.id === activeLearnRich?.skill)?.shortLabel}
          hasNext={learnStepIdx < activeLearnChapter.steps.length - 1 || learnChapterIdx < LEARN_CHAPTERS.length - 1}
          nextLabel="Next Lesson"
          onReview={() => setShowLearnMore(true)}
          onNext={() => {
            setShowCompletion(false);
            if (learnStepIdx < activeLearnChapter.steps.length - 1 || learnChapterIdx < LEARN_CHAPTERS.length - 1) {
              handleNextLearnStep();
            } else {
              setPage('home');
            }
          }}
          onClose={() => setShowCompletion(false)}
        />
      )}

      {page === 'campus' && mode === 'mission' &&
        (leftOpen ? (
          <MissionPanel
            key={activeMission.id}
            activeMissionId={activeMissionId}
            currentStageIdx={currentStageIdx}
            passedStages={passedStages}
            lastCheck={lastCheck}
            streamActive={streamActive}
            faultApplied={evidence.stage4FaultApplied}
            onCheckStage={handleCheckStage}
            onNextStage={handleNextStage}
            onToggleStream={handleToggleStream}
            onTriggerFault={handleTriggerFault}
            onPingNow={handlePing}
            onHttpsNow={handleHttps}
            onSshNow={handleSsh}
            onRequestDhcpNow={handleRequestDhcp}
            onDnsLookupNow={handleDnsLookup}
            onPredictCorrect={(stageId) => awardXp(`predict-${stageId}`, 25, 'Correct prediction!')}
            onCollapse={() => setLeftOpen(false)}
          />
        ) : (
          <button className="btn panel-collapse-fab left" onClick={() => setLeftOpen(true)}>
            <FolderKanban size={14} /> Missions
          </button>
        ))}

      {/* Right Panel: hidden in early Learn chapters, else Simple / Advanced Inspector */}
      {page === 'campus' && (!learnUi || learnUi.showRightPanel !== 'none') && (rightOpen ? (
        viewMode === 'simple' ? (
          <SimplePanel
            snapshot={snapshot}
            selection={selection}
            selectedTrace={selectedTrace}
            streamActive={streamActive}
            onPing={handlePing}
            onHttps={handleHttps}
            onToggleStream={handleToggleStream}
            onRequestDhcp={handleRequestDhcp}
            onDnsLookup={handleDnsLookup}
            onUpdateLinkSpeed={(linkId, bps) => handleUpdateLink(linkId, { bandwidthBps: bps })}
            onToggleLinkUp={handleToggleLinkUp}
            onDisconnectLink={handleDisconnectLink}
            onRemoveDevice={handleRemoveDevice}
            onSwitchToAdvanced={() => setViewMode('advanced')}
            onCollapse={() => setRightOpen(false)}
          />
        ) : (
          <InspectorDrawer
            openLab={openLab}
            snapshot={snapshot}
            tab={inspectorTab}
            onTabChange={setInspectorTab}
            selection={selection}
            selectedTrace={selectedTrace}
            onSelectTrace={handleSelectTrace}
            onUpdateLink={handleUpdateLink}
            onToggleLinkUp={handleToggleLinkUp}
            onDisconnectLink={handleDisconnectLink}
            onUpdateInterface={handleUpdateInterface}
            onRemoveDevice={handleRemoveDevice}
            onPingFromDevice={handlePing}
            onHttpsFromDevice={handleHttps}
            onSshFromDevice={handleSsh}
            onRequestDhcp={handleRequestDhcp}
            onDnsLookup={handleDnsLookup}
            onAddStaticRoute={handleAddStaticRoute}
            onRemoveStaticRoute={handleRemoveStaticRoute}
            onAddDnsRecord={handleAddDnsRecord}
            onRemoveDnsRecord={handleRemoveDnsRecord}
            onAddAclRule={handleAddAclRule}
            onToggleAclRule={handleToggleAclRule}
            onRemoveAclRule={handleRemoveAclRule}
            onSetWifiRadius={handleSetWifiRadius}
            onCollapse={() => setRightOpen(false)}
          />
        )
      ) : (
        <button className="btn panel-collapse-fab right" onClick={() => setRightOpen(true)}>
          {viewMode === 'simple' ? 'Simple View' : 'Inspector'}
        </button>
      ))}

      {/* Camera, Zoom & Packet Legend Bar */}
      {page === 'campus' && <div className="camera-bar">
        <button
          className="zoom-btn"
          title="Zoom out (-)"
          aria-label="Zoom out"
          onClick={() => sceneRef.current?.zoomBy(1.25)}
        >
          −
        </button>
        <button
          className="zoom-btn"
          title="Zoom in (+)"
          aria-label="Zoom in"
          onClick={() => sceneRef.current?.zoomBy(0.8)}
        >
          ＋
        </button>
        <div className="toolbar-sep" style={{ height: '16px', alignSelf: 'center', margin: '0 2px' }} />
        <button
          className="chip"
          style={{ border: 'none', background: 'transparent', fontWeight: 700, color: '#1d4ed8' }}
          onClick={() => sceneRef.current?.focusOnDevices(snapshot.topology.devices)}
          title="Zoom straight onto active exercise devices"
        >
          Focus
        </button>
        {CAMERA_PRESET_LABELS.map((p) => (
          <button
            key={p.id}
            className="chip"
            style={{ border: 'none', background: 'transparent' }}
            onClick={() => sceneRef.current?.focusCamera(p.id)}
          >
            {p.label}
          </button>
        ))}
        <div className="toolbar-sep" style={{ height: '16px', alignSelf: 'center', margin: '0 2px' }} />
        <span className="legend-pill" style={{ padding: '0 3px' }}>
          <span className="dot" style={{ background: '#eab308' }} /> ARP
        </span>
        <span className="legend-pill" style={{ padding: '0 3px' }}>
          <span className="dot" style={{ background: '#10b981' }} /> ICMP
        </span>
        <span className="legend-pill" style={{ padding: '0 3px' }}>
          <span className="dot" style={{ background: '#6366f1' }} /> TLS*
        </span>
        <span className="legend-pill" style={{ padding: '0 3px' }}>
          <span className="dot" style={{ background: '#f97316' }} /> Stream
        </span>
        <span className="legend-pill" style={{ padding: '0 3px' }}>
          <span className="dot" style={{ background: '#8b5cf6' }} /> DNS
        </span>
        <span className="legend-pill" style={{ padding: '0 5px 0 3px' }}>
          <span className="dot" style={{ background: '#0ea5e9' }} /> DHCP
        </span>
      </div>}

      {/* Bottom Build & Traffic Toolbar (progressively filtered in Learn Mode!) */}
      {page === 'campus' && <nav className="bottombar" aria-label="Build and traffic tools">
        <button
          className={`btn btn-sm ${toolMode === 'select' ? 'btn-active' : ''}`}
          onClick={() => setToolMode('select')}
          title="Select & drag devices (V / Esc)"
        >
          <MousePointer2 size={13} /> Select <span className="kbd-hint">V</span>
        </button>
        {(!learnUi || learnUi.allowedTools.includes('wire')) && (
          <button
            className={`btn btn-sm ${toolMode === 'wire' ? 'btn-active' : ''}`}
            onClick={() => {
              setToolMode((prev) => {
                const next = prev === 'wire' ? 'select' : 'wire';
                if (next === 'select') notify('Exited Wire Mode.');
                return next;
              });
            }}
            title="Sticky Wire Mode — plug multiple cables in a row (W)"
          >
            <Cable size={13} /> Wire <span className="kbd-hint">W</span>
          </button>
        )}

        {(
          [
            ['place-pc', '+ PC', 'Place a computer'],
            ['place-hub', '+ Hub', 'Place an L1 Hub (floods all ports)'],
            ['place-switch', '+ Switch', 'Place an L2 Switch (learns MACs)'],
            ['place-router', '+ Router', 'Place an L3 Router'],
            ['place-server', '+ Server', 'Place a Server'],
            ['place-ap', '+ Wi-Fi', 'Place a Wi-Fi AP (simplified range model)'],
            ['place-firewall', '+ Firewall', 'Place a Firewall (ACL filter)'],
            ['place-dns', '+ DNS', 'Place a DNS Server (:53)'],
            ['place-dhcp', '+ DHCP', 'Place a DHCP Server (DORA)'],
          ] as const
        )
          .filter(([m]) => !learnUi || learnUi.allowedTools.includes(m))
          .map(([m, label, tip]) => (
            <button
              key={m}
              className={`btn btn-sm ${toolMode === m ? 'btn-active' : ''}`}
              title={tip}
              onClick={() => {
                setToolMode(m);
                notify(`Click anywhere on the campus board to place a new ${label.slice(2)}.`);
              }}
            >
              {label}
            </button>
          ))}

        <div className="toolbar-sep" />

        {(!learnUi || learnUi.allowedTraffic.includes('send') || learnUi.allowedTraffic.includes('ping')) && (
          <button
            className="btn btn-emerald btn-sm"
            onClick={() => {
              if (mode === 'learn' && activeLearnStep.defaultSrcId && activeLearnStep.defaultDstIp) {
                simRef.current!.sendPing(activeLearnStep.defaultSrcId, activeLearnStep.defaultDstIp, 56);
                setLearnSentCount((c) => c + 1);
                syncSnapshot();
                notify('Message sent across the network!');
              } else {
                handlePing();
              }
            }}
            title="Send test message / ICMP Ping"
          >
            <Send size={13} /> {mode === 'learn' && !learnUi?.showIpLabels ? 'Send' : 'Ping'}
          </button>
        )}
        {(!learnUi || learnUi.allowedTraffic.includes('https')) && (
          <button className="btn btn-indigo btn-sm" onClick={() => handleHttps()} title="Send HTTPS :443 TLS-model check">
            <Lock size={13} /> HTTPS
          </button>
        )}
        {(!learnUi || learnUi.allowedTraffic.includes('stream')) && (
          <button
            className={`btn btn-sm ${streamActive ? 'btn-orange active' : 'btn-amber'}`}
            onClick={handleToggleStream}
            title="Toggle 2.4 Mbps synthetic UDP Stream"
          >
            <Radio size={13} /> {streamActive ? 'Stream ON' : 'Stream'}
          </button>
        )}
      </nav>}

      {/* Modals */}
      {showLevelGate && (
        <LevelGateModal
          currentLevel={progress.levelPicked ? progress.startingLevel : undefined}
          onPickLevel={handlePickStartingLevel}
        />
      )}
      {showOnboarding && (
        <OnboardingModal
          onStartMission={() => setShowOnboarding(false)}
          onLoadExample={handleLoadExample}
          onOpenSandbox={() => {
            setShowOnboarding(false);
            loadTopology(createSandboxTopology(), 'sandbox', 'Opened Open Campus Sandbox.', { keepPassed: true });
          }}
        />
      )}
      {showCurriculum && (
        <CurriculumModal
          onLaunchMission={(missionId) => {
            setPage('campus');
            handleSelectMission(missionId);
          }}
          onLaunchArq={() => setPage('arq')}
          onClose={() => setShowCurriculum(false)}
        />
      )}
      {showSaveLoad && (
        <SaveLoadModal
          topology={snapshot.topology}
          onLoadTopology={(topo) => loadTopology(topo, 'sandbox', `Loaded "${topo.name}".`, { keepPassed: true })}
          onNotify={notify}
          onClose={() => setShowSaveLoad(false)}
        />
      )}
    </div>
  );
}
export default App;
