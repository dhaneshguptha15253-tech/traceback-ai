const crypto = require('node:crypto');
const { getDb } = require('../database/db');
const { validateReportPayload } = require('../middleware/validation');
const { saveUploadedImage } = require('../services/storageService');
const { orchestrateReportPipeline } = require('../services/orchestrator');
const { sanitizePublicReport } = require('../agents/guardian');

function attachReportMetadata(db, row, reportType) {
  const safe = sanitizePublicReport(row);
  const attr = db
    .prepare('SELECT * FROM item_attributes WHERE report_type = ? AND report_id = ?')
    .get(reportType, row.id);

  const matchCol = reportType === 'lost' ? 'lost_report_id' : 'found_report_id';
  const matchStats = db
    .prepare(`SELECT COUNT(*) as count, MAX(similarity_score) as topScore FROM potential_matches WHERE ${matchCol} = ?`)
    .get(row.id);

  return {
    ...safe,
    reportType,
    hasPrivateVerificationDetails:
      Boolean(row.private_details_json) && row.private_details_json !== '{}',
    attributes: attr
      ? {
          object_type: attr.object_type,
          primary_color: attr.primary_color,
          material: attr.material,
          brand: attr.brand,
          visible_features: JSON.parse(attr.visible_features_json || '[]'),
          distinctive_features: JSON.parse(attr.distinctive_features_json || '[]'),
          additional_information_needed: JSON.parse(attr.additional_info_needed_json || '[]'),
          confidence: attr.confidence,
          analysis_provider: attr.analysis_provider,
          summary: attr.raw_summary,
        }
      : null,
    matchCount: matchStats?.count || 0,
    topMatchScore: matchStats?.topScore || null,
  };
}

function queryReportsByType(db, table, reportType, filters) {
  const conditions = [];
  const params = [];

  if (filters.category && filters.category !== 'all') {
    conditions.push('LOWER(category) = LOWER(?)');
    params.push(filters.category);
  }
  if (filters.location) {
    conditions.push('LOWER(location) LIKE LOWER(?)');
    params.push(`%${filters.location}%`);
  }
  if (filters.status && filters.status !== 'all') {
    conditions.push('LOWER(status) = LOWER(?)');
    params.push(filters.status);
  }
  if (filters.dateFrom) {
    conditions.push('occurred_at >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    conditions.push('occurred_at <= ?');
    params.push(`${filters.dateTo}T23:59:59`);
  }
  if (filters.search) {
    conditions.push(
      '(LOWER(title) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?) OR LOWER(brand) LIKE LOWER(?) OR LOWER(color) LIKE LOWER(?) OR LOWER(location) LIKE LOWER(?))'
    );
    const term = `%${filters.search}%`;
    params.push(term, term, term, term, term);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM ${table} ${where} ORDER BY created_at DESC`)
    .all(...params);

  return rows.map((r) => attachReportMetadata(db, r, reportType));
}

function listReports(req, res) {
  const db = getDb();
  const type = String(req.query.type || 'all').toLowerCase();
  const filters = {
    category: req.query.category || '',
    location: req.query.location || '',
    status: req.query.status || '',
    dateFrom: req.query.dateFrom || '',
    dateTo: req.query.dateTo || '',
    search: req.query.search || '',
  };

  let results = [];
  if (type === 'lost') {
    results = queryReportsByType(db, 'lost_reports', 'lost', filters);
  } else if (type === 'found') {
    results = queryReportsByType(db, 'found_reports', 'found', filters);
  } else {
    const lost = queryReportsByType(db, 'lost_reports', 'lost', filters);
    const found = queryReportsByType(db, 'found_reports', 'found', filters);
    results = [...lost, ...found].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
  }

  res.json({ reports: results, total: results.length });
}

async function createReport(req, res, next) {
  try {
    const validation = validateReportPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.errors,
      });
    }

    const data = validation.sanitized;
    const imageUrl = await saveUploadedImage(req.file);

    const db = getDb();
    const userId = `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    db.prepare('INSERT INTO users (id, name, email, role) VALUES (?, ?, ?, ?)').run(
      userId,
      data.reporterName,
      data.reporterEmail || 'anonymous@campus.local',
      'student'
    );

    const prefix = data.reportType === 'lost' ? 'LOST' : 'FOUND';
    const reportId = `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const table = data.reportType === 'lost' ? 'lost_reports' : 'found_reports';

    db.prepare(
      `INSERT INTO ${table} (
        id, user_id, title, category, description, color, brand, distinctive_features,
        private_details_json, location, occurred_at, contact_preference, image_url, status, is_demo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0)`
    ).run(
      reportId,
      userId,
      data.title,
      data.category,
      data.description,
      data.color,
      data.brand,
      data.distinctiveFeatures,
      JSON.stringify(data.privateDetails),
      data.location,
      data.occurredAt,
      data.contactPreference,
      imageUrl
    );

    let orchestration = null;
    let orchestrationError = null;
    try {
      orchestration = await orchestrateReportPipeline(data.reportType, reportId);
      if (orchestration.matches.length > 0) {
        db.prepare(`UPDATE ${table} SET status = 'matched', updated_at = datetime('now') WHERE id = ?`).run(
          reportId
        );
      }
    } catch (err) {
      // Preserve the user's report even if AI pipeline encounters an error
      orchestrationError = err.message;
    }

    const createdRow = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(reportId);
    const enrichedReport = attachReportMetadata(db, createdRow, data.reportType);

    return res.status(201).json({
      report: enrichedReport,
      investigationId: orchestration?.investigationId || null,
      matches: orchestration?.matches || [],
      orchestrationError,
    });
  } catch (err) {
    return next(err);
  }
}

function getReportById(req, res) {
  const db = getDb();
  const { id } = req.params;

  let row = db.prepare('SELECT * FROM lost_reports WHERE id = ?').get(id);
  let reportType = 'lost';

  if (!row) {
    row = db.prepare('SELECT * FROM found_reports WHERE id = ?').get(id);
    reportType = 'found';
  }

  if (!row) {
    return res.status(404).json({ error: 'Report not found' });
  }

  const report = attachReportMetadata(db, row, reportType);
  const matchCol = reportType === 'lost' ? 'lost_report_id' : 'found_report_id';
  const matches = db
    .prepare(`SELECT * FROM potential_matches WHERE ${matchCol} = ? ORDER BY similarity_score DESC`)
    .all(id);

  const logs = db
    .prepare('SELECT * FROM agent_execution_logs WHERE report_id = ? ORDER BY created_at ASC')
    .all(id);

  return res.json({
    report,
    matches,
    investigationLogs: logs,
  });
}

module.exports = {
  listReports,
  createReport,
  getReportById,
};
