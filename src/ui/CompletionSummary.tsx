import { ArrowRight, Award, BookOpen, CheckCircle2, X } from 'lucide-react';

export function CompletionSummary({
  title,
  accomplished,
  takeaway,
  xpEarned,
  skillLabel,
  hasNext,
  nextLabel,
  onReview,
  onNext,
  onClose,
}: {
  title: string;
  accomplished: string;
  takeaway: string;
  xpEarned?: number;
  skillLabel?: string;
  hasNext: boolean;
  nextLabel?: string;
  onReview?: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  return (
    <div className="lc-complete-toast" role="status" aria-live="polite">
      <div className="lc-complete-top">
        <div className="lc-complete-badge">
          <CheckCircle2 size={18} />
          <span>{title}</span>
        </div>
        <button className="btn btn-icon btn-sm" onClick={onClose} aria-label="Dismiss completion summary">
          <X size={14} />
        </button>
      </div>
      <p className="lc-complete-acc">{accomplished}</p>
      <div className="lc-complete-takeaway">
        <strong>Key takeaway:</strong> {takeaway}
      </div>
      <div className="lc-complete-foot">
        <div className="lc-complete-meta">
          {xpEarned && xpEarned > 0 ? <span className="badge badge-emerald">+{xpEarned} XP</span> : null}
          {skillLabel && (
            <span className="badge badge-slate">
              <Award size={11} style={{ verticalAlign: '-1px', marginRight: '3px' }} />
              {skillLabel}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          {onReview && (
            <button className="btn btn-sm" onClick={onReview}>
              <BookOpen size={13} /> Review
            </button>
          )}
          <button className="btn btn-emerald btn-sm" onClick={onNext}>
            {hasNext ? (nextLabel ?? 'Next Activity') : 'Back to Hub'}
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
