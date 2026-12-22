import { ArrowRight, Compass, Layers, Rocket } from 'lucide-react';
import { StartingLevel } from '../engine/learnCourse.ts';

export function LevelGateModal({
  currentLevel,
  onPickLevel,
}: {
  currentLevel?: StartingLevel;
  onPickLevel: (level: StartingLevel) => void;
}) {
  const levels: {
    level: StartingLevel;
    icon: typeof Compass;
    tag: string;
    title: string;
    desc: string;
    shows: string;
  }[] = [
    {
      level: 1,
      icon: Compass,
      tag: 'Recommended · Start from zero',
      title: 'Level 1 · Total Beginner',
      desc: 'Start with 2 computers and 1 cable. Learn speed, delay, frames, ARQ, switches, and IPs one step at a time.',
      shows: 'Opens Learn Box → Ch. 1.1 (minimal UI, zero IP clutter)',
    },
    {
      level: 2,
      icon: Layers,
      tag: 'Know cables & switches',
      title: 'Level 2 · Know the Basics',
      desc: 'Skip straight into IPv4 subnets, ARP, routers, static routes, congestion, DNS, DHCP, and security.',
      shows: 'Opens Learn Box → Ch. 4.1 (Routers + Simple/Advanced unlocked)',
    },
    {
      level: 3,
      icon: Rocket,
      tag: 'Builders & instructors',
      title: 'Level 3 · Full Access',
      desc: 'Unlock all 4 campaign missions, the open 50×30 campus sandbox, ARQ Studio, and every network device immediately.',
      shows: 'Opens Mission Mode (all 9 devices + Advanced Inspector)',
    },
  ];

  return (
    <div className="modal-backdrop">
      <div
        className="modal"
        style={{ width: 'min(780px, 100%)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Choose your starting level"
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <img src="/favicon.svg" alt="H³" className="brand-icon-img" />
            <div>
              <h2>Where are you starting from?</h2>
              <div style={{ fontSize: '12.5px', color: '#52525b', marginTop: '2px' }}>
                HOP HOP HOP adapts the interface to your level — you can switch anytime in your Profile.
              </div>
            </div>
          </div>
        </div>

        <div className="modal-body">
          <div className="level-grid">
            {levels.map((l) => {
              const Icon = l.icon;
              const isCurrent = currentLevel === l.level;
              return (
                <button
                  key={l.level}
                  className={`level-card ${l.level === 1 ? 'recommended' : ''} ${isCurrent ? 'current' : ''}`}
                  onClick={() => onPickLevel(l.level)}
                >
                  <div className="level-card-top">
                    <Icon size={18} color="#18181b" />
                    <span className="level-tag">{l.tag}</span>
                  </div>
                  <h3>{l.title}</h3>
                  <p>{l.desc}</p>
                  <div className="level-shows">
                    <span>{l.shows}</span>
                    <ArrowRight size={14} />
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: '11.5px', color: '#71717a', textAlign: 'center' }}>
            Fully synthetic virtual network simulator — no real-network scans, accounts, or paid APIs.
          </div>
        </div>
      </div>
    </div>
  );
}
