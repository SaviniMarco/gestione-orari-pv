const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('GO_DESKTOP', {
  getPaths: () => ipcRenderer.invoke('desktop:getPaths'),
  save: () => ipcRenderer.invoke('desktop:saveCompleteFromPage'),
  autosave: () => ipcRenderer.invoke('desktop:autosaveFromPage'),
  newArchive: () => ipcRenderer.invoke('desktop:newArchive'),
  openArchive: () => ipcRenderer.invoke('desktop:openArchive'),
  saveArchiveAs: () => ipcRenderer.invoke('desktop:saveArchiveAsFromPage'),
  listRecentArchives: () => ipcRenderer.invoke('desktop:listRecentArchives'),
  openRecentArchive: (file) => ipcRenderer.invoke('desktop:openRecentArchive', file),
  chooseBaseFolder: () => ipcRenderer.invoke('desktop:chooseBaseFolder'),
  openBaseFolder: () => ipcRenderer.invoke('desktop:openBaseFolder'),
  listWeeks: () => ipcRenderer.invoke('desktop:listWeeks'),
  loadWeek: (weekStart) => ipcRenderer.invoke('desktop:loadWeekToPage', weekStart),
  autoLoadLast: () => ipcRenderer.invoke('desktop:autoLoadLast'),
  startBlankWeek: (weekStart) => ipcRenderer.invoke('desktop:startBlankWeek', weekStart),
  copyCurrentWeekToDate: (weekStart) => ipcRenderer.invoke('desktop:copyCurrentWeekToDate', weekStart),
  deleteWeek: (weekStart) => ipcRenderer.invoke('desktop:deleteWeek', weekStart),
  renameWeek: (weekStart, label) => ipcRenderer.invoke('desktop:renameWeek', weekStart, label),
  duplicateSavedWeekToDate: (sourceWeekStart, targetWeekStart) => ipcRenderer.invoke('desktop:duplicateSavedWeekToDate', sourceWeekStart, targetWeekStart),
  exportWeekJson: (weekStart) => ipcRenderer.invoke('desktop:exportWeekJson', weekStart),
  backup: (reason) => ipcRenderer.invoke('desktop:backupManual', reason),
  listBackups: () => ipcRenderer.invoke('desktop:listBackups'),
  restoreBackup: (file) => ipcRenderer.invoke('desktop:restoreBackup', file),
  prepareSolverInput: () => ipcRenderer.invoke('desktop:prepareSolverInputFromPage'),
  exportCurrentPdf: () => ipcRenderer.invoke('desktop:exportCurrentPdf'),
  importLegacyFiles: () => ipcRenderer.invoke('desktop:importLegacyFiles'),
  importLegacyFolder: () => ipcRenderer.invoke('desktop:importLegacyFolder')
});

function ready(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

ready(() => {
  const css = document.createElement('style');
  css.id = 'go-desktop-native-css-v15';
  css.textContent = `
    body.go-desktop-native #btn-salva,
    body.go-desktop-native header button[onclick="apriMenuSalva()"],
    body.go-desktop-native header button[onclick="salvaMaster()"],
    body.go-desktop-native header button[onclick^="_menuSett"],
    body.go-desktop-native header button[onclick^="_menuOutput"] { display:none !important; }
    #go-native-bar{position:sticky;top:0;z-index:2147483000;display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#0b1f36;color:#fff;padding:8px 10px;font-family:Arial,sans-serif;font-size:12px;border-bottom:2px solid #2e7d32;box-shadow:0 2px 10px rgba(0,0,0,.28)}
    #go-native-bar .go-title{font-weight:900;margin-right:8px;white-space:nowrap;font-size:13px}
    #go-native-bar button{border:0;border-radius:7px;padding:7px 12px;font-weight:900;cursor:pointer;font-size:12px;color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}
    #go-native-bar button:hover{filter:brightness(1.08)}
    #go-native-status{margin-left:auto;font-size:11px;opacity:.95;min-width:330px;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .go-b-file{background:#37474F}.go-b-save{background:#2E7D32}.go-b-open{background:#1565C0}.go-b-week{background:#6A1B9A}
    .go-unsaved #go-native-status{color:#FFD54F;font-weight:800}
    .go-modal-backdrop{position:fixed;inset:0;z-index:2147483500;background:rgba(0,0,0,.48);display:flex;align-items:center;justify-content:center;font-family:Arial,sans-serif}
    .go-modal{background:#fff;border-radius:12px;box-shadow:0 18px 60px rgba(0,0,0,.35);width:min(900px,94vw);max-height:88vh;overflow:hidden;color:#111}
    .go-modal-h{display:flex;align-items:center;justify-content:space-between;background:#0b1f36;color:#fff;padding:12px 16px;font-weight:900;font-size:15px}
    .go-modal-x{background:rgba(255,255,255,.15);border:0;color:#fff;border-radius:7px;padding:4px 9px;cursor:pointer;font-size:14px}
    .go-modal-b{padding:14px 16px;max-height:68vh;overflow:auto;font-size:13px;line-height:1.45}
    .go-modal-f{display:flex;gap:8px;justify-content:flex-end;background:#f4f6f8;padding:12px 16px;border-top:1px solid #dde3ea;flex-wrap:wrap}
    .go-modal-f button,.go-action{border:0;border-radius:7px;padding:8px 12px;font-weight:900;cursor:pointer}
    .go-file-grid{display:grid;grid-template-columns:1fr;gap:7px;margin-top:10px}
    .go-file-item{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid #dbe4ec;background:#fff;border-radius:9px;padding:10px 12px;cursor:pointer;text-align:left;width:100%}
    .go-file-item:hover{background:#eef6ff;border-color:#90caf9}.go-file-item strong{font-size:13px;color:#0b1f36}.go-file-item span{font-size:11px;color:#607d8b}.go-file-danger{border-color:#ffcdd2;background:#fff7f7}
    .go-file-section{font-size:11px;font-weight:900;color:#607d8b;text-transform:uppercase;margin-top:12px;margin-bottom:4px}
    .go-primary{background:#1565C0;color:#fff}.go-green{background:#2E7D32;color:#fff}.go-red{background:#C62828;color:#fff}.go-gray{background:#546E7A;color:#fff}.go-light{background:#fff;border:1px solid #cfd8dc!important;color:#263238}.go-orange{background:#E65100;color:#fff}
    .go-week-table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}.go-week-table th{position:static;background:#1565C0;color:#fff;text-align:left;padding:8px;border-right:1px solid rgba(255,255,255,.2)}.go-week-table td{padding:8px;border-bottom:1px solid #e5eaf0;text-align:left;height:auto;white-space:normal}.go-week-table tr:hover td{background:#eef6ff!important}
    .go-input{width:100%;padding:9px 10px;border:1px solid #cfd8dc;border-radius:7px;font-size:13px}.go-muted{color:#607d8b;font-size:12px}.go-box{background:#f7fafc;border:1px solid #dbe4ec;border-radius:9px;padding:11px;margin:8px 0;word-break:break-word}
    .go-chip{display:inline-block;background:#eef6ff;border:1px solid #90caf9;border-radius:999px;padding:3px 8px;font-size:11px;margin:2px;color:#0d47a1;font-weight:800}
  `;
  document.head.appendChild(css);
  document.body.classList.add('go-desktop-native');

  let currentBaseDir = '';
  let currentArchive = '';
  let dirty = false;
  let suppressDirty = false;

  function setDirty(v = true) {
    if (suppressDirty) return;
    dirty = !!v;
    document.body.classList.toggle('go-unsaved', dirty);
    if (dirty) status('Modifiche non salvate — premi Salva');
  }
  window.addEventListener('go-native-loaded-state', () => { dirty = false; document.body.classList.remove('go-unsaved'); });
  document.addEventListener('input', (e) => { if (!e.target.closest('#go-native-bar,.go-modal-backdrop')) setDirty(true); }, true);
  document.addEventListener('change', (e) => { if (!e.target.closest('#go-native-bar,.go-modal-backdrop')) setDirty(true); }, true);

  function status(msg) {
    const el = document.getElementById('go-native-status');
    if (el) el.textContent = msg;
    try { const n = document.getElementById('notif'); if (n) { n.textContent = msg; n.style.display='flex'; setTimeout(()=>{ n.style.display='none'; }, 3200); } } catch (_) {}
  }
  function fail(prefix, res) { const msg = (res && res.message) ? res.message : 'operazione non riuscita'; showMessage(prefix, msg); status(prefix + ': errore'); }
  async function run(label, fn) { try { status(label + '...'); return await fn(); } catch (err) { const msg = err && err.message ? err.message : String(err); showMessage(label + ' — errore', msg); status(label + ' — errore'); return { ok:false, message:msg }; } }
  function mondayOf(date) { const d = new Date(date); const dow = d.getDay() || 7; d.setDate(d.getDate() - (dow - 1)); return d.toISOString().slice(0, 10); }
  function plusDays(iso, days) { const d = iso ? new Date(iso + 'T00:00:00') : new Date(); d.setDate(d.getDate() + days); return mondayOf(d); }
  function fmtDateTime(iso) { if (!iso) return ''; try { return new Date(iso).toLocaleString('it-IT'); } catch (_) { return iso; } }
  function currentWeekStart() { try { const el=document.getElementById('wkstart'); if (el && el.value) return el.value; if (typeof D !== 'undefined' && D.week_start) return D.week_start; } catch (_) {} return ''; }
  function setWeekStart(iso) { try { if (typeof D !== 'undefined') D.week_start = iso; window.D = D; const el=document.getElementById('wkstart'); if (el) el.value = iso; if (typeof updateWkLbl === 'function') updateWkLbl(); if (typeof buildTabs === 'function') buildTabs(); if (typeof setMod === 'function') setMod(); setDirty(true); } catch (_) {} }

  function closeModal() { const old=document.querySelector('.go-modal-backdrop'); if (old) old.remove(); }
  function showModal(title, contentBuilder, footerBuilder) {
    closeModal();
    const bd=document.createElement('div'); bd.className='go-modal-backdrop';
    const m=document.createElement('div'); m.className='go-modal';
    const h=document.createElement('div'); h.className='go-modal-h';
    const ht=document.createElement('div'); ht.textContent=title;
    const x=document.createElement('button'); x.className='go-modal-x'; x.textContent='×'; x.onclick=closeModal;
    h.appendChild(ht); h.appendChild(x);
    const b=document.createElement('div'); b.className='go-modal-b';
    const f=document.createElement('div'); f.className='go-modal-f';
    m.appendChild(h); m.appendChild(b); m.appendChild(f); bd.appendChild(m); document.body.appendChild(bd);
    if (contentBuilder) contentBuilder(b);
    if (footerBuilder) footerBuilder(f); else { const btn=document.createElement('button'); btn.className='go-light'; btn.textContent='Chiudi'; btn.onclick=closeModal; f.appendChild(btn); }
    return { backdrop:bd, body:b, footer:f };
  }
  function showMessage(title, msg) { showModal(title, b => { const p=document.createElement('div'); p.textContent=msg; b.appendChild(p); }); }

  function confirmModal(title, msg, actions) {
    return new Promise(resolve => {
      showModal(title, b => { const p=document.createElement('div'); p.innerHTML=msg; b.appendChild(p); }, f => {
        actions.forEach(a => { const btn=document.createElement('button'); btn.className=a.className || 'go-light'; btn.textContent=a.text; btn.onclick=()=>{ closeModal(); resolve(a.value); }; f.appendChild(btn); });
      });
    });
  }
  async function guardUnsaved() {
    if (!dirty) return true;
    const choice = await confirmModal('Modifiche non salvate', 'Hai modifiche non salvate. Vuoi salvare prima di continuare?', [
      { text:'Annulla', value:'cancel', className:'go-light' },
      { text:'Continua senza salvare', value:'continue', className:'go-gray' },
      { text:'Salva e continua', value:'save', className:'go-green' }
    ]);
    if (choice === 'cancel') return false;
    if (choice === 'save') { const res = await saveOrari(); return !!res?.ok; }
    return true;
  }
  function askDateModal(title, message, defaultIso, onOk) {
    showModal(title, b => {
      const info=document.createElement('div'); info.textContent=message || '';
      const box=document.createElement('div'); box.className='go-box';
      const label=document.createElement('div'); label.textContent='Lunedì settimana'; label.style.fontWeight='900'; label.style.marginBottom='6px';
      const inp=document.createElement('input'); inp.type='date'; inp.className='go-input'; inp.value=defaultIso || mondayOf(new Date()); inp.id='go-date-input';
      const hint=document.createElement('div'); hint.className='go-muted'; hint.textContent='Puoi scegliere anche un giorno diverso: il programma lo riporta al lunedì della settimana.'; hint.style.marginTop='6px';
      box.appendChild(label); box.appendChild(inp); box.appendChild(hint); b.appendChild(info); b.appendChild(box); setTimeout(()=>inp.focus(),50);
    }, f => {
      const cancel=document.createElement('button'); cancel.className='go-light'; cancel.textContent='Annulla'; cancel.onclick=closeModal;
      const ok=document.createElement('button'); ok.className='go-primary'; ok.textContent='Conferma';
      ok.onclick=()=>{ const raw=document.getElementById('go-date-input')?.value; if (!raw) return showMessage('Data mancante','Scegli una data.'); const d=new Date(raw+'T00:00:00'); if (Number.isNaN(d.getTime())) return showMessage('Data non valida','Usa una data valida.'); closeModal(); onOk(mondayOf(raw+'T00:00:00')); };
      f.appendChild(cancel); f.appendChild(ok);
    });
  }

  async function saveOrari() {
    const wk = currentWeekStart();
    if (!wk) { askDateModal('Prima salva: scegli settimana', 'Manca la data della settimana. Scegli il lunedì, poi il programma salva DB + settimana.', mondayOf(new Date()), async iso => { setWeekStart(iso); await saveOrari(); }); return { ok:false, message:'data mancante' }; }
    const res = await run('Salvataggio', () => ipcRenderer.invoke('desktop:saveCompleteFromPage'));
    if (res.ok) { dirty=false; document.body.classList.remove('go-unsaved'); currentBaseDir=res.baseDir||currentBaseDir; currentArchive=res.archiveFile||currentArchive; status('Salvato: DB + settimana ' + res.week_start + ' — ' + (currentArchive || currentBaseDir || '')); }
    else fail('Salvataggio', res);
    return res;
  }
  async function newArchive() { if (!(await guardUnsaved())) return; const res=await run('Nuovo archivio',()=>ipcRenderer.invoke('desktop:newArchive')); if(res.ok){dirty=false;currentArchive=res.archiveFile;currentBaseDir=res.baseDir;status('Nuovo archivio: '+currentArchive);} else if(!res.canceled) fail('Nuovo archivio',res); }
  async function openArchive() { if (!(await guardUnsaved())) return; const res=await run('Apri archivio',()=>ipcRenderer.invoke('desktop:openArchive')); if(res.ok){dirty=false;currentArchive=res.archiveFile;currentBaseDir=res.baseDir;status(res.loaded?'Archivio aperto: '+currentArchive:'Archivio aperto vuoto: '+currentArchive);} else if(!res.canceled) fail('Apri archivio',res); }
  async function saveAs() { const res=await run('Salva con nome',()=>ipcRenderer.invoke('desktop:saveArchiveAsFromPage')); if(res.ok){dirty=false;currentArchive=res.archiveFile;currentBaseDir=res.baseDir;status('Archivio salvato con nome: '+currentArchive);} else if(!res.canceled) fail('Salva con nome',res); }
  async function openRecent() {
    const res=await run('Apri recenti',()=>ipcRenderer.invoke('desktop:listRecentArchives'));
    if(!res.ok) return fail('Apri recenti',res);
    showModal('Apri recenti', b => {
      if(!res.recent?.length){b.textContent='Nessun archivio recente.';return;}
      const grid=document.createElement('div'); grid.className='go-file-grid';
      res.recent.forEach(r=>{ const btn=document.createElement('button'); btn.className='go-file-item'; btn.innerHTML=`<div><strong>${r.label}</strong><br><span>${r.file}</span><br><span>${fmtDateTime(r.updated_at)}</span></div><div>Apri</div>`; btn.onclick=async()=>{ if(!(await guardUnsaved())) return; closeModal(); const out=await run('Apri recente',()=>ipcRenderer.invoke('desktop:openRecentArchive',r.file)); if(out.ok){dirty=false;currentArchive=out.archiveFile;currentBaseDir=out.baseDir;status('Archivio aperto: '+currentArchive);} else fail('Apri recente',out); }; grid.appendChild(btn); });
      b.appendChild(grid);
    });
  }
  async function chooseFolder() { if (!(await guardUnsaved())) return; const res=await run('Scelta cartella lavoro',()=>ipcRenderer.invoke('desktop:chooseBaseFolder')); if(res.canceled) return status('Cartella non cambiata: '+(currentBaseDir||'')); if(res.ok){currentBaseDir=res.baseDir;currentArchive=res.archiveFile;status('Cartella lavoro: '+currentBaseDir); const loaded=await ipcRenderer.invoke('desktop:autoLoadLast'); if(loaded?.ok){dirty=false;status(loaded.type==='week'?'Cartella impostata. Caricata ultima settimana: '+loaded.week_start:'Cartella impostata. Caricato DB Master salvato.');}} else fail('Scelta cartella',res); }
  async function newBlankWeek() { if (!(await guardUnsaved())) return; const cur=currentWeekStart(); const nextDefault=cur?plusDays(cur,7):mondayOf(new Date()); askDateModal('Nuova settimana','Mantiene DB, dipendenti, calendario, regole e reparti. Svuota solo gli orari della settimana.',nextDefault,async wk=>{ const res=await run('Nuova settimana',()=>ipcRenderer.invoke('desktop:startBlankWeek',wk)); if(res.ok){dirty=true;status('Nuova settimana: '+res.week_start+'. DB mantenuto. Premi Salva quando finisci.');} else fail('Nuova settimana',res); }); }
  async function copyWeek() { if (!(await guardUnsaved())) return; const cur=currentWeekStart(); if(!cur) return showMessage('Copia settimana','Non c’è una settimana corrente da copiare. Prima caricane una dall’archivio o imposta una data.'); askDateModal('Copia settimana','Copia gli orari della settimana aperta su una nuova data. Poi potrai modificarli e salvarli.',plusDays(cur,7),async wk=>{ const res=await run('Copia settimana',()=>ipcRenderer.invoke('desktop:copyCurrentWeekToDate',wk)); if(res.ok){dirty=true;status('Settimana copiata su '+res.week_start+'. Premi Salva per archiviarla.');} else fail('Copia settimana',res); }); }

  async function archiveWeeks() {
    if (!(await guardUnsaved())) return;
    const list=await run('Lettura settimane salvate',()=>ipcRenderer.invoke('desktop:listWeeks'));
    if(!list.ok) return fail('Archivio settimane',list);
    showModal('Apri settimana salvata', b => {
      if(!list.weeks?.length){b.textContent='Nessuna settimana salvata in questo archivio.';return;}
      const hint=document.createElement('div'); hint.className='go-muted'; hint.textContent='Scegli una settimana. Puoi caricare, duplicare, rinominare, eliminare o esportare il JSON.'; b.appendChild(hint);
      const table=document.createElement('table'); table.className='go-week-table';
      const thead=document.createElement('thead'); thead.innerHTML='<tr><th>Settimana</th><th>Nome</th><th>Ultimo salvataggio</th><th>Azioni</th></tr>';
      const tb=document.createElement('tbody');
      list.weeks.forEach(w=>{
        const tr=document.createElement('tr');
        const td1=document.createElement('td'); td1.textContent=w.week_start||'';
        const td2=document.createElement('td'); td2.textContent=w.label||w.week_start||'';
        const td3=document.createElement('td'); td3.textContent=fmtDateTime(w.updated_at);
        const td4=document.createElement('td'); td4.style.display='flex'; td4.style.gap='5px'; td4.style.flexWrap='wrap';
        const mk=(txt,cls,fn)=>{const btn=document.createElement('button');btn.className='go-action '+cls;btn.textContent=txt;btn.onclick=fn;return btn;};
        td4.appendChild(mk('Carica','go-primary',async()=>{ closeModal(); const res=await run('Caricamento settimana',()=>ipcRenderer.invoke('desktop:loadWeekToPage',w.week_start)); if(res.ok){dirty=false;status('Caricata settimana: '+res.week_start);} else fail('Caricamento settimana',res); }));
        td4.appendChild(mk('Duplica','go-gray',async()=>{ askDateModal('Duplica settimana','Scegli la nuova data dove copiare questa settimana.',plusDays(w.week_start,7),async wk=>{ closeModal(); const res=await run('Duplica settimana',()=>ipcRenderer.invoke('desktop:duplicateSavedWeekToDate',w.week_start,wk)); if(res.ok){dirty=true;status('Settimana duplicata su '+wk+'. Premi Salva.');} else fail('Duplica settimana',res); }); }));
        td4.appendChild(mk('Rinomina','go-gray',async()=>{ const label=prompt('Nuovo nome settimana:',w.label||w.week_start); if(label===null)return; const res=await run('Rinomina',()=>ipcRenderer.invoke('desktop:renameWeek',w.week_start,label)); if(res.ok){closeModal(); await archiveWeeks();} else fail('Rinomina',res); }));
        td4.appendChild(mk('Export','go-orange',async()=>{ const res=await run('Export JSON',()=>ipcRenderer.invoke('desktop:exportWeekJson',w.week_start)); if(res.ok) showMessage('Export creato',res.file); else fail('Export JSON',res); }));
        td4.appendChild(mk('Elimina','go-red',async()=>{ const ok=confirm('Eliminare la settimana '+w.week_start+'? Verrà creato un backup prima.'); if(!ok)return; const res=await run('Elimina settimana',()=>ipcRenderer.invoke('desktop:deleteWeek',w.week_start)); if(res.ok){closeModal(); await archiveWeeks();} else fail('Elimina settimana',res); }));
        tr.appendChild(td1);tr.appendChild(td2);tr.appendChild(td3);tr.appendChild(td4);tb.appendChild(tr);
      });
      table.appendChild(thead); table.appendChild(tb); b.appendChild(table);
    });
  }

  function importSummaryHtml(res) {
    const rows = (res.results || []).map(r => `<tr><td>${(r.file||'').split(/[\\/]/).pop()}</td><td>${r.ok?'✅':'❌'}</td><td>${r.message || ''}</td></tr>`).join('');
    return `<div class="go-box"><strong>Importati:</strong> ${res.imported_files || 0}/${res.total_files || 0} file<br><strong>Settimane:</strong> ${res.weeks || 0}<br><strong>DB Master:</strong> ${res.masters || 0}<br><strong>Archivio:</strong> ${res.archiveFile || ''}</div>` + (rows ? `<table class="go-week-table"><thead><tr><th>File</th><th>Esito</th><th>Nota</th></tr></thead><tbody>${rows}</tbody></table>` : '');
  }
  async function importOldFiles() {
    if (!(await guardUnsaved())) return;
    const res = await run('Import vecchi salvataggi', () => ipcRenderer.invoke('desktop:importLegacyFiles'));
    if (res.ok) { dirty=false; document.body.classList.remove('go-unsaved'); showModal('Import vecchi salvataggi completato', b=>{ b.innerHTML = importSummaryHtml(res); }); status('Importati vecchi salvataggi: '+(res.imported_files||0)+' file, '+(res.weeks||0)+' settimane.'); }
    else if(!res.canceled) fail('Import vecchi salvataggi', res);
  }
  async function importOldFolder() {
    if (!(await guardUnsaved())) return;
    const res = await run('Import cartella vecchi salvataggi', () => ipcRenderer.invoke('desktop:importLegacyFolder'));
    if (res.ok) { dirty=false; document.body.classList.remove('go-unsaved'); showModal('Import cartella completato', b=>{ b.innerHTML = importSummaryHtml(res); }); status('Import cartella completato: '+(res.imported_files||0)+' file, '+(res.weeks||0)+' settimane.'); }
    else if(!res.canceled) fail('Import cartella vecchi salvataggi', res);
  }
  async function backup() { const res=await run('Backup',()=>ipcRenderer.invoke('desktop:backupManual','manuale')); if(res.ok) status('Backup creato: '+(res.file||'backup')); else fail('Backup',res); }
  async function restoreBackup() { if (!(await guardUnsaved())) return; const res=await run('Lista backup',()=>ipcRenderer.invoke('desktop:listBackups')); if(!res.ok)return fail('Backup',res); showModal('Ripristina backup', b=>{ if(!res.backups?.length){b.textContent='Nessun backup trovato.';return;} const table=document.createElement('table'); table.className='go-week-table'; table.innerHTML='<thead><tr><th>Backup</th><th>Data</th><th>Azione</th></tr></thead>'; const tb=document.createElement('tbody'); res.backups.forEach(x=>{ const tr=document.createElement('tr'); const td1=document.createElement('td'); td1.textContent=x.name; const td2=document.createElement('td'); td2.textContent=fmtDateTime(x.created_at); const td3=document.createElement('td'); const btn=document.createElement('button'); btn.className='go-action go-red'; btn.textContent='Ripristina'; btn.onclick=async()=>{ const ok=confirm('Ripristinare questo backup? Il programma crea prima una copia dello stato attuale.'); if(!ok)return; closeModal(); const out=await run('Ripristino backup',()=>ipcRenderer.invoke('desktop:restoreBackup',x.file)); if(out.ok){dirty=false;status('Backup ripristinato.');} else fail('Ripristino backup',out); }; td3.appendChild(btn); tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3); tb.appendChild(tr); }); table.appendChild(tb); b.appendChild(table); }); }
  async function prepareSolver() { const res=await run('File Solver/Colab',()=>ipcRenderer.invoke('desktop:prepareSolverInputFromPage')); if(res.ok) showMessage('File Solver/Colab creato',res.file); else fail('File Solver/Colab',res); }
  async function exportPdf() { const res=await run('Export PDF',()=>ipcRenderer.invoke('desktop:exportCurrentPdf')); if(res.ok) showMessage('PDF creato',res.file); else fail('Export PDF',res); }
  async function openFolder() { const res=await run('Apertura cartella lavoro',()=>ipcRenderer.invoke('desktop:openBaseFolder')); if(res.ok) status('Cartella lavoro: '+res.baseDir); }
  async function resetWeekKeepDb() { if (!(await guardUnsaved())) return; const wk=currentWeekStart(); if(!wk) return showMessage('Reset settimana','Manca la data settimana. Imposta prima la settimana corrente.'); showModal('Reset settimana corrente', b=>{ const p=document.createElement('div'); p.innerHTML='<strong>Questa operazione svuota solo gli orari della settimana aperta.</strong><br>DB, dipendenti, regole, calendario, reparti e richieste restano salvati.'; const box=document.createElement('div'); box.className='go-box'; box.textContent='Settimana: '+wk; b.appendChild(p); b.appendChild(box); }, f=>{ const cancel=document.createElement('button'); cancel.className='go-light'; cancel.textContent='Annulla'; cancel.onclick=closeModal; const ok=document.createElement('button'); ok.className='go-red'; ok.textContent='Reset settimana'; ok.onclick=async()=>{ closeModal(); const res=await run('Reset settimana',()=>ipcRenderer.invoke('desktop:startBlankWeek',wk)); if(res.ok){dirty=true;status('Settimana resettata: DB mantenuto, orari vuoti. Premi Salva quando finisci.');} else fail('Reset settimana',res); }; f.appendChild(cancel); f.appendChild(ok); }); }

  function fileMenu() {
    const item=(title,desc,fn,danger=false)=>{ const b=document.createElement('button'); b.className='go-file-item'+(danger?' go-file-danger':''); b.innerHTML=`<div><strong>${title}</strong><br><span>${desc}</span></div><div>›</div>`; b.onclick=async()=>{ closeModal(); await fn(); }; return b; };
    showModal('File', body=>{
      const box=document.createElement('div'); box.className='go-box'; box.innerHTML='<strong>Archivio:</strong> '+(currentArchive||'non letto')+'<br><strong>Cartella:</strong> '+(currentBaseDir||'non letta')+'<br><span class="go-chip">Ctrl+S salva</span><span class="go-chip">Autosave 60 sec</span><span class="go-chip">Backup prima delle operazioni critiche</span>'; body.appendChild(box);
      let s0=document.createElement('div');s0.className='go-file-section';s0.textContent='Archivio stile Excel';body.appendChild(s0); let g0=document.createElement('div');g0.className='go-file-grid';
      g0.appendChild(item('🆕 Nuovo archivio','Crea un nuovo file archivio .pvdb.',newArchive));
      g0.appendChild(item('📂 Apri archivio','Apri un archivio .pvdb già esistente.',openArchive));
      g0.appendChild(item('🕘 Apri recenti','Scegli uno degli ultimi archivi usati.',openRecent));
      g0.appendChild(item('💾 Salva','Salva DB, calendario, regole e settimana aperta.',saveOrari));
      g0.appendChild(item('💽 Salva con nome','Crea una copia dell’intero archivio con altro nome.',saveAs)); body.appendChild(g0);
      let sImp=document.createElement('div');sImp.className='go-file-section';sImp.textContent='Import vecchi salvataggi';body.appendChild(sImp); let gImp=document.createElement('div');gImp.className='go-file-grid';
      gImp.appendChild(item('📥 Importa vecchi file JSON','Carica master_*.json, db_master.json, orario_*.json o vecchi .pvdb senza ricominciare da zero.',importOldFiles));
      gImp.appendChild(item('📦 Importa cartella vecchi salvataggi','Scansiona una cartella e importa tutti i JSON/PVDB trovati.',importOldFolder)); body.appendChild(gImp);
      let s1=document.createElement('div');s1.className='go-file-section';s1.textContent='Settimane';body.appendChild(s1); let g1=document.createElement('div');g1.className='go-file-grid';
      g1.appendChild(item('📚 Apri settimana salvata','Carica una settimana già archiviata.',archiveWeeks));
      g1.appendChild(item('🆕 Nuova settimana','Mantiene DB/regole e crea settimana vuota.',newBlankWeek));
      g1.appendChild(item('📋 Copia settimana','Duplica la settimana aperta su nuova data.',copyWeek));
      g1.appendChild(item('♻ Reset settimana corrente','Svuota solo gli orari. DB e regole restano.',resetWeekKeepDb,true)); body.appendChild(g1);
      let s2=document.createElement('div');s2.className='go-file-section';s2.textContent='Sicurezza e output';body.appendChild(s2); let g2=document.createElement('div');g2.className='go-file-grid';
      g2.appendChild(item('🛟 Backup manuale','Crea una copia di sicurezza.',backup));
      g2.appendChild(item('🧯 Ripristina backup','Torna a una copia precedente.',restoreBackup,true));
      g2.appendChild(item('📁 Cambia cartella archivio','Scegli o crea un’altra cartella di lavoro.',chooseFolder));
      g2.appendChild(item('📂 Apri cartella archivio','Apre la cartella fisica dei salvataggi.',openFolder));
      g2.appendChild(item('🧠 Prepara file Solver/Colab','Crea JSON per solver o Colab.',prepareSolver));
      g2.appendChild(item('📄 Esporta PDF schermata','Crea PDF della schermata corrente.',exportPdf)); body.appendChild(g2);
    });
  }
  function addBar() {
    if(document.getElementById('go-native-bar')) return;
    const bar=document.createElement('div'); bar.id='go-native-bar';
    const title=document.createElement('div'); title.className='go-title'; title.textContent='🟢 Gestione Orari PV v0.15'; bar.appendChild(title);
    const addButton=(text,cls,handler,titleText)=>{const b=document.createElement('button');b.textContent=text;b.className=cls;if(titleText)b.title=titleText;b.addEventListener('click',handler);bar.appendChild(b);};
    addButton('📁 File','go-b-file',fileMenu,'Menu principale stile Excel.');
    addButton('💾 Salva','go-b-save',saveOrari,'Salva tutto. Ctrl+S.');
    addButton('📚 Apri settimana','go-b-open',archiveWeeks,'Carica una settimana salvata.');
    addButton('🆕 Nuova settimana','go-b-week',newBlankWeek,'Nuova settimana mantenendo DB/regole.');
    const st=document.createElement('div'); st.id='go-native-status'; st.textContent='Caricamento archivio locale...'; bar.appendChild(st); document.body.prepend(bar);
  }
  addBar(); setTimeout(addBar,700);

  setTimeout(async()=>{ try{ const paths=await ipcRenderer.invoke('desktop:getPaths'); if(paths?.ok){ currentBaseDir=paths.baseDir||''; currentArchive=paths.archiveFile||''; status('Archivio: '+(currentArchive||currentBaseDir)); } }catch(_){} },800);
  setTimeout(async()=>{ try{ suppressDirty=true; const res=await ipcRenderer.invoke('desktop:autoLoadLast'); suppressDirty=false; if(res?.ok){dirty=false;document.body.classList.remove('go-unsaved');currentBaseDir=res.baseDir||currentBaseDir;currentArchive=res.archiveFile||currentArchive;if(res.type==='week')status('Auto-caricata ultima settimana: '+res.week_start+' — '+currentArchive);else status('Auto-caricato DB Master — '+currentArchive);} else if(res?.baseDir){currentBaseDir=res.baseDir;currentArchive=res.archiveFile||currentArchive;status('Nessun dato salvato. Compila DB/orari e premi Salva. Archivio: '+currentArchive);} }catch(_){suppressDirty=false;} },1600);
  setInterval(async()=>{ try{ if(!currentWeekStart() || document.hidden) return; const res=await ipcRenderer.invoke('desktop:autosaveFromPage'); if(res?.ok && dirty){ dirty=false; document.body.classList.remove('go-unsaved'); status('Autosave eseguito: '+new Date().toLocaleTimeString('it-IT')); } }catch(_){} },60000);

  ipcRenderer.on('go-menu-action', async (_event, action) => {
    if(action==='save') return saveOrari();
    if(action==='new-archive') return newArchive();
    if(action==='open-archive') return openArchive();
    if(action==='import-old-files') return importOldFiles();
    if(action==='import-old-folder') return importOldFolder();
    if(action==='save-as') return saveAs();
    if(action==='new-week') return newBlankWeek();
    if(action==='open-week') return archiveWeeks();
    if(action==='copy-week') return copyWeek();
    if(action==='choose-folder') return chooseFolder();
    if(action==='open-folder') return openFolder();
    if(action==='backup') return backup();
    if(action==='restore-backup') return restoreBackup();
    if(action==='solver') return prepareSolver();
    if(action==='reset-week') return resetWeekKeepDb();
    if(action==='export-pdf') return exportPdf();
    if(action==='auto-load'){ suppressDirty=true; const res=await ipcRenderer.invoke('desktop:autoLoadLast'); suppressDirty=false; if(res?.ok){dirty=false;document.body.classList.remove('go-unsaved');status('Archivio aperto: '+(res.archiveFile||''));} }
  });
  document.addEventListener('keydown', e=>{ if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='s'){ e.preventDefault(); saveOrari(); } });
});
