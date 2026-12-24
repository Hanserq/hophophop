import type { TraceEvent, ProbeResult } from './model.ts';
import type { NetworkSimulator } from './simulator.ts';
import { isSameSubnet, isValidIpv4, networkAddress, ipv4ToInt, prefixToMaskInt } from './ip.ts';

export class Capture {
  running = false;
  rows: TraceEvent[] = [];
  discarded = 0;
  clear() {
    this.rows = [];
    this.discarded = 0;
  }
  observe(event: TraceEvent) {
    if (!this.running) return;
    this.rows.push(event);
    if (this.rows.length > 1000) {
      this.rows.shift();
      this.discarded++;
    }
  }
}

export function matches(e: TraceEvent, query: string) {
  const src = [e.ip?.srcIp, e.frame.srcMac, e.fromDeviceId];
  const dst = [e.ip?.dstIp, e.frame.dstMac, e.toDeviceId];
  const fields = new Map([
    ['src', src],
    ['dst', dst],
    ['addr', [...src, ...dst]],
    ['protocol', [e.protocol, e.transport.kind]],
    ['event', [e.kind, e.dropReason]],
    ['link', [e.linkId]],
    ['device', [e.deviceId]],
    ['packet', [e.packetId]],
    ['probe', [e.probeId]],
  ]);
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((term) => {
      const [key, value] = term.split('=');
      if (value === undefined)
        return [...fields.values()].flat().some((v) => v?.toLowerCase().includes(term));
      return (
        term.split('=').length === 2 && !!value && fields.get(key)?.some((v) => v?.toLowerCase() === value)
      );
    });
}

const help =
  'show | ipconfig | ifconfig | arp | route | status | mac\nping IP | traceroute IP (observed echo path + TTL)\nset gateway PORT IP|none\nlink LINK_ID up|down';
const ipv4 = (ip: string) => /^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(ip) && isValidIpv4(ip);
export interface Reply {
  message: string;
  probe?: string;
  path?: boolean;
}

export function command(sim: NetworkSimulator, id: string, text: string): Reply {
  const dev = sim.getDevice(id);
  if (!dev) return { message: 'Select a device.' };
  const parts = text.trim().split(/\s+/);
  const [verb, arg, port, ip] = parts;
  const snap = sim.getSnapshot(1);
  const links = snap.topology.links.filter((l) => l.a.deviceId === id || l.b.deviceId === id);
  const lines = (rows: string[]) => ({ message: rows.join('\n') || 'No entries.' });
  if (parts.length === 1) {
    switch (verb.toLowerCase()) {
      case 'help':
        return { message: help };
      case 'show':
      case 'ifconfig':
      case 'ipconfig':
        return lines([
          dev.name + ' · ' + dev.type,
          ...dev.ports.map((p) => {
            const i = dev.interfaces.find((x) => x.portId === p.id);
            return (
              p.id +
              ' ' +
              p.mac +
              (i ? ' ' + i.ip + '/' + i.prefixLength + ' gateway ' + (i.defaultGateway || '—') : '')
            );
          }),
        ]);
      case 'arp':
        return lines((snap.arpTables[id] ?? []).map((e) => [e.ip, e.mac, e.portId].join(' ')));
      case 'mac':
        return lines((snap.macTables[id] ?? []).map((e) => e.mac + ' → ' + e.portId));
      case 'route':
        return lines([
          ...dev.interfaces.filter((i) => i.defaultGateway).map((i) => 'default via ' + i.defaultGateway),
          ...(snap.routingTables[id] ?? []).map(
            (r) =>
              r.prefix + '/' + r.prefixLength + ' via ' + (r.nextHopIp || 'connected') + ' ' + r.egressPortId,
          ),
        ]);
      case 'status':
        return lines(
          links.map((l) =>
            [l.id, l.a.deviceId, '↔', l.b.deviceId, l.up ? 'UP' : 'DOWN', l.bandwidthBps, 'bps'].join(' '),
          ),
        );
    }
  }
  if (parts.length === 2 && ['ping', 'traceroute'].includes(verb)) {
    if (!ipv4(arg)) return { message: 'Expected dotted decimal IPv4.' };
    if (!dev.interfaces.length || ['router', 'firewall', 'switch', 'ap', 'hub'].includes(dev.type))
      return { message: 'Choose an endpoint with an IPv4 interface.' };
    const probe = sim.sendPing(id, arg);
    return { message: probe, probe, path: verb === 'traceroute' };
  }
  if (verb === 'set' && arg === 'gateway' && parts.length === 4) {
    const i = dev.interfaces.find((x) => x.portId === port);
    if (!i || !['pc', 'server', 'dns', 'dhcp'].includes(dev.type))
      return { message: 'Expected configured host port. Try show.' };
    if (
      ip !== 'none' &&
      (!ipv4(ip) ||
        ip === i.ip ||
        !isSameSubnet(i.ip, ip, i.prefixLength) ||
        networkAddress(ip, i.prefixLength) === ip ||
        (ipv4ToInt(ip) | prefixToMaskInt(i.prefixLength)) === -1)
    )
      return { message: 'Use another unicast address on this subnet or none.' };
    const result = sim.configureInterface(id, port, { ...i, defaultGateway: ip === 'none' ? undefined : ip });
    return { message: result.ok ? 'Gateway updated. Verify with ping.' : result.error! };
  }
  if (
    verb === 'link' &&
    parts.length === 3 &&
    links.some((l) => l.id === arg) &&
    ['up', 'down'].includes(port)
  ) {
    return { message: sim.setLinkUp(arg, port === 'up') ? arg + ' ' + port : 'Link unavailable.' };
  }
  return { message: 'Unknown command or arguments. Try help.' };
}

export function evidence(p: ProbeResult, events: TraceEvent[], path: boolean) {
  const result = p.success
    ? 'Reply · RTT ' + p.rttMs?.toFixed(3) + ' ms'
    : p.dropReason || p.failureSummary || 'Pending · step or resume playback';
  if (!path) return result;
  const hops = events.filter(
    (e) =>
      e.probeId === p.probeId &&
      e.transport.icmpType === 'ECHO_REQUEST' &&
      ['GENERATED', 'RX_ARRIVE', 'FORWARD_ROUTE', 'DROPPED'].includes(e.kind),
  );
  return [
    result,
    'Recent outbound observations (one echo)',
    ...hops.map((e) => e.timeMs.toFixed(3) + ' ms ' + e.deviceId + ' ' + e.kind + ' TTL ' + e.ip?.ttl),
  ].join('\n');
}
