import type { SqlDriver } from './sqlDriver';

const CURRENT_SCHEMA_VERSION = 2;

const SCHEMA_SQL_V1 = `
CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  source_type TEXT NOT NULL,
  source_filename TEXT,
  default_marking_correct REAL NOT NULL DEFAULT 1,
  default_marking_wrong REAL NOT NULL DEFAULT 0.25,
  default_time_limit_sec INTEGER,
  subject TEXT,
  language_tag TEXT,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_sections (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  time_limit_sec INTEGER
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES exam_sections(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_option_id TEXT,
  explanation TEXT,
  topic TEXT,
  asset_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_exam_order ON questions(exam_id, sort_order);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT REFERENCES exams(id) ON DELETE SET NULL,
  exam_title_snapshot TEXT NOT NULL,
  mode TEXT NOT NULL,
  instant_feedback INTEGER NOT NULL DEFAULT 0,
  shuffle_questions INTEGER NOT NULL DEFAULT 0,
  shuffle_options INTEGER NOT NULL DEFAULT 0,
  marks_correct REAL NOT NULL,
  marks_wrong REAL NOT NULL,
  timing_mode TEXT NOT NULL,
  total_time_limit_sec INTEGER,
  language TEXT NOT NULL DEFAULT 'bilingual',
  section_timer_state_json TEXT,
  current_section_index INTEGER NOT NULL DEFAULT 0,
  max_focus_exits INTEGER,
  status TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,
  ended_at INTEGER,
  elapsed_paused_ms INTEGER NOT NULL DEFAULT 0,
  pause_started_at INTEGER,
  current_question_index INTEGER NOT NULL DEFAULT 0,
  active_question_id TEXT,
  question_entered_at INTEGER,
  focus_exit_count INTEGER NOT NULL DEFAULT 0,
  score REAL,
  max_score REAL,
  negative_marks_lost REAL,
  correct_count INTEGER,
  wrong_count INTEGER,
  skipped_count INTEGER,
  accuracy_pct REAL,
  total_duration_ms INTEGER,
  parent_attempt_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_attempts_status_started ON attempts(status, started_at DESC);

CREATE TABLE IF NOT EXISTS attempt_questions (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  source_question_id TEXT,
  order_index INTEGER NOT NULL,
  section_id TEXT,
  section_title TEXT,
  topic TEXT,
  question_text TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_option_id TEXT NOT NULL,
  explanation TEXT,
  asset_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_attempt_questions_attempt_order ON attempt_questions(attempt_id, order_index);

CREATE TABLE IF NOT EXISTS attempt_answers (
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  attempt_question_id TEXT NOT NULL REFERENCES attempt_questions(id) ON DELETE CASCADE,
  selected_option_id TEXT,
  is_marked_for_review INTEGER NOT NULL DEFAULT 0,
  is_visited INTEGER NOT NULL DEFAULT 0,
  is_locked INTEGER NOT NULL DEFAULT 0,
  time_spent_ms INTEGER NOT NULL DEFAULT 0,
  answered_at INTEGER,
  PRIMARY KEY (attempt_id, attempt_question_id)
);

CREATE TABLE IF NOT EXISTS focus_events (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL REFERENCES attempts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  occurred_at INTEGER NOT NULL,
  duration_away_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_focus_events_attempt ON focus_events(attempt_id, occurred_at);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

async function ensureColumn(
  driver: SqlDriver,
  table: string,
  column: string,
  ddlTypeAndDefault: string
): Promise<void> {
  const cols = await driver.query<{ name: string }>(`PRAGMA table_info(${table})`);
  if (!cols.some((c) => c.name === column)) {
    await driver.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddlTypeAndDefault}`);
  }
}

export async function runMigrations(driver: SqlDriver): Promise<void> {
  await driver.execute(SCHEMA_SQL_V1);

  const rows = await driver.query<{ value: string }>(
    `SELECT value FROM app_settings WHERE key = ?`,
    ['schema_version']
  );

  const version = rows.length > 0 ? Number.parseInt(rows[0].value, 10) : 0;
  if (version < 2) {
    await ensureColumn(driver, 'exams', 'subject', 'TEXT');
    await ensureColumn(driver, 'exams', 'language_tag', 'TEXT');
    await ensureColumn(driver, 'attempts', 'language', `TEXT NOT NULL DEFAULT 'bilingual'`);
  }

  if (version < CURRENT_SCHEMA_VERSION) {
    await driver.run(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ['schema_version', String(CURRENT_SCHEMA_VERSION)]
    );
    await driver.flush();
  }
}
