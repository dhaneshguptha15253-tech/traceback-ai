const { getDb } = require('../database/db');
const { checkProviderHealth } = require('../services/aiProvider');
const { getStorageDiagnostics } = require('../services/storageService');
const { runDetectiveAgent } = require('../agents/detective');
const { handleRecoveryConfirmation } = require('../services/orchestrator');
const { listNotifications, markNotificationRead } = require('../services/notificationService');
const { resetDemoData } = require('../database/seed');
const { DEFAULT_WEIGHTS, normalizeWeights } = require('../services/matchingService');

let activeMatchWeights = { ...DEFAULT_WEIGHTS };

async function getHealth(req, res) {
  const db = getDb();
  let dbHealthy = false;
  let reportCounts = { lost: 0, found: 0, matches: 0, recoveries: 0 };
  try {
    reportCounts = {
      lost: db.prepare('SELECT COUNT(*) as c FROM lost_reports').get().c,
      found: db.prepare('SELECT COUNT(*) as c FROM found_reports').get().c,
      matches: db.prepare('SELECT COUNT(*) as c FROM potential_matches').get().c,
      recoveries: db.prepare('SELECT COUNT(*) as c FROM recovery_cases').get().c,
    };
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const liveProbe = req.query.probe === 'true';
  const ai = await checkProviderHealth({ liveProbe });

  res.json({
    status: dbHealthy ? 'ok' : 'degraded',
    service: 'TRACEBACK AI',
    timestamp: new Date().toISOString(),
    database: {
      connected: dbHealthy,
      counts: reportCounts,
    },
    storage: getStorageDiagnostics(),
    ai,
  });
}

function getInvestigations(req, res) {
  const db = getDb();
  const limit = Number(req.query.limit) || 60;
  const logs = db
    .prepare('SELECT * FROM agent_execution_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit)
    .map((l) => ({
      ...l,
      inputSummary: JSON.parse(l.input_summary_json || '{}'),
      output: JSON.parse(l.output_json || '{}'),
    }));

  res.json({ logs, total: logs.length });
}

const AGENT_RESPONSIBILITIES = {
  detective: {
    name: 'Detective Agent',
    role: 'Multimodal Item Analysis',
    responsibility:
      'Extracts object type, primary colour, material, brand, visible markings, and distinctive features from reports and uploaded photos without fabricating unobserved traits.',
  },
  matchmaker: {
    name: 'Matchmaker Agent',
    role: 'Weighted Candidate Discovery',
    responsibility:
      'Ranks lost-and-found pairs using configurable weighted similarity (category, colour, distinctive features, description, location, date) and flags conflicting evidence.',
  },
  guardian: {
    name: 'Guardian Agent',
    role: 'Proof-of-Ownership & Anti-Fraud',
    responsibility:
      'Protects undisclosed identifying traits, generates non-leading verification questions, evaluates claimant answers deterministically, and flags ambiguous claims.',
  },
  recovery: {
    name: 'Recovery Agent',
    role: 'Supervised Handover Coordination',
    responsibility:
      'Creates recovery cases after verification passes, suggests monitored public campus desks, tracks dual-party confirmations, and closes cases only when both confirm.',
  },
};

function getAgentsStatus(_req, res) {
  const db = getDb();
  const agents = Object.entries(AGENT_RESPONSIBILITIES).map(([key, meta]) => {
    const latest = db
      .prepare('SELECT * FROM agent_execution_logs WHERE agent_name = ? ORDER BY created_at DESC LIMIT 1')
      .get(key);
    const stats = db
      .prepare(
        `SELECT
          COUNT(*) as totalRuns,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completedRuns,
          SUM(CASE WHEN status = 'fallback' THEN 1 ELSE 0 END) as fallbackRuns,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failedRuns
        FROM agent_execution_logs WHERE agent_name = ?`
      )
      .get(key);

    return {
      id: key,
      ...meta,
      currentStatus: latest ? latest.status : 'idle',
      lastExecution: latest ? latest.created_at : null,
      providerUsed: latest ? latest.provider_used : 'none',
      currentTask: latest ? latest.task_description : 'Standby — awaiting trigger',
      lastOutput: latest ? JSON.parse(latest.output_json || '{}') : null,
      lastError: latest?.error_message || null,
      durationMs: latest ? latest.duration_ms : 0,
      stats: {
        totalRuns: stats?.totalRuns || 0,
        completedRuns: stats?.completedRuns || 0,
        fallbackRuns: stats?.fallbackRuns || 0,
        failedRuns: stats?.failedRuns || 0,
      },
    };
  });

  res.json({ agents });
}

function listRecoveryCases(_req, res) {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM recovery_cases ORDER BY created_at DESC').all();
  const cases = rows.map((rec) => {
    const match = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(rec.match_id);
    const lost = match
      ? db.prepare('SELECT id, title, category, location, color, image_url FROM lost_reports WHERE id = ?').get(match.lost_report_id)
      : null;
    const found = match
      ? db.prepare('SELECT id, title, category, location, color, image_url FROM found_reports WHERE id = ?').get(match.found_report_id)
      : null;

    return {
      ...rec,
      ownerConfirmed: Boolean(rec.owner_confirmed),
      finderConfirmed: Boolean(rec.finder_confirmed),
      isDemo: Boolean(rec.is_demo),
      similarityScore: match?.similarity_score || null,
      lostReport: lost,
      foundReport: found,
    };
  });

  res.json({ cases, total: cases.length });
}

function confirmRecovery(req, res, next) {
  try {
    const { id } = req.params;
    const { party } = req.body || {};
    const updated = handleRecoveryConfirmation(id, party);
    res.json({
      case: {
        ...updated,
        ownerConfirmed: Boolean(updated.owner_confirmed),
        finderConfirmed: Boolean(updated.finder_confirmed),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function analyzeItemStandalone(req, res, next) {
  try {
    const { title, category, description, color, brand, distinctiveFeatures, location, occurredAt } = req.body || {};
    if (!title && !description) {
      return res.status(400).json({ error: 'Provide at least an item title or description to analyze.' });
    }
    const imageBase64 = req.file
      ? { mimeType: req.file.mimetype, base64: req.file.buffer.toString('base64') }
      : null;

    const result = await runDetectiveAgent({
      reportType: req.body?.reportType || 'ad-hoc',
      title: title || 'Unspecified Item',
      category: category || 'General',
      description: description || title || '',
      color: color || '',
      brand: brand || '',
      distinctiveFeatures: distinctiveFeatures || '',
      location: location || '',
      occurredAt: occurredAt || new Date().toISOString(),
      imageBase64,
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

function getNotifications(req, res) {
  const notifications = listNotifications({ limit: req.query.limit || 30 });
  res.json({ notifications });
}

function readNotification(req, res) {
  const updated = markNotificationRead(req.params.id);
  if (!updated) return res.status(404).json({ error: 'Notification not found' });
  return res.json({ notification: updated });
}

async function resetDemo(_req, res, next) {
  try {
    const result = await resetDemoData();
    return res.json({ ok: true, ...result });
  } catch (err) {
    return next(err);
  }
}

function getWeights(_req, res) {
  res.json({ weights: activeMatchWeights, defaults: DEFAULT_WEIGHTS });
}

function updateWeights(req, res) {
  activeMatchWeights = normalizeWeights(req.body?.weights || req.body);
  res.json({ weights: activeMatchWeights });
}

module.exports = {
  getHealth,
  getInvestigations,
  getAgentsStatus,
  listRecoveryCases,
  confirmRecovery,
  analyzeItemStandalone,
  getNotifications,
  readNotification,
  resetDemo,
  getWeights,
  updateWeights,
};
