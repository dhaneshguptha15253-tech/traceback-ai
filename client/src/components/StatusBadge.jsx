const STATUS_CONFIG = {
  open: { label: 'Open', cls: 'badge-neutral' },
  matched: { label: 'Potential Match', cls: 'badge-accent' },
  potential_match: { label: 'Potential Match', cls: 'badge-accent' },
  awaiting_verification: { label: 'Awaiting Verification', cls: 'badge-warning' },
  pending: { label: 'Pending Verification', cls: 'badge-warning' },
  verification_passed: { label: 'Verification Passed', cls: 'badge-success' },
  passed: { label: 'Verification Passed', cls: 'badge-success' },
  verification_failed: { label: 'Verification Failed', cls: 'badge-error' },
  failed: { label: 'Verification Failed', cls: 'badge-error' },
  manual_review: { label: 'Manual Review Required', cls: 'badge-warning' },
  flagged_for_review: { label: 'Flagged for Review', cls: 'badge-warning' },
  recovery_scheduled: { label: 'Recovery Scheduled', cls: 'badge-accent' },
  recovered: { label: 'Awaiting Dual Confirmation', cls: 'badge-warning' },
  closed: { label: 'Closed & Recovered', cls: 'badge-success' },
  completed: { label: 'Completed', cls: 'badge-success' },
  fallback: { label: 'Deterministic Mode', cls: 'badge-warning' },
  skipped: { label: 'Standby / Gated', cls: 'badge-neutral' },
  idle: { label: 'Standby', cls: 'badge-neutral' },
  running: { label: 'Running', cls: 'badge-accent' },
};

export function StatusBadge({ status }) {
  const key = String(status || 'open').toLowerCase();
  const cfg = STATUS_CONFIG[key] || { label: status || 'Unknown', cls: 'badge-neutral' };
  return <span className={`badge ${cfg.cls}`}>{cfg.label}</span>;
}
