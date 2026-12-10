const crypto = require('node:crypto');
const { generateStructuredJson } = require('../services/aiProvider');

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'of', 'with', 'to', 'from',
  'is', 'was', 'were', 'it', 'its', 'my', 'has', 'have', 'had', 'inside', 'there',
  'small', 'large', 'little', 'one', 'two', 'some', 'item', 'thing',
]);

const ANSWER_SYNONYMS = {
  transit: 'metro',
  bus: 'metro',
  subway: 'metro',
  key: 'keychain',
  keys: 'keychain',
  keyring: 'keychain',
  grey: 'gray',
  navy: 'blue',
  crimson: 'red',
  scarlet: 'red',
  emerald: 'green',
  silver: 'metal',
  brass: 'gold',
  initials: 'engraving',
  monogram: 'engraving',
  stickers: 'sticker',
  decal: 'sticker',
  id: 'card',
  badge: 'card',
  student: 'university',
  college: 'university',
  nothing: 'none',
  empty: 'none',
};

const COLOR_CONFLICTS = [
  'black', 'white', 'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'brown', 'gold', 'silver',
];

function normalizeTokens(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((w) => ANSWER_SYNONYMS[w] || w)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

function parsePrivateDetails(rawJson) {
  if (!rawJson) return {};
  if (typeof rawJson === 'object') return rawJson;
  try {
    return JSON.parse(rawJson);
  } catch {
    return { notes: String(rawJson) };
  }
}

/**
 * Sanitizes report details so public/unverified responses NEVER leak private traits.
 */
function sanitizePublicReport(report) {
  if (!report) return null;
  const copy = { ...report };
  delete copy.private_details_json;
  return copy;
}

/**
 * Generates 2-4 private verification questions from the found/lost custodian's hidden details.
 * Guarantees expected answers are NOT leaked in question text.
 */
function buildDeterministicQuestions(lostReport, foundReport) {
  const foundPrivate = parsePrivateDetails(foundReport?.private_details_json);
  const lostPrivate = parsePrivateDetails(lostReport?.private_details_json);
  const source = Object.keys(foundPrivate).length > 0 ? foundPrivate : lostPrivate;

  const questions = [];

  if (source.inside_items || source.contents) {
    const val = String(source.inside_items || source.contents);
    questions.push({
      questionText: 'What specific personal items, cards, or attachments were inside or attached to this item?',
      expectedAnswer: val,
      expectedKeywords: normalizeTokens(val),
      questionType: 'private_detail',
      sourceField: 'inside_items',
    });
  }

  if (source.cardholder_or_sleeve || source.secondary_color) {
    const val = String(source.cardholder_or_sleeve || source.secondary_color);
    questions.push({
      questionText: 'Describe the colour or style of the inner sleeve, compartment, cardholder, or protective case.',
      expectedAnswer: val,
      expectedKeywords: normalizeTokens(val),
      questionType: 'private_detail',
      sourceField: 'cardholder_or_sleeve',
    });
  }

  if (source.hidden_mark || source.engraving || source.lockscreen_or_tag) {
    const val = String(source.hidden_mark || source.engraving || source.lockscreen_or_tag);
    questions.push({
      questionText: 'Mention any concealed engraving, sticker, initials, lock-screen note, or hidden wear mark.',
      expectedAnswer: val,
      expectedKeywords: normalizeTokens(val),
      questionType: 'private_detail',
      sourceField: 'hidden_mark',
    });
  }

  if (source.serial_or_code) {
    const val = String(source.serial_or_code);
    questions.push({
      questionText: 'Provide the last 3–4 characters of the serial number, asset tag, or student ID reference (if applicable).',
      expectedAnswer: val,
      expectedKeywords: normalizeTokens(val),
      questionType: 'identifier_check',
      sourceField: 'serial_or_code',
    });
  }

  // Fallback context/visual questions if fewer than 2 structured private fields exist
  if (questions.length < 2) {
    const fallbackSpot = foundReport?.location || lostReport?.location || 'campus';
    questions.push({
      questionText: 'Which exact sub-area, floor, desk, or nearby landmark did you last have the item?',
      expectedAnswer: fallbackSpot,
      expectedKeywords: normalizeTokens(fallbackSpot),
      questionType: 'context_check',
      sourceField: 'location',
    });
  }

  if (questions.length < 2) {
    const fallbackFeature = foundReport?.distinctive_features || foundReport?.brand || foundReport?.color || '';
    questions.push({
      questionText: 'Describe a specific physical mark, brand emblem, or accessory detail that distinguishes your item from similar ones.',
      expectedAnswer: fallbackFeature || 'distinctive mark',
      expectedKeywords: normalizeTokens(fallbackFeature),
      questionType: 'visual_check',
      sourceField: 'distinctive_features',
    });
  }

  return questions.slice(0, 4).map((q, idx) => ({
    id: `VQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    questionIndex: idx + 1,
    questionText: q.questionText,
    expectedAnswerNorm: q.expectedAnswer.toLowerCase().trim(),
    expectedKeywords: q.expectedKeywords,
    questionType: q.questionType,
    sourceField: q.sourceField,
  }));
}

async function generateVerificationQuestions(lostReport, foundReport) {
  const start = Date.now();
  const baseQuestions = buildDeterministicQuestions(lostReport, foundReport);

  // Optionally polish question phrasing with AI, strictly verifying it doesn't leak expected answers
  const aiResp = await generateStructuredJson({
    systemPrompt: [
      'You are the Guardian Agent for TRACEBACK AI.',
      'Rephrase these ownership verification questions so they are clear, neutral, and non-leading.',
      'CRITICAL SECURITY RULE: NEVER include any part of expected_answer or expected_keywords inside the question text.',
      'Return JSON: {"questions": ["question 1", "question 2", ...]} matching the exact count of input questions.',
    ].join('\n'),
    userPrompt: JSON.stringify({
      item_category: foundReport?.category || lostReport?.category,
      questions: baseQuestions.map((q) => ({
        draft_question: q.questionText,
        secret_answer_do_not_reveal: q.expectedAnswerNorm,
      })),
    }),
    validate: (data) => {
      if (!data || !Array.isArray(data.questions) || data.questions.length !== baseQuestions.length) {
        throw new Error('Invalid Guardian question count');
      }
      // Verify zero answer leakage
      const validated = data.questions.map((qText, i) => {
        const text = String(qText).trim();
        const lower = text.toLowerCase();
        const secretTokens = baseQuestions[i].expectedKeywords.filter((kw) => kw.length >= 4);
        const leaked = secretTokens.some((kw) => lower.includes(kw));
        if (leaked || text.length < 10) {
          return baseQuestions[i].questionText;
        }
        return text;
      });
      return { questions: validated };
    },
  });

  if (aiResp.ok) {
    aiResp.data.questions.forEach((text, i) => {
      baseQuestions[i].questionText = text;
    });
  }

  return {
    questions: baseQuestions,
    providerUsed: aiResp.ok ? `${aiResp.provider}:${aiResp.model}+guardian` : 'deterministic-guardian',
    durationMs: Date.now() - start,
    providerErrors: aiResp.errors || [],
  };
}

/**
 * Deterministic evidence evaluator for Proof-of-Ownership Protocol.
 * Never passes an ownership claim on empty/generic guesses or direct contradictions.
 */
function evaluateVerificationAnswers(questions, submittedAnswers, attemptNumber = 1, maxAttempts = 3) {
  const perQuestion = [];
  let totalScore = 0;
  let contradictionCount = 0;
  let strongMatchCount = 0;

  for (const q of questions) {
    const qIdx = q.question_index || q.questionIndex;
    const answerEntry = submittedAnswers.find(
      (a) => a.questionId === q.id || (qIdx !== undefined && Number(a.questionIndex) === Number(qIdx))
    );
    const rawAnswer = String(answerEntry?.answer || '').trim();
    const answerTokens = normalizeTokens(rawAnswer);

    let expectedKeywords = [];
    if (Array.isArray(q.expectedKeywords)) {
      expectedKeywords = q.expectedKeywords;
    } else {
      try {
        expectedKeywords = Array.isArray(q.expected_keywords_json)
          ? q.expected_keywords_json
          : JSON.parse(q.expected_keywords_json || '[]');
      } catch {
        expectedKeywords = [];
      }
    }
    if (expectedKeywords.length === 0) {
      expectedKeywords = normalizeTokens(q.expected_answer_norm || q.expectedAnswerNorm || '');
    }

    if (!rawAnswer || answerTokens.length === 0) {
      perQuestion.push({
        questionId: q.id,
        questionIndex: q.question_index || q.questionIndex,
        score: 0,
        status: 'insufficient',
        reason: 'No substantive answer provided.',
      });
      continue;
    }

    // Check explicit contradiction on denial or conflicting colors
    const deniesPossession = /\b(none|nothing|empty|no idea|dont know|don't know|not sure)\b/i.test(rawAnswer);
    const expectedHasContent = expectedKeywords.length > 0 && !expectedKeywords.includes('none');

    const expectedColors = expectedKeywords.filter((t) => COLOR_CONFLICTS.includes(t));
    const answeredColors = answerTokens.filter((t) => COLOR_CONFLICTS.includes(t));
    const colorConflict =
      expectedColors.length > 0 &&
      answeredColors.length > 0 &&
      !answeredColors.some((c) => expectedColors.includes(c));

    if ((deniesPossession && expectedHasContent) || colorConflict) {
      contradictionCount += 1;
      perQuestion.push({
        questionId: q.id,
        questionIndex: q.question_index || q.questionIndex,
        score: 0,
        status: 'contradictory',
        reason: colorConflict
          ? 'Submitted colour detail conflicts with private item record.'
          : 'Claimant indicated absence of a detail present on the private item record.',
      });
      continue;
    }

    // Keyword recall & partial stem overlap
    let matchedHits = 0;
    for (const kw of expectedKeywords) {
      const hit = answerTokens.some(
        (ans) => ans === kw || (ans.length >= 4 && kw.length >= 4 && (ans.includes(kw) || kw.includes(ans)))
      );
      if (hit) matchedHits += 1;
    }

    const recall = expectedKeywords.length > 0 ? matchedHits / expectedKeywords.length : 0;
    // Penalize overly long shotgun-guessing (> 25 distinct tokens)
    const shotgunPenalty = answerTokens.length > 25 ? 0.65 : 1.0;
    const qScore = Math.min(1, recall * 1.15 * shotgunPenalty);

    if (qScore >= 0.6) strongMatchCount += 1;

    perQuestion.push({
      questionId: q.id,
      questionIndex: q.question_index || q.questionIndex,
      score: Number((qScore * 100).toFixed(1)),
      status: qScore >= 0.6 ? 'corroborated' : qScore >= 0.3 ? 'partial' : 'mismatch',
      reason:
        qScore >= 0.6
          ? 'Answer corroborates private record.'
          : qScore >= 0.3
            ? 'Partial alignment with private record; details remain ambiguous.'
            : 'Answer did not match private record.',
    });

    totalScore += qScore * 100;
  }

  const averageScore = questions.length > 0 ? Number((totalScore / questions.length).toFixed(1)) : 0;

  let result = 'failed';
  let sessionStatus = 'failed';
  let summary = '';

  if (contradictionCount > 0 && averageScore < 65) {
    result = attemptNumber >= maxAttempts ? 'manual_review' : 'failed';
    sessionStatus = result;
    summary =
      'Verification did not pass due to contradictory evidence against protected item details.';
  } else if (averageScore >= 70 && strongMatchCount >= Math.min(2, questions.length) && contradictionCount === 0) {
    result = 'passed';
    sessionStatus = 'passed';
    summary =
      'Evidence-based ownership verification passed across protected details. Ready for supervised handover coordination.';
  } else if (averageScore >= 40 || attemptNumber >= maxAttempts) {
    result = 'manual_review';
    sessionStatus = 'manual_review';
    summary =
      attemptNumber >= maxAttempts
        ? 'Maximum verification attempts reached without conclusive proof. Escalated to manual custodian review.'
        : 'Partial or ambiguous evidence detected. Flagged for manual campus desk verification.';
  } else {
    result = 'failed';
    sessionStatus = 'failed';
    summary = `Insufficient corroborating evidence (${averageScore}%). ${
      maxAttempts - attemptNumber
    } verification attempt(s) remaining.`;
  }

  return {
    overallScore: averageScore,
    result,
    sessionStatus,
    contradictionCount,
    strongMatchCount,
    perQuestion,
    summary,
  };
}

module.exports = {
  sanitizePublicReport,
  parsePrivateDetails,
  buildDeterministicQuestions,
  generateVerificationQuestions,
  evaluateVerificationAnswers,
  normalizeTokens,
};
