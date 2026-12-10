const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { initDatabase, closeDb } = require('../database/db');
const { createApp } = require('../index');
const { deterministicAnalyze } = require('../agents/detective');
const { computePairSimilarity } = require('../services/matchingService');
const {
  buildDeterministicQuestions,
  evaluateVerificationAnswers,
  sanitizePublicReport,
} = require('../agents/guardian');

test('Detective Agent deterministic analysis extracts factual attributes without inventing traits', () => {
  const result = deterministicAnalyze({
    title: 'Black Leather Wallet',
    category: 'Wallet',
    description: 'Black leather bifold wallet with silver logo and small scratch near corner.',
    color: 'black',
    brand: 'Bellroy',
    distinctiveFeatures: 'small scratch on front',
    imageBase64: null,
  });

  assert.equal(result.object_type, 'wallet');
  assert.equal(result.primary_colour, 'black');
  assert.equal(result.material, 'leather');
  assert.equal(result.brand, 'Bellroy');
  assert.ok(result.distinctive_features.some((f) => f.toLowerCase().includes('scratch')));
  assert.ok(result.additional_information_needed.some((n) => n.toLowerCase().includes('photograph')));
});

test('Matchmaker Agent ranks matching items high and flags date/color conflicts', () => {
  const lost = {
    id: 'L1',
    title: 'Black Leather Wallet',
    category: 'Wallet',
    description: 'Black leather wallet with silver emblem',
    color: 'black',
    brand: 'Bellroy',
    distinctive_features: 'small scratch on front',
    location: 'Central Library 2nd Floor',
    occurred_at: '2026-12-09T14:00:00',
  };

  const matchingFound = {
    id: 'F1',
    title: 'Black Leather Bifold Wallet',
    category: 'Wallet',
    description: 'Found black leather wallet with silver emblem in reading room',
    color: 'black',
    brand: 'Bellroy',
    distinctive_features: 'small scratch on front',
    location: 'Central Library Reading Room',
    occurred_at: '2026-12-09T16:00:00',
  };

  const conflictingFound = {
    id: 'F2',
    title: 'Red Nylon Backpack',
    category: 'Bag',
    description: 'Red nylon backpack found in gym',
    color: 'red',
    brand: 'Nike',
    distinctive_features: 'white stripe',
    location: 'Campus Gym',
    occurred_at: '2026-12-01T10:00:00',
  };

  const goodEval = computePairSimilarity(lost, matchingFound);
  const badEval = computePairSimilarity(lost, conflictingFound);

  assert.ok(goodEval.similarityScore > 75, `Expected high score, got ${goodEval.similarityScore}`);
  assert.ok(badEval.similarityScore < 35, `Expected low score, got ${badEval.similarityScore}`);
  assert.ok(badEval.conflictingCharacteristics.length >= 2);
});

test('Guardian Agent protects private details, rejects wrong answers, and passes verified evidence', () => {
  const foundReport = {
    id: 'F-SEC',
    category: 'Wallet',
    location: 'Central Library',
    private_details_json: JSON.stringify({
      inside_items: 'Red campus metro card and small brass mailbox key',
      cardholder_or_sleeve: 'Emerald green slim cardholder',
      hidden_mark: 'Faint initials A.M. inside flap',
    }),
  };

  const sanitized = sanitizePublicReport(foundReport);
  assert.equal(sanitized.private_details_json, undefined);

  const questions = buildDeterministicQuestions({}, foundReport);
  assert.ok(questions.length >= 3);

  // Ensure expected answers do NOT appear in question texts
  for (const q of questions) {
    assert.ok(!q.questionText.toLowerCase().includes('metro'));
    assert.ok(!q.questionText.toLowerCase().includes('emerald'));
    assert.ok(!q.questionText.toLowerCase().includes('a.m.'));
  }

  // Wrong / contradictory answers must fail
  const wrongAnswers = [
    { questionId: questions[0].id, questionIndex: 1, answer: 'nothing inside, completely empty' },
    { questionId: questions[1].id, questionIndex: 2, answer: 'bright red plastic sleeve' },
    { questionId: questions[2].id, questionIndex: 3, answer: 'no marks at all' },
  ];
  const failedEval = evaluateVerificationAnswers(questions, wrongAnswers, 1, 3);
  assert.equal(failedEval.result, 'failed');
  assert.ok(failedEval.contradictionCount >= 1);

  // Correct answers must pass
  const correctAnswers = [
    { questionId: questions[0].id, questionIndex: 1, answer: 'Red campus metro card and brass key' },
    { questionId: questions[1].id, questionIndex: 2, answer: 'Emerald green cardholder' },
    { questionId: questions[2].id, questionIndex: 3, answer: 'Initials A.M. inside' },
  ];
  const passedEval = evaluateVerificationAnswers(questions, correctAnswers, 2, 3);
  assert.equal(passedEval.result, 'passed');
  assert.ok(passedEval.overallScore >= 70);
});

test('End-to-end API workflow: persistence, matching, verification gate, and dual recovery confirmation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'traceback-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  initDatabase(dbPath);
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');
    assert.equal(healthJson.database.connected, true);

    // 2. Validation error on invalid report
    const badRes = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportType: 'lost', title: 'x' }),
    });
    assert.equal(badRes.status, 400);

    // 3. Create Lost Report
    const lostRes = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportType: 'lost',
        title: 'Black Leather Wallet',
        category: 'Wallet',
        description: 'Black leather wallet with silver logo and small distinctive scratch.',
        color: 'black',
        brand: 'Bellroy',
        distinctiveFeatures: 'silver logo, small scratch',
        location: 'Central Library 2nd Floor',
        occurredAt: '2026-12-09T14:00:00',
        privateInsideItems: 'Blue student transit card and brass key',
        privateCardholder: 'Tan inner sleeve',
      }),
    });
    assert.equal(lostRes.status, 201);
    const lostData = await lostRes.json();
    assert.equal(lostData.report.private_details_json, undefined);

    // 4. Create matching Found Report
    const foundRes = await fetch(`${baseUrl}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportType: 'found',
        title: 'Black Leather Wallet found in Library',
        category: 'Wallet',
        description: 'Black leather wallet with silver logo and small scratch found near study desk.',
        color: 'black',
        brand: 'Bellroy',
        distinctiveFeatures: 'silver logo, small scratch',
        location: 'Central Library Reading Area',
        occurredAt: '2026-12-09T15:30:00',
        privateInsideItems: 'Blue student transit card and brass key',
        privateCardholder: 'Tan inner sleeve',
      }),
    });
    assert.equal(foundRes.status, 201);
    const foundData = await foundRes.json();
    assert.ok(foundData.matches.length >= 1, 'Matchmaker should discover the wallet pair');
    const matchId = foundData.matches[0].id;

    // 5. Verify persistence across DB restart
    closeDb();
    initDatabase(dbPath);
    const listRes = await fetch(`${baseUrl}/reports?search=Bellroy`);
    const listJson = await listRes.json();
    assert.equal(listJson.reports.length, 2);
    assert.equal(listJson.reports[0].private_details_json, undefined);

    // 6. Initiate Guardian Verification & confirm expected answers are hidden
    const initVerRes = await fetch(`${baseUrl}/matches/${matchId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'initiate' }),
    });
    assert.equal(initVerRes.status, 200);
    const verData = await initVerRes.json();
    assert.ok(verData.questions.length >= 2);
    assert.equal(verData.questions[0].expected_answer_norm, undefined);

    // 7. Submit wrong answers -> must NOT pass or create recovery
    const failVerRes = await fetch(`${baseUrl}/matches/${matchId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: verData.session.id,
        answers: verData.questions.map((q) => ({
          questionId: q.id,
          questionIndex: q.question_index,
          answer: 'empty red pouch',
        })),
      }),
    });
    const failVerData = await failVerRes.json();
    assert.equal(failVerData.evaluation.result, 'failed');
    assert.equal(failVerData.recoveryCase, null);

    // 8. Submit accurate evidence -> passes & creates recovery case
    const passVerRes = await fetch(`${baseUrl}/matches/${matchId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: verData.session.id,
        answers: [
          {
            questionId: verData.questions[0].id,
            questionIndex: verData.questions[0].question_index,
            answer: 'Blue student transit card and brass key',
          },
          {
            questionId: verData.questions[1].id,
            questionIndex: verData.questions[1].question_index,
            answer: 'Tan inner sleeve',
          },
        ],
      }),
    });
    const passVerData = await passVerRes.json();
    assert.equal(passVerData.evaluation.result, 'passed');
    assert.ok(passVerData.recoveryCase?.id);
    const recoveryId = passVerData.recoveryCase.id;

    // 9. Confirm owner only -> NOT closed yet; then confirm finder -> closed
    const ownerConfRes = await fetch(`${baseUrl}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ party: 'owner' }),
    });
    const ownerConfData = await ownerConfRes.json();
    assert.equal(ownerConfData.case.status, 'recovered');

    const finderConfRes = await fetch(`${baseUrl}/recovery/${recoveryId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ party: 'finder' }),
    });
    const finderConfData = await finderConfRes.json();
    assert.equal(finderConfData.case.status, 'closed');

    // 10. Verify agent status endpoint reports real execution logs
    const agentsRes = await fetch(`${baseUrl}/agents/status`);
    const agentsData = await agentsRes.json();
    assert.equal(agentsData.agents.length, 4);
    assert.ok(agentsData.agents.every((a) => a.stats.totalRuns >= 1));

    // 11. Reject invalid file type upload (e.g. text/plain)
    const badForm = new FormData();
    badForm.append('reportType', 'lost');
    badForm.append('title', 'Test Upload Rejection');
    badForm.append('category', 'Other');
    badForm.append('description', 'Testing that non-image uploads are rejected cleanly.');
    badForm.append('location', 'Main Gate');
    badForm.append('occurredAt', '2026-12-09T10:00:00');
    badForm.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'malicious.txt');

    const badUploadRes = await fetch(`${baseUrl}/reports`, { method: 'POST', body: badForm });
    assert.equal(badUploadRes.status, 400);

    // 12. Accept valid PNG upload
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const goodForm = new FormData();
    goodForm.append('reportType', 'found');
    goodForm.append('title', 'Silver Keychain with Tag');
    goodForm.append('category', 'Keys');
    goodForm.append('description', 'Found silver keychain with small blue dorm tag near main gate.');
    goodForm.append('location', 'Main Gate');
    goodForm.append('occurredAt', '2026-12-09T11:00:00');
    goodForm.append('image', new Blob([pngBytes], { type: 'image/png' }), 'keychain.png');

    const goodUploadRes = await fetch(`${baseUrl}/reports`, { method: 'POST', body: goodForm });
    assert.equal(goodUploadRes.status, 201);
    const goodUploadData = await goodUploadRes.json();
    assert.ok(goodUploadData.report.image_url.startsWith('/uploads/'));
  } finally {
    server.close();
    closeDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AI Provider abstraction handles missing keys and invalid JSON gracefully', async () => {
  const { extractJsonObject, generateStructuredJson } = require('../services/aiProvider');
  const parsed = extractJsonObject('```json\n{"object_type":"wallet"}\n```');
  assert.equal(parsed.object_type, 'wallet');
  assert.throws(() => extractJsonObject('not valid json at all'));

  const res = await generateStructuredJson({
    systemPrompt: 'test',
    userPrompt: 'test',
  });
  // Without configured keys in test env, returns structured failure without crashing
  if (!res.ok) {
    assert.equal(res.provider, 'none');
    assert.ok(Array.isArray(res.errors));
  }
});
