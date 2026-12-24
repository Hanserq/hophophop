import { useEffect, useState } from 'react';
import {
  Activity,
  ChevronRight,
  Globe,
  Lock,
  Plus,
  Radio,
  Scissors,
  Search,
  Send,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  Unplug,
  Wifi,
  Wrench,
} from 'lucide-react';
import { formatBps, formatBytes, formatMs } from '../engine/ip.ts';
import {
  AclRule,
  DeviceNode,
  EngineSnapshot,
  LayerName,
  Link,
  TraceEvent,
  WIRE_CONSTANTS,
} from '../engine/model.ts';
import { SelectionState } from '../scene/campusScene.ts';
import { Lab } from './Lab.tsx';
import type { NetworkSimulator } from '../engine/simulator.ts';
import type { ChallengeInstance } from '../engine/challengeSandbox.ts';
import { LayerStackPanel } from './LayerStackPanel.tsx';

export type InspectorTab = 'inspect' | 'trace' | 'metrics' | 'lab';

const BANDWIDTH_PRESETS = [
  { label: '1 Mbps', bps: 1_000_000 },
  { label: '5 Mbps', bps: 5_000_000 },
  { label: '10 Mbps', bps: 10_000_000 },
  { label: '100 Mbps', bps: 100_000_000 },
  { label: '1 Gbps', bps: 1_000_000_000 },
];

export function InspectorDrawer({
  sim, challenge, sync,
  snapshot,
  tab,
  onTabChange,
  selection,
  selectedTrace,
  onSelectTrace,
  onUpdateLink,
  onToggleLinkUp,
  onDisconnectLink,
  onUpdateInterface,
  onRemoveDevice,
  onPingFromDevice,
  onHttpsFromDevice,
  onSshFromDevice,
  onRequestDhcp,
  onDnsLookup,
  onAddStaticRoute,
  onRemoveStaticRoute,
  onAddDnsRecord,
  onRemoveDnsRecord,
  onAddAclRule,
  onToggleAclRule,
  onRemoveAclRule,
  onSetWifiRadius,
  onCollapse,
}: {
  snapshot: EngineSnapshot;
  sim: NetworkSimulator; challenge?: ChallengeInstance; sync: () => void;
  tab: InspectorTab;
  onTabChange: (t: InspectorTab) => void;
  selection: SelectionState | null;
  selectedTrace: TraceEvent | null;
  onSelectTrace: (ev: TraceEvent) => void;
  onUpdateLink: (linkId: string, patch: { bandwidthBps?: number; delayMs?: number; queuePackets?: number }) => void;
  onToggleLinkUp: (linkId: string, up: boolean) => void;
  onDisconnectLink: (linkId: string) => void;
  onUpdateInterface: (
    deviceId: string,
    portId: string,
    cfg: { ip: string; prefixLength: number; defaultGateway?: string },
  ) => void;
  onRemoveDevice: (deviceId: string) => void;
  onPingFromDevice: (deviceId: string) => void;
  onHttpsFromDevice: (deviceId: string) => void;
  onSshFromDevice: (deviceId: string) => void;
  onRequestDhcp: (deviceId: string) => void;
  onDnsLookup: (deviceId: string, hostname: string) => void;
  onAddStaticRoute: (
    deviceId: string,
    route: { prefix: string; prefixLength: number; nextHopIp?: string; egressPortId: string },
  ) => void;
  onRemoveStaticRoute: (deviceId: string, routeId: string) => void;
  onAddDnsRecord: (deviceId: string, hostname: string, ip: string) => void;
  onRemoveDnsRecord: (deviceId: string, hostname: string) => void;
  onAddAclRule: (deviceId: string, rule: Omit<AclRule, 'id'>) => void;
  onToggleAclRule: (deviceId: string, ruleId: string, enabled: boolean) => void;
  onRemoveAclRule: (deviceId: string, ruleId: string) => void;
  onSetWifiRadius: (deviceId: string, radius: number) => void;
  onCollapse: () => void;
}) {
  const [traceFilter, setTraceFilter] = useState<'all' | 'arp' | 'icmp' | 'https' | 'dns' | 'dhcp' | 'drops' | 'l2l3'>('all');

  const selectedDevice: DeviceNode | undefined =
    selection?.kind === 'device'
      ? snapshot.topology.devices.find((d) => d.id === selection.id)
      : undefined;

  const selectedLink: Link | undefined =
    selection?.kind === 'link'
      ? snapshot.topology.links.find((l) => l.id === selection.id)
      : undefined;

  const filteredTrace = [...snapshot.recentTrace]
    .reverse()
    .filter((ev) => {
      if (traceFilter === 'all') return true;
      if (traceFilter === 'arp') return ev.protocol === 'ARP';
      if (traceFilter === 'icmp') return ev.protocol === 'ICMP';
      if (traceFilter === 'https') return ev.protocol === 'HTTPS_MODEL';
      if (traceFilter === 'dns') return ev.protocol === 'DNS';
      if (traceFilter === 'dhcp') return ev.protocol === 'DHCP';
      if (traceFilter === 'drops') return ev.kind === 'DROPPED' || ev.kind === 'ACL_BLOCKED';
      return ev.kind === 'MAC_LEARN' || ev.kind === 'FORWARD_ROUTE' || ev.kind === 'FORWARD_FLOOD' || ev.kind === 'FORWARD_UNICAST';
    })
    .slice(0, 80);

  const devName = (id?: string) =>
    snapshot.topology.devices.find((d) => d.id === id)?.name ?? id ?? '—';

  return (
    <aside className="panel panel-right">
      <div className="panel-header">
        <div className="tabs" style={{ gridTemplateColumns: 'repeat(4, auto)', flex: 1, marginRight: '8px' }}>
          <button className={tab === 'inspect' ? 'active' : ''} onClick={() => onTabChange('inspect')}>
            Inspect
          </button>
          <button className={tab === 'trace' ? 'active' : ''} onClick={() => onTabChange('trace')}>
            Trace ({snapshot.totalTraceCount})
          </button>
          <button className={tab === 'metrics' ? 'active' : ''} onClick={() => onTabChange('metrics')}>
            Metrics
          </button>
          <button className={tab === 'lab' ? 'active' : ''} onClick={() => onTabChange('lab')}>Lab</button>
        </div>
        <button className="btn btn-icon btn-sm" onClick={onCollapse} title="Collapse inspector">
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="panel-body">
        <div hidden={tab !== 'lab'}><Lab key={sim.labSession} sim={sim} snapshot={snapshot} challenge={challenge} sync={sync} visible={tab === 'lab'} renderPacket={trace => <PacketInspector trace={trace} devName={devName} />} /></div>
        {tab === 'inspect' && (
          <>
            {selectedTrace && (selection?.kind === 'packet' || (!selectedDevice && !selectedLink)) && (
              <PacketInspector trace={selectedTrace} devName={devName} />
            )}

            {selectedDevice && (
              <DeviceInspector
                device={selectedDevice}
                snapshot={snapshot}
                onUpdateInterface={onUpdateInterface}
                onRemoveDevice={onRemoveDevice}
                onPingFromDevice={onPingFromDevice}
                onHttpsFromDevice={onHttpsFromDevice}
                onSshFromDevice={onSshFromDevice}
                onRequestDhcp={onRequestDhcp}
                onDnsLookup={onDnsLookup}
                onAddStaticRoute={onAddStaticRoute}
                onRemoveStaticRoute={onRemoveStaticRoute}
                onAddDnsRecord={onAddDnsRecord}
                onRemoveDnsRecord={onRemoveDnsRecord}
                onAddAclRule={onAddAclRule}
                onToggleAclRule={onToggleAclRule}
                onRemoveAclRule={onRemoveAclRule}
                onSetWifiRadius={onSetWifiRadius}
              />
            )}

            {selectedLink && (
              <LinkInspector
                link={selectedLink}
                snapshot={snapshot}
                onUpdateLink={onUpdateLink}
                onToggleLinkUp={onToggleLinkUp}
                onDisconnectLink={onDisconnectLink}
              />
            )}

            {!selectedDevice && !selectedLink && !selectedTrace && (
              <div className="card">
                <div className="card-title">Nothing selected</div>
                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.45 }}>
                  Click any <strong>device</strong>, <strong>cable</strong>, or moving <strong>packet</strong> in the 3D campus — or select any row in the <strong>Trace</strong> tab — to inspect headers, tables, bandwidth, drops, and OSI ↔ TCP/IP layers.
                </div>
                <LayerStackPanel
                  activeLayers={[]}
                  note="Layers light up when you inspect a hub (L1), switch (L1–L2), router (L1–L3), host, or trace event."
                />
              </div>
            )}
          </>
        )}

        {tab === 'trace' && (
          <>
            <div className="pill-row">
              {(
                [
                  ['all', 'All'],
                  ['arp', 'ARP'],
                  ['icmp', 'ICMP'],
                  ['https', 'TLS*'],
                  ['dns', 'DNS'],
                  ['dhcp', 'DHCP'],
                  ['l2l3', 'Fwd'],
                  ['drops', 'Drops'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`chip ${traceFilter === key ? 'active' : ''}`}
                  onClick={() => setTraceFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredTrace.length === 0 ? (
              <div className="notice-box">
                No matching events yet. Send a Ping, HTTPS Check, DNS, DHCP, or Stream from the toolbar.
              </div>
            ) : (
              <div className="trace-list">
                {filteredTrace.map((ev) => {
                  const isSel = selectedTrace?.id === ev.id;
                  const isDrop = ev.kind === 'DROPPED' || ev.kind === 'ACL_BLOCKED';
                  return (
                    <button
                      key={ev.id}
                      className={`trace-row ${isSel ? 'selected' : ''} ${isDrop ? 'drop' : ''}`}
                      onClick={() => onSelectTrace(ev)}
                    >
                      <div className="trace-row-top">
                        <span>
                          <span className={`badge ${badgeForProtocol(ev.protocol)}`}>{ev.protocol === 'HTTPS_MODEL' ? 'TLS*' : ev.protocol}</span>{' '}
                          {ev.kind}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', color: '#64748b' }}>
                          {formatMs(ev.timeMs)}
                        </span>
                      </div>
                      <div className="trace-row-body">
                        <strong>{devName(ev.deviceId)}</strong>
                        {ev.portId ? `:${ev.portId}` : ''} — {ev.explanation}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === 'metrics' && <MetricsTab snapshot={snapshot} />}
      </div>
    </aside>
  );
}

function badgeForProtocol(proto: TraceEvent['protocol']): string {
  if (proto === 'ARP') return 'badge-amber';
  if (proto === 'ICMP') return 'badge-emerald';
  if (proto === 'HTTPS_MODEL') return 'badge-indigo';
  if (proto === 'DNS') return 'badge-violet';
  if (proto === 'DHCP') return 'badge-sky';
  return 'badge-orange';
}

function PacketInspector({
  trace,
  devName,
}: {
  trace: TraceEvent;
  devName: (id?: string) => string;
}) {
  const isDrop = trace.kind === 'DROPPED' || trace.kind === 'ACL_BLOCKED';
  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="card-title">Trace Event #{trace.seq}</span>
          <span className={`badge ${isDrop ? 'badge-red' : badgeForProtocol(trace.protocol)}`}>
            {trace.kind}
          </span>
        </div>
        <div style={{ fontSize: '12px', lineHeight: 1.4, fontWeight: 600 }}>{trace.explanation}</div>
        <div className="kv-grid">
          <span className="kv-key">Virtual Time</span>
          <span className="kv-val">{formatMs(trace.timeMs)}</span>
          <span className="kv-key">Observed At</span>
          <span className="kv-val">
            {devName(trace.deviceId)}
            {trace.portId ? `:${trace.portId}` : ''}
          </span>
          <span className="kv-key">Frame Size</span>
          <span className="kv-val">
            {trace.wireBytes} B wire / {trace.payloadBytes} B payload
          </span>
          {trace.serializationMs !== undefined && (
            <>
              <span className="kv-key">Delay Split</span>
              <span className="kv-val">
                ser {trace.serializationMs.toFixed(2)} ms · prop {(trace.propagationMs ?? 0).toFixed(2)} ms · q {(trace.queueWaitMs ?? 0).toFixed(2)} ms
              </span>
            </>
          )}
          {trace.dropReason && (
            <>
              <span className="kv-key">Drop Reason</span>
              <span className="kv-val" style={{ color: '#dc2626', fontWeight: 700 }}>
                {trace.dropReason}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title">End-to-End (L3) vs This Hop (L2)</div>
        <div className="kv-grid">
          <span className="kv-key">L3 End-to-End</span>
          <span className="kv-val">
            {trace.ip ? `${trace.ip.srcIp} → ${trace.ip.dstIp} (TTL ${trace.ip.ttl})` : 'None (L2 ARP frame)'}
          </span>
          <span className="kv-key">Next-Hop IP</span>
          <span className="kv-val">{trace.nextHopIp ?? (trace.ip ? trace.ip.dstIp : '—')}</span>
          <span className="kv-key">L2 This Hop</span>
          <span className="kv-val">
            {trace.frame.srcMac} → {trace.frame.dstMac}
          </span>
          <span className="kv-key">EtherType</span>
          <span className="kv-val">{trace.frame.ethertype}</span>
          <span className="kv-key">L4 Info</span>
          <span className="kv-val">{trace.transport.label}</span>
        </div>
      </div>

      {trace.dns && (
        <div className="card">
          <div className="card-title">DNS Payload (UDP:53)</div>
          <div className="kv-grid">
            <span className="kv-key">Operation</span>
            <span className="kv-val">{trace.dns.op}</span>
            <span className="kv-key">Hostname</span>
            <span className="kv-val">{trace.dns.hostname}</span>
            {trace.dns.op === 'RESPONSE' && (
              <>
                <span className="kv-key">Answer</span>
                <span className="kv-val">{trace.dns.found ? trace.dns.resolvedIp : 'NXDOMAIN (not found)'}</span>
              </>
            )}
          </div>
        </div>
      )}

      {trace.dhcp && (
        <div className="card">
          <div className="card-title">DHCP DORA Payload (UDP:67/68)</div>
          <div className="kv-grid">
            <span className="kv-key">Stage</span>
            <span className="kv-val">{trace.dhcp.op}</span>
            <span className="kv-key">Client MAC</span>
            <span className="kv-val">{trace.dhcp.clientMac}</span>
            {trace.dhcp.offeredIp && (
              <>
                <span className="kv-key">Offered IP</span>
                <span className="kv-val">
                  {trace.dhcp.offeredIp}/{trace.dhcp.prefixLength ?? 24}
                </span>
              </>
            )}
            {trace.dhcp.gateway && (
              <>
                <span className="kv-key">Gateway</span>
                <span className="kv-val">{trace.dhcp.gateway}</span>
              </>
            )}
            {trace.dhcp.dnsIp && (
              <>
                <span className="kv-key">DNS IP</span>
                <span className="kv-val">{trace.dhcp.dnsIp}</span>
              </>
            )}
          </div>
        </div>
      )}

      {trace.app?.isEncryptedTeachingModel && (
        <div className="tls-box">
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 800, color: '#3730a3', marginBottom: '4px' }}>
            <Lock size={13} /> TLS Teaching Model (Simplified — no cipher)
          </div>
          {trace.isEndpointView ? (
            <div>
              <strong>Endpoint view (client/server):</strong>{' '}
              <span style={{ fontFamily: 'var(--font-mono)' }}>{trace.app.endpointPlaintext}</span>
            </div>
          ) : (
            <div>
              <strong>On-the-wire view (intermediate hop):</strong>{' '}
              <span style={{ fontFamily: 'var(--font-mono)' }}>{trace.app.inTransitView}</span>
              <div style={{ marginTop: '4px', color: '#4338ca' }}>
                Intermediate switches, hubs, routers, and link observers cannot read the HTTP ticket contents.
              </div>
            </div>
          )}
        </div>
      )}

      <LayerStackPanel
        activeLayers={trace.layersTouched}
        note={`Event ${trace.kind} acted on ${trace.layersTouched.join(', ')}.`}
      />
    </>
  );
}

function DeviceInspector({
  device,
  snapshot,
  onUpdateInterface,
  onRemoveDevice,
  onPingFromDevice,
  onHttpsFromDevice,
  onSshFromDevice,
  onRequestDhcp,
  onDnsLookup,
  onAddStaticRoute,
  onRemoveStaticRoute,
  onAddDnsRecord,
  onRemoveDnsRecord,
  onAddAclRule,
  onToggleAclRule,
  onRemoveAclRule,
  onSetWifiRadius,
}: {
  device: DeviceNode;
  snapshot: EngineSnapshot;
  onUpdateInterface: (
    deviceId: string,
    portId: string,
    cfg: { ip: string; prefixLength: number; defaultGateway?: string },
  ) => void;
  onRemoveDevice: (deviceId: string) => void;
  onPingFromDevice: (deviceId: string) => void;
  onHttpsFromDevice: (deviceId: string) => void;
  onSshFromDevice: (deviceId: string) => void;
  onRequestDhcp: (deviceId: string) => void;
  onDnsLookup: (deviceId: string, hostname: string) => void;
  onAddStaticRoute: (
    deviceId: string,
    route: { prefix: string; prefixLength: number; nextHopIp?: string; egressPortId: string },
  ) => void;
  onRemoveStaticRoute: (deviceId: string, routeId: string) => void;
  onAddDnsRecord: (deviceId: string, hostname: string, ip: string) => void;
  onRemoveDnsRecord: (deviceId: string, hostname: string) => void;
  onAddAclRule: (deviceId: string, rule: Omit<AclRule, 'id'>) => void;
  onToggleAclRule: (deviceId: string, ruleId: string, enabled: boolean) => void;
  onRemoveAclRule: (deviceId: string, ruleId: string) => void;
  onSetWifiRadius: (deviceId: string, radius: number) => void;
}) {
  const [selectedPortId, setSelectedPortId] = useState(device.ports[0]?.id ?? 'eth0');
  const activePortId = device.ports.some((p) => p.id === selectedPortId)
    ? selectedPortId
    : device.ports[0]?.id ?? 'eth0';
  const iface = device.interfaces.find((i) => i.portId === activePortId);
  const [ipDraft, setIpDraft] = useState(iface?.ip ?? '');
  const [prefixDraft, setPrefixDraft] = useState(String(iface?.prefixLength ?? 24));
  const [gwDraft, setGwDraft] = useState(iface?.defaultGateway ?? '');
  const [dnsQueryDraft, setDnsQueryDraft] = useState('tickets.festival.edu');

  // Static route draft
  const [rtPrefix, setRtPrefix] = useState('10.30.1.0');
  const [rtLen, setRtLen] = useState('24');
  const [rtNextHop, setRtNextHop] = useState('');
  const [rtPort, setRtPort] = useState(device.ports[0]?.id ?? 'eth0');

  // DNS record draft
  const [dnsHost, setDnsHost] = useState('tickets.festival.edu');
  const [dnsIp, setDnsIp] = useState('10.20.1.10');

  type DevSection = 'core' | 'ports' | 'ipv4' | 'table' | 'routes' | 'rules' | 'osi';
  const [section, setSection] = useState<DevSection>('core');

  // ACL rule draft
  const [aclLabel, setAclLabel] = useState('Block SSH :22');
  const [aclAction, setAclAction] = useState<'allow' | 'deny'>('deny');
  const [aclSrc, setAclSrc] = useState('0.0.0.0');
  const [aclSrcLen, setAclSrcLen] = useState('0');
  const [aclDst, setAclDst] = useState('10.20.1.10');
  const [aclDstLen, setAclDstLen] = useState('32');
  const [aclProto, setAclProto] = useState<AclRule['protocol']>('TCP_MODEL');
  const [aclPort, setAclPort] = useState('22');

  useEffect(() => {
    setSelectedPortId(device.ports[0]?.id ?? 'eth0');
    setRtPort(device.ports[0]?.id ?? 'eth0');
    setSection('core');
  }, [device.id]);

  useEffect(() => {
    setIpDraft(iface?.ip ?? '');
    setPrefixDraft(String(iface?.prefixLength ?? 24));
    setGwDraft(iface?.defaultGateway ?? '');
  }, [device.id, activePortId, iface?.ip, iface?.prefixLength, iface?.defaultGateway]);

  const macTable = snapshot.macTables[device.id] ?? [];
  const arpTable = snapshot.arpTables[device.id] ?? [];
  const routeTable = snapshot.routingTables[device.id] ?? [];
  const dhcpLeases = snapshot.dhcpLeases?.[device.id] ?? [];
  const supportsIpEditor =
    device.type === 'pc' ||
    device.type === 'server' ||
    device.type === 'router' ||
    device.type === 'dns' ||
    device.type === 'dhcp' ||
    device.type === 'firewall';
  const isHost = device.type === 'pc' || device.type === 'server';

  const activeLayers: LayerName[] =
    device.type === 'hub'
      ? ['L1']
      : device.type === 'switch' || device.type === 'ap'
        ? ['L1', 'L2']
        : device.type === 'router'
          ? ['L1', 'L2', 'L3']
          : device.type === 'firewall'
            ? ['L1', 'L2', 'L3', 'L4']
            : ['L1', 'L2', 'L3', 'L4', 'L7'];

  const hasRules = device.type === 'ap' || device.type === 'dns' || device.type === 'dhcp' || device.type === 'firewall';
  const hasArp = isHost || device.type === 'router' || device.type === 'dns' || device.type === 'dhcp';
  const hasMac = device.type === 'switch';
  const sectionTabs: { id: DevSection; label: string }[] = [
    { id: 'core', label: 'Core' },
    { id: 'ports', label: `Ports (${device.ports.length})` },
    ...(supportsIpEditor ? [{ id: 'ipv4' as const, label: 'IPv4' }] : []),
    ...(hasArp
      ? [{ id: 'table' as const, label: `ARP (${arpTable.length})` }]
      : hasMac
        ? [{ id: 'table' as const, label: `MAC (${macTable.length})` }]
        : []),
    ...(device.type === 'router'
      ? [{ id: 'routes' as const, label: `Routes (${routeTable.length})` }]
      : []),
    ...(hasRules
      ? [
          {
            id: 'rules' as const,
            label:
              device.type === 'ap'
                ? 'Wi-Fi'
                : device.type === 'dns'
                  ? 'Records'
                  : device.type === 'dhcp'
                    ? 'Leases'
                    : 'ACL',
          },
        ]
      : []),
    { id: 'osi', label: 'OSI' },
  ];

  return (
    <>
      <div className="dev-section-tabs" role="tablist" aria-label="Device sections">
        {sectionTabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={section === t.id}
            className={`dev-sec-tab ${section === t.id ? 'active' : ''}`}
            onClick={() => setSection(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {section === 'core' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 800 }}>{device.name}</div>
              <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.4, marginTop: '2px' }}>{device.description}</div>
            </div>
            <span className="badge badge-blue">{device.type.toUpperCase()}</span>
          </div>

          <div className="kv-grid" style={{ marginTop: '2px' }}>
            <span className="kv-key">Ports</span>
            <span className="kv-val">{device.ports.length} ({device.interfaces.length} with IP)</span>
            <span className="kv-key">Primary IP</span>
            <span className="kv-val">
              {device.interfaces[0] ? `${device.interfaces[0].ip}/${device.interfaces[0].prefixLength}` : 'Layer 1/2 only'}
            </span>
            <span className="kv-key">Position</span>
            <span className="kv-val">
              x={device.position.x.toFixed(1)}, z={device.position.z.toFixed(1)} (drag in 3D!)
            </span>
          </div>

          {isHost && (
            <>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button className="btn btn-emerald btn-sm" onClick={() => onPingFromDevice(device.id)}>
                  <Send size={12} /> Ping
                </button>
                <button className="btn btn-indigo btn-sm" onClick={() => onHttpsFromDevice(device.id)}>
                  <Lock size={12} /> HTTPS :443
                </button>
                <button className="btn btn-sm" onClick={() => onSshFromDevice(device.id)}>
                  <Terminal size={12} /> SSH :22
                </button>
                <button className="btn btn-sky btn-sm" onClick={() => onRequestDhcp(device.id)}>
                  <Sparkles size={12} /> DHCP
                </button>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: '12px', padding: '5px 7px', borderRadius: '7px', border: '1px solid var(--border-strong)' }}
                  value={dnsQueryDraft}
                  onChange={(e) => setDnsQueryDraft(e.target.value)}
                  placeholder="tickets.festival.edu"
                />
                <button className="btn btn-violet btn-sm" onClick={() => onDnsLookup(device.id, dnsQueryDraft)}>
                  <Search size={12} /> DNS
                </button>
              </div>
            </>
          )}

          {device.removable && (
            <button className="btn btn-danger btn-sm" onClick={() => onRemoveDevice(device.id)}>
              <Trash2 size={12} /> Remove Device
            </button>
          )}
        </div>
      )}

      {section === 'ipv4' && supportsIpEditor && device.ports[0] && (
        <div className="card">
          <div className="card-title">
            IPv4 Interface ({activePortId}){device.type === 'firewall' ? ' · optional L3 mode' : ''}
          </div>
          {device.ports.length > 1 && (
            <div className="field-row">
              <label>Port</label>
              <select value={activePortId} onChange={(e) => setSelectedPortId(e.target.value)}>
                {device.ports.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({device.interfaces.find((i) => i.portId === p.id)?.ip ?? 'unconfigured'})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field-row">
            <label>IP Address</label>
            <input type="text" value={ipDraft} onChange={(e) => setIpDraft(e.target.value)} placeholder="10.20.1.1" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: device.type === 'router' || device.type === 'firewall' ? '1fr' : '1fr 1.6fr', gap: '6px' }}>
            <div className="field-row">
              <label>Prefix /</label>
              <input
                type="number"
                min={8}
                max={30}
                value={prefixDraft}
                onChange={(e) => setPrefixDraft(e.target.value)}
              />
            </div>
            {device.type !== 'router' && device.type !== 'firewall' && (
              <div className="field-row">
                <label>Default Gateway</label>
                <input type="text" value={gwDraft} onChange={(e) => setGwDraft(e.target.value)} placeholder="10.10.1.1" />
              </div>
            )}
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() =>
              onUpdateInterface(device.id, activePortId, {
                ip: ipDraft,
                prefixLength: Number(prefixDraft) || 24,
                defaultGateway: device.type === 'router' || device.type === 'firewall' ? undefined : gwDraft || undefined,
              })
            }
          >
            Apply Interface Config
          </button>
        </div>
      )}

      {section === 'rules' && device.type === 'ap' && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Wifi size={12} /> Wi-Fi AP Coverage (Simplified Model)
          </div>
          <div className="field-row">
            <label>
              <span>Signal Radius</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {(device.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS).toFixed(1)} u
              </span>
            </label>
            <input
              type="range"
              min={3}
              max={20}
              step={0.5}
              value={device.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS}
              onChange={(e) => onSetWifiRadius(device.id, Number(e.target.value))}
            />
          </div>
          <div style={{ fontSize: '10.5px', color: '#64748b', lineHeight: 1.35 }}>
            Simplified L2 bridge: ≤50% radius = 54 Mbps, ≤80% = 24 Mbps, ≤100% = 6 Mbps, beyond = <code>OUT_OF_RANGE</code>.
          </div>
        </div>
      )}

      {section === 'rules' && device.type === 'dns' && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Globe size={12} /> DNS A Records ({device.dnsRecords?.length ?? 0})
          </div>
          {(device.dnsRecords?.length ?? 0) === 0 ? (
            <div style={{ fontSize: '11px', color: '#64748b' }}>No records yet — add one below.</div>
          ) : (
            <table className="mono-table">
              <thead>
                <tr>
                  <th>Hostname</th>
                  <th>IP</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(device.dnsRecords ?? []).map((r) => (
                  <tr key={r.hostname}>
                    <td>{r.hostname}</td>
                    <td>{r.ip}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-icon btn-sm"
                        title="Remove record"
                        onClick={() => onRemoveDnsRecord(device.id, r.hostname)}
                      >
                        <Trash2 size={10} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="inline-form-grid">
            <div className="field-row">
              <label>Hostname</label>
              <input type="text" value={dnsHost} onChange={(e) => setDnsHost(e.target.value)} placeholder="host.edu" />
            </div>
            <div className="field-row">
              <label>IPv4</label>
              <input type="text" value={dnsIp} onChange={(e) => setDnsIp(e.target.value)} placeholder="10.20.1.10" />
            </div>
          </div>
          <button className="btn btn-violet btn-sm" onClick={() => onAddDnsRecord(device.id, dnsHost, dnsIp)}>
            <Plus size={12} /> Add / Update Record
          </button>
        </div>
      )}

      {section === 'rules' && device.type === 'dhcp' && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Sparkles size={12} /> DHCP Pool & Live Leases ({dhcpLeases.length})
          </div>
          {device.dhcpPool ? (
            <div className="kv-grid">
              <span className="kv-key">Range</span>
              <span className="kv-val">
                {device.dhcpPool.startIp} – {device.dhcpPool.endIp}/{device.dhcpPool.prefixLength}
              </span>
              <span className="kv-key">Gateway</span>
              <span className="kv-val">{device.dhcpPool.gateway}</span>
              {device.dhcpPool.dnsIp && (
                <>
                  <span className="kv-key">DNS</span>
                  <span className="kv-val">{device.dhcpPool.dnsIp}</span>
                </>
              )}
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: '#64748b' }}>No DHCP pool configured.</div>
          )}
          {dhcpLeases.length === 0 ? (
            <div style={{ fontSize: '11px', color: '#64748b' }}>No active leases yet. Request DHCP from a PC!</div>
          ) : (
            <table className="mono-table">
              <thead>
                <tr>
                  <th>IP</th>
                  <th>MAC</th>
                </tr>
              </thead>
              <tbody>
                {dhcpLeases.map((lease) => (
                  <tr key={lease.mac}>
                    <td>{lease.ip}</td>
                    <td style={{ fontSize: '9.5px' }}>{lease.mac}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'rules' && device.type === 'firewall' && (
        <div className="card">
          <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Shield size={12} /> Firewall ACL Rules ({device.aclRules?.length ?? 0})
          </div>
          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
            First enabled match wins; default policy: <strong>allow</strong>.
          </div>
          {(device.aclRules?.length ?? 0) > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {(device.aclRules ?? []).map((rule) => (
                <div key={rule.id} className={`acl-rule-row ${rule.enabled ? '' : 'disabled'}`}>
                  <div className="acl-rule-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span className={`badge ${rule.action === 'deny' ? 'badge-red' : 'badge-emerald'}`}>
                        {rule.action.toUpperCase()}
                      </span>
                      <strong>{rule.label}</strong>
                    </div>
                    <span className="acl-rule-spec">
                      {rule.srcPrefix}/{rule.srcPrefixLength} → {rule.dstPrefix}/{rule.dstPrefixLength} · {rule.protocol}
                      {rule.dstPort ? `:${rule.dstPort}` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => onToggleAclRule(device.id, rule.id, e.target.checked)}
                      title="Enable/disable rule"
                    />
                    <button
                      className="btn btn-icon btn-sm"
                      onClick={() => onRemoveAclRule(device.id, rule.id)}
                      title="Remove rule"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="inline-form-grid">
            <div className="field-row">
              <label>Label</label>
              <input type="text" value={aclLabel} onChange={(e) => setAclLabel(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Action</label>
              <select value={aclAction} onChange={(e) => setAclAction(e.target.value as 'allow' | 'deny')}>
                <option value="deny">deny</option>
                <option value="allow">allow</option>
              </select>
            </div>
            <div className="field-row">
              <label>Src Prefix</label>
              <input type="text" value={aclSrc} onChange={(e) => setAclSrc(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Src /len</label>
              <input type="number" min={0} max={32} value={aclSrcLen} onChange={(e) => setAclSrcLen(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Dst Prefix</label>
              <input type="text" value={aclDst} onChange={(e) => setAclDst(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Dst /len</label>
              <input type="number" min={0} max={32} value={aclDstLen} onChange={(e) => setAclDstLen(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Protocol</label>
              <select value={aclProto} onChange={(e) => setAclProto(e.target.value as AclRule['protocol'])}>
                <option value="ANY">ANY</option>
                <option value="ICMP">ICMP</option>
                <option value="TCP_MODEL">TCP_MODEL</option>
                <option value="UDP">UDP</option>
                <option value="DNS">DNS</option>
              </select>
            </div>
            <div className="field-row">
              <label>Dst Port</label>
              <input type="number" min={1} max={65535} value={aclPort} onChange={(e) => setAclPort(e.target.value)} placeholder="opt" />
            </div>
          </div>
          <button
            className="btn btn-danger btn-sm"
            onClick={() =>
              onAddAclRule(device.id, {
                label: aclLabel,
                action: aclAction,
                srcPrefix: aclSrc,
                srcPrefixLength: Number(aclSrcLen) || 0,
                dstPrefix: aclDst,
                dstPrefixLength: Number(aclDstLen) || 0,
                protocol: aclProto,
                dstPort: aclPort.trim() ? Number(aclPort) : undefined,
                enabled: true,
              })
            }
          >
            <Plus size={12} /> Add ACL Rule
          </button>
        </div>
      )}

      {section === 'ports' && (
      <div className="card">
        <div className="card-title">Ports ({device.ports.length})</div>
        <table className="mono-table">
          <thead>
            <tr>
              <th>Port</th>
              <th>MAC</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {device.ports.map((p) => {
              const link = snapshot.topology.links.find(
                (l) =>
                  (l.a.deviceId === device.id && l.a.portId === p.id) ||
                  (l.b.deviceId === device.id && l.b.portId === p.id),
              );
              const ifc = device.interfaces.find((i) => i.portId === p.id);
              return (
                <tr key={p.id}>
                  <td>
                    {p.name}
                    {ifc && <div style={{ color: '#2563eb', fontSize: '9.5px' }}>{ifc.ip}/{ifc.prefixLength}</div>}
                  </td>
                  <td style={{ fontSize: '9.5px' }}>{p.mac}</td>
                  <td>
                    {!link ? (
                      <span className="badge badge-slate">free</span>
                    ) : link.up ? (
                      <span className="badge badge-emerald">up</span>
                    ) : (
                      <span className="badge badge-red">down</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      {section === 'table' && device.type === 'switch' && (
        <div className="card">
          <div className="card-title">MAC Learning Table ({macTable.length})</div>
          {macTable.length === 0 ? (
            <div style={{ fontSize: '11px', color: '#64748b' }}>Empty — send traffic to see MAC learning.</div>
          ) : (
            <table className="mono-table">
              <thead>
                <tr>
                  <th>MAC</th>
                  <th>Port</th>
                </tr>
              </thead>
              <tbody>
                {macTable.map((m) => (
                  <tr key={m.mac}>
                    <td>{m.mac}</td>
                    <td>{m.portId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'routes' && device.type === 'router' && (
        <div className="card">
          <div className="card-title">IPv4 Routing Table ({routeTable.length})</div>
          <table className="mono-table">
            <thead>
              <tr>
                <th>Prefix</th>
                <th>Egress</th>
                <th>Type</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {routeTable.map((r) => {
                const staticEntry = device.staticRoutes?.find(
                  (sr) =>
                    sr.prefix === r.prefix &&
                    sr.prefixLength === r.prefixLength &&
                    sr.egressPortId === r.egressPortId,
                );
                return (
                  <tr key={`${r.prefix}/${r.prefixLength}-${r.egressPortId}-${r.source}`}>
                    <td>
                      {r.prefix}/{r.prefixLength}
                      {r.nextHopIp && <div style={{ color: '#64748b', fontSize: '9px' }}>via {r.nextHopIp}</div>}
                    </td>
                    <td>{r.egressPortId}</td>
                    <td>{r.source}</td>
                    <td style={{ textAlign: 'right' }}>
                      {r.source === 'static' && staticEntry && (
                        <button
                          className="btn btn-icon btn-sm"
                          title="Remove static route"
                          onClick={() => onRemoveStaticRoute(device.id, staticEntry.id)}
                        >
                          <Trash2 size={10} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="inline-form-grid">
            <div className="field-row">
              <label>Prefix</label>
              <input type="text" value={rtPrefix} onChange={(e) => setRtPrefix(e.target.value)} placeholder="10.30.1.0" />
            </div>
            <div className="field-row">
              <label>Prefix /</label>
              <input type="number" min={0} max={32} value={rtLen} onChange={(e) => setRtLen(e.target.value)} />
            </div>
            <div className="field-row">
              <label>Next Hop</label>
              <input type="text" value={rtNextHop} onChange={(e) => setRtNextHop(e.target.value)} placeholder="optional" />
            </div>
            <div className="field-row">
              <label>Egress Port</label>
              <select value={rtPort} onChange={(e) => setRtPort(e.target.value)}>
                {device.ports.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() =>
              onAddStaticRoute(device.id, {
                prefix: rtPrefix,
                prefixLength: Number(rtLen) || 24,
                nextHopIp: rtNextHop.trim() || undefined,
                egressPortId: rtPort,
              })
            }
          >
            <Plus size={12} /> Add Static Route
          </button>
        </div>
      )}

      {section === 'table' && (isHost || device.type === 'router' || device.type === 'dns' || device.type === 'dhcp') && (
        <div className="card">
          <div className="card-title">ARP Cache ({arpTable.length})</div>
          {arpTable.length === 0 ? (
            <div style={{ fontSize: '11px', color: '#64748b' }}>Empty — first packet triggers ARP broadcast.</div>
          ) : (
            <table className="mono-table">
              <thead>
                <tr>
                  <th>IP</th>
                  <th>MAC</th>
                  <th>Port</th>
                </tr>
              </thead>
              <tbody>
                {arpTable.map((a) => (
                  <tr key={a.ip}>
                    <td>{a.ip}</td>
                    <td style={{ fontSize: '9.5px' }}>{a.mac}</td>
                    <td>{a.portId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'osi' && (
      <LayerStackPanel
        activeLayers={activeLayers}
        note={
          device.type === 'hub'
            ? 'Hubs operate purely at L1 — no MAC table, repeats every frame out all other ports.'
            : device.type === 'switch'
              ? 'Switches inspect L2 Ethernet headers and learn MACs per ingress port.'
              : device.type === 'ap'
                ? 'Simplified L2 Wi-Fi bridge (eth0 ↔ wlan0) with distance-based rate steps and OUT_OF_RANGE drop.'
                : device.type === 'firewall'
                  ? 'Inline L2/L3 ACL filter checking ordered rules on IPv4/L4 headers (default allow).'
                  : device.type === 'router'
                    ? 'Routers terminate L2 hops, inspect L3 IPv4 destination, decrement TTL, and rewrite L2 MACs.'
                    : 'Hosts & services handle L1–L7 endpoints including ARP, ICMP, DNS, DHCP, UDP/TCP-model, and HTTPS-model.'
        }
      />
      )}
    </>
  );
}

function LinkInspector({
  link,
  snapshot,
  onUpdateLink,
  onToggleLinkUp,
  onDisconnectLink,
}: {
  link: Link;
  snapshot: EngineSnapshot;
  onUpdateLink: (linkId: string, patch: { bandwidthBps?: number; delayMs?: number; queuePackets?: number }) => void;
  onToggleLinkUp: (linkId: string, up: boolean) => void;
  onDisconnectLink: (linkId: string) => void;
}) {
  const lm = snapshot.metrics.links.find((m) => m.linkId === link.id);
  const utilPct = Math.round((lm?.utilizationRatio ?? 0) * 100);
  const fillCls = utilPct > 85 ? 'hot' : utilPct > 50 ? 'warn' : '';

  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
          <div style={{ fontSize: '14px', fontWeight: 800 }}>{link.label}</div>
          <span className={`badge ${link.up ? 'badge-emerald' : 'badge-red'}`}>
            {link.up ? 'UP' : 'CUT / DOWN'}
          </span>
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', fontFamily: 'var(--font-mono)' }}>
          {link.a.deviceId}:{link.a.portId} ↔ {link.b.deviceId}:{link.b.portId}
        </div>
        {link.notes && <div style={{ fontSize: '11.5px', color: '#475569' }}>{link.notes}</div>}

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${link.up ? 'btn-danger' : 'btn-emerald'}`}
            onClick={() => onToggleLinkUp(link.id, !link.up)}
          >
            {link.up ? (
              <>
                <Scissors size={12} /> Cut Link (Down)
              </>
            ) : (
              <>
                <Wrench size={12} /> Repair Link (Up)
              </>
            )}
          </button>
          <button className="btn btn-sm" onClick={() => onDisconnectLink(link.id)}>
            <Unplug size={12} /> Remove Cable
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Link Capacity (Bandwidth)</div>
        <div className="pill-row">
          {BANDWIDTH_PRESETS.map((p) => (
            <button
              key={p.bps}
              className={`chip ${link.bandwidthBps === p.bps ? 'active' : ''}`}
              onClick={() => onUpdateLink(link.id, { bandwidthBps: p.bps })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="field-row">
          <label>
            <span>Propagation Delay</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{link.propagationDelayMs.toFixed(1)} ms</span>
          </label>
          <input
            type="range"
            min={0.5}
            max={40}
            step={0.5}
            value={link.propagationDelayMs}
            onChange={(e) => onUpdateLink(link.id, { delayMs: Number(e.target.value) })}
          />
        </div>
        <div className="field-row">
          <label>
            <span>Drop-Tail Queue Limit (each dir)</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{link.queueCapacityPackets} pkts</span>
          </label>
          <input
            type="range"
            min={2}
            max={64}
            step={1}
            value={link.queueCapacityPackets}
            onChange={(e) => onUpdateLink(link.id, { queuePackets: Number(e.target.value) })}
          />
        </div>
      </div>

      {lm && (
        <div className="card">
          <div className="card-title">Live Metrics (Synthetic Virtual Model)</div>
          <div className="kv-grid">
            <span className="kv-key">Capacity</span>
            <span className="kv-val">{formatBps(lm.capacityBps)}</span>
            <span className="kv-key">Interval (1 s)</span>
            <span className="kv-val">
              {formatBps(lm.intervalTotalWireBps)} wire · {formatBps(lm.intervalTotalPayloadBps)} payload
            </span>
            <span className="kv-key">Session Bytes</span>
            <span className="kv-val">
              {formatBytes(lm.cumulativeWireBytes)} wire · {formatBytes(lm.cumulativePayloadBytes)} payload
            </span>
            <span className="kv-key">Queues (A→B / B→A)</span>
            <span className="kv-val">
              {lm.aToB.queueDepth}/{lm.queueCapacityPackets} · {lm.bToA.queueDepth}/{lm.queueCapacityPackets}
            </span>
            <span className="kv-key">Drops</span>
            <span className="kv-val" style={{ color: lm.droppedPackets > 0 ? '#dc2626' : undefined }}>
              {lm.droppedPackets} pkts
              {Object.entries(lm.dropsByReason).length > 0
                ? ` (${Object.entries(lm.dropsByReason)
                    .map(([k, v]) => `${k}:${v}`)
                    .join(', ')})`
                : ''}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 700, color: '#64748b' }}>
            <span>Peak Direction Utilization</span>
            <span>{utilPct}%</span>
          </div>
          <div className="meter-track">
            <div className={`meter-fill ${fillCls}`} style={{ width: `${utilPct}%` }} />
          </div>
        </div>
      )}
    </>
  );
}

function MetricsTab({ snapshot }: { snapshot: EngineSnapshot }) {
  const m = snapshot.metrics;
  return (
    <>
      <div className="notice-box">
        <strong>Synthetic Virtual Model:</strong> Not real campus measurements. Wire bytes ={' '}
        <code>{WIRE_CONSTANTS.ETHERNET_HEADER_BYTES}B Eth + L3/L4 + payload + {WIRE_CONSTANTS.ETHERNET_FCS_BYTES}B FCS</code>{' '}
        (min {WIRE_CONSTANTS.MIN_ETHERNET_FRAME_BYTES}B; preamble/IFG excluded).
      </div>

      <div className="card">
        <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Activity size={12} /> Session Totals (Delivered at Endpoints)
        </div>
        <div className="kv-grid">
          <span className="kv-key">Virtual Clock</span>
          <span className="kv-val">{formatMs(m.virtualTimeMs)}</span>
          <span className="kv-key">Events Run</span>
          <span className="kv-val">{m.totalEventsProcessed}</span>
          <span className="kv-key">Interval (1 s)</span>
          <span className="kv-val">
            {formatBps(m.intervalWireBpsDelivered)} wire
            <br />
            {formatBps(m.intervalPayloadBpsDelivered)} payload
          </span>
          <span className="kv-key">Cumulative</span>
          <span className="kv-val">
            {formatBytes(m.cumulativeWireBytesDelivered)} wire
            <br />
            {formatBytes(m.cumulativePayloadBytesDelivered)} payload
          </span>
          <span className="kv-key">Packets</span>
          <span className="kv-val">
            {m.totalPacketsDelivered} deliv · {m.totalPacketsDropped} dropped
          </span>
        </div>
        {Object.entries(m.dropsByReason).length > 0 && (
          <div className="pill-row">
            {Object.entries(m.dropsByReason).map(([reason, count]) => (
              <span key={reason} className="badge badge-red">
                {reason}: {count}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <Radio size={11} /> Per-Link Capacity vs Interval Throughput
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {m.links.map((lm) => {
            const pct = Math.round(lm.utilizationRatio * 100);
            const cls = pct > 85 ? 'hot' : pct > 50 ? 'warn' : '';
            return (
              <div key={lm.linkId} style={{ fontSize: '11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                  <span>{lm.label}</span>
                  <span style={{ color: !lm.up ? '#dc2626' : '#475569' }}>
                    {!lm.up ? 'DOWN' : formatBps(lm.capacityBps)}
                  </span>
                </div>
                <div className="meter-track" style={{ margin: '3px 0' }}>
                  <div className={`meter-fill ${cls}`} style={{ width: `${lm.up ? pct : 0}%` }} />
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#64748b' }}>
                  {formatBps(lm.intervalTotalWireBps)} wire · {formatBytes(lm.cumulativeWireBytes)} total · drops {lm.droppedPackets}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
