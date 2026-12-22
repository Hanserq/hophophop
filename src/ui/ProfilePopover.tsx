import { Award, HelpCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { getLevelInfo, PlayerProgress } from '../app/progress.ts';

export function ProfilePopover({
  progress,
  completedMissions,
  totalMissions,
  completedStages,
  totalStages,
  onOpenGuide,
  onOpenArqLab,
  onChangeLevel,
  onResetProgress,
  onClose,
}: {
  progress: PlayerProgress;
  completedMissions: number;
  totalMissions: number;
  completedStages: number;
  totalStages: number;
  onOpenGuide: () => void;
  onOpenArqLab: () => void;
  onChangeLevel?: () => void;
  onResetProgress: () => void;
  onClose: () => void;
}) {
  const lvl = getLevelInfo(progress.xp);
  const arqSolved = progress.awardedKeys.includes('arq-quiz');

  return (
    <div className="profile-popover" role="dialog" aria-label="Player profile and progress">
      <div className="profile-pop-header">
        <div className="profile-avatar-lg">Lv{lvl.level}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 800 }}>{progress.displayName}</div>
          <div style={{ fontSize: '12px', color: '#2563eb', fontWeight: 700 }}>{lvl.title}</div>
        </div>
        <button className="btn btn-icon btn-sm" onClick={onClose} aria-label="Close profile">
          <X size={14} />
        </button>
      </div>

      <div className="profile-xp-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700 }}>
          <span>{progress.xp} XP</span>
          <span style={{ color: '#64748b' }}>
            {lvl.level < 5 ? `${lvl.nextCap - progress.xp} XP to Lv.${lvl.level + 1}` : 'Max level!'}
          </span>
        </div>
        <div className="meter-track" style={{ height: '9px' }}>
          <div className="meter-fill xp-fill" style={{ width: `${lvl.pct}%` }} />
        </div>
      </div>

      <div className="profile-stats-row">
        <div className="profile-stat">
          <strong>{completedStages}/{totalStages}</strong>
          <span>Assignments</span>
        </div>
        <div className="profile-stat">
          <strong>{completedMissions}/{totalMissions}</strong>
          <span>Missions</span>
        </div>
        <div className="profile-stat">
          <strong>{arqSolved ? '✓' : '—'}</strong>
          <span>ARQ Lab</span>
        </div>
      </div>

      {progress.recentXp.length > 0 && (
        <div className="profile-recent">
          <div className="card-title">Recent XP</div>
          {progress.recentXp.slice(0, 4).map((e) => (
            <div key={e.id} className="profile-xp-item">
              <span>
                <Sparkles size={11} color="#d97706" style={{ verticalAlign: '-1px', marginRight: '4px' }} />
                {e.label}
              </span>
              <strong style={{ color: '#059669' }}>+{e.amount}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="profile-actions">
        {onChangeLevel && (
          <button className="btn btn-primary btn-sm" onClick={() => { onClose(); onChangeLevel(); }}>
            Switch Starting Level (Lv.{progress.startingLevel})
          </button>
        )}
        <button className="btn btn-sm" onClick={() => { onClose(); onOpenArqLab(); }}>
          <Award size={13} /> Open ARQ Studio
        </button>
        <button className="btn btn-sm" onClick={() => { onClose(); onOpenGuide(); }}>
          <HelpCircle size={13} /> Guide &amp; Shortcuts
        </button>
        <button
          className="btn btn-danger btn-sm"
          onClick={() => {
            onResetProgress();
          }}
          title="Clear saved XP and stage history"
        >
          <RotateCcw size={12} /> Reset XP
        </button>
      </div>
    </div>
  );
}
