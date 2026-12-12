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
const NAV=[
 ['',[['home','Settimana in corso','⌂','v68ShowHome',[],['dashboard']]]],
 ['Configurazione',[['master','Excel unico del negozio','⇅','gopvShowMaster',[],['master98']],['db','Dipendenti e contratti','☰','v68ShowPeople',['db'],['db']],['att','Attività operative','⊞','gopvShowAttivita',[],['att100']],['rules','Regole e presidi','⚙','v68ShowDemand',['rules'],['rules']],['cal330','Calendario annuale','▤','gopvShowCalendar',[],['cal330']]]],
 ['Pianificazione periodica',[['prod','Budget e produttività','€','v68ShowDemand',['prod'],['prod']],['ferie','Ferie e assenze','◷','v68ShowPeople',['ferie'],['ferie']]]],
 ['Settimana',[['planning','Pianificazione turni','▦','gopvShowWeek',[],DAYS],['colab','Genera con Colab','↯','v68ShowFinal',['colab'],['colab']],['controls','Verifica e pubblica','✓','v68ShowFinal',['controls'],['controls']]]],
 ['Controllo di gestione',[['res99','Resoconto settimane','☷','gopvShowResoconto',[],['res99']],['report','Report e storico','↗','v68ShowFinal',['report'],['report','pda','note','riep']]]],
 ['Amministrazione',[['backup','Backup e ripristino','⟲','gopvShowBackup',[],['backup97']]]]];// UX-20: schermata normale; «Apri archivio dati» ora è «Importa da una versione precedente» dentro Backup e ripristino// P1-7 (D-349): A senza lettere (si confondevano con gli stati A–G); B «Impostazioni del negozio» tolta: resta in Regole › Negozio e in Cerca
const ITEMS=NAV.flatMap(([a,it])=>it.map(([id,label,ico,fn,args,panels])=>({area:a,id,label,ico,fn,args,panels})));

// T-161: «Impostazioni» apre la scheda Negozio di Regole e presidi (dati del negozio e ore di un tempo pieno).
function openStore(){if(typeof root.gopvOpenRules==='function')return root.gopvOpenRules('negozio');return openSettings();}
/** T-182: apre un archivio (.orario, .json, .pvdb) che SOSTITUISCE tutti i dati: prima lo spiega e chiede conferma.
 * Il caricamento resta loadFile (index.html), che crea un backup «prima_import_json» prima di sostituire. */
function importArchive(){const msg='Apri archivio dati\n\nIl file scelto (.orario, .json o .pvdb) SOSTITUISCE tutti i dati del programma: dipendenti, regole, settimane e storico.\nPrima viene creato un backup automatico, recuperabile da «Backup e ripristino».\n\nPer aggiungere persone da Excel usa invece Dipendenti e contratti › Excel e reparti.\nPer il risultato di Colab usa Genera con Colab › Importa il risultato.\n\nContinuare?';
 if(root.confirm&&!root.confirm(msg))return false;(root.v76ImportData||(()=>document.getElementById('fin')?.click()))();return true;}
function call(fn,args){const f=fn==='gopvSettings'?openSettings:fn==='gopvOpenStore'?openStore:fn==='gopvImportArchive'?importArchive:root[fn];if(typeof f==='function')return f(...(args||[]));}
function build(){let nav=document.getElementById('gopv-nav');if(nav)return nav;
 nav=document.createElement('nav');nav.id='gopv-nav';nav.setAttribute('aria-label','Menu principale');
 nav.innerHTML=NAV.map(([a,it])=>(a?`<div class="area">${esc(a)}</div>`:'')+it.map(([id,l,ico])=>`<button type="button" class="item" data-nav="${id}" title="${esc(l)}"><span class="ico" aria-hidden="true">${ico}</span><span class="lbl">${esc(l)}</span></button>`).join('')).join('')+
  `<div class="tools"><button type="button" class="item" data-tool="palette" title="Cerca schermate, persone e azioni (Ctrl+K)"><span class="ico" aria-hidden="true">⌕</span><span class="lbl">Cerca… <kbd>Ctrl K</kbd></span></button><button type="button" class="item" data-tool="compact" title="Riduci o espandi il menu"><span class="ico" aria-hidden="true">⇔</span><span class="lbl">Riduci menu</span></button></div>`;
 nav.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tool==='palette')return openPalette();if(b.dataset.tool==='compact')return toggleCompact();
  const it=ITEMS.find(x=>x.id===b.dataset.nav);if(it)call(it.fn,it.args);sync();});
 document.body.append(nav);document.body.classList.add('gopv-shell');return nav;}
function activePanel(){return document.querySelector('#panels>.panel.on')?.id?.slice(2)||'';}
function sync(){root.GOPVUI?.mount();const nav=document.getElementById('gopv-nav');if(!nav)return;const p=activePanel();
 for(const b of nav.querySelectorAll('[data-nav]')){const it=ITEMS.find(x=>x.id===b.dataset.nav);const on=it.panels.includes(p);const miss=!['gopvSettings','gopvOpenStore','gopvImportArchive'].includes(it.fn)&&typeof root[it.fn]!=='function';if(b.hidden!==miss)b.hidden=miss;if(b.classList.contains('on')!==on)b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}}
let badgeSig='';
function badges(){const nav=document.getElementById('gopv-nav'),D=state();if(!nav||!D||!root.GOPVHome)return;
 let n=0;try{const m=root.GOPVHome.current(D),ph=root.GOPVWeeks?.phase?.(D,m);n=ph?(ph.early?ph.blockingShown:m.blocking):m.blocking;}catch(_){}// Fase 12: nelle fasi A–C solo le criticità già reali
 if(String(n)===badgeSig&&!!nav.querySelector('[data-nav="controls"] .badge')===!!n)return;badgeSig=String(n);// T-182: il commento inghiottiva questa riga
 const b=nav.querySelector('[data-nav="controls"]');let s=b.querySelector('.badge');if(!n){s?.remove();return;}
 if(!s){s=document.createElement('span');s.className='badge';b.append(s);}s.textContent=n;s.title=n+' criticità bloccanti';}
function toggleCompact(force){const on=force??!document.body.classList.contains('gopv-nav-compact');document.body.classList.toggle('gopv-nav-compact',on);try{localStorage.setItem('gopv-nav-compact',on?'1':'0');}catch(_){}}

// ---------- Ricerca Ctrl+K ----------
let palSel=0;
function palItems(){const D=state();const out=ITEMS.map(x=>({t:x.label,s:x.area||'Home',run:()=>call(x.fn,x.args)}));
 out.push({t:'Salva',s:'Azione',run:()=>root.v75Save?.()},{t:'Annulla ultima modifica',s:'Azione',run:()=>document.getElementById('btn-undo')?.click()});
 DAYS.forEach(g=>out.push({t:'Pianificazione '+g+' · vista giorno, presidi e copertura',s:'Settimana',run:()=>(root.gopvShowDay||root.v68ShowPlanning)?.(g)}));
 for(const n of Object.keys(D?.turni_db||{}))out.push({t:n,s:'Scheda dipendente',run:()=>{root.v68ShowPeople?.('db');setTimeout(()=>root.openDip?.(n),60);}});return out;}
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
const api={NAV,ITEMS,sync,badges,openPalette,openSettings,openStore,importArchive,toggleCompact,palFilter};
root.GOPVShell=api;root.gopvSettings=openSettings;root.gopvOpenStore=openStore;root.gopvImportArchive=importArchive;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
