import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { NETWORKING_CHAPTERS } from '../engine/chapters.ts';
import { CURRICULUM_ROADMAP, CurriculumStatus } from '../engine/curriculum.ts';
import { MissionId } from '../engine/presets.ts';

const STATUS_META: Record<CurriculumStatus, { label: string; cls: string }> = {
  implemented: { label: 'Live engine', cls: 'live' },
  simplified: { label: 'Teaching model', cls: 'model' },
  planned: { label: 'Planned', cls: 'planned' },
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
    <div className="lc-modal-backdrop" onClick={onClose}>
      <div
        className="lc-modal"
        role="dialog"
        aria-modal="true"
        aria-label="HOP HOP HOP Curriculum & Chapters"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="lc-modal-header">
          <div>
            <div className="lc-eyebrow" style={{ marginBottom: '4px' }}>
              <span>Scope &amp; Curriculum Matrix</span>
            </div>
            <h2>Networking Chapters &amp; Roadmap</h2>
            <p className="lc-modal-sub">
              Chronological progression from zero to mastery — each chapter builds on verified simulator behavior.
            </p>
          </div>
          <button className="lc-icon-btn" onClick={onClose} aria-label="Close curriculum">
            <X size={16} />
          </button>
        </div>

        <div className="lc-modal-body">
          <div className="lc-seg-dark" role="tablist">
            <button role="tab" aria-selected={view === 'chapters'} className={view === 'chapters' ? 'active' : ''} onClick={() => setView('chapters')}>
              Chapters (1 → 6 Mastery Path)
            </button>
            <button role="tab" aria-selected={view === 'fidelity'} className={view === 'fidelity' ? 'active' : ''} onClick={() => setView('fidelity')}>
              Fidelity Map ({CURRICULUM_ROADMAP.length})
            </button>
          </div>

          {view === 'chapters' ? (
            <div className="lc-rm-grid">
              {NETWORKING_CHAPTERS.map((ch, idx) => (
                <div key={ch.id} className="lc-rm-chapter" style={{ animationDelay: `${idx * 35}ms` }}>
                  <div className="lc-rm-ch-head">
                    <span className="lc-rm-num">0{ch.number}</span>
                    <div>
                      <div className="lc-rm-meta">
                        <span>{ch.level}</span>
                        <span>·</span>
                        <span>Prereq: {ch.prerequisite}</span>
                      </div>
                      <h3>{ch.title}</h3>
                      <p>{ch.goal}</p>
                    </div>
                  </div>
                  <div className="lc-rm-lessons">
                    {ch.lessons.map((ls) => {
                      const statusCls = ls.status === 'ready' ? 'live' : ls.status === 'simplified' ? 'model' : 'planned';
                      return (
                        <div key={ls.id} className="lc-rm-lesson">
                          <div className="lc-rm-lesson-info">
                            <div className="lc-rm-lesson-title">
                              <span>{ls.title}</span>
                              <span className="lc-rm-xp">+{ls.xp} XP</span>
                            </div>
                            <div className="lc-rm-check">Check: {ls.verifyRule}</div>
                          </div>
                          <div className="lc-rm-lesson-actions">
                            <span className={`lc-dark-tag ${statusCls}`}>
                              {ls.status === 'ready' ? 'Playable' : ls.status === 'simplified' ? 'Model' : 'Planned'}
                            </span>
                            {ls.launch && (
                              <button
                                className="lc-dark-btn"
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
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="lc-filter-row">
                {(['all', 'implemented', 'simplified', 'planned'] as const).map((k) => (
                  <button
                    key={k}
                    className={`lc-filter-chip ${filter === k ? 'active' : ''}`}
                    onClick={() => setFilter(k)}
                  >
                    {k === 'all'
                      ? `All (${CURRICULUM_ROADMAP.length})`
                      : `${STATUS_META[k].label} (${CURRICULUM_ROADMAP.filter((t) => t.status === k).length})`}
                  </button>
                ))}
              </div>

              <div className="lc-rm-grid">
                {items.map((topic, idx) => (
                  <div key={topic.id} className="lc-rm-chapter" style={{ animationDelay: `${Math.min(idx, 8) * 28}ms` }}>
                    <div className="lc-rm-top">
                      <div>
                        <div className="lc-rm-meta">{topic.phase}</div>
                        <h3 style={{ marginTop: '2px' }}>{topic.title}</h3>
                      </div>
                      <span className={`lc-dark-tag ${STATUS_META[topic.status].cls}`}>
                        {STATUS_META[topic.status].label}
                      </span>
                    </div>
                    <div className="lc-rm-detail"><strong>Experiment:</strong> {topic.experiment}</div>
                    <div className="lc-rm-detail muted"><strong>Boundary:</strong> {topic.fidelity}</div>
                    <div className="lc-rm-detail test"><strong>Verify:</strong> {topic.howToTest}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="lc-modal-footer">
          <span className="lc-modal-foot-note">100% synthetic virtual model · zero external scans</span>
          <button className="lc-btn-primary" style={{ padding: '8px 18px', fontSize: '13px' }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
