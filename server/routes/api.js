const express = require('express');
const { upload, verifyLimiter } = require('../middleware/validation');
const { listReports, createReport, getReportById } = require('../controllers/reportController');
const { listMatches, getMatchById, verifyMatch } = require('../controllers/matchController');
const {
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
} = require('../controllers/systemController');

const router = express.Router();

router.get('/health', getHealth);

router.get('/reports', listReports);
router.post('/reports', upload.single('image'), createReport);
router.get('/reports/:id', getReportById);

router.get('/matches', listMatches);
router.get('/matches/:id', getMatchById);
router.post('/matches/:id/verify', verifyLimiter, verifyMatch);

router.get('/investigations', getInvestigations);
router.get('/agents/status', getAgentsStatus);

router.get('/recovery', listRecoveryCases);
router.post('/recovery/:id/confirm', confirmRecovery);

router.post('/ai/analyze', upload.single('image'), analyzeItemStandalone);

router.get('/notifications', getNotifications);
router.post('/notifications/:id/read', readNotification);

router.post('/demo/reset', resetDemo);
router.get('/config/weights', getWeights);
router.post('/config/weights', updateWeights);

module.exports = router;
