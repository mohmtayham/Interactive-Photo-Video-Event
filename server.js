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

// Multer storage for video & photo uploads
const videoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, VIDEOS_DIR),
  filename: (req, file, cb) => {
    const uid = (req.body.unique_id || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = path.extname(file.originalname) || '.webm';
    cb(null, `${uid}_${Date.now()}${ext}`);
  }
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 150 * 1024 * 1024 } // 150 MB
});

const photoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PHOTOS_DIR),
  filename: (req, file, cb) => {
    const uid = (req.body.unique_id || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '');
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${uid}_${Date.now()}${ext}`);
  }
});

const uploadPhoto = multer({
  storage: photoStorage,
  limits: { fileSize: 25 * 1024 * 1024 }
});

// Clean Page Routes
app.get('/register', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'register.html')));
app.get('/entrance-qr', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'entrance-qr.html')));
app.get('/station1', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'station1.html')));
app.get('/station2', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'station2.html')));
app.get('/gallery/:uniqueId', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'gallery.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

// Helper: detect LAN IPv4 for operator convenience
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

// ==================== API ROUTES ====================

app.get('/api/settings', (_req, res) => {
  const settings = db.getSettings();
  res.json({
    ...settings,
    smtp_configured: emailService.isSmtpConfigured(),
    lan_urls: getLanAddresses()
  });
});

app.put('/api/settings', (req, res) => {
  const allowed = [
    'event_name',
    'event_subtitle',
    'brand_primary',
    'brand_accent',
    'overlay_text_position',
    'auto_email_mode',
    'base_url',
    'email_subject'
  ];
  const updates = {};
  for (const key of allowed) {
    if (req.body[key] !== undefined) updates[key] = req.body[key];
  }
  const updated = db.updateSettings(updates);
  res.json({
    ...updated,
    smtp_configured: emailService.isSmtpConfigured(),
    lan_urls: getLanAddresses()
  });
});

app.get('/api/entrance-qr', async (_req, res) => {
  try {
    const settings = db.getSettings();
    const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');
    const registerUrl = `${baseUrl}/register`;
    const qrDataUrl = await qrService.generateQRDataURL(registerUrl, { width: 420 });
    res.json({
      register_url: registerUrl,
      qr_data_url: qrDataUrl,
      event_name: settings.event_name,
      event_subtitle: settings.event_subtitle
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register a new visitor
app.post('/api/visitors', async (req, res) => {
  try {
    const fullName = String(req.body.full_name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const company = String(req.body.company || '').trim();

    if (!fullName || !email || !phone) {
      return res.status(400).json({ error: 'الاسم، البريد الإلكتروني، ورقم الهاتف حقول مطلوبة.' });
    }

    // Check if email already registered -> return existing pass so they don't get duplicates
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

// List visitors + stats
app.get('/api/visitors', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let visitors;
  if (q) {
    const pattern = `%${q}%`;
    visitors = db.queryAll(
      `SELECT * FROM visitors
       WHERE lower(unique_id) LIKE ? OR lower(full_name) LIKE ? OR lower(email) LIKE ? OR lower(phone) LIKE ?
       ORDER BY id DESC`,
      [pattern, pattern, pattern, pattern]
    );
  } else {
    visitors = db.queryAll('SELECT * FROM visitors ORDER BY id DESC');
  }

  const all = db.queryAll('SELECT photo_path, video_path, email_status FROM visitors');
  const stats = {
    total: all.length,
    photos: all.filter((v) => v.photo_path).length,
    videos: all.filter((v) => v.video_path).length,
    both: all.filter((v) => v.photo_path && v.video_path).length,
    emails_sent: all.filter((v) => v.email_status === 'sent' || v.email_status === 'sent_local').length,
    emails_queued: all.filter((v) => v.email_status === 'queued').length
  };

  res.json({ visitors, stats });
});

// Lookup single visitor by Unique ID
app.get('/api/visitors/:uniqueId', async (req, res) => {
  try {
    const rawId = decodeURIComponent(req.params.uniqueId).trim().toUpperCase();
    // Allow lookup by full "EV-12345" or just digits "12345"
    let visitor = db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [rawId]);
    if (!visitor && /^\d+$/.test(rawId)) {
      visitor = db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [`EV-${rawId}`]);
    }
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

// Delete visitor
app.delete('/api/visitors/:uniqueId', (req, res) => {
  const uniqueId = decodeURIComponent(req.params.uniqueId).trim().toUpperCase();
  db.run('DELETE FROM visitors WHERE upper(unique_id) = ?', [uniqueId]);
  res.json({ deleted: true });
});

// Station 1: Save composited photo (supports base64 JSON or multipart file)
app.post('/api/station1/photo', uploadPhoto.single('photo'), (req, res) => {
  try {
    const rawId = String(req.body.unique_id || '').trim().toUpperCase();
    const visitor =
      db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [rawId]) ||
      (/^\d+$/.test(rawId) ? db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [`EV-${rawId}`]) : null);

    if (!visitor) {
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

    db.run(
      "UPDATE visitors SET photo_path = ?, photo_taken_at = datetime('now') WHERE unique_id = ?",
      [photoUrl, visitor.unique_id]
    );

    const autoQueued = emailService.maybeAutoEnqueue(visitor.unique_id);
    const updated = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [visitor.unique_id]);

    res.json({
      success: true,
      visitor: updated,
      auto_email_queued: autoQueued
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Station 1: Latest DSLR Hot-Folder photo
app.get('/api/station1/hotfolder/latest', (_req, res) => {
  res.json({ latest: folderWatcher.getLatestHotFolderPhoto() });
});

// Station 2: Save 10-second video
app.post('/api/station2/video', uploadVideo.single('video'), (req, res) => {
  try {
    const rawId = String(req.body.unique_id || '').trim().toUpperCase();
    const visitor =
      db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [rawId]) ||
      (/^\d+$/.test(rawId) ? db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [`EV-${rawId}`]) : null);

    if (!visitor) {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'الزائر غير موجود.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم رفع ملف الفيديو.' });
    }

    const videoUrl = `/uploads/videos/${req.file.filename}`;
    db.run(
      "UPDATE visitors SET video_path = ?, video_taken_at = datetime('now') WHERE unique_id = ?",
      [videoUrl, visitor.unique_id]
    );

    const autoQueued = emailService.maybeAutoEnqueue(visitor.unique_id);
    const updated = db.queryOne('SELECT * FROM visitors WHERE unique_id = ?', [visitor.unique_id]);

    res.json({
      success: true,
      visitor: updated,
      auto_email_queued: autoQueued
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manually trigger / resend email for one visitor
app.post('/api/visitors/:uniqueId/send-email', (req, res) => {
  const uniqueId = decodeURIComponent(req.params.uniqueId).trim().toUpperCase();
  const visitor = db.queryOne('SELECT * FROM visitors WHERE upper(unique_id) = ?', [uniqueId]);
  if (!visitor) return res.status(404).json({ error: 'الزائر غير موجود.' });
  if (!visitor.photo_path && !visitor.video_path) {
    return res.status(400).json({ error: 'لا توجد صورة أو فيديو مرتبط بهذا الزائر بعد.' });
  }
  emailService.enqueueEmail(visitor.unique_id);
  res.json({ queued: true, unique_id: visitor.unique_id });
});

// Batch send emails for all ready visitors who haven't been emailed yet
app.post('/api/admin/send-all-ready', (_req, res) => {
  const ready = db.queryAll(
    `SELECT unique_id FROM visitors
     WHERE (photo_path IS NOT NULL OR video_path IS NOT NULL)
       AND email_status IN ('pending', 'failed')`
  );
  for (const row of ready) {
    emailService.enqueueEmail(row.unique_id);
  }
  res.json({ queued_count: ready.length });
});

// Export all visitors as UTF-8 CSV (with BOM for Excel Arabic support)
app.get('/api/admin/export-csv', (_req, res) => {
  const visitors = db.queryAll('SELECT * FROM visitors ORDER BY id DESC');
  const settings = db.getSettings();
  const baseUrl = (settings.base_url || `http://localhost:${PORT}`).replace(/\/$/, '');

  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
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

// Start Server
async function bootstrap() {
  await db.initDB();
  emailService.startEmailWorker(3000);
  const watchedPath = folderWatcher.startHotFolderWatcher(HOTFOLDER_DIR);

  app.listen(PORT, '0.0.0.0', () => {
    const lan = getLanAddresses();
    console.log('\n=======================================================');
    console.log('  Event Activation Studio — Running!');
    console.log('=======================================================');
    console.log(`  Local URL:     http://localhost:${PORT}`);
    if (lan.length > 0) {
      console.log(`  LAN URL(s):    ${lan.join(', ')}`);
    }
    console.log(`  DSLR Folder:   ${watchedPath}`);
    console.log(`  Email Mode:    ${emailService.isSmtpConfigured() ? 'Live SMTP' : 'Local Outbox Preview (set SMTP_* in .env for live email)'}`);
    console.log('=======================================================\n');
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
