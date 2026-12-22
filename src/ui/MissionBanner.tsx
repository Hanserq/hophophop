import { AlertCircle, ChevronDown, ChevronUp, LifeBuoy, Play, Radio, Scissors, Search, Sparkles, Terminal } from 'lucide-react';
import { StageHistory } from '../app/progress.ts';
import { MissionStage, StageCheckResult } from '../engine/mission.ts';
import { MissionDefinition } from '../engine/presets.ts';

function renderHighlightedText(text: string) {
  // Highlight IPv4/CIDR, hostnames, ports (:22/:443), and byte/rate values as crisp readable code pills
  const regex = /(\b\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?\b|\b[a-z0-9-]+\.[a-z0-9.-]+\.edu\b|\b\d+(?:\.\d+)?\s*(?:Mbps|Gbps|kbps|ms)\b|:\d{2,4}\b)/gi;
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <code key={idx} className="inline-token">
        {part}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

export function MissionBanner({
  mission,
  stage,
  totalStages,
  minimized,
  isPassed,
  lastCheck,
  history,
  streamActive,
  faultApplied,
  onToggleMinimize,
  onPingNow,
  onHttpsNow,
  onSshNow,
  onRequestDhcpNow,
  onDnsLookupNow,
  onToggleStream,
  onTriggerFault,
  onCheckStage,
}: {
  mission: MissionDefinition;
  stage: MissionStage;
  totalStages: number;
  minimized: boolean;
  isPassed: boolean;
  lastCheck: StageCheckResult | null;
  history?: StageHistory;
  streamActive: boolean;
  faultApplied: boolean;
  onToggleMinimize: () => void;
  onPingNow: (srcId?: string) => void;
  onHttpsNow: (srcId?: string) => void;
  onSshNow: (srcId?: string) => void;
  onRequestDhcpNow: (srcId?: string) => void;
  onDnsLookupNow: (srcId?: string, hostname?: string) => void;
  onToggleStream: () => void;
  onTriggerFault: () => void;
  onCheckStage: () => void;
}) {
  const regressedAfterPass = Boolean(history?.passedOnce && lastCheck && lastCheck.stageId === stage.id && !lastCheck.passed);
  const needsAdaptiveHelp = Boolean(
    regressedAfterPass || (history && history.failStreak >= 2 && !isPassed),
  );

  if (minimized) {
    return (
      <button className="mission-banner-pill" onClick={onToggleMinimize} title="Expand current mission briefing">
        <span className={`mission-dot ${isPassed ? 'pass' : ''}`} />
        <span className="mission-pill-label">
          <strong>{mission.icon} Stage {stage.index}/{totalStages}:</strong> {stage.title}
        </span>
        <ChevronDown size={15} />
      </button>
    );
  }

  return (
    <section className="mission-banner" aria-label="Current mission objective">
      <div className="mission-banner-top">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span className="badge badge-blue">
            {mission.icon} {mission.title} · Stage {stage.index}/{totalStages}
          </span>
          {isPassed && <span className="badge badge-emerald">Passed ✓</span>}
        </div>
        <button
          className="btn btn-sm"
          onClick={onToggleMinimize}
          title="Minimize banner to see more of the 3D campus"
        >
          <ChevronUp size={14} /> Hide
        </button>
      </div>

      <h3 className="mission-banner-title">{stage.title}</h3>
      <p className="mission-banner-text">{renderHighlightedText(stage.problem)}</p>

      <div className="mission-banner-goal">
        <strong>Goal:</strong> {renderHighlightedText(stage.objectiveLabel)}
      </div>

      {needsAdaptiveHelp && (
        <div className="adaptive-help-box">
          <LifeBuoy size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
          <div>
            <strong>
              {regressedAfterPass
                ? 'Passed earlier, failing now — adaptive hint:'
                : `Stuck (${history?.failStreak} failed checks) — adaptive hint:`}
            </strong>{' '}
            {stage.hint}
            {lastCheck?.suggestion && (
              <div style={{ marginTop: '3px', fontWeight: 700 }}>{lastCheck.suggestion}</div>
            )}
          </div>
        </div>
      )}

      {lastCheck && lastCheck.stageId === stage.id && !lastCheck.passed && !needsAdaptiveHelp && (
        <div className="banner-fail-inline">
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <span>
            <strong>{lastCheck.headline}:</strong> {lastCheck.detail}
          </span>
        </div>
      )}

      <div className="mission-banner-actions">
        {stage.id === 'stage-connect' && (
          <button className="btn btn-emerald btn-sm" onClick={() => onPingNow()}>
            <Play size={13} /> Test Ping
          </button>
        )}
        {stage.id === 'stage-inspect' && (
          <button className="btn btn-indigo btn-sm" onClick={() => onHttpsNow()}>
            <Play size={13} /> Run HTTPS Check
          </button>
        )}
        {stage.id === 'stage-bottleneck' && (
          <button
            className={`btn btn-sm ${streamActive ? 'btn-orange active' : 'btn-amber'}`}
            onClick={onToggleStream}
          >
            <Radio size={13} /> {streamActive ? 'Stop Stream' : 'Start 2.4M Stream'}
          </button>
        )}
        {stage.id === 'stage-repair' && (
          <button className={`btn btn-sm ${faultApplied ? '' : 'btn-danger'}`} onClick={onTriggerFault}>
            <Scissors size={13} /> {faultApplied ? 'Re-Cut Trunk' : 'Simulate Cut'}
          </button>
        )}
        {stage.id === 'dns-wire-dhcp' && (
          <button className="btn btn-sky btn-sm" onClick={() => onRequestDhcpNow('pc-guest')}>
            <Sparkles size={13} /> Get DHCP Lease
          </button>
        )}
        {stage.id === 'dns-add-record' && (
          <button className="btn btn-violet btn-sm" onClick={() => onDnsLookupNow('pc-lib', 'tickets.festival.edu')}>
            <Search size={13} /> DNS Lookup
          </button>
        )}
        {stage.id === 'dns-resolve-reach' && (
          <>
            <button className="btn btn-violet btn-sm" onClick={() => onDnsLookupNow('pc-guest', 'tickets.festival.edu')}>
              <Search size={13} /> DNS Lookup
            </button>
            <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-guest')}>
              <Play size={13} /> Test Ping
            </button>
          </>
        )}
        {(stage.id === 'loop-break' || stage.id === 'loop-replace-hub' || stage.id === 'loop-verify-unicast') && (
          <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-desk')}>
            <Play size={13} /> Test Ping
          </button>
        )}
        {stage.id === 'defense-static-route' && (
          <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-dorm')}>
            <Play size={13} /> Ping Dorm → Server
          </button>
        )}
        {stage.id === 'defense-firewall-acl' && (
          <>
            <button className="btn btn-danger btn-sm" onClick={() => onSshNow('pc-dorm')}>
              <Terminal size={13} /> Test SSH :22
            </button>
            <button className="btn btn-indigo btn-sm" onClick={() => onHttpsNow('pc-dorm')}>
              <Play size={13} /> Test HTTPS :443
            </button>
          </>
        )}
        {stage.id === 'defense-wifi-range' && (
          <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-scan')}>
            <Play size={13} /> Ping Scanner
          </button>
        )}
        <button className="btn btn-primary btn-sm" onClick={onCheckStage}>
          Check My Network
        </button>
      </div>
    </section>
  );
}
