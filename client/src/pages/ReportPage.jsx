import { useState, useEffect } from 'react';
import { Upload, ShieldAlert, CheckCircle2, ArrowRight, ImageOff } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

const CATEGORIES = ['Wallet', 'Electronics', 'Accessories', 'Keys', 'Bag', 'ID Card', 'Other'];

export function ReportPage({ initialType = 'lost', onCreatedAndInspect, onGoToDiscover }) {
  const [reportType, setReportType] = useState(initialType);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Wallet');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [distinctiveFeatures, setDistinctiveFeatures] = useState('');
  const [location, setLocation] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [contactPreference, setContactPreference] = useState('in-app');
  const [reporterName, setReporterName] = useState('');

  // Protected Proof-of-Ownership details
  const [privateInsideItems, setPrivateInsideItems] = useState('');
  const [privateCardholder, setPrivateCardholder] = useState('');
  const [privateHiddenMark, setPrivateHiddenMark] = useState('');

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [fileError, setFileError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submissionResult, setSubmissionResult] = useState(null);

  useEffect(() => {
    setReportType(initialType);
  }, [initialType]);

  const handleImageChange = (e) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) {
      setImageFile(null);
      setImagePreview('');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setFileError('Unsupported image format. Please choose a JPG, PNG, WebP, or GIF file.');
      setImageFile(null);
      setImagePreview('');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError('Image file must be 5 MB or smaller.');
      setImageFile(null);
      setImagePreview('');
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (title.trim().length < 3) {
      setFormError('Item name must be at least 3 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Please enter at least 10 characters describing the item.');
      return;
    }
    if (location.trim().length < 2) {
      setFormError('Please specify the campus location.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('reportType', reportType);
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('description', description.trim());
      fd.append('color', color.trim());
      fd.append('brand', brand.trim());
      fd.append('distinctiveFeatures', distinctiveFeatures.trim());
      fd.append('location', location.trim());
      fd.append('occurredAt', occurredAt);
      fd.append('contactPreference', contactPreference);
      fd.append('reporterName', reporterName.trim() || 'Campus Member');
      fd.append('privateInsideItems', privateInsideItems.trim());
      fd.append('privateCardholder', privateCardholder.trim());
      fd.append('privateHiddenMark', privateHiddenMark.trim());
      if (imageFile) {
        fd.append('image', imageFile);
      }

      const result = await api.createReport(fd);
      setSubmissionResult(result);
    } catch (err) {
      setFormError(err.message || 'Unable to submit report. Please verify fields and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submissionResult) {
    const { report, matches, investigationId, orchestrationError } = submissionResult;
    return (
      <div style={{ maxWidth: 820 }}>
        <div className="section-header">
          <div>
            <div className="section-kicker">Investigation Initiated &middot; {investigationId || report.id}</div>
            <h1 className="section-title">Report Submitted &amp; Analyzed</h1>
          </div>
          <StatusBadge status={report.status} />
        </div>

        <div className="surface-band" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <CheckCircle2 size={20} color="#237A54" />
            <strong>{report.title}</strong>
          </div>
          <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
            Report ID <code>{report.id}</code> has been persisted and processed through the Detective and Matchmaker
            agents. Any private identifying details have been isolated for Guardian verification.
          </p>
          {orchestrationError && (
            <div className="badge badge-warning" style={{ marginTop: 10 }}>
              Note: AI pipeline reported an issue ({orchestrationError}), but your report was saved safely.
            </div>
          )}
        </div>

        {report.attributes && (
          <div className="surface-elevated" style={{ padding: 20, marginBottom: 24 }}>
            <h3 style={{ fontSize: 16, marginBottom: 12 }}>Detective Agent Extraction Output</h3>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 12,
                fontSize: 14,
              }}
            >
              <div>
                <div className="field-hint">Object Type</div>
                <strong>{report.attributes.object_type}</strong>
              </div>
              <div>
                <div className="field-hint">Primary Colour</div>
                <strong>{report.attributes.primary_color}</strong>
              </div>
              <div>
                <div className="field-hint">Material</div>
                <strong>{report.attributes.material}</strong>
              </div>
              <div>
                <div className="field-hint">Confidence</div>
                <strong>{Math.round((report.attributes.confidence || 0) * 100)}%</strong>
              </div>
            </div>
            {report.attributes.summary && (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 12 }}>
                {report.attributes.summary}
              </p>
            )}
          </div>
        )}

        <div className="surface-elevated" style={{ padding: 20, marginBottom: 24 }}>
          <h3 style={{ fontSize: 16, marginBottom: 10 }}>
            Matchmaker Results ({matches?.length || 0} candidate match{matches?.length === 1 ? '' : 'es'})
          </h3>
          {!matches || matches.length === 0 ? (
            <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
              No existing opposite-type reports crossed the similarity threshold yet. Your report remains active and
              will be matched automatically when new reports arrive.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="surface-band"
                  style={{
                    padding: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {m.similarity_score}% Similarity &middot; Match {m.id}
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {m.explanation}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onCreatedAndInspect(m.id)}
                  >
                    Investigate
                    <ArrowRight size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSubmissionResult(null);
              setTitle('');
              setDescription('');
              setPrivateInsideItems('');
              setPrivateCardholder('');
              setPrivateHiddenMark('');
              setImageFile(null);
              setImagePreview('');
            }}
          >
            Submit Another Report
          </button>
          <button type="button" className="btn btn-outline" onClick={onGoToDiscover}>
            Browse Discovery Registry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 880 }}>
      <div className="section-header">
        <div>
          <div className="section-kicker">Intake &amp; Analysis</div>
          <h1 className="section-title">Report a Lost or Found Item</h1>
        </div>
        <div className="tab-bar" role="group" aria-label="Report type">
          <button
            type="button"
            className={`tab-btn ${reportType === 'lost' ? 'active' : ''}`}
            onClick={() => setReportType('lost')}
          >
            I Lost an Item
          </button>
          <button
            type="button"
            className={`tab-btn ${reportType === 'found' ? 'active' : ''}`}
            onClick={() => setReportType('found')}
          >
            I Found an Item
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {formError && (
          <div className="badge badge-error" style={{ padding: 12, display: 'block', fontSize: 13 }}>
            {formError}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 18,
          }}
        >
          <div className="field-group">
            <label className="field-label" htmlFor="rep-title">Item Name *</label>
            <input
              id="rep-title"
              type="text"
              className="input"
              placeholder="e.g. Black Leather Wallet"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-cat">Category *</label>
            <select
              id="rep-cat"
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
            <label className="field-label" htmlFor="rep-color">Primary Colour</label>
            <input
              id="rep-color"
              type="text"
              className="input"
              placeholder="e.g. Black, Silver, Navy Blue"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-brand">Brand (if known)</label>
            <input
              id="rep-brand"
              type="text"
              className="input"
              placeholder="e.g. Bellroy, Apple, Hydro Flask"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-loc">Location *</label>
            <input
              id="rep-loc"
              type="text"
              className="input"
              placeholder="e.g. Central Library 2nd Floor"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-date">Date &amp; Approximate Time *</label>
            <input
              id="rep-date"
              type="datetime-local"
              className="input"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="rep-desc">Public Description *</label>
          <textarea
            id="rep-desc"
            className="textarea"
            placeholder="Describe general appearance, size, material, and context where it was lost or found..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 18,
          }}
        >
          <div className="field-group">
            <label className="field-label" htmlFor="rep-feat">Visible Distinctive Features</label>
            <input
              id="rep-feat"
              type="text"
              className="input"
              placeholder="e.g. Silver corner emblem, small scratch on front"
              value={distinctiveFeatures}
              onChange={(e) => setDistinctiveFeatures(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-contact">Contact Preference</label>
            <select
              id="rep-contact"
              className="select"
              value={contactPreference}
              onChange={(e) => setContactPreference(e.target.value)}
            >
              <option value="in-app">In-App Supervised Notifications</option>
              <option value="campus-desk">Campus Lost &amp; Found Desk Handover</option>
              <option value="email">Campus Email After Verification</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="rep-name">Your Name / Campus Alias</label>
            <input
              id="rep-name"
              type="text"
              className="input"
              placeholder="Optional (defaults to Campus Member)"
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
            />
          </div>
        </div>

        {/* Image Upload */}
        <div className="surface-elevated" style={{ padding: 18 }}>
          <div className="field-label" style={{ marginBottom: 6 }}>
            Item Photograph (Optional — Analyzed by Multimodal Detective Agent)
          </div>
          <p className="field-hint" style={{ marginBottom: 12 }}>
            Accepted formats: JPG, PNG, WebP, GIF up to 5 MB.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={15} />
              Choose Image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageChange}
                style={{ display: 'none' }}
              />
            </label>
            {imagePreview ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <img
                  src={imagePreview}
                  alt="Preview"
                  style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border-hairline)' }}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setImageFile(null);
                    setImagePreview('');
                  }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <span style={{ fontSize: 13, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ImageOff size={15} />
                No photograph selected
              </span>
            )}
          </div>
          {fileError && (
            <div className="badge badge-error" style={{ marginTop: 10 }}>
              {fileError}
            </div>
          )}
        </div>

        {/* Private Identifying Details (Guardian Vault) */}
        <div className="surface-band" style={{ borderLeft: '3px solid var(--accent-primary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <ShieldAlert size={18} color="#315FE8" />
            <h3 style={{ fontSize: 16 }}>
              Private Identifying Details (Hidden from Public Discovery)
            </h3>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            These details are never exposed in search results or public APIs. Guardian Agent uses them to verify
            rightful ownership when a potential match is discovered.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: 14,
            }}
          >
            <div className="field-group">
              <label className="field-label" htmlFor="priv-inside">Contents / Attached Objects</label>
              <input
                id="priv-inside"
                type="text"
                className="input"
                placeholder="e.g. Red metro card, brass mailbox key"
                value={privateInsideItems}
                onChange={(e) => setPrivateInsideItems(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="priv-sleeve">Inner Sleeve / Cardholder Colour</label>
              <input
                id="priv-sleeve"
                type="text"
                className="input"
                placeholder="e.g. Emerald green slim cardholder"
                value={privateCardholder}
                onChange={(e) => setPrivateCardholder(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="priv-mark">Concealed Mark / Engraving / Lockscreen</label>
              <input
                id="priv-mark"
                type="text"
                className="input"
                placeholder="e.g. Initials A.M. inside flap"
                value={privateHiddenMark}
                onChange={(e) => setPrivateHiddenMark(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? (
              <>
                <div className="spinner" style={{ borderTopColor: '#fff' }} />
                Running Detective &amp; Matchmaker Agents...
              </>
            ) : (
              <>Submit {reportType === 'lost' ? 'Lost' : 'Found'} Report</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
