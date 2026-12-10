import { useState, useEffect } from 'react';
import { MapPin, Clock, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

export function RecoveryPage({ onNavigateToInvestigations }) {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmingId, setConfirmingId] = useState('');

  const fetchCases = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getRecoveries();
      setCases(res.cases || []);
    } catch (err) {
      setError(err.message || 'Could not load recovery cases.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const handleConfirm = async (id, party) => {
    setConfirmingId(`${id}-${party}`);
    setError('');
    try {
      await api.confirmRecovery(id, party);
      await fetchCases();
    } catch (err) {
      setError(err.message);
    } finally {
      setConfirmingId('');
    }
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-kicker">Recovery Agent &middot; Supervised Handover</div>
          <h1 className="section-title">Recovery Center</h1>
        </div>
      </div>

      {error && (
        <div className="badge badge-error" style={{ padding: 12, marginBottom: 16, display: 'block' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
          <div className="spinner" /> Loading recovery cases...
        </div>
      ) : cases.length === 0 ? (
        <div className="surface-band" style={{ textAlign: 'center', padding: 48 }}>
          <ShieldCheck size={30} color="#315FE8" style={{ margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 20, marginBottom: 8 }}>No Recovery Cases Scheduled Yet</h2>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto 20px' }}>
            TRACEBACK AI never schedules a handover automatically from a similarity score. Complete a Guardian
            Proof-of-Ownership verification on a match first.
          </p>
          <button type="button" className="btn btn-primary" onClick={onNavigateToInvestigations}>
            View Match Investigations
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {cases.map((rec) => (
            <article key={rec.id} className="surface-elevated" style={{ padding: 24 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'start', gap: 12, marginBottom: 16 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>{rec.id}</span>
                    {rec.isDemo && <span className="badge badge-neutral">Demo Data</span>}
                  </div>
                  <h2 style={{ fontSize: 20 }}>{rec.lostReport?.title || 'Verified Recovery Case'}</h2>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                    Match {rec.match_id} ({rec.similarityScore}% similarity) &middot; Found item: {rec.foundReport?.title}
                  </p>
                </div>
                <StatusBadge status={rec.status} />
              </div>

              <div
                className="surface-band"
                style={{
                  padding: 16,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 16,
                  marginBottom: 18,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <MapPin size={14} />
                    SAFE HANDOVER HUB
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{rec.handover_location}</div>
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                    <Clock size={14} />
                    RECOMMENDED WINDOW
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{rec.handover_window}</div>
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                    SAFETY PROTOCOL
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{rec.safety_notes}</div>
                </div>
              </div>

              {/* Dual-party confirmation track */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 14,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border-hairline)',
                }}
              >
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={16} color={rec.ownerConfirmed ? '#237A54' : '#8B9BB0'} />
                    Owner Confirmation: <strong>{rec.ownerConfirmed ? 'Confirmed' : 'Pending'}</strong>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={16} color={rec.finderConfirmed ? '#237A54' : '#8B9BB0'} />
                    Finder / Desk Confirmation: <strong>{rec.finderConfirmed ? 'Confirmed' : 'Pending'}</strong>
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={rec.ownerConfirmed || confirmingId === `${rec.id}-owner`}
                    onClick={() => handleConfirm(rec.id, 'owner')}
                  >
                    {rec.ownerConfirmed ? 'Owner Confirmed' : 'Confirm Received (Owner)'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={rec.finderConfirmed || confirmingId === `${rec.id}-finder`}
                    onClick={() => handleConfirm(rec.id, 'finder')}
                  >
                    {rec.finderConfirmed ? 'Finder Confirmed' : 'Confirm Handed Over (Finder)'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
