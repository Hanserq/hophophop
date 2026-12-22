import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { NETWORKING_CHAPTERS } from '../engine/chapters.ts';
import { CURRICULUM_ROADMAP, CurriculumStatus } from '../engine/curriculum.ts';
import { MissionId } from '../engine/presets.ts';

const STATUS_META: Record<CurriculumStatus, { label: string; cls: string }> = {
  implemented: { label: 'Visibly implemented', cls: 'badge-emerald' },
  simplified: { label: 'Simplified & labeled', cls: 'badge-amber' },
  planned: { label: 'Planned roadmap', cls: 'badge-slate' },
};

export function CurriculumModal({
  onLaunchMission,
  onLaunchArq,
  onClose,
}: {
  onLaunchMission?: (missionId: MissionId) => void;
  onLaunchArq?: () => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<'chapters' | 'fidelity'>('chapters');
  const [filter, setFilter] = useState<'all' | CurriculumStatus>('all');
  const items = CURRICULUM_ROADMAP.filter((t) => filter === 'all' || t.status === filter);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        style={{ width: 'min(840px, 100%)' }}
        role="dialog"
        aria-modal="true"
        aria-label="HOP HOP HOP Curriculum & Chapters"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>Networking Chapters &amp; Roadmap</h2>
            <div style={{ fontSize: '12px', color: '#52525b', marginTop: '2px' }}>
              Chronological progression from zero to mastery — each chapter builds on verified behavior, not passive reading.
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose} aria-label="Close curriculum">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="segmented" style={{ alignSelf: 'flex-start' }}>
            <button className={view === 'chapters' ? 'active' : ''} onClick={() => setView('chapters')}>
              Chapters (1 → 6 Mastery Path)
            </button>
            <button className={view === 'fidelity' ? 'active' : ''} onClick={() => setView('fidelity')}>
              Fidelity Map ({CURRICULUM_ROADMAP.length})
            </button>
          </div>

          {view === 'chapters' ? (
            <div className="roadmap-grid" style={{ gap: '10px' }}>
              {NETWORKING_CHAPTERS.map((ch) => (
                <div key={ch.id} className="roadmap-item" style={{ background: '#fafaf8', gap: '8px' }}>
                  <div className="roadmap-top">
                    <div>
                      <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Chapter {ch.number} · {ch.level} · Prereq: {ch.prerequisite}
                      </div>
                      <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#18181b', marginTop: '1px' }}>
                        {ch.title}
                      </div>
                      <div style={{ fontSize: '12px', color: '#52525b', marginTop: '2px' }}>{ch.goal}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    {ch.lessons.map((ls) => (
                      <div
                        key={ls.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '7px 10px',
                          background: '#ffffff',
                          border: '1px solid #e4e4de',
                          borderRadius: '8px',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#18181b' }}>
                            {ls.title}{' '}
                            <span style={{ fontSize: '10.5px', fontWeight: 600, color: '#71717a' }}>
                              · +{ls.xp} XP
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#52525b', marginTop: '1px' }}>
                            Check: {ls.verifyRule}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <span
                            className={`badge ${
                              ls.status === 'ready'
                                ? 'badge-emerald'
                                : ls.status === 'simplified'
                                  ? 'badge-amber'
                                  : 'badge-slate'
                            }`}
                          >
                            {ls.status === 'ready' ? 'Playable' : ls.status === 'simplified' ? 'Simplified' : 'Planned'}
                          </span>
                          {ls.launch && (
                            <button
                              className="btn btn-sm"
                              onClick={() => {
                                if (ls.launch!.page === 'arq') {
                                  onLaunchArq?.();
                                } else {
                                  onLaunchMission?.(ls.launch!.missionId as MissionId);
                                }
                                onClose();
                              }}
                            >
                              Open <ArrowRight size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="pill-row">
                {(['all', 'implemented', 'simplified', 'planned'] as const).map((k) => (
                  <button
                    key={k}
                    className={`chip ${filter === k ? 'active' : ''}`}
                    onClick={() => setFilter(k)}
                  >
                    {k === 'all'
                      ? `All (${CURRICULUM_ROADMAP.length})`
                      : `${STATUS_META[k].label} (${CURRICULUM_ROADMAP.filter((t) => t.status === k).length})`}
                  </button>
                ))}
              </div>

              <div className="roadmap-grid">
                {items.map((topic) => (
                  <div key={topic.id} className="roadmap-item">
                    <div className="roadmap-top">
                      <div>
                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#71717a', textTransform: 'uppercase' }}>
                          {topic.phase}
                        </div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800 }}>{topic.title}</div>
                      </div>
                      <span className={`badge ${STATUS_META[topic.status].cls}`}>
                        {STATUS_META[topic.status].label}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: '#3f3f46', lineHeight: 1.4 }}>
                      <strong>Playable experiment:</strong> {topic.experiment}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#52525b', lineHeight: 1.35 }}>
                      <strong>Fidelity boundary:</strong> {topic.fidelity}
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#0f766e', lineHeight: 1.35 }}>
                      <strong>How to test:</strong> {topic.howToTest}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
