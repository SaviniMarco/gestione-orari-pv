const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let baseDir;
let dataDir;
let weeksDir;
let backupDir;
let exportDir;
let logsDir;
let storeFile;
let mainWindow;
let closingAfterSave = false;

const GG = ['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const DEFAULT_CAUSALI = ['MALATTIA','CONGEDO','ASPETTATIVA','ASSENZA NON RETRIBUITA','FERIE','PERMESSO','FESTIVITA','FORMAZIONE'];
const DEFAULT_CAUSALI_WEEK = [{nome:'FERIE WEEK',ore:false,tipo:'ferie',zucchetti:'FER'}];

function nowIso() { return new Date().toISOString(); }
function safeTs() { return nowIso().replace(/[:.]/g, '-'); }
function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }
function safeName(s) { return String(s || 'senza_data').replace(/[\\/:*?"<>|]/g, '_'); }
function deepClone(obj) { return JSON.parse(JSON.stringify(obj || {})); }

function defaultBaseDir() {
  return path.join(app.getPath('documents'), 'Gestione_Orari_PV');
}

function configFile() {
  return path.join(app.getPath('userData'), 'config.json');
}

function desktopShortcutFile() {
  return path.join(app.getPath('desktop'), 'Gestione Orari PV.lnk');
}

function createDesktopShortcut() {
  try {
    const target = process.execPath;
    const link = desktopShortcutFile();
    const ok = shell.writeShortcutLink(link, 'create', {
      target,
      cwd: path.dirname(target),
      description: 'Apri Gestione Orari PV',
      icon: target,
      iconIndex: 0,
      appUserModelId: 'it.marcosavini.gestioneorari.pv'
    });
    writeLog(`Icona desktop ${ok ? 'creata/aggiornata' : 'non creata'}: ${link}`);
    return { ok: !!ok, shortcut: link, target };
  } catch (err) {
    writeLog(`ERRORE createDesktopShortcut: ${err.message}`);
    return { ok: false, message: err.message };
  }
}

function readJsonFile(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (_) { return fallback; }
}

function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function readConfig() {
  const cfg = readJsonFile(configFile(), {});
  if (!cfg || typeof cfg !== 'object') return {};
  return cfg;
}

function saveConfig(next) {
  const cfg = { ...readConfig(), ...(next || {}), updated_at: nowIso() };
  writeJson(configFile(), cfg);
  return cfg;
}

function writeLog(message) {
  try {
    const logTarget = logsDir || path.dirname(configFile());
    ensureDir(logTarget);
    fs.appendFileSync(path.join(logTarget, 'app.log'), `[${nowIso()}] ${message}\n`, 'utf8');
  } catch (_) {}
}

function initFolders(chosenBaseDir = null, persistChoice = false) {
  const cfg = readConfig();
  baseDir = chosenBaseDir || cfg.baseDir || defaultBaseDir();
  if (persistChoice || !cfg.baseDir) saveConfig({ baseDir });

  dataDir = path.join(baseDir, 'data');
  weeksDir = path.join(dataDir, 'weeks');
  backupDir = path.join(baseDir, 'backup');
  exportDir = path.join(baseDir, 'export');
  logsDir = path.join(baseDir, 'logs');

  [baseDir, dataDir, weeksDir, backupDir, exportDir, path.join(exportDir, 'json'), path.join(exportDir, 'pdf'), logsDir].forEach(ensureDir);

  storeFile = path.join(dataDir, 'gestione_orari_store.json');
  if (!fs.existsSync(storeFile)) {
    saveStore({
      schema_version: 10,
      app_version: app.getVersion(),
      created_at: nowIso(),
      updated_at: nowIso(),
      baseDir,
      master: null,
      master_updated_at: null,
      weeks: {},
      last_week_start: null,
      backups: []
    }, false);
  }
}

function currentPaths() {
  return { ok: true, baseDir, dataDir, weeksDir, backupDir, exportDir, logsDir, storeFile };
}

function readStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object') throw new Error('store non valido');
    if (!parsed.weeks || typeof parsed.weeks !== 'object') parsed.weeks = {};
    if (!Array.isArray(parsed.backups)) parsed.backups = [];
    parsed.baseDir = baseDir;
    return parsed;
  } catch (err) {
    writeLog(`ERRORE readStore: ${err.message}`);
    try {
      if (fs.existsSync(storeFile)) fs.copyFileSync(storeFile, path.join(backupDir, `store_corrotto_${safeTs()}.json`));
    } catch (_) {}
    const fresh = {
      schema_version: 10,
      app_version: app.getVersion(),
      created_at: nowIso(),
      updated_at: nowIso(),
      baseDir,
      master: null,
      master_updated_at: null,
      weeks: {},
      last_week_start: null,
      backups: []
    };
    saveStore(fresh, false);
    return fresh;
  }
}

function backupStore(reason = 'manuale') {
  ensureDir(backupDir);
  if (!storeFile || !fs.existsSync(storeFile)) return null;
  const dst = path.join(backupDir, `backup_${safeName(reason)}_${safeTs()}.json`);
  fs.copyFileSync(storeFile, dst);
  return dst;
}

function saveStore(store, doBackup = true, reason = 'auto') {
  ensureDir(dataDir);
  if (doBackup && storeFile && fs.existsSync(storeFile)) backupStore(reason);
  store.schema_version = 10;
  store.app_version = app.getVersion();
  store.baseDir = baseDir;
  store.updated_at = nowIso();
  writeJson(storeFile, store);
}

function normalizeState(state) {
  const loaded = deepClone(state || {});
  if (!Array.isArray(loaded.reparti)) loaded.reparti = [];
  if (!Array.isArray(loaded.note_reparti)) loaded.note_reparti = [];
  if (!loaded.turni_db || typeof loaded.turni_db !== 'object') loaded.turni_db = {};
  if (!loaded.entries || typeof loaded.entries !== 'object') loaded.entries = {};
  GG.forEach(g => { if (!Array.isArray(loaded.entries[g])) loaded.entries[g] = []; });
  if (!Array.isArray(loaded.causali)) loaded.causali = DEFAULT_CAUSALI;
  if (!Array.isArray(loaded.causali_week)) loaded.causali_week = DEFAULT_CAUSALI_WEEK;
  if (!Array.isArray(loaded.gruppi_presidio)) {
    const names = Array.isArray(loaded.reparti) && loaded.reparti.length ? loaded.reparti : ['GRUPPO 1'];
    loaded.gruppi_presidio = names.map(n => ({ nome:n, righe:6, escludi:n === 'REGIA' }));
  }
  if (!Array.isArray(loaded.righe_totale_presidio)) {
    loaded.righe_totale_presidio = [
      {nome:'TOT PRESIDIO', gruppi:null, attiva:true, tipo:'presidio'},
      {nome:'PRESIDIO STIMATO', attiva:true, tipo:'stimato'},
      {nome:'TOTALE GIORNO', attiva:true, tipo:'totale'}
    ];
  }
  if (!Array.isArray(loaded._dipOrdine) || !loaded._dipOrdine.length) loaded._dipOrdine = Object.keys(loaded.turni_db || {});
  if (!loaded.ferie_annuali || typeof loaded.ferie_annuali !== 'object') loaded.ferie_annuali = {};
  if (!loaded.produttivita || typeof loaded.produttivita !== 'object') loaded.produttivita = {};
  if (!loaded.scheduler_cfg || typeof loaded.scheduler_cfg !== 'object') loaded.scheduler_cfg = {};
  if (!loaded.slot_colors || typeof loaded.slot_colors !== 'object') loaded.slot_colors = {};
  if (!Array.isArray(loaded.richieste_ferie)) loaded.richieste_ferie = [];
  if (!loaded.storico_turni || typeof loaded.storico_turni !== 'object') loaded.storico_turni = {};
  return loaded;
}

function extractDipPositions(state) {
  const pos = {};
  GG.forEach(g => {
    (state.entries?.[g] || []).forEach(e => {
      if (!e || !e.dipendente) return;
      if (!pos[e.dipendente]) pos[e.dipendente] = { grp: e._grp || e.dept || '', slot: Number.isFinite(e._slot) ? e._slot : 0 };
    });
  });
  const perGroupCount = {};
  Object.entries(state.turni_db || {}).forEach(([nome, t]) => {
    if (pos[nome]) return;
    const grp = t?.gruppo_presidio || t?.dept || '';
    perGroupCount[grp] = perGroupCount[grp] || 0;
    pos[nome] = { grp, slot: perGroupCount[grp]++ };
  });
  return pos;
}

function buildBlankEntriesFromPositions(state, positions = null) {
  const out = { LUN:[], MAR:[], MER:[], GIO:[], VEN:[], SAB:[], DOM:[] };
  const pos = positions || extractDipPositions(state);
  const groups = Array.isArray(state.gruppi_presidio) && state.gruppi_presidio.length ? state.gruppi_presidio : [{ nome:'GRUPPO 1', righe:5 }];

  GG.forEach(g => {
    groups.forEach(gr => {
      const grpName = gr?.nome || 'GRUPPO 1';
      const targetRows = Math.max(1, parseInt(gr?.righe, 10) || 5);
      const people = Object.entries(pos)
        .filter(([, p]) => (p?.grp || '') === grpName)
        .sort((a, b) => (a[1].slot || 0) - (b[1].slot || 0));
      const rows = Math.max(targetRows, people.length);
      for (let i = 0; i < rows; i++) {
        const nome = people[i]?.[0] || '';
        out[g].push({
          dipendente: nome,
          _grp: grpName,
          _slot: i,
          dept: grpName,
          turno: '', causale: '', note: '', pda: '', solver_mode: 'auto',
          e1:'', u1:'', e2:'', u2:'', e3:'', u3:'', e4:'', u4:''
        });
      }
    });
  });
  return out;
}

function buildMasterState(rawState) {
  const state = normalizeState(rawState);
  const master = deepClone(state);
  master._tipo = 'master_native';
  master._contenuto = 'DB permanente: dipendenti, calendario, regole, reparti, produttività, richieste e template righe. Non contiene orari settimana.';
  master._salvato = nowIso();
  master._dipPosizioni = extractDipPositions(state);
  master.week_start = '';
  master.entries = buildBlankEntriesFromPositions(state, master._dipPosizioni);
  master._native_master = true;
  return normalizeState(master);
}

function buildBlankWeekFromMaster(masterState, weekStart) {
  const state = normalizeState(masterState || {});
  const positions = state._dipPosizioni || extractDipPositions(state);
  state.week_start = weekStart || '';
  state.entries = buildBlankEntriesFromPositions(state, positions);
  return normalizeState(state);
}

function copyStateToNewWeek(rawState, weekStart) {
  const state = normalizeState(rawState || {});
  state.week_start = weekStart || state.week_start || '';
  // Mantiene orari, causali, note e struttura: serve a ricopiare una settimana e poi modificarla.
  if (state.produttivita?.giorni && Array.isArray(state.produttivita.giorni)) {
    state.produttivita.giorni.forEach(g => { if (g && typeof g === 'object') g.ricavi_cons = 0; });
  }
  return normalizeState(state);
}

async function getPageState(webContents) {
  const code = `(() => {
    try {
      const s = (typeof D !== 'undefined') ? D : (window.D || {});
      return JSON.parse(JSON.stringify(s || {}));
    } catch (e) {
      return { _native_error: String(e && e.message ? e.message : e) };
    }
  })()`;
  return await webContents.executeJavaScript(code, true);
}

async function getPageWeekStart(webContents) {
  const code = `(() => {
    try {
      if (typeof D !== 'undefined' && D.week_start) return D.week_start;
      const el = document.getElementById('wkstart');
      if (el && el.value) return el.value;
      return '';
    } catch(e) { return ''; }
  })()`;
  return await webContents.executeJavaScript(code, true);
}

async function applyStateToPage(webContents, state) {
  const stateJson = JSON.stringify(normalizeState(state || {})).replace(/</g, '\\u003c');
  const code = `(() => {
    try {
      const loaded = ${stateJson};
      if (!loaded || typeof loaded !== 'object') throw new Error('stato non valido');
      if (!loaded.reparti) loaded.reparti = [];
      if (!loaded.note_reparti) loaded.note_reparti = [];
      if (!loaded.turni_db) loaded.turni_db = {};
      if (!loaded.entries) loaded.entries = {};
      const gg = (typeof GG !== 'undefined' && Array.isArray(GG)) ? GG : ['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
      gg.forEach(g => { if (!Array.isArray(loaded.entries[g])) loaded.entries[g] = []; });
      if (!loaded.causali) loaded.causali = ${JSON.stringify(DEFAULT_CAUSALI)};
      if (!loaded.causali_week) loaded.causali_week = ${JSON.stringify(DEFAULT_CAUSALI_WEEK)};
      if (!loaded.gruppi_presidio) loaded.gruppi_presidio = [{nome:'GRUPPO 1', righe:6, escludi:false}];
      if (!loaded._dipOrdine || !loaded._dipOrdine.length) loaded._dipOrdine = Object.keys(loaded.turni_db || {});
      if (!loaded.ferie_annuali) loaded.ferie_annuali = {};
      if (!loaded.produttivita) loaded.produttivita = {};
      if (!loaded.scheduler_cfg) loaded.scheduler_cfg = {};
      if (!loaded.slot_colors) loaded.slot_colors = {};
      if (!loaded.richieste_ferie) loaded.richieste_ferie = [];
      if (!loaded.storico_turni) loaded.storico_turni = {};
      D = loaded;
      const wkEl = document.getElementById('wkstart');
      if (wkEl) wkEl.value = D.week_start || '';
      const calls = ['updateWkLbl','buildTabs','renderDB','renderScheduler','renderProd','renderRiep','renderFerie','renderReport','renderNote','renderPDA'];
      calls.forEach(fn => { try { if (typeof window[fn] === 'function') window[fn](); } catch(_){} });
      try { if (typeof switchTab === 'function') switchTab((typeof curTab !== 'undefined' && curTab) ? curTab : 'LUN'); } catch(_) {}
      try { if (typeof markClean === 'function') markClean(); } catch(_) {}
      const el = document.getElementById('savest'); if (el) { el.textContent = '✓'; el.className = 'sok'; }
      return { ok:true, week_start:D.week_start || '' };
    } catch (e) {
      return { ok:false, message:String(e && e.message ? e.message : e) };
    }
  })()`;
  return await webContents.executeJavaScript(code, true);
}

function saveMasterStateFromFullState(rawState, doBackup = true) {
  const store = readStore();
  const ts = nowIso();
  const master = buildMasterState(rawState);
  store.master = master;
  store.master_updated_at = ts;
  saveStore(store, doBackup, 'prima_salva_master');
  writeJson(path.join(dataDir, 'db_master.json'), { updated_at: ts, state: master });
  return { ok: true, path: storeFile, master_file: path.join(dataDir, 'db_master.json'), updated_at: ts };
}

function saveWeekState(weekStart, rawState, label, doBackup = true) {
  if (!weekStart) return { ok: false, message: 'Data settimana mancante. Scegli il lunedì della settimana prima di salvare.' };
  const store = readStore();
  const ts = nowIso();
  const state = normalizeState(rawState);
  state.week_start = weekStart;
  const week = safeName(weekStart);
  const file = path.join(weeksDir, `orario_${week}.json`);
  const row = { week_start: weekStart, label: label || weekStart, state, updated_at: ts, file };
  store.weeks[weekStart] = row;
  store.last_week_start = weekStart;
  saveStore(store, doBackup, 'prima_salva_settimana');
  writeJson(file, row);
  return { ok: true, week_start: weekStart, path: storeFile, week_file: file, updated_at: ts };
}

async function saveCompleteFromSender(sender, doBackup = true) {
  const pageState = await getPageState(sender);
  if (pageState && pageState._native_error) throw new Error(pageState._native_error);
  const state = normalizeState(pageState);
  const weekStart = state.week_start || await getPageWeekStart(sender);
  if (!weekStart) return { ok: false, message: 'Data settimana mancante. Imposta la settimana prima di salvare.' };
  state.week_start = weekStart;
  const master = saveMasterStateFromFullState(state, doBackup);
  const week = saveWeekState(weekStart, state, weekStart, doBackup);
  if (!week.ok) return week;
  return { ok: true, baseDir, master, week, week_start: weekStart };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1650,
    height: 980,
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

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('close', async (event) => {
    if (closingAfterSave) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    event.preventDefault();
    try {
      await saveCompleteFromSender(mainWindow.webContents, false);
      writeLog('Autosave eseguito in chiusura');
    } catch (err) {
      writeLog(`Autosave chiusura non riuscito: ${err.message}`);
    }
    closingAfterSave = true;
    mainWindow.close();
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('it.marcosavini.gestioneorari.pv');
  Menu.setApplicationMenu(null);
  initFolders();
  writeLog('App avviata');
  createDesktopShortcut();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('desktop:getPaths', async () => currentPaths());

ipcMain.handle('desktop:createShortcut', async () => createDesktopShortcut());

ipcMain.handle('desktop:chooseBaseFolder', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(win, {
    title: 'Scegli o crea la cartella dove salvare DB, settimane e backup',
    defaultPath: baseDir || defaultBaseDir(),
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths || !result.filePaths[0]) return { ok: false, canceled: true, baseDir };
  initFolders(result.filePaths[0], true);
  writeLog(`Cartella dati impostata: ${baseDir}`);
  return currentPaths();
});

ipcMain.handle('desktop:openBaseFolder', async () => {
  await shell.openPath(baseDir);
  return { ok: true, baseDir };
});

ipcMain.handle('desktop:saveCompleteFromPage', async (event) => await saveCompleteFromSender(event.sender, true));

ipcMain.handle('desktop:listWeeks', async () => {
  const store = readStore();
  const weeks = Object.values(store.weeks || {})
    .map(w => ({ week_start: w.week_start, label: w.label, updated_at: w.updated_at, file: w.file }))
    .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
  return { ok: true, weeks, last_week_start: store.last_week_start || null, baseDir };
});

ipcMain.handle('desktop:loadWeekToPage', async (event, weekStart) => {
  const store = readStore();
  const wanted = weekStart || store.last_week_start;
  let row = wanted ? store.weeks?.[wanted] : null;
  if (!row && wanted) row = readJsonFile(path.join(weeksDir, `orario_${safeName(wanted)}.json`), null);
  if (!row || !row.state) return { ok: false, message: 'Settimana non trovata.' };
  const applied = await applyStateToPage(event.sender, row.state);
  if (!applied.ok) return applied;
  store.last_week_start = row.week_start;
  saveStore(store, false);
  return { ok: true, week_start: row.week_start, label: row.label, updated_at: row.updated_at, baseDir };
});

ipcMain.handle('desktop:autoLoadLast', async (event) => {
  const store = readStore();
  if (store.last_week_start) {
    let row = store.weeks?.[store.last_week_start] || readJsonFile(path.join(weeksDir, `orario_${safeName(store.last_week_start)}.json`), null);
    if (row?.state) {
      const applied = await applyStateToPage(event.sender, row.state);
      if (applied.ok) return { ok: true, type: 'week', week_start: row.week_start, updated_at: row.updated_at, baseDir };
    }
  }
  if (store.master) {
    const applied = await applyStateToPage(event.sender, store.master);
    if (applied.ok) return { ok: true, type: 'master', updated_at: store.master_updated_at || store.updated_at, baseDir };
  }
  return { ok: false, message: 'Nessun dato locale ancora salvato.', baseDir };
});

ipcMain.handle('desktop:startBlankWeek', async (event, weekStart) => {
  if (!weekStart) return { ok: false, message: 'Data settimana mancante.' };
  const current = normalizeState(await getPageState(event.sender));
  // Aggiorna il DB Master prima di svuotare gli orari, così non perdi dipendenti/regole appena inseriti.
  saveMasterStateFromFullState(current, true);
  const store = readStore();
  const master = store.master || buildMasterState(current);
  const nextState = buildBlankWeekFromMaster(master, weekStart);
  const applied = await applyStateToPage(event.sender, nextState);
  if (!applied.ok) return applied;
  return { ok: true, week_start: weekStart, baseDir, message: 'Nuova settimana creata: DB mantenuto, orari vuoti.' };
});

ipcMain.handle('desktop:copyCurrentWeekToDate', async (event, weekStart) => {
  if (!weekStart) return { ok: false, message: 'Data settimana mancante.' };
  const current = normalizeState(await getPageState(event.sender));
  const nextState = copyStateToNewWeek(current, weekStart);
  const applied = await applyStateToPage(event.sender, nextState);
  if (!applied.ok) return applied;
  return { ok: true, week_start: weekStart, baseDir, message: 'Settimana copiata. Premi Salva orari per archiviarla.' };
});

ipcMain.handle('desktop:backupManual', async (_event, reason) => {
  const file = backupStore(reason || 'manuale');
  const store = readStore();
  if (file) {
    store.backups.push({ file, reason: reason || 'manuale', created_at: nowIso() });
    saveStore(store, false);
  }
  return { ok: !!file, file, baseDir };
});

ipcMain.handle('desktop:prepareSolverInputFromPage', async (event) => {
  const state = normalizeState(await getPageState(event.sender));
  const weekStart = state.week_start || await getPageWeekStart(event.sender);
  ensureDir(path.join(exportDir, 'json'));
  const file = path.join(exportDir, 'json', `scheduler_input_${safeName(weekStart || 'senza_data')}_${safeTs()}.json`);
  writeJson(file, { week_start: weekStart, exported_at: nowIso(), source: 'Gestione Orari PV desktop', state });
  return { ok: true, file, baseDir };
});
