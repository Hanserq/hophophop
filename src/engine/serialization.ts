import { isValidIpv4 } from './ip.ts';
import { Topology } from './model.ts';

export function serializeTopologyToJson(topology: Topology): string {
  return JSON.stringify(topology, null, 2);
}

export function parseTopologyFromJson(raw: string): { ok: true; topology: Topology } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Topology JSON must be an object.' };
  }
  const obj = parsed as Partial<Topology>;
  if (obj.schemaVersion !== 1) {
    return { ok: false, error: 'Unsupported schemaVersion (expected 1).' };
  }
  if (!Array.isArray(obj.devices) || !Array.isArray(obj.links)) {
    return { ok: false, error: 'Topology must contain devices[] and links[] arrays.' };
  }
  const deviceIds = new Set<string>();
  const devicePorts = new Map<string, Set<string>>();
  for (const dev of obj.devices) {
    if (!dev.id || !dev.name || !dev.type || !Array.isArray(dev.ports)) {
      return { ok: false, error: `Device entry is missing required fields (id/name/type/ports).` };
    }
    if (deviceIds.has(dev.id)) {
      return { ok: false, error: `Duplicate device id: ${dev.id}` };
    }
    deviceIds.add(dev.id);
    const portIds = new Set<string>();
    for (const port of dev.ports) {
      if (!port?.id || typeof port.id !== 'string') {
        return { ok: false, error: `Device ${dev.id} has a port missing id.` };
      }
      if (portIds.has(port.id)) {
        return { ok: false, error: `Duplicate port id "${port.id}" on device ${dev.id}.` };
      }
      portIds.add(port.id);
    }
    devicePorts.set(dev.id, portIds);
    for (const iface of dev.interfaces ?? []) {
      if (!iface?.portId || !portIds.has(iface.portId)) {
        return { ok: false, error: `Interface references unknown port "${iface?.portId}" on device ${dev.id}.` };
      }
      if (!isValidIpv4(iface.ip)) {
        return { ok: false, error: `Invalid IPv4 "${iface.ip}" on device ${dev.id}.` };
      }
      if (!Number.isInteger(iface.prefixLength) || iface.prefixLength < 0 || iface.prefixLength > 32) {
        return { ok: false, error: `Invalid CIDR prefixLength "${iface.prefixLength}" on device ${dev.id}:${iface.portId} (expected integer 0..32).` };
      }
      if (iface.defaultGateway !== undefined && iface.defaultGateway !== '' && !isValidIpv4(iface.defaultGateway)) {
        return { ok: false, error: `Invalid defaultGateway "${iface.defaultGateway}" on device ${dev.id}:${iface.portId}.` };
      }
    }
    if (dev.staticRoutes !== undefined) {
      if (!Array.isArray(dev.staticRoutes)) {
        return { ok: false, error: `Device ${dev.id} staticRoutes must be an array.` };
      }
      for (const route of dev.staticRoutes) {
        if (!route?.id || !isValidIpv4(route.prefix)) {
          return { ok: false, error: `Invalid static route prefix on device ${dev.id}.` };
        }
        if (!Number.isInteger(route.prefixLength) || route.prefixLength < 0 || route.prefixLength > 32) {
          return { ok: false, error: `Invalid static route prefixLength on device ${dev.id}.` };
        }
        if (route.nextHopIp && !isValidIpv4(route.nextHopIp)) {
          return { ok: false, error: `Invalid static route nextHopIp "${route.nextHopIp}" on device ${dev.id}.` };
        }
        if (!route.egressPortId || !portIds.has(route.egressPortId)) {
          return { ok: false, error: `Static route ${route.id} on device ${dev.id} references unknown egressPortId "${route.egressPortId}".` };
        }
      }
    }
    if (dev.wifiRadius !== undefined && (!Number.isFinite(dev.wifiRadius) || dev.wifiRadius <= 0)) {
      return { ok: false, error: `Invalid wifiRadius on device ${dev.id}.` };
    }
    if (dev.dnsRecords !== undefined) {
      if (!Array.isArray(dev.dnsRecords)) {
        return { ok: false, error: `Device ${dev.id} dnsRecords must be an array.` };
      }
      for (const rec of dev.dnsRecords) {
        if (!rec?.hostname || typeof rec.hostname !== 'string' || !isValidIpv4(rec.ip)) {
          return { ok: false, error: `Invalid DNS record on device ${dev.id}.` };
        }
      }
    }
    if (dev.dhcpPool !== undefined) {
      const p = dev.dhcpPool;
      if (!p || !isValidIpv4(p.startIp) || !isValidIpv4(p.endIp) || !isValidIpv4(p.gateway)) {
        return { ok: false, error: `Invalid dhcpPool IPv4 configuration on device ${dev.id}.` };
      }
      if (p.dnsIp && !isValidIpv4(p.dnsIp)) {
        return { ok: false, error: `Invalid dhcpPool dnsIp "${p.dnsIp}" on device ${dev.id}.` };
      }
      if (!Number.isInteger(p.prefixLength) || p.prefixLength < 1 || p.prefixLength > 30) {
        return { ok: false, error: `Invalid dhcpPool prefixLength on device ${dev.id}.` };
      }
    }
    if (dev.aclRules !== undefined) {
      if (!Array.isArray(dev.aclRules)) {
        return { ok: false, error: `Device ${dev.id} aclRules must be an array.` };
      }
      const validProtos = new Set(['ANY', 'ICMP', 'TCP_MODEL', 'UDP', 'DNS']);
      for (const rule of dev.aclRules) {
        if (!rule?.id || (rule.action !== 'allow' && rule.action !== 'deny')) {
          return { ok: false, error: `Invalid ACL rule on device ${dev.id}.` };
        }
        if (!isValidIpv4(rule.srcPrefix) || !isValidIpv4(rule.dstPrefix)) {
          return { ok: false, error: `Invalid ACL rule prefix IPv4 on device ${dev.id}.` };
        }
        if (
          !Number.isInteger(rule.srcPrefixLength) ||
          rule.srcPrefixLength < 0 ||
          rule.srcPrefixLength > 32 ||
          !Number.isInteger(rule.dstPrefixLength) ||
          rule.dstPrefixLength < 0 ||
          rule.dstPrefixLength > 32
        ) {
          return { ok: false, error: `Invalid ACL rule prefixLength on device ${dev.id}.` };
        }
        if (!validProtos.has(rule.protocol)) {
          return { ok: false, error: `Invalid ACL rule protocol "${rule.protocol}" on device ${dev.id}.` };
        }
        if (rule.dstPort !== undefined && (!Number.isInteger(rule.dstPort) || rule.dstPort < 1 || rule.dstPort > 65535)) {
          return { ok: false, error: `Invalid ACL rule dstPort on device ${dev.id}.` };
        }
        if (typeof rule.enabled !== 'boolean') {
          return { ok: false, error: `ACL rule ${rule.id} on device ${dev.id} must have boolean enabled.` };
        }
      }
    }
  }
  const linkIds = new Set<string>();
  for (const link of obj.links) {
    if (!link.id || !link.a?.deviceId || !link.a?.portId || !link.b?.deviceId || !link.b?.portId) {
      return { ok: false, error: `Link entry is missing endpoint data.` };
    }
    if (linkIds.has(link.id)) {
      return { ok: false, error: `Duplicate link id: ${link.id}` };
    }
    linkIds.add(link.id);
    if (!deviceIds.has(link.a.deviceId) || !deviceIds.has(link.b.deviceId)) {
      return { ok: false, error: `Link ${link.id} references an unknown device.` };
    }
    if (!devicePorts.get(link.a.deviceId)?.has(link.a.portId)) {
      return { ok: false, error: `Link ${link.id} references unknown port "${link.a.portId}" on device ${link.a.deviceId}.` };
    }
    if (!devicePorts.get(link.b.deviceId)?.has(link.b.portId)) {
      return { ok: false, error: `Link ${link.id} references unknown port "${link.b.portId}" on device ${link.b.deviceId}.` };
    }
    if (!Number.isFinite(link.bandwidthBps) || link.bandwidthBps <= 0) {
      return { ok: false, error: `Link ${link.id} has invalid bandwidthBps.` };
    }
  }
  return { ok: true, topology: obj as Topology };
}

export function encodeTopologyToHash(topology: Topology): string {
  const json = JSON.stringify(topology);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return `#topo=${encodeURIComponent(btoa(binary))}`;
}

export function decodeTopologyFromHash(hash: string): Topology | null {
  if (!hash.startsWith('#topo=')) return null;
  try {
    const encoded = decodeURIComponent(hash.slice(6));
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const res = parseTopologyFromJson(json);
    return res.ok ? res.topology : null;
  } catch {
    return null;
  }
}
