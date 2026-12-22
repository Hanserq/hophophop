import { describe, expect, it } from 'vitest';
import { PlaybackController } from '../src/app/playback.ts';
import {
  evaluateStage,
  FESTIVAL_STREAM_CONFIG,
  MISSION_TARGET,
} from '../src/engine/mission.ts';
import {
  BUILD_PADS,
  CAMPAIGN_MISSIONS,
  createFestivalMissionTopology,
  createMissionTopology,
  createWorkingExampleTopology,
} from '../src/engine/presets.ts';
import { parseTopologyFromJson, serializeTopologyToJson } from '../src/engine/serialization.ts';
import { NetworkSimulator } from '../src/engine/simulator.ts';

const EMPTY_EVIDENCE = {
  hasInspectedTrace: false,
  hasSentHttps: false,
  stage4FaultApplied: false,
};

describe('NetworkSimulator core behavior', () => {
  it('delivers ICMP echo across exact expected hop order and rewrites L2 MACs while keeping L3 IP end-to-end', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology());
    const probeId = sim.sendPing('pc-desk', '10.20.1.10', 56);
    sim.advanceTo(2_000);

    const probe = sim.getProbes().find((p) => p.probeId === probeId);
    expect(probe?.success).toBe(true);
    expect(probe?.sawRouterHop).toBe(true);
    expect(probe?.hopDevices).toEqual([
      'pc-desk',
      'hub-quad',
      'sw-lib',
      'rtr-core',
      'sw-eng',
      'srv-ticket',
    ]);
    expect(probe?.rttMs).toBeGreaterThan(0);

    // Check router trace decremented TTL from 64 -> 63 and preserved end-to-end IP
    const routeEvent = sim
      .getFullTrace()
      .find((e) => e.kind === 'FORWARD_ROUTE' && e.deviceId === 'rtr-core' && e.protocol === 'ICMP');
    expect(routeEvent?.ip?.srcIp).toBe('10.10.1.10');
    expect(routeEvent?.ip?.dstIp).toBe('10.20.1.10');
    expect(routeEvent?.ip?.ttl).toBe(63);
    expect(routeEvent?.nextHopIp).toBe('10.20.1.10');

    // Compare L2 srcMac on ingress vs egress of router (must differ!)
    const preHop = sim
      .getFullTrace()
      .find((e) => e.kind === 'RX_ARRIVE' && e.deviceId === 'rtr-core' && e.protocol === 'ICMP');
    expect(preHop?.frame.srcMac).not.toBe(routeEvent?.frame.srcMac);
  });

  it('contrasts L1 hub flooding with L2 switch MAC learning unicast', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology());
    // Ping #1 populates ARP & MAC tables
    sim.sendPing('pc-desk', '10.20.1.10', 56);
    sim.advanceTo(1_000);

    const beforeCount = sim.getFullTrace().length;
    // Ping #2 should unicast through sw-lib (no flood to pc-lib),
    // while hub-quad STILL floods unicast to bystander pc-kiosk!
    sim.sendPing('pc-desk', '10.20.1.10', 56);
    sim.advanceTo(2_000);

    const secondTrace = sim.getFullTrace().slice(beforeCount);
    const hubFloodToKiosk = secondTrace.some(
      (e) =>
        e.protocol === 'ICMP' &&
        e.deviceId === 'pc-kiosk' &&
        e.kind === 'DROPPED' &&
        e.dropReason === 'WRONG_L2_DEST',
    );
    const swUnicast = secondTrace.some(
      (e) =>
        e.protocol === 'ICMP' &&
        e.deviceId === 'sw-lib' &&
        e.kind === 'FORWARD_UNICAST',
    );
    const libPcOverheard = secondTrace.some(
      (e) => e.protocol === 'ICMP' && e.deviceId === 'pc-lib' && e.kind === 'RX_ARRIVE',
    );

    expect(hubFloodToKiosk).toBe(true);
    expect(swUnicast).toBe(true);
    expect(libPcOverheard).toBe(false);
  });

  it('detects missing uplink and link-down faults, and prevents bypassing the router across subnets', () => {
    // 1. Default mission topology has no Library -> Core cable
    const broken = new NetworkSimulator(createFestivalMissionTopology());
    const p1 = broken.sendPing('pc-desk', '10.20.1.10', 56);
    broken.advanceTo(3_500);
    const r1 = broken.getProbes().find((p) => p.probeId === p1);
    expect(r1?.success).toBe(false);
    expect(r1?.dropReason).toBe('ARP_UNRESOLVED');

    // 2. Working topology with cut trunk fails with LINK_DOWN
    const cut = new NetworkSimulator(createWorkingExampleTopology());
    cut.setLinkUp('link-core-eng', false);
    const p2 = cut.sendPing('pc-desk', '10.20.1.10', 56);
    cut.advanceTo(3_500);
    const r2 = cut.getProbes().find((p) => p.probeId === p2);
    expect(r2?.success).toBe(false);
    expect(r2?.dropReason).toBe('LINK_DOWN');

    // 3. Direct wire between 10.10.1.10/24 and 10.20.1.10/24 without a router fails ARP
    const bypassTopo = createFestivalMissionTopology();
    bypassTopo.links = [];
    const direct = new NetworkSimulator(bypassTopo);
    direct.connectPorts({ deviceAId: 'pc-desk', deviceBId: 'srv-ticket' });
    const p3 = direct.sendPing('pc-desk', '10.20.1.10', 56);
    direct.advanceTo(3_500);
    const r3 = direct.getProbes().find((p) => p.probeId === p3);
    expect(r3?.success).toBe(false);
    expect(r3?.dropReason).toBe('ARP_UNRESOLVED');
  });

  it('models bottleneck queueing drops, catches bufferbloat, and passes after bandwidth upgrade', () => {
    // Starting broken topology + Library uplink wired, leaving 1 Mbps bottleneck
    const sim = new NetworkSimulator(createFestivalMissionTopology());
    sim.connectPorts({ deviceAId: 'sw-lib', deviceBId: 'rtr-core', bandwidthBps: 100_000_000 });
    const bottleneckTopo = sim.getTopology();

    const failRes = evaluateStage('stage-bottleneck', bottleneckTopo, {
      hasInspectedTrace: true,
      hasSentHttps: true,
      stage4FaultApplied: false,
    });
    expect(failRes.passed).toBe(false);
    expect(failRes.headline.toLowerCase()).toContain('congested');

    // Raising only queue limit to 64 packets at 1 Mbps causes bufferbloat (> 80 ms RTT)
    const bloatSim = new NetworkSimulator(bottleneckTopo);
    bloatSim.setLinkQueueCapacity('link-core-eng', 64);
    const bloatRes = evaluateStage('stage-bottleneck', bloatSim.getTopology(), {
      hasInspectedTrace: true,
      hasSentHttps: true,
      stage4FaultApplied: false,
    });
    expect(bloatRes.passed).toBe(false);

    // Upgrading capacity to 10 Mbps passes cleanly with low loss and RTT
    const fixedSim = new NetworkSimulator(bottleneckTopo);
    fixedSim.setLinkBandwidth('link-core-eng', 10_000_000);
    const passRes = evaluateStage('stage-bottleneck', fixedSim.getTopology(), {
      hasInspectedTrace: true,
      hasSentHttps: true,
      stage4FaultApplied: false,
    });
    expect(passRes.passed).toBe(true);
  });

  it('produces identical engine results regardless of playback speed granularity', () => {
    const runWithSpeed = (speed: 0.1 | 0.25 | 1 | 2, totalVirtualMs: number) => {
      const sim = new NetworkSimulator(createWorkingExampleTopology());
      const playback = new PlaybackController(sim);
      playback.setSpeed(speed);

      sim.sendPing('pc-desk', '10.20.1.10', 56, 'spd-ping');
      sim.startTrafficFlow({ ...FESTIVAL_STREAM_CONFIG });

      // Step using real-frame delta of 16 ms until virtual clock reaches totalVirtualMs
      let guard = 0;
      while (sim.getVirtualTimeMs() < totalVirtualMs && guard < 20_000) {
        playback.tick(0.016);
        guard += 1;
      }
      // Align exact endpoint
      const snap = sim.getSnapshot(50);
      const ping = snap.probes.find((p) => p.probeId === 'spd-ping');
      return {
        deliveredWire: snap.metrics.cumulativeWireBytesDelivered,
        deliveredPayload: snap.metrics.cumulativePayloadBytesDelivered,
        deliveredPackets: snap.metrics.totalPacketsDelivered,
        droppedPackets: snap.metrics.totalPacketsDropped,
        events: snap.metrics.totalEventsProcessed,
        pingRttMs: ping?.rttMs,
      };
    };

    const runFixedStep = (chunkMs: number, targetMs: number) => {
      const sim = new NetworkSimulator(createWorkingExampleTopology());
      sim.sendPing('pc-desk', '10.20.1.10', 56, 'spd-ping');
      sim.startTrafficFlow({ ...FESTIVAL_STREAM_CONFIG });
      let t = 0;
      while (t < targetMs) {
        t = Math.min(targetMs, t + chunkMs);
        sim.advanceTo(t);
      }
      const snap = sim.getSnapshot(50);
      const ping = snap.probes.find((p) => p.probeId === 'spd-ping');
      return {
        deliveredWire: snap.metrics.cumulativeWireBytesDelivered,
        deliveredPayload: snap.metrics.cumulativePayloadBytesDelivered,
        deliveredPackets: snap.metrics.totalPacketsDelivered,
        droppedPackets: snap.metrics.totalPacketsDropped,
        events: snap.metrics.totalEventsProcessed,
        pingRttMs: ping?.rttMs,
      };
    };

    const slow = runFixedStep(1, 2_000);
    const mid = runFixedStep(16, 2_000);
    const fast = runFixedStep(2_000, 2_000);

    expect(slow).toEqual(mid);
    expect(mid).toEqual(fast);

    // Also smoke-test PlaybackController itself doesn't break RTT
    const pbSlow = runWithSpeed(0.25, 1_000);
    const pbFast = runWithSpeed(1, 1_000);
    expect(pbSlow.pingRttMs).toBeCloseTo(pbFast.pingRttMs ?? -1, 6);
  });

  it('passes Stage 4 with an alternate valid bypass switch topology while primary trunk remains cut', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology());
    // Cut the original trunk link and leave it DOWN!
    sim.setLinkUp('link-core-eng', false);

    // Build an alternate valid path: Core Router -> new Switch -> Eng Lab Switch at 10 Mbps
    const bypass = sim.addDevice({
      name: 'Bypass Switch',
      type: 'switch',
      position: { x: 3.2, y: 0, z: -4.2 },
    });
    const l1 = sim.connectPorts({
      deviceAId: 'rtr-core',
      portAId: 'eth1',
      deviceBId: bypass.id,
      bandwidthBps: 10_000_000,
    });
    expect(l1.ok).toBe(false); // Correctly refuses already-occupied eth1

    // Unplug the damaged cable from eth1 and route through the brand-new Bypass Switch!
    sim.disconnectLink('link-core-eng');
    const c1 = sim.connectPorts({
      deviceAId: 'rtr-core',
      portAId: 'eth1',
      deviceBId: bypass.id,
      bandwidthBps: 10_000_000,
    });
    const c2 = sim.connectPorts({
      deviceAId: bypass.id,
      deviceBId: 'sw-eng',
      bandwidthBps: 10_000_000,
    });
    expect(c1.ok).toBe(true);
    expect(c2.ok).toBe(true);

    // Also replace Quad Hub wiring by plugging Ticket Desk straight to Library Switch (alternate L2!)
    const deskLinks = sim.getTopology().links.filter((l) => l.a.deviceId === 'pc-desk' || l.b.deviceId === 'pc-desk');
    for (const l of deskLinks) sim.disconnectLink(l.id);
    const directToSw = sim.connectPorts({
      deviceAId: 'pc-desk',
      deviceBId: 'sw-lib',
      bandwidthBps: 100_000_000,
    });
    expect(directToSw.ok).toBe(true);

    const res = evaluateStage('stage-repair', sim.getTopology(), {
      hasInspectedTrace: true,
      hasSentHttps: true,
      stage4FaultApplied: true,
    });
    expect(res.passed).toBe(true);
  });

  it('keeps HTTPS teaching-model plaintext visible only at endpoints and opaque in transit', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology());
    sim.sendHttpModelCheck('pc-desk', MISSION_TARGET.serverIp);
    sim.advanceTo(2_000);

    const trace = sim.getFullTrace().filter((e) => e.protocol === 'HTTPS_MODEL');
    const endpointEvent = trace.find((e) => e.isEndpointView && e.kind === 'DELIVERED');
    const transitEvent = trace.find((e) => !e.isEndpointView && e.kind === 'TX_START');

    expect(endpointEvent?.app?.isEncryptedTeachingModel).toBe(true);
    expect(endpointEvent?.app?.endpointPlaintext).toBeTruthy();
    expect(transitEvent?.isEndpointView).toBe(false);
    expect(transitEvent?.app?.inTransitView).toContain('opaque');
  });

  it('round-trips topology JSON cleanly with validation', () => {
    const topo = createWorkingExampleTopology();
    const json = serializeTopologyToJson(topo);
    const parsed = parseTopologyFromJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.topology.devices.length).toBe(topo.devices.length);
      expect(parsed.topology.links.length).toBe(topo.links.length);
    }
    const bad = parseTopologyFromJson('{"schemaVersion":99}');
    expect(bad.ok).toBe(false);

    // Verify new optional fields round-trip on campus-defense and dns-dhcp-lab
    const defenseTopo = createWorkingExampleTopology('campus-defense');
    const defParsed = parseTopologyFromJson(serializeTopologyToJson(defenseTopo));
    expect(defParsed.ok).toBe(true);
    if (defParsed.ok) {
      const fw = defParsed.topology.devices.find((d) => d.id === 'fw-edge');
      const ap = defParsed.topology.devices.find((d) => d.id === 'ap-quad');
      const rtr = defParsed.topology.devices.find((d) => d.id === 'rtr-core');
      expect(fw?.aclRules?.length).toBeGreaterThan(0);
      expect(ap?.wifiRadius).toBe(9.0);
      expect(rtr?.staticRoutes?.length).toBeGreaterThan(0);
    }
  });
});

describe('Expanded campus & protocol engines (DNS, DHCP, Firewall, Wi-Fi, Static Routes)', () => {
  it('defines 8 campaign missions (21 stages total) and at least 22 campus build pads', () => {
    expect(CAMPAIGN_MISSIONS.length).toBe(8);
    const totalStages = CAMPAIGN_MISSIONS.reduce((sum, m) => sum + m.stages.length, 0);
    expect(totalStages).toBe(21);
    expect(BUILD_PADS.length).toBeGreaterThanOrEqual(22);
    for (const pad of BUILD_PADS) {
      expect(pad.x).toBeGreaterThanOrEqual(-22);
      expect(pad.x).toBeLessThanOrEqual(22);
      expect(pad.z).toBeGreaterThanOrEqual(-12);
      expect(pad.z).toBeLessThanOrEqual(12);
    }
  });

  it('resolves existing DNS records and returns NXDOMAIN for missing hostnames', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology('dns-dhcp-lab'));
    const okId = sim.sendDnsLookup('pc-lib', '10.20.1.53', 'tickets.festival.edu');
    const missId = sim.sendDnsLookup('pc-lib', '10.20.1.53', 'missing.festival.edu');
    sim.advanceTo(3_000);

    const okProbe = sim.getProbes().find((p) => p.probeId === okId);
    const missProbe = sim.getProbes().find((p) => p.probeId === missId);
    expect(okProbe?.success).toBe(true);
    expect(okProbe?.resolvedIp).toBe('10.20.1.10');
    expect(missProbe?.success).toBe(false);
    expect(missProbe?.resolvedIp).toBeUndefined();
  });

  it('acquires a DHCP DORA lease assigning IPv4 and default gateway to a blank client', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology('dns-dhcp-lab'));
    const beforeGuest = sim.getTopology().devices.find((d) => d.id === 'pc-guest');
    expect(beforeGuest?.interfaces.length).toBe(0);

    const dhcpId = sim.requestDhcpLease('pc-guest');
    sim.advanceTo(3_000);

    const probe = sim.getProbes().find((p) => p.probeId === dhcpId);
    expect(probe?.success).toBe(true);
    expect(probe?.assignedIp).toBe('10.10.1.100');

    const afterGuest = sim.getTopology().devices.find((d) => d.id === 'pc-guest');
    expect(afterGuest?.interfaces[0]?.ip).toBe('10.10.1.100');
    expect(afterGuest?.interfaces[0]?.defaultGateway).toBe('10.10.1.1');

    const leases = sim.getDhcpLeases();
    expect(leases['dhcp-lib']?.length).toBe(1);
    expect(leases['dhcp-lib']?.[0]?.ip).toBe('10.10.1.100');
  });

  it('enforces Firewall ACL_DENY on TCP:22 while allowing TCP:443', () => {
    const sim = new NetworkSimulator(createWorkingExampleTopology('campus-defense'));
    const sshId = sim.sendTcpPortProbe('pc-dorm', '10.20.1.10', 22, 'SSH test');
    const httpsId = sim.sendTcpPortProbe('pc-dorm', '10.20.1.10', 443, 'HTTPS test');
    sim.advanceTo(4_000);

    const ssh = sim.getProbes().find((p) => p.probeId === sshId);
    const https = sim.getProbes().find((p) => p.probeId === httpsId);
    expect(ssh?.success).toBe(false);
    expect(ssh?.dropReason).toBe('ACL_DENY');
    expect(ssh?.blockedByAclRule).toBeTruthy();
    expect(https?.success).toBe(true);
  });

  it('drops Wi-Fi AP traffic with OUT_OF_RANGE when outside radius and delivers when in range', () => {
    const outSim = new NetworkSimulator(createMissionTopology('campus-defense'));
    const outId = outSim.sendPing('pc-scan', '10.20.1.10', 56);
    outSim.advanceTo(3_500);
    const outProbe = outSim.getProbes().find((p) => p.probeId === outId);
    expect(outProbe?.success).toBe(false);
    expect(outProbe?.dropReason).toBe('OUT_OF_RANGE');

    outSim.setWifiRadius('ap-quad', 18);
    const inId = outSim.sendPing('pc-scan', '10.20.1.10', 56);
    outSim.advanceTo(7_000);
    const inProbe = outSim.getProbes().find((p) => p.probeId === inId);
    expect(inProbe?.success).toBe(true);
  });

  it('supports static-route multi-router forwarding (NO_ROUTE -> delivered after adding route)', () => {
    const sim = new NetworkSimulator(createMissionTopology('campus-defense'));
    const failId = sim.sendPing('pc-dorm', '10.20.1.10', 56);
    sim.advanceTo(3_500);
    const failProbe = sim.getProbes().find((p) => p.probeId === failId);
    expect(failProbe?.success).toBe(false);
    expect(failProbe?.dropReason).toBe('NO_ROUTE');

    const added = sim.addStaticRoute('rtr-core', {
      prefix: '10.30.1.0',
      prefixLength: 24,
      nextHopIp: '10.40.1.2',
      egressPortId: 'eth2',
    });
    expect(added.ok).toBe(true);

    const passId = sim.sendPing('pc-dorm', '10.20.1.10', 56);
    sim.advanceTo(7_000);
    const passProbe = sim.getProbes().find((p) => p.probeId === passId);
    expect(passProbe?.success).toBe(true);
    expect(passProbe?.sawRouterHop).toBe(true);
  });
});

describe('Campaign mission graders (Missions 2, 3, and 4)', () => {
  it('grades Mission 2 (dns-dhcp-lab) fail on start and pass after player fixes', () => {
    const startTopo = createMissionTopology('dns-dhcp-lab');
    expect(evaluateStage('dns-wire-dhcp', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('dns-add-record', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('dns-resolve-reach', startTopo, EMPTY_EVIDENCE).passed).toBe(false);

    const sim = new NetworkSimulator(startTopo);
    expect(sim.connectPorts({ deviceAId: 'pc-guest', deviceBId: 'sw-lib' }).ok).toBe(true);
    expect(evaluateStage('dns-wire-dhcp', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('dns-add-record', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(false);

    expect(sim.addDnsRecord('dns-core', 'tickets.festival.edu', '10.20.1.10').ok).toBe(true);
    expect(evaluateStage('dns-add-record', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('dns-resolve-reach', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);

    const exTopo = createWorkingExampleTopology('dns-dhcp-lab');
    expect(evaluateStage('dns-wire-dhcp', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('dns-add-record', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('dns-resolve-reach', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
  });

  it('grades Mission 3 (hub-loop-storm) fail on loop/hub flood and pass on clean switch unicast', () => {
    const startTopo = createMissionTopology('hub-loop-storm');
    expect(evaluateStage('loop-break', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('loop-replace-hub', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('loop-verify-unicast', startTopo, EMPTY_EVIDENCE).passed).toBe(false);

    // Breaking only the loop passes stage 1, but hub flooding still fails stages 2 & 3!
    const brokenLoop = new NetworkSimulator(startTopo);
    brokenLoop.disconnectLink('hl-loop-cable');
    expect(evaluateStage('loop-break', brokenLoop.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('loop-replace-hub', brokenLoop.getTopology(), EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('loop-verify-unicast', brokenLoop.getTopology(), EMPTY_EVIDENCE).passed).toBe(false);

    const exTopo = createWorkingExampleTopology('hub-loop-storm');
    expect(evaluateStage('loop-break', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('loop-replace-hub', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('loop-verify-unicast', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
  });

  it('grades Mission 4 (campus-defense) fail on start and pass after route, ACL, and Wi-Fi fixes', () => {
    const startTopo = createMissionTopology('campus-defense');
    expect(evaluateStage('defense-static-route', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('defense-firewall-acl', startTopo, EMPTY_EVIDENCE).passed).toBe(false);
    expect(evaluateStage('defense-wifi-range', startTopo, EMPTY_EVIDENCE).passed).toBe(false);

    const sim = new NetworkSimulator(startTopo);
    expect(
      sim.addStaticRoute('rtr-core', {
        prefix: '10.30.1.0',
        prefixLength: 24,
        nextHopIp: '10.40.1.2',
        egressPortId: 'eth2',
      }).ok,
    ).toBe(true);
    expect(evaluateStage('defense-static-route', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('defense-firewall-acl', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(false);

    sim.toggleAclRule('fw-edge', 'acl-ssh-dorms', true);
    expect(evaluateStage('defense-firewall-acl', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('defense-wifi-range', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(false);

    sim.setWifiRadius('ap-quad', 16);
    expect(evaluateStage('defense-wifi-range', sim.getTopology(), EMPTY_EVIDENCE).passed).toBe(true);

    const exTopo = createWorkingExampleTopology('campus-defense');
    expect(evaluateStage('defense-static-route', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('defense-firewall-acl', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
    expect(evaluateStage('defense-wifi-range', exTopo, EMPTY_EVIDENCE).passed).toBe(true);
  });
});
