import { ShieldCheck, ArrowRight, RotateCcw, X } from 'lucide-react';

export function GuidedDemoModal({ open, onClose, onJumpToWalletMatch, onJumpToReport, onResetDemo, resetting }) {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(25, 40, 59, 0.45)',
        zIndex: 60,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Guided Hackathon Demo"
    >
      <div
        className="surface-elevated"
        style={{
          width: '100%',
          maxWidth: 620,
          padding: 28,
          backgroundColor: 'var(--bg-primary)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, marginBottom: 16 }}>
          <div>
            <div className="section-kicker">PROMPT WARS — Judge Walkthrough</div>
            <h2 style={{ fontSize: 22 }}>Proof-of-Ownership Protocol Demo</h2>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            aria-label="Close demo guide"
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', marginBottom: 18 }}>
          All seeded records are clearly marked <strong>Demo Data</strong>. Nothing is fabricated — every match score,
          protected verification check, and recovery confirmation executes against the live SQLite backend.
        </p>

        <div className="surface-band" style={{ padding: 18, marginBottom: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 14 }}>
            <div>
              <strong>1. Inspect the Seeded Wallet Match</strong>
              <p style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                Open the <em>Black Leather Wallet (Bellroy)</em> investigation to compare the Lost &amp; Found dossiers,
                weighted score breakdown, and Detective Agent attributes.
              </p>
            </div>
            <div>
              <strong>2. Test the Guardian Agent (Proof-of-Ownership)</strong>
              <p style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                Try submitting a wrong answer first (e.g., &ldquo;empty&rdquo;) to watch Guardian block fraud, then answer with
                the true private traits:
              </p>
              <div
                style={{
                  marginTop: 8,
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-elevated)',
                  borderRadius: 6,
                  border: '1px solid var(--border-hairline)',
                  fontSize: 13,
                }}
              >
                <div><strong>Q1 (Contents):</strong> Red campus metro card and small brass mailbox key</div>
                <div><strong>Q2 (Inner sleeve):</strong> Emerald green slim cardholder</div>
                <div><strong>Q3 (Hidden mark):</strong> Faint initials A.M. inside flap</div>
              </div>
            </div>
            <div>
              <strong>3. Coordinate Supervised Recovery</strong>
              <p style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
                Once verified, Recovery Agent schedules a supervised desk handover. Confirm as both Owner and Finder to close the case.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onResetDemo}
            disabled={resetting}
          >
            <RotateCcw size={15} />
            {resetting ? 'Resetting...' : 'Reset Demo State'}
          </button>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onJumpToReport}>
              Create New Report
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onJumpToWalletMatch}>
              <ShieldCheck size={16} />
              Open Wallet Investigation
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
