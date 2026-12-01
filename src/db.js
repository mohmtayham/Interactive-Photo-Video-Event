const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'event.db');

let db = null;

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
      email_status TEXT DEFAULT 'pending',
      email_sent_at TEXT DEFAULT NULL,
      email_error TEXT DEFAULT NULL,
      email_preview_file TEXT DEFAULT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS email_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_unique_id TEXT NOT NULL,
      status TEXT DEFAULT 'queued',
      attempts INTEGER DEFAULT 0,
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

  persist();
  return db;
}

function persist() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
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

function run(sql, params = []) {
  db.run(sql, params);
  persist();
}

function generateUniqueId() {
  for (let i = 0; i < 50; i++) {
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
  for (const [key, value] of Object.entries(updates)) {
    if (value !== undefined && value !== null) {
      db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, String(value)]);
    }
  }
  persist();
  return getSettings();
}

module.exports = {
  initDB,
  queryAll,
  queryOne,
  run,
  generateUniqueId,
  getSettings,
  updateSettings
};
