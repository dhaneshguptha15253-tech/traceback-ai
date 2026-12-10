const crypto = require('node:crypto');
const { getDb } = require('../database/db');
const { runDetectiveAgent } = require('../agents/detective');
const { runMatchmakerAgent } = require('../agents/matchmaker');
const {
  generateVerificationQuestions,
  evaluateVerificationAnswers,
  sanitizePublicReport,
} = require('../agents/guardian');
const { createRecoveryCase, confirmHandover } = require('../agents/recovery');
const { createNotification } = require('./notificationService');
const { readImageAsBase64 } = require('./storageService');

function logAgentExecution({
  investigationId,
  reportType = '',
  reportId = '',
  matchId = '',
  agentName,
  status,
  providerUsed = 'deterministic',
  taskDescription,
  inputSummary = {},
  output = {},
  errorMessage = '',
  durationMs = 0,
}) {
  const db = getDb();
  const id = `LOG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO agent_execution_logs (
      id, investigation_id, report_type, report_id, match_id,
      agent_name, status, provider_used, task_description,
      input_summary_json, output_json, error_message, duration_ms
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    investigationId,
    reportType,
    reportId,
    matchId,
    agentName,
    status,
    providerUsed,
    taskDescription,
    JSON.stringify(inputSummary),
    JSON.stringify(output),
    errorMessage || '',
    Math.max(0, Math.round(durationMs))
  );
  return db.prepare('SELECT * FROM agent_execution_logs WHERE id = ?').get(id);
}

function saveItemAttributes(reportType, reportId, detectiveResult) {
  const db = getDb();
  const attr = detectiveResult.attributes;
  const id = `ATTR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  db.prepare(
    `INSERT INTO item_attributes (
      id, report_type, report_id, object_type, primary_color, material, brand,
      visible_features_json, distinctive_features_json, additional_info_needed_json,
      confidence, analysis_provider, raw_summary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(report_type, report_id) DO UPDATE SET
      object_type = excluded.object_type,
      primary_color = excluded.primary_color,
      material = excluded.material,
      brand = excluded.brand,
      visible_features_json = excluded.visible_features_json,
      distinctive_features_json = excluded.distinctive_features_json,
      additional_info_needed_json = excluded.additional_info_needed_json,
      confidence = excluded.confidence,
      analysis_provider = excluded.analysis_provider,
      raw_summary = excluded.raw_summary`
  ).run(
    id,
    reportType,
    reportId,
    attr.object_type,
    attr.primary_colour,
    attr.material,
    attr.brand,
    JSON.stringify(attr.visible_features || []),
    JSON.stringify(attr.distinctive_features || []),
    JSON.stringify(attr.additional_information_needed || []),
    attr.confidence,
    detectiveResult.providerUsed,
    attr.summary || ''
  );
}

function loadAttributesMap(reportType) {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM item_attributes WHERE report_type = ?').all(reportType);
  const map = {};
  for (const r of rows) {
    map[r.report_id] = {
      ...r,
      visible_features: JSON.parse(r.visible_features_json || '[]'),
      distinctive_features: JSON.parse(r.distinctive_features_json || '[]'),
      additional_information_needed: JSON.parse(r.additional_info_needed_json || '[]'),
    };
  }
  return map;
}

/**
 * Orchestrates Step 1 & 2 upon report submission:
 * Report -> Detective Agent -> Matchmaker Agent -> Notifications.
 * Guardian Agent is intentionally NOT triggered until a potential match is verified/initiated.
 */
async function orchestrateReportPipeline(reportType, reportId, { weights } = {}) {
  const db = getDb();
  const investigationId = `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const table = reportType === 'lost' ? 'lost_reports' : 'found_reports';
  const report = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(reportId);
  if (!report) {
    throw new Error(`Report ${reportId} not found`);
  }

  // 1. DETECTIVE AGENT
  const imageBase64 = readImageAsBase64(report.image_url);
  const detectiveResult = await runDetectiveAgent({
    reportType,
    title: report.title,
    category: report.category,
    description: report.description,
    color: report.color,
    brand: report.brand,
    distinctiveFeatures: report.distinctive_features,
    location: report.location,
    occurredAt: report.occurred_at,
    imageBase64,
  });

  saveItemAttributes(reportType, reportId, detectiveResult);

  logAgentExecution({
    investigationId,
    reportType,
    reportId,
    agentName: 'detective',
    status: detectiveResult.status,
    providerUsed: detectiveResult.providerUsed,
    taskDescription: `Analyzed ${reportType} report "${report.title}"${imageBase64 ? ' (with image)' : ''}`,
    inputSummary: {
      title: report.title,
      category: report.category,
      hasImage: Boolean(imageBase64),
    },
    output: detectiveResult.attributes,
    errorMessage:
      detectiveResult.fallbackUsed && detectiveResult.providerErrors?.length
        ? detectiveResult.providerErrors.map((e) => `${e.provider}: ${e.message}`).join(' | ')
        : '',
    durationMs: detectiveResult.durationMs,
  });

  // 2. MATCHMAKER AGENT
  const oppositeType = reportType === 'lost' ? 'found' : 'lost';
  const oppositeTable = oppositeType === 'lost' ? 'lost_reports' : 'found_reports';
  const candidates = db
    .prepare(`SELECT * FROM ${oppositeTable} WHERE status != 'closed'`)
    .all();

  const sourceAttr = loadAttributesMap(reportType)[reportId];
  const candidateAttrMap = loadAttributesMap(oppositeType);

  const matchmakerResult = await runMatchmakerAgent({
    sourceType: reportType,
    sourceReport: report,
    sourceAttributes: sourceAttr,
    candidateReports: candidates,
    candidateAttributesMap: candidateAttrMap,
    weights,
  });

  const savedMatches = [];
  for (const m of matchmakerResult.matches) {
    const existing = db
      .prepare('SELECT * FROM potential_matches WHERE lost_report_id = ? AND found_report_id = ?')
      .get(m.lostReportId, m.foundReportId);

    const matchId = existing ? existing.id : `MATCH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const isDemo = report.is_demo ? 1 : 0;

    if (existing) {
      db.prepare(
        `UPDATE potential_matches SET
          similarity_score = ?, score_breakdown_json = ?, matching_features_json = ?,
          conflicting_features_json = ?, explanation = ?, weights_json = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        m.similarityScore,
        JSON.stringify(m.scoreBreakdown),
        JSON.stringify(m.matchingCharacteristics),
        JSON.stringify(m.conflictingCharacteristics),
        m.explanation,
        JSON.stringify(m.weights),
        matchId
      );
    } else {
      db.prepare(
        `INSERT INTO potential_matches (
          id, lost_report_id, found_report_id, similarity_score, score_breakdown_json,
          matching_features_json, conflicting_features_json, explanation, weights_json,
          status, is_demo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'potential_match', ?)`
      ).run(
        matchId,
        m.lostReportId,
        m.foundReportId,
        m.similarityScore,
        JSON.stringify(m.scoreBreakdown),
        JSON.stringify(m.matchingCharacteristics),
        JSON.stringify(m.conflictingCharacteristics),
        m.explanation,
        JSON.stringify(m.weights),
        isDemo
      );

      if (m.similarityScore >= 55) {
        createNotification({
          targetRole: 'owner',
          relatedType: 'match',
          relatedId: matchId,
          title: 'Potential Match Discovered',
          message: `Matchmaker Agent scored a ${m.similarityScore}% similarity between "${m.lostTitle}" and "${m.foundTitle}". Proof-of-Ownership verification is required to proceed.`,
        });
      }
    }

    const row = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(matchId);
    savedMatches.push(row);
  }

  logAgentExecution({
    investigationId,
    reportType,
    reportId,
    matchId: savedMatches[0]?.id || '',
    agentName: 'matchmaker',
    status: matchmakerResult.status,
    providerUsed: matchmakerResult.providerUsed,
    taskDescription: `Compared against ${matchmakerResult.evaluatedCount} ${oppositeType} reports; found ${savedMatches.length} candidate match(es)`,
    inputSummary: { reportId, candidatesEvaluated: matchmakerResult.evaluatedCount },
    output: {
      matchesFound: savedMatches.length,
      topMatchId: savedMatches[0]?.id || null,
      topScore: savedMatches[0]?.similarity_score || null,
    },
    durationMs: matchmakerResult.durationMs,
  });

  // Log explicit skipped state for Guardian when no high-confidence match exists yet
  if (savedMatches.length === 0) {
    logAgentExecution({
      investigationId,
      reportType,
      reportId,
      agentName: 'guardian',
      status: 'skipped',
      providerUsed: 'orchestrator-gate',
      taskDescription: 'Awaiting candidate match before initiating Proof-of-Ownership verification',
      output: { reason: 'No candidate matches above threshold' },
      durationMs: 0,
    });
  }

  return {
    investigationId,
    attributes: sourceAttr,
    detectiveStatus: detectiveResult.status,
    matches: savedMatches,
  };
}

/**
 * Initiates Guardian Agent verification session for a potential match.
 * Never returns expected answers!
 */
async function initiateVerification(matchId, { claimantName = 'Claimant', claimantEmail = '' } = {}) {
  const db = getDb();
  const match = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(matchId);
  if (!match) {
    const err = new Error('Match not found');
    err.statusCode = 404;
    throw err;
  }

  // Reuse active pending/passed session if already created
  const existingSession = db
    .prepare('SELECT * FROM verification_sessions WHERE match_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(matchId);

  if (existingSession && (existingSession.status === 'pending' || existingSession.status === 'passed')) {
    const questions = db
      .prepare(
        'SELECT id, session_id, question_index, question_text, question_type, source_field, created_at FROM verification_questions WHERE session_id = ? ORDER BY question_index ASC'
      )
      .all(existingSession.id);
    const attempts = db
      .prepare('SELECT * FROM verification_attempts WHERE session_id = ? ORDER BY attempt_number ASC')
      .all(existingSession.id);
    return { session: existingSession, questions, attempts };
  }

  const lostReport = db.prepare('SELECT * FROM lost_reports WHERE id = ?').get(match.lost_report_id);
  const foundReport = db.prepare('SELECT * FROM found_reports WHERE id = ?').get(match.found_report_id);

  const investigationId = `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const generated = await generateVerificationQuestions(lostReport, foundReport);

  const sessionId = `VER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO verification_sessions (
      id, match_id, claimant_name, claimant_email, status, attempt_count, max_attempts, guardian_summary
    ) VALUES (?, ?, ?, ?, 'pending', 0, 3, ?)`
  ).run(
    sessionId,
    matchId,
    claimantName,
    claimantEmail,
    'Private identifying details locked. Answer the verification questions to establish ownership.'
  );

  const insertQ = db.prepare(
    `INSERT INTO verification_questions (
      id, session_id, question_index, question_text, expected_answer_norm, expected_keywords_json, question_type, source_field
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const q of generated.questions) {
    insertQ.run(
      q.id,
      sessionId,
      q.questionIndex,
      q.questionText,
      q.expectedAnswerNorm,
      JSON.stringify(q.expectedKeywords),
      q.questionType,
      q.sourceField
    );
  }

  db.prepare("UPDATE potential_matches SET status = 'awaiting_verification', updated_at = datetime('now') WHERE id = ?").run(
    matchId
  );

  logAgentExecution({
    investigationId,
    matchId,
    reportType: 'lost',
    reportId: match.lost_report_id,
    agentName: 'guardian',
    status: 'completed',
    providerUsed: generated.providerUsed,
    taskDescription: `Generated ${generated.questions.length} protected ownership verification questions for match ${matchId}`,
    inputSummary: { matchId, similarityScore: match.similarity_score },
    output: {
      sessionId,
      questionCount: generated.questions.length,
      protectedFieldsCount: generated.questions.length,
      privateDetailsRedacted: true,
    },
    durationMs: generated.durationMs,
  });

  const session = db.prepare('SELECT * FROM verification_sessions WHERE id = ?').get(sessionId);
  const publicQuestions = db
    .prepare(
      'SELECT id, session_id, question_index, question_text, question_type, source_field, created_at FROM verification_questions WHERE session_id = ? ORDER BY question_index ASC'
    )
    .all(sessionId);

  return { session, questions: publicQuestions, attempts: [] };
}

/**
 * Evaluates claimant answers using deterministic Proof-of-Ownership rules.
 * Advances to Recovery Agent ONLY when verification passes.
 */
async function submitVerificationAnswers(matchId, { sessionId, answers, requestManualReview = false, reviewerNotes = '' }) {
  const start = Date.now();
  const db = getDb();
  const match = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(matchId);
  if (!match) {
    const err = new Error('Match not found');
    err.statusCode = 404;
    throw err;
  }

  const session = sessionId
    ? db.prepare('SELECT * FROM verification_sessions WHERE id = ? AND match_id = ?').get(sessionId, matchId)
    : db.prepare('SELECT * FROM verification_sessions WHERE match_id = ? ORDER BY created_at DESC LIMIT 1').get(matchId);

  if (!session) {
    const err = new Error('Verification session not found. Initiate verification first.');
    err.statusCode = 404;
    throw err;
  }

  const investigationId = `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const lostReport = db.prepare('SELECT * FROM lost_reports WHERE id = ?').get(match.lost_report_id);
  const foundReport = db.prepare('SELECT * FROM found_reports WHERE id = ?').get(match.found_report_id);

  if (requestManualReview) {
    db.prepare(
      `UPDATE verification_sessions SET status = 'manual_review', reviewer_notes = ?, guardian_summary = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(
      reviewerNotes || 'Claimant requested custodian manual review.',
      'Escalated to Campus Lost & Found custodian for manual verification.',
      session.id
    );
    db.prepare("UPDATE potential_matches SET status = 'manual_review', updated_at = datetime('now') WHERE id = ?").run(
      matchId
    );
    createNotification({
      targetRole: 'campus_security',
      relatedType: 'verification',
      relatedId: session.id,
      title: 'Manual Ownership Review Requested',
      message: `Match ${matchId} (${lostReport?.title}) was escalated for manual verification.`,
    });

    logAgentExecution({
      investigationId,
      matchId,
      agentName: 'guardian',
      status: 'completed',
      providerUsed: 'deterministic-guardian',
      taskDescription: `Escalated verification session ${session.id} to manual review`,
      output: { status: 'manual_review' },
      durationMs: Date.now() - start,
    });

    return {
      session: db.prepare('SELECT * FROM verification_sessions WHERE id = ?').get(session.id),
      evaluation: { result: 'manual_review', summary: 'Escalated to manual custodian review.' },
      recoveryCase: null,
    };
  }

  if (session.status === 'passed') {
    const existingRecovery = db.prepare('SELECT * FROM recovery_cases WHERE match_id = ?').get(matchId);
    return {
      session,
      evaluation: { result: 'passed', overallScore: session.overall_confidence, summary: session.guardian_summary },
      recoveryCase: existingRecovery || null,
    };
  }

  if (session.attempt_count >= session.max_attempts) {
    const err = new Error('Maximum verification attempts reached. Session requires manual custodian review.');
    err.statusCode = 429;
    throw err;
  }

  if (!Array.isArray(answers) || answers.length === 0) {
    const err = new Error('Please provide answers to the verification questions.');
    err.statusCode = 400;
    throw err;
  }

  const questions = db
    .prepare('SELECT * FROM verification_questions WHERE session_id = ? ORDER BY question_index ASC')
    .all(session.id);

  const nextAttemptNumber = session.attempt_count + 1;
  const evaluation = evaluateVerificationAnswers(
    questions,
    answers,
    nextAttemptNumber,
    session.max_attempts
  );

  const attemptId = `ATT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO verification_attempts (
      id, session_id, attempt_number, answers_json, evaluation_json, score, result
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    attemptId,
    session.id,
    nextAttemptNumber,
    JSON.stringify(answers),
    JSON.stringify(evaluation),
    evaluation.overallScore,
    evaluation.result
  );

  db.prepare(
    `UPDATE verification_sessions SET
      attempt_count = ?, status = ?, overall_confidence = ?, guardian_summary = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    nextAttemptNumber,
    evaluation.sessionStatus,
    evaluation.overallScore,
    evaluation.summary,
    session.id
  );

  const matchStatusMap = {
    passed: 'verification_passed',
    failed: 'verification_failed',
    manual_review: 'manual_review',
  };

  db.prepare("UPDATE potential_matches SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
    matchStatusMap[evaluation.result] || 'awaiting_verification',
    matchId
  );

  logAgentExecution({
    investigationId,
    matchId,
    agentName: 'guardian',
    status: 'completed',
    providerUsed: 'deterministic-guardian',
    taskDescription: `Evaluated verification attempt #${nextAttemptNumber} for match ${matchId}: ${evaluation.result} (${evaluation.overallScore}%)`,
    inputSummary: { sessionId: session.id, attemptNumber: nextAttemptNumber },
    output: {
      result: evaluation.result,
      overallScore: evaluation.overallScore,
      contradictionCount: evaluation.contradictionCount,
      strongMatchCount: evaluation.strongMatchCount,
    },
    durationMs: Date.now() - start,
  });

  let recoveryCase = null;
  if (evaluation.result === 'passed') {
    const recStart = Date.now();
    const updatedSession = db.prepare('SELECT * FROM verification_sessions WHERE id = ?').get(session.id);
    recoveryCase = createRecoveryCase({
      match,
      verificationSession: updatedSession,
      foundReport,
      lostReport,
    });

    logAgentExecution({
      investigationId,
      matchId,
      agentName: 'recovery',
      status: 'completed',
      providerUsed: 'recovery-coordinator',
      taskDescription: `Created recovery case ${recoveryCase.id} at ${recoveryCase.handover_location}`,
      output: {
        recoveryCaseId: recoveryCase.id,
        handoverLocation: recoveryCase.handover_location,
        status: recoveryCase.status,
      },
      durationMs: Date.now() - recStart,
    });
  } else {
    logAgentExecution({
      investigationId,
      matchId,
      agentName: 'recovery',
      status: 'skipped',
      providerUsed: 'orchestrator-gate',
      taskDescription: `Recovery blocked: verification status is "${evaluation.result}"`,
      output: { reason: evaluation.summary },
      durationMs: 0,
    });
  }

  return {
    session: db.prepare('SELECT * FROM verification_sessions WHERE id = ?').get(session.id),
    evaluation,
    recoveryCase,
    lostReport: sanitizePublicReport(lostReport),
    foundReport: sanitizePublicReport(foundReport),
  };
}

function handleRecoveryConfirmation(recoveryId, party) {
  const start = Date.now();
  const updated = confirmHandover(recoveryId, party);
  logAgentExecution({
    investigationId: `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    matchId: updated.match_id,
    agentName: 'recovery',
    status: 'completed',
    providerUsed: 'recovery-coordinator',
    taskDescription: `Recorded ${party} handover confirmation for ${recoveryId} (status: ${updated.status})`,
    output: {
      recoveryId,
      ownerConfirmed: Boolean(updated.owner_confirmed),
      finderConfirmed: Boolean(updated.finder_confirmed),
      status: updated.status,
    },
    durationMs: Date.now() - start,
  });
  return updated;
}

module.exports = {
  orchestrateReportPipeline,
  initiateVerification,
  submitVerificationAnswers,
  handleRecoveryConfirmation,
  logAgentExecution,
};
