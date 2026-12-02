require('dotenv').config();
const fs = require('fs');
const path = require('path');
const os = require('os');
const express = require('express');
const cors = require('cors');
const multer = require('multer');

const db = require('./src/db');
const qrService = require('./src/qrService');
const emailService = require('./src/emailService');
const folderWatcher = require('./src/folderWatcher');

const app = express();
const PORT = Number(process.env.PORT || 3000);

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const PHOTOS_DIR = path.join(UPLOADS_DIR, 'photos');
const VIDEOS_DIR = path.join(UPLOADS_DIR, 'videos');
const HOTFOLDER_DIR = path.resolve(process.env.HOTFOLDER_PATH || path.join(UPLOADS_DIR, 'hotfolder'));

[PHOTOS_DIR, VIDEOS_DIR, HOTFOLDER_DIR].forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/outbox', express.static(emailService.OUTBOX_DIR));

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_VIDEO_EXTS = new Set(['.webm', '.mp4', '.mov', '.m4v', '.ogg']);

function safeUnlink(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (_) {}
}

function findVisitorById(rawId) {
  const clean = String(rawId || '').trim().toUpperCase();
  if (!clean) return null;
  let visitor = db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [clean]);
  if (!visitor && /^\d+$/.test(clean)) {
    visitor = db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [`EV-${clean}`]);
  }
  return visitor;
}

const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, VIDEOS_DIR),
  filename: (req, file, cb) => {
    const uid = (req.body.unique_id || 'vid').replace(/[^a-zA-Z0-9_-]/g, '');
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_VIDEO_EXTS.has(rawExt) ? rawExt : '.webm';
    cb(null, `${uid}_${Date.now()}${ext}`);
  }
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 150 * 1024 * 1024 }, // 150 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isVideoMime = String(file.mimetype || '').startsWith('video/');
    if (isVideoMime || ALLOWED_VIDEO_EXTS.has(ext)) return cb(null, true);
    cb(new Error('صيغة الملف غير مدعومة. يرجى رفع ملف فيديو (MP4 / WebM / MOV).'));
  }
});

const photoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PHOTOS_DIR),
  filename: (req, file, cb) => {
    const uid = (req.body.unique_id || 'img').replace(/[^a-zA-Z0-9_-]/g, '');
    const rawExt = path.extname(file.originalname || '').toLowerCase();
    const ext = ALLOWED_IMAGE_EXTS.has(rawExt) ? rawExt : '.jpg';
    cb(null, `${uid}_${Date.now()}${ext}`);
  }
});

const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isImgMime = String(file.mimetype || '').startsWith('image/');
    if (isImgMime || ALLOWED_IMAGE_EXTS.has(ext)) return cb(null, true);
    cb(new Error('صيغة الصورة غير مدعومة. يرجى استخدام JPG أو PNG أو WebP.'));
  }
});

// Clean Page Routes
app.get('/register', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'register.html')));
app.get('/entrance-qr', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'entrance-qr.html')));
app.get('/station1', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'station1.html')));
app.get('/station2', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'station2.html')));
app.get('/gallery/:uniqueId', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'gallery.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(`http://${net.address}:${PORT}`);
      }
    }
  }
  return ips;
}

// ==================== HEALTH & SETTINGS ====================

app.get('/api/health', (_req, res) => {
  const visitorCount = db.queryOne('SELECT COUNT(*) AS c FROM visitors')?.c || 0;
  const queuePending = db.queryOne("SELECT COUNT(*) AS c FROM email_queue WHERE status IN ('queued', 'processing')")?.c || 0;
  res.json({
    status: 'ok',
    uptime_seconds: Math.round(process.uptime()),
    visitors: visitorCount,
    email_queue_pending: queuePending,
    smtp: emailService.getSmtpState(),
    hotfolder_files: folderWatcher.getRecentHotFolderPhotos().length
  });
});

app.get('/api/settings', (_req, res) => {
  const settings = db.getSettings();
  res.json({
    ...settings,
    smtp_configured: emailService.isSmtpConfigured(),
    smtp_state: emailService.getSmtpState(),
    lan_urls: getLanAddresses()
  });
});

app.put('/api/settings', (req, res) => {
  const updates = {};

  if (req.body.event_name !== undefined) {
    const val = String(req.body.event_name).trim().slice(0, 120);
    if (!val) return res.status(400).json({ error: 'اسم الفعالية مطلوب.' });
    updates.event_name = val;
  }
  if (req.body.event_subtitle !== undefined) {
    updates.event_subtitle = String(req.body.event_subtitle).trim().slice(0, 160);
  }
  if (req.body.email_subject !== undefined) {
    updates.email_subject = String(req.body.email_subject).trim().slice(0, 180);
  }
  if (req.body.brand_primary !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(req.body.brand_primary))) {
      return res.status(400).json({ error: 'صيغة اللون الأساسي غير صالحة.' });
    }
    updates.brand_primary = req.body.brand_primary;
  }
  if (req.body.brand_accent !== undefined) {
    if (!/^#[0-9a-fA-F]{6}$/.test(String(req.body.brand_accent))) {
      return res.status(400).json({ error: 'صيغة اللون الثانوي غير صالحة.' });
    }
    updates.brand_accent = req.body.brand_accent;
  }
  if (req.body.overlay_text_position !== undefined) {
    const pos = String(req.body.overlay_text_position);
    if (!['bottom', 'top'].includes(pos)) {
      return res.status(400).json({ error: 'موضع النص يجب أن يكون top أو bottom.' });
    }
    updates.overlay_text_position = pos;
  }
  if (req.body.auto_email_mode !== undefined) {
    const mode = String(req.body.auto_email_mode);
    if (!['both', 'any', 'manual'].includes(mode)) {
      return res.status(400).json({ error: 'وضع الإرسال غير صالح.' });
    }
    updates.auto_email_mode = mode;
  }
  if (req.body.base_url !== undefined) {
    const rawUrl = String(req.body.base_url).trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^/\s]+/i.test(rawUrl)) {
      return res.status(400).json({ error: 'الرابط الأساسي يجب أن يبدأ بـ http:// أو https://' });
    }
    updates.base_url = rawUrl;
  }

  const updated = db.updateSettings(updates);
  res.json({
    ...updated,
    smtp_configured: emailService.isSmtpConfigured(),
    smtp_state: emailService.getSmtpState(),
    lan_urls: getLanAddresses()
  });
});

app.post('/api/admin/verify-smtp', async (_req, res) => {
  const state = await emailService.verifySmtpConnection();
  res.json(state);
});

app.post('/api/admin/test-email', async (req, res) => {
  try {
    const to = String(req.body.to || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح للاختبار.' });
    }
    const result = await emailService.sendTestEmail(to);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/entrance-qr', async (_req, res) => {
  try {
    const settings = db.getSettings();
    const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');
    const registerUrl = `${baseUrl}/register`;
    const qrDataUrl = await qrService.generateQRDataURL(registerUrl, { width: 420 });
    res.json({
      register_url: registerUrl,
      is_localhost: /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(baseUrl),
      qr_data_url: qrDataUrl,
      event_name: settings.event_name,
      event_subtitle: settings.event_subtitle
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== VISITORS ====================

app.post('/api/visitors', async (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim().slice(0, 100);
    const email = String(req.body.email || '').trim().toLowerCase().slice(0, 120);
    const phone = String(req.body.phone || '').trim().slice(0, 40);
    const company = String(req.body.company || '').trim().slice(0, 100);

    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: 'الاسم، البريد الإلكتروني، ورقم الهاتف حقول مطلوبة.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'صيغة البريد الإلكتروني غير صحيحة.' });
    }

    let visitor = db.queryOne('SELECT * FROM visitors WHERE lower(email) = ?', [email]);
    let isExisting = false;

    if (visitor) {
      isExisting = true;
    } else {
      const uniqueId = db.generateUniqueId();
      db.run(
        'INSERT INTO visitors (unique_id, full_name, email, phone, company) VALUES (?, ?, ?, ?, ?)',
        [uniqueId, fullName, email, phone, company]
      );
      visitor = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [uniqueId]);
    }

    const qrDataUrl = await qrService.generateQRDataURL(visitor.unique_id, { width: 320 });
    const settings = db.getSettings();
    const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');

    res.status(isExisting ? 200 : 201).json({
      visitor,
      is_existing: isExisting,
      qr_data_url: qrDataUrl,
      gallery_url: `${baseUrl}/gallery/${encodeURIComponent(visitor.unique_id)}`
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/visitors', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const filter = String(req.query.filter || 'all').trim();

  const clauses = [];
  const params = [];

  if (q) {
    const pattern = `%${q}%`;
    clauses.push('(lower(unique_id) LIKE ? OR lower(full_name) LIKE ? OR lower(email) LIKE ? OR lower(phone) LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  if (filter === 'complete') {
    clauses.push('photo_path IS NOT NULL AND video_path IS NOT NULL');
  } else if (filter === 'pending_email') {
    clauses.push("(photo_path IS NOT NULL OR video_path IS NOT NULL) AND email_status IN ('pending', 'sent_local', 'failed')");
  } else if (filter === 'failed') {
    clauses.push("email_status = 'failed'");
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const visitors = db.queryAll(`SELECT * FROM visitors ${where} ORDER BY id DESC`, params);

  const all = db.queryAll('SELECT photo_path, video_path, email_status FROM visitors');
  const stats = {
    total: all.length,
    photos: all.filter((v) => v.photo_path).length,
    videos: all.filter((v) => v.video_path).length,
    both: all.filter((v) => v.photo_path && v.video_path).length,
    emails_sent_smtp: all.filter((v) => v.email_status === 'sent').length,
    emails_sent_local: all.filter((v) => v.email_status === 'sent_local').length,
    emails_queued: all.filter((v) => v.email_status === 'queued').length,
    emails_failed: all.filter((v) => v.email_status === 'failed').length
  };

  res.json({ visitors, stats });
});

app.get('/api/visitors/:uniqueId', async (req, res) => {
  try {
    const visitor = findVisitorById(decodeURIComponent(req.params.uniqueId));
    if (!visitor) {
      return res.status(404).json({ error: 'لم يتم العثور على زائر بهذا الرقم التعريفي.' });
    }

    const qrDataUrl = await qrService.generateQRDataURL(visitor.unique_id, { width: 280 });
    const settings = db.getSettings();
    const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');

    res.json({
      visitor,
      qr_data_url: qrDataUrl,
      gallery_url: `${baseUrl}/gallery/${encodeURIComponent(visitor.unique_id)}`,
      event: {
        event_name: settings.event_name,
        event_subtitle: settings.event_subtitle,
        brand_primary: settings.brand_primary,
        brand_accent: settings.brand_accent
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/visitors/:uniqueId', (req, res) => {
  const visitor = findVisitorById(decodeURIComponent(req.params.uniqueId));
  if (!visitor) return res.status(404).json({ error: 'الزائر غير موجود.' });

  // Clean up associated files on disk so storage stays tidy
  if (visitor.photo_path) safeUnlink(path.join(PHOTOS_DIR, path.basename(visitor.photo_path)));
  if (visitor.video_path) safeUnlink(path.join(VIDEOS_DIR, path.basename(visitor.video_path)));
  if (visitor.email_preview_file) safeUnlink(path.join(emailService.OUTBOX_DIR, path.basename(visitor.email_preview_file)));

  db.transaction(() => {
    db.run('DELETE FROM email_queue WHERE visitor_unique_id = ?', [visitor.unique_id]);
    db.run('DELETE FROM visitors WHERE unique_id = ?', [visitor.unique_id]);
  });

  res.json({ deleted: true });
});

// ==================== STATION 1 (PHOTO + DSLR HOTFOLDER) ====================

app.post('/api/station1/photo', uploadPhoto.single('photo'), (req, res) => {
  try {
    const visitor = findVisitorById(req.body.unique_id);
    if (!visitor) {
      if (req.file) safeUnlink(req.file.path);
      return res.status(404).json({ error: 'الزائر غير موجود.' });
    }

    let photoUrl = null;
    if (req.file) {
      photoUrl = `/uploads/photos/${req.file.filename}`;
    } else if (req.body.photo_data_url) {
      const match = String(req.body.photo_data_url).match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/);
      if (!match) {
        return res.status(400).json({ error: 'صيغة الصورة غير صالحة.' });
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const filename = `${visitor.unique_id}_${Date.now()}.${ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, filename), Buffer.from(match[2], 'base64'));
      photoUrl = `/uploads/photos/${filename}`;
    } else {
      return res.status(400).json({ error: 'لم يتم إرسال أي صورة.' });
    }

    const oldPhoto = visitor.photo_path;
    db.run(
      "UPDATE visitors SET photo_path = ?, photo_taken_at = datetime('now'), media_version = COALESCE(media_version, 0) + 1 WHERE unique_id = ?",
      [photoUrl, visitor.unique_id]
    );
    if (oldPhoto && oldPhoto !== photoUrl) {
      safeUnlink(path.join(PHOTOS_DIR, path.basename(oldPhoto)));
    }

    const autoResult = emailService.maybeAutoEnqueue(visitor.unique_id);
    const updated = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [visitor.unique_id]);

    res.json({
      success: true,
      visitor: updated,
      auto_email_queued: autoResult.queued,
      auto_email_reason: autoResult.reason
    });
  } catch (err) {
    if (req.file) safeUnlink(req.file.path);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/station1/hotfolder/latest', (_req, res) => {
  res.json({
    latest: folderWatcher.getLatestHotFolderPhoto(),
    recent: folderWatcher.getRecentHotFolderPhotos()
  });
});

app.get('/api/station1/hotfolder/file/:filename', (req, res) => {
  const fullPath = folderWatcher.resolveHotFolderFile(req.params.filename);
  if (!fullPath) return res.status(404).json({ error: 'الصورة غير موجودة في مجلد الكاميرا.' });
  res.sendFile(fullPath);
});

// ==================== STATION 2 (10-SECOND VIDEO) ====================

app.post('/api/station2/video', uploadVideo.single('video'), (req, res) => {
  try {
    const visitor = findVisitorById(req.body.unique_id);
    if (!visitor) {
      if (req.file) safeUnlink(req.file.path);
      return res.status(404).json({ error: 'الزائر غير موجود.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم رفع ملف الفيديو.' });
    }

    const oldVideo = visitor.video_path;
    const videoUrl = `/uploads/videos/${req.file.filename}`;
    db.run(
      "UPDATE visitors SET video_path = ?, video_taken_at = datetime('now'), media_version = COALESCE(media_version, 0) + 1 WHERE unique_id = ?",
      [videoUrl, visitor.unique_id]
    );
    if (oldVideo && oldVideo !== videoUrl) {
      safeUnlink(path.join(VIDEOS_DIR, path.basename(oldVideo)));
    }

    const autoResult = emailService.maybeAutoEnqueue(visitor.unique_id);
    const updated = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [visitor.unique_id]);

    res.json({
      success: true,
      visitor: updated,
      auto_email_queued: autoResult.queued,
      auto_email_reason: autoResult.reason
    });
  } catch (err) {
    if (req.file) safeUnlink(req.file.path);
    res.status(500).json({ error: err.message });
  }
});

// ==================== EMAIL TRIGGERS & CSV ====================

app.post('/api/visitors/:uniqueId/send-email', (req, res) => {
  const visitor = findVisitorById(decodeURIComponent(req.params.uniqueId));
  if (!visitor) return res.status(404).json({ error: 'الزائر غير موجود.' });
  if (!visitor.photo_path && !visitor.video_path) {
    return res.status(400).json({ error: 'لا توجد صورة أو فيديو مرتبط بهذا الزائر بعد.' });
  }
  emailService.enqueueEmail(visitor.unique_id, true);
  res.json({ queued: true, unique_id: visitor.unique_id });
});

app.post('/api/admin/send-all-ready', (req, res) => {
  const settings = db.getSettings();
  const includePartial = Boolean(req.body?.include_partial);
  const includeLocal = Boolean(req.body?.include_local);

  const mediaClause =
    settings.auto_email_mode === 'both' && !includePartial
      ? '(photo_path IS NOT NULL AND video_path IS NOT NULL)'
      : '(photo_path IS NOT NULL OR video_path IS NOT NULL)';

  const statuses = includeLocal
    ? "('pending', 'failed', 'sent_local')"
    : "('pending', 'failed')";

  const ready = db.queryAll(
    `SELECT unique_id FROM visitors WHERE ${mediaClause} AND email_status IN ${statuses}`
  );

  let queuedCount = 0;
  for (const row of ready) {
    if (emailService.enqueueEmail(row.unique_id, true)) queuedCount++;
  }
  res.json({ queued_count: queuedCount });
});

app.get('/api/admin/export-csv', (_req, res) => {
  const visitors = db.queryAll('SELECT * FROM visitors ORDER BY id DESC');
  const settings = db.getSettings();
  const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');

  const escapeCsv = (val) => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };

  const headers = [
    'Unique ID', 'Full Name', 'Email', 'Phone', 'Company',
    'Photo URL', 'Video URL', 'Gallery URL', 'Email Status', 'Registered At'
  ];

  const lines = [headers.map(escapeCsv).join(',')];
  for (const v of visitors) {
    lines.push([
      v.unique_id,
      v.full_name,
      v.email,
      v.phone,
      v.company,
      v.photo_path ? `${baseUrl}${v.photo_path}` : '',
      v.video_path ? `${baseUrl}${v.video_path}` : '',
      `${baseUrl}/gallery/${encodeURIComponent(v.unique_id)}`,
      v.email_status,
      v.created_at
    ].map(escapeCsv).join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="event-visitors.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

// Global Error Handler (handles Multer size/type errors cleanly as JSON)
app.use((err, _req, res, _next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'حجم الملف أكبر من الحد المسموح به (25MB للصورة / 150MB للفيديو).' });
  }
  if (err) {
    return res.status(400).json({ error: err.message || 'حدث خطأ في الطلب.' });
  }
  res.status(500).json({ error: 'خطأ داخلي في الخادم.' });
});

async function bootstrap() {
  await db.initDB();
  emailService.startEmailWorker(3000);
  const watchedPath = folderWatcher.startHotFolderWatcher(HOTFOLDER_DIR);

  // Run initial non-blocking SMTP check if configured
  if (emailService.isSmtpConfigured()) {
    emailService.verifySmtpConnection().then((state) => {
      console.log(`  SMTP Check:    ${state.verified ? 'VERIFIED OK' : state.message}`);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    const lan = getLanAddresses();
    console.log('\n=======================================================');
    console.log('  Event Activation Studio v1.1 — Running!');
    console.log('=======================================================');
    console.log(`  Local URL:     http://localhost:${PORT}`);
    if (lan.length > 0) {
      console.log(`  LAN URL(s):    ${lan.join(', ')}`);
    }
    console.log(`  DSLR Folder:   ${watchedPath}`);
    console.log(`  Email Mode:    ${emailService.isSmtpConfigured() ? 'Live SMTP (verifying...)' : 'Local Outbox Preview'}`);
    console.log('=======================================================\n');
  });

  const gracefulShutdown = () => {
    console.log('\nSaving database and shutting down...');
    db.flushSync();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500);
  };
  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
