const RECORD_DURATION_MS = 10000; // 10 seconds

let currentVisitor = null;
let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let selectedVideoBlob = null;
let selectedVideoName = 'video.webm';

const lookupInput = document.getElementById('s2-lookup-input');
const lookupBtn = document.getElementById('s2-lookup-btn');
const scanQrBtn = document.getElementById('s2-scan-qr-btn');
const startCamBtn = document.getElementById('s2-start-cam-btn');
const recordBtn = document.getElementById('s2-record-btn');
const fileInput = document.getElementById('s2-file-input');
const liveVideo = document.getElementById('s2-live-video');
const camPlaceholder = document.getElementById('s2-cam-placeholder');
const countdownEl = document.getElementById('s2-countdown');
const timerWrap = document.getElementById('s2-timer-wrap');
const timerText = document.getElementById('s2-timer-text');
const progressFill = document.getElementById('s2-progress-fill');
const previewVideo = document.getElementById('s2-preview-video');
const previewPlaceholder = document.getElementById('s2-preview-placeholder');
const uploadBtn = document.getElementById('s2-upload-btn');
const resultMsg = document.getElementById('s2-result-msg');

const qrHelper = new QRScannerHelper('qr-reader-s2', (code) => {
  lookupInput.value = code;
  lookupVisitor(code);
});

async function lookupVisitor(code) {
  const clean = (code || lookupInput.value).trim();
  if (!clean) return showToast('أدخل الرقم الفريد أو امسح رمز الـ QR أولاً.', true);
  try {
    const data = await apiFetch(`/api/visitors/${encodeURIComponent(clean)}`);
    currentVisitor = data.visitor;
    document.getElementById('s2-v-name').textContent = currentVisitor.full_name;
    document.getElementById('s2-v-meta').textContent = `${currentVisitor.email} • ${currentVisitor.phone}`;
    document.getElementById('s2-v-code').textContent = currentVisitor.unique_id;
    document.getElementById('s2-visitor-banner').classList.remove('hidden');
    showToast(`تم التعرف على الزائر: ${currentVisitor.full_name}`);
    updateUploadState();
  } catch (err) {
    showToast(err.message, true);
  }
}

lookupBtn.addEventListener('click', () => lookupVisitor());
lookupInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') lookupVisitor();
});
scanQrBtn.addEventListener('click', () => qrHelper.toggle());

startCamBtn.addEventListener('click', async () => {
  try {
    if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: true
    });
    liveVideo.srcObject = mediaStream;
    liveVideo.classList.remove('hidden');
    camPlaceholder.classList.add('hidden');
    recordBtn.disabled = false;
    showToast('الكاميرا والمايك جاهزان لتسجيل فيديو 10 ثواني.');
  } catch (err) {
    showToast('تعذر تشغيل الكاميرا/المايك: ' + err.message, true);
  }
});

recordBtn.addEventListener('click', async () => {
  if (!mediaStream) return;
  recordBtn.disabled = true;

  // 3-2-1 Countdown
  countdownEl.classList.remove('hidden');
  for (let i = 3; i >= 1; i--) {
    countdownEl.textContent = String(i);
    await new Promise((r) => setTimeout(r, 850));
  }
  countdownEl.classList.add('hidden');

  recordedChunks = [];
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  mediaRecorder = new MediaRecorder(mediaStream, { mimeType });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    setPreviewBlob(blob, `station2_${Date.now()}.webm`);
    timerWrap.classList.add('hidden');
    recordBtn.disabled = false;
    showToast('انتهى تسجيل الـ 10 ثواني! راجع الفيديو ثم اضغط حفظ وربط.');
  };

  mediaRecorder.start(250);
  timerWrap.classList.remove('hidden');

  const startTime = Date.now();
  const timerInterval = setInterval(() => {
    const elapsed = Math.min(Date.now() - startTime, RECORD_DURATION_MS);
    const pct = (elapsed / RECORD_DURATION_MS) * 100;
    timerText.textContent = `${(elapsed / 1000).toFixed(1)}s / 10.0s`;
    progressFill.style.width = `${pct}%`;

    if (elapsed >= RECORD_DURATION_MS) {
      clearInterval(timerInterval);
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.stop();
      }
    }
  }, 80);
});

fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  setPreviewBlob(file, file.name);
  showToast(`تم اختيار الفيديو: ${file.name}`);
});

function setPreviewBlob(blob, filename) {
  selectedVideoBlob = blob;
  selectedVideoName = filename;
  const url = URL.createObjectURL(blob);
  previewVideo.src = url;
  previewVideo.classList.remove('hidden');
  previewPlaceholder.classList.add('hidden');
  updateUploadState();
}

function updateUploadState() {
  uploadBtn.disabled = !(currentVisitor && selectedVideoBlob);
}

uploadBtn.addEventListener('click', async () => {
  if (!currentVisitor || !selectedVideoBlob) return;
  uploadBtn.disabled = true;
  uploadBtn.textContent = 'جاري رفع وربط الفيديو...';

  try {
    const formData = new FormData();
    formData.append('unique_id', currentVisitor.unique_id);
    formData.append('video', selectedVideoBlob, selectedVideoName);

    const res = await apiFetch('/api/station2/video', {
      method: 'POST',
      body: formData
    });

    const emailNote = res.auto_email_queued
      ? ' وتمت جدولة إرسال الإيميل التلقائي للزائر!'
      : '';
    resultMsg.textContent = `✓ تم ربط الفيديو بالزائر ${currentVisitor.full_name} (${currentVisitor.unique_id})${emailNote}`;
    showToast('تم حفظ الفيديو وربطه بنجاح!');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    uploadBtn.disabled = false;
    uploadBtn.textContent = '☁️ حفظ وربط الفيديو بالرقم الفريد للزائر';
  }
});
