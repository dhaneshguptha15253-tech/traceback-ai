const { getDb } = require('../database/db');
const config = require('../config/env');
const { sanitizePublicReport } = require('../agents/guardian');
const {
  initiateVerification,
  submitVerificationAnswers,
  logAgentExecution,
} = require('../services/orchestrator');
const { createRecoveryCase } = require('../agents/recovery');

function hydrateMatch(db, matchRow) {
  const lost = sanitizePublicReport(
    db.prepare('SELECT * FROM lost_reports WHERE id = ?').get(matchRow.lost_report_id)
  );
  const found = sanitizePublicReport(
    db.prepare('SELECT * FROM found_reports WHERE id = ?').get(matchRow.found_report_id)
  );
  const lostAttr = db
    .prepare("SELECT * FROM item_attributes WHERE report_type = 'lost' AND report_id = ?")
    .get(matchRow.lost_report_id);
  const foundAttr = db
    .prepare("SELECT * FROM item_attributes WHERE report_type = 'found' AND report_id = ?")
    .get(matchRow.found_report_id);

  const session = db
    .prepare('SELECT * FROM verification_sessions WHERE match_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(matchRow.id);

  const recovery = db
    .prepare('SELECT * FROM recovery_cases WHERE match_id = ?')
    .get(matchRow.id);

  return {
    id: matchRow.id,
    lostReportId: matchRow.lost_report_id,
    foundReportId: matchRow.found_report_id,
    similarityScore: matchRow.similarity_score,
    scoreBreakdown: JSON.parse(matchRow.score_breakdown_json || '{}'),
    matchingCharacteristics: JSON.parse(matchRow.matching_features_json || '[]'),
    conflictingCharacteristics: JSON.parse(matchRow.conflicting_features_json || '[]'),
    explanation: matchRow.explanation,
    weights: JSON.parse(matchRow.weights_json || '{}'),
    status: matchRow.status,
    isDemo: Boolean(matchRow.is_demo),
    createdAt: matchRow.created_at,
    updatedAt: matchRow.updated_at,
    lostReport: lost,
    foundReport: found,
    lostAttributes: lostAttr
      ? {
          ...lostAttr,
          visible_features: JSON.parse(lostAttr.visible_features_json || '[]'),
          distinctive_features: JSON.parse(lostAttr.distinctive_features_json || '[]'),
          additional_information_needed: JSON.parse(lostAttr.additional_info_needed_json || '[]'),
        }
      : null,
    foundAttributes: foundAttr
      ? {
          ...foundAttr,
          visible_features: JSON.parse(foundAttr.visible_features_json || '[]'),
          distinctive_features: JSON.parse(foundAttr.distinctive_features_json || '[]'),
          additional_information_needed: JSON.parse(foundAttr.additional_info_needed_json || '[]'),
        }
      : null,
    verificationSession: session || null,
    recoveryCase: recovery || null,
  };
}

function listMatches(req, res) {
  const db = getDb();
  const minScore = Number(req.query.minScore) || 0;
  const rows = db
    .prepare('SELECT * FROM potential_matches WHERE similarity_score >= ? ORDER BY similarity_score DESC')
    .all(minScore);

  const matches = rows.map((r) => hydrateMatch(db, r));
  res.json({ matches, total: matches.length });
}

function getMatchById(req, res) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: 'Match not found' });
  }

  const match = hydrateMatch(db, row);

  // Return public verification questions (NEVER expected_answer_norm or expected_keywords_json)
  let questions = [];
  let attempts = [];
  if (match.verificationSession) {
    questions = db
      .prepare(
        'SELECT id, session_id, question_index, question_text, question_type, source_field, created_at FROM verification_questions WHERE session_id = ? ORDER BY question_index ASC'
      )
      .all(match.verificationSession.id);
    attempts = db
      .prepare('SELECT id, session_id, attempt_number, evaluation_json, score, result, created_at FROM verification_attempts WHERE session_id = ? ORDER BY attempt_number ASC')
      .all(match.verificationSession.id)
      .map((a) => ({
        ...a,
        evaluation: JSON.parse(a.evaluation_json || '{}'),
      }));
  }

  const timeline = db
    .prepare(
      'SELECT * FROM agent_execution_logs WHERE match_id = ? OR report_id IN (?, ?) ORDER BY created_at ASC'
    )
    .all(row.id, row.lost_report_id, row.found_report_id);

  return res.json({
    match,
    questions,
    attempts,
    timeline,
  });
}

async function verifyMatch(req, res, next) {
  try {
    const matchId = req.params.id;
    const { action, claimantName, claimantEmail, sessionId, answers, requestManualReview, reviewerNotes } =
      req.body || {};

    if (action === 'initiate' || (!answers && !requestManualReview && action !== 'approve_manual')) {
      const result = await initiateVerification(matchId, { claimantName, claimantEmail });
      return res.json(result);
    }

    if (action === 'approve_manual') {
      const token = req.headers['x-reviewer-token'] || req.body?.reviewerToken;
      if (!config.demoMode && token !== config.adminReviewToken) {
        return res.status(403).json({ error: 'Valid reviewer authorization token required.' });
      }
      const db = getDb();
      const match = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(matchId);
      const session = db
        .prepare('SELECT * FROM verification_sessions WHERE match_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(matchId);
      if (!match || !session) {
        return res.status(404).json({ error: 'Verification session not found' });
      }
      db.prepare(
        "UPDATE verification_sessions SET status = 'passed', reviewer_notes = ?, guardian_summary = 'Manually approved by Campus Desk Reviewer.', updated_at = datetime('now') WHERE id = ?"
      ).run(reviewerNotes || 'Approved during custodian review.', session.id);

      const lostReport = db.prepare('SELECT * FROM lost_reports WHERE id = ?').get(match.lost_report_id);
      const foundReport = db.prepare('SELECT * FROM found_reports WHERE id = ?').get(match.found_report_id);
      const updatedSession = db.prepare('SELECT * FROM verification_sessions WHERE id = ?').get(session.id);
      const recoveryCase = createRecoveryCase({
        match,
        verificationSession: updatedSession,
        foundReport,
        lostReport,
      });
      logAgentExecution({
        investigationId: `INV-REV-${Date.now().toString(36).toUpperCase()}`,
        matchId,
        agentName: 'recovery',
        status: 'completed',
        providerUsed: 'manual-custodian-approval',
        taskDescription: `Manual review approved; created recovery case ${recoveryCase.id}`,
        output: { recoveryCaseId: recoveryCase.id },
        durationMs: 5,
      });
      return res.json({ session: updatedSession, recoveryCase });
    }

    const result = await submitVerificationAnswers(matchId, {
      sessionId,
      answers,
      requestManualReview: Boolean(requestManualReview),
      reviewerNotes,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMatches,
  getMatchById,
  verifyMatch,
};
