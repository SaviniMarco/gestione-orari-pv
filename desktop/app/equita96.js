/* v96 — Equità delle rotazioni e persone da pianificare (collaudo reale 95, punti 14, 18, 19–24; D-140…D-147).
 * Fonte unica nel programma per:
 *  - enrich(rot,D): misure della settimana nello storico (mattine, pomeriggi, intermedi, festività, disponibilità di
 *    sabato/domenica, weekend libero, contratto). Classificazione = GOPV93Rotation.classify (identica al motore).
 *  - applyToPayload(payload): «pianificazione» (automatica / a mano / non disponibile) e festività della settimana a Colab.
 *  - planning(payload): chi viene pianificato, chi conta nel presidio, ore di contratto, ore già scritte a mano, ore residue.
 *  - report(D,periodo): vista comparativa dell'organico con valore atteso PROPORZIONALE, scostamento e motivo
 *    (stesso algoritmo del motore: _v96_history_stats / _v96_equity_targets).
 * Nessun dato nuovo obbligatorio: i campi mancanti negli storici precedenti usano le stesse regole del motore.
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const ABS=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA|INDISPONIBIL|INFORTUNIO/;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=s=>{const m=String(s??'').match(/^(\d{1,2}):(\d{2})/);return m?(+m[1])*60+(+m[2]):null;};
const num=v=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?n:0;};
const fmt=(v,d=1)=>(Math.round(v*10**d)/10**d).toLocaleString('it-IT');
const R=()=>root.GOPV93Rotation||(typeof require==='function'?require('./rotation93.js'):null);
const FEST=()=>root.GOPVFestivi||(typeof require==='function'?require('./festivi95.js'):null);
const S=()=>typeof D!=='undefined'?D:root.D;
// Stessi parametri del motore (solver: _V96_*). Esempi da calibrare, non soglie rigide.
const P={finestra:8,riporto:0.25,tolWeekend:0.06,tolTipi:0.10,zona:60};
const KEYS=[['domeniche','Domeniche lavorate'],['sabati','Sabati lavorati'],['weekend_liberi','Weekend liberi'],['festivi','Festività lavorate'],
 ['mattine','Mattine'],['pomeriggi','Pomeriggi'],['intermedi','Intermedi'],['spezzati','Spezzati'],['aperture','Aperture'],['chiusure','Chiusure'],['straordinario_ore','Ore oltre contratto']];
const WEEKEND=new Set(['domeniche','sabati']);

function addDays(iso,n){const d=new Date(String(iso).slice(0,10)+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function monday(iso){const d=new Date(String(iso||'').slice(0,10)+'T12:00:00Z');if(isNaN(d))return null;d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}
function contractDays(db){const g=parseInt(db?.giorni_lav_contratto,10);if(g>0)return Math.min(7,g);const r=parseInt(db?.riposi_min??2,10);return Math.max(1,Math.min(7,7-(Number.isFinite(r)?r:2)));}
function weekendOnly(db){if(db?.contratto_weekend||db?.solo_weekend)return true;const off=new Set(db?.off_days_fissi||[]);return DAYS.slice(0,5).every(d=>off.has(d));}
function quota(giorni){return giorni>=4?1:Math.max(0.4,giorni/5);}

// ---------------------------------------------------------------- storico (punto 23)
/** Arricchisce la rotazione della settimana calcolata da calcRot63 (stesse righe, nuove misure). Idempotente. */
function enrich(rot,state){
 const st=state||S();if(!rot||!st)return rot;const week=rot.week_start||st.week_start;if(!week)return rot;
 const cfg=st.scheduler_cfg||{},closed=d=>!!(cfg.chiuso_gg||{})[d];
 const split=Math.round((cfg.soglia_conteggio_spezzato_h??2)*60);
 const dateOf=d=>addDays(week,DAYS.indexOf(d));
 const fest={};for(const d of DAYS){const n=FEST()?.nome?.(dateOf(d),st);if(n&&!closed(d))fest[d]=n;}
 rot.aperto={sabati:!closed('SAB'),domeniche:!closed('DOM')};rot.festivi=fest;rot.classificazione='v96';
 const entries=st.entries||{};
 const rowsOf=n=>Object.fromEntries(DAYS.map(d=>[d,(entries[d]||[]).filter(e=>e?.dipendente===n)]));
 for(const [n,db] of Object.entries(st.turni_db||{})){
  const rows=rowsOf(n);const inWeek=DAYS.some(d=>rows[d].length);if(!inWeek)continue;
  if(db?.data_fine_contratto&&String(db.data_fine_contratto)<week)continue;
  const abs=d=>closed(d)||rows[d].some(e=>ABS.test(String(e.causale||'').toUpperCase()))||(db?.off_days_fissi||[]).includes(d)||((d==='SAB'||d==='DOM')&&db?.wk_disponibile===false);
  const r=rot.dipendenti[n]||(rot.dipendenti[n]={employee_id:db?.employee_id||'',ore:0,giorni:0,aperture:0,chiusure:0,sabati:0,domeniche:0,weekend:0,spezzati:0,cassa_ore:0,cassa_giorni:0,turni:{A:0,B:0,C:0,altro:0}});
  Object.assign(r,{mattine:0,pomeriggi:0,intermedi:0,festivi:0,festivi_disponibili:0});
  for(const d of DAYS){
   const ce=cfg.chiusura_gg?.[d]||cfg.chiusura||'21:00',ap=cfg.apertura_gg?.[d]||cfg.apertura||'09:00';
   let worked=false;
   for(const e of rows[d]){if(ABS.test(String(e.causale||'').toUpperCase()))continue;const k=R().classify(e,ap,ce,{splitMin:split});if(!k.lavora)continue;worked=true;
    if(k.tipo==='mattina')r.mattine++;else if(k.tipo==='pomeriggio')r.pomeriggi++;else if(k.tipo==='intermedio')r.intermedi++;}
   if(fest[d]&&!abs(d)){r.festivi_disponibili++;if(worked)r.festivi++;}
  }
  r.sab_disponibile=!abs('SAB');r.dom_disponibile=!abs('DOM');
  if(r.sab_disponibile&&r.dom_disponibile)r.weekend_libero=(r.sabati||0)===0&&(r.domeniche||0)===0?1:0;else delete r.weekend_libero;
  r.contratto_ore=num(db?.fte);r.contratto_giorni=contractDays(db);
  if(!r.employee_id&&db?.employee_id)r.employee_id=db.employee_id;
 }
 return rot;
}

// ---------------------------------------------------------------- export (punti 14, 19)
const PIAN={auto:'Automatica (Colab)',manuale:'A mano dal direttore',non_disponibile:'Temporaneamente non disponibile'};
function applyToPayload(payload){
 const st=S();if(!payload||!st)return payload;const week=payload.week_start||st.week_start;
 for(const dip of payload.dipendenti||[]){const db=st.turni_db?.[dip.nome]||{};const p=PIAN[db.pianificazione]?db.pianificazione:'auto';
  dip.pianificazione=p;if(db.contratto_weekend)dip.contratto_weekend=true;}
 if(week){const fest={};for(const [i,d] of DAYS.entries()){const n=FEST()?.nome?.(addDays(week,i),st);if(n)fest[d]=n;}payload.festivi_settimana=fest;}
 return payload;
}

// ---------------------------------------------------------------- persone da pianificare (punti 14, 18)
function rowMinutes(r){return R().segments(r).reduce((t,[a,b])=>t+b-a,0);}
/** Chi viene pianificato e come, con le ore. Stesse regole del motore (_v96_not_planned, _solver_excluded). */
function planning(payload){
 if(!payload)return null;const groups=(payload.gruppi_presidio||[]).filter(g=>!g.escludi).map(g=>String(g.nome||'').toUpperCase());
 const cg=new Set(groups.length?groups:(payload.dipendenti||[]).map(e=>String(e.gruppo_presidio||'').toUpperCase()).filter(Boolean));
 const locked=payload.turni_manual_locked||{};const F=root.GOPV92Feasibility;
 const people=(payload.dipendenti||[]).map(e=>{
  const grp=String(e.gruppo_presidio||'').toUpperCase(),p=String(e.pianificazione||'auto');
  let chi='colab',motivo='';
  if(e.in_ferie_settimana){chi='no';motivo='ferie o assenza per tutta la settimana';}
  else if(p==='non_disponibile'){chi='no';motivo='impostato «temporaneamente non disponibile» nella scheda';}
  else if(p==='manuale'){chi='mano';motivo='impostato «a mano dal direttore» nella scheda: Colab non aggiunge turni';}
  else if(e.escluso_pianificazione){chi='no';motivo='reparto escluso dal presidio e orario fisso (regola precedente)';}
  else if(grp==='REGIA'){chi='no';motivo='gruppo REGIA: non pianificato da Colab';}
  let presidio='conta',pm='';
  if(e.escluso_presidio){presidio='fuori';pm='impostato «non conta nel presidio commerciale»';}
  else if(grp&&cg.size&&!cg.has(grp)){presidio='fuori';pm='il reparto '+e.gruppo_presidio+' non conta nel presidio';}
  let manMin=0,manTurni=0,manRiposi=0;
  for(const d of DAYS)for(const r of locked[d]||[]){if(r?.nome!==e.nome)continue;if(String(r.causale||'').trim())continue;const m=rowMinutes(r);if(m>0){manMin+=m;manTurni++;}else if(r.riposo_esplicito)manRiposi++;}
  let residue=null;try{residue=F?.netHours?F.netHours(payload,e):null;}catch(_){residue=null;}
  // Ore residue che non entrano nei giorni rimasti (giorni liberi × massimo ore al giorno): «ore non distribuibili».
  let nonDistr=0;if(chi==='colab'&&residue!=null){const cfg=payload.config||{},maxDay=(num(cfg.max_turno_min)||480)/60;
   const lockedDays=new Set(DAYS.filter(d=>(locked[d]||[]).some(r=>r?.nome===e.nome)));const absent=new Set([...(e.indisponibile_settimana||[]),...(e.off_days_fissi||[])].map(x=>String(x).toUpperCase()));
   const free=DAYS.filter(d=>!(cfg.chiuso_gg||{})[d]&&!lockedDays.has(d)&&!absent.has(d)).length;
   const workedLocked=DAYS.filter(d=>(locked[d]||[]).some(r=>r?.nome===e.nome&&rowMinutes(r)>0&&!String(r.causale||'').trim())).length;
   const gg=parseInt(e.giorni_lav_contratto,10)>0?parseInt(e.giorni_lav_contratto,10):Math.max(1,7-(parseInt(e.riposi_min??2,10)||2));
   const cap=Math.max(0,Math.min(free,gg-workedLocked))*maxDay;if(residue>cap+0.01)nonDistr=residue-cap;}
  return{nome:e.nome,reparto:e.gruppo_presidio||'',contratto:num(e.fte),chi,motivo,presidio,presidio_motivo:pm,ore_mano:manMin/60,turni_mano:manTurni,riposi_mano:manRiposi,
   ore_residue:residue==null?null:Math.max(0,residue),ore_non_distribuibili:Math.round(nonDistr*100)/100};});
 const sum=(arr,k)=>arr.reduce((t,x)=>t+(x[k]||0),0);
 const by=c=>people.filter(x=>x.chi===c);
 return{persone:people,totali:{persone:people.length,colab:by('colab').length,mano:by('mano').length,no:by('no').length,
  fuori_presidio_pianificate:people.filter(x=>x.chi!=='no'&&x.presidio==='fuori').length,con_turni_a_mano:people.filter(x=>x.turni_mano>0).length,
  ore_contratto:sum(people,'contratto'),ore_mano:sum(people,'ore_mano'),ore_non_pianificate:sum(by('no'),'contratto'),
  ore_fuori_presidio:sum(people.filter(x=>x.chi!=='no'&&x.presidio==='fuori'),'contratto'),ore_non_distribuibili:sum(people,'ore_non_distribuibili')}};
}
function renderPlanning(host,payload){
 if(!host)return;const p=planning(payload);if(!p){host.innerHTML='';return;}const t=p.totali;
 const row=x=>`<tr data-p96="${esc(x.nome)}"><td>${esc(x.nome)}</td><td>${esc(x.reparto)}</td><td class="n">${fmt(x.contratto)} h</td>
  <td>${x.chi==='colab'?'Colab':x.chi==='mano'?'a mano':'<b>non pianificata</b>'}${x.motivo?`<br><small>${esc(x.motivo)}</small>`:''}</td>
  <td>${x.presidio==='conta'?'conta':'<b>fuori presidio</b>'}${x.presidio_motivo?`<br><small>${esc(x.presidio_motivo)}</small>`:''}</td>
  <td class="n">${x.turni_mano?`${x.turni_mano} turni · ${fmt(x.ore_mano)} h`:'—'}${x.riposi_mano?` · ${x.riposi_mano} R`:''}</td><td class="n">${x.ore_residue==null||x.chi==='no'?'—':fmt(x.ore_residue)+' h'}${x.ore_non_distribuibili?`<br><small class="bad">${fmt(x.ore_non_distribuibili)} h non entrano nei giorni rimasti</small>`:''}</td></tr>`;
 const notable=p.persone.filter(x=>x.chi!=='colab'||x.presidio!=='conta'||x.turni_mano||x.ore_non_distribuibili);
 host.innerHTML=`<details class="p94-eq" data-p96-plan ${t.no||t.fuori_presidio_pianificate?'open':''}><summary class="p94-h">Persone da pianificare: ${t.colab} da Colab, ${t.mano} a mano, ${t.no} non pianificate</summary>
 <p class="p94-note" data-p96-sintesi>${t.persone} persone, ${fmt(t.ore_contratto)} h di contratto. Già scritte a mano: ${t.con_turni_a_mano} persone, ${fmt(t.ore_mano)} h (Colab completa solo le ore residue e conta questi turni nella copertura e nell'equità).
 ${t.fuori_presidio_pianificate?`${t.fuori_presidio_pianificate===1?'1 persona':t.fuori_presidio_pianificate+' persone'} (${fmt(t.ore_fuori_presidio)} h) ${t.fuori_presidio_pianificate===1?'riceve':'ricevono'} un orario ma <b>non ${t.fuori_presidio_pianificate===1?'conta':'contano'} nel presidio commerciale</b>. `:''}${t.no?`${t.no===1?'1 persona non viene pianificata':t.no+' persone non vengono pianificate'} (${fmt(t.ore_non_pianificate)} h di contratto): motivo nella tabella.`:'Nessuna persona esclusa dalla pianificazione.'}${t.ore_non_distribuibili?` <b class="bad">${fmt(t.ore_non_distribuibili)} h di contratto non entrano nei giorni rimasti</b>: Colab non può rispettare il monte ore (controlla turni a mano, giorni liberi e assenze, oppure scegli «a mano» nella scheda).`:''}</p>
 ${notable.length?`<table class="u-tab p96-tab"><thead><tr><th>Persona</th><th>Reparto</th><th class="n">Contratto</th><th>Chi la pianifica</th><th>Presidio</th><th class="n">Già a mano</th><th class="n">Ore residue</th></tr></thead><tbody>${notable.map(row).join('')}</tbody></table>`:''}
 <p class="p94-note">Per cambiare: scheda della persona › «Pianificazione e presidio». Escludere dal presidio non toglie più l'orario.</p></details>${memoryHtml()}`;
}
// ---------------------------------------------------------------- memoria delle rotazioni (secondo collaudo, punto 13, T-260)
/** Quante settimane consolidate (validate/pubblicate) usa Colab per la settimana aperta, con lo stesso criterio del motore
 * (_v97_memoria_summary): settimane PRECEDENTI dello stesso anno di riferimento e dell'anno prima. Elenca anche le settimane
 * passate con turni ma non validate: non entrano nello storico (causa tipica di «0 settimane analizzate»). */
function memory(state){
 const st=state||S()||{},week=st.week_start||'',ry=R()?.referenceYear?.(week),hist=st.rotazioni_history||{};
 const out={anno:ry,settimane_anno:0,settimane_anno_precedente:0,ultima:null,non_validate:[]};if(!week)return out;
 for(const k of Object.keys(hist)){const m=monday(k);if(!m||m>=monday(week))continue;const y=R().referenceYear(m);
  if(y===ry)out.settimane_anno++;else if(y===ry-1)out.settimane_anno_precedente++;else continue;if(!out.ultima||m>out.ultima)out.ultima=m;}
 const status=w=>st.week_status_by_week?.[w]||st.week_archive?.[w]?.status||'bozza';
 const hasShifts=e=>Object.values(e||{}).some(rows=>Array.isArray(rows)&&rows.some(r=>r&&(r.e1||r.e2)&&!String(r.causale||'').trim()));
 for(const [w,a] of Object.entries(st.week_archive||{})){const m=monday(w);if(!m||m>=monday(week)||hist[w])continue;
  if(R().referenceYear(m)!==ry||['validata','pubblicata'].includes(status(w)))continue;if(hasShifts(a?.entries))out.non_validate.push(m);}
 out.non_validate.sort();return out;
}
function memoryHtml(state){const m=memory(state);
 const nv=m.non_validate.length?` <b class="warn">${m.non_validate.length} settimane passate hanno turni ma non sono validate</b> (${m.non_validate.slice(-6).map(esc).join(', ')}${m.non_validate.length>6?'…':''}): non entrano nello storico finché non le validi.`:'';
 return `<p class="p94-note" data-p260-memoria>Storico rotazioni usato da Colab: <b>${m.settimane_anno}</b> settimane validate o pubblicate nel ${esc(m.anno||'')}${m.settimane_anno_precedente?`, ${m.settimane_anno_precedente} dell'anno prima`:''}${m.ultima?` (ultima: ${esc(m.ultima)})`:''}.${m.settimane_anno?'':' Senza settimane consolidate le rotazioni annuali (domeniche, sabati, chiusure) partono da zero.'}${nv}</p>`;}
function signature(){const st=S();return JSON.stringify(Object.entries(st?.turni_db||{}).map(([n,x])=>[n,x?.pianificazione||'',!!x?.escluso_presidio,!!x?.contratto_weekend]));}

// ---------------------------------------------------------------- report equità (punto 24)
/** Settimane dello storico consolidato nel periodo [dal, al] (lunedì). */
function weeksIn(hist,from,to){return Object.keys(hist||{}).map(w=>[w,monday(w)]).filter(([,m])=>m&&(!from||m>=from)&&(!to||m<=to)).sort((a,b)=>a[1].localeCompare(b[1]));}
function isOpen(wk,field){const f=(wk?.aperto||{})[field];if(f!=null)return !!f;return Object.values(wk?.dipendenti||{}).some(r=>num(r?.[field])>0);}
/** Stesso calcolo del motore: opportunità reali, tasso del gruppo confrontabile, atteso proporzionale, scostamento. */
function report(state,period={}){
 const st=state||S()||{},hist=st.rotazioni_history||{},weeks=weeksIn(hist,period.dal,period.al);
 const people={};
 for(const [n,db] of Object.entries(st.turni_db||{}))people[n]={nome:n,db:db||{},id:String(db?.employee_id||''),v:{},o:{},oq:{},prima:null,ultima:null,settimane:0,seq:[]};
 const find=(wk,p)=>{const dips=wk?.dipendenti||{};if(p.id)for(const r of Object.values(dips))if(String(r?.employee_id||'')===p.id)return r;return dips[p.nome]||null;};
 for(const [w] of weeks){const wk=hist[w];
  for(const p of Object.values(people)){const r=find(wk,p);if(!r)continue;const giorni=num(r.giorni);
   const disp=f=>f in r?r[f]!==false:giorni>0;
   if(giorni<=0&&!r.dom_disponibile&&!r.sab_disponibile)continue;
   p.settimane++;p.prima=p.prima||monday(w);p.ultima=monday(w);
   const q=quota(num(r.contratto_giorni)||contractDays(p.db));
   const add=(k,v,o,qq=1)=>{p.v[k]=(p.v[k]||0)+v;p.o[k]=(p.o[k]||0)+o;p.oq[k]=(p.oq[k]||0)+o*qq;};
   add('domeniche',num(r.domeniche),disp('dom_disponibile')&&isOpen(wk,'domeniche')?1:0,q);
   add('sabati',num(r.sabati),disp('sab_disponibile')&&isOpen(wk,'sabati')?1:0,q);
   add('festivi',num(r.festivi),num(r.festivi_disponibili));
   add('weekend_liberi',num(r.weekend_libero),r.weekend_libero!=null?1:0);
   for(const k of ['mattine','pomeriggi','intermedi'])add(k,num(r[k]),k in r?giorni:0);
   for(const k of ['spezzati','aperture','chiusure'])add(k,num(r[k]),giorni);
   const ct=num(r.contratto_ore);add('straordinario_ore',ct>0?Math.max(0,num(r.ore)-ct):0,ct>0?1:0);
   p.seq.push({dom:num(r.domeniche)>0,sab:num(r.sabati)>0});
  }}
 const list=Object.values(people).filter(p=>p.settimane>0);
 const out={settimane:weeks.length,dal:weeks[0]?.[1]||null,al:weeks.at(-1)?.[1]||null,persone:[],parametri:P};
 const limits=(p,k)=>{const db=p.db;const l=[];
  if(WEEKEND.has(k)||k==='weekend_liberi'){if(weekendOnly(db))l.push('contratto solo weekend');if(db.wk_disponibile===false)l.push('non disponibile nel weekend');if((db.off_days_fissi||[]).includes(k==='domeniche'?'DOM':'SAB'))l.push('giorno libero fisso');}
  if(k==='aperture'&&!db.chiavi_apertura)l.push('senza chiavi di apertura');if(k==='chiusure'&&!db.chiavi_chiusura)l.push('senza chiavi di chiusura');
  if(db.fisso||db.fless===false)l.push('orario fisso (turni A/B/C)');return l;};
 const res={};for(const p of list)res[p.nome]={};
 for(const [k] of KEYS){
  const pool=list.filter(p=>!(WEEKEND.has(k)&&(weekendOnly(p.db)||p.db.wk_disponibile===false)));
  const tv=pool.reduce((t,p)=>t+(p.v[k]||0),0),to=pool.reduce((t,p)=>t+(p.oq[k]||0),0),rate=to>0?tv/to:0;
  for(const p of list){const inpool=pool.includes(p),opp=p.o[k]||0,val=p.v[k]||0;
   const exp=inpool?rate*(p.oq[k]||0):val,dev=inpool?val-exp:0;
   const tol=k==='straordinario_ore'?Math.max(2,0.05*opp*num(p.db.fte)):Math.max(1,(WEEKEND.has(k)||k==='festivi'||k==='weekend_liberi'?P.tolWeekend:P.tolTipi)*opp);
   const lim=limits(p,k),a=Math.abs(dev);
   const stato=!opp?'nd':a<=tol?'equilibrato':lim.length?'giustificato':a<=2*tol?'monitorare':'riequilibrare';
   res[p.nome][k]={valore:Math.round(val*100)/100,opportunita:opp,atteso:Math.round(exp*100)/100,scostamento:Math.round(dev*100)/100,tolleranza:Math.round(tol*100)/100,stato,limitazioni:lim};}}
 for(const p of list){let cons=0;for(let i=p.seq.length-1;i>=0&&p.seq[i].dom;i--)cons++;let maxc=0,c=0;for(const s of p.seq){c=s.dom?c+1:0;maxc=Math.max(maxc,c);}
  out.persone.push({nome:p.nome,reparto:p.db.gruppo_presidio||'',contratto:num(p.db.fte),giorni:contractDays(p.db),presenza:{dal:p.prima,al:p.ultima,settimane:p.settimane},
   domeniche_consecutive_max:maxc,domeniche_consecutive_ora:cons,misure:res[p.nome]});}
 out.persone.sort((a,b)=>a.reparto.localeCompare(b.reparto)||a.nome.localeCompare(b.nome));
 out.significativi=out.persone.flatMap(p=>Object.entries(p.misure).filter(([,m])=>m.stato==='riequilibrare'||m.stato==='monitorare').map(([k,m])=>({nome:p.nome,misura:k,...m})));
 return out;
}
/** Periodi del report: settimana, mese, trimestre, anno, personalizzato, storico pluriennale. */
function periodOf(kind,ref,custom={}){const m=monday(ref)||monday(new Date().toISOString());const d=new Date(m+'T12:00:00Z');const y=d.getUTCFullYear(),mo=d.getUTCMonth();
 const iso=x=>x.toISOString().slice(0,10);
 if(kind==='settimana')return{dal:m,al:m};
 if(kind==='mese')return{dal:monday(iso(new Date(Date.UTC(y,mo,1,12)))),al:iso(new Date(Date.UTC(y,mo+1,0,12)))};
 if(kind==='trimestre'){const q=Math.floor(mo/3)*3;return{dal:monday(iso(new Date(Date.UTC(y,q,1,12)))),al:iso(new Date(Date.UTC(y,q+3,0,12)))};}
 if(kind==='anno'){const ry=R()?.referenceYear?.(m)||y;return{dal:monday(`${ry}-01-04`),al:addDays(monday(`${ry+1}-01-04`),-1)};}
 if(kind==='personalizzato')return{dal:custom.dal||null,al:custom.al||null};
 return{dal:null,al:null};}
const STATO={equilibrato:['ok','nella tolleranza'],monitorare:['warn','da monitorare'],riequilibrare:['bad','da riequilibrare'],giustificato:['u-muted','giustificato da vincoli'],nd:['u-muted','nessuna occasione']};
const SHOW=['domeniche','sabati','weekend_liberi','festivi','mattine','pomeriggi','spezzati','aperture','chiusure','straordinario_ore'];
function reportHtml(state,ctx={}){
 const st=state||S()||{},kind=ctx.eq96p||'anno',per=periodOf(kind,st.week_start,{dal:ctx.eq96dal,al:ctx.eq96al}),r=report(st,per);
 const opt=[['settimana','Settimana'],['mese','Mese'],['trimestre','Trimestre'],['anno','Anno'],['personalizzato','Periodo personalizzato'],['tutto','Storico pluriennale']];
 const cell=m=>{if(!m)return'<td></td>';const [c,l]=STATO[m.stato];const sig=m.stato==='monitorare'||m.stato==='riequilibrare';
  return `<td class="n ${sig?c:''}" title="${esc(`${l}: ${fmt(m.valore)} su ${fmt(m.opportunita)} occasioni, atteso ${fmt(m.atteso)} (±${fmt(m.tolleranza)})${m.limitazioni.length?' · '+m.limitazioni.join(', '):''}`)}">${fmt(m.valore)}${sig?` <small>(${m.scostamento>0?'+':''}${fmt(m.scostamento)})</small>`:''}${m.stato==='giustificato'?' <small>·</small>':''}</td>`;};
 return `<div class="u-card" data-eq96-report><h2>Equità e rotazioni</h2>
 ${ctx.noFilter?'':`<div class="u-form" style="margin-bottom:8px"><label class="u-field"><span>Periodo</span><select data-eq96-p>${opt.map(([k,l])=>`<option value="${k}" ${k===kind?'selected':''}>${l}</option>`).join('')}</select></label>
 ${kind==='personalizzato'?`<label class="u-field"><span>Dal</span><input type="date" data-eq96-dal value="${esc(ctx.eq96dal||'')}"></label><label class="u-field"><span>Al</span><input type="date" data-eq96-al value="${esc(ctx.eq96al||'')}"></label>`:''}</div>`}
 <p class="u-note">${r.settimane?`${r.settimane} settimane validate o pubblicate${r.dal?` (dal ${esc(r.dal)} al ${esc(r.al)})`:''}.`:'Nessuna settimana validata o pubblicata nel periodo.'} Il valore atteso è proporzionale alle occasioni reali di ogni persona (settimane in servizio, disponibilità, giorni di contratto): ferie, assenze e periodi prima dell'assunzione non creano debiti. Evidenziati solo gli scostamenti oltre la tolleranza; «·» = differenza giustificata da un vincolo (chiavi, giorno libero fisso, contratto weekend, orario fisso). Stessi criteri usati da Colab.</p>
 ${r.persone.length?`<div class="u-scroll"><table class="u-tab" data-eq96-tab><thead><tr><th>Persona</th><th>Reparto</th><th class="n">Contratto</th><th>Presenza</th>${SHOW.map(k=>`<th class="n">${esc(KEYS.find(x=>x[0]===k)[1])}</th>`).join('')}<th class="n" title="Massimo di domeniche lavorate di fila nel periodo">Dom. di fila</th></tr></thead><tbody>
 ${r.persone.map(p=>`<tr data-eq96-row="${esc(p.nome)}"><td>${esc(p.nome)}</td><td>${esc(p.reparto)}</td><td class="n">${fmt(p.contratto)} h · ${p.giorni} gg</td><td><small>${p.presenza.settimane} sett.${p.presenza.dal?` dal ${esc(p.presenza.dal)}`:''}</small></td>${SHOW.map(k=>cell(p.misure[k])).join('')}<td class="n ${p.domeniche_consecutive_max>=4?'warn':''}">${p.domeniche_consecutive_max}</td></tr>`).join('')}</tbody></table></div>`:''}
 ${r.significativi.length?`<h3>Squilibri da guardare (${r.significativi.length})</h3><ul class="u-list" data-eq96-sig>${r.significativi.slice(0,40).map(s=>`<li class="${STATO[s.stato][0]}">${esc(s.nome)} · ${esc(KEYS.find(x=>x[0]===s.misura)[1].toLowerCase())}: ${fmt(s.valore)} contro ${fmt(s.atteso)} attese (${s.scostamento>0?'+':''}${fmt(s.scostamento)}, tolleranza ±${fmt(s.tolleranza)}) — ${STATO[s.stato][1]}. Colab riequilibra gradualmente nelle prossime settimane.</li>`).join('')}</ul>`:(r.settimane?'<p class="u-note ok">Nessuno squilibrio significativo nel periodo.</p>':'')}
 </div>`;
}
function bindReport(box,ctx,rerender){if(!box||box.__eq96)return;box.__eq96=true;
 box.addEventListener('change',e=>{const t=e.target;if(t.matches('[data-eq96-p]'))ctx.eq96p=t.value;else if(t.matches('[data-eq96-dal]'))ctx.eq96dal=t.value;else if(t.matches('[data-eq96-al]'))ctx.eq96al=t.value;else return;rerender?.();});}

const api={memory,memoryHtml,enrich,applyToPayload,planning,renderPlanning,signature,report,periodOf,reportHtml,bindReport,PARAMETRI:P,KEYS};
if(typeof module==='object'&&module.exports)module.exports=api;
root.GOPV96Equita=api;
})(typeof window!=='undefined'?window:globalThis);
