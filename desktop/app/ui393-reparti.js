/* D-393 (Marco 21/12, 16:12 e 16:21): «Reparti» è una pagina propria nel menu Persone (prima era un
 * argomento di Regole, stretto in tre colonne). Stessi dati e stesse azioni di prima (ui95-reparti.js per la
 * scheda; nome del reparto, «Aggiungi reparto» e regola generale da ui90-rules.js tramite GOPVRulesUI). */
(function(root){
'use strict';
const U=root.GOPVUI;if(!U)return;
const R=()=>root.GOPVRulesUI,X=()=>root.GOPV95RepartiUI;
function render(c,D){const gs=D.gruppi_presidio||[],on=gs.filter(g=>g.presidio_v95?.attivo!==false&&g.presidio_v95?.pianificato!==false).length;
 // D-395: obbligatorio/preferibile si scelgono per fascia; la regola generale resta solo accesa/spenta.
 const path=R()?R().V+'presidio_min_reparto':'',cur=String(D.scheduler_cfg?.rules_v61?.vincoli?.presidio_min_reparto||'hard').toLowerCase(),acc=cur!=="off";
 const sw=path?`<div class="u-mode" role="group" aria-label="Minimi dei reparti"><button type="button" class="${acc?"on hard":""}" aria-pressed="${acc}" data-u="mode" data-k="${U.esc(path+"|"+(acc?cur:"hard"))}">Accesi</button><button type="button" class="${acc?"":"on off"}" aria-pressed="${!acc}" data-u="mode" data-k="${U.esc(path+'|off')}">Spenti</button></div>`:'';
 const body=X()?X().render(D,c,sw):'<p class="u-empty">Non disponibile.</p>';
 return `<div class="u-page r393-page">${U.head({title:'Reparti',sub:`${gs.length} reparti · ${on} con minimo attivo · quante persone servono in ogni reparto e chi può lavorarci`})}${body}</div>`;}
function bind(box){if(box.__u393)return;box.__u393=true;box.addEventListener('change',e=>{const c=U.ctxFor({id:'reparti393'});if(X()?.onChange(e,box,c))return;R()?.onChange(e,box);});}
function action(a,b,e,c){if(X()?.action(a,b,c))return;
 if(a==='addgrp'){U.commit(D=>{let k=1;while((D.gruppi_presidio||[]).some(g=>g.nome==='REPARTO '+k))k++;const g={nome:'REPARTO '+k,righe:2,min_persone:1,vincolo_min_attivo:true};if(root.GOPV95Presidi)g.presidio_v95=root.GOPV95Presidi.blank();(D.gruppi_presidio=D.gruppi_presidio||[]).push(g);c.r95sel=D.gruppi_presidio.length-1;c.r95wk=false;});return;}
 R()?.action(a,b,e);}
U.screen({id:'reparti393',title:'Reparti',panels:['rep393'],render,bind,action,
 sig:(D,c)=>JSON.stringify([D.scheduler_cfg?.rules_v61?.vincoli?.presidio_min_reparto,D.gruppi_presidio,D.reparti_archiviati,D.week_start,Object.entries(D.turni_db||{}).map(([n,p])=>[n,p.gruppo_presidio,p.reparti_abilitati,p.cessato]),c.r95wk,c.r95sel,c.r95div,c.r95ask,c.r95pop,c.r95cov,c.r95archOpen])});
root.gopvShowReparti=function(){U.ctxFor({id:'reparti393'}).r95wk=false;let p=document.getElementById('p-rep393');const host=document.getElementById('panels');
 if(!p){p=document.createElement('div');p.id='p-rep393';p.className='panel';(host||document.body).append(p);}
 document.querySelectorAll('#panels>.panel').forEach(x=>{if(x!==p)x.classList.remove('on');});p.classList.add('on');
 document.querySelectorAll('#tabs>.tab').forEach(x=>x.classList.remove('on'));U.mount(true);root.GOPVShell?.sync?.();root.scrollTo?.(0,0);return p;};
// Apre un reparto preciso (da Prepara, criticità di copertura, scheda persona).
root.gopvOpenReparto=function(name,o){const c=U.ctxFor({id:'reparti393'}),S=U.state(),k=(S?.gruppi_presidio||[]).findIndex(g=>String(g.nome).trim().toUpperCase()===String(name||'').trim().toUpperCase());
 if(k>=0){c.r95sel=k;c.r95pop='';}root.gopvShowReparti();if(o)c.r95wk=!!o.settimana;U.rerender();if(k>=0)setTimeout(()=>document.querySelector(`#p-rep393 [data-reparto452="${k}"]`)?.scrollIntoView({block:'center'}),0);};
})(typeof window!=='undefined'?window:globalThis);
