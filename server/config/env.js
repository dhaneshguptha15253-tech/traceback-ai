const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const config = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',

  // AI Providers
  aiPrimaryProvider: (process.env.AI_PRIMARY_PROVIDER || 'openrouter').toLowerCase(),
  openRouterApiKey: process.env.OPENROUTER_API_KEY || '',
  openRouterModel: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS) || 18000,
  aiMaxRetries: Number(process.env.AI_MAX_RETRIES) || 2,

  // Persistence & Storage
  dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'server', 'database', 'traceback.db'),
  storageDriver: (process.env.STORAGE_DRIVER || 'local').toLowerCase(),
  uploadDir: process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'server', 'uploads'),
  maxUploadBytes: (Number(process.env.MAX_UPLOAD_MB) || 5) * 1024 * 1024,
  gcsBucket: process.env.GCS_BUCKET || '',

  // Demo & Security
  demoMode: process.env.DEMO_MODE !== 'false',
  adminReviewToken: process.env.ADMIN_REVIEW_TOKEN || 'promptwars-reviewer-token',
};

module.exports = config;
