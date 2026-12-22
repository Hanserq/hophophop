import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Lightbulb,
  Play,
  Radio,
  Scissors,
  Search,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { StageCheckResult } from '../engine/mission.ts';
import { CAMPAIGN_MISSIONS, MissionId } from '../engine/presets.ts';

const SHORT_TITLES: Record<MissionId, string> = {
  'festival-rescue': 'Ticket Rescue',
  'dns-dhcp-lab': 'DNS & DHCP',
  'hub-loop-storm': 'Loop Storm',
  'campus-defense': 'Campus Defense',
  'library-mesh': 'Library Room',
  'dorm-outage': 'Dorm Blackout',
  'lecture-wifi': 'Lecture Wi-Fi',
  'campus-lockdown': 'Zero-Trust',
};

export function MissionPanel({
  activeMissionId,
  currentStageIdx,
  passedStages,
  lastCheck,
  streamActive,
  faultApplied,
  onSelectMission,
  onSelectStage,
  onCheckStage,
  onNextStage,
  onToggleStream,
  onTriggerFault,
  onPingNow,
  onHttpsNow,
  onSshNow,
  onRequestDhcpNow,
  onDnsLookupNow,
  onPredictCorrect,
  onCollapse,
}: {
  activeMissionId: MissionId;
  currentStageIdx: number;
  passedStages: Record<string, boolean>;
  lastCheck: StageCheckResult | null;
  streamActive: boolean;
  faultApplied: boolean;
  onSelectMission: (id: MissionId) => void;
  onSelectStage: (idx: number) => void;
  onCheckStage: () => void;
  onNextStage: () => void;
  onToggleStream: () => void;
  onTriggerFault: () => void;
  onPingNow: (srcId?: string) => void;
  onHttpsNow: (srcId?: string) => void;
  onSshNow: (srcId?: string) => void;
  onRequestDhcpNow: (srcId?: string) => void;
  onDnsLookupNow: (srcId?: string, hostname?: string) => void;
  onPredictCorrect?: (stageId: string) => void;
  onCollapse: () => void;
}) {
  const mission = CAMPAIGN_MISSIONS.find((m) => m.id === activeMissionId) ?? CAMPAIGN_MISSIONS[0];
  const stages = mission.stages;
  const stage = stages[Math.min(currentStageIdx, stages.length - 1)];

  const [selectedPred, setSelectedPred] = useState<Record<string, string>>({});
  const [showHint, setShowHint] = useState(false);

  const chosenId = selectedPred[stage.id];
  const chosenOption = stage.prediction.options.find((o) => o.id === chosenId);
  const isStagePassed = Boolean(passedStages[stage.id]);
  const allMissionPassed = stages.every((s) => passedStages[s.id]);
  const totalCampaignStages = CAMPAIGN_MISSIONS.reduce((acc, m) => acc + m.stages.length, 0);
  const totalCampaignPassed = CAMPAIGN_MISSIONS.reduce(
    (acc, m) => acc + m.stages.filter((s) => passedStages[s.id]).length,
    0,
  );

  return (
    <aside className="panel panel-left">
      <div className="panel-header">
        <div className="panel-title">
          <ShieldCheck size={15} color="#2563eb" />
          <span>Campaign ({totalCampaignPassed}/{totalCampaignStages})</span>
        </div>
        <button className="btn btn-icon btn-sm" onClick={onCollapse} title="Collapse mission panel">
          <ChevronLeft size={14} />
        </button>
      </div>

      <div className="panel-body">
        <div className="mission-switcher" role="tablist" aria-label="Campaign missions">
          {CAMPAIGN_MISSIONS.map((m) => {
            const done = m.stages.filter((s) => passedStages[s.id]).length;
            const total = m.stages.length;
            const complete = done === total;
            return (
              <button
                key={m.id}
                role="tab"
                aria-selected={m.id === mission.id}
                className={`mission-chip ${m.id === mission.id ? 'active' : ''} ${complete ? 'complete' : ''}`}
                onClick={() => {
                  onSelectMission(m.id);
                  setShowHint(false);
                }}
                title={`${m.title} — ${m.subtitle}`}
              >
                <div className="mission-chip-top">
                  <span>{m.icon} {m.difficulty}</span>
                  <span style={{ color: complete ? '#059669' : undefined }}>
                    {complete ? '✓ ' : ''}
                    {done}/{total}
                  </span>
                </div>
                <div className="mission-chip-title">{SHORT_TITLES[m.id]}</div>
              </button>
            );
          })}
        </div>

        <div className="stage-pills">
          {stages.map((s, idx) => (
            <button
              key={s.id}
              className={`stage-pill ${idx === currentStageIdx ? 'current' : ''} ${passedStages[s.id] ? 'passed' : ''}`}
              onClick={() => {
                onSelectStage(idx);
                setShowHint(false);
              }}
            >
              {passedStages[s.id] ? <CheckCircle2 size={12} /> : null}
              <span>{s.index}</span>
            </button>
          ))}
        </div>

        <div className="mission-box">
          <div style={{ fontSize: '10px', fontWeight: 800, color: '#2563eb', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {mission.title} · Stage {stage.index}/{stages.length}
          </div>
          <h4>{stage.title}</h4>
          <p>{stage.problem}</p>
        </div>

        <div className="predict-box">
          <div className="predict-label">Predict First</div>
          <div className="predict-prompt">{stage.prediction.prompt}</div>
          {stage.prediction.options.map((opt) => {
            const isChosen = chosenId === opt.id;
            const cls = isChosen ? (opt.isBest ? 'correct' : 'wrong') : '';
            return (
              <button
                key={opt.id}
                className={`predict-option ${cls}`}
                onClick={() => {
                  setSelectedPred((prev) => ({ ...prev, [stage.id]: opt.id }));
                  if (opt.isBest) onPredictCorrect?.(stage.id);
                }}
              >
                {opt.label}
              </button>
            );
          })}
          {chosenOption && (
            <div className="predict-feedback">
              <strong>{chosenOption.isBest ? 'Nice call: ' : 'Check the model: '}</strong>
              {chosenOption.feedback}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">Objective (Checked on Real Sim State)</div>
          <div style={{ fontSize: '12px', lineHeight: 1.4, color: '#0f172a' }}>{stage.objectiveLabel}</div>

          {stage.id === 'stage-connect' && (
            <button className="btn btn-sm" onClick={() => onPingNow()}>
              <Play size={12} /> Test Ping (Desk → Server)
            </button>
          )}

          {stage.id === 'stage-inspect' && (
            <button className="btn btn-indigo btn-sm" onClick={() => onHttpsNow()}>
              <Play size={12} /> Run HTTPS Check
            </button>
          )}

          {stage.id === 'stage-bottleneck' && (
            <button
              className={`btn btn-sm ${streamActive ? 'btn-orange active' : 'btn-amber'}`}
              onClick={onToggleStream}
            >
              <Radio size={12} />
              {streamActive ? 'Stop 2.4 Mbps Festival Stream' : 'Start 2.4 Mbps Festival Stream'}
            </button>
          )}

          {stage.id === 'stage-repair' && (
            <button
              className={`btn btn-sm ${faultApplied ? '' : 'btn-danger'}`}
              onClick={onTriggerFault}
            >
              <Scissors size={12} />
              {faultApplied ? 'Re-Trigger Trunk Cut' : 'Simulate Trunk Cut'}
            </button>
          )}

          {stage.id === 'dns-wire-dhcp' && (
            <button className="btn btn-sky btn-sm" onClick={() => onRequestDhcpNow('pc-guest')}>
              <Sparkles size={12} /> Request DHCP Lease
            </button>
          )}

          {stage.id === 'dns-add-record' && (
            <button className="btn btn-violet btn-sm" onClick={() => onDnsLookupNow('pc-lib', 'tickets.festival.edu')}>
              <Search size={12} /> DNS Lookup (tickets.festival.edu)
            </button>
          )}

          {stage.id === 'dns-resolve-reach' && (
            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
              <button className="btn btn-violet btn-sm" onClick={() => onDnsLookupNow('pc-guest', 'tickets.festival.edu')}>
                <Search size={12} /> DNS Lookup
              </button>
              <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-guest')}>
                <Play size={12} /> Test Ping
              </button>
            </div>
          )}

          {(stage.id === 'loop-break' || stage.id === 'loop-replace-hub' || stage.id === 'loop-verify-unicast') && (
            <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-desk')}>
              <Play size={12} /> Test Ping
            </button>
          )}

          {stage.id === 'defense-static-route' && (
            <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-dorm')}>
              <Play size={12} /> Test Ping (Dorms → Server)
            </button>
          )}

          {stage.id === 'defense-firewall-acl' && (
            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
              <button className="btn btn-danger btn-sm" onClick={() => onSshNow('pc-dorm')}>
                <Terminal size={12} /> Test SSH :22
              </button>
              <button className="btn btn-indigo btn-sm" onClick={() => onHttpsNow('pc-dorm')}>
                <Play size={12} /> Run HTTPS :443
              </button>
            </div>
          )}

          {stage.id === 'defense-wifi-range' && (
            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
              <button className="btn btn-emerald btn-sm" onClick={() => onPingNow('pc-scan')}>
                <Play size={12} /> Test Ping (Scanner)
              </button>
              <button className="btn btn-indigo btn-sm" onClick={() => onHttpsNow('pc-scan')}>
                <Play size={12} /> Run HTTPS Check
              </button>
            </div>
          )}
        </div>

        {lastCheck && lastCheck.stageId === stage.id && (
          <div className={`check-result ${lastCheck.passed ? 'pass' : 'fail'}`}>
            <h5 style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              {lastCheck.passed ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
              {lastCheck.headline}
            </h5>
            <div>{lastCheck.detail}</div>
            <ul className="check-metrics">
              {lastCheck.metricsSummary.map((line, i) => (
                <li key={i}>• {line}</li>
              ))}
            </ul>
            {!lastCheck.passed && lastCheck.suggestion && (
              <div style={{ marginTop: '5px', fontWeight: 700 }}>Next: {lastCheck.suggestion}</div>
            )}
          </div>
        )}

        {showHint && <div className="hint-box">{stage.hint}</div>}

        {allMissionPassed && (
          <div className="check-result pass">
            <h5>Mission Complete!</h5>
            <div>
              All {stages.length} stages in {mission.title} passed against the live simulator. Pick another mission above or explore Sandbox mode!
            </div>
          </div>
        )}
      </div>

      <div className="panel-footer">
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={onCheckStage}>
            Check My Network
          </button>
          <button className="btn btn-icon" onClick={() => setShowHint((h) => !h)} title="Toggle hint">
            <Lightbulb size={15} color="#d97706" />
          </button>
        </div>
        {isStagePassed && currentStageIdx < stages.length - 1 && (
          <button className="btn btn-emerald" onClick={onNextStage}>
            Next Stage <ArrowRight size={14} />
          </button>
        )}
      </div>
    </aside>
  );
}
