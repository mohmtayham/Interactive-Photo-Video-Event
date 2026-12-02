function getExtensionFromPath(filePath, fallback) {
  const clean = String(filePath || '').split('?')[0];
  const match = clean.match(/(\.[a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : fallback;
}

async function loadGallery() {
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

    const img = document.getElementById('g-photo-img');
    const photoEmpty = document.getElementById('g-photo-empty');
    const photoDl = document.getElementById('g-photo-download');

    if (visitor.photo_path) {
      const ext = getExtensionFromPath(visitor.photo_path, '.jpg');
      img.onerror = () => {
        img.classList.add('hidden');
        photoEmpty.textContent = t('gal_photo_error');
        photoEmpty.classList.remove('hidden');
      };
      img.src = `${visitor.photo_path}?v=${visitor.media_version || 1}`;
      img.classList.remove('hidden');
      photoEmpty.classList.add('hidden');
      photoDl.href = visitor.photo_path;
      photoDl.download = `Photo_${visitor.unique_id}${ext}`;
      photoDl.classList.remove('hidden');
    } else {
      img.classList.add('hidden');
      photoEmpty.textContent = t('gal_photo_empty');
      photoEmpty.classList.remove('hidden');
      photoDl.classList.add('hidden');
    }

    const vid = document.getElementById('g-video-el');
    const videoEmpty = document.getElementById('g-video-empty');
    const videoDl = document.getElementById('g-video-download');

    if (visitor.video_path) {
      const ext = getExtensionFromPath(visitor.video_path, '.webm');
      vid.onerror = () => {
        vid.classList.add('hidden');
        videoEmpty.textContent = t('gal_video_error');
        videoEmpty.classList.remove('hidden');
      };
      vid.src = `${visitor.video_path}?v=${visitor.media_version || 1}`;
      vid.classList.remove('hidden');
      videoEmpty.classList.add('hidden');
      videoDl.href = visitor.video_path;
      videoDl.download = `Video_${visitor.unique_id}${ext}`;
      videoDl.classList.remove('hidden');
    } else {
      vid.classList.add('hidden');
      videoEmpty.textContent = t('gal_video_empty');
      videoEmpty.classList.remove('hidden');
      videoDl.classList.add('hidden');
    }

    loadingEl.classList.add('hidden');
    errorEl.classList.add('hidden');
    contentEl.classList.remove('hidden');
  } catch (_) {
    loadingEl.classList.add('hidden');
    contentEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
  }
}

document.getElementById('g-refresh-btn').addEventListener('click', async () => {
  await loadGallery();
  showToast(t('gal_refreshed'));
});

document.getElementById('g-share-btn').addEventListener('click', async () => {
  const shareData = {
    title: document.getElementById('g-event-name').textContent || 'Event Gallery',
    text: getLang() === 'en' ? 'Check out my event photo & video!' : 'شاهد صورتي وفيديو الفعالية!',
    url: window.location.href
  };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (_) {}
  }
  try {
    await navigator.clipboard.writeText(window.location.href);
    showToast(t('gal_copied'));
  } catch (_) {
    prompt('Copy link:', window.location.href);
  }
});

loadGallery();
