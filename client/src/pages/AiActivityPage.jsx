import { useState, useEffect } from 'react';
import { RefreshCw, Cpu, AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

export function AiActivityPage({ onRefreshAll }) {
  const [agents, setAgents] = useState([]);
  const [logs, setLogs] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadData = async (liveProbe = false) => {
    if (liveProbe) setProbing(true);
    else setLoading(true);
    try {
      const [agentRes, invRes, healthRes] = await Promise.all([
        api.getAgentsStatus(),
        api.getInvestigations(),
        api.getHealth(liveProbe),
      ]);
      setAgents(agentRes.agents || []);
      setLogs(invRes.logs || []);
      setHealth(healthRes);
    } finally {
      setLoading(false);
      setProbing(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      await loadData(false);
      if (onRefreshAll) onRefreshAll();
    } finally {
      setResetting(false);
    }
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="section-kicker">Live Multi-Agent Telemetry</div>
          <h1 className="section-title">AI Agent Activity &amp; Provider Health</h1>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleResetDemo}
            disabled={resetting}
          >
            <RotateCcw size={14} />
            {resetting ? 'Resetting Demo...' : 'Reset Demo Data'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadData(true)}
            disabled={probing}
          >
            <RefreshCw size={14} />
            {probing ? 'Probing AI Providers...' : 'Run Live Provider Check'}
          </button>
        </div>
      </div>

      {/* Provider Health Strip */}
      {health?.ai && (
        <div
          className="surface-band"
          style={{
            padding: 18,
            marginBottom: 24,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 16,
          }}
        >
          <div>
            <div className="field-hint">Primary Provider (OpenRouter)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              {health.ai.providers.openrouter.configured ? (
                <CheckCircle2 size={16} color="#237A54" />
              ) : (
                <AlertTriangle size={16} color="#A66A19" />
              )}
              <strong>{health.ai.providers.openrouter.model}</strong>
              <span className="badge badge-neutral">
                {health.ai.providers.openrouter.liveStatus}
              </span>
            </div>
          </div>

          <div>
            <div className="field-hint">Fallback Provider (Google Gemini)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              {health.ai.providers.gemini.configured ? (
                <CheckCircle2 size={16} color="#237A54" />
              ) : (
                <AlertTriangle size={16} color="#A66A19" />
              )}
              <strong>{health.ai.providers.gemini.model}</strong>
              <span className="badge badge-neutral">
                {health.ai.providers.gemini.liveStatus}
              </span>
            </div>
          </div>

          <div>
            <div className="field-hint">Storage &amp; Persistence</div>
            <div style={{ fontSize: 13, marginTop: 4 }}>
              SQLite connected ({health.database?.counts?.lost || 0} lost / {health.database?.counts?.found || 0} found)
              &middot; Media: <strong>{health.storage?.driver}</strong>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 32, color: 'var(--text-muted)' }}>
          <div className="spinner" /> Loading agent telemetry...
        </div>
      ) : (
        <>
          {/* 4 Specialized Agents Table/Rows */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 18,
              marginBottom: 32,
            }}
          >
            {agents.map((ag) => (
              <section key={ag.id} className="surface-elevated" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Cpu size={17} color="#315FE8" />
                    <h2 style={{ fontSize: 17 }}>{ag.name}</h2>
                  </div>
                  <StatusBadge status={ag.currentStatus} />
                </div>

                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  {ag.role}
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{ag.responsibility}</p>

                <div className="surface-band" style={{ padding: 12, fontSize: 12, marginTop: 'auto' }}>
                  <div><strong>Last Task:</strong> {ag.currentTask}</div>
                  <div style={{ marginTop: 4 }}>
                    <strong>Engine:</strong> {ag.providerUsed} &middot; <strong>Runs:</strong> {ag.stats.totalRuns}
                  </div>
                  {ag.lastExecution && (
                    <div style={{ marginTop: 4, color: 'var(--text-muted)' }}>
                      {new Date(ag.lastExecution).toLocaleString()} ({ag.durationMs}ms)
                    </div>
                  )}
                  {ag.lastError && (
                    <div style={{ marginTop: 6, color: 'var(--status-warning)' }}>
                      <strong>Fallback reason:</strong> {ag.lastError}
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* Real Execution Log Ledger */}
          <section>
            <div className="section-header">
              <div>
                <div className="section-kicker">Audit Trail</div>
                <h2 className="section-title">Recent Agent Execution Logs</h2>
              </div>
            </div>

            {logs.length === 0 ? (
              <div className="surface-band">No execution logs yet.</div>
            ) : (
              <div className="ledger-list">
                {logs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="ledger-row"
                    style={{ gridTemplateColumns: '120px 1fr auto' }}
                  >
                    <div>
                      <strong style={{ textTransform: 'capitalize', fontSize: 13 }}>{log.agent_name}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{log.investigation_id}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 14 }}>{log.task_description}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Provider: {log.provider_used} &middot; {log.duration_ms}ms &middot;{' '}
                        {new Date(log.created_at).toLocaleString()}
                      </div>
                    </div>
                    <StatusBadge status={log.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
