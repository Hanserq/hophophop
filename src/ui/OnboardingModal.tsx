import { Cable, Layers, PlayCircle } from 'lucide-react';

export function OnboardingModal({
  onStartMission,
  onLoadExample,
  onOpenSandbox,
}: {
  onStartMission: () => void;
  onLoadExample: () => void;
  onOpenSandbox: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-label="Welcome to HOP HOP HOP">
        <div className="modal-header">
          <div>
            <h2>Welcome to HOP HOP HOP</h2>
            <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px' }}>
              Build a real virtual campus network — every packet follows a deterministic simulator, never scripted animations.
            </div>
          </div>
        </div>
        <div className="modal-body">
          <div className="onboarding-grid">
            <div className="onboarding-step">
              <Cable size={18} color="#2563eb" />
              <h4>1. Wire & Build</h4>
              <p>
                Press <strong>W</strong> for sticky <strong>Wire</strong> mode to plug multiple cables in a row, or add PCs, Switches, Routers, Wi-Fi APs, Firewalls, DNS, and DHCP servers across the campus.
              </p>
            </div>
            <div className="onboarding-step">
              <PlayCircle size={18} color="#059669" />
              <h4>2. Start Simple, Go Deep</h4>
              <p>
                <strong>Simple View</strong> explains devices, cables, and packets in plain English. Toggle <strong>Advanced</strong> (<strong>A</strong>) anytime for MAC/ARP/routing tables, ACL rules, and packet traces.
              </p>
            </div>
            <div className="onboarding-step">
              <Layers size={18} color="#4f46e5" />
              <h4>3. 4 Campaign Missions</h4>
              <p>
                Work through 4 hands-on missions (13 stages) covering cabling, bottlenecks, DHCP/DNS, switching loops, firewall ACLs, static routes, and Wi-Fi range — all graded against the real simulator!
              </p>
            </div>
          </div>
          <div className="notice-box">
            <strong>Presentation Scope:</strong> Fully virtual synthetic network model (no real-network scanning, external traffic, or accounts). Pinch or use <strong>− / +</strong> to zoom. Metrics distinguish modeled wire bytes from payload bytes.
          </div>
        </div>
        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn" onClick={onLoadExample}>
              Load Working Example
            </button>
            <button className="btn" onClick={onOpenSandbox}>
              Open Sandbox
            </button>
          </div>
          <button className="btn btn-primary" onClick={onStartMission}>
            Start Festival Mission →
          </button>
        </div>
      </div>
    </div>
  );
}
