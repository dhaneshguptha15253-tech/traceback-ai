import { useState, useEffect } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Check,
  XCircle,
  Clock,
  ArrowRight,
  Scale,
} from 'lucide-react';
import { api } from '../services/api';
import { ItemThumbnail } from '../components/ItemThumbnail';
import { StatusBadge } from '../components/StatusBadge';

const BREAKDOWN_LABELS = {
  objectCategory: 'Object & Category (20%)',
  color: 'Colour Similarity (15%)',
  distinctiveFeatures: 'Distinctive Features (25%)',
  description: 'Description Overlap (20%)',
  location: 'Location Proximity (10%)',
  date: 'Date Proximity (10%)',
};

export function InvestigationsPage({ selectedMatchId, onSelectMatch, onStartVerification }) {
  const [matches, setMatches] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [initiating, setInitiating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      setLoadingList(true);
      try {
        const res = await api.getMatches(0);
        const list = res.matches || [];
        setMatches(list);
        if (!selectedMatchId && list.length > 0) {
          onSelectMatch(list[0].id);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingList(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedMatchId) {
      setDetail(null);
      return;
    }
    (async () => {
      setLoadingDetail(true);
      setError('');
      try {
        const res = await api.getMatch(selectedMatchId);
        setDetail(res);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingDetail(false);
      }
    })();
  }, [selectedMatchId]);

  const handleInitiate = async () => {
    if (!selectedMatchId) return;
    setInitiating(true);
    setError('');
    try {
      await api.verifyMatch(selectedMatchId, { action: 'initiate', claimantName: 'Claimant' });
      onStartVerification(selectedMatchId);
    } catch (err) {
      setError(err.message || 'Unable to initiate verification.');
    } finally {
      setInitiating(false);
    }
  };

  if (loadingList) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
        <div className="spinner" /> Loading match investigations...
      </div>
    );
  }

  if (matches.length === 0) {
    return (
      <div className="surface-band" style={{ textAlign: 'center', padding: 48 }}>
        <h2 style={{ fontSize: 20, marginBottom: 8 }}>No Potential Matches to Investigate</h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          Once both a lost report and a corresponding found report exist, Matchmaker Agent ranks candidates here.
        </p>
      </div>
    );
  }

  const activeMatch = detail?.match;

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-kicker">Matchmaker &amp; Detective Dossier</div>
          <h1 className="section-title">Match Investigation</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {matches.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`btn btn-sm ${selectedMatchId === m.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onSelectMatch(m.id)}
            >
              {m.lostReport?.title?.slice(0, 22) || m.id} ({m.similarityScore}%)
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="badge badge-error" style={{ padding: 12, marginBottom: 16, display: 'block' }}>
          {error}
        </div>
      )}

      {loadingDetail || !activeMatch ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
          <div className="spinner" /> Loading dossier...
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          {/* Similarity disclaimer banner */}
          <div
            className="surface-band"
            style={{
              padding: 18,
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              borderLeft: '4px solid var(--accent-primary)',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 24 }}>
                  {activeMatch.similarityScore}% Weighted Similarity
                </span>
                <StatusBadge status={activeMatch.status} />
                {activeMatch.isDemo && <span className="badge badge-neutral">Demo Data</span>}
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Scale size={15} />
                <strong>Prioritisation signal only:</strong> A high similarity score is not proof of ownership.
                Private verification is mandatory before handover.
              </p>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleInitiate}
              disabled={initiating}
            >
              <ShieldCheck size={17} />
              {activeMatch.verificationSession
                ? 'Continue Verification'
                : initiating
                  ? 'Preparing Questions...'
                  : 'Initiate Ownership Verification'}
              <ArrowRight size={15} />
            </button>
          </div>

          {/* Side-by-side Lost vs Found comparison */}
          <div className="dossier-split">
            {[
              { label: 'Lost Item Report', report: activeMatch.lostReport, attr: activeMatch.lostAttributes, tag: 'badge-warning' },
              { label: 'Found Item Report', report: activeMatch.foundReport, attr: activeMatch.foundAttributes, tag: 'badge-accent' },
            ].map(({ label, report, attr, tag }) => (
              <section key={label} className="surface-elevated" style={{ padding: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span className={`badge ${tag}`}>{label}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{report?.id}</span>
                </div>

                <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
                  <ItemThumbnail
                    imageUrl={report?.image_url}
                    category={report?.category}
                    title={report?.title}
                    size="sm"
                  />
                  <div>
                    <h3 style={{ fontSize: 17, marginBottom: 4 }}>{report?.title}</h3>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {report?.location} &middot;{' '}
                      {report?.occurred_at ? new Date(report.occurred_at).toLocaleDateString() : ''}
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 14 }}>
                  {report?.description}
                </p>

                <div className="surface-band" style={{ padding: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                    Detective Agent Output ({attr?.analysis_provider || 'n/a'})
                  </div>
                  {attr ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
                      <div><strong>Type:</strong> {attr.object_type}</div>
                      <div><strong>Colour:</strong> {attr.primary_color}</div>
                      <div><strong>Material:</strong> {attr.material}</div>
                      <div><strong>Brand:</strong> {attr.brand}</div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <strong>Distinctive:</strong>{' '}
                        {attr.distinctive_features?.length ? attr.distinctive_features.join(', ') : 'None extracted'}
                      </div>
                      <div style={{ gridColumn: '1 / -1' }}>
                        <strong>Confidence:</strong> {Math.round((attr.confidence || 0) * 100)}%
                      </div>
                    </div>
                  ) : (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No Detective output stored.</span>
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* Matchmaker Score Breakdown & Characteristics */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 24,
            }}
          >
            <section className="surface-elevated" style={{ padding: 20 }}>
              <h3 style={{ fontSize: 16, marginBottom: 14 }}>Matchmaker Weighted Breakdown</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {Object.entries(activeMatch.scoreBreakdown || {}).map(([key, val]) => (
                  <div key={key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                      <span>{BREAKDOWN_LABELS[key] || key}</span>
                      <strong>{val}%</strong>
                    </div>
                    <div className="score-bar-track">
                      <div className="score-bar-fill" style={{ width: `${Math.min(100, val)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="surface-elevated" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <h3 style={{ fontSize: 16, marginBottom: 6 }}>Matchmaker Explanation</h3>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>{activeMatch.explanation}</p>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: 'var(--status-success)' }}>
                  Matching Characteristics
                </div>
                {activeMatch.matchingCharacteristics?.length ? (
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {activeMatch.matchingCharacteristics.map((c, i) => (
                      <li key={i} style={{ listStyle: 'none', display: 'flex', alignItems: 'center', gap: 6, marginLeft: -18 }}>
                        <Check size={14} color="#237A54" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No strong matches recorded.</span>
                )}
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: 'var(--status-warning)' }}>
                  Conflicting / Unverified Signals
                </div>
                {activeMatch.conflictingCharacteristics?.length ? (
                  <ul style={{ margin: 0, paddingLeft: 0, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {activeMatch.conflictingCharacteristics.map((c, i) => (
                      <li key={i} style={{ listStyle: 'none', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <AlertTriangle size={14} color="#A66A19" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <XCircle size={14} color="#5A6B82" />
                    No surface conflicts detected; private traits still unverified.
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Investigation Timeline */}
          <section className="surface-band">
            <h3 style={{ fontSize: 16, marginBottom: 14 }}>Real-Time Investigation Timeline</h3>
            {detail?.timeline?.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {detail.timeline.map((log) => (
                  <div
                    key={log.id}
                    className="surface-elevated"
                    style={{
                      padding: 12,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, textTransform: 'capitalize' }}>
                        {log.agent_name} Agent &middot; <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{log.provider_used}</span>
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{log.task_description}</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={12} />
                        {log.duration_ms}ms
                      </span>
                      <StatusBadge status={log.status} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No timeline events logged yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
