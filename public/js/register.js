let currentPassData = null;
let eventSettings = {};

apiFetch('/api/settings').then((s) => {
  eventSettings = s;
  if (s.event_name) document.getElementById('reg-event-name').textContent = s.event_name;
  if (s.event_subtitle) document.getElementById('reg-event-subtitle').textContent = s.event_subtitle;
}).catch(() => {});

const form = document.getElementById('visitor-form');
const formCard = document.getElementById('register-form-card');
const passSection = document.getElementById('pass-section');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.textContent = 'جاري إنشاء البطاقة...';

  try {
    const payload = {
      full_name: document.getElementById('full_name').value.trim(),
      email: document.getElementById('email').value.trim(),
      phone: document.getElementById('phone').value.trim(),
      company: document.getElementById('company').value.trim()
    };

    const data = await apiFetch('/api/visitors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    currentPassData = data;
    document.getElementById('pass-name').textContent = data.visitor.full_name;
    document.getElementById('pass-code').textContent = data.visitor.unique_id;
    document.getElementById('pass-qr-img').src = data.qr_data_url;
    document.getElementById('open-gallery-link').href = `/gallery/${encodeURIComponent(data.visitor.unique_id)}`;

    formCard.classList.add('hidden');
    passSection.classList.remove('hidden');

    showToast(
      data.is_existing
        ? 'تم استرجاع بطاقتك المسجلة مسبقاً بنجاح!'
        : 'تم التسجيل بنجاح! احتفظ برمز الـ QR الخاص بك.'
    );
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'احصل على بطاقتك الرقمية (QR Pass)';
  }
});

document.getElementById('new-reg-btn').addEventListener('click', () => {
  form.reset();
  passSection.classList.add('hidden');
  formCard.classList.remove('hidden');
});

document.getElementById('download-pass-btn').addEventListener('click', () => {
  if (!currentPassData) return;
  const canvas = document.getElementById('pass-export-canvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const primary = eventSettings.brand_primary || '#6366f1';
  const accent = eventSettings.brand_accent || '#ec4899';

  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Top gradient bar
  const topGrad = ctx.createLinearGradient(0, 0, w, 0);
  topGrad.addColorStop(0, primary);
  topGrad.addColorStop(1, accent);
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, 24);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(eventSettings.event_name || 'Event Pass', w / 2, 130);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '26px sans-serif';
  ctx.fillText(eventSettings.event_subtitle || 'Personal QR Pass', w / 2, 180);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText(currentPassData.visitor.full_name, w / 2, 290);

  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 68px monospace';
  ctx.fillText(currentPassData.visitor.unique_id, w / 2, 385);

  const qrImg = new Image();
  qrImg.onload = () => {
    const boxSize = 520;
    const bx = (w - boxSize) / 2;
    const by = 450;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxSize, boxSize, 32);
    ctx.fill();
    ctx.drawImage(qrImg, bx + 35, by + 35, boxSize - 70, boxSize - 70);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '28px sans-serif';
    ctx.fillText('Show this QR at Station 1 (Photo) & Station 2 (Video)', w / 2, 1080);

    const link = document.createElement('a');
    link.download = `EventPass_${currentPassData.visitor.unique_id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };
  qrImg.src = currentPassData.qr_data_url;
});
