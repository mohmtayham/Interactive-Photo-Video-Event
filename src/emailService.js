const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const db = require('./db');

const OUTBOX_DIR = path.join(__dirname, '..', 'data', 'outbox');
let workerInterval = null;
let isProcessing = false;
let smtpState = {
  configured: false,
  verified: false,
  status: 'unconfigured', // 'unconfigured' | 'verified' | 'failed' | 'unverified'
  message: 'وضع المعاينة المحلية (لم يتم ضبط SMTP في .env)',
  checked_at: null
};

function ensureOutboxDir() {
  if (!fs.existsSync(OUTBOX_DIR)) {
    fs.mkdirSync(OUTBOX_DIR, { recursive: true });
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeColor(color, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(String(color || '')) ? color : fallback;
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

async function verifySmtpConnection() {
  if (!isSmtpConfigured()) {
    smtpState = {
      configured: false,
      verified: false,
      status: 'unconfigured',
      message: 'وضع المعاينة المحلية — أضف SMTP_HOST و SMTP_USER و SMTP_PASS في .env للتفعيل.',
      checked_at: new Date().toISOString()
    };
    return smtpState;
  }

  try {
    const transporter = createTransporter();
    await transporter.verify();
    smtpState = {
      configured: true,
      verified: true,
      status: 'verified',
      message: `تم التحقق من اتصال SMTP بنجاح (${process.env.SMTP_HOST})`,
      checked_at: new Date().toISOString()
    };
  } catch (err) {
    smtpState = {
      configured: true,
      verified: false,
      status: 'failed',
      message: `فشل التحقق من SMTP: ${err.message}`,
      checked_at: new Date().toISOString()
    };
  }
  return smtpState;
}

function getSmtpState() {
  if (!isSmtpConfigured()) {
    return {
      configured: false,
      verified: false,
      status: 'unconfigured',
      message: 'وضع المعاينة المحلية (لم يتم ضبط SMTP في .env)',
      checked_at: smtpState.checked_at
    };
  }
  return smtpState;
}

function buildEmailContent(visitor, settings) {
  const baseUrl = (settings.base_url || process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const galleryUrl = `${baseUrl}/gallery/${encodeURIComponent(visitor.unique_id)}`;
  const primary = sanitizeColor(settings.brand_primary, '#6366f1');
  const accent = sanitizeColor(settings.brand_accent, '#ec4899');
  const safeEventName = escapeHtml(settings.event_name || 'Event Activation');
  const safeSubtitle = escapeHtml(settings.event_subtitle || '');
  const safeName = escapeHtml(visitor.full_name);
  const safeUid = escapeHtml(visitor.unique_id);
  const safeGalleryUrl = escapeHtml(galleryUrl);

  const hasPhoto = Boolean(visitor.photo_path);
  const hasVideo = Boolean(visitor.video_path);

  const itemsHtml = [
    hasPhoto ? '<li>📸 <strong>صورتك الفوتوغرافية المطبوعة (Branded Photo)</strong></li>' : '',
    hasVideo ? '<li>🎬 <strong>فيديو الـ 10 ثواني الخاص بك (10-Second Video)</strong></li>' : ''
  ].filter(Boolean).join('');

  const itemsText = [
    hasPhoto ? '- صورتك الفوتوغرافية المطبوعة (Branded Photo)' : '',
    hasVideo ? '- فيديو الـ 10 ثواني الخاص بك (10-Second Video)' : ''
  ].filter(Boolean).join('\n');

  const text = [
    `${settings.event_name || 'Event Activation'}`,
    `أهلاً ${visitor.full_name}،`,
    '',
    'شكراً لمشاركتك معنا! ملفاتك جاهزة الآن للاستعراض والتحميل بجودتها الكاملة:',
    itemsText || '- ملفاتك من الفعالية',
    '',
    `رابط صفحتك الخاصة: ${galleryUrl}`,
    `رقمك التعريفي (Unique ID): ${visitor.unique_id}`
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeEventName}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px;background-color:#f1f5f9;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td dir="rtl" style="background-color:${primary};background:linear-gradient(135deg, ${primary}, ${accent});padding:30px 24px;text-align:center;color:#ffffff;">
              <h1 style="margin:0;font-size:24px;font-weight:700;color:#ffffff;">${safeEventName}</h1>
              ${safeSubtitle ? `<p style="margin:8px 0 0;font-size:14px;color:#f8fafc;">${safeSubtitle}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td dir="rtl" style="padding:30px 24px;text-align:right;line-height:1.75;background-color:#ffffff;color:#0f172a;">
              <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">أهلاً ${safeName} 👋</h2>
              <p style="margin:0 0 16px;color:#334155;font-size:15px;">
                شكراً لمشاركتك معنا في الفعالية! ملفاتك جاهزة الآن للاستعراض والتحميل بجودتها الكاملة عبر صفحتك الخاصة:
              </p>
              <ul style="margin:0 0 24px;padding-right:20px;color:#1e293b;font-size:15px;">
                ${itemsHtml || '<li>ملفاتك من الفعالية</li>'}
              </ul>
              <div style="text-align:center;margin:26px 0;">
                <a href="${safeGalleryUrl}" style="display:inline-block;background-color:${primary};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 28px;border-radius:10px;">
                  افتح صفحتك وحمّل الملفات / View &amp; Download
                </a>
              </div>
              <p style="margin:18px 0 0;font-size:13px;color:#64748b;text-align:center;word-break:break-all;">
                رقمك التعريفي (Unique ID): <strong dir="ltr">${safeUid}</strong><br />
                أو انسخ الرابط: <a href="${safeGalleryUrl}" dir="ltr" style="color:${primary};word-break:break-all;">${safeGalleryUrl}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td dir="rtl" style="background-color:#f8fafc;padding:16px 24px;text-align:center;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
              تم الإرسال تلقائياً بواسطة Event Activation Studio
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { html, text, galleryUrl };
}

function enqueueEmail(uniqueId, force = false) {
  const visitor = db.queryOne('SELECT unique_id, media_version FROM visitors WHERE unique_id = ?', [uniqueId]);
  if (!visitor) return false;

  const mediaVersion = visitor.media_version || 0;
  const existing = db.queryOne(
    "SELECT id FROM email_queue WHERE visitor_unique_id = ? AND status IN ('queued', 'processing')",
    [uniqueId]
  );

  if (existing) return false;

  if (!force) {
    // Prevent duplicate auto-send for the same media_version
    const alreadySentSameVersion = db.queryOne(
      "SELECT id FROM email_queue WHERE visitor_unique_id = ? AND media_version = ? AND status = 'completed'",
      [uniqueId, mediaVersion]
    );
    if (alreadySentSameVersion) return false;
  }

  db.transaction(() => {
    db.run(
      'INSERT INTO email_queue (visitor_unique_id, media_version, status) VALUES (?, ?, ?)',
      [uniqueId, mediaVersion, 'queued']
    );
    db.run(
      "UPDATE visitors SET email_status = 'queued', email_error = NULL WHERE unique_id = ?",
      [uniqueId]
    );
  });
  return true;
}

function maybeAutoEnqueue(uniqueId) {
  const settings = db.getSettings();
  const mode = settings.auto_email_mode || 'both';
  if (mode === 'manual') {
    return { queued: false, reason: 'الوضع مضبوط على الإرسال اليدوي من لوحة التحكم.' };
  }

  const visitor = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [uniqueId]);
  if (!visitor) return { queued: false, reason: 'الزائر غير موجود.' };

  if (mode === 'both') {
    if (visitor.photo_path && visitor.video_path) {
      const enqueued = enqueueEmail(uniqueId, false);
      return {
        queued: enqueued,
        reason: enqueued ? 'اكتملت الصورة والفيديو وتمت جدولة الإيميل تلقائياً.' : 'الإيميل مجدول أو مُرسل بالفعل لهذه النسخة.'
      };
    }
    return {
      queued: false,
      reason: visitor.photo_path
        ? 'بانتظار فيديو المحطة 2 لإرسال الإيميل تلقائياً.'
        : 'بانتظار صورة المحطة 1 لإرسال الإيميل تلقائياً.'
    };
  }

  if (mode === 'any' && (visitor.photo_path || visitor.video_path)) {
    const enqueued = enqueueEmail(uniqueId, false);
    return {
      queued: enqueued,
      reason: enqueued ? 'تمت جدولة إرسال الإيميل تلقائياً.' : 'الإيميل مجدول أو مُرسل بالفعل.'
    };
  }

  return { queued: false, reason: 'لا توجد ملفات مرتبطة بعد.' };
}

function isPermanentSmtpError(err) {
  const code = Number(err?.responseCode || 0);
  // 5xx SMTP codes (invalid recipient, auth rejected, policy rejected) shouldn't be retried blindly
  return code >= 500 && code < 600;
}

async function sendTestEmail(toEmail) {
  const state = await verifySmtpConnection();
  if (!state.verified) {
    throw new Error(state.message);
  }
  const settings = db.getSettings();
  const transporter = createTransporter();
  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: toEmail,
    subject: `[Test] ${settings.event_name || 'Event Activation Studio'} — اختبار SMTP`,
    text: 'هذه رسالة تجريبية للتأكد من أن إعدادات SMTP تعمل بنجاح في Event Activation Studio.',
    html: '<div dir="rtl" style="font-family:sans-serif;padding:20px;"><h2>✅ نجح اتصال البريد الإلكتروني!</h2><p>إعدادات SMTP في <strong>Event Activation Studio</strong> تعمل بشكل سليم وجاهزة للفعالية.</p></div>'
  });
  return { messageId: info.messageId, response: info.response };
}

async function processSingleJob(job) {
  // Atomically claim the job
  db.run("UPDATE email_queue SET status = 'processing' WHERE id = ?", [job.id]);

  const visitor = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [job.visitor_unique_id]);
  if (!visitor) {
    db.run(
      "UPDATE email_queue SET status = 'failed', last_error = 'Visitor not found', processed_at = datetime('now') WHERE id = ?",
      [job.id]
    );
    return;
  }

  const settings = db.getSettings();
  const { html, text } = buildEmailContent(visitor, settings);
  const subject = settings.email_subject || `${settings.event_name} - Your Photos & Video`;

  // Write local preview safely (isolated so disk error never crashes SMTP delivery)
  let previewFilename = visitor.email_preview_file || null;
  try {
    ensureOutboxDir();
    previewFilename = `email_${visitor.unique_id}_${Date.now()}.html`;
    fs.writeFileSync(path.join(OUTBOX_DIR, previewFilename), html, 'utf8');
  } catch (diskErr) {
    console.error('[EmailWorker] Preview write failed:', diskErr.message);
  }

  try {
    if (isSmtpConfigured()) {
      const transporter = createTransporter();
      const info = await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: visitor.email,
        subject,
        text,
        html
      });

      db.transaction(() => {
        db.run(
          "UPDATE visitors SET email_status = 'sent', email_sent_at = datetime('now'), email_error = NULL, email_message_id = ?, email_preview_file = ? WHERE unique_id = ?",
          [info.messageId || null, previewFilename, visitor.unique_id]
        );
        db.run(
          "UPDATE email_queue SET status = 'completed', attempts = attempts + 1, last_error = NULL, processed_at = datetime('now') WHERE id = ?",
          [job.id]
        );
      });
    } else {
      db.transaction(() => {
        db.run(
          "UPDATE visitors SET email_status = 'sent_local', email_sent_at = datetime('now'), email_error = NULL, email_preview_file = ? WHERE unique_id = ?",
          [previewFilename, visitor.unique_id]
        );
        db.run(
          "UPDATE email_queue SET status = 'completed', attempts = attempts + 1, last_error = NULL, processed_at = datetime('now') WHERE id = ?",
          [job.id]
        );
      });
    }
  } catch (err) {
    const attempts = (job.attempts || 0) + 1;
    const permanent = isPermanentSmtpError(err);
    const shouldFail = permanent || attempts >= 3;
    const backoffSeconds = attempts === 1 ? 10 : attempts === 2 ? 30 : 90;

    db.transaction(() => {
      if (shouldFail) {
        db.run(
          "UPDATE email_queue SET status = 'failed', attempts = ?, last_error = ?, processed_at = datetime('now') WHERE id = ?",
          [attempts, err.message, job.id]
        );
        db.run(
          "UPDATE visitors SET email_status = 'failed', email_error = ?, email_preview_file = ? WHERE unique_id = ?",
          [err.message, previewFilename, visitor.unique_id]
        );
      } else {
        db.run(
          `UPDATE email_queue SET status = 'queued', attempts = ?, last_error = ?, next_retry_at = datetime('now', '+${backoffSeconds} seconds') WHERE id = ?`,
          [attempts, err.message, job.id]
        );
        db.run(
          "UPDATE visitors SET email_status = 'queued', email_error = ?, email_preview_file = ? WHERE unique_id = ?",
          [`إعادة محاولة (${attempts}/3): ${err.message}`, previewFilename, visitor.unique_id]
        );
      }
    });
  }
}

async function processQueueTick() {
  if (isProcessing) return;
  isProcessing = true;
  try {
    const jobs = db.queryAll(
      `SELECT * FROM email_queue
       WHERE status = 'queued'
         AND (next_retry_at IS NULL OR next_retry_at <= datetime('now'))
       ORDER BY id ASC
       LIMIT 5`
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
  verifySmtpConnection,
  getSmtpState,
  sendTestEmail,
  OUTBOX_DIR
};
