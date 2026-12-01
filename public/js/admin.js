const tbody = document.getElementById('visitors-tbody');
const searchInput = document.getElementById('admin-search');

function emailBadge(v) {
  if (v.email_status === 'sent') return '<span class="badge badge-success">تم الإرسال (SMTP) ✓</span>';
  if (v.email_status === 'sent_local') return '<span class="badge badge-success">تم (معاينة محلية) ✓</span>';
  if (v.email_status === 'queued') return '<span class="badge badge-warning">قيد الإرسال...</span>';
  if (v.email_status === 'failed') return `<span class="badge badge-danger" title="${v.email_error || ''}">فشل الإرسال</span>`;
  return '<span class="badge badge-muted">بانتظار الإرسال</span>';
}

async function loadVisitors() {
  try {
    const q = searchInput.value.trim();
    const url = q ? `/api/visitors?q=${encodeURIComponent(q)}` : '/api/visitors';
    const { visitors, stats } = await apiFetch(url);

    document.getElementById('kpi-total').textContent = stats.total;
    document.getElementById('kpi-photos').textContent = stats.photos;
    document.getElementById('kpi-videos').textContent = stats.videos;
    document.getElementById('kpi-emails').textContent = stats.emails_sent;

    if (visitors.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted" style="text-align:center; padding:28px;">لا يوجد زوار مسجلون بعد.</td></tr>';
      return;
    }

    tbody.innerHTML = visitors.map((v) => `
      <tr>
        <td style="font-weight:800; color:#a5b4fc; direction:ltr;">${v.unique_id}</td>
        <td>
          <strong>${v.full_name}</strong>
          ${v.company ? `<div class="muted" style="font-size:12px;">${v.company}</div>` : ''}
        </td>
        <td style="direction:ltr; text-align:left;">
          <div>${v.email}</div>
          <div class="muted" style="font-size:12px;">${v.phone}</div>
        </td>
        <td>
          ${v.photo_path
            ? `<a href="${v.photo_path}" target="_blank" class="badge badge-success">صورة جاهزة ↗</a>`
            : '<span class="badge badge-muted">—</span>'}
        </td>
        <td>
          ${v.video_path
            ? `<a href="${v.video_path}" target="_blank" class="badge badge-success">فيديو جاهز ↗</a>`
            : '<span class="badge badge-muted">—</span>'}
        </td>
        <td>
          ${emailBadge(v)}
          ${v.email_preview_file
            ? `<div><a href="/outbox/${encodeURIComponent(v.email_preview_file)}" target="_blank" style="font-size:11px; color:#818cf8; text-decoration:underline;">معاينة الإيميل</a></div>`
            : ''}
        </td>
        <td>
          <div class="flex-row" style="gap:6px;">
            <a href="/gallery/${encodeURIComponent(v.unique_id)}" target="_blank" class="btn btn-secondary btn-sm">المعرض</a>
            <button class="btn btn-primary btn-sm" onclick="sendSingleEmail('${v.unique_id}')">إرسال إيميل</button>
            <button class="btn btn-danger btn-sm" onclick="deleteVisitor('${v.unique_id}')">حذف</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(err.message, true);
  }
}

async function sendSingleEmail(uniqueId) {
  try {
    await apiFetch(`/api/visitors/${encodeURIComponent(uniqueId)}/send-email`, { method: 'POST' });
    showToast(`تمت جدولة إرسال الإيميل للزائر ${uniqueId}`);
    setTimeout(loadVisitors, 1200);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteVisitor(uniqueId) {
  if (!confirm(`هل تريد حذف سجل الزائر ${uniqueId}؟`)) return;
  try {
    await apiFetch(`/api/visitors/${encodeURIComponent(uniqueId)}`, { method: 'DELETE' });
    showToast('تم الحذف بنجاح.');
    loadVisitors();
  } catch (err) {
    showToast(err.message, true);
  }
}

window.sendSingleEmail = sendSingleEmail;
window.deleteVisitor = deleteVisitor;

document.getElementById('send-all-btn').addEventListener('click', async () => {
  try {
    const res = await apiFetch('/api/admin/send-all-ready', { method: 'POST' });
    showToast(`تمت جدولة إرسال ${res.queued_count} إيميل بالخلفية.`);
    setTimeout(loadVisitors, 1500);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('refresh-btn').addEventListener('click', loadVisitors);
searchInput.addEventListener('input', () => {
  clearTimeout(window.__searchDebounce);
  window.__searchDebounce = setTimeout(loadVisitors, 250);
});

// Settings
async function loadSettings() {
  try {
    const s = await apiFetch('/api/settings');
    document.getElementById('set-event-name').value = s.event_name || '';
    document.getElementById('set-event-subtitle').value = s.event_subtitle || '';
    document.getElementById('set-base-url').value = s.base_url || window.location.origin;
    document.getElementById('set-email-mode').value = s.auto_email_mode || 'both';
    document.getElementById('set-primary').value = s.brand_primary || '#6366f1';
    document.getElementById('set-accent').value = s.brand_accent || '#ec4899';
    document.getElementById('set-email-subject').value = s.email_subject || '';

    const banner = document.getElementById('smtp-banner');
    banner.innerHTML = s.smtp_configured
      ? '🟢 <strong>وضع الإيميل الفعلي (Live SMTP)</strong> مُفعّل — الإيميلات تُرسل مباشرة لصندوق الزائر.'
      : '🟡 <strong>وضع المعاينة المحلية (Local Outbox Mode)</strong> — أضف بيانات SMTP في ملف <code>.env</code> للإرسال الفعلي. يمكنك الآن معاينة كل إيميل مُرسل مباشرة من الجدول أدناه.';
  } catch (err) {
    showToast(err.message, true);
  }
}

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_name: document.getElementById('set-event-name').value.trim(),
        event_subtitle: document.getElementById('set-event-subtitle').value.trim(),
        base_url: document.getElementById('set-base-url').value.trim(),
        auto_email_mode: document.getElementById('set-email-mode').value,
        brand_primary: document.getElementById('set-primary').value,
        brand_accent: document.getElementById('set-accent').value,
        email_subject: document.getElementById('set-email-subject').value.trim()
      })
    });
    showToast('تم حفظ إعدادات الفعالية بنجاح!');
  } catch (err) {
    showToast(err.message, true);
  }
});

loadSettings();
loadVisitors();
setInterval(loadVisitors, 10000);
