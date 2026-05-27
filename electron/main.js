const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let baseDir;
let dataDir;
let backupDir;
let exportDir;
let logsDir;
let storeFile;

function nowIso() {
  return new Date().toISOString();
}

function safeTs() {
  return nowIso().replace(/[:.]/g, '-');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeLog(message) {
  try {
    ensureDir(logsDir);
    fs.appendFileSync(path.join(logsDir, 'app.log'), `[${nowIso()}] ${message}\n`, 'utf8');
  } catch (_) {}
}

function initFolders() {
  baseDir = path.join(app.getPath('documents'), 'Gestione_Orari_PV');
  dataDir = path.join(baseDir, 'data');
  backupDir = path.join(baseDir, 'backup');
  exportDir = path.join(baseDir, 'export');
  logsDir = path.join(baseDir, 'logs');
  [baseDir, dataDir, backupDir, exportDir, path.join(exportDir, 'json'), path.join(exportDir, 'pdf'), logsDir].forEach(ensureDir);
  storeFile = path.join(dataDir, 'gestione_orari_store.json');
  if (!fs.existsSync(storeFile)) {
    saveStore({ app_version: app.getVersion(), created_at: nowIso(), updated_at: nowIso(), master: null, weeks: {}, last_week_start: null, backups: [] }, false);
  }
}

function readStore() {
  try {
    const raw = fs.readFileSync(storeFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.weeks) parsed.weeks = {};
    if (!Array.isArray(parsed.backups)) parsed.backups = [];
    return parsed;
  } catch (err) {
    writeLog(`ERRORE readStore: ${err.message}`);
    const corrupt = path.join(backupDir, `store_corrotto_${safeTs()}.json`);
    try { if (fs.existsSync(storeFile)) fs.copyFileSync(storeFile, corrupt); } catch (_) {}
    const fresh = { app_version: app.getVersion(), created_at: nowIso(), updated_at: nowIso(), master: null, weeks: {}, last_week_start: null, backups: [] };
    saveStore(fresh, false);
    return fresh;
  }
}

function saveStore(store, doBackup = true, reason = 'auto') {
  ensureDir(dataDir);
  if (doBackup && fs.existsSync(storeFile)) {
    backupStore(reason);
  }
  store.app_version = app.getVersion();
  store.updated_at = nowIso();
  fs.writeFileSync(storeFile, JSON.stringify(store, null, 2), 'utf8');
}

function backupStore(reason = 'manuale') {
  ensureDir(backupDir);
  if (!fs.existsSync(storeFile)) return null;
  const name = `backup_${reason}_${safeTs()}.json`.replace(/[\\/:*?"<>|]/g, '_');
  const dst = path.join(backupDir, name);
  fs.copyFileSync(storeFile, dst);
  return dst;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 950,
    minWidth: 1100,
    minHeight: 720,
    title: 'Gestione Orari PV',
    backgroundColor: '#eef2f7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  initFolders();
  writeLog('App avviata');
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('app:getPaths', async () => ({
  ok: true,
  baseDir,
  dataDir,
  backupDir,
  exportDir,
  logsDir,
  storeFile
}));

ipcMain.handle('folder:openBase', async () => {
  await shell.openPath(baseDir);
  return { ok: true, baseDir };
});

ipcMain.handle('store:saveMaster', async (_event, state) => {
  const store = readStore();
  store.master = state || null;
  store.master_updated_at = nowIso();
  saveStore(store, true, 'prima_salva_master');
  return { ok: true, path: storeFile, updated_at: store.master_updated_at };
});

ipcMain.handle('store:loadMaster', async () => {
  const store = readStore();
  if (!store.master) return { ok: false, message: 'Nessun DB Master salvato.' };
  return { ok: true, state: store.master, updated_at: store.master_updated_at || store.updated_at };
});

ipcMain.handle('store:saveWeek', async (_event, payload) => {
  const store = readStore();
  const weekStart = payload?.week_start || payload?.state?.week_start || 'settimana_senza_data';
  store.weeks[weekStart] = {
    week_start: weekStart,
    label: payload?.label || weekStart,
    state: payload?.state || {},
    updated_at: nowIso()
  };
  store.last_week_start = weekStart;
  saveStore(store, true, 'prima_salva_settimana');
  return { ok: true, week_start: weekStart, path: storeFile, updated_at: store.weeks[weekStart].updated_at };
});

ipcMain.handle('store:listWeeks', async () => {
  const store = readStore();
  const weeks = Object.values(store.weeks || {})
    .map(w => ({ week_start: w.week_start, label: w.label, updated_at: w.updated_at }))
    .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
  return { ok: true, weeks, last_week_start: store.last_week_start || null };
});

ipcMain.handle('store:loadWeek', async (_event, weekStart) => {
  const store = readStore();
  const wanted = weekStart || store.last_week_start;
  const row = wanted ? store.weeks?.[wanted] : null;
  if (!row) return { ok: false, message: 'Settimana non trovata.' };
  return { ok: true, week_start: row.week_start, label: row.label, state: row.state, updated_at: row.updated_at };
});

ipcMain.handle('store:backup', async (_event, reason) => {
  const file = backupStore(reason || 'manuale');
  const store = readStore();
  if (file) {
    store.backups.push({ file, reason: reason || 'manuale', created_at: nowIso() });
    saveStore(store, false);
  }
  return { ok: !!file, file };
});

ipcMain.handle('export:saveSolverInput', async (_event, payload) => {
  ensureDir(path.join(exportDir, 'json'));
  const week = payload?.week_start || 'settimana';
  const file = path.join(exportDir, 'json', `scheduler_input_${week}_${safeTs()}.json`.replace(/[\\/:*?"<>|]/g, '_'));
  fs.writeFileSync(file, JSON.stringify(payload || {}, null, 2), 'utf8');
  return { ok: true, file };
});
