const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const db = require('./db');

const OUTBOX_DIR = path.join(__dirname, '..', 'data', 'outbox');
let workerInterval = null;
let isProcessing = false;

function ensureOutboxDir() {
  if (!fs.existsSync(OUTBOX_DIR)) {
    fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  }
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

function buildEmailHtml(visitor, settings) {
  const baseUrl = (settings.base_url || process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const galleryUrl = `${baseUrl}/gallery/${encodeURIComponent(visitor.unique_id)}`;
  const primary = settings.brand_primary || '#6366f1';
  const accent = settings.brand_accent || '#ec4899';
  const hasPhoto = Boolean(visitor.photo_path);
  const hasVideo = Boolean(visitor.video_path);

  const itemsList = [
    hasPhoto ? '<li>📸 <strong>صورتك الفوتوغرافية المطبوعة (Branded Photo)</strong></li>' : '',
    hasVideo ? '<li>🎬 <strong>فيديو الـ 10 ثواني الخاص بك (10-Second Video)</strong></li>' : ''
  ].filter(Boolean).join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${settings.event_name}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(15,23,42,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg, ${primary}, ${accent});padding:32px 24px;text-align:center;color:#ffffff;">
              <h1 style="margin:0;font-size:24px;font-weight:700;">${settings.event_name}</h1>
              <p style="margin:8px 0 0;font-size:14px;opacity:0.92;">${settings.event_subtitle || ''}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px;text-align:right;line-height:1.7;">
              <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">أهلاً ${visitor.full_name} 👋</h2>
              <p style="margin:0 0 16px;color:#334155;font-size:15px;">
                شكراً لمشاركتك معنا في الفعالية! ملفاتك جاهزة الآن للاستعراض والتحميل بجودتها الكاملة عبر صفحتك الخاصة:
              </p>
              <ul style="margin:0 0 24px;padding-right:20px;color:#1e293b;font-size:15px;">
                ${itemsList || '<li>ملفاتك من الفعالية</li>'}
              </ul>
              <div style="text-align:center;margin:28px 0;">
                <a href="${galleryUrl}" style="display:inline-block;background:${primary};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 32px;border-radius:10px;">
                  افتح صفحتك وحمّل الملفات / View &amp; Download
                </a>
              </div>
              <p style="margin:18px 0 0;font-size:13px;color:#64748b;text-align:center;">
                رقمك التعريفي (Unique ID): <strong>${visitor.unique_id}</strong><br />
                أو انسخ الرابط: <a href="${galleryUrl}" style="color:${primary};">${galleryUrl}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 24px;text-align:center;font-size:12px;color:#94a3b8;border-top:1px solid #e2e8f0;">
              تم الإرسال تلقائياً بواسطة Event Activation Studio
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function enqueueEmail(uniqueId) {
  const existing = db.queryOne(
    "SELECT id FROM email_queue WHERE visitor_unique_id = ? AND status = 'queued'",
    [uniqueId]
  );
  if (!existing) {
    db.run('INSERT INTO email_queue (visitor_unique_id, status) VALUES (?, ?)', [uniqueId, 'queued']);
    db.run("UPDATE visitors SET email_status = 'queued', email_error = NULL WHERE unique_id = ?", [uniqueId]);
  }
}

function maybeAutoEnqueue(uniqueId) {
  const settings = db.getSettings();
  const mode = settings.auto_email_mode || 'both';
  if (mode === 'manual') return false;

  const visitor = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [uniqueId]);
  if (!visitor) return false;

  if (mode === 'both' && visitor.photo_path && visitor.video_path) {
    enqueueEmail(uniqueId);
    return true;
  }

  if (mode === 'any' && (visitor.photo_path || visitor.video_path)) {
    enqueueEmail(uniqueId);
    return true;
  }

  return false;
}

async function processSingleJob(job) {
  const visitor = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [job.visitor_unique_id]);
  if (!visitor) {
    db.run("UPDATE email_queue SET status = 'failed', last_error = 'Visitor not found', processed_at = datetime('now') WHERE id = ?", [job.id]);
    return;
  }

  const settings = db.getSettings();
  const html = buildEmailHtml(visitor, settings);
  const subject = settings.email_subject || `${settings.event_name} - Your Photos & Video`;

  ensureOutboxDir();
  const previewFilename = `email_${visitor.unique_id}_${Date.now()}.html`;
  const previewPath = path.join(OUTBOX_DIR, previewFilename);
  fs.writeFileSync(previewPath, html, 'utf8');

  try {
    if (isSmtpConfigured()) {
      const transporter = createTransporter();
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: visitor.email,
        subject,
        html
      });
      db.run(
        "UPDATE visitors SET email_status = 'sent', email_sent_at = datetime('now'), email_error = NULL, email_preview_file = ? WHERE unique_id = ?",
        [previewFilename, visitor.unique_id]
      );
    } else {
      // Demo / Local Outbox mode (no SMTP configured yet)
      db.run(
        "UPDATE visitors SET email_status = 'sent_local', email_sent_at = datetime('now'), email_error = NULL, email_preview_file = ? WHERE unique_id = ?",
        [previewFilename, visitor.unique_id]
      );
    }

    db.run(
      "UPDATE email_queue SET status = 'completed', attempts = attempts + 1, processed_at = datetime('now') WHERE id = ?",
      [job.id]
    );
  } catch (err) {
    const attempts = (job.attempts || 0) + 1;
    const nextStatus = attempts >= 3 ? 'failed' : 'queued';
    db.run(
      'UPDATE email_queue SET status = ?, attempts = ?, last_error = ? WHERE id = ?',
      [nextStatus, attempts, err.message, job.id]
    );
    db.run(
      'UPDATE visitors SET email_status = ?, email_error = ?, email_preview_file = ? WHERE unique_id = ?',
      [nextStatus === 'failed' ? 'failed' : 'queued', err.message, previewFilename, visitor.unique_id]
    );
  }
}

async function processQueueTick() {
  if (isProcessing) return;
  isProcessing = true;
  try {
    const jobs = db.queryAll(
      "SELECT * FROM email_queue WHERE status = 'queued' ORDER BY id ASC LIMIT 5"
    );
    for (const job of jobs) {
      await processSingleJob(job);
    }
  } finally {
    isProcessing = false;
  }
}

function startEmailWorker(intervalMs = 3000) {
  ensureOutboxDir();
  if (workerInterval) clearInterval(workerInterval);
  workerInterval = setInterval(() => {
    processQueueTick().catch((err) => console.error('[EmailWorker]', err));
  }, intervalMs);
}

module.exports = {
  enqueueEmail,
  maybeAutoEnqueue,
  startEmailWorker,
  isSmtpConfigured,
  OUTBOX_DIR
};
