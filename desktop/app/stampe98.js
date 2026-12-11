/* Stampe (collaudo 11/12, T-270): una sola finestra «Stampa e PDF», chiara e coerente con l'interfaccia.
 * Prima: due pulsanti colorati per ogni voce (Stampa + PDF), con 9 colori diversi. Il pulsante PDF apriva comunque
 * la stessa anteprima di stampa (si sceglie «Salva come PDF»), quindi era un doppione.
 * Ora c'è una riga per ogni documento con un solo pulsante «Apri anteprima». Dall'anteprima si stampa o si salva il PDF.
 * Le funzioni che preparano i documenti restano quelle di sempre (index.html: stampa*, apriStampaCalendarioAvanzata,
 * apriReportPresenze). Elenco completo delle stampe del programma: docs/STAMPE.md. */
(function(root){
'use strict';
if(typeof document==='undefined')return;
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato','Domenica'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st=()=>typeof D!=='undefined'?D:root.D;
const call=(fn,...a)=>{const f=root[fn];if(typeof f!=='function'){root.alert?.('Stampa non disponibile in questa finestra.');return;}return f(...a);};
// [id, gruppo, titolo, descrizione, controllo, azione(valore)]
const ITEMS=[
 ['settimana','Orario della settimana','Tutti i giorni','Un foglio per giorno, in un unico documento (A4 orizzontale).',null,()=>call('stampaSettimana')],
 ['giorno','Orario della settimana','Un giorno','Foglio del giorno scelto, con turni, note e orari.','day',v=>call('stampaSingoloGiorno',v)],
 ['riepilogo','Orario della settimana','Riepilogo della settimana','Ore per persona e per giorno, totali e differenze dalle ore dovute.',null,()=>call('stampaRiepilogo')],
 ['note','Orario della settimana','Note dei turni','Le note scritte nei turni della settimana.',null,()=>call('stampaNoteTab')],
 ['prod','Orario della settimana','Produttività','Budget, ore, produttività €/h e presidio della settimana.',null,()=>call('stampaProd')],
 ['cal','Persone','Calendario ferie e assenze','Periodo a scelta, tutto il negozio o una persona, tipi di assenza da includere.',null,()=>call('apriStampaCalendarioAvanzata')],
 ['caldip','Persone','Riepilogo assenze di una persona','Tutte le assenze dell’anno della persona scelta.','person',v=>call('stampaCalendarioDipendente',v)],
 ['presenze','Persone','Presenze e festività','Report presenze, festività lavorate e domeniche.',null,()=>call('apriReportPresenze')],
 ['db','Persone','Anagrafica dipendenti','Elenco con contratto, reparto e impostazioni di ogni persona.',null,()=>call('stampaDB')]];
function control(kind){const S=st()||{};
 if(kind==='day'){const wd=new Date().getDay(),i=wd===0?6:wd-1;return `<select data-p98v aria-label="Giorno da stampare">${DAYS.map((g,j)=>`<option value="${g}"${j===i?' selected':''}>${DAY_LONG[j]}</option>`).join('')}</select>`;}
 if(kind==='person'){const ns=Object.keys(S.turni_db||{}).sort((a,b)=>a.localeCompare(b,'it'));return ns.length?`<select data-p98v aria-label="Persona">${ns.map(n=>`<option>${esc(n)}</option>`).join('')}</select>`:'<span class="u-muted">nessuna persona</span>';}
 return '';}
function open(){
 document.getElementById('p98-dialog')?.remove();
 const dlg=document.createElement('dialog');dlg.id='p98-dialog';dlg.className='p98';dlg.setAttribute('aria-labelledby','p98-title');
 const lbl=document.getElementById('wklbl')?.textContent||st()?.week_start||'';
 const groups=[...new Set(ITEMS.map(x=>x[1]))];
 dlg.innerHTML=`<div class="p98-head"><h2 id="p98-title">Stampa e PDF</h2><button type="button" class="ds-btn link" data-p98x aria-label="Chiudi">Chiudi</button></div>
 <p class="p98-sub">Settimana <b>${esc(lbl)}</b>. «Apri anteprima» mostra il documento: da lì premi <b>Stampa</b>, oppure scegli <b>Salva come PDF</b> come stampante.</p>
 ${groups.map(g=>`<h3>${esc(g)}</h3><div class="p98-list">${ITEMS.filter(x=>x[1]===g).map(([id,,t,d,k])=>`<div class="p98-row" data-p98="${id}"><div class="p98-txt"><b>${esc(t)}</b><small>${esc(d)}</small></div><div class="p98-ctl">${k?control(k):''}<button type="button" class="ds-btn" data-p98go>Apri anteprima</button></div></div>`).join('')}</div>`).join('')}
 <p class="u-note p98-foot">Altre esportazioni: Report e storico › Esporta (Excel e CSV), Verifica e pubblica › CSV Zucchetti, Excel unico del negozio.</p>`;
 document.body.append(dlg);
 dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('[data-p98x]')){dlg.close();dlg.remove();return;}
  const b=e.target.closest('[data-p98go]');if(!b)return;const row=b.closest('[data-p98]'),it=ITEMS.find(x=>x[0]===row.dataset.p98),v=row.querySelector('[data-p98v]')?.value;
  dlg.close();dlg.remove();it[5](v);});
 dlg.addEventListener('close',()=>dlg.remove());
 dlg.showModal();return dlg;}
// Anagrafica: prima la stampa copiava la schermata (con pulsanti Modifica, frecce, «Nuovo dipendente»).
// Ora è una tabella pulita costruita dai dati.
function stampaAnagrafica(){const S=st()||{},db=S.turni_db||{};
 const ord=(Array.isArray(S._dipOrdine)?S._dipOrdine.filter(n=>db[n]):[]).concat(Object.keys(db).filter(n=>!(S._dipOrdine||[]).includes(n)));
 const GG=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],h=v=>v==null||v===''?'—':esc(String(v).replace('.',','));
 const rows=ord.map(n=>{const t=db[n]||{},gl=t.giorni_lav_contratto>0?t.giorni_lav_contratto:7-(t.riposi_min??2);
  const note=[t.indennita_cassa?'cassa':'',t.chiavi_apertura?'chiavi apertura':'',t.chiavi_chiusura?'chiavi chiusura':'',(t.off_days_fissi||[]).length?'riposo fisso '+(t.off_days_fissi||[]).join(', '):'',t.wk_disponibile===false?'no weekend':''].filter(Boolean).join(' · ');
  return `<tr><td>${esc(t.matricola||'—')}</td><td><b>${esc(t.cognome||t.nome||n)}</b></td><td>${esc(t.nome_dip||'')}</td><td>${esc(t.gruppo_presidio||'da assegnare')}</td><td class="n">${h(t.fte)} h</td><td class="n">${gl}</td><td class="n">${t.riposi_min??2}</td><td>${t.fless?'flessibile':'fisso'}</td><td>${esc(note)||'—'}</td></tr>`;}).join('');
 const causali=(S.causali||[]).map(c=>{const CB=typeof CAUSALE_BEHAVIOR!=="undefined"?CAUSALE_BEHAVIOR:{};const b=CB[c]||{ore:true,presidio:true};return `<tr><td>${esc(c)}</td><td>${b.ore?'sì':'no'}</td><td>${b.presidio?'sì':'no'}</td><td>${esc(b.tipo||'—')}</td></tr>`;}).join('');
 const css='<style>.p98t{border-collapse:collapse;width:100%;font-size:11px;margin:0 0 6mm}.p98t th,.p98t td{border:1px solid #c9d6e2;padding:3px 5px;text-align:left}.p98t th{background:#eef3f8}.p98t .n{text-align:right}</style>';
 const body=(root._printToolbar?root._printToolbar('Anagrafica dipendenti'):'')+css
  +`<div class="ptitle">Anagrafica dipendenti <span class="psubtitle">${ord.length} persone</span></div><div style="padding:0 8mm">`
  +`<table class="p98t"><thead><tr><th>Matricola</th><th>Cognome</th><th>Nome</th><th>Reparto</th><th>Ore contratto</th><th>Giorni/sett.</th><th>Riposi min.</th><th>Orario</th><th>Note</th></tr></thead><tbody>${rows||'<tr><td colspan="9">Nessuna persona</td></tr>'}</tbody></table>`
  +(causali?`<h3 style="font-size:13px">Causali</h3><table class="p98t"><thead><tr><th>Causale</th><th>Conta ore</th><th>Conta presidio</th><th>Tipo</th></tr></thead><tbody>${causali}</tbody></table>`:'')+'</div>';
 return call('_openWin','Anagrafica dipendenti',body);}
root.stampaDB=stampaAnagrafica;
root.apriMenuStampa=open;
root.GOPVStampe={open,ITEMS:ITEMS.map(x=>({id:x[0],gruppo:x[1],titolo:x[2]}))};
if(!document.getElementById('p98-css')){const s=document.createElement('style');s.id='p98-css';s.textContent=`
dialog.p98{width:min(760px,94vw);max-height:88vh;overflow:auto;border:1px solid #c9d6e2;border-radius:12px;padding:18px 20px;color:#18324a;font:inherit}
dialog.p98::backdrop{background:rgba(20,35,50,.45)}
.p98-head{display:flex;align-items:center;justify-content:space-between}.p98-head h2{margin:0;font-size:1.25em}
.p98-sub{margin:6px 0 4px;color:#3d566e}.p98 h3{margin:14px 0 6px;font-size:.85em;text-transform:uppercase;letter-spacing:.04em;color:#56708a}
.p98-list{border:1px solid #dbe4ec;border-radius:10px;overflow:hidden}
.p98-row{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 12px;border-top:1px solid #e8eef3}.p98-row:first-child{border-top:0}
.p98-row:hover{background:#f5f9fc}.p98-txt{display:flex;flex-direction:column;min-width:0}.p98-txt small{color:#56708a}
.p98-ctl{display:flex;gap:8px;align-items:center;flex:none}.p98-ctl select{padding:5px 8px;border:1px solid #c9d6e2;border-radius:6px;max-width:220px}
.p98-foot{margin-top:12px}
/* finestra «Report calendario ferie» (index.html): stessi colori del programma */
#cal-print-overlay>div>div:first-child{background:#20364d!important}
#cal-print-overlay input[type=radio],#cal-print-overlay input[type=checkbox]{accent-color:#1f5fbf!important}`;document.head.appendChild(s);}
})(typeof window!=='undefined'?window:globalThis);
