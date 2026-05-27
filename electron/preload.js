const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('GO_DESKTOP', {
  getPaths: () => ipcRenderer.invoke('desktop:getPaths'),
  chooseBaseFolder: () => ipcRenderer.invoke('desktop:chooseBaseFolder'),
  openBaseFolder: () => ipcRenderer.invoke('desktop:openBaseFolder'),
  saveOrari: () => ipcRenderer.invoke('desktop:saveCompleteFromPage'),
  listWeeks: () => ipcRenderer.invoke('desktop:listWeeks'),
  loadWeek: (weekStart) => ipcRenderer.invoke('desktop:loadWeekToPage', weekStart),
  autoLoadLast: () => ipcRenderer.invoke('desktop:autoLoadLast'),
  startBlankWeek: (weekStart) => ipcRenderer.invoke('desktop:startBlankWeek', weekStart),
  copyCurrentWeekToDate: (weekStart) => ipcRenderer.invoke('desktop:copyCurrentWeekToDate', weekStart),
  backup: (reason) => ipcRenderer.invoke('desktop:backupManual', reason),
  createShortcut: () => ipcRenderer.invoke('desktop:createShortcut'),
  prepareSolverInput: () => ipcRenderer.invoke('desktop:prepareSolverInputFromPage')
});

function ready(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

ready(() => {
  const css = document.createElement('style');
  css.id = 'go-desktop-native-css-v10';
  css.textContent = `
    body.go-desktop-native #btn-salva,
    body.go-desktop-native header button[onclick="apriMenuSalva()"],
    body.go-desktop-native header button[onclick="salvaMaster()"],
    body.go-desktop-native header button[onclick^="_menuSett"],
    body.go-desktop-native header button[onclick^="_menuOutput"] {
      display:none !important;
    }
    #go-native-bar {
      position: sticky;
      top: 0;
      z-index: 2147483000;
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
      background: #061b33;
      color: #fff;
      padding: 7px 10px;
      font-family: Arial, sans-serif;
      font-size: 12px;
      border-bottom: 2px solid #43a047;
      box-shadow: 0 2px 10px rgba(0,0,0,.28);
    }
    #go-native-bar .go-title { font-weight: 900; margin-right: 8px; white-space: nowrap; }
    #go-native-bar button {
      border: 0;
      border-radius: 7px;
      padding: 6px 10px;
      font-weight: 800;
      cursor: pointer;
      font-size: 12px;
      color: #fff;
      box-shadow: inset 0 0 0 1px rgba(255,255,255,.16);
    }
    #go-native-status {
      margin-left: auto;
      font-size: 11px;
      opacity: .95;
      min-width: 340px;
      text-align: right;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .go-b-save{background:#2E7D32}.go-b-new{background:#1565C0}.go-b-copy{background:#6A1B9A}
    .go-b-archive{background:#455A64}.go-b-folder{background:#00838F}.go-b-solver{background:#E65100}
    .go-b-backup{background:#5D4037}.go-b-open{background:#263238}.go-b-shortcut{background:#3949AB}
  `;
  document.head.appendChild(css);
  document.body.classList.add('go-desktop-native');

  function status(msg) {
    const el = document.getElementById('go-native-status');
    if (el) el.textContent = msg;
    try {
      const n = document.getElementById('notif');
      if (n) {
        n.textContent = msg;
        n.style.display = 'flex';
        setTimeout(() => { n.style.display = 'none'; }, 3500);
      }
    } catch (_) {}
  }

  function fail(prefix, res) {
    const msg = (res && res.message) ? res.message : 'operazione non riuscita';
    alert(prefix + ': ' + msg);
    status(prefix + ': errore');
  }

  async function run(label, fn) {
    try {
      status(label + '...');
      return await fn();
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      alert(label + ' — errore: ' + msg);
      status(label + ' — errore');
      return { ok:false, message:msg };
    }
  }

  function mondayOf(date) {
    const d = new Date(date);
    const dow = d.getDay() || 7;
    d.setDate(d.getDate() - (dow - 1));
    return d.toISOString().slice(0, 10);
  }

  function plusDays(iso, days) {
    const d = iso ? new Date(iso + 'T00:00:00') : new Date();
    d.setDate(d.getDate() + days);
    return mondayOf(d);
  }

  function currentWeekStart() {
    try {
      const el = document.getElementById('wkstart');
      if (el && el.value) return el.value;
      if (typeof D !== 'undefined' && D.week_start) return D.week_start;
    } catch (_) {}
    return '';
  }

  function setWeekStart(iso) {
    try {
      if (typeof D !== 'undefined') D.week_start = iso;
      const el = document.getElementById('wkstart');
      if (el) el.value = iso;
      if (typeof updateWkLbl === 'function') updateWkLbl();
      if (typeof buildTabs === 'function') buildTabs();
      if (typeof setMod === 'function') setMod();
    } catch (_) {}
  }

  function askWeekDate(title, defaultIso) {
    const raw = prompt(title + '\n\nInserisci data lunedì settimana (AAAA-MM-GG):', defaultIso || mondayOf(new Date()));
    if (!raw) return '';
    const d = new Date(raw + 'T00:00:00');
    if (Number.isNaN(d.getTime())) {
      alert('Data non valida. Usa formato AAAA-MM-GG, esempio 2026-05-25.');
      return '';
    }
    const iso = mondayOf(raw + 'T00:00:00');
    return iso;
  }

  async function ensureWeekBeforeSave() {
    let wk = currentWeekStart();
    if (!wk) {
      wk = askWeekDate('Prima di salvare serve la settimana.', mondayOf(new Date()));
      if (!wk) return '';
      setWeekStart(wk);
    }
    return wk;
  }

  async function saveOrari() {
    const wk = await ensureWeekBeforeSave();
    if (!wk) return;
    const res = await run('Salvataggio orari', () => ipcRenderer.invoke('desktop:saveCompleteFromPage'));
    if (res.ok) status('Salvato: DB + settimana ' + res.week_start + '. Alla riapertura carica da solo. Cartella: ' + (res.baseDir || ''));
    else fail('Salvataggio orari', res);
  }

  async function chooseFolder() {
    const res = await run('Scelta cartella salvataggio', () => ipcRenderer.invoke('desktop:chooseBaseFolder'));
    if (res.canceled) return status('Scelta cartella annullata. Cartella attuale: ' + (res.baseDir || ''));
    if (res.ok) {
      status('Cartella impostata: ' + res.baseDir);
      const loaded = await ipcRenderer.invoke('desktop:autoLoadLast');
      if (loaded && loaded.ok) {
        if (loaded.type === 'week') status('Cartella impostata. Caricata ultima settimana: ' + loaded.week_start);
        else status('Cartella impostata. Caricato DB Master salvato.');
      }
    } else fail('Scelta cartella', res);
  }

  async function newBlankWeek() {
    const cur = currentWeekStart();
    const nextDefault = cur ? plusDays(cur, 7) : mondayOf(new Date());
    const wk = askWeekDate('Nuova settimana VUOTA. Mantiene DB, dipendenti, calendario e regole. Svuota solo gli orari.', nextDefault);
    if (!wk) return;
    const ok = confirm('Creo nuova settimana ' + wk + '?\n\nMantiene: dipendenti, DB, calendario, ferie, regole, reparti.\nSvuota: orari della settimana.\n\nPrima salvo il DB attuale, così non perdi le modifiche.');
    if (!ok) return;
    const res = await run('Creazione nuova settimana', () => ipcRenderer.invoke('desktop:startBlankWeek', wk));
    if (res.ok) status('Nuova settimana creata: ' + res.week_start + '. Premi Salva orari quando hai finito.');
    else fail('Nuova settimana', res);
  }

  async function copyWeek() {
    const cur = currentWeekStart();
    if (!cur) {
      alert('Non c’è una settimana corrente da copiare. Prima imposta una settimana o caricane una dall’archivio.');
      return;
    }
    const wk = askWeekDate('Copia la settimana corrente su una nuova data. Copia anche orari e note, poi potrai modificarli.', plusDays(cur, 7));
    if (!wk) return;
    const ok = confirm('Copio la settimana corrente su ' + wk + '?\n\nRisultato: stesso DB e stessi orari, ma con nuova data.\nPoi potrai modificare e premere Salva orari.');
    if (!ok) return;
    const res = await run('Copia settimana', () => ipcRenderer.invoke('desktop:copyCurrentWeekToDate', wk));
    if (res.ok) status('Settimana copiata su ' + res.week_start + '. Premi Salva orari per archiviarla.');
    else fail('Copia settimana', res);
  }

  async function archiveWeeks() {
    const list = await run('Lettura archivio settimane', () => ipcRenderer.invoke('desktop:listWeeks'));
    if (!list.ok) return fail('Archivio settimane', list);
    if (!list.weeks || !list.weeks.length) return alert('Nessuna settimana salvata in questa cartella.');
    const msg = list.weeks.slice(0, 80).map((w, i) => `${i + 1}) ${w.week_start || w.label} — ${w.updated_at || ''}`).join('\n');
    const chosen = prompt('Settimane salvate:\n\n' + msg + '\n\nScrivi il numero da caricare:');
    if (!chosen) return;
    const idx = parseInt(chosen, 10) - 1;
    if (idx < 0 || idx >= list.weeks.length) return alert('Numero non valido.');
    const res = await run('Caricamento settimana', () => ipcRenderer.invoke('desktop:loadWeekToPage', list.weeks[idx].week_start));
    if (res.ok) status('Caricata settimana: ' + res.week_start);
    else fail('Caricamento settimana', res);
  }

  async function backup() {
    const res = await run('Backup manuale', () => ipcRenderer.invoke('desktop:backupManual', 'manuale'));
    if (res.ok) status('Backup creato: ' + (res.file || 'backup'));
    else fail('Backup manuale', res);
  }


  async function createShortcut() {
    const res = await run('Creazione icona desktop', () => ipcRenderer.invoke('desktop:createShortcut'));
    if (res.ok) status('Icona desktop creata: ' + res.shortcut);
    else fail('Icona desktop', res);
  }

  async function prepareSolver() {
    const res = await run('Preparazione file Colab/Solver', () => ipcRenderer.invoke('desktop:prepareSolverInputFromPage'));
    if (res.ok) {
      status('File Solver creato: ' + res.file);
      alert('File Colab/Solver creato qui:\n\n' + res.file);
    } else fail('Prepara Colab/Solver', res);
  }

  async function openFolder() {
    const res = await run('Apertura cartella salvataggio', () => ipcRenderer.invoke('desktop:openBaseFolder'));
    if (res.ok) status('Cartella salvataggio: ' + res.baseDir);
  }

  function addBar() {
    if (document.getElementById('go-native-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'go-native-bar';

    const title = document.createElement('div');
    title.className = 'go-title';
    title.textContent = '🟢 Desktop v0.10';
    bar.appendChild(title);

    const addButton = (text, cls, handler, titleText) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.className = cls;
      if (titleText) b.title = titleText;
      b.addEventListener('click', handler);
      bar.appendChild(b);
    };

    addButton('💾 Salva orari', 'go-b-save', saveOrari, 'Salva tutto: DB, regole, calendario e file della settimana aperta.');
    addButton('🆕 Nuova settimana', 'go-b-new', newBlankWeek, 'Crea una settimana nuova mantenendo DB e regole, con orari vuoti.');
    addButton('📋 Copia settimana', 'go-b-copy', copyWeek, 'Ricopia la settimana corrente su una nuova data.');
    addButton('📚 Archivio settimane', 'go-b-archive', archiveWeeks, 'Carica una settimana già salvata.');
    addButton('📁 Cartella salvataggio', 'go-b-folder', chooseFolder, 'Scegli o crea la cartella dove salvare tutto. Rimane memorizzata.');
    addButton('🧠 Solver/Colab', 'go-b-solver', prepareSolver, 'Prepara il file per Colab o solver esterno.');
    addButton('🛟 Backup', 'go-b-backup', backup, 'Crea una copia di sicurezza manuale.');
    addButton('🖥 Icona desktop', 'go-b-shortcut', createShortcut, 'Crea o aggiorna il collegamento sul desktop.');
    addButton('📂 Apri cartella', 'go-b-open', openFolder, 'Apre la cartella dove sono salvati i dati.');

    const st = document.createElement('div');
    st.id = 'go-native-status';
    st.textContent = 'Caricamento archivio locale...';
    bar.appendChild(st);
    document.body.prepend(bar);
  }

  addBar();
  setTimeout(addBar, 700);

  setTimeout(async () => {
    try {
      const paths = await ipcRenderer.invoke('desktop:getPaths');
      if (paths && paths.ok) status('Cartella salvataggio: ' + paths.baseDir);
    } catch (_) {}
  }, 900);

  setTimeout(async () => {
    try {
      const res = await ipcRenderer.invoke('desktop:autoLoadLast');
      if (res && res.ok) {
        if (res.type === 'week') status('Auto-caricata ultima settimana: ' + res.week_start + ' — cartella: ' + res.baseDir);
        else status('Auto-caricato DB Master — cartella: ' + res.baseDir);
      } else if (res && res.baseDir) {
        status('Nessun dato salvato. Prima scegli cartella, poi compila DB e premi Salva orari. Cartella attuale: ' + res.baseDir);
      }
    } catch (_) {}
  }, 1700);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 's') {
      e.preventDefault();
      saveOrari();
    }
  });
});
