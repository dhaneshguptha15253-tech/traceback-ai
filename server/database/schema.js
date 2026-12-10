const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student',
  campus_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lost_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  color TEXT DEFAULT '',
  brand TEXT DEFAULT '',
  distinctive_features TEXT DEFAULT '',
  private_details_json TEXT DEFAULT '{}',
  location TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  contact_preference TEXT DEFAULT 'in-app',
  image_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS found_reports (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  color TEXT DEFAULT '',
  brand TEXT DEFAULT '',
  distinctive_features TEXT DEFAULT '',
  private_details_json TEXT DEFAULT '{}',
  location TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  contact_preference TEXT DEFAULT 'campus-desk',
  image_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS item_attributes (
  id TEXT PRIMARY KEY,
  report_type TEXT NOT NULL CHECK (report_type IN ('lost', 'found')),
  report_id TEXT NOT NULL,
  object_type TEXT NOT NULL,
  primary_color TEXT DEFAULT '',
  material TEXT DEFAULT '',
  brand TEXT DEFAULT '',
  visible_features_json TEXT NOT NULL DEFAULT '[]',
  distinctive_features_json TEXT NOT NULL DEFAULT '[]',
  additional_info_needed_json TEXT NOT NULL DEFAULT '[]',
  confidence REAL NOT NULL DEFAULT 0,
  analysis_provider TEXT NOT NULL DEFAULT 'heuristic',
  raw_summary TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(report_type, report_id)
);

CREATE TABLE IF NOT EXISTS potential_matches (
  id TEXT PRIMARY KEY,
  lost_report_id TEXT NOT NULL REFERENCES lost_reports(id) ON DELETE CASCADE,
  found_report_id TEXT NOT NULL REFERENCES found_reports(id) ON DELETE CASCADE,
  similarity_score REAL NOT NULL,
  score_breakdown_json TEXT NOT NULL DEFAULT '{}',
  matching_features_json TEXT NOT NULL DEFAULT '[]',
  conflicting_features_json TEXT NOT NULL DEFAULT '[]',
  explanation TEXT NOT NULL,
  weights_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'potential_match',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(lost_report_id, found_report_id)
);

CREATE TABLE IF NOT EXISTS verification_sessions (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES potential_matches(id) ON DELETE CASCADE,
  claimant_name TEXT NOT NULL DEFAULT 'Anonymous Claimant',
  claimant_email TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  overall_confidence REAL NOT NULL DEFAULT 0,
  guardian_summary TEXT DEFAULT '',
  reviewer_notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verification_questions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES verification_sessions(id) ON DELETE CASCADE,
  question_index INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  expected_answer_norm TEXT NOT NULL,
  expected_keywords_json TEXT NOT NULL DEFAULT '[]',
  question_type TEXT NOT NULL DEFAULT 'private_detail',
  source_field TEXT DEFAULT 'private_details',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS verification_attempts (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES verification_sessions(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '[]',
  evaluation_json TEXT NOT NULL DEFAULT '{}',
  score REAL NOT NULL DEFAULT 0,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recovery_cases (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE REFERENCES potential_matches(id) ON DELETE CASCADE,
  verification_session_id TEXT NOT NULL REFERENCES verification_sessions(id) ON DELETE CASCADE,
  handover_location TEXT NOT NULL,
  handover_window TEXT NOT NULL,
  safety_notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'verification_passed',
  owner_confirmed INTEGER NOT NULL DEFAULT 0,
  finder_confirmed INTEGER NOT NULL DEFAULT 0,
  owner_confirmed_at TEXT,
  finder_confirmed_at TEXT,
  closed_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  target_role TEXT NOT NULL DEFAULT 'all',
  related_type TEXT DEFAULT '',
  related_id TEXT DEFAULT '',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_execution_logs (
  id TEXT PRIMARY KEY,
  investigation_id TEXT NOT NULL,
  report_type TEXT DEFAULT '',
  report_id TEXT DEFAULT '',
  match_id TEXT DEFAULT '',
  agent_name TEXT NOT NULL CHECK (agent_name IN ('detective', 'matchmaker', 'guardian', 'recovery')),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'skipped', 'fallback')),
  provider_used TEXT DEFAULT 'deterministic',
  task_description TEXT NOT NULL,
  input_summary_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT NOT NULL DEFAULT '{}',
  error_message TEXT DEFAULT '',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_lost_status ON lost_reports(status);
CREATE INDEX IF NOT EXISTS idx_found_status ON found_reports(status);
CREATE INDEX IF NOT EXISTS idx_matches_score ON potential_matches(similarity_score DESC);
CREATE INDEX IF NOT EXISTS idx_logs_created ON agent_execution_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_investigation ON agent_execution_logs(investigation_id);
`;

module.exports = { SCHEMA_SQL };
