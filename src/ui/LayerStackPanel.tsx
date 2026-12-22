import { LayerName } from '../engine/model.ts';

interface LayerDef {
  osi: LayerName;
  osiName: string;
  tcpIp: string;
  detail: string;
}

const LAYERS: LayerDef[] = [
  { osi: 'L7', osiName: 'Application', tcpIp: 'Application', detail: 'HTTP ticket JSON / TLS model / DNS / DHCP' },
  { osi: 'L4', osiName: 'Transport', tcpIp: 'Transport', detail: 'ICMP echo / UDP stream / TCP:22,:443 model' },
  { osi: 'L3', osiName: 'Network', tcpIp: 'Internet', detail: 'IPv4 subnet routing, TTL & Firewall ACLs' },
  { osi: 'L2', osiName: 'Data Link', tcpIp: 'Link', detail: 'Ethernet MACs, switches, Wi-Fi AP & ARP' },
  { osi: 'L1', osiName: 'Physical', tcpIp: 'Link', detail: 'Cables, hubs, bandwidth, delay & Wi-Fi range' },
];

export function LayerStackPanel({
  activeLayers,
  note,
}: {
  activeLayers: LayerName[];
  note?: string;
}) {
  const activeSet = new Set(activeLayers);
  return (
    <div className="card">
      <div className="card-title">OSI ↔ TCP/IP Layer Mapping</div>
      <div className="layer-stack">
        {LAYERS.map((l) => {
          const isActive = activeSet.has(l.osi);
          return (
            <div key={l.osi} className={`layer-row ${isActive ? 'active' : ''}`}>
              <span>{l.osi}</span>
              <span>
                {l.osiName}
                <span style={{ display: 'block', fontSize: '9.5px', fontWeight: 500, opacity: 0.8 }}>
                  {l.detail}
                </span>
              </span>
              <span className="tcp-tag">{l.tcpIp}</span>
            </div>
          );
        })}
      </div>
      {note && <div style={{ fontSize: '11px', color: '#475569', lineHeight: 1.35 }}>{note}</div>}
    </div>
  );
}
