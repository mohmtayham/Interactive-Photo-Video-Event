const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_HISTORY = 8;

let watchedDir = null;
let recentFiles = [];
let watcher = null;

function buildEntry(filename, mtimeMs) {
  return {
    filename,
    url: `/api/station1/hotfolder/file/${encodeURIComponent(filename)}`,
    timestamp: mtimeMs || Date.now()
  };
}

function refreshFromDisk() {
  if (!watchedDir || !fs.existsSync(watchedDir)) {
    recentFiles = [];
    return;
  }
  try {
    const files = fs.readdirSync(watchedDir)
      .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
      .map((f) => {
        try {
          const stat = fs.statSync(path.join(watchedDir, f));
          return stat.isFile() ? buildEntry(f, stat.mtimeMs) : null;
        } catch (_) {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, MAX_HISTORY);

    recentFiles = files;
  } catch (err) {
    console.error('[HotFolder] Disk scan error:', err.message);
  }
}

function startHotFolderWatcher(folderPath) {
  watchedDir = path.resolve(folderPath);
  if (!fs.existsSync(watchedDir)) {
    fs.mkdirSync(watchedDir, { recursive: true });
  }

  refreshFromDisk();

  if (watcher) {
    watcher.close().catch(() => {});
  }

  watcher = chokidar.watch(watchedDir, {
    ignoreInitial: true,
    depth: 0,
    awaitWriteFinish: { stabilityThreshold: 400, pollInterval: 100 }
  });

  const handleAddOrChange = (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) return;
    const filename = path.basename(filePath);
    let mtime = Date.now();
    try { mtime = fs.statSync(filePath).mtimeMs; } catch (_) {}

    recentFiles = [
      buildEntry(filename, mtime),
      ...recentFiles.filter((item) => item.filename !== filename)
    ].slice(0, MAX_HISTORY);
  };

  watcher.on('add', handleAddOrChange);
  watcher.on('change', handleAddOrChange);
  watcher.on('unlink', (filePath) => {
    const filename = path.basename(filePath);
    recentFiles = recentFiles.filter((item) => item.filename !== filename);
  });
  watcher.on('error', (err) => {
    console.error('[HotFolder] Watcher error:', err.message);
  });

  return watchedDir;
}

function getLatestHotFolderPhoto() {
  return recentFiles.length > 0 ? recentFiles[0] : null;
}

function getRecentHotFolderPhotos() {
  return recentFiles;
}

function resolveHotFolderFile(filename) {
  if (!watchedDir) return null;
  const safeName = path.basename(String(filename || ''));
  if (!safeName || !IMAGE_EXTS.has(path.extname(safeName).toLowerCase())) return null;
  const fullPath = path.join(watchedDir, safeName);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

module.exports = {
  startHotFolderWatcher,
  getLatestHotFolderPhoto,
  getRecentHotFolderPhotos,
  resolveHotFolderFile
};
