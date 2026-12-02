let currentVisitor = null;
let eventSettings = {};
let sourceImage = null;
let mediaStream = null;
let recentHotFolder = [];
let activeUpload = null;
let isUploading = false;

const lookupInput = document.getElementById('lookup-input');
const lookupBtn = document.getElementById('lookup-btn');
const scanQrBtn = document.getElementById('scan-qr-btn');
const startCamBtn = document.getElementById('start-cam-btn');
const stopCamBtn = document.getElementById('stop-cam-btn');
const captureBtn = document.getElementById('capture-btn');
const fileInput = document.getElementById('photo-file-input');
const webcamVideo = document.getElementById('webcam-video');
const camPlaceholder = document.getElementById('cam-placeholder');
const countdownEl = document.getElementById('s1-countdown');
const canvas = document.getElementById('overlay-canvas');
const ctx = canvas.getContext('2d');
const ratioSelect = document.getElementById('ratio-select');
const saveBtn = document.getElementById('save-photo-btn');
const cancelUploadBtn = document.getElementById('cancel-photo-upload-btn');
const printBtn = document.getElementById('print-photo-btn');
const resultMsg = document.getElementById('s1-result-msg');
const uploadProgressWrap = document.getElementById('s1-upload-progress');
const uploadPctEl = document.getElementById('s1-upload-pct');
const uploadFillEl = document.getElementById('s1-upload-fill');
const hotfolderStatus = document.getElementById('hotfolder-status');
const useHotfolderBtn = document.getElementById('use-hotfolder-btn');
const hotfolderGrid = document.getElementById('hotfolder-grid');

const qrHelper = new QRScannerHelper('qr-reader-s1', (code) => {
  lookupInput.value = code;
  lookupVisitor(code);
});

apiFetch('/api/settings').then((s) => {
  eventSettings = s;
  renderOverlay();
}).catch(() => {});

if (window.onLangChange) {
  window.onLangChange(() => {
    renderOverlay();
    renderHotFolderStrip(recentHotFolder);
  });
}

function resetVisitorSession(clearImage = true) {
  if (clearImage) {
    sourceImage = null;
    fileInput.value = '';
  }
  resultMsg.textContent = '';
  renderOverlay();
  updateActionButtons();
}

async function lookupVisitor(code) {
  if (isUploading) return showToast(t('toast_wait_upload'), true);
  const clean = (code || lookupInput.value).trim();
  if (!clean) return showToast(t('toast_enter_uid'), true);

  const previousId = currentVisitor?.unique_id || null;
  try {
    const data = await apiFetch(`/api/visitors/${encodeURIComponent(clean)}`);
    currentVisitor = data.visitor;
    document.getElementById('v-name').textContent = currentVisitor.full_name;
    document.getElementById('v-meta').textContent = `${currentVisitor.email} • ${currentVisitor.phone}`;
    document.getElementById('v-code').textContent = currentVisitor.unique_id;
    document.getElementById('visitor-banner').classList.remove('hidden');

    const isDifferentVisitor = previousId && previousId !== currentVisitor.unique_id;
    resetVisitorSession(isDifferentVisitor);
    showToast(t('toast_found_visitor', { name: currentVisitor.full_name }));
  } catch (err) {
    currentVisitor = null;
    document.getElementById('visitor-banner').classList.add('hidden');
    resetVisitorSession(true);
    showToast(err.message, true);
  }
}

lookupBtn.addEventListener('click', () => lookupVisitor());
lookupInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lookupVisitor();
});
scanQrBtn.addEventListener('click', () => qrHelper.toggle());

function stopCamera() {
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  webcamVideo.srcObject = null;
  webcamVideo.classList.add('hidden');
  camPlaceholder.classList.remove('hidden');
  stopCamBtn.classList.add('hidden');
  captureBtn.disabled = true;
}

startCamBtn.addEventListener('click', async () => {
  try {
    stopCamera();
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: 'user' },
      audio: false
    });
    webcamVideo.srcObject = mediaStream;
    webcamVideo.classList.remove('hidden');
    camPlaceholder.classList.add('hidden');
    stopCamBtn.classList.remove('hidden');
    captureBtn.disabled = false;
    showToast(t('s1_toast_cam_ok'));
  } catch (err) {
    showToast(err.message, true);
  }
});

stopCamBtn.addEventListener('click', () => {
  stopCamera();
  showToast(t('s1_toast_cam_stopped'));
});

window.addEventListener('beforeunload', stopCamera);

captureBtn.addEventListener('click', async () => {
  if (!mediaStream) return;
  captureBtn.disabled = true;
  countdownEl.classList.remove('hidden');
  for (let i = 3; i >= 1; i--) {
    countdownEl.textContent = String(i);
    await new Promise((r) => setTimeout(r, 850));
  }
  countdownEl.classList.add('hidden');

  if (!mediaStream) return;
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
    showToast(t('s1_toast_captured'));
  };
  img.onerror = () => {
    captureBtn.disabled = false;
  };
  img.src = temp.toDataURL('image/jpeg', 0.95);
});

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
      showToast(t('s1_toast_loaded'));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

function loadHotFolderImage(item) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    sourceImage = img;
    renderOverlay();
    updateActionButtons();
    showToast(t('s1_toast_dslr_loaded', { file: item.filename }));
  };
  img.onerror = () => showToast(item.filename, true);
  img.src = `${item.url}?t=${item.timestamp}`;
}

function renderHotFolderStrip(list) {
  if (!list || list.length === 0) {
    hotfolderStatus.textContent = t('s1_hotfolder_waiting');
    useHotfolderBtn.classList.add('hidden');
    hotfolderGrid.classList.add('hidden');
    hotfolderGrid.innerHTML = '';
    return;
  }

  hotfolderStatus.textContent = t('s1_hotfolder_ready', { count: list.length, file: list[0].filename });
  useHotfolderBtn.classList.remove('hidden');
  hotfolderGrid.classList.remove('hidden');
  hotfolderGrid.innerHTML = '';

  list.forEach((item) => {
    const thumb = document.createElement('img');
    thumb.className = 'hotfolder-thumb';
    thumb.src = `${item.url}?t=${item.timestamp}`;
    thumb.alt = item.filename;
    thumb.title = item.filename;
    thumb.addEventListener('click', () => loadHotFolderImage(item));
    hotfolderGrid.appendChild(thumb);
  });
}

async function pollHotFolder() {
  try {
    const { recent } = await apiFetch('/api/station1/hotfolder/latest');
    const prevKey = recentHotFolder.map((x) => `${x.filename}:${x.timestamp}`).join('|');
    const nextKey = (recent || []).map((x) => `${x.filename}:${x.timestamp}`).join('|');
    if (prevKey !== nextKey) {
      recentHotFolder = recent || [];
      renderHotFolderStrip(recentHotFolder);
    }
  } catch (_) {}
}
setInterval(pollHotFolder, 3000);
pollHotFolder();

useHotfolderBtn.addEventListener('click', () => {
  if (recentHotFolder.length > 0) loadHotFolderImage(recentHotFolder[0]);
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

function renderOverlay() {
  const w = canvas.width;
  const h = canvas.height;
  const primary = eventSettings.brand_primary || '#6366f1';
  const accent = eventSettings.brand_accent || '#ec4899';
  const isTopBar = eventSettings.overlay_text_position === 'top';

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  const barH = Math.round(h * 0.16);
  const photoAreaH = h - barH;
  const photoY = isTopBar ? barH : 0;
  const barY = isTopBar ? 0 : photoAreaH;

  if (sourceImage) {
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
    ctx.drawImage(sourceImage, sx, sy, sw, sh, 0, photoY, w, photoAreaH);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, photoY, w, photoAreaH);
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    drawFittedText(ctx, t('s1_canvas_placeholder'), w / 2, photoY + photoAreaH / 2, w - 120, 38, 'bold');
  }

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, primary);
  grad.addColorStop(1, accent);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 10;
  ctx.strokeRect(24, photoY + 24, w - 48, photoAreaH - 48);

  ctx.fillStyle = '#0b1120';
  ctx.fillRect(0, barY, w, barH);

  ctx.fillStyle = grad;
  ctx.fillRect(0, isTopBar ? barH - 8 : barY, w, 8);
  ctx.fillRect(0, isTopBar ? 0 : h - 10, w, 10);

  const padX = 52;
  const colGap = 40;
  const halfMaxW = Math.floor((w - padX * 2 - colGap) / 2);
  const centerY = barY + barH / 2;

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  const displayName = currentVisitor ? currentVisitor.full_name : t('s1_guest_placeholder');
  drawFittedText(ctx, displayName, w - padX, centerY - 6, halfMaxW, Math.round(barH * 0.27), 'bold');

  ctx.fillStyle = '#94a3b8';
  const displayId = currentVisitor ? currentVisitor.unique_id : 'EV-00000';
  drawFittedText(ctx, displayId, w - padX, centerY + Math.round(barH * 0.24), halfMaxW, Math.round(barH * 0.16), '600', 'monospace');

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  drawFittedText(ctx, eventSettings.event_name || 'Event Activation', padX, centerY - 6, halfMaxW, Math.round(barH * 0.22), 'bold');

  ctx.fillStyle = '#a5b4fc';
  drawFittedText(ctx, eventSettings.event_subtitle || '', padX, centerY + Math.round(barH * 0.24), halfMaxW, Math.round(barH * 0.14), '500');
}

function updateActionButtons() {
  const ready = Boolean(currentVisitor && sourceImage && !isUploading);
  saveBtn.disabled = !ready;
  printBtn.disabled = !sourceImage;
}

saveBtn.addEventListener('click', async () => {
  if (!currentVisitor || !sourceImage || isUploading) return;
  const targetVisitor = { ...currentVisitor };

  isUploading = true;
  saveBtn.disabled = true;
  lookupBtn.disabled = true;
  saveBtn.textContent = t('s1_saving');
  uploadProgressWrap.classList.remove('hidden');
  cancelUploadBtn.classList.remove('hidden');
  uploadPctEl.textContent = '0%';
  uploadFillEl.style.width = '0%';

  try {
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Blob conversion failed'))), 'image/jpeg', 0.92);
    });

    const formData = new FormData();
    formData.append('unique_id', targetVisitor.unique_id);
    formData.append('photo', blob, `${targetVisitor.unique_id}.jpg`);

    activeUpload = uploadWithProgress('/api/station1/photo', formData, (pct) => {
      uploadPctEl.textContent = `${pct}%`;
      uploadFillEl.style.width = `${pct}%`;
    });

    const res = await activeUpload.promise;
    resultMsg.textContent = t('s1_result_saved', {
      name: targetVisitor.full_name,
      uid: targetVisitor.unique_id,
      reason: res.auto_email_reason || ''
    });
    showToast(t('s1_toast_saved'));
  } catch (err) {
    showToast(err.message, true);
  } finally {
    activeUpload = null;
    isUploading = false;
    lookupBtn.disabled = false;
    uploadProgressWrap.classList.add('hidden');
    cancelUploadBtn.classList.add('hidden');
    saveBtn.textContent = t('s1_btn_save');
    updateActionButtons();
  }
});

cancelUploadBtn.addEventListener('click', () => {
  if (activeUpload) activeUpload.abort();
});

printBtn.addEventListener('click', async () => {
  if (!sourceImage) return;
  const printImg = document.getElementById('print-photo-img');
  printImg.src = canvas.toDataURL('image/jpeg', 0.95);
  try {
    if (printImg.decode) await printImg.decode();
  } catch (_) {}
  window.print();
});

renderOverlay();
