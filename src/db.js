const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'event.db');
const DB_TMP_PATH = path.join(DATA_DIR, 'event.db.tmp');

let db = null;
let persistTimer = null;
let dirty = false;

async function initDB() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unique_id TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      company TEXT DEFAULT '',
      photo_path TEXT DEFAULT NULL,
      photo_taken_at TEXT DEFAULT NULL,
      video_path TEXT DEFAULT NULL,
      video_taken_at TEXT DEFAULT NULL,
      media_version INTEGER DEFAULT 0,
      email_status TEXT DEFAULT 'pending',
      email_sent_at TEXT DEFAULT NULL,
      email_error TEXT DEFAULT NULL,
      email_message_id TEXT DEFAULT NULL,
      email_preview_file TEXT DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS email_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_unique_id TEXT NOT NULL,
      media_version INTEGER DEFAULT 0,
      status TEXT DEFAULT 'queued',
      attempts INTEGER DEFAULT 0,
      next_retry_at TEXT DEFAULT NULL,
      last_error TEXT DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      processed_at TEXT DEFAULT NULL
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Safe migrations for existing databases from v1.0.0
  const safeAlter = (sql) => {
    try { db.run(sql); } catch (_) {}
  };
  safeAlter('ALTER TABLE visitors ADD COLUMN media_version INTEGER DEFAULT 0');
  safeAlter('ALTER TABLE visitors ADD COLUMN email_message_id TEXT DEFAULT NULL');
  safeAlter('ALTER TABLE email_queue ADD COLUMN media_version INTEGER DEFAULT 0');
  safeAlter('ALTER TABLE email_queue ADD COLUMN next_retry_at TEXT DEFAULT NULL');

  // Helpful indexes for fast lookups at busy events
  db.run('CREATE INDEX IF NOT EXISTS idx_visitors_unique_id ON visitors(unique_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_visitors_email ON visitors(lower(email))');
  db.run('CREATE INDEX IF NOT EXISTS idx_email_queue_status ON email_queue(status, next_retry_at)');

  // Reset any stuck 'processing' jobs from an abrupt crash back to 'queued'
  db.run("UPDATE email_queue SET status = 'queued' WHERE status = 'processing'");

  const defaults = {
    event_name: process.env.EVENT_NAME || 'Interactive Photo & Video Event',
    event_subtitle: process.env.EVENT_SUBTITLE || 'January 2027 • Exclusive Experience',
    brand_primary: '#6366f1',
    brand_accent: '#ec4899',
    overlay_text_position: 'bottom',
    auto_email_mode: 'both', // 'both' | 'any' | 'manual'
    base_url: process.env.BASE_URL || 'http://localhost:3000',
    email_subject: 'صورك وفيديوهاتك جاهزة! | Your Event Photos & Video Are Ready'
  };

  for (const [key, value] of Object.entries(defaults)) {
    db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  }

  flushSync();
  return db;
}

// Atomic write to disk (write tmp + rename) so crashes never corrupt event.db
function flushSync() {
  if (!db) return;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const data = db.export();
  fs.writeFileSync(DB_TMP_PATH, Buffer.from(data));
  fs.renameSync(DB_TMP_PATH, DB_PATH);
  dirty = false;
}

// Coalesced async persistence: batches rapid writes within 150ms for high throughput
function schedulePersist() {
  dirty = true;
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (dirty) {
      try {
        flushSync();
      } catch (err) {
        console.error('[DB] Persist failed:', err);
      }
    }
  }, 150);
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = [], immediate = false) {
  db.run(sql, params);
  if (immediate) flushSync();
  else schedulePersist();
}

function transaction(fn) {
  db.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    db.run('COMMIT');
    schedulePersist();
    return result;
  } catch (err) {
    try { db.run('ROLLBACK'); } catch (_) {}
    throw err;
  }
}

function generateUniqueId() {
  for (let i = 0; i < 60; i++) {
    const num = Math.floor(10000 + Math.random() * 90000);
    const code = `EV-${num}`;
    const existing = queryOne('SELECT id FROM visitors WHERE unique_id = ?', [code]);
    if (!existing) return code;
  }
  return `EV-${Date.now().toString().slice(-6)}`;
}

function getSettings() {
  const rows = queryAll('SELECT key, value FROM settings');
  const map = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

function updateSettings(updates) {
  transaction(() => {
    for (const [key, value] of Object.entries(updates)) {
      if (value !== undefined && value !== null) {
        db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
      }
    }
  });
  flushSync();
  return getSettings();
}

module.exports = {
  initDB,
  flushSync,
  queryAll,
  queryOne,
  run,
  transaction,
  generateUniqueId,
  getSettings,
  updateSettings
};
