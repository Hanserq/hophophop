import { InterfaceConfig, RoutingTableEntry, StaticRoute } from './model.ts';

export const BROADCAST_MAC = 'ff:ff:ff:ff:ff:ff';

export function ipv4ToInt(ip: string): number {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) {
    throw new Error(`Invalid IPv4 address: ${ip}`);
  }
  let result = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) {
      throw new Error(`Invalid IPv4 octet "${part}" in ${ip}`);
    }
    result = ((result << 8) | n) >>> 0;
  }
  return result >>> 0;
}

export function intToIpv4(num: number): string {
  const u = num >>> 0;
  return `${(u >>> 24) & 255}.${(u >>> 16) & 255}.${(u >>> 8) & 255}.${u & 255}`;
}

export function prefixToMaskInt(prefixLength: number): number {
  if (prefixLength <= 0) return 0;
  if (prefixLength >= 32) return 0xffffffff >>> 0;
  return (0xffffffff << (32 - prefixLength)) >>> 0;
}

export function networkAddress(ip: string, prefixLength: number): string {
  const mask = prefixToMaskInt(prefixLength);
  return intToIpv4((ipv4ToInt(ip) & mask) >>> 0);
}

export function isValidIpv4(ip: string): boolean {
  try {
    ipv4ToInt(ip);
    return true;
  } catch {
    return false;
  }
}

export function isSameSubnet(ipA: string, ipB: string, prefixLength: number): boolean {
  if (!isValidIpv4(ipA) || !isValidIpv4(ipB)) return false;
  const mask = prefixToMaskInt(prefixLength);
  return ((ipv4ToInt(ipA) & mask) >>> 0) === ((ipv4ToInt(ipB) & mask) >>> 0);
}

export function matchesPrefix(ip: string, prefix: string, prefixLength: number): boolean {
  if (!isValidIpv4(ip) || !isValidIpv4(prefix)) return false;
  const mask = prefixToMaskInt(prefixLength);
  return ((ipv4ToInt(ip) & mask) >>> 0) === ((ipv4ToInt(prefix) & mask) >>> 0);
}

export function buildRoutingTable(
  interfaces: InterfaceConfig[],
  staticRoutes: StaticRoute[] = [],
): RoutingTableEntry[] {
  const entries: RoutingTableEntry[] = interfaces.map((iface) => ({
    prefix: networkAddress(iface.ip, iface.prefixLength),
    prefixLength: iface.prefixLength,
    nextHopIp: null,
    egressPortId: iface.portId,
    source: 'connected',
  }));
  for (const r of staticRoutes) {
    entries.push({
      prefix: networkAddress(r.prefix, r.prefixLength),
      prefixLength: r.prefixLength,
      nextHopIp: r.nextHopIp ?? null,
      egressPortId: r.egressPortId,
      source: 'static',
    });
  }
  entries.sort((a, b) => {
    if (b.prefixLength !== a.prefixLength) return b.prefixLength - a.prefixLength;
    return a.source === 'connected' ? -1 : 1;
  });
  return entries;
}

export function lookupLongestPrefix(
  table: RoutingTableEntry[],
  dstIp: string,
): RoutingTableEntry | undefined {
  let best: RoutingTableEntry | undefined;
  for (const entry of table) {
    if (!matchesPrefix(dstIp, entry.prefix, entry.prefixLength)) continue;
    if (!best || entry.prefixLength > best.prefixLength) {
      best = entry;
    }
  }
  return best;
}

export function formatBps(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return '0 bps';
  if (bps >= 1_000_000_000) return `${(bps / 1_000_000_000).toFixed(bps >= 10_000_000_000 ? 0 : 2)} Gbps`;
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(bps >= 100_000_000 ? 0 : bps >= 10_000_000 ? 1 : 2)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(bps >= 100_000 ? 0 : 1)} kbps`;
  return `${Math.round(bps)} bps`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

export function formatMs(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 10) return `${ms.toFixed(1)} ms`;
  return `${ms.toFixed(2)} ms`;
}

export function generateMac(seedIndex: number): string {
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  const b4 = (seedIndex >>> 8) & 0xff;
  const b5 = seedIndex & 0xff;
  // Locally administered unicast MAC prefix 02:48:4f ("HO")
  return `02:48:4f:00:${hex(b4)}:${hex(b5)}`;
}
