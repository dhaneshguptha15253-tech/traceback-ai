import { useState } from 'react';
import {
  Search,
  PlusCircle,
  PackageCheck,
  ShieldCheck,
  ArrowRight,
  Cpu,
  Clock,
  Sparkles,
} from 'lucide-react';
import { ItemThumbnail } from '../components/ItemThumbnail';
import { StatusBadge } from '../components/StatusBadge';

export function OverviewPage({
  reports,
  matches,
  recoveries,
  logs,
  onSearchNavigate,
  onStartReport,
  onInspectMatch,
  onNavigate,
  onOpenDemoGuide,
}) {
  const [searchTerm, setSearchTerm] = useState('');

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    onSearchNavigate(searchTerm.trim());
  };

  const recentReports = reports.slice(0, 5);
  const topMatches = matches.slice(0, 3);
  const recentLogs = logs.slice(0, 4);

  return (
    <div>
      {/* Purpose-driven split editorial hero */}
      <section className="hero-split">
        <div>
          <div className="section-kicker">Campus Lost &amp; Found Investigation Network</div>
          <h1 className="hero-headline">Find what matters. Bring it back.</h1>
          <p className="hero-lead">
            TRACEBACK AI investigates ownership before revealing sensitive item details. Four specialized
            agents analyze submissions, rank candidate matches, verify hidden proof-of-ownership traits,
            and coordinate supervised campus handovers.
          </p>

          <form onSubmit={handleSearchSubmit} className="hero-search-row">
            <div className="hero-search-input-wrap">
              <Search size={17} />
              <input
                type="text"
                className="input"
                placeholder="Search lost or found items (e.g. black wallet, AirPods, Central Library)..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search lost and found items"
              />
            </div>
            <button type="submit" className="btn btn-secondary">
              Search
            </button>
          </form>

          <div className="hero-cta-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onStartReport('lost')}
            >
              <PlusCircle size={17} />
              Report Lost Item
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => onStartReport('found')}
            >
              <PackageCheck size={17} />
              Report Found Item
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onOpenDemoGuide}
            >
              <Sparkles size={16} />
              Guided Demo
            </button>
          </div>
        </div>

        {/* Distinct structural panel for Proof-of-Ownership Protocol */}
        <aside className="protocol-brief">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ShieldCheck size={18} color="#315FE8" />
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15 }}>
              Proof-of-Ownership Protocol
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Similarity scores never prove ownership. Every claim passes a gated multi-agent sequence:
          </p>
          <div className="protocol-steps">
            <div className="protocol-step">
              <span className="protocol-num">1</span>
              <div>
                <strong>Detective</strong> extracts observable attributes without fabricating details.
              </div>
            </div>
            <div className="protocol-step">
              <span className="protocol-num">2</span>
              <div>
                <strong>Matchmaker</strong> scores candidates across 6 weighted signals and flags conflicts.
              </div>
            </div>
            <div className="protocol-step">
              <span className="protocol-num">3</span>
              <div>
                <strong>Guardian</strong> challenges claimants using protected private details.
              </div>
            </div>
            <div className="protocol-step">
              <span className="protocol-num">4</span>
              <div>
                <strong>Recovery</strong> coordinates a supervised desk handover requiring dual confirmation.
              </div>
            </div>
          </div>
        </aside>
      </section>

      {/* Two asymmetric content columns: Potential Matches + Recent Activity Ledger */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 32,
          marginBottom: 40,
        }}
      >
        <section>
          <div className="section-header">
            <div>
              <div className="section-kicker">Candidate Queue</div>
              <h2 className="section-title">Potential Matches</h2>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('investigations')}
            >
              View all ({matches.length})
            </button>
          </div>

          {topMatches.length === 0 ? (
            <div className="surface-band">
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                No candidate matches discovered yet. Submit a lost or found item to trigger the Matchmaker Agent.
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {topMatches.map((m) => (
                <div
                  key={m.id}
                  className="surface-elevated"
                  style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>
                      {m.similarityScore}% similarity
                    </span>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {m.isDemo && <span className="badge badge-neutral">Demo Data</span>}
                      <StatusBadge status={m.status} />
                    </div>
                  </div>
                  <div style={{ fontSize: 14 }}>
                    <strong>Lost:</strong> {m.lostReport?.title}
                    <br />
                    <strong>Found:</strong> {m.foundReport?.title}
                  </div>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }} className="truncate-2">
                    {m.explanation}
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {m.lostReport?.location}
                    </span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onInspectMatch(m.id)}
                    >
                      Investigate
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="section-header">
            <div>
              <div className="section-kicker">Campus Stream</div>
              <h2 className="section-title">Recent Lost &amp; Found Activity</h2>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('discover')}
            >
              Browse items
            </button>
          </div>

          {recentReports.length === 0 ? (
            <div className="surface-band">
              <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>No reports filed yet.</p>
            </div>
          ) : (
            <div className="ledger-list">
              {recentReports.map((item) => (
                <div key={item.id} className="ledger-row">
                  <ItemThumbnail
                    imageUrl={item.image_url}
                    category={item.category}
                    title={item.title}
                    size="sm"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 3 }}>
                      <span
                        className={`badge ${
                          item.reportType === 'lost' ? 'badge-warning' : 'badge-accent'
                        }`}
                      >
                        {item.reportType === 'lost' ? 'Lost' : 'Found'}
                      </span>
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</span>
                      {item.is_demo === 1 && <span className="badge badge-neutral">Demo</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {item.location} &middot; {new Date(item.occurred_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="ledger-row-action">
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom strip: AI Investigation Telemetry + Recovery Progress */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: 32,
        }}
      >
        <section className="surface-band">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <div className="section-kicker">Orchestrator Log</div>
              <h3 style={{ fontSize: 18 }}>Latest AI Investigation Activity</h3>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('activity')}
            >
              <Cpu size={14} />
              Agent Console
            </button>
          </div>
          {recentLogs.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No agent executions recorded yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    fontSize: 13,
                    paddingBottom: 10,
                    borderBottom: '1px solid var(--border-hairline)',
                  }}
                >
                  <div>
                    <strong style={{ textTransform: 'capitalize' }}>{log.agent_name} Agent</strong>
                    <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{log.task_description}</div>
                  </div>
                  <StatusBadge status={log.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="surface-band">
          <div className="section-header" style={{ marginBottom: 14 }}>
            <div>
              <div className="section-kicker">Handover Pipeline</div>
              <h3 style={{ fontSize: 18 }}>Recovery Progress</h3>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onNavigate('recovery')}
            >
              Recovery Center
            </button>
          </div>
          {recoveries.length === 0 ? (
            <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              <p style={{ marginBottom: 10 }}>
                No active handover cases yet. Recovery cases open automatically only after a claimant passes
                Guardian&rsquo;s Proof-of-Ownership check.
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                <Clock size={14} />
                <span>{matches.length} candidate match(es) awaiting or undergoing verification</span>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recoveries.slice(0, 3).map((rec) => (
                <div
                  key={rec.id}
                  className="surface-elevated"
                  style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      {rec.lostReport?.title || rec.id}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {rec.handover_location}
                    </div>
                  </div>
                  <StatusBadge status={rec.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
