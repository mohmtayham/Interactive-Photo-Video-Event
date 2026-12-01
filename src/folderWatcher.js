const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
let latestFile = null;
let watcher = null;

function startHotFolderWatcher(folderPath) {
  const resolved = path.resolve(folderPath);
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }

  // Scan existing files for latest image
  const existing = fs.readdirSync(resolved)
    .filter((f) => IMAGE_EXTS.has(path.extname(f).toLowerCase()))
    .map((f) => {
      const full = path.join(resolved, f);
      return { name: f, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);

  if (existing.length > 0) {
    latestFile = {
      filename: existing[0].name,
      url: `/uploads/hotfolder/${encodeURIComponent(existing[0].name)}`,
      timestamp: existing[0].mtime
    };
  }

  watcher = chokidar.watch(resolved, {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 400, pollInterval: 100 }
  });

  watcher.on('add', (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) return;
    const filename = path.basename(filePath);
    latestFile = {
      filename,
      url: `/uploads/hotfolder/${encodeURIComponent(filename)}`,
      timestamp: Date.now()
    };
  });

  return resolved;
}

function getLatestHotFolderPhoto() {
  return latestFile;
}

module.exports = {
  startHotFolderWatcher,
  getLatestHotFolderPhoto
};
