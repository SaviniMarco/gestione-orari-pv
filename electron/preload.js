const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('GO_APP', {
  getPaths: () => ipcRenderer.invoke('app:getPaths'),
  openBaseFolder: () => ipcRenderer.invoke('folder:openBase'),
  saveMaster: (state) => ipcRenderer.invoke('store:saveMaster', state),
  loadMaster: () => ipcRenderer.invoke('store:loadMaster'),
  saveWeek: (payload) => ipcRenderer.invoke('store:saveWeek', payload),
  listWeeks: () => ipcRenderer.invoke('store:listWeeks'),
  loadWeek: (weekStart) => ipcRenderer.invoke('store:loadWeek', weekStart),
  backup: (reason) => ipcRenderer.invoke('store:backup', reason),
  saveSolverInput: (payload) => ipcRenderer.invoke('export:saveSolverInput', payload)
});

window.addEventListener('DOMContentLoaded', () => {
  const script = document.createElement('script');
  script.textContent = `
  (() => {
    if (!window.GO_APP) return;

    function clone(obj) {
      return JSON.parse(JSON.stringify(obj || {}));
    }

    function getState() {
      try {
        if (typeof D !== 'undefined') return clone(D);
      } catch (_) {}
      return {};
    }

    function setState(state) {
      try {
        if (typeof D !== 'undefined') {
          D = state || {};
        } else {
          window.D = state || {};
        }
      } catch (_) {
        window.D = state || {};
      }
      refreshAll();
    }

    function currentWeekStart() {
      try {
        if (typeof D !== 'undefined' && D.week_start) return D.week_start;
      } catch (_) {}
      return document.getElementById('wkstart')?.value || new Date().toISOString().slice(0, 10);
    }

    function refreshAll() {
      const fns = ['buildTabs', 'renderAll', 'renderDay', 'renderDb', 'renderScheduler', 'renderProd', 'renderRiep', 'renderFerie', 'renderReport'];
      fns.forEach(fn => { try { if (typeof window[fn] === 'function') window[fn](); } catch (_) {} });
      try { if (typeof switchTab === 'function') switchTab(window.curTab || 'LUN'); } catch (_) {}
      try { if (typeof markClean === 'function') markClean(); } catch (_) {}
    }

    function toast(msg) {
      const n = document.getElementById('notif');
      if (n) {
        n.textContent = msg;
        n.style.display = 'flex';
        setTimeout(() => { n.style.display = 'none'; }, 3500);
      } else {
        alert(msg);
      }
    }

    async function statusPath() {
      const res = await window.GO_APP.getPaths();
      return res?.baseDir || 'Documenti/Gestione_Orari_PV';
    }

    window.GO_APP_UI = {
      async salvaSettimana() {
        const week = currentWeekStart();
        const res = await window.GO_APP.saveWeek({ week_start: week, label: week, state: getState() });
        if (res.ok) toast('Settimana salvata automaticamente in Documenti/Gestione_Orari_PV');
        else alert('Errore salvataggio settimana.');
      },
      async salvaDbMaster() {
        const res = await window.GO_APP.saveMaster(getState());
        if (res.ok) toast('DB Master salvato automaticamente in Documenti/Gestione_Orari_PV');
        else alert('Errore salvataggio DB Master.');
      },
      async caricaUltimaSettimana() {
        const list = await window.GO_APP.listWeeks();
        const week = list?.last_week_start;
        if (!week) return alert('Nessuna settimana salvata.');
        const res = await window.GO_APP.loadWeek(week);
        if (!res.ok) return alert(res.message || 'Caricamento non riuscito.');
        setState(res.state);
        toast('Caricata ultima settimana: ' + res.week_start);
      },
      async archivioSettimane() {
        const list = await window.GO_APP.listWeeks();
        if (!list.ok || !list.weeks.length) return alert('Nessuna settimana salvata.');
        const msg = list.weeks.slice(0, 50).map((w, i) => (i + 1) + ') ' + w.week_start + ' — ' + (w.updated_at || '')).join('\n');
        const scelta = prompt('Settimane salvate:\n\n' + msg + '\n\nScrivi il numero da caricare:');
        const idx = parseInt(scelta, 10) - 1;
        if (idx < 0 || idx >= list.weeks.length) return;
        const res = await window.GO_APP.loadWeek(list.weeks[idx].week_start);
        if (!res.ok) return alert(res.message || 'Settimana non caricata.');
        setState(res.state);
        toast('Caricata settimana: ' + res.week_start);
      },
      async caricaDbMaster() {
        const res = await window.GO_APP.loadMaster();
        if (!res.ok) return alert(res.message || 'DB Master non trovato.');
        setState(res.state);
        toast('DB Master caricato.');
      },
      async backupManuale() {
        const res = await window.GO_APP.backup('manuale');
        if (res.ok) toast('Backup creato.');
        else alert('Backup non creato.');
      },
      async apriCartella() {
        await window.GO_APP.openBaseFolder();
      },
      async preparaColabSolver() {
        const week = currentWeekStart();
        const state = getState();
        const payload = { week_start: week, exported_at: new Date().toISOString(), source: 'Gestione Orari PV desktop', state };
        const res = await window.GO_APP.saveSolverInput(payload);
        if (res.ok) {
          alert('File Colab/Solver preparato:\n\n' + res.file + '\n\nOra puoi usarlo come input per Colab o solver esterno.');
        } else {
          alert('Errore preparazione file solver.');
        }
      }
    };

    function addBar() {
      if (document.getElementById('go-desktop-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'go-desktop-bar';
      bar.style.cssText = 'position:sticky;top:0;z-index:99999;background:#102a43;color:#fff;display:flex;gap:8px;align-items:center;padding:7px 10px;font-family:Arial,sans-serif;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.28);flex-wrap:wrap';
      const btn = (label, fn, bg) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = fn;
        b.style.cssText = 'border:none;border-radius:6px;padding:6px 10px;cursor:pointer;font-weight:700;background:' + (bg || '#fff') + ';color:' + (bg ? '#fff' : '#102a43');
        return b;
      };
      const title = document.createElement('div');
      title.textContent = '🟢 Programma desktop — salvataggio automatico in Documenti/Gestione_Orari_PV';
      title.style.cssText = 'font-weight:800;margin-right:8px';
      bar.appendChild(title);
      bar.appendChild(btn('💾 Salva settimana', () => GO_APP_UI.salvaSettimana(), '#1976D2'));
      bar.appendChild(btn('💽 Salva DB Master', () => GO_APP_UI.salvaDbMaster(), '#6A1B9A'));
      bar.appendChild(btn('📅 Carica ultima', () => GO_APP_UI.caricaUltimaSettimana(), '#2E7D32'));
      bar.appendChild(btn('📚 Archivio settimane', () => GO_APP_UI.archivioSettimane(), '#455A64'));
      bar.appendChild(btn('📥 Carica DB', () => GO_APP_UI.caricaDbMaster(), '#5D4037'));
      bar.appendChild(btn('🧠 Prepara Colab/Solver', () => GO_APP_UI.preparaColabSolver(), '#E65100'));
      bar.appendChild(btn('🛟 Backup', () => GO_APP_UI.backupManuale(), '#00838F'));
      bar.appendChild(btn('📁 Apri cartella dati', () => GO_APP_UI.apriCartella(), '#37474F'));
      document.body.prepend(bar);
    }

    setTimeout(addBar, 700);
    setTimeout(async () => {
      try {
        const p = await statusPath();
        console.log('Gestione Orari PV: cartella dati', p);
      } catch (_) {}
    }, 1200);
  })();
  `;
  document.documentElement.appendChild(script);
  script.remove();
});
