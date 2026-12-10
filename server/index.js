const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const { initDatabase } = require('./database/db');
const { seedDemoDataIfEmpty } = require('./database/seed');
const { apiLimiter } = require('./middleware/validation');
const apiRoutes = require('./routes/api');

function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.nodeEnv === 'production' ? true : config.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Ensure upload directory exists and serve uploaded images safely
  fs.mkdirSync(config.uploadDir, { recursive: true });
  app.use('/uploads', express.static(config.uploadDir));

  // API routes with rate limiting
  app.use('/api', apiLimiter, apiRoutes);

  // Serve built React frontend in production (or whenever client/dist exists)
  const clientDistPath = path.resolve(process.cwd(), 'client', 'dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        return next();
      }
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    const status = err.statusCode || (err.code === 'LIMIT_FILE_SIZE' ? 400 : 500);
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `Image upload exceeds ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB limit.`
        : err.message || 'Internal server error';

    if (status >= 500) {
      console.error('[TRACEBACK API Error]', message);
    }
    res.status(status).json({ error: message });
  });

  return app;
}

async function startServer() {
  initDatabase();
  if (config.demoMode) {
    await seedDemoDataIfEmpty();
  }
  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`TRACEBACK AI backend listening on http://localhost:${config.port}`);
  });
  return { app, server };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start TRACEBACK AI server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
