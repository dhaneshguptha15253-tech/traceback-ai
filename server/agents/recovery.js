const crypto = require('node:crypto');
const { getDb } = require('../database/db');
const { createNotification } = require('../services/notificationService');

const SAFE_HANDOVER_HUBS = [
  { match: /library|reading|archive/i, hub: 'Central Library Main Security & Help Desk (Ground Floor)' },
  { match: /engineering|cs|lab|science|tech/i, hub: 'Engineering Block Reception & Security Desk' },
  { match: /union|cafeteria|dining|canteen|commons/i, hub: 'Student Union Lost & Found Desk (Room 104)' },
  { match: /gym|sports|auditorium|stadium/i, hub: 'Campus Recreation Front Desk (Monitored Lobby)' },
  { match: /dorm|hostel|residence/i, hub: 'Residential Life Warden Office & Security Booth' },
];

function suggestSafeHandoverLocation(locationStr = '') {
  for (const entry of SAFE_HANDOVER_HUBS) {
    if (entry.match.test(locationStr)) {
      return entry.hub;
    }
  }
  return 'Campus Main Gate Security & Lost-and-Found Office (24/7 Monitored)';
}

function createRecoveryCase({ match, verificationSession, foundReport, lostReport }) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM recovery_cases WHERE match_id = ?').get(match.id);
  if (existing) {
    return existing;
  }

  const id = `REC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const handoverLocation = suggestSafeHandoverLocation(foundReport?.location || lostReport?.location);
  const handoverWindow = 'Weekdays 09:00 AM – 06:00 PM (Supervised Desk Hours)';
  const safetyNotes =
    'Bring valid campus/photo ID. Inspect the item at the supervised public desk before confirming handover completion.';

  db.prepare(
    `INSERT INTO recovery_cases (
      id, match_id, verification_session_id, handover_location, handover_window,
      safety_notes, status, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, 'recovery_scheduled', ?)`
  ).run(
    id,
    match.id,
    verificationSession.id,
    handoverLocation,
    handoverWindow,
    safetyNotes,
    match.is_demo ? 1 : 0
  );

  db.prepare("UPDATE potential_matches SET status = 'recovery_scheduled', updated_at = datetime('now') WHERE id = ?").run(
    match.id
  );

  createNotification({
    targetRole: 'owner',
    relatedType: 'recovery',
    relatedId: id,
    title: 'Recovery Handover Scheduled',
    message: `Ownership verification passed for ${lostReport?.title || 'your item'}. Supervised handover suggested at ${handoverLocation}.`,
  });

  createNotification({
    targetRole: 'finder',
    relatedType: 'recovery',
    relatedId: id,
    title: 'Claimant Verified — Handover Ready',
    message: `A claimant passed Proof-of-Ownership checks for ${foundReport?.title || 'found item'}. Coordinate drop-off at ${handoverLocation}.`,
  });

  return db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(id);
}

function confirmHandover(recoveryId, party) {
  const db = getDb();
  const rec = db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(recoveryId);
  if (!rec) {
    const err = new Error('Recovery case not found');
    err.statusCode = 404;
    throw err;
  }

  if (party !== 'owner' && party !== 'finder') {
    const err = new Error('Party must be "owner" or "finder"');
    err.statusCode = 400;
    throw err;
  }

  if (party === 'owner') {
    db.prepare(
      "UPDATE recovery_cases SET owner_confirmed = 1, owner_confirmed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
    ).run(recoveryId);
  } else {
    db.prepare(
      "UPDATE recovery_cases SET finder_confirmed = 1, finder_confirmed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
    ).run(recoveryId);
  }

  const updated = db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(recoveryId);

  // Close case ONLY when BOTH owner and finder confirm completion
  if (updated.owner_confirmed === 1 && updated.finder_confirmed === 1) {
    db.prepare(
      "UPDATE recovery_cases SET status = 'closed', closed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?"
    ).run(recoveryId);

    const match = db.prepare('SELECT * FROM potential_matches WHERE id = ?').get(updated.match_id);
    if (match) {
      db.prepare("UPDATE potential_matches SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(
        match.id
      );
      db.prepare("UPDATE lost_reports SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(
        match.lost_report_id
      );
      db.prepare("UPDATE found_reports SET status = 'closed', updated_at = datetime('now') WHERE id = ?").run(
        match.found_report_id
      );
    }

    createNotification({
      targetRole: 'all',
      relatedType: 'recovery',
      relatedId: recoveryId,
      title: 'Recovery Completed & Closed',
      message: `Both parties confirmed handover for recovery case ${recoveryId}. Case is now closed.`,
    });
  } else {
    db.prepare(
      "UPDATE recovery_cases SET status = 'recovered', updated_at = datetime('now') WHERE id = ?"
    ).run(recoveryId);
  }

  return db.prepare('SELECT * FROM recovery_cases WHERE id = ?').get(recoveryId);
}

module.exports = {
  suggestSafeHandoverLocation,
  createRecoveryCase,
  confirmHandover,
};
