const { computePairSimilarity, DEFAULT_WEIGHTS } = require('../services/matchingService');
const { generateStructuredJson } = require('../services/aiProvider');

function buildDeterministicExplanation(lost, found, evalResult) {
  const matchesText = evalResult.matchingCharacteristics.length
    ? evalResult.matchingCharacteristics.slice(0, 3).join('; ')
    : 'Partial attribute alignment across description and context';
  const conflictText = evalResult.conflictingCharacteristics.length
    ? ` Note conflicting signals: ${evalResult.conflictingCharacteristics.join('; ')}.`
    : '';
  return `Weighted similarity score of ${evalResult.similarityScore}% based on: ${matchesText}.${conflictText} This score is a prioritisation signal only — private proof-of-ownership verification is required before confirming ownership.`;
}

async function runMatchmakerAgent({
  sourceType,
  sourceReport,
  sourceAttributes,
  candidateReports,
  candidateAttributesMap,
  weights = DEFAULT_WEIGHTS,
  minScore = 35,
}) {
  const start = Date.now();
  const scoredCandidates = [];

  for (const candidate of candidateReports) {
    const lost = sourceType === 'lost' ? sourceReport : candidate;
    const found = sourceType === 'found' ? sourceReport : candidate;
    const lostAttr = sourceType === 'lost' ? sourceAttributes : candidateAttributesMap[candidate.id];
    const foundAttr = sourceType === 'found' ? sourceAttributes : candidateAttributesMap[candidate.id];

    const pairEval = computePairSimilarity(lost, found, lostAttr, foundAttr, weights);

    if (pairEval.similarityScore >= minScore) {
      scoredCandidates.push({
        lostReportId: lost.id,
        foundReportId: found.id,
        lostTitle: lost.title,
        foundTitle: found.title,
        ...pairEval,
        explanation: buildDeterministicExplanation(lost, found, pairEval),
      });
    }
  }

  scoredCandidates.sort((a, b) => b.similarityScore - a.similarityScore);
  const topCandidates = scoredCandidates.slice(0, 5);

  let providerUsed = 'weighted-algorithm';
  let providerErrors = [];

  // Optionally enrich top match explanation with LLM synthesis without altering deterministic score
  if (topCandidates.length > 0) {
    const top = topCandidates[0];
    const aiResp = await generateStructuredJson({
      systemPrompt: [
        'You are the Matchmaker Agent for TRACEBACK AI.',
        'Summarize why two lost-and-found reports are ranked as a candidate match and note any conflicts.',
        'CRITICAL RULE: Never claim certainty of ownership. Explicitly remind the user that similarity is only a prioritisation signal.',
        'Return JSON: {"explanation": "2-sentence explanation"}',
      ].join('\n'),
      userPrompt: JSON.stringify({
        similarity_score: top.similarityScore,
        matching_characteristics: top.matchingCharacteristics,
        conflicting_characteristics: top.conflictingCharacteristics,
        lost_summary: top.lostTitle,
        found_summary: top.foundTitle,
      }),
      validate: (d) => {
        if (!d || typeof d.explanation !== 'string' || d.explanation.trim().length < 15) {
          throw new Error('Invalid Matchmaker explanation');
        }
        return { explanation: d.explanation.trim() };
      },
    });

    if (aiResp.ok) {
      top.explanation = aiResp.data.explanation;
      providerUsed = `${aiResp.provider}:${aiResp.model}+weighted`;
    } else {
      providerErrors = aiResp.errors;
    }
  }

  return {
    status: 'completed',
    providerUsed,
    matches: topCandidates,
    evaluatedCount: candidateReports.length,
    durationMs: Date.now() - start,
    providerErrors,
  };
}

module.exports = {
  runMatchmakerAgent,
  buildDeterministicExplanation,
};
