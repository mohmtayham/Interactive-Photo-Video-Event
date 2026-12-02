const tbody = document.getElementById('visitors-tbody');
const searchInput = document.getElementById('admin-search');
const filterSelect = document.getElementById('admin-filter');

let visitorsAbort = null;
let currentSmtpState = null;

function emailBadge(v) {
  if (v.email_status === 'sent') return `<span class="badge badge-success">${escapeHtml(t('adm_badge_sent'))}</span>`;
  if (v.email_status === 'sent_local') return `<span class="badge badge-warning">${escapeHtml(t('adm_badge_local'))}</span>`;
  if (v.email_status === 'queued') return `<span class="badge badge-primary">${escapeHtml(t('adm_badge_queued'))}</span>`;
  if (v.email_status === 'failed') {
    return `<span class="badge badge-danger" title="${escapeHtml(v.email_error || '')}">${escapeHtml(t('adm_badge_failed'))}</span>`;
  }
  return `<span class="badge badge-muted">${escapeHtml(t('adm_badge_pending'))}</span>`;
}

function renderSmtpBanner(state) {
  currentSmtpState = state;
  const banner = document.getElementById('smtp-banner');
  const isEn = window.getLang && getLang() === 'en';

  if (!state || state.status === 'unconfigured') {
    banner.innerHTML = isEn
      ? '🟡 <strong>Local Preview Mode (Outbox)</strong> — Add SMTP credentials in <code>.env</code> for live email.'
      : '🟡 <strong>وضع المعاينة المحلية (Outbox)</strong> — أضف بيانات SMTP في ملف <code>.env</code> لتفعيل الإرسال الفعلي.';
  } else if (state.status === 'verified') {
    banner.innerHTML = `🟢 <strong>${escapeHtml(state.message)}</strong>`;
  } else if (state.status === 'failed') {
    banner.innerHTML = `🔴 <strong>${escapeHtml(state.message)}</strong>`;
  } else {
    banner.innerHTML = isEn
      ? '🟡 <strong>SMTP Configured in .env</strong> — Click "Verify SMTP" before the event.'
      : '🟡 <strong>SMTP مُعد في .env</strong> — اضغط «فحص اتصال SMTP» للتحقق قبل الفعالية.';
  }
}

async function loadVisitors() {
  if (visitorsAbort) visitorsAbort.abort();
  visitorsAbort = new AbortController();

  try {
    const params = new URLSearchParams();
    const q = searchInput.value.trim();
    if (q) params.set('q', q);
    if (filterSelect.value && filterSelect.value !== 'all') params.set('filter', filterSelect.value);

    const url = params.toString() ? `/api/visitors?${params.toString()}` : '/api/visitors';
    const { visitors, stats } = await apiFetch(url, { signal: visitorsAbort.signal });

    document.getElementById('kpi-total').textContent = stats.total;
    document.getElementById('kpi-media').textContent = `${stats.photos} / ${stats.videos}`;
    document.getElementById('kpi-emails-smtp').textContent = stats.emails_sent_smtp;
    document.getElementById('kpi-emails-local').textContent = `${stats.emails_sent_local} / ${stats.emails_queued}`;

    if (visitors.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="muted" style="text-align:center; padding:28px;">${escapeHtml(t('adm_empty_table'))}</td></tr>`;
      return;
    }

    tbody.innerHTML = visitors.map((v) => {
      const uid = escapeHtml(v.unique_id);
      const uidEnc = encodeURIComponent(v.unique_id);
      const name = escapeHtml(v.full_name);
      const company = escapeHtml(v.company || '');
      const email = escapeHtml(v.email);
      const phone = escapeHtml(v.phone);
      const errNote = v.email_error && v.email_status === 'failed'
        ? `<div style="font-size:11px; color:#f87171; max-width:200px; white-space:normal;">${escapeHtml(v.email_error)}</div>`
        : '';

      return `
      <tr>
        <td data-label="${escapeHtml(t('adm_th_uid'))}" style="font-weight:800; color:#a5b4fc; direction:ltr;">${uid}</td>
        <td data-label="${escapeHtml(t('adm_th_name'))}">
          <div>
            <strong>${name}</strong>
            ${company ? `<div class="muted" style="font-size:12px;">${company}</div>` : ''}
          </div>
        </td>
        <td data-label="${escapeHtml(t('adm_th_contact'))}" style="direction:ltr; text-align:left;">
          <div>${email}</div>
          <div class="muted" style="font-size:12px;">${phone}</div>
        </td>
        <td data-label="${escapeHtml(t('adm_th_s1'))}">
          ${v.photo_path
            ? `<a href="${escapeHtml(v.photo_path)}" target="_blank" class="badge badge-success">${escapeHtml(t('adm_photo_ready'))}</a>`
            : '<span class="badge badge-muted">—</span>'}
        </td>
        <td data-label="${escapeHtml(t('adm_th_s2'))}">
          ${v.video_path
            ? `<a href="${escapeHtml(v.video_path)}" target="_blank" class="badge badge-success">${escapeHtml(t('adm_video_ready'))}</a>`
            : '<span class="badge badge-muted">—</span>'}
        </td>
        <td data-label="${escapeHtml(t('adm_th_email'))}">
          <div>
            ${emailBadge(v)}
            ${errNote}
            ${v.email_preview_file
              ? `<div><a href="/outbox/${encodeURIComponent(v.email_preview_file)}" target="_blank" style="font-size:11px; color:#818cf8; text-decoration:underline;">${escapeHtml(t('adm_preview_email'))}</a></div>`
              : ''}
          </div>
        </td>
        <td data-label="${escapeHtml(t('adm_th_actions'))}">
          <div class="flex-row" style="gap:6px;">
            <a href="/gallery/${uidEnc}" target="_blank" class="btn btn-secondary btn-sm">${escapeHtml(t('adm_btn_gallery'))}</a>
            <button class="btn btn-primary btn-sm" onclick="sendSingleEmail('${uid}')">${escapeHtml(t('adm_btn_send'))}</button>
            <button class="btn btn-danger btn-sm" onclick="deleteVisitor('${uid}')">${escapeHtml(t('adm_btn_delete'))}</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  } catch (err) {
    if (err.name !== 'AbortError') showToast(err.message, true);
  }
}

async function sendSingleEmail(uniqueId) {
  try {
    await apiFetch(`/api/visitors/${encodeURIComponent(uniqueId)}/send-email`, { method: 'POST' });
    showToast(t('adm_toast_queued_one', { uid: uniqueId }));
    setTimeout(loadVisitors, 1200);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteVisitor(uniqueId) {
  if (!confirm(t('adm_confirm_delete', { uid: uniqueId }))) return;
  try {
    await apiFetch(`/api/visitors/${encodeURIComponent(uniqueId)}`, { method: 'DELETE' });
    showToast(t('adm_toast_deleted'));
    loadVisitors();
  } catch (err) {
    showToast(err.message, true);
  }
}

window.sendSingleEmail = sendSingleEmail;
window.deleteVisitor = deleteVisitor;

document.getElementById('verify-smtp-btn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = t('adm_verifying');
  try {
    const state = await apiFetch('/api/admin/verify-smtp', { method: 'POST' });
    renderSmtpBanner(state);
    showToast(state.message, !state.verified && state.configured);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = t('adm_btn_verify_smtp');
  }
});

document.getElementById('send-test-email-btn').addEventListener('click', async (e) => {
  const to = document.getElementById('test-email-input').value.trim();
  if (!to) return showToast(t('adm_toast_test_missing'), true);
  const btn = e.currentTarget;
  btn.disabled = true;
  btn.textContent = t('adm_sending');
  try {
    await apiFetch('/api/admin/test-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to })
    });
    showToast(t('adm_toast_test_ok', { email: to }));
    const state = await apiFetch('/api/admin/verify-smtp', { method: 'POST' });
    renderSmtpBanner(state);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = t('adm_btn_test_email');
  }
});

document.getElementById('send-all-btn').addEventListener('click', async () => {
  const includeLocal = Boolean(currentSmtpState?.configured);
  try {
    const res = await apiFetch('/api/admin/send-all-ready', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ include_partial: true, include_local: includeLocal })
    });
    showToast(t('adm_toast_queued_all', { count: res.queued_count }));
    setTimeout(loadVisitors, 1500);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('refresh-btn').addEventListener('click', loadVisitors);
filterSelect.addEventListener('change', loadVisitors);
searchInput.addEventListener('input', () => {
  clearTimeout(window.__searchDebounce);
  window.__searchDebounce = setTimeout(loadVisitors, 250);
});

async function loadSettings() {
  try {
    const s = await apiFetch('/api/settings');
    document.getElementById('set-event-name').value = s.event_name || '';
    document.getElementById('set-event-subtitle').value = s.event_subtitle || '';
    document.getElementById('set-base-url').value = s.base_url || window.location.origin;
    document.getElementById('set-email-mode').value = s.auto_email_mode || 'both';
    document.getElementById('set-overlay-pos').value = s.overlay_text_position || 'bottom';
    document.getElementById('set-primary').value = s.brand_primary || '#6366f1';
    document.getElementById('set-accent').value = s.brand_accent || '#ec4899';
    document.getElementById('set-email-subject').value = s.email_subject || '';

    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(s.base_url || '');
    document.getElementById('admin-localhost-warn').classList.toggle('hidden', !isLocal);
    renderSmtpBanner(s.smtp_state);
  } catch (err) {
    showToast(err.message, true);
  }
}

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const updated = await apiFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_name: document.getElementById('set-event-name').value.trim(),
        event_subtitle: document.getElementById('set-event-subtitle').value.trim(),
        base_url: document.getElementById('set-base-url').value.trim(),
        auto_email_mode: document.getElementById('set-email-mode').value,
        overlay_text_position: document.getElementById('set-overlay-pos').value,
        brand_primary: document.getElementById('set-primary').value,
        brand_accent: document.getElementById('set-accent').value,
        email_subject: document.getElementById('set-email-subject').value.trim()
      })
    });
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(updated.base_url || '');
    document.getElementById('admin-localhost-warn').classList.toggle('hidden', !isLocal);
    showToast(t('adm_toast_saved'));
  } catch (err) {
    showToast(err.message, true);
  }
});

if (window.onLangChange) {
  window.onLangChange(() => {
    renderSmtpBanner(currentSmtpState);
    loadVisitors();
  });
}

loadSettings();
loadVisitors();
setInterval(loadVisitors, 10000);
