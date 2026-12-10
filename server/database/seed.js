const { getDb } = require('./db');
const { orchestrateReportPipeline } = require('../services/orchestrator');

const DEMO_USERS = [
  { id: 'USR-DEMO-1', name: 'Aarav Mehta (Demo Student)', email: 'aarav.demo@campus.edu', role: 'student', campus_id: 'STU-2026-412' },
  { id: 'USR-DEMO-2', name: 'Maya Lin (Demo Finder)', email: 'maya.demo@campus.edu', role: 'student', campus_id: 'STU-2026-189' },
  { id: 'USR-DEMO-3', name: 'Campus Library Desk (Demo)', email: 'library.desk@campus.edu', role: 'staff', campus_id: 'STAFF-LIB-01' },
];

const DEMO_LOST_REPORTS = [
  {
    id: 'LOST-DEMO-101',
    user_id: 'USR-DEMO-1',
    title: 'Black Leather Wallet with Silver Emblem',
    category: 'Wallet',
    description: 'Black leather bifold wallet lost near the Central Library 2nd floor study tables. Has a subtle silver corner logo and a small scratch on the front bottom corner.',
    color: 'black',
    brand: 'Bellroy',
    distinctive_features: 'Small diagonal scratch on front, silver corner emblem',
    private_details_json: JSON.stringify({
      inside_items: 'Red campus metro card and small brass mailbox key',
      cardholder_or_sleeve: 'Emerald green slim inner cardholder',
      hidden_mark: 'Faint embossed initials A.M. inside inner flap',
    }),
    location: 'Central Library 2nd Floor',
    occurred_at: '2026-12-09T14:30:00',
    contact_preference: 'in-app',
    image_url: '',
    status: 'matched',
    is_demo: 1,
  },
  {
    id: 'LOST-DEMO-102',
    user_id: 'USR-DEMO-1',
    title: 'White Wireless Earbuds in Silicone Case',
    category: 'Electronics',
    description: 'Apple AirPods Pro in a matte slate silicone protective case, misplaced after the Algorithms lecture in Engineering Block.',
    color: 'white',
    brand: 'Apple',
    distinctive_features: 'Matte slate silicone case with carabiner ring',
    private_details_json: JSON.stringify({
      inside_items: 'Left earbud has a tiny blue dot sticker near stem',
      hidden_mark: 'Custom Bluetooth name Aarav-Pods',
      serial_or_code: 'X9K4',
    }),
    location: 'Engineering Block Room 302',
    occurred_at: '2026-12-08T11:15:00',
    contact_preference: 'in-app',
    image_url: '',
    status: 'open',
    is_demo: 1,
  },
  {
    id: 'LOST-DEMO-103',
    user_id: 'USR-DEMO-1',
    title: 'Navy Insulated Water Bottle 32oz',
    category: 'Accessories',
    description: 'Navy blue Hydro Flask bottle left on the bleachers at the Campus Recreation Gym.',
    color: 'navy blue',
    brand: 'Hydro Flask',
    distinctive_features: 'Small dent near bottom rim, mountain sticker',
    private_details_json: JSON.stringify({
      hidden_mark: 'Name written in silver sharpie underneath the rubber boot',
    }),
    location: 'Campus Recreation Gym',
    occurred_at: '2026-12-07T18:00:00',
    contact_preference: 'campus-desk',
    image_url: '',
    status: 'open',
    is_demo: 1,
  },
];

const DEMO_FOUND_REPORTS = [
  {
    id: 'FOUND-DEMO-201',
    user_id: 'USR-DEMO-2',
    title: 'Black Leather Bifold Wallet Found in Library',
    category: 'Wallet',
    description: 'Found a black leather wallet left beside the printing terminal in the Central Library reading area. Has a metallic silver emblem and a light surface scratch.',
    color: 'black',
    brand: 'Bellroy',
    distinctive_features: 'Small scratch on front leather, silver logo badge',
    private_details_json: JSON.stringify({
      inside_items: 'Red campus metro card and small brass mailbox key',
      cardholder_or_sleeve: 'Emerald green slim inner cardholder',
      hidden_mark: 'Faint initials A.M. stamped inside flap',
    }),
    location: 'Central Library Reading Room',
    occurred_at: '2026-12-09T16:10:00',
    contact_preference: 'campus-desk',
    image_url: '',
    status: 'matched',
    is_demo: 1,
  },
  {
    id: 'FOUND-DEMO-202',
    user_id: 'USR-DEMO-3',
    title: 'Apple Earbuds Charging Case (Grey Cover)',
    category: 'Electronics',
    description: 'Turned in to Engineering Block desk: wireless earbuds inside a grey silicone cover with metal clip.',
    color: 'white',
    brand: 'Apple',
    distinctive_features: 'Grey silicone sleeve with carabiner',
    private_details_json: JSON.stringify({
      inside_items: 'Blue dot sticker on left earbud stem',
      hidden_mark: 'Bluetooth pairing shows Aarav-Pods',
      serial_or_code: 'X9K4',
    }),
    location: 'Engineering Block Lobby',
    occurred_at: '2026-12-08T13:00:00',
    contact_preference: 'campus-desk',
    image_url: '',
    status: 'open',
    is_demo: 1,
  },
  {
    id: 'FOUND-DEMO-203',
    user_id: 'USR-DEMO-3',
    title: 'Silver 65W USB-C Laptop Charger',
    category: 'Electronics',
    description: 'Found plugged into a booth outlet in the Student Union Cafeteria.',
    color: 'silver',
    brand: 'Anker',
    distinctive_features: 'Braided dark cable with yellow velcro tie',
    private_details_json: JSON.stringify({
      hidden_mark: 'Small lab asset tape reading CS-44',
    }),
    location: 'Student Union Cafeteria',
    occurred_at: '2026-12-09T12:20:00',
    contact_preference: 'campus-desk',
    image_url: '',
    status: 'open',
    is_demo: 1,
  },
];

async function seedDemoDataIfEmpty() {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as cnt FROM lost_reports').get().cnt;
  if (count > 0) {
    return { seeded: false, reason: 'Database already populated' };
  }
  return insertAndAnalyzeDemoData();
}

async function insertAndAnalyzeDemoData() {
  const db = getDb();

  const insertUser = db.prepare(
    'INSERT OR IGNORE INTO users (id, name, email, role, campus_id) VALUES (?, ?, ?, ?, ?)'
  );
  for (const u of DEMO_USERS) {
    insertUser.run(u.id, u.name, u.email, u.role, u.campus_id);
  }

  const insertLost = db.prepare(
    `INSERT OR IGNORE INTO lost_reports (
      id, user_id, title, category, description, color, brand, distinctive_features,
      private_details_json, location, occurred_at, contact_preference, image_url, status, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of DEMO_LOST_REPORTS) {
    insertLost.run(
      r.id, r.user_id, r.title, r.category, r.description, r.color, r.brand,
      r.distinctive_features, r.private_details_json, r.location, r.occurred_at,
      r.contact_preference, r.image_url, r.status, r.is_demo
    );
  }

  const insertFound = db.prepare(
    `INSERT OR IGNORE INTO found_reports (
      id, user_id, title, category, description, color, brand, distinctive_features,
      private_details_json, location, occurred_at, contact_preference, image_url, status, is_demo
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const r of DEMO_FOUND_REPORTS) {
    insertFound.run(
      r.id, r.user_id, r.title, r.category, r.description, r.color, r.brand,
      r.distinctive_features, r.private_details_json, r.location, r.occurred_at,
      r.contact_preference, r.image_url, r.status, r.is_demo
    );
  }

  // Run Detective + Matchmaker pipeline on demo items to populate real attributes, matches, and logs
  for (const r of DEMO_LOST_REPORTS) {
    await orchestrateReportPipeline('lost', r.id);
  }
  for (const r of DEMO_FOUND_REPORTS) {
    await orchestrateReportPipeline('found', r.id);
  }

  return { seeded: true };
}

async function resetDemoData() {
  const db = getDb();
  db.exec(`
    DELETE FROM recovery_cases WHERE is_demo = 1;
    DELETE FROM verification_sessions WHERE match_id IN (SELECT id FROM potential_matches WHERE is_demo = 1);
    DELETE FROM potential_matches WHERE is_demo = 1;
    DELETE FROM item_attributes WHERE report_id LIKE '%DEMO%';
    DELETE FROM agent_execution_logs WHERE report_id LIKE '%DEMO%' OR match_id IN (SELECT id FROM potential_matches WHERE is_demo = 1);
    DELETE FROM notifications WHERE related_id LIKE '%DEMO%' OR related_id LIKE 'MATCH-%' OR related_id LIKE 'REC-%';
    DELETE FROM lost_reports WHERE is_demo = 1;
    DELETE FROM found_reports WHERE is_demo = 1;
  `);
  return insertAndAnalyzeDemoData();
}

module.exports = {
  seedDemoDataIfEmpty,
  resetDemoData,
  DEMO_LOST_REPORTS,
  DEMO_FOUND_REPORTS,
};
