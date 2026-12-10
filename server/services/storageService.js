const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../config/env');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function ensureUploadDir() {
  fs.mkdirSync(config.uploadDir, { recursive: true });
}

function validateUploadedImage(file) {
  if (!file) return { valid: true };
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return {
      valid: false,
      error: 'Unsupported file type. Please upload a JPG, PNG, WebP, or GIF image.',
    };
  }
  if (file.size > config.maxUploadBytes) {
    return {
      valid: false,
      error: `Image exceeds maximum allowed size of ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB.`,
    };
  }
  return { valid: true };
}

/**
 * Storage abstraction so local dev uses filesystem while Cloud Run deployments
 * can configure GCS_BUCKET or mounted persistent volumes without changing callers.
 */
async function saveUploadedImage(file) {
  if (!file) return '';
  const validation = validateUploadedImage(file);
  if (!validation.valid) {
    const err = new Error(validation.error);
    err.statusCode = 400;
    throw err;
  }

  ensureUploadDir();
  const ext = MIME_TO_EXT[file.mimetype] || '.jpg';
  const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;

  if (config.storageDriver === 'gcs' && config.gcsBucket) {
    // Cloud Run GCS integration hook: when GCS_BUCKET is configured with @google-cloud/storage,
    // upload to bucket and return signed/public URL. Falls back to local path if SDK not present.
    try {
      // eslint-disable-next-line global-require
      const { Storage } = require('@google-cloud/storage');
      const storage = new Storage();
      const bucket = storage.bucket(config.gcsBucket);
      const blob = bucket.file(`uploads/${safeName}`);
      await blob.save(file.buffer, {
        contentType: file.mimetype,
        resumable: false,
      });
      return `https://storage.googleapis.com/${config.gcsBucket}/uploads/${safeName}`;
    } catch (err) {
      console.warn('[storageService] GCS upload unavailable, falling back to local storage:', err.message);
    }
  }

  const destPath = path.join(config.uploadDir, safeName);
  fs.writeFileSync(destPath, file.buffer);
  return `/uploads/${safeName}`;
}

function readImageAsBase64(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  if (!imageUrl.startsWith('/uploads/')) return null;

  const fileName = path.basename(imageUrl);
  const fullPath = path.join(config.uploadDir, fileName);
  if (!fs.existsSync(fullPath)) return null;

  const ext = path.extname(fileName).toLowerCase();
  const mimeMap = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  };
  const mimeType = mimeMap[ext] || 'image/jpeg';
  const buffer = fs.readFileSync(fullPath);
  return {
    mimeType,
    base64: buffer.toString('base64'),
  };
}

function getStorageDiagnostics() {
  return {
    driver: config.storageDriver,
    uploadDir: config.uploadDir,
    gcsBucketConfigured: Boolean(config.gcsBucket),
    durableInCloudRun: config.storageDriver === 'gcs' && Boolean(config.gcsBucket),
    note:
      config.storageDriver === 'local'
        ? 'Local filesystem storage active. For Cloud Run production, configure GCS_BUCKET and STORAGE_DRIVER=gcs or mount a persistent volume.'
        : 'GCS object storage active.',
  };
}

module.exports = {
  ALLOWED_MIME_TYPES,
  validateUploadedImage,
  saveUploadedImage,
  readImageAsBase64,
  getStorageDiagnostics,
};
