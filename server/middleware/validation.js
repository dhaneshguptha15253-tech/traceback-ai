const multer = require('multer');
const rateLimit = require('express-rate-limit');
const config = require('../config/env');
const { ALLOWED_MIME_TYPES } = require('../services/storageService');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxUploadBytes,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Invalid image file type. Allowed: JPG, PNG, WebP, GIF.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this client. Please try again shortly.' },
});

const verifyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification attempts. Please wait a few minutes or request manual review.' },
});

function validateReportPayload(body) {
  const errors = [];
  const reportType = String(body.reportType || body.type || '').toLowerCase().trim();
  if (reportType !== 'lost' && reportType !== 'found') {
    errors.push('reportType must be "lost" or "found".');
  }

  const title = String(body.title || '').trim();
  if (title.length < 3 || title.length > 140) {
    errors.push('Item name/title must be between 3 and 140 characters.');
  }

  const category = String(body.category || '').trim();
  if (!category) {
    errors.push('Category is required.');
  }

  const description = String(body.description || '').trim();
  if (description.length < 10 || description.length > 2000) {
    errors.push('Description must be between 10 and 2000 characters.');
  }

  const location = String(body.location || '').trim();
  if (location.length < 2 || location.length > 200) {
    errors.push('Location must be between 2 and 200 characters.');
  }

  const occurredAt = String(body.occurredAt || body.occurred_at || '').trim();
  if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) {
    errors.push('A valid date and time is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: {
      reportType,
      title,
      category,
      description,
      color: String(body.color || '').trim().slice(0, 60),
      brand: String(body.brand || '').trim().slice(0, 80),
      distinctiveFeatures: String(body.distinctiveFeatures || body.distinctive_features || '').trim().slice(0, 500),
      location,
      occurredAt,
      contactPreference: String(body.contactPreference || body.contact_preference || 'in-app').trim().slice(0, 80),
      reporterName: String(body.reporterName || 'Campus Member').trim().slice(0, 80),
      reporterEmail: String(body.reporterEmail || '').trim().slice(0, 120),
      privateDetails: parsePrivateInputs(body),
    },
  };
}

function parsePrivateInputs(body) {
  if (body.privateDetails && typeof body.privateDetails === 'object') {
    return body.privateDetails;
  }
  if (typeof body.privateDetails === 'string' && body.privateDetails.trim()) {
    try {
      return JSON.parse(body.privateDetails);
    } catch {
      return { inside_items: body.privateDetails.trim() };
    }
  }
  const obj = {};
  if (body.privateInsideItems) obj.inside_items = String(body.privateInsideItems).trim();
  if (body.privateCardholder) obj.cardholder_or_sleeve = String(body.privateCardholder).trim();
  if (body.privateHiddenMark) obj.hidden_mark = String(body.privateHiddenMark).trim();
  if (body.privateSerial) obj.serial_or_code = String(body.privateSerial).trim();
  return obj;
}

module.exports = {
  upload,
  apiLimiter,
  verifyLimiter,
  validateReportPayload,
};
