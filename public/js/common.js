async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function showToast(message, isError = false) {
  let el = document.getElementById('app-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.borderColor = isError ? '#ef4444' : '#6366f1';
  el.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

// Reusable QR Scanner wrapper (uses html5-qrcode CDN if available)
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
      showToast('مكتبة مسح الـ QR تحتاج اتصال إنترنت أو يمكنك إدخال الرقم يدوياً.', true);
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

window.apiFetch = apiFetch;
window.showToast = showToast;
window.QRScannerHelper = QRScannerHelper;
