function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// XHR upload helper with real progress tracking & cancellation
function uploadWithProgress(url, formData, onProgress) {
  let xhr = null;
  const promise = new Promise((resolve, reject) => {
    xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch (_) {}
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
      } else {
        reject(new Error(data.error || `فشل الرفع (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('انقطع الاتصال بالشبكة أثناء الرفع. اضغط إعادة المحاولة.'));
    xhr.onabort = () => reject(new Error('تم إلغاء الرفع.'));
    xhr.send(formData);
  });

  return {
    promise,
    abort: () => { if (xhr) xhr.abort(); }
  };
}

function showToast(message, isError = false) {
  let el = document.getElementById('app-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.borderColor = isError ? '#ef4444' : '#6366f1';
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

// Canvas helper: auto-fit text within maxWidth so long names never overlap
function drawFittedText(ctx, text, x, y, maxWidth, baseSize, weight = 'bold', family = 'sans-serif') {
  const str = String(text || '').trim();
  if (!str) return;
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(str).width > maxWidth && size > 18) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  let output = str;
  if (ctx.measureText(output).width > maxWidth) {
    while (output.length > 3 && ctx.measureText(output + '…').width > maxWidth) {
      output = output.slice(0, -1);
    }
    output += '…';
  }
  ctx.fillText(output, x, y);
}

class QRScannerHelper {
  constructor(elementId, onScan) {
    this.elementId = elementId;
    this.onScan = onScan;
    this.scanner = null;
    this.isRunning = false;
  }

  async toggle() {
    if (this.isRunning) {
      await this.stop();
      return false;
    }
    if (typeof Html5Qrcode === 'undefined') {
      showToast('مكتبة مسح الـ QR غير متوفرة حالياً — استخدم الإدخال اليدوي للرقم الفريد.', true);
      return false;
    }
    const container = document.getElementById(this.elementId);
    container.classList.remove('hidden');
    this.scanner = new Html5Qrcode(this.elementId);
    try {
      await this.scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decodedText) => {
          await this.stop();
          this.onScan(decodedText.trim());
        }
      );
      this.isRunning = true;
      return true;
    } catch (err) {
      container.classList.add('hidden');
      showToast('تعذر فتح كاميرا مسح الـ QR: ' + err.message, true);
      return false;
    }
  }

  async stop() {
    if (this.scanner && this.isRunning) {
      try {
        await this.scanner.stop();
        this.scanner.clear();
      } catch (_) {}
    }
    this.isRunning = false;
    const container = document.getElementById(this.elementId);
    if (container) container.classList.add('hidden');
  }
}

window.escapeHtml = escapeHtml;
window.apiFetch = apiFetch;
window.uploadWithProgress = uploadWithProgress;
window.showToast = showToast;
window.drawFittedText = drawFittedText;
window.QRScannerHelper = QRScannerHelper;
