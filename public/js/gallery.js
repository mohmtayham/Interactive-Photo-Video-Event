(async function initGallery() {
  const parts = window.location.pathname.split('/').filter(Boolean);
  const uniqueId = parts[parts.length - 1];

  const loadingEl = document.getElementById('gallery-loading');
  const errorEl = document.getElementById('gallery-error');
  const contentEl = document.getElementById('gallery-content');

  try {
    const data = await apiFetch(`/api/visitors/${encodeURIComponent(uniqueId)}`);
    const { visitor, event } = data;

    document.getElementById('g-event-name').textContent = event?.event_name || 'Event Activation';
    document.getElementById('g-visitor-name').textContent = visitor.full_name;
    document.getElementById('g-unique-id').textContent = visitor.unique_id;

    if (visitor.photo_path) {
      const img = document.getElementById('g-photo-img');
      img.src = visitor.photo_path;
      img.classList.remove('hidden');
      document.getElementById('g-photo-empty').classList.add('hidden');

      const dl = document.getElementById('g-photo-download');
      dl.href = visitor.photo_path;
      dl.download = `Photo_${visitor.unique_id}.jpg`;
      dl.classList.remove('hidden');
    }

    if (visitor.video_path) {
      const vid = document.getElementById('g-video-el');
      vid.src = visitor.video_path;
      vid.classList.remove('hidden');
      document.getElementById('g-video-empty').classList.add('hidden');

      const dl = document.getElementById('g-video-download');
      dl.href = visitor.video_path;
      dl.download = `Video_${visitor.unique_id}.webm`;
      dl.classList.remove('hidden');
    }

    document.getElementById('g-share-btn').addEventListener('click', async () => {
      const shareData = {
        title: `${event?.event_name || 'Event'} — ${visitor.full_name}`,
        text: 'شاهد صورتي وفيديو الفعالية!',
        url: window.location.href
      };
      if (navigator.share) {
        try { await navigator.share(shareData); } catch (_) {}
      } else {
        await navigator.clipboard.writeText(window.location.href);
        showToast('تم نسخ رابط صفحتك الخاصة!');
      }
    });

    loadingEl.classList.add('hidden');
    contentEl.classList.remove('hidden');
  } catch (_) {
    loadingEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
  }
})();
