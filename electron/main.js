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
const ARCHIVE_EXT = '.pvdb';

function nowIso() { return new Date().toISOString(); }
function safeTs() { return nowIso().replace(/[:.]/g, '-'); }
function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }
function safeName(s) { return String(s || 'senza_data').replace(/[\\/:*?"<>|]/g, '_'); }
function deepClone(obj) { return JSON.parse(JSON.stringify(obj || {})); }
function fileExists(file) { try { return !!file && fs.existsSync(file); } catch (_) { return false; } }

function defaultBaseDir() {
  return path.join(app.getPath('documents'), 'Gestione_Orari_PV');
}
function defaultArchiveFile(dir = null) {
  return path.join(dir || defaultBaseDir(), 'archivio_orari.pvdb');
}
function configFile() {
  return path.join(app.getPath('userData'), 'config.json');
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
  return cfg && typeof cfg === 'object' ? cfg : {};
}
function saveConfig(next) {
  const cfg = { ...readConfig(), ...(next || {}), updated_at: nowIso() };
  writeJson(configFile(), cfg);
  return cfg;
}
function addRecentArchive(archiveFile) {
  if (!archiveFile) return;
  const cfg = readConfig();
  const arr = Array.isArray(cfg.recentArchives) ? cfg.recentArchives : [];
  const normalized = path.resolve(archiveFile);
  const next = [normalized, ...arr.filter(x => path.resolve(String(x || '')) !== normalized)].slice(0, 10);
  saveConfig({ recentArchives: next, archiveFile: normalized, baseDir: path.dirname(normalized), baseDirSelected: true });
}
function writeLog(message) {
  try {
    const logTarget = logsDir || path.dirname(configFile());
    ensureDir(logTarget);
    fs.appendFileSync(path.join(logTarget, 'app.log'), `[${nowIso()}] ${message}\n`, 'utf8');
  } catch (_) {}
}
function archiveLabel(file) {
  const name = path.basename(file || '', path.extname(file || '')) || 'archivio_orari';
  return name.replace(/[_-]+/g, ' ');
}
function emptyStore(file = null, previous = null) {
  return {
    schema_version: 15,
    app_version: app.getVersion(),
    created_at: previous?.created_at || nowIso(),
    updated_at: nowIso(),
    archive_file: file || storeFile || defaultArchiveFile(),
    archive_label: archiveLabel(file || storeFile || defaultArchiveFile()),
    baseDir: baseDir || path.dirname(file || defaultArchiveFile()),
    master: previous?.master || null,
    master_updated_at: previous?.master_updated_at || null,
    weeks: previous?.weeks && typeof previous.weeks === 'object' ? previous.weeks : {},
    last_week_start: previous?.last_week_start || null,
    backups: Array.isArray(previous?.backups) ? previous.backups : []
  };
}

function initFolders(chosenBaseDir = null, persistChoice = false, chosenArchiveFile = null) {
  const cfg = readConfig();
  const archiveFromCfg = cfg.archiveFile || null;
  const resolvedArchive = chosenArchiveFile || archiveFromCfg || defaultArchiveFile(chosenBaseDir || cfg.baseDir || defaultBaseDir());
  storeFile = path.resolve(resolvedArchive);
  baseDir = path.resolve(chosenBaseDir || path.dirname(storeFile) || cfg.baseDir || defaultBaseDir());

  dataDir = path.join(baseDir, 'data');
  weeksDir = path.join(dataDir, 'weeks');
  backupDir = path.join(baseDir, 'backup');
  exportDir = path.join(baseDir, 'export');
  logsDir = path.join(baseDir, 'logs');

  [baseDir, dataDir, weeksDir, backupDir, exportDir, path.join(exportDir, 'json'), path.join(exportDir, 'pdf'), logsDir].forEach(ensureDir);

  // Migrazione dalla vecchia v13: se esiste solo il JSON vecchio, lo uso per creare il nuovo archivio .pvdb.
  const oldStore = path.join(dataDir, 'gestione_orari_store.json');
  if (!fileExists(storeFile) && fileExists(oldStore)) {
    try {
      const old = readJsonFile(oldStore, null);
      if (old) {
        old.schema_version = 15;
        old.archive_file = storeFile;
        old.archive_label = archiveLabel(storeFile);
        old.baseDir = baseDir;
        writeJson(storeFile, old);
      }
    } catch (err) { writeLog(`Migrazione v13 non riuscita: ${err.message}`); }
  }

  if (!fileExists(storeFile)) {
    writeJson(storeFile, emptyStore(storeFile));
  }

  // File leggimi nella cartella lavoro: utile se l'utente vede la cartella da Explorer.
  const readme = path.join(baseDir, 'LEGGIMI_CARTELLA_ORARI.txt');
  if (!fileExists(readme)) {
    fs.writeFileSync(readme,
      'Questa cartella contiene l\'archivio, le settimane salvate, i backup e gli export di Gestione Orari PV.\r\n' +
      'Non cancellarla se vuoi mantenere gli orari e lo storico.\r\n' +
      'Il file principale è archivio_orari.pvdb, gestito dal menu File del programma.\r\n', 'utf8');
  }

  if (persistChoice || !cfg.archiveFile) {
    saveConfig({ archiveFile: storeFile, baseDir, baseDirSelected: true });
  }
  addRecentArchive(storeFile);
}

function currentPaths() {
  const cfg = readConfig();
  return { ok: true, baseDir, dataDir, weeksDir, backupDir, exportDir, logsDir, storeFile, archiveFile: storeFile, archiveLabel: archiveLabel(storeFile), baseDirSelected: !!cfg.baseDirSelected };
}

function readStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object') throw new Error('archivio non valido');
    if (!parsed.weeks || typeof parsed.weeks !== 'object') parsed.weeks = {};
    if (!Array.isArray(parsed.backups)) parsed.backups = [];
    parsed.schema_version = 15;
    parsed.archive_file = storeFile;
    parsed.archive_label = archiveLabel(storeFile);
    parsed.baseDir = baseDir;
    return parsed;
  } catch (err) {
    writeLog(`ERRORE readStore: ${err.message}`);
    try { if (fileExists(storeFile)) fs.copyFileSync(storeFile, path.join(backupDir, `archivio_corrotto_${safeTs()}.pvdb`)); } catch (_) {}
    const fresh = emptyStore(storeFile);
    writeJson(storeFile, fresh);
    return fresh;
  }
}

function backupStore(reason = 'manuale') {
  ensureDir(backupDir);
  if (!storeFile || !fileExists(storeFile)) return null;
  const dst = path.join(backupDir, `backup_${safeName(reason)}_${safeTs()}.pvdb`);
  fs.copyFileSync(storeFile, dst);
  return dst;
}
function saveStore(store, doBackup = true, reason = 'auto') {
  ensureDir(path.dirname(storeFile));
  if (doBackup && storeFile && fileExists(storeFile)) backupStore(reason);
  store.schema_version = 15;
  store.app_version = app.getVersion();
  store.archive_file = storeFile;
  store.archive_label = archiveLabel(storeFile);
  store.baseDir = baseDir;
  store.updated_at = nowIso();
  writeJson(storeFile, store);
  // Copia shadow compatibile, utile per debug e vecchie versioni.
  try { writeJson(path.join(dataDir, 'gestione_orari_store.json'), store); } catch (_) {}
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
      const people = Object.entries(pos).filter(([, p]) => (p?.grp || '') === grpName).sort((a, b) => (a[1].slot || 0) - (b[1].slot || 0));
      const rows = Math.max(targetRows, people.length);
      for (let i = 0; i < rows; i++) {
        const nome = people[i]?.[0] || '';
        out[g].push({ dipendente: nome, _grp: grpName, _slot: i, dept: grpName, turno: '', causale: '', note: '', pda: '', solver_mode: 'auto', e1:'', u1:'', e2:'', u2:'', e3:'', u3:'', e4:'', u4:'' });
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
  if (state.produttivita?.giorni && Array.isArray(state.produttivita.giorni)) {
    state.produttivita.giorni.forEach(g => { if (g && typeof g === 'object') g.ricavi_cons = 0; });
  }
  return normalizeState(state);
}

async function getPageState(webContents) {
  const code = `(() => { try { const s = (typeof D !== 'undefined') ? D : (window.D || {}); return JSON.parse(JSON.stringify(s || {})); } catch (e) { return { _native_error: String(e && e.message ? e.message : e) }; } })()`;
  return await webContents.executeJavaScript(code, true);
}
async function getPageWeekStart(webContents) {
  const code = `(() => { try { if (typeof D !== 'undefined' && D.week_start) return D.week_start; const el = document.getElementById('wkstart'); if (el && el.value) return el.value; return ''; } catch(e) { return ''; } })()`;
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
      D = loaded; window.D = loaded;
      const wkEl = document.getElementById('wkstart'); if (wkEl) wkEl.value = D.week_start || '';
      const calls = ['updateWkLbl','buildTabs','renderDB','renderScheduler','renderProd','renderRiep','renderFerie','renderReport','renderNote','renderPDA'];
      calls.forEach(fn => { try { if (typeof window[fn] === 'function') window[fn](); } catch(_){} });
      try { if (typeof switchTab === 'function') switchTab((typeof curTab !== 'undefined' && curTab) ? curTab : 'LUN'); } catch(_) {}
      try { if (typeof markClean === 'function') markClean(); } catch(_) {}
      const el = document.getElementById('savest'); if (el) { el.textContent = '✓'; el.className = 'sok'; }
      window.dispatchEvent(new CustomEvent('go-native-loaded-state', { detail: { week_start: D.week_start || '' } }));
      return { ok:true, week_start:D.week_start || '' };
    } catch (e) { return { ok:false, message:String(e && e.message ? e.message : e) }; }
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
  return { ok: true, baseDir, archiveFile: storeFile, master, week, week_start: weekStart };
}

function isPlainObject(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
function hasAnyEntryHours(state) {
  const s = state || {};
  return GG.some(g => Array.isArray(s.entries?.[g]) && s.entries[g].some(e => e && (e.e1 || e.u1 || e.e2 || e.u2 || e.e3 || e.u3 || e.e4 || e.u4 || e.turno || e.causale || e.note)));
}
function inferWeekStartFromFileName(file) {
  const name = path.basename(file || '');
  const m = name.match(/(20\d{2}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}
function normalizeLegacyStateFromPayload(payload, file) {
  if (!isPlainObject(payload)) return null;
  let state = null;
  let explicitWeek = '';
  let label = '';
  let sourceType = 'unknown';

  // Nuovo formato settimana: { week_start, label, state }
  if (isPlainObject(payload.state)) {
    state = payload.state;
    explicitWeek = payload.week_start || state.week_start || '';
    label = payload.label || explicitWeek || path.basename(file || '');
    sourceType = 'week_wrapper';
  }
  // Vecchio salvataggio diretto dal browser: D puro con turni_db/entries
  else if (isPlainObject(payload.turni_db) || isPlainObject(payload.entries) || Array.isArray(payload.gruppi_presidio)) {
    state = payload;
    explicitWeek = state.week_start || '';
    label = explicitWeek || path.basename(file || '');
    sourceType = payload._tipo === 'master' || payload._native_master ? 'master_raw' : 'state_raw';
  }

  if (!state) return null;
  const filenameWeek = inferWeekStartFromFileName(file);
  if (!explicitWeek && filenameWeek && !String(path.basename(file || '')).toLowerCase().includes('master')) explicitWeek = filenameWeek;
  state = normalizeState(state);
  if (explicitWeek) state.week_start = explicitWeek;
  const fileName = String(path.basename(file || '')).toLowerCase();
  const looksMaster = state._tipo === 'master' || state._native_master || sourceType === 'master_raw' || fileName.includes('master') || fileName.includes('db_master');
  const looksWeek = !!state.week_start && (!looksMaster || hasAnyEntryHours(state) || fileName.startsWith('orario_'));
  return { state, weekStart: state.week_start || explicitWeek || '', label, looksMaster, looksWeek, sourceType };
}
function mergeStoreIntoCurrent(imported, file) {
  const store = readStore();
  let weeks = 0;
  let master = 0;
  if (isPlainObject(imported.master)) {
    store.master = normalizeState(imported.master);
    store.master_updated_at = imported.master_updated_at || imported.updated_at || nowIso();
    master = 1;
  }
  if (isPlainObject(imported.weeks)) {
    Object.entries(imported.weeks).forEach(([key, row]) => {
      if (!row) return;
      const state = normalizeState(row.state || row);
      const wk = row.week_start || state.week_start || key || inferWeekStartFromFileName(file);
      if (!wk) return;
      state.week_start = wk;
      const dstFile = path.join(weeksDir, `orario_${safeName(wk)}.json`);
      const nextRow = { week_start: wk, label: row.label || wk, state, updated_at: row.updated_at || imported.updated_at || nowIso(), file: dstFile };
      store.weeks[wk] = nextRow;
      writeJson(dstFile, nextRow);
      store.last_week_start = wk;
      weeks += 1;
    });
  }
  if (weeks || master) {
    store.updated_at = nowIso();
    saveStore(store, true, 'prima_import_vecchio_archivio');
    return { imported: true, weeks, master, type: 'archive', file };
  }
  return { imported: false, weeks: 0, master: 0, type: 'archive_empty', file };
}
function importLegacyOneFile(file) {
  const payload = readJsonFile(file, null);
  if (!payload) return { file, ok:false, message:'File non leggibile o JSON non valido.' };

  // Archivio .pvdb / gestione_orari_store.json nuovo: contiene master/weeks.
  if (isPlainObject(payload) && (isPlainObject(payload.weeks) || isPlainObject(payload.master))) {
    const res = mergeStoreIntoCurrent(payload, file);
    return { file, ok:res.imported, type:res.type, weeks:res.weeks, master:res.master, message:res.imported ? 'Archivio importato.' : 'Archivio vuoto.' };
  }

  const legacy = normalizeLegacyStateFromPayload(payload, file);
  if (!legacy) return { file, ok:false, message:'Formato non riconosciuto. Non trovo DB o settimana.' };

  let importedMaster = 0;
  let importedWeek = 0;
  let weekStart = legacy.weekStart || '';

  if (legacy.looksMaster || !legacy.looksWeek) {
    saveMasterStateFromFullState(legacy.state, true);
    importedMaster = 1;
  }
  if (legacy.looksWeek && weekStart) {
    // Salvo sempre anche il master ricavato dalla settimana, così il DB resta persistente.
    saveMasterStateFromFullState(legacy.state, true);
    const wk = saveWeekState(weekStart, legacy.state, legacy.label || weekStart, true);
    if (wk.ok) importedWeek = 1;
  }

  if (!importedMaster && !importedWeek) return { file, ok:false, message:'Non ho trovato una settimana valida. Se è un DB master, importa come vecchio DB.' };
  return { file, ok:true, type: legacy.sourceType, weeks: importedWeek, master: importedMaster, week_start: weekStart || null, message:'Importato.' };
}
async function applyAfterLegacyImport(sender) {
  const store = readStore();
  if (store.last_week_start && store.weeks?.[store.last_week_start]?.state) {
    await applyStateToPage(sender, store.weeks[store.last_week_start].state);
    return { type:'week', week_start: store.last_week_start };
  }
  if (store.master) {
    await applyStateToPage(sender, store.master);
    return { type:'master' };
  }
  return { type:'empty' };
}
async function chooseLegacyJsonFiles(win) {
  const res = await dialog.showOpenDialog(win, {
    title: 'Importa vecchi salvataggi JSON / PVDB',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Salvataggi Gestione Orari', extensions: ['json', 'pvdb'] },
      { name: 'Tutti i file', extensions: ['*'] }
    ]
  });
  if (res.canceled || !res.filePaths?.length) return [];
  return res.filePaths;
}
async function chooseLegacyFolder(win) {
  const res = await dialog.showOpenDialog(win, { title: 'Importa una cartella di vecchi salvataggi', properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths?.[0]) return [];
  const dir = res.filePaths[0];
  const files = [];
  function walk(d) {
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    entries.forEach(ent => {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) return walk(full);
      if (/\.(json|pvdb)$/i.test(ent.name)) files.push(full);
    });
  }
  walk(dir);
  return files;
}
async function importLegacyFiles(event, mode) {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const files = mode === 'folder' ? await chooseLegacyFolder(win) : await chooseLegacyJsonFiles(win);
  if (!files.length) return { ok:false, canceled:true, message:'Nessun file selezionato.' };
  backupStore('prima_import_vecchi_salvataggi');
  const results = files.map(file => {
    try { return importLegacyOneFile(file); }
    catch (err) { writeLog(`IMPORT legacy errore ${file}: ${err.message}`); return { file, ok:false, message:err.message || String(err) }; }
  });
  const ok = results.filter(r => r.ok).length;
  const weeks = results.reduce((t,r)=>t+(r.weeks||0),0);
  const masters = results.reduce((t,r)=>t+(r.master||0),0);
  const loaded = await applyAfterLegacyImport(event.sender);
  refreshMenu();
  return { ok: ok > 0, imported_files: ok, total_files: files.length, weeks, masters, results, loaded, baseDir, archiveFile: storeFile, message: ok > 0 ? `Importati ${ok}/${files.length} file.` : 'Nessun file importato.' };
}

function sendMenuAction(action) {
  try { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('go-menu-action', action); }
  catch (err) { writeLog(`ERRORE sendMenuAction ${action}: ${err.message}`); }
}
function buildApplicationMenu() {
  const recentSub = () => {
    const cfg = readConfig();
    const recent = Array.isArray(cfg.recentArchives) ? cfg.recentArchives.filter(fileExists).slice(0, 10) : [];
    if (!recent.length) return [{ label: 'Nessun archivio recente', enabled: false }];
    return recent.map(file => ({ label: path.basename(file), sublabel: file, click: () => { initFolders(path.dirname(file), true, file); if (mainWindow) mainWindow.webContents.send('go-menu-action', 'auto-load'); } }));
  };
  const template = [
    { label: 'File', submenu: [
      { label: 'Nuovo archivio...', click: () => sendMenuAction('new-archive') },
      { label: 'Apri archivio...', accelerator: 'Ctrl+Shift+O', click: () => sendMenuAction('open-archive') },
      { label: 'Apri recenti', submenu: recentSub() },
      { type: 'separator' },
      { label: 'Importa vecchi salvataggi JSON...', click: () => sendMenuAction('import-old-files') },
      { label: 'Importa cartella vecchi salvataggi...', click: () => sendMenuAction('import-old-folder') },
      { type: 'separator' },
      { label: 'Salva', accelerator: 'Ctrl+S', click: () => sendMenuAction('save') },
      { label: 'Salva con nome...', accelerator: 'Ctrl+Shift+S', click: () => sendMenuAction('save-as') },
      { type: 'separator' },
      { label: 'Nuova settimana...', accelerator: 'Ctrl+N', click: () => sendMenuAction('new-week') },
      { label: 'Apri settimana salvata...', accelerator: 'Ctrl+O', click: () => sendMenuAction('open-week') },
      { label: 'Copia settimana su nuova data...', accelerator: 'Ctrl+Shift+C', click: () => sendMenuAction('copy-week') },
      { label: 'Reset settimana corrente (mantieni DB)...', click: () => sendMenuAction('reset-week') },
      { type: 'separator' },
      { label: 'Backup manuale', click: () => sendMenuAction('backup') },
      { label: 'Ripristina backup...', click: () => sendMenuAction('restore-backup') },
      { type: 'separator' },
      { label: 'Apri cartella archivio', click: () => sendMenuAction('open-folder') },
      { label: 'Cambia cartella archivio...', click: () => sendMenuAction('choose-folder') },
      { type: 'separator' },
      { label: 'Prepara file Solver/Colab', click: () => sendMenuAction('solver') },
      { label: 'Esporta PDF schermata corrente', click: () => sendMenuAction('export-pdf') },
      { type: 'separator' },
      { label: 'Esci', accelerator: 'Alt+F4', click: () => app.quit() }
    ]},
    { label: 'Visualizza', submenu: [
      { role: 'reload', label: 'Ricarica finestra' },
      { role: 'togglefullscreen', label: 'Schermo intero' },
      { type: 'separator' },
      { role: 'zoomIn', label: 'Zoom avanti' },
      { role: 'zoomOut', label: 'Zoom indietro' },
      { role: 'resetZoom', label: 'Zoom normale' }
    ]},
    { label: 'Aiuto', submenu: [
      { label: 'Apri cartella archivio', click: () => sendMenuAction('open-folder') },
      { label: 'Versione', click: () => dialog.showMessageBox(mainWindow, { type: 'info', title: 'Gestione Orari PV', message: `Gestione Orari PV ${app.getVersion()}`, detail: 'Archivio unico .pvdb, menu File, salvataggio automatico, gestione settimane e import vecchi salvataggi JSON.' }) }
    ]}
  ];
  return Menu.buildFromTemplate(template);
}

function refreshMenu() { try { Menu.setApplicationMenu(buildApplicationMenu()); } catch (_) {} }

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1650,
    height: 980,
    minWidth: 1100,
    minHeight: 720,
    title: 'Gestione Orari PV',
    backgroundColor: '#eef2f7',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('close', async (event) => {
    if (closingAfterSave) return;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    event.preventDefault();
    try { await saveCompleteFromSender(mainWindow.webContents, false); writeLog('Autosave eseguito in chiusura'); }
    catch (err) { writeLog(`Autosave chiusura non riuscito: ${err.message}`); }
    closingAfterSave = true;
    mainWindow.close();
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('it.marcosavini.gestioneorari.pv');
  initFolders();
  refreshMenu();
  writeLog('App avviata');
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('desktop:getPaths', async () => currentPaths());
ipcMain.handle('desktop:openBaseFolder', async () => { await shell.openPath(baseDir); return { ok: true, baseDir, archiveFile: storeFile }; });
ipcMain.handle('desktop:chooseBaseFolder', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(win, { title: 'Scegli o crea la cartella archivio', defaultPath: baseDir || defaultBaseDir(), properties: ['openDirectory', 'createDirectory'] });
  if (result.canceled || !result.filePaths?.[0]) return { ok: false, canceled: true, baseDir, archiveFile: storeFile };
  initFolders(result.filePaths[0], true, defaultArchiveFile(result.filePaths[0]));
  refreshMenu();
  writeLog(`Cartella dati impostata: ${baseDir}`);
  return currentPaths();
});
ipcMain.handle('desktop:newArchive', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showSaveDialog(win, { title: 'Nuovo archivio orari', defaultPath: defaultArchiveFile(), filters: [{ name: 'Archivio Gestione Orari PV', extensions: ['pvdb'] }, { name: 'JSON', extensions: ['json'] }] });
  if (result.canceled || !result.filePath) return { ok:false, canceled:true };
  const file = result.filePath.endsWith(ARCHIVE_EXT) || result.filePath.endsWith('.json') ? result.filePath : result.filePath + ARCHIVE_EXT;
  baseDir = path.dirname(file);
  initFolders(baseDir, true, file);
  const fresh = emptyStore(file);
  writeJson(file, fresh);
  refreshMenu();
  const applied = await applyStateToPage(event.sender, normalizeState({ week_start: '' }));
  return { ok: true, archiveFile: file, baseDir, applied };
});
ipcMain.handle('desktop:openArchive', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const result = await dialog.showOpenDialog(win, { title: 'Apri archivio orari', defaultPath: baseDir || defaultBaseDir(), filters: [{ name: 'Archivio Gestione Orari PV', extensions: ['pvdb', 'json'] }], properties: ['openFile'] });
  if (result.canceled || !result.filePaths?.[0]) return { ok:false, canceled:true };
  const file = result.filePaths[0];
  initFolders(path.dirname(file), true, file);
  refreshMenu();
  const store = readStore();
  let loaded = false;
  let type = 'empty';
  if (store.last_week_start && store.weeks?.[store.last_week_start]?.state) { await applyStateToPage(event.sender, store.weeks[store.last_week_start].state); loaded = true; type = 'week'; }
  else if (store.master) { await applyStateToPage(event.sender, store.master); loaded = true; type = 'master'; }
  return { ok:true, archiveFile: file, baseDir, loaded, type, last_week_start: store.last_week_start || null };
});
ipcMain.handle('desktop:listRecentArchives', async () => {
  const cfg = readConfig();
  const recent = (Array.isArray(cfg.recentArchives) ? cfg.recentArchives : []).filter(fileExists).map(file => ({ file, label: archiveLabel(file), baseDir: path.dirname(file), updated_at: fs.statSync(file).mtime.toISOString() }));
  return { ok:true, recent };
});
ipcMain.handle('desktop:openRecentArchive', async (event, file) => {
  if (!fileExists(file)) return { ok:false, message:'Archivio recente non trovato.' };
  initFolders(path.dirname(file), true, file);
  refreshMenu();
  const store = readStore();
  if (store.last_week_start && store.weeks?.[store.last_week_start]?.state) {
    await applyStateToPage(event.sender, store.weeks[store.last_week_start].state);
    return { ok:true, type:'week', archiveFile: file, baseDir, week_start: store.last_week_start };
  }
  if (store.master) {
    await applyStateToPage(event.sender, store.master);
    return { ok:true, type:'master', archiveFile: file, baseDir };
  }
  return { ok:true, type:'empty', archiveFile:file, baseDir };
});
ipcMain.handle('desktop:saveArchiveAsFromPage', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const currentState = normalizeState(await getPageState(event.sender));
  const weekStart = currentState.week_start || await getPageWeekStart(event.sender);
  const result = await dialog.showSaveDialog(win, { title: 'Salva archivio con nome', defaultPath: path.join(baseDir || defaultBaseDir(), `${archiveLabel(storeFile).replace(/\s+/g, '_')}_copia.pvdb`), filters: [{ name: 'Archivio Gestione Orari PV', extensions: ['pvdb'] }] });
  if (result.canceled || !result.filePath) return { ok:false, canceled:true };
  const file = result.filePath.endsWith(ARCHIVE_EXT) ? result.filePath : result.filePath + ARCHIVE_EXT;
  const oldStore = readStore();
  baseDir = path.dirname(file);
  initFolders(baseDir, true, file);
  const nextStore = emptyStore(file, oldStore);
  writeJson(file, nextStore);
  if (weekStart) {
    saveMasterStateFromFullState(currentState, false);
    saveWeekState(weekStart, currentState, weekStart, false);
  }
  refreshMenu();
  return { ok:true, archiveFile:file, baseDir, week_start: weekStart || null };
});

ipcMain.handle('desktop:importLegacyFiles', async (event) => await importLegacyFiles(event, 'files'));
ipcMain.handle('desktop:importLegacyFolder', async (event) => await importLegacyFiles(event, 'folder'));

ipcMain.handle('desktop:saveCompleteFromPage', async (event) => await saveCompleteFromSender(event.sender, true));
ipcMain.handle('desktop:autosaveFromPage', async (event) => await saveCompleteFromSender(event.sender, false));

ipcMain.handle('desktop:listWeeks', async () => {
  const store = readStore();
  const weeks = Object.values(store.weeks || {}).map(w => ({ week_start: w.week_start, label: w.label, updated_at: w.updated_at, file: w.file })).sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
  return { ok: true, weeks, last_week_start: store.last_week_start || null, baseDir, archiveFile: storeFile };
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
  return { ok: true, week_start: row.week_start, label: row.label, updated_at: row.updated_at, baseDir, archiveFile: storeFile };
});
ipcMain.handle('desktop:autoLoadLast', async (event) => {
  const store = readStore();
  if (store.last_week_start) {
    let row = store.weeks?.[store.last_week_start] || readJsonFile(path.join(weeksDir, `orario_${safeName(store.last_week_start)}.json`), null);
    if (row?.state) {
      const applied = await applyStateToPage(event.sender, row.state);
      if (applied.ok) return { ok: true, type: 'week', week_start: row.week_start, updated_at: row.updated_at, baseDir, archiveFile: storeFile };
    }
  }
  if (store.master) {
    const applied = await applyStateToPage(event.sender, store.master);
    if (applied.ok) return { ok: true, type: 'master', updated_at: store.master_updated_at || store.updated_at, baseDir, archiveFile: storeFile };
  }
  return { ok: false, message: 'Nessun dato locale ancora salvato.', baseDir, archiveFile: storeFile };
});
ipcMain.handle('desktop:startBlankWeek', async (event, weekStart) => {
  if (!weekStart) return { ok: false, message: 'Data settimana mancante.' };
  const current = normalizeState(await getPageState(event.sender));
  saveMasterStateFromFullState(current, true);
  const store = readStore();
  const master = store.master || buildMasterState(current);
  const nextState = buildBlankWeekFromMaster(master, weekStart);
  const applied = await applyStateToPage(event.sender, nextState);
  if (!applied.ok) return applied;
  return { ok: true, week_start: weekStart, baseDir, archiveFile: storeFile, message: 'Nuova settimana creata: DB mantenuto, orari vuoti.' };
});
ipcMain.handle('desktop:copyCurrentWeekToDate', async (event, weekStart) => {
  if (!weekStart) return { ok: false, message: 'Data settimana mancante.' };
  const current = normalizeState(await getPageState(event.sender));
  const nextState = copyStateToNewWeek(current, weekStart);
  const applied = await applyStateToPage(event.sender, nextState);
  if (!applied.ok) return applied;
  return { ok: true, week_start: weekStart, baseDir, archiveFile: storeFile, message: 'Settimana copiata. Premi Salva per archiviarla.' };
});
ipcMain.handle('desktop:deleteWeek', async (_event, weekStart) => {
  const store = readStore();
  if (!weekStart || !store.weeks?.[weekStart]) return { ok:false, message:'Settimana non trovata.' };
  const row = store.weeks[weekStart];
  backupStore('prima_elimina_settimana');
  delete store.weeks[weekStart];
  if (store.last_week_start === weekStart) store.last_week_start = Object.keys(store.weeks).sort().pop() || null;
  saveStore(store, false);
  try { if (row.file && fs.existsSync(row.file)) fs.unlinkSync(row.file); } catch (_) {}
  return { ok:true, week_start: weekStart };
});
ipcMain.handle('desktop:renameWeek', async (_event, weekStart, label) => {
  const store = readStore();
  if (!weekStart || !store.weeks?.[weekStart]) return { ok:false, message:'Settimana non trovata.' };
  store.weeks[weekStart].label = String(label || weekStart).trim() || weekStart;
  store.weeks[weekStart].updated_at = nowIso();
  saveStore(store, true, 'prima_rinomina_settimana');
  writeJson(store.weeks[weekStart].file, store.weeks[weekStart]);
  return { ok:true, week_start: weekStart, label: store.weeks[weekStart].label };
});
ipcMain.handle('desktop:duplicateSavedWeekToDate', async (event, sourceWeekStart, targetWeekStart) => {
  const store = readStore();
  const row = store.weeks?.[sourceWeekStart];
  if (!row?.state) return { ok:false, message:'Settimana origine non trovata.' };
  const nextState = copyStateToNewWeek(row.state, targetWeekStart);
  const applied = await applyStateToPage(event.sender, nextState);
  if (!applied.ok) return applied;
  return { ok:true, source_week_start: sourceWeekStart, week_start: targetWeekStart, message:'Settimana duplicata in bozza. Premi Salva per archiviarla.' };
});
ipcMain.handle('desktop:exportWeekJson', async (_event, weekStart) => {
  const store = readStore();
  const row = store.weeks?.[weekStart];
  if (!row) return { ok:false, message:'Settimana non trovata.' };
  const dst = path.join(exportDir, 'json', `orario_${safeName(weekStart)}_${safeTs()}.json`);
  writeJson(dst, row);
  return { ok:true, file: dst };
});
ipcMain.handle('desktop:backupManual', async (_event, reason) => {
  const file = backupStore(reason || 'manuale');
  const store = readStore();
  if (file) { store.backups.push({ file, reason: reason || 'manuale', created_at: nowIso() }); saveStore(store, false); }
  return { ok: !!file, file, baseDir, archiveFile: storeFile };
});
ipcMain.handle('desktop:listBackups', async () => {
  ensureDir(backupDir);
  const files = fs.readdirSync(backupDir).filter(f => f.toLowerCase().endsWith('.pvdb') || f.toLowerCase().endsWith('.json')).map(f => {
    const full = path.join(backupDir, f);
    const stat = fs.statSync(full);
    return { file: full, name: f, created_at: stat.mtime.toISOString(), size: stat.size };
  }).sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
  return { ok:true, backups: files };
});
ipcMain.handle('desktop:restoreBackup', async (event, file) => {
  if (!fileExists(file)) return { ok:false, message:'Backup non trovato.' };
  backupStore('prima_ripristino_backup');
  fs.copyFileSync(file, storeFile);
  const store = readStore();
  if (store.last_week_start && store.weeks?.[store.last_week_start]?.state) await applyStateToPage(event.sender, store.weeks[store.last_week_start].state);
  else if (store.master) await applyStateToPage(event.sender, store.master);
  return { ok:true, restored_from: file, baseDir, archiveFile: storeFile };
});
ipcMain.handle('desktop:prepareSolverInputFromPage', async (event) => {
  const state = normalizeState(await getPageState(event.sender));
  const weekStart = state.week_start || await getPageWeekStart(event.sender);
  ensureDir(path.join(exportDir, 'json'));
  const file = path.join(exportDir, 'json', `scheduler_input_${safeName(weekStart || 'senza_data')}_${safeTs()}.json`);
  writeJson(file, { week_start: weekStart, exported_at: nowIso(), source: 'Gestione Orari PV desktop', state });
  return { ok: true, file, baseDir, archiveFile: storeFile };
});
ipcMain.handle('desktop:exportCurrentPdf', async (event) => {
  ensureDir(path.join(exportDir, 'pdf'));
  const weekStart = await getPageWeekStart(event.sender);
  const file = path.join(exportDir, 'pdf', `orario_${safeName(weekStart || 'schermata')}_${safeTs()}.pdf`);
  const pdf = await event.sender.printToPDF({ printBackground: true, landscape: true, marginsType: 1 });
  fs.writeFileSync(file, pdf);
  return { ok:true, file };
});
