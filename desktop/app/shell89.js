/* Shell 89 — navigazione per aree (concept A, docs/CONCEPT_UI.md).
 * Sostituisce la barra a schede v68/ux76 (#tabs resta nel DOM, nascosta, per compatibilità).
 * Le voci chiamano le funzioni di navigazione esistenti (v68Show*): nessuna nuova logica di schermata.
 * Include: evidenza della voce attiva, menu comprimibile, ricerca Ctrl+K, impostazioni avanzate (tempo pieno).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state=()=>typeof D!=='undefined'?D:root.D;
// [area, [id, etichetta, icona, funzione, argomenti, pannelli che la rendono attiva]]
// T-182: icone tutte monocromatiche (prima metà emoji a colori e metà simboli); «Importa dati» sostituiva tutto il
// database senza dirlo: ora si chiama «Apri archivio dati…» e chiede conferma (gopvImportArchive).
// Revisione UX/UI 15/12 (blocco B, D-360): menu per AREE DI LAVORO (Home, Persone, Fabbisogno, Orari, Pubblicazione, Analisi,
// Impostazioni, Dati e sicurezza). Gli id delle voci restano quelli di prima (scorciatoie, test, Cerca); cambiano gruppo,
// etichetta e icona. Icone SVG monocromatiche (prima simboli Unicode che cambiavano con il font di Windows).
// UX ciclo 2 (16/12, D-371): 5 aree e 13 voci (prima 7 e 14). «Verifica e pubblica» sta in Orari (è il passo dopo la
// pianificazione); «Resoconto settimane» è una scheda di «Report e resoconto» ({menu:false}: resta in Cerca e nelle
// scorciatoie, non nel menu); Impostazioni e Dati e sicurezza sono una sola area.
// Revisione schede 19/12 (proposta approvata da Marco): «La settimana» = quello che si guarda ogni settimana, in ordine di
// lavoro (Prepara → Lavori → Genera → Pianificazione → Verifica); «Il negozio» = quello che si imposta una volta. Id delle
// voci invariati (scorciatoie, test, Cerca); nuove: prep (pagina p-prepara94) e lavori (p-lav101).
// D-449 (Marco 29/12: «ho una base e poi la settimana»): La settimana = cinque passi numerati; La base = quello che si imposta una
// volta; Archivio = quello che serve ogni tanto. Le voci {menu:false} restano in Cerca e nelle scorciatoie: si aprono dal passo che le
// contiene (also = pannelli che accendono la voce del menu).
const NAV=[
 ['',[['home','Home','home','v68ShowHome',[],['dashboard']]]],
 ['La settimana',[['giorni','Giorni e orari','1','gopvShowGiorni',[],['giorni449']],['lavori','Assenze e lavori','2','gopvShowLavori',[],['lav101'],{also:['ferie']}],['ore','Ore e copertura','3','gopvShowCopertura',[],['cop449']],
  ['prep','Crea l’orario','4','gopvPrepare94',[],['prepara94'],{also:['colab']}],['planning','Controlla e pubblica','5','gopvShowWeek',[],DAYS,{also:['controls']}],
  ['colab','Calcolo e risultato di Colab','cloud','v68ShowFinal',['colab'],['colab'],{menu:false}],['controls','Verifica e pubblica','check','v68ShowFinal',['controls'],['controls'],{menu:false}],['ferie','Ferie e assenze','away','v68ShowPeople',['ferie'],['ferie'],{menu:false}]]],
 ['La base',[['negozio','Negozio e orari','home','gopvOpenRules',['orari'],['rules'],{topic:['orari','negozio']}],['db','Dipendenti','users','v68ShowPeople',['db'],['db']],['reparti','Reparti','layers','gopvShowReparti',[],['rep393']],['rules','Regole','sliders','gopvShowRegole',[],['rules']],['prod','Budget e ingressi','euro','v68ShowDemand',['prod'],['prod']],['att','Lavori ricorrenti','catalog','gopvShowAttivita',[],['att100']]]],
 ['Archivio',[['cal330','Calendario annuale','calendar','gopvShowCalendar',[],['cal330']],['report','Report e resoconto','trend','v68ShowFinal',['report'],['report','pda','note','riep','res99']],['res99','Resoconto settimane','ledger','gopvShowResoconto',[],['res99'],{menu:false}],
  ['master','Excel unico del negozio','sheet','gopvShowMaster',[],['master98']],['backup','Backup e ripristino','shield','gopvShowBackup',[],['backup97']]]]];
// Icone (24×24, tratto 2, stile «linea»): disegnate qui, nessuna libreria esterna.
const ICONS={layers:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',prep:'<path d="M9 4h6v3H9z"/><path d="M15 5h3v16H6V5h3"/><path d="M9 13l2 2 4-4"/>',catalog:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
 away:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9.5 14.5l5 4M14.5 14.5l-5 4"/>',euro:'<path d="M18 6.5A7 7 0 1 0 18 17.5"/><path d="M4 10.5h10M4 13.5h10"/>',
 tasks:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2"/>',
 grid:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11M15 9v11"/>',cloud:'<path d="M7 18h10.5a4 4 0 0 0 .5-8 6 6 0 0 0-11.6 1.5A3.3 3.3 0 0 0 7 18z"/><path d="M12 11v5M10 14l2 2 2-2"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 10"/>',ledger:'<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7M9 8h3"/>',trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
 sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
 sheet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 9v12"/>',shield:'<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',side:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 10l-2 2 2 2"/>'};
function icon(k){if(/^\d$/.test(k))return `<b class="nav-n">${k}</b>`;return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" focusable="false">${ICONS[k]||''}</svg>`;}
const ITEMS=NAV.flatMap(([a,it])=>it.map(([id,label,ico,fn,args,panels,o])=>({area:a,id,label,ico,fn,args,panels,menu:!(o&&o.menu===false),also:o?.also||[],topic:o?.topic||null})));

// T-161: «Impostazioni» apre la scheda Negozio di Regole (dati del negozio e ore di un tempo pieno).
function openStore(){if(typeof root.gopvOpenRules==='function')return root.gopvOpenRules('negozio');return openSettings();}
/** T-182: apre un archivio (.orario, .json, .pvdb) che SOSTITUISCE tutti i dati: prima lo spiega e chiede conferma.
 * Il caricamento resta loadFile (index.html), che crea un backup «prima_import_json» prima di sostituire. */
function importArchive(){const msg='Apri archivio dati\n\nIl file scelto (.orario, .json o .pvdb) SOSTITUISCE tutti i dati del programma: dipendenti, regole, settimane e storico.\nPrima viene creato un backup automatico, recuperabile da «Backup e ripristino».\n\nPer aggiungere persone da Excel usa invece Dipendenti › Excel e reparti.\nPer il risultato di Colab usa Crea l’orario › Importa il risultato.';
 if(!root.GOPVDialog.gate(msg,{ok:'Scegli il file',danger:true},importArchive))return false;(root.v76ImportData||(()=>document.getElementById('fin')?.click()))();return true;}
function call(fn,args){const f=fn==='gopvSettings'?openSettings:fn==='gopvOpenStore'?openStore:fn==='gopvImportArchive'?importArchive:root[fn];if(typeof f==='function')return f(...(args||[]));}
function build(){let nav=document.getElementById('gopv-nav');if(nav)return nav;
 nav=document.createElement('nav');nav.id='gopv-nav';nav.setAttribute('aria-label','Menu principale');
 nav.innerHTML=NAV.map(([a,it])=>(a?`<div class="area">${esc(a)}</div>`:'')+it.filter(x=>!(x[6]&&x[6].menu===false)).map(([id,l,ico])=>`<button type="button" class="item" data-nav="${id}" title="${esc(l)}"><span class="ico" aria-hidden="true">${icon(ico)}</span><span class="lbl">${esc(l)}</span></button>`).join('')).join('')+
  `<div class="tools"><button type="button" class="item" data-tool="palette" title="Cerca schermate, persone e azioni (Ctrl+K)"><span class="ico" aria-hidden="true">${icon('search')}</span><span class="lbl">Cerca… <kbd>Ctrl K</kbd></span></button><button type="button" class="item" data-tool="compact" title="Riduci o espandi il menu"><span class="ico" aria-hidden="true">${icon('side')}</span><span class="lbl">Riduci menu</span></button></div>`;
 nav.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tool==='palette')return openPalette();if(b.dataset.tool==='compact')return toggleCompact();
  try{root.gopvHistorySync?.('nav');}catch(_){}// RS-18: cambi non tracciati (importazioni, ricalcoli) mai dentro l'Annulla successivo
  const it=ITEMS.find(x=>x.id===b.dataset.nav);if(it)call(it.fn,it.args);sync();});
 document.body.append(nav);document.body.classList.add('gopv-shell');return nav;}
/** Riapre la pagina che possiede il pannello p-<id> con la sua voce di menu. false se nessuna voce la conosce. */
function openPanel(id){const it=ITEMS.find(x=>x.panels?.includes(id)&&!x.topic);if(!it)return false;call(it.fn,it.args);sync();return true;}
function activePanel(){return document.querySelector('#panels>.panel.on')?.id?.slice(2)||'';}
function sync(){root.GOPVUI?.mount();const nav=document.getElementById('gopv-nav');if(!nav)return;const p=activePanel();if(!DAYS.includes(p))document.body.classList.remove('u-full');
 for(const b of nav.querySelectorAll('[data-nav]')){const it=ITEMS.find(x=>x.id===b.dataset.nav);const tp=p==='rules'?root.GOPVRulesUI?.topic?.()||'orari':'',neg=['orari','negozio'].includes(tp),on=it.also.includes(p)||(it.panels.includes(p)&&(p!=='rules'||(it.topic?neg:!neg)));const miss=!['gopvSettings','gopvOpenStore','gopvImportArchive'].includes(it.fn)&&typeof root[it.fn]!=='function';if(b.hidden!==miss)b.hidden=miss;if(b.classList.contains('on')!==on)b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
let badgeSig='';
function badges(){const nav=document.getElementById('gopv-nav'),D=state();if(!nav||!D||!root.GOPVHome)return;
 let n=0;try{const m=root.GOPVHome.current(D),ph=root.GOPVWeeks?.phase?.(D,m);n=ph?(ph.early?ph.blockingShown:m.blocking):m.blocking;}catch(_){}// Fase 12: nelle fasi A–C solo le criticità già reali
 if(String(n)===badgeSig&&!!nav.querySelector('[data-nav="planning"] .badge')===!!n)return;badgeSig=String(n);// T-182: il commento inghiottiva questa riga
 const b=nav.querySelector('[data-nav="planning"]');let s=b.querySelector('.badge');if(!n){s?.remove();return;}
 if(!s){s=document.createElement('span');s.className='badge';b.append(s);}s.textContent=n;s.title=n+(+n===1?' criticità bloccante':' criticità bloccanti');}
function toggleCompact(force){const on=force??!document.body.classList.contains('gopv-nav-compact');document.body.classList.toggle('gopv-nav-compact',on);try{localStorage.setItem('gopv-nav-compact',on?'1':'0');}catch(_){}}

// ---------- Ricerca Ctrl+K ----------
let palSel=0;
function palItems(){const D=state();const out=ITEMS.map(x=>({t:x.label,s:x.area||'Home',run:()=>call(x.fn,x.args)}));
 out.push({t:'Salva',s:'Azione',run:()=>root.v75Save?.()},{t:'Annulla ultima modifica',s:'Azione',run:()=>document.getElementById('btn-undo')?.click()});
 DAYS.forEach(g=>out.push({t:'Pianificazione '+g+' · vista giorno, presidi e copertura',s:'Settimana',run:()=>(root.gopvShowDay||root.v68ShowPlanning)?.(g)}));
 for(const n of Object.keys(D?.turni_db||{}))out.push({t:n,s:'Scheda dipendente',run:()=>{root.gopvOpenPerson?.(n);}});return out;}
function palFilter(q){q=q.trim().toLowerCase();return palItems().filter(x=>!q||(x.t+' '+x.s).toLowerCase().includes(q)).slice(0,10);}
function openPalette(){if(document.getElementById('gopv-palette'))return;const w=document.createElement('div');w.id='gopv-palette';w.setAttribute('role','dialog');w.setAttribute('aria-label','Cerca');
 w.innerHTML='<div class="box"><input type="text" placeholder="Schermata, persona o azione…" aria-label="Cerca"><div class="res" role="listbox"></div></div>';document.body.append(w);
 const inp=w.querySelector('input'),res=w.querySelector('.res');let cur=[];palSel=0;
 const draw=()=>{cur=palFilter(inp.value);palSel=Math.min(palSel,Math.max(0,cur.length-1));res.innerHTML=cur.map((x,i)=>`<button type="button" role="option" data-i="${i}" class="${i===palSel?'on':''}">${esc(x.t)}<small>${esc(x.s)}</small></button>`).join('')||'<p style="padding:8px 16px;color:#5d6b7a">Nessun risultato</p>';};
 const close=()=>w.remove();const go=i=>{const x=cur[i];close();x?.run();sync();};
 inp.addEventListener('input',()=>{palSel=0;draw();});
 inp.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){palSel=Math.min(palSel+1,cur.length-1);draw();e.preventDefault();}else if(e.key==='ArrowUp'){palSel=Math.max(palSel-1,0);draw();e.preventDefault();}else if(e.key==='Enter'){e.preventDefault();go(palSel);}else if(e.key==='Escape')close();});
 res.addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b)go(+b.dataset.i);});w.addEventListener('mousedown',e=>{if(e.target===w)close();});draw();inp.focus();}

// ---------- Impostazioni avanzate ----------
function openSettings(){if(document.getElementById('gopv-settings'))return;const D=state(),P=root.GOPV86;const ft=P?.fullTimeHours?P.fullTimeHours(D):40;
 const w=document.createElement('div');w.id='gopv-settings';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','gopv-settings-t');
 w.innerHTML=`<div class="box"><h2 id="gopv-settings-t">Ore settimanali di un tempo pieno</h2><label for="gopv-ft">Nuovo valore</label><input id="gopv-ft" type="text" inputmode="decimal" autocomplete="off" value="${String(ft).replace('.',',')}" aria-describedby="gopv-ft-err"> h
 <!-- Campo di testo: la validazione 10–60 è di questo dialogo (messaggio accanto al campo), non del ripristino automatico dei campi numerici. -->
 <p class="hint">Serve solo per convertire ore e FTE (FTE = ore di contratto ÷ ore di un tempo pieno): FTE a budget e consuntivo, ore disponibili, produttività. Non cambia turni né contratti. Valore abituale 40. Cambialo solo se cambia il contratto del negozio. Le settimane già salvate non vengono ricalcolate.</p><div class="err" id="gopv-ft-err" role="alert"></div>
 <div class="row"><button type="button" class="ds-btn sec" data-x="0">Annulla</button><button type="button" class="ds-btn" data-x="1">Salva</button></div></div>`;
 document.body.append(w);const inp=w.querySelector('#gopv-ft');inp.focus();inp.select();
 const close=()=>w.remove();
 const save=()=>{const v=P?.numeric?P.numeric(inp.value):Number(inp.value);if(!Number.isFinite(v)||v<10||v>60){w.querySelector('#gopv-ft-err').textContent='Inserisci un valore tra 10 e 60 ore.';inp.focus();return;}
  D.ore_full_time=v;close();if(typeof root.setMod==='function')root.setMod();else if(typeof setMod==='function')setMod();root.GOPVHome?.render(true);root.v85RefreshActive?.();root.GOPVUI?.rerender?.();};
 w.addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(!b)return;b.dataset.x==='1'?save():close();});
 w.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&e.target===inp)save();});}

// ---------- Avvio ----------
function init(){if(!document.getElementById('panels')||typeof root.v68ShowHome!=='function'){setTimeout(init,150);return;}
 build();let pref=null;try{pref=localStorage.getItem('gopv-nav-compact');}catch(_){}
 toggleCompact(pref===null?innerWidth<1100:pref==='1');
 new MutationObserver(sync).observe(document.getElementById('panels'),{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
 sync();badges();
 // Aggiornamento continuo: dopo ogni modifica (debounce) e comunque ogni 1,5 s. Home e badge si ridisegnano solo se i dati cambiano.
 let t;const refresh=()=>{clearTimeout(t);t=setTimeout(()=>{badges();root.GOPVHome?.render();root.GOPVUI?.refresh();},250);};
 for(const ev of ['input','change','click','keyup'])document.addEventListener(ev,refresh,true);
 setInterval(()=>{badges();root.GOPVHome?.render();root.GOPVUI?.refresh();},1500);} // aggiornamento continuo: la Home si ridisegna solo se i dati cambiano
if(typeof document!=='undefined'){
 // Solo azioni reali dell'utente (isTrusted): servono a restoreMain per non riportarlo alla Home dopo una ricostruzione dei pannelli.
 for(const ev of ['pointerdown','keydown'])document.addEventListener(ev,e=>{if(e.isTrusted)root.__gopvUserActed=true;},true);
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&document.getElementById('gopv-nav')){e.preventDefault();openPalette();}});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();}
const api={openPanel,NAV,ITEMS,icon,sync,badges,openPalette,openSettings,openStore,importArchive,toggleCompact,palFilter};
root.GOPVShell=api;root.gopvSettings=openSettings;root.gopvOpenStore=openStore;root.gopvImportArchive=importArchive;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
