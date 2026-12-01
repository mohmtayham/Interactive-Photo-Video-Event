let currentVisitor = null;
let eventSettings = {};
let sourceImage = null;
let mediaStream = null;
let latestHotFolder = null;

const lookupInput = document.getElementById('lookup-input');
const lookupBtn = document.getElementById('lookup-btn');
const scanQrBtn = document.getElementById('scan-qr-btn');
const startCamBtn = document.getElementById('start-cam-btn');
const captureBtn = document.getElementById('capture-btn');
const fileInput = document.getElementById('photo-file-input');
const webcamVideo = document.getElementById('webcam-video');
const camPlaceholder = document.getElementById('cam-placeholder');
const countdownEl = document.getElementById('s1-countdown');
const canvas = document.getElementById('overlay-canvas');
const ctx = canvas.getContext('2d');
const ratioSelect = document.getElementById('ratio-select');
const saveBtn = document.getElementById('save-photo-btn');
const printBtn = document.getElementById('print-photo-btn');
const resultMsg = document.getElementById('s1-result-msg');
const hotfolderStatus = document.getElementById('hotfolder-status');
const useHotfolderBtn = document.getElementById('use-hotfolder-btn');

const qrHelper = new QRScannerHelper('qr-reader-s1', (code) => {
  lookupInput.value = code;
  lookupVisitor(code);
});

apiFetch('/api/settings').then((s) => {
  eventSettings = s;
  renderOverlay();
}).catch(() => {});

async function lookupVisitor(code) {
  const clean = (code || lookupInput.value).trim();
  if (!clean) return showToast('أدخل الرقم الفريد أو امسح رمز الـ QR أولاً.', true);
  try {
    const data = await apiFetch(`/api/visitors/${encodeURIComponent(clean)}`);
    currentVisitor = data.visitor;
    document.getElementById('v-name').textContent = currentVisitor.full_name;
    document.getElementById('v-meta').textContent = `${currentVisitor.email} • ${currentVisitor.phone}`;
    document.getElementById('v-code').textContent = currentVisitor.unique_id;
    document.getElementById('visitor-banner').classList.remove('hidden');
    showToast(`تم التعرف على الزائر: ${currentVisitor.full_name}`);
    renderOverlay();
    updateActionButtons();
  } catch (err) {
    showToast(err.message, true);
  }
}

lookupBtn.addEventListener('click', () => lookupVisitor());
lookupInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lookupVisitor();
});
scanQrBtn.addEventListener('click', () => qrHelper.toggle());

// Camera Handling
startCamBtn.addEventListener('click', async () => {
  try {
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
    }
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
      audio: false
    });
    webcamVideo.srcObject = mediaStream;
    webcamVideo.classList.remove('hidden');
    camPlaceholder.classList.add('hidden');
    captureBtn.disabled = false;
    showToast('تم تشغيل الكاميرا بنجاح.');
  } catch (err) {
    showToast('تعذر فتح الكاميرا: ' + err.message, true);
  }
});

captureBtn.addEventListener('click', async () => {
  if (!mediaStream) return;
  captureBtn.disabled = true;
  countdownEl.classList.remove('hidden');
  for (let i = 3; i >= 1; i--) {
    countdownEl.textContent = String(i);
    await new Promise((r) => setTimeout(r, 850));
  }
  countdownEl.classList.add('hidden');

  // Capture frame into offscreen image
  const temp = document.createElement('canvas');
  temp.width = webcamVideo.videoWidth || 1280;
  temp.height = webcamVideo.videoHeight || 720;
  temp.getContext('2d').drawImage(webcamVideo, 0, 0, temp.width, temp.height);

  const img = new Image();
  img.onload = () => {
    sourceImage = img;
    renderOverlay();
    updateActionButtons();
    captureBtn.disabled = false;
    showToast('تم التقاط الصورة ودمج الإطار تلقائياً!');
  };
  img.src = temp.toDataURL('image/jpeg', 0.95);
});

// File upload from camera/PC
fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      sourceImage = img;
      renderOverlay();
      updateActionButtons();
      showToast('تم تحميل الصورة ودمج الإطار!');
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// DSLR Hot-Folder Polling (every 3 seconds)
async function pollHotFolder() {
  try {
    const { latest } = await apiFetch('/api/station1/hotfolder/latest');
    if (latest && (!latestHotFolder || latest.timestamp !== latestHotFolder.timestamp)) {
      latestHotFolder = latest;
      hotfolderStatus.textContent = `آخر صورة DSLR: ${latest.filename}`;
      useHotfolderBtn.classList.remove('hidden');
    }
  } catch (_) {}
}
setInterval(pollHotFolder, 3000);
pollHotFolder();

useHotfolderBtn.addEventListener('click', () => {
  if (!latestHotFolder) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    sourceImage = img;
    renderOverlay();
    updateActionButtons();
    showToast('تم سحب آخر صورة من مجلد الكاميرا DSLR!');
  };
  img.src = `${latestHotFolder.url}?t=${Date.now()}`;
});

ratioSelect.addEventListener('change', () => {
  if (ratioSelect.value === 'landscape') {
    canvas.width = 1800;
    canvas.height = 1200;
  } else {
    canvas.width = 1200;
    canvas.height = 1800;
  }
  renderOverlay();
});

// Branded Event Frame + Visitor Name Compositor
function renderOverlay() {
  const w = canvas.width;
  const h = canvas.height;
  const primary = eventSettings.brand_primary || '#6366f1';
  const accent = eventSettings.brand_accent || '#ec4899';

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  const footerH = Math.round(h * 0.16);
  const photoAreaH = h - footerH;

  if (sourceImage) {
    // Center-crop (object-fit: cover) into photoArea
    const imgRatio = sourceImage.width / sourceImage.height;
    const areaRatio = w / photoAreaH;
    let sx = 0, sy = 0, sw = sourceImage.width, sh = sourceImage.height;

    if (imgRatio > areaRatio) {
      sw = sourceImage.height * areaRatio;
      sx = (sourceImage.width - sw) / 2;
    } else {
      sh = sourceImage.width / areaRatio;
      sy = (sourceImage.height - sh) / 2;
    }
    ctx.drawImage(sourceImage, sx, sy, sw, sh, 0, 0, w, photoAreaH);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, photoAreaH);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText('معاينة الصورة مع الإطار ستظهر هنا', w / 2, photoAreaH / 2);
  }

  // Subtle top brand bar
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, primary);
  grad.addColorStop(1, accent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 18);

  // Outer sleek frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 34, w - 48, photoAreaH - 58);

  // Branded Footer Strip
  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, photoAreaH, w, footerH);

  ctx.fillStyle = grad;
  ctx.fillRect(0, photoAreaH, w, 8);

  const padX = 56;
  const centerY = photoAreaH + footerH / 2;

  // Visitor Name (Right-aligned for Arabic/RTL elegance)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(footerH * 0.28)}px sans-serif`;
  const displayName = currentVisitor ? currentVisitor.full_name : 'اسم الزائر';
  ctx.fillText(displayName, w - padX, centerY - 6);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${Math.round(footerH * 0.16)}px monospace`;
  const displayId = currentVisitor ? currentVisitor.unique_id : 'EV-00000';
  ctx.fillText(displayId, w - padX, centerY + Math.round(footerH * 0.24));

  // Event Name (Left-aligned)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `bold ${Math.round(footerH * 0.22)}px sans-serif`;
  ctx.fillText(eventSettings.event_name || 'Event Activation', padX, centerY - 6);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = `500 ${Math.round(footerH * 0.14)}px sans-serif`;
  ctx.fillText(eventSettings.event_subtitle || '', padX, centerY + Math.round(footerH * 0.24));
}

function updateActionButtons() {
  const ready = Boolean(currentVisitor && sourceImage);
  saveBtn.disabled = !ready;
  printBtn.disabled = !sourceImage;
}

saveBtn.addEventListener('click', async () => {
  if (!currentVisitor || !sourceImage) return;
  saveBtn.disabled = true;
  saveBtn.textContent = 'جاري الحفظ والربط...';

  try {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const res = await apiFetch('/api/station1/photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unique_id: currentVisitor.unique_id,
        photo_data_url: dataUrl
      })
    });

    const emailNote = res.auto_email_queued
      ? ' وتمت جدولة إرسال الإيميل تلقائياً!'
      : ' (سيُرسل الإيميل تلقائياً عند إتمام المحطة 2 أو من لوحة التحكم).';
    resultMsg.textContent = `✓ تم ربط الصورة بنجاح بالزائر ${currentVisitor.full_name} (${currentVisitor.unique_id})${emailNote}`;
    showToast('تم حفظ الصورة وربطها بالزائر بنجاح!');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = '💾 حفظ وربط الصورة بالزائر';
  }
});

printBtn.addEventListener('click', () => {
  if (!sourceImage) return;
  document.getElementById('print-photo-img').src = canvas.toDataURL('image/jpeg', 0.95);
  setTimeout(() => window.print(), 150);
});

renderOverlay();
