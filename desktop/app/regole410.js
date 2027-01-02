/* D-410 (Marco 23/12: «di questo siamo sicuri?» davanti a errori bloccanti comparsi dopo il calcolo). Se dopo il calcolo di
 * Colab si cambia una regola, l'orario già importato viene controllato con la regola nuova: qualche turno può diventare
 * bloccante senza che nessuno l'abbia toccato. Prima il programma non lo diceva.
 * Alla creazione del file per Colab il registro dei calcoli conserva una copia delle regole usate (run.regole_v410).
 * Finché quell'orario è in griglia, Verifica e Pianificazione dicono quali regole sono cambiate, quanti controlli sono
 * diventati bloccanti per questo, e offrono «Rimetti le regole del calcolo» (un solo passo, si annulla) o un nuovo calcolo.
 * Il controllo non cambia: valgono sempre le regole di adesso. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;root.GOPVRegoleCalcolo=api;})(typeof window!=='undefined'?window:globalThis,function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
const WA=()=>root.GOPVWeekAudit||req('./week-audit83.js'),MA=()=>root.GOPVMaster||req('./master98.js');
// Parti di scheduler_cfg che sono regole (le impostazioni del solo calcolo e l'aspetto non c'entrano)
const CFG=['rules_v61','tipi_turno_v397','regole_pausa_v397','chiuso_gg','apertura_gg','chiusura_gg','presidio_min_default','presidio_min_fasce','presidio_max_fasce','presidio_target_default','soglia_conteggio_spezzato_h','fuori_orario_v392','chiusura_policy','chiusura_policy_gg','ore_full_time'];
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).filter(k=>v[k]!==undefined&&v[k]!==null).sort().map(k=>[k,canon(v[k])])):v;
const eq=(a,b)=>JSON.stringify(canon(a)??null)===JSON.stringify(canon(b)??null);
const get=(o,p)=>p.split('.').reduce((x,k)=>x==null?undefined:x[k],o);
/** Copia delle regole in uso (dati del negozio, nessun nome di persona nei reparti). */
function take(D){const c=D?.scheduler_cfg||{},cfg={};for(const k of CFG)if(c[k]!==undefined)cfg[k]=clone(c[k]);if(cfg.rules_v61)delete cfg.rules_v61.meta;return {v:1,cfg,gruppi:clone(D?.gruppi_presidio||[])};}
/** Calcolo in griglia: l'ultimo importato della settimana, solo se ci sono ancora suoi turni. */
function current(D){const w=D?.week_start;if(!w)return null;
 const run=Object.values(D.ui_v66?.solver_runs96||{}).filter(r=>r.week===w&&r.status==='importato'&&r.regole_v410).sort((a,b)=>String(b.imported_at||'').localeCompare(String(a.imported_at||'')))[0];
 if(!run||!DAYS.some(g=>(D.entries?.[g]||[]).some(r=>r?.generated_by_solver===true)))return null;return run;}
const ML={hard:'obbligatoria',soft:'preferibile',off:'disattivata'};
const show=v=>v==null||v===''?'non impostato':typeof v==='boolean'?(v?'sì':'no'):ML[v]||String(v).replace('.',',');
/** Regole cambiate dal calcolo a oggi: [{testo}] in parole semplici. */
function changes(D,run=current(D)){if(!run)return [];const a=run.regole_v410.cfg,now=take(D),b=now.cfg,out=[],seen=new Set();
 for(const [arg,lab,path] of MA()?.RULES||[]){const p=path.replace(/^scheduler_cfg\./,'');if(!/^(rules_v61|presidio_|soglia_)/.test(p))continue;seen.add(p);
  const x=get(a,p),y=get(b,p);if(!eq(x,y)&&!(x===undefined&&/^rules_v61/.test(p)))out.push({path:p,testo:`${lab}: prima ${show(x)}, ora ${show(y)}`});}
 const lim=(k,t)=>{for(const s of ['vincoli','limiti'])for(const key of new Set([...Object.keys(a.rules_v61?.[s]||{}),...Object.keys(b.rules_v61?.[s]||{})])){const p=`rules_v61.${s}.${key}`;if(seen.has(p))continue;const x=a.rules_v61?.[s]?.[key],y=b.rules_v61?.[s]?.[key];if(x!==undefined&&!eq(x,y))out.push({path:p,testo:`Altra regola (${key.replace(/_/g,' ')}): prima ${show(x)}, ora ${show(y)}`});}};lim();
 for(const [k,t] of [['tipi_turno_v397','Tipi di spezzato ammessi'],['regole_pausa_v397','Pausa breve in base alla durata del turno'],['presidio_min_fasce','Presidio minimo per fascia'],['presidio_max_fasce','Presidio massimo per fascia'],['fuori_orario_v392','Pre-apertura e post-chiusura']])if(!eq(a[k],b[k]))out.push({path:k,testo:t+': modificato'});
 if(!eq([a.chiuso_gg,a.apertura_gg,a.chiusura_gg],[b.chiuso_gg,b.apertura_gg,b.chiusura_gg]))out.push({path:'orari',testo:'Orari di apertura: modificati'});
 const ga=new Map(run.regole_v410.gruppi.map(g=>[g?.nome,g])),gb=new Map(now.gruppi.map(g=>[g?.nome,g]));
 for(const n of new Set([...ga.keys(),...gb.keys()]))if(!eq(ga.get(n),gb.get(n)))out.push({path:'reparto|'+n,testo:`Reparto ${n}: ${!ga.has(n)?'aggiunto':!gb.has(n)?'tolto':'modificato'}`});
 return out;}
/** Stato con le regole del calcolo (copia superficiale: D non cambia). */
function withOld(D,run){const c={...(D.scheduler_cfg||{})},o=run.regole_v410;for(const k of CFG){if(o.cfg[k]===undefined)delete c[k];else c[k]=clone(o.cfg[k]);}
 if(c.rules_v61)c.rules_v61.meta=clone(D.scheduler_cfg?.rules_v61?.meta||{});return {...D,scheduler_cfg:c,gruppi_presidio:clone(o.gruppi)};}
let cache={k:'',r:null};
/** {run, modifiche:[…], bloccanti:n, esempi:[messaggi]} oppure null se nulla è cambiato. */
function status(D){const run=current(D);if(!run)return null;const L=changes(D,run);if(!L.length)return null;
 const k=JSON.stringify([run.id,D.week_start,take(D),D.entries,D.turni_db,D.ferie_annuali]);if(cache.k===k)return cache.r;
 let nuovi=[];try{const A=WA(),key=x=>x.code+'|'+x.key,was=new Set(A.forState(withOld(D,run)).auditSchedule().errors.map(key));nuovi=A.forState(D).auditSchedule().errors.filter(x=>!was.has(key(x)));}catch(e){if(typeof console!=='undefined')console.warn('regole del calcolo',e);}
 cache={k,r:{run,modifiche:L,bloccanti:nuovi.length,esempi:nuovi.slice(0,3).map(x=>x.message)}};return cache.r;}
/** Rimette le regole con cui è stato fatto il calcolo (dentro un commit: un solo passo della cronologia). */
function restore(D,run=current(D)){if(!run)return false;const x=withOld(D,run);D.scheduler_cfg=x.scheduler_cfg;D.gruppi_presidio=x.gruppi_presidio;return true;}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when=t=>{try{return new Date(t).toLocaleString('it-IT',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});}catch(_){return '';}};
/** Avviso per Verifica (completo) e Pianificazione (una riga). */
function html(D,short){let s=null;try{s=status(D);}catch(e){return '';}if(!s)return '';const go=root.GOPVUI?.go||(()=>''),n=s.modifiche.length,fin=['validata','pubblicata'].includes(D.week_status_by_week?.[D.week_start]||D.week_status);
 const testa=`<b>${n===1?'Una regola è cambiata':n+' regole sono cambiate'} dopo questo calcolo di Colab.</b> `;
 const eff=s.bloccanti?`Per questo ${s.bloccanti===1?'un controllo che era a posto ora blocca':s.bloccanti+' controlli che erano a posto ora bloccano'} la validazione.`:'Nessun nuovo blocco: l’orario va bene anche con le regole nuove.';
 if(short)return `<div class="u-alert ${s.bloccanti?'warn':''} u-r410" data-ux410="breve">${testa}${eff} <button type="button" class="ds-btn link" ${go('v68ShowFinal',['controls'])}>Vedi cosa è cambiato</button></div>`;
 return `<div class="u-alert ${s.bloccanti?'warn':''}" data-ux410="avviso">${testa}${eff}
  <ul style="margin:6px 0;padding-left:20px">${s.modifiche.slice(0,8).map(x=>`<li>${esc(x.testo)}</li>`).join('')}${n>8?`<li>e altre ${n-8}</li>`:''}</ul>
  ${s.esempi.length?`<p class="u-note">Per esempio: ${esc(s.esempi.map(x=>x.replace(/\.$/,'')).join(' · '))}</p>`:''}
  <p class="u-note">Calcolo creato il ${esc(when(s.run.created_at))}. I controlli usano sempre le regole di adesso.</p>
  ${fin?'':`<div class="u-chips"><button type="button" class="ds-btn sec" ${go('v68ShowFinal',['colab'])}>Genera di nuovo con le regole nuove</button><button type="button" class="ds-btn sec" ${go('gopvRegoleCalcolo')}>Rimetti le regole del calcolo</button></div>`}</div>`;}
root.gopvRegoleCalcolo=function(){const U=root.GOPVUI,D=U?.state();if(!D)return;const L=changes(D);if(!L.length)return;
 if(!root.GOPVDialog.gate('Rimettere le regole con cui Colab ha calcolato questo orario?\n\n'+L.slice(0,12).map(x=>'• '+x.testo).join('\n')+'\n\nLe regole valgono per tutte le settimane. Dopo puoi tornare indietro con «Annulla» in alto.',{ok:'Rimetti le regole',no:'Lascia come sono'},()=>root.gopvRegoleCalcolo()))return;
 U.commit(D=>{restore(D);});root.notify?.('Regole del calcolo rimesse.');};
return {take,current,changes,withOld,status,restore,html};});
