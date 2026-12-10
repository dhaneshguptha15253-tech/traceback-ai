import { useState, useEffect } from 'react';
import { Search, Filter, MapPin, Calendar, Tag, Shield, X, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { ItemThumbnail } from '../components/ItemThumbnail';
import { StatusBadge } from '../components/StatusBadge';

const CATEGORIES = ['All', 'Wallet', 'Electronics', 'Accessories', 'Keys', 'Bag', 'ID Card', 'Other'];

export function DiscoverPage({ initialSearch = '', onNavigateToMatches, onStartReport }) {
  const [typeTab, setTypeTab] = useState('all');
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState('All');
  const [location, setLocation] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedReport, setSelectedReport] = useState(null);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const fetchFiltered = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getReports({
        type: typeTab,
        category: category === 'All' ? '' : category,
        location: location.trim(),
        dateFrom,
        search: search.trim(),
      });
      setReports(data.reports || []);
    } catch (err) {
      setError(err.message || 'Could not load reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFiltered();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeTab, category, dateFrom]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchFiltered();
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-kicker">Public Registry</div>
          <h1 className="section-title">Discover Lost &amp; Found Items</h1>
        </div>
        <div className="tab-bar" role="tablist" aria-label="Filter report type">
          {[
            { id: 'all', label: 'All Reports' },
            { id: 'lost', label: 'Lost Items' },
            { id: 'found', label: 'Found Items' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={typeTab === tab.id}
              className={`tab-btn ${typeTab === tab.id ? 'active' : ''}`}
              onClick={() => setTypeTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="surface-band"
        style={{
          padding: 18,
          marginBottom: 24,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
          alignItems: 'end',
        }}
      >
        <div className="field-group">
          <label className="field-label" htmlFor="discover-search">Keyword</label>
          <div style={{ position: 'relative' }}>
            <input
              id="discover-search"
              type="text"
              className="input"
              placeholder="Title, brand, colour..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="discover-cat">Category</label>
          <select
            id="discover-cat"
            className="select"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="discover-loc">Location</label>
          <input
            id="discover-loc"
            type="text"
            className="input"
            placeholder="e.g. Library, Engineering"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="discover-date">From Date</label>
          <input
            id="discover-date"
            type="date"
            className="input"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            <Search size={15} />
            Apply
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setSearch('');
              setCategory('All');
              setLocation('');
              setDateFrom('');
              setTypeTab('all');
            }}
            title="Clear filters"
          >
            <Filter size={15} />
          </button>
        </div>
      </form>

      {error && (
        <div className="badge badge-error" style={{ padding: 12, marginBottom: 16, display: 'block' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
          <div className="spinner" />
          Loading campus reports...
        </div>
      ) : reports.length === 0 ? (
        <div className="surface-band" style={{ textAlign: 'center', padding: 48 }}>
          <h3 style={{ fontSize: 18, marginBottom: 8 }}>No items match your current filters</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 18 }}>
            Try broadening your search terms or report a newly lost or found item.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => onStartReport('lost')}>
            Report an Item
          </button>
        </div>
      ) : (
        <div className="discovery-grid">
          {reports.map((item) => (
            <article key={item.id} className="item-entry">
              <ItemThumbnail
                imageUrl={item.image_url}
                category={item.category}
                title={item.title}
                size="card"
              />
              <div className="item-entry-body">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className={`badge ${item.reportType === 'lost' ? 'badge-warning' : 'badge-accent'}`}>
                      {item.reportType === 'lost' ? 'Lost' : 'Found'}
                    </span>
                    {item.is_demo === 1 && <span className="badge badge-neutral">Demo</span>}
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <h3 style={{ fontSize: 17, lineHeight: 1.3 }}>{item.title}</h3>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }} className="truncate-2">
                  {item.description}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-muted)', marginTop: 'auto' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MapPin size={13} />
                    <span>{item.location}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={13} />
                    <span>{new Date(item.occurred_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Tag size={13} />
                    <span>
                      {item.category}
                      {item.color ? ` · ${item.color}` : ''}
                      {item.brand ? ` · ${item.brand}` : ''}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-hairline)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  {item.matchCount > 0 ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={onNavigateToMatches}
                    >
                      <Sparkles size={13} />
                      {item.matchCount} Match ({item.topMatchScore}%)
                    </button>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>No match yet</span>
                  )}

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setSelectedReport(item)}
                  >
                    Inspect
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedReport && (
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
        >
          <div
            className="surface-elevated"
            style={{
              width: '100%',
              maxWidth: 580,
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: 24,
              backgroundColor: 'var(--bg-primary)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, marginBottom: 14 }}>
              <div>
                <div className="section-kicker">{selectedReport.id}</div>
                <h2 style={{ fontSize: 20 }}>{selectedReport.title}</h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedReport(null)}
              >
                <X size={16} />
              </button>
            </div>

            <ItemThumbnail
              imageUrl={selectedReport.image_url}
              category={selectedReport.category}
              title={selectedReport.title}
              size="detail"
            />

            <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 14 }}>
              <p>{selectedReport.description}</p>
              <div className="surface-band" style={{ padding: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 6, fontSize: 13 }}>
                  Detective Agent Analysis
                </div>
                {selectedReport.attributes ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
                    <div><strong>Object Type:</strong> {selectedReport.attributes.object_type}</div>
                    <div><strong>Primary Colour:</strong> {selectedReport.attributes.primary_color}</div>
                    <div><strong>Material:</strong> {selectedReport.attributes.material}</div>
                    <div><strong>Brand:</strong> {selectedReport.attributes.brand}</div>
                    <div>
                      <strong>Confidence:</strong> {Math.round((selectedReport.attributes.confidence || 0) * 100)}% (
                      {selectedReport.attributes.analysis_provider})
                    </div>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Analysis unavailable.</div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: 12,
                  borderRadius: 6,
                  backgroundColor: 'var(--surface-muted-blue)',
                  fontSize: 13,
                }}
              >
                <Shield size={16} color="#315FE8" />
                <span>
                  {selectedReport.hasPrivateVerificationDetails
                    ? 'Private identifying details are stored securely by Guardian Agent and hidden from public views.'
                    : 'No extra private details recorded on this report.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
