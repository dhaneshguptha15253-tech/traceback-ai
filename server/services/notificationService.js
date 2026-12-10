const crypto = require('node:crypto');
const { getDb } = require('../database/db');

function createNotification({
  userId = null,
  targetRole = 'all',
  relatedType = '',
  relatedId = '',
  title,
  message,
}) {
  const db = getDb();
  const id = `NOTIF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO notifications (id, user_id, target_role, related_type, related_id, title, message)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, targetRole, relatedType, relatedId, title, message);

  return db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
}

function listNotifications({ limit = 30 } = {}) {
  const db = getDb();
  return db
    .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?')
    .all(Number(limit) || 30);
}

function markNotificationRead(id) {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  return db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
}

module.exports = {
  createNotification,
  listNotifications,
  markNotificationRead,
};
