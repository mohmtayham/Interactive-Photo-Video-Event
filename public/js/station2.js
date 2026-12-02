const RECORD_DURATION_MS = 10000;

let currentVisitor = null;
let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let selectedVideoBlob = null;
let selectedVideoName = 'video.webm';
let previewObjectUrl = null;
let recordTimerInterval = null;
let isRecordingCancelled = false;
let activeUpload = null;
let isUploading = false;

const lookupInput = document.getElementById('s2-lookup-input');
const lookupBtn = document.getElementById('s2-lookup-btn');
const scanQrBtn = document.getElementById('s2-scan-qr-btn');
const startCamBtn = document.getElementById('s2-start-cam-btn');
const stopCamBtn = document.getElementById('s2-stop-cam-btn');
const recordBtn = document.getElementById('s2-record-btn');
const cancelRecBtn = document.getElementById('s2-cancel-rec-btn');
const fileInput = document.getElementById('s2-file-input');
const liveVideo = document.getElementById('s2-live-video');
const camPlaceholder = document.getElementById('s2-cam-placeholder');
const countdownEl = document.getElementById('s2-countdown');
const timerWrap = document.getElementById('s2-timer-wrap');
const timerText = document.getElementById('s2-timer-text');
const progressFill = document.getElementById('s2-progress-fill');
const previewVideo = document.getElementById('s2-preview-video');
const previewPlaceholder = document.getElementById('s2-preview-placeholder');
const uploadProgressWrap = document.getElementById('s2-upload-progress');
const uploadPctEl = document.getElementById('s2-upload-pct');
const uploadFillEl = document.getElementById('s2-upload-fill');
const uploadBtn = document.getElementById('s2-upload-btn');
const cancelUploadBtn = document.getElementById('s2-cancel-upload-btn');
const resultMsg = document.getElementById('s2-result-msg');

const qrHelper = new QRScannerHelper('qr-reader-s2', (code) => {
  lookupInput.value = code;
  lookupVisitor(code);
});

function clearPreviewVideo() {
  selectedVideoBlob = null;
  selectedVideoName = 'video.webm';
  fileInput.value = '';
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }
  previewVideo.pause();
  previewVideo.removeAttribute('src');
  previewVideo.load();
  previewVideo.classList.add('hidden');
  previewPlaceholder.classList.remove('hidden');
  resultMsg.textContent = '';
  updateUploadState();
}

async function lookupVisitor(code) {
  if (isUploading) return showToast(t('toast_wait_upload'), true);
  const clean = (code || lookupInput.value).trim();
  if (!clean) return showToast(t('toast_enter_uid'), true);

  const previousId = currentVisitor?.unique_id || null;
  try {
    const data = await apiFetch(`/api/visitors/${encodeURIComponent(clean)}`);
    currentVisitor = data.visitor;
    document.getElementById('s2-v-name').textContent = currentVisitor.full_name;
    document.getElementById('s2-v-meta').textContent = `${currentVisitor.email} • ${currentVisitor.phone}`;
    document.getElementById('s2-v-code').textContent = currentVisitor.unique_id;
    document.getElementById('s2-visitor-banner').classList.remove('hidden');

    if (previousId && previousId !== currentVisitor.unique_id) {
      clearPreviewVideo();
    }
    showToast(t('toast_found_visitor', { name: currentVisitor.full_name }));
    updateUploadState();
  } catch (err) {
    currentVisitor = null;
    document.getElementById('s2-visitor-banner').classList.add('hidden');
    clearPreviewVideo();
    showToast(err.message, true);
  }
}

lookupBtn.addEventListener('click', () => lookupVisitor());
lookupInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lookupVisitor();
});
scanQrBtn.addEventListener('click', () => qrHelper.toggle());

function stopCamera() {
  if (recordTimerInterval) {
    clearInterval(recordTimerInterval);
    recordTimerInterval = null;
  }
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    isRecordingCancelled = true;
    try { mediaRecorder.stop(); } catch (_) {}
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  liveVideo.srcObject = null;
  liveVideo.classList.add('hidden');
  camPlaceholder.classList.remove('hidden');
  stopCamBtn.classList.add('hidden');
  cancelRecBtn.classList.add('hidden');
  timerWrap.classList.add('hidden');
  recordBtn.disabled = true;
}

window.addEventListener('beforeunload', () => {
  stopCamera();
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
});

startCamBtn.addEventListener('click', async () => {
  try {
    stopCamera();
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: true
      });
      showToast(t('s2_toast_cam_av'));
    } catch (_) {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false
      });
      showToast(t('s2_toast_cam_v'));
    }
    liveVideo.srcObject = mediaStream;
    liveVideo.classList.remove('hidden');
    camPlaceholder.classList.add('hidden');
    stopCamBtn.classList.remove('hidden');
    recordBtn.disabled = false;
  } catch (err) {
    showToast(err.message, true);
  }
});

stopCamBtn.addEventListener('click', () => {
  stopCamera();
  showToast(t('s1_toast_cam_stopped'));
});

function pickSupportedRecorderOptions() {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    { mimeType: 'video/mp4;codecs=h264,aac', ext: '.mp4' },
    { mimeType: 'video/mp4', ext: '.mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: '.webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: '.webm' },
    { mimeType: 'video/webm', ext: '.webm' }
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: '.webm' };
}

recordBtn.addEventListener('click', async () => {
  if (!mediaStream) return;
  const recConfig = pickSupportedRecorderOptions();
  if (!recConfig) return showToast('MediaRecorder not supported — please upload a video file.', true);

  recordBtn.disabled = true;
  isRecordingCancelled = false;

  countdownEl.classList.remove('hidden');
  for (let i = 3; i >= 1; i--) {
    countdownEl.textContent = String(i);
    await new Promise((r) => setTimeout(r, 850));
  }
  countdownEl.classList.add('hidden');

  if (!mediaStream) {
    recordBtn.disabled = false;
    return;
  }

  try {
    recordedChunks = [];
    mediaRecorder = recConfig.mimeType
      ? new MediaRecorder(mediaStream, { mimeType: recConfig.mimeType })
      : new MediaRecorder(mediaStream);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onerror = (e) => {
      showToast(e.error?.message || 'Recording error', true);
      timerWrap.classList.add('hidden');
      cancelRecBtn.classList.add('hidden');
      recordBtn.disabled = false;
    };

    mediaRecorder.onstop = () => {
      if (recordTimerInterval) {
        clearInterval(recordTimerInterval);
        recordTimerInterval = null;
      }
      timerWrap.classList.add('hidden');
      cancelRecBtn.classList.add('hidden');
      recordBtn.disabled = !mediaStream;

      if (isRecordingCancelled) {
        showToast(t('s2_toast_rec_cancelled'));
        return;
      }

      const actualMime = mediaRecorder.mimeType || recConfig.mimeType || 'video/webm';
      const ext = actualMime.includes('mp4') ? '.mp4' : '.webm';
      const blob = new Blob(recordedChunks, { type: actualMime });
      setPreviewBlob(blob, `station2_${Date.now()}${ext}`);
      showToast(t('s2_toast_rec_done'));
    };

    mediaRecorder.start(250);
    timerWrap.classList.remove('hidden');
    cancelRecBtn.classList.remove('hidden');

    const startTime = Date.now();
    recordTimerInterval = setInterval(() => {
      const elapsed = Math.min(Date.now() - startTime, RECORD_DURATION_MS);
      const pct = (elapsed / RECORD_DURATION_MS) * 100;
      timerText.textContent = `${(elapsed / 1000).toFixed(1)}s / 10.0s`;
      progressFill.style.width = `${pct}%`;

      if (elapsed >= RECORD_DURATION_MS) {
        clearInterval(recordTimerInterval);
        recordTimerInterval = null;
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          mediaRecorder.stop();
        }
      }
    }, 80);
  } catch (err) {
    recordBtn.disabled = false;
    showToast(err.message, true);
  }
});

cancelRecBtn.addEventListener('click', () => {
  isRecordingCancelled = true;
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
  }
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  setPreviewBlob(file, file.name);
  showToast(t('s2_toast_file_picked', { file: file.name }));
});

function setPreviewBlob(blob, filename) {
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  selectedVideoBlob = blob;
  selectedVideoName = filename;
  previewObjectUrl = URL.createObjectURL(blob);
  previewVideo.src = previewObjectUrl;
  previewVideo.classList.remove('hidden');
  previewPlaceholder.classList.add('hidden');
  updateUploadState();
}

function updateUploadState() {
  uploadBtn.disabled = !(currentVisitor && selectedVideoBlob && !isUploading);
}

uploadBtn.addEventListener('click', async () => {
  if (!currentVisitor || !selectedVideoBlob || isUploading) return;
  const targetVisitor = { ...currentVisitor };

  isUploading = true;
  uploadBtn.disabled = true;
  lookupBtn.disabled = true;
  uploadBtn.textContent = t('s2_uploading_btn');
  uploadProgressWrap.classList.remove('hidden');
  cancelUploadBtn.classList.remove('hidden');
  uploadPctEl.textContent = '0%';
  uploadFillEl.style.width = '0%';

  try {
    const formData = new FormData();
    formData.append('unique_id', targetVisitor.unique_id);
    formData.append('video', selectedVideoBlob, selectedVideoName);

    activeUpload = uploadWithProgress('/api/station2/video', formData, (pct) => {
      uploadPctEl.textContent = `${pct}%`;
      uploadFillEl.style.width = `${pct}%`;
    });

    const res = await activeUpload.promise;
    resultMsg.textContent = t('s2_result_saved', {
      name: targetVisitor.full_name,
      uid: targetVisitor.unique_id,
      reason: res.auto_email_reason || ''
    });
    showToast(t('s2_toast_saved'));
  } catch (err) {
    showToast(err.message, true);
  } finally {
    activeUpload = null;
    isUploading = false;
    lookupBtn.disabled = false;
    uploadProgressWrap.classList.add('hidden');
    cancelUploadBtn.classList.add('hidden');
    uploadBtn.textContent = t('s2_btn_upload');
    updateUploadState();
  }
});

cancelUploadBtn.addEventListener('click', () => {
  if (activeUpload) activeUpload.abort();
});
