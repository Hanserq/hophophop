import {
  Activity,
  ArrowRight,
  Cable,
  ChevronRight,
  Globe,
  HardDrive,
  Laptop,
  Lock,
  Network,
  Radio,
  Router,
  Scissors,
  Search,
  Send,
  Server,
  Shield,
  Sparkles,
  Trash2,
  Unplug,
  Wifi,
  Wrench,
} from 'lucide-react';
import {
  DeviceNode,
  DeviceType,
  EngineSnapshot,
  Link,
  TraceEvent,
  WIRE_CONSTANTS,
} from '../engine/model.ts';
import { SelectionState } from '../scene/campusScene.ts';

const SPEED_OPTIONS = [
  { label: 'Slow', sub: '1M', bps: 1_000_000 },
  { label: 'Fast', sub: '10M', bps: 10_000_000 },
  { label: 'Super', sub: '100M', bps: 100_000_000 },
];

const ROLE_TEXT: Record<DeviceType, string> = {
  pc: 'A student or guest computer that sends messages, opens websites, and asks for addresses.',
  server: 'Holds the festival ticket website and replies to computers that ask for it.',
  hub: 'A simple splitter that copies every message out to every plugged-in device.',
  switch: 'A smart traffic director that sends messages only to the right plugged-in device.',
  router: 'Connects different campus neighborhoods together so messages know which way to go.',
  ap: 'A Wi-Fi antenna that lets nearby laptops and scanners connect without a cable.',
  firewall: 'A security gate that lets safe traffic pass and blocks risky connections.',
  dns: 'The campus phonebook that turns names like tickets.festival.edu into addresses.',
  dhcp: 'The welcome desk that hands out fresh network addresses to newly plugged-in computers.',
};

const ICON_TONE: Record<DeviceType, string> = {
  pc: 'blue',
  server: 'emerald',
  hub: 'amber',
  switch: 'teal',
  router: 'blue',
  ap: 'teal',
  firewall: 'red',
  dns: 'violet',
  dhcp: 'sky',
};

function DeviceGlyph({ type, size = 22 }: { type: DeviceType; size?: number }) {
  switch (type) {
    case 'pc':
      return <Laptop size={size} />;
    case 'server':
      return <Server size={size} />;
    case 'hub':
      return <HardDrive size={size} />;
    case 'switch':
      return <Network size={size} />;
    case 'router':
      return <Router size={size} />;
    case 'ap':
      return <Wifi size={size} />;
    case 'firewall':
      return <Shield size={size} />;
    case 'dns':
      return <Globe size={size} />;
    case 'dhcp':
      return <Sparkles size={size} />;
  }
}

function getSimpleDeviceStatus(
  device: DeviceNode,
  snapshot: EngineSnapshot,
): { label: 'Working' | 'Unplugged' | 'Needs IP' | 'Blocked'; badgeCls: string } {
  const attachedLinks = snapshot.topology.links.filter(
    (l) => l.a.deviceId === device.id || l.b.deviceId === device.id,
  );
  if (attachedLinks.length === 0 || attachedLinks.every((l) => !l.up)) {
    return { label: 'Unplugged', badgeCls: 'badge-amber' };
  }

  // Check if host is wired wirelessly to an AP and out of range.
  for (const link of attachedLinks) {
    if (!link.up) continue;
    const otherEnd = link.a.deviceId === device.id ? link.b : link.a;
    const otherDev = snapshot.topology.devices.find((d) => d.id === otherEnd.deviceId);
    if (otherDev?.type === 'ap' && otherEnd.portId === 'wlan0') {
      const dx = device.position.x - otherDev.position.x;
      const dz = device.position.z - otherDev.position.z;
      const dist = Math.hypot(dx, dz);
      const radius = otherDev.wifiRadius ?? WIRE_CONSTANTS.DEFAULT_WIFI_RADIUS;
      if (dist > radius) {
        return { label: 'Blocked', badgeCls: 'badge-red' };
      }
    }
  }

  const latestProbe = [...snapshot.probes].reverse().find((p) => p.srcDeviceId === device.id);
  if (
    latestProbe &&
    !latestProbe.success &&
    (latestProbe.dropReason === 'ACL_DENY' || latestProbe.dropReason === 'OUT_OF_RANGE')
  ) {
    return { label: 'Blocked', badgeCls: 'badge-red' };
  }

  if (
    (device.type === 'pc' || device.type === 'server' || device.type === 'dns' || device.type === 'dhcp') &&
    !device.interfaces[0]?.ip
  ) {
    return { label: 'Needs IP', badgeCls: 'badge-amber' };
  }

  return { label: 'Working', badgeCls: 'badge-emerald' };
}

function getSimpleLinkStatus(
  link: Link,
  snapshot: EngineSnapshot,
): { label: 'Connected' | 'Broken / Cut' | 'Crowded / Slow'; badgeCls: string; tone: string } {
  if (!link.up) {
    return { label: 'Broken / Cut', badgeCls: 'badge-red', tone: 'red' };
  }
  const lm = snapshot.metrics.links.find((m) => m.linkId === link.id);
  if ((lm && lm.utilizationRatio > 0.72) || (lm && lm.droppedPackets > 0) || link.bandwidthBps <= 1_000_000) {
    return { label: 'Crowded / Slow', badgeCls: 'badge-amber', tone: 'amber' };
  }
  return { label: 'Connected', badgeCls: 'badge-emerald', tone: 'emerald' };
}

function describePacketSimple(
  trace: TraceEvent,
  devName: (id?: string) => string,
): { bad: boolean; headline: string; path: string } {
  const isBad = trace.kind === 'DROPPED' || trace.kind === 'ACL_BLOCKED';
  const where = devName(trace.deviceId);
  const next = trace.toDeviceId ? devName(trace.toDeviceId) : undefined;
  const from = trace.fromDeviceId ? devName(trace.fromDeviceId) : undefined;

  let headline: string;
  if (trace.kind === 'ACL_BLOCKED' || trace.dropReason === 'ACL_DENY') {
    headline = `A security rule on ${where} blocked this message from passing through.`;
  } else if (trace.dropReason === 'OUT_OF_RANGE') {
    headline = `The device is too far from the Wi-Fi antenna, so the signal did not reach.`;
  } else if (trace.dropReason === 'LOOP_GUARD') {
    headline = `This message went in a circle too many times and was stopped to prevent a storm.`;
  } else if (trace.dropReason === 'QUEUE_FULL') {
    headline = `This cable was too crowded, so the message got dropped in line.`;
  } else if (trace.dropReason === 'LINK_DOWN' || trace.dropReason === 'NO_LINK') {
    headline = `The cable here is cut or unplugged, so the message could not cross.`;
  } else if (isBad) {
    headline = `${where} could not send this message forward yet.`;
  } else if (trace.protocol === 'DNS') {
    headline =
      trace.dns?.op === 'RESPONSE'
        ? trace.dns.found
          ? `The phonebook answered with the address for ${trace.dns.hostname}.`
          : `The phonebook could not find ${trace.dns.hostname}.`
        : `A computer asked the phonebook where ${trace.dns?.hostname ?? 'a website'} lives.`;
  } else if (trace.protocol === 'DHCP') {
    headline =
      trace.dhcp?.op === 'ACK'
        ? `The welcome desk finished setting up a fresh network address for the computer.`
        : `A computer asked the welcome desk for a network address so it can join the campus.`;
  } else if (trace.protocol === 'HTTPS_MODEL') {
    headline = trace.isEndpointView
      ? `A secure ticket request reached ${where}, where only the two ends can read it.`
      : `A locked ticket message passed by ${where}; outsiders cannot peek inside.`;
  } else if (trace.protocol === 'UDP_STREAM') {
    headline = `A live video stream piece traveled across the campus network.`;
  } else if (trace.protocol === 'ARP') {
    headline = `A device briefly asked its neighbors who owns the next step.`;
  } else if (trace.kind === 'DELIVERED') {
    headline = `The test message arrived safely at ${where}!`;
  } else {
    headline = `A test message hopped cleanly through ${where}.`;
  }

  const path =
    from && next
      ? `Path: ${from} → ${next}`
      : trace.kind === 'DELIVERED'
        ? `Finished at: ${where}`
        : `Seen at: ${where}`;

  return { bad: isBad, headline, path };
}

export function SimplePanel({
  snapshot,
  selection,
  selectedTrace,
  streamActive,
  onPing,
  onHttps,
  onToggleStream,
  onRequestDhcp,
  onDnsLookup,
  onUpdateLinkSpeed,
  onToggleLinkUp,
  onDisconnectLink,
  onRemoveDevice,
  onSwitchToAdvanced,
  onCollapse,
}: {
  snapshot: EngineSnapshot;
  selection: SelectionState | null;
  selectedTrace: TraceEvent | null;
  streamActive: boolean;
  onPing: (srcId?: string) => void;
  onHttps: (srcId?: string) => void;
  onToggleStream: () => void;
  onRequestDhcp: (srcId?: string) => void;
  onDnsLookup: (srcId?: string, hostname?: string) => void;
  onUpdateLinkSpeed: (linkId: string, bps: number) => void;
  onToggleLinkUp: (linkId: string, up: boolean) => void;
  onDisconnectLink: (linkId: string) => void;
  onRemoveDevice: (deviceId: string) => void;
  onSwitchToAdvanced: () => void;
  onCollapse: () => void;
}) {
  const selectedDevice: DeviceNode | undefined =
    selection?.kind === 'device'
      ? snapshot.topology.devices.find((d) => d.id === selection.id)
      : undefined;

  const selectedLink: Link | undefined =
    selection?.kind === 'link'
      ? snapshot.topology.links.find((l) => l.id === selection.id)
      : undefined;

  const devName = (id?: string) =>
    snapshot.topology.devices.find((d) => d.id === id)?.name ?? id ?? 'Campus';

  const packetStory =
    selectedTrace && (selection?.kind === 'packet' || (!selectedDevice && !selectedLink))
      ? describePacketSimple(selectedTrace, devName)
      : null;

  return (
    <aside className="panel panel-right simple-panel">
      <div className="panel-header">
        <div className="panel-title">
          <Sparkles size={15} color="#059669" />
          Simple View
        </div>
        <button className="btn btn-icon btn-sm" onClick={onCollapse} title="Collapse panel">
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="panel-body">
        {packetStory && (
          <div className="simple-hero">
            <div className="simple-hero-top">
              <div className={`simple-icon-wrap ${packetStory.bad ? 'red' : 'emerald'}`}>
                <Activity size={22} />
              </div>
              <div style={{ flex: 1 }}>
                <div className="simple-name">Moving Message</div>
                <span className={`badge ${packetStory.bad ? 'badge-red' : 'badge-emerald'}`} style={{ marginTop: '4px' }}>
                  {packetStory.bad ? 'Blocked' : 'Good'}
                </span>
              </div>
            </div>
            <div className="simple-story">
              <div>
                <span className="simple-story-label">What happened</span>
                <div>{packetStory.headline}</div>
              </div>
              <div style={{ color: '#475569', fontSize: '12.5px' }}>{packetStory.path}</div>
            </div>
          </div>
        )}

        {selectedDevice && (() => {
          const status = getSimpleDeviceStatus(selectedDevice, snapshot);
          return (
            <>
              <div className="simple-hero">
                <div className="simple-hero-top">
                  <div className={`simple-icon-wrap ${ICON_TONE[selectedDevice.type]}`}>
                    <DeviceGlyph type={selectedDevice.type} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="simple-name">{selectedDevice.name}</div>
                    <span className={`badge ${status.badgeCls}`} style={{ marginTop: '4px' }}>
                      {status.label}
                    </span>
                  </div>
                </div>
                <p className="simple-role">{ROLE_TEXT[selectedDevice.type]}</p>
              </div>

              <div className="simple-actions">
                {(selectedDevice.type === 'pc' || selectedDevice.type === 'server') && (
                  <>
                    <button className="btn btn-emerald simple-btn" onClick={() => onPing(selectedDevice.id)}>
                      <Send size={15} /> Test Connection
                    </button>
                    <button className="btn btn-indigo simple-btn" onClick={() => onHttps(selectedDevice.id)}>
                      <Lock size={15} /> Secure Website
                    </button>
                  </>
                )}
                {selectedDevice.type === 'pc' && (
                  <>
                    <button className="btn btn-sky simple-btn" onClick={() => onRequestDhcp(selectedDevice.id)}>
                      <Sparkles size={15} /> Get IP (DHCP)
                    </button>
                    <button
                      className="btn btn-violet simple-btn"
                      onClick={() => onDnsLookup(selectedDevice.id, 'tickets.festival.edu')}
                    >
                      <Search size={15} /> Look up tickets.festival.edu
                    </button>
                  </>
                )}
                {selectedDevice.type === 'dns' && (
                  <button
                    className="btn btn-violet simple-btn"
                    onClick={() => onDnsLookup(undefined, 'tickets.festival.edu')}
                  >
                    <Search size={15} /> Look up tickets.festival.edu
                  </button>
                )}
                {selectedDevice.removable && (
                  <button className="btn btn-danger simple-btn" onClick={() => onRemoveDevice(selectedDevice.id)}>
                    <Trash2 size={15} /> Remove
                  </button>
                )}
              </div>
            </>
          );
        })()}

        {selectedLink && (() => {
          const status = getSimpleLinkStatus(selectedLink, snapshot);
          return (
            <>
              <div className="simple-hero">
                <div className="simple-hero-top">
                  <div className={`simple-icon-wrap ${status.tone}`}>
                    <Cable size={22} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="simple-name">{selectedLink.label}</div>
                    <span className={`badge ${status.badgeCls}`} style={{ marginTop: '4px' }}>
                      {status.label}
                    </span>
                  </div>
                </div>
                <p className="simple-role">
                  Connects <strong>{devName(selectedLink.a.deviceId)}</strong> and{' '}
                  <strong>{devName(selectedLink.b.deviceId)}</strong>.
                </p>
              </div>

              <div className="card">
                <div className="card-title">Cable Speed</div>
                <div className="simple-speed-grid">
                  {SPEED_OPTIONS.map((opt) => (
                    <button
                      key={opt.bps}
                      className={`simple-speed-btn ${selectedLink.bandwidthBps === opt.bps ? 'active' : ''}`}
                      onClick={() => onUpdateLinkSpeed(selectedLink.id, opt.bps)}
                    >
                      {opt.label}
                      <span>{opt.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="simple-actions">
                <button
                  className={`btn simple-btn ${selectedLink.up ? 'btn-danger' : 'btn-emerald'}`}
                  onClick={() => onToggleLinkUp(selectedLink.id, !selectedLink.up)}
                >
                  {selectedLink.up ? (
                    <>
                      <Scissors size={15} /> Cut Cable
                    </>
                  ) : (
                    <>
                      <Wrench size={15} /> Fix Cable
                    </>
                  )}
                </button>
                <button className="btn simple-btn" onClick={() => onDisconnectLink(selectedLink.id)}>
                  <Unplug size={15} /> Remove Cable
                </button>
              </div>
            </>
          );
        })()}

        {!selectedDevice && !selectedLink && !packetStory && (
          <>
            <div className="simple-hero">
              <div className="simple-name">Explore the Campus</div>
              <p className="simple-role">
                Click a device, cable, or moving packet to inspect it.
                <br />
                Use <strong>Wire (W)</strong> to connect cables between devices.
                <br />
                Try a button below to watch traffic travel live.
              </p>
            </div>
            <div className="simple-actions">
              <button className="btn btn-emerald simple-btn" onClick={() => onPing()}>
                <Send size={15} /> Test Connection
              </button>
              <button className="btn btn-indigo simple-btn" onClick={() => onHttps()}>
                <Lock size={15} /> Open Secure Website
              </button>
              <button
                className={`btn simple-btn ${streamActive ? 'btn-orange active' : 'btn-amber'}`}
                onClick={onToggleStream}
              >
                <Radio size={15} /> {streamActive ? 'Stop Stream' : 'Start Stream'}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="panel-footer">
        <button className="btn" style={{ width: '100%' }} onClick={onSwitchToAdvanced}>
          Switch to Advanced details <ArrowRight size={14} />
        </button>
      </div>
    </aside>
  );
}
