import { useState, useEffect } from 'react';
import { Lock, ShieldCheck, AlertCircle, UserCheck, ArrowRight, EyeOff } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

export function VerificationPage({ selectedMatchId, onSelectMatch, onGoToRecovery }) {
  const [matches, setMatches] = useState([]);
  const [matchDetail, setMatchDetail] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [session, setSession] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [answers, setAnswers] = useState({});
  const [lastEval, setLastEval] = useState(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadMatches = async () => {
    const res = await api.getMatches(0);
    const list = res.matches || [];
    setMatches(list);
    return list;
  };

  const loadSessionForMatch = async (matchId) => {
    if (!matchId) return;
    setLoading(true);
    setError('');
    setLastEval(null);
    try {
      const detail = await api.getMatch(matchId);
      setMatchDetail(detail.match);
      if (detail.questions && detail.questions.length > 0) {
        setSession(detail.match.verificationSession);
        setQuestions(detail.questions);
        setAttempts(detail.attempts || []);
      } else {
        // Initiate session with Guardian Agent
        const initRes = await api.verifyMatch(matchId, { action: 'initiate' });
        setSession(initRes.session);
        setQuestions(initRes.questions || []);
        setAttempts(initRes.attempts || []);
      }
      setAnswers({});
    } catch (err) {
      setError(err.message || 'Could not load verification session.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const list = await loadMatches();
        const target = selectedMatchId || list[0]?.id;
        if (target) {
          if (!selectedMatchId) onSelectMatch(target);
          await loadSessionForMatch(target);
        } else {
          setLoading(false);
        }
      } catch (err) {
        setError(err.message);
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMatchId]);

  const handleSubmitAnswers = async (e) => {
    e.preventDefault();
    if (!selectedMatchId || !session) return;
    setSubmitting(true);
    setError('');
    try {
      const formatted = questions.map((q) => ({
        questionId: q.id,
        questionIndex: q.question_index,
        answer: answers[q.id] || '',
      }));
      const res = await api.verifyMatch(selectedMatchId, {
        sessionId: session.id,
        answers: formatted,
      });
      setSession(res.session);
      setLastEval(res.evaluation);
      await loadSessionForMatch(selectedMatchId);
      setLastEval(res.evaluation);
    } catch (err) {
      setError(err.message || 'Verification evaluation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualReview = async () => {
    if (!selectedMatchId || !session) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.verifyMatch(selectedMatchId, {
        sessionId: session.id,
        requestManualReview: true,
        reviewerNotes: 'Claimant requested manual campus desk inspection.',
      });
      setSession(res.session);
      setLastEval(res.evaluation);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveManual = async () => {
    if (!selectedMatchId) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.verifyMatch(selectedMatchId, {
        action: 'approve_manual',
        reviewerNotes: 'Verified via in-person campus ID check (Demo Custodian).',
      });
      setSession(res.session);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (matches.length === 0 && !loading) {
    return (
      <div className="surface-band" style={{ textAlign: 'center', padding: 48 }}>
        <h2 style={{ fontSize: 20, marginBottom: 8 }}>No Active Verification Candidates</h2>
        <p style={{ color: 'var(--text-secondary)' }}>
          Verification sessions begin only after Matchmaker discovers a candidate lost/found match.
        </p>
      </div>
    );
  }

  const attemptsRemaining = session ? Math.max(0, session.max_attempts - session.attempt_count) : 3;
  const isLocked = session && (session.status === 'passed' || session.attempt_count >= session.max_attempts);

  return (
    <div style={{ maxWidth: 960 }}>
      <div className="section-header">
        <div>
          <div className="section-kicker">Guardian Agent &middot; Proof-of-Ownership Protocol</div>
          <h1 className="section-title">Ownership Verification</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {matches.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`btn btn-sm ${selectedMatchId === m.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onSelectMatch(m.id)}
            >
              {m.lostReport?.title?.slice(0, 20) || m.id}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="badge badge-error" style={{ padding: 12, marginBottom: 16, display: 'block' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
          <div className="spinner" /> Loading Guardian verification gate...
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.9fr', gap: 24 }} className="dossier-split">
          {/* Left: Verification Q&A Form */}
          <section className="surface-elevated" style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Match {selectedMatchId} &middot; Attempt {session?.attempt_count || 0} of {session?.max_attempts || 3}
                </div>
                <h2 style={{ fontSize: 19 }}>{matchDetail?.lostReport?.title}</h2>
              </div>
              <StatusBadge status={session?.status || 'pending'} />
            </div>

            {session?.guardian_summary && (
              <div
                className="surface-band"
                style={{
                  padding: 14,
                  marginBottom: 18,
                  fontSize: 14,
                  borderLeft: `3px solid ${
                    session.status === 'passed'
                      ? 'var(--status-success)'
                      : session.status === 'failed'
                        ? 'var(--status-error)'
                        : 'var(--status-warning)'
                  }`,
                }}
              >
                {session.guardian_summary}
              </div>
            )}

            {session?.status === 'passed' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--status-success)', fontWeight: 700 }}>
                  <ShieldCheck size={20} />
                  Evidence-based verification passed ({session.overall_confidence}% score).
                </div>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                  Guardian has unlocked Recovery Agent coordination. Proceed to the Recovery Center to complete supervised handover.
                </p>
                <div>
                  <button type="button" className="btn btn-primary" onClick={onGoToRecovery}>
                    Open Recovery Center
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitAnswers} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {questions.map((q) => (
                  <div key={q.id} className="field-group">
                    <label className="field-label" htmlFor={`vq-${q.id}`}>
                      Question {q.question_index}: {q.question_text}
                    </label>
                    <input
                      id={`vq-${q.id}`}
                      type="text"
                      className="input"
                      placeholder="Enter specific private detail..."
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      disabled={isLocked || submitting}
                      required
                    />
                  </div>
                ))}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', paddingTop: 6 }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleManualReview}
                    disabled={submitting || session?.status === 'manual_review'}
                  >
                    <UserCheck size={15} />
                    Request Manual Review
                  </button>

                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isLocked || submitting || attemptsRemaining === 0}
                  >
                    {submitting ? 'Evaluating Evidence...' : 'Submit Verification Answers'}
                  </button>
                </div>
              </form>
            )}

            {/* Per-question evaluation feedback (without exposing expected answers!) */}
            {lastEval?.perQuestion && (
              <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border-hairline)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                  Latest Evidence Evaluation ({lastEval.overallScore}%)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {lastEval.perQuestion.map((pq) => (
                    <div
                      key={pq.questionId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        fontSize: 13,
                        padding: '8px 10px',
                        backgroundColor: 'var(--bg-secondary)',
                        borderRadius: 6,
                      }}
                    >
                      <span>Q{pq.questionIndex}: {pq.reason}</span>
                      <span
                        className={`badge ${
                          pq.status === 'corroborated'
                            ? 'badge-success'
                            : pq.status === 'contradictory'
                              ? 'badge-error'
                              : 'badge-warning'
                        }`}
                      >
                        {pq.status} ({pq.score}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right: Privacy Protocol & Attempt History */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="surface-band">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Lock size={17} color="#315FE8" />
                <h3 style={{ fontSize: 16 }}>Privacy &amp; Anti-Fraud Guard</h3>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <li>
                  <EyeOff size={13} style={{ display: 'inline', marginRight: 5 }} />
                  Expected answers and hidden traits are stored strictly server-side and never sent to the browser.
                </li>
                <li>
                  Deterministic evidence scoring rejects vague guesses and flags colour or item contradictions.
                </li>
                <li>
                  Repeated attempts are capped at {session?.max_attempts || 3} tries before escalating to manual custodian review.
                </li>
                <li>
                  Automated scores never certify ownership alone — final handover happens at a supervised campus desk.
                </li>
              </ul>
            </div>

            {session?.status === 'manual_review' && (
              <div className="surface-elevated" style={{ padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <AlertCircle size={16} color="#A66A19" />
                  <strong style={{ fontSize: 14 }}>Custodian Manual Review</strong>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                  In demo mode, you can simulate a campus desk custodian verifying the student&rsquo;s physical ID and approving recovery.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleApproveManual}
                  disabled={submitting}
                >
                  Approve as Campus Custodian
                </button>
              </div>
            )}

            <div className="surface-elevated" style={{ padding: 16 }}>
              <h3 style={{ fontSize: 15, marginBottom: 10 }}>Verification Attempt Log</h3>
              {attempts.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>No attempts submitted yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {attempts.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 13,
                        paddingBottom: 8,
                        borderBottom: '1px solid var(--border-hairline)',
                      }}
                    >
                      <span>Attempt #{a.attempt_number} ({a.score}%)</span>
                      <StatusBadge status={a.result} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
