'use strict';
// Revisione straordinaria 17/12, pacchetto allegato da Marco (Confronto_Orari_PV): anomalie 10, 01 (server) e 02 (dati
// di prima di RS-02). Dati SINTETICI, server isolato in una cartella temporanea. Il modulo rotation93 NON viene caricato
// dal test: deve caricarlo il controllo da solo, come sul server.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const W=require('../app/week-audit83.js'),A=require('../app/approval83.js'),R=require('../app/resoconto99.js'),S=require('../app/salvataggi97.js');
a.equal(globalThis.GOPV93Rotation,undefined,'premessa: classificatore non precaricato');
const w='2026-11-09',copy=structuredClone;
function seed(){const d={week_start:w,week_status:'bozza',scheduler_cfg:{apertura:'09:00',chiusura:'13:00',chiusura_policy:'riposo_tutti',presidio_min_default:1,chiuso_gg:{MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true}},
 turni_db:{ANNA:{matricola:'001',fte:4,chiavi_apertura:true,chiavi_chiusura:true,gruppo_presidio:'CASSA',indennita_cassa:true}},
 entries:Object.fromEntries(R.DAYS.map(g=>[g,[]]))};d.entries.LUN.push({dipendente:'ANNA',e1:'09:00',u1:'13:00',generated_by_solver:true});return d;}
const publish=d=>{d.week_status='pubblicata';R.recordPublication(d);return A.validateApproval(d,null,'pubblicata');};
const due2=d=>{d.scheduler_cfg.chiuso_gg.MAR=false;d.turni_db.ANNA.fte=8;d.entries.MAR=copy(d.entries.LUN);d.scheduler_cfg.rules_v61={vincoli:{tipologie_settimana:'hard'},limiti:{max_aperture_sett:1}};return d;};

// ── 10: massimo aperture obbligatorio, turni generati dal motore ──
{const r=publish(due2(seed()));a.ok(r?.approvalRejected,'10: pubblicazione respinta');a.ok(r.issues.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'),'10: motivo massimo aperture');
 // eccezione concordata: turni tutti inseriti a mano = avviso, non blocco
 const m=due2(seed());for(const g of ['LUN','MAR'])m.entries[g][0].generated_by_solver=false;
 const au=W.forState(m).auditSchedule();a.ok(!au.errors.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO')&&au.warnings.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'),'10: turni a mano = solo avviso');
 // regola preferenziale = avviso
 const p=due2(seed());p.scheduler_cfg.rules_v61.vincoli.tipologie_settimana='soft';a.equal(publish(p),null,'10: preferenziale non blocca');
 console.log('PASS 10 massimo aperture obbligatorio controllato anche senza classificatore precaricato (eccezione turni a mano e preferenziale invariate)');}

// ── 01: ripristino «Persone» senza chiavi su settimana pubblicata ──
{const d=seed();a.equal(publish(d),null);a.equal(d.hard_validation_v70.ok,true);
 const v=copy(d);S.apply(v,{turni_db:{ANNA:{...d.turni_db.ANNA,chiavi_apertura:false}}},'persone');
 a.equal(A.validateApproval(v,d,'ripristino'),null,'01: il ripristino non viene respinto (dati dell’utente)');
 a.equal(v.week_status,'pubblicata','01: stato e preventivo restano (D-376)');a.ok(v.versioni_settimana_v271[w].preventivo);
 a.equal(v.hard_validation_v70.ok,false,'01: certificazione del server ora negativa');a.equal(v.hard_validation_v70.ricontrollo,true);
 a.ok(v.hard_validation_v70.errors.some(x=>x.code==='CHIAVI_APERTURA'));a.ok(v.hard_validation_v70.certificata_il,'01: data della certificazione originale conservata');
 const back=copy(v);back.turni_db.ANNA.chiavi_apertura=true;A.validateApproval(back,v,'ripristino');a.equal(back.hard_validation_v70.ok,true,'01: chiavi rimesse = certificazione di nuovo positiva');
 console.log('PASS 01 settimana pubblicata con dati cambiati: il server ricontrolla, certificazione negativa (pubblicata · da ricontrollare), torna positiva se corretta');}

// ── 02: database di prima di RS-02 (solo last_solver_import_v70) ──
{const d=seed();d.turni_db.ANNA.fte=3;d.last_solver_import_v70={week_start:w,overtime_per_employee:{ANNA:1}};
 a.equal(W.forState(d).auditSchedule().ok,true,'02: base legacy valida');
 a.equal(W.migrateOvertime(d),true,'02: migrazione eseguita');a.equal(d.straordinari_v375[w].per_dipendente.ANNA,1);a.equal(d.straordinari_v375[w].migrato,true);
 d.last_solver_import_v70={week_start:'2026-11-16',overtime_per_employee:{}};a.equal(W.migrateOvertime(d),true);
 a.equal(W.forState(d).auditSchedule().ok,true,'02: dopo l’import di un’altra settimana gli straordinari restano');
 a.equal(W.migrateOvertime(d),false,'02: migrazione idempotente');
 const e=seed();e.straordinari_v375={[w]:{per_dipendente:{ANNA:2}}};e.last_solver_import_v70={week_start:w,overtime_per_employee:{ANNA:1}};W.migrateOvertime(e);a.equal(e.straordinari_v375[w].per_dipendente.ANNA,2,'02: la voce per settimana esistente vince');
 console.log('PASS 02 straordinari di un database precedente copiati per settimana prima di un nuovo import');}

// ── stesso verdetto dal server reale (HTTP, database temporaneo) ──
(async()=>{const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rs-pkg-'));const wait=t=>new Promise(r=>setTimeout(r,t));
 const h=spawn(process.execPath,[path.join(__dirname,'..','app','server.js')],{cwd:tmp,env:{PATH:process.env.PATH,HOME:tmp,USERPROFILE:tmp,LOCALAPPDATA:tmp},stdio:'ignore'});
 try{let info;for(let i=0;i<150&&!info;i++){await wait(80);try{info=JSON.parse(fs.readFileSync(path.join(tmp,'GestioneOrariPV','server.json')));}catch{}}a.ok(info,'server isolato');
  const send=async(action,body={})=>{const r=await fetch('http://127.0.0.1:'+info.port+'/api/state/'+action,{method:'POST',headers:{'Content-Type':'application/json','x-gopv-token':info.token},body:JSON.stringify(body)});return {code:r.status,j:await r.json()};};
  const d10=due2(seed());d10.week_status='pubblicata';R.recordPublication(d10);
  const r10=await send('save',{payload:JSON.stringify(d10),reason:'pubblicata',expectedRevision:null});
  a.equal(r10.code,422,'10 server: rifiutata');a.ok(r10.j.issues.some(x=>x.code==='TIPOLOGIA_OLTRE_MASSIMO'));
  const d=seed();d.week_status='pubblicata';R.recordPublication(d);const s1=await send('save',{payload:JSON.stringify(d),reason:'pubblicata',expectedRevision:null});a.equal(s1.code,200);
  const v=JSON.parse((await send('load')).j.payload);S.apply(v,{turni_db:{ANNA:{...d.turni_db.ANNA,chiavi_apertura:false}}},'persone');
  const s2=await send('save',{payload:JSON.stringify(v),reason:'ripristino',expectedRevision:s1.j.revision});a.equal(s2.code,200);
  const st=JSON.parse((await send('load')).j.payload);a.equal(st.week_status,'pubblicata');a.equal(st.hard_validation_v70.ok,false,'01 server: certificazione negativa salvata nel database');
  console.log('PASS server: 10 respinta (422, massimo aperture), 01 certificazione negativa salvata');
 }finally{h.kill();await wait(300);fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
