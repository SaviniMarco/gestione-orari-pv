'use strict';
// Audit coerenza simultanea 14/12 (98.5.0): anomalie A1–A4 sul programma reale (server + SQLite + Chromium), stessa
// configurazione nelle tre fasi: simulazione ferie, «Prepara la settimana» (controllo preventivo) e controllo finale su un
// orario fatto a mano. Le tre devono dire la stessa cosa (mancanza certa / nessuna). Dati SINTETICI.
// 98.5.0: ferie VERDE in A1, A3 (reparti ≠ cassa), A4; Prepara «nessuna impossibilità» in A4; qui fallisce.
const a=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process'),{chromium}=require('playwright');
const scen=require('./fixtures/cs_scenari.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'csan-')),delay=t=>new Promise(r=>setTimeout(r,t));fs.mkdirSync(path.join(root,'Documents'));
const srv=spawn(process.execPath,['app/server.js'],{env:{...process.env,HOME:root,LOCALAPPDATA:root,USERPROFILE:root,GOPV_TEST_TODAY:'2026-12-14'},stdio:'ignore'});
(async()=>{let info;for(let i=0;i<150&&!info;i++){await delay(100);try{info=JSON.parse(fs.readFileSync(path.join(root,'GestioneOrariPV','server.json')))}catch{}}
 const b=await chromium.launch();const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());require('./_dialoghi').auto(p,'si');
 await p.goto('http://127.0.0.1:'+info.port);await p.waitForFunction(()=>window.__GOPV_READY__===true&&window.GOPVFerie&&window.GOPV94Prepare);await p.waitForTimeout(4500);
 const cases=[['A1'],['A2'],['A3','CALZATURE'],['A3','TESSILE'],['A3','CASSA'],['A4','false'],['A4','true'],['A4C','false'],['A4C','true']];
 const res={};for(const [k,v] of cases){const S=scen(k,v);
  const out=await p.evaluate(([S,k])=>{Object.keys(D).forEach(x=>{if(!/^_/.test(x))delete D[x];});Object.assign(D,JSON.parse(JSON.stringify(S.state)));window._v61EnsureRules?.();
   const sim=GOPVFerie.simulate(D,{nome:S.away,dal:S.date,al:S.date},{alternative:0});
   const w=sim.settimane[0];
   // ferie registrate: Prepara la settimana e controllo finale
   D.ferie_annuali={2026:{[S.away]:{[S.date]:{tipo:'ferie',ore:8,stato:'approvato'}}}};
   let prep;try{const r=GOPV94Prepare.compute();prep={stato:r.analisi.stato,righe:r.analisi.righe.filter(x=>x.categoria==='mancanza').map(x=>(x.giorno||'')+' '+(x.fascia||'')+' '+x.tipo+' | '+(x.causa||x.perche||'')).slice(0,4)};}catch(e){prep={err:e.message};}
   // orario «migliore possibile» a mano: tutti i presenti 09–15, attività assegnate
   const pres=Object.keys(D.turni_db).filter(n=>n!==S.away);
   D.entries.LUN=pres.map(n=>({dipendente:n,_grp:D.turni_db[n].gruppo_presidio,e1:'09:00',u1:'15:00',e2:'',u2:''}));
   D.entries.LUN.push({dipendente:S.away,_grp:D.turni_db[S.away].gruppo_presidio,causale:'FERIE'});
   const acts=D.attivita_v100.catalogo;
   if(k==='A1'){D.entries.LUN.find(r=>r.dipendente==='LUCA').attivita=[{id:'att-sc',da:'10:00',a:'12:00'}];}
   if(k==='A2'){D.entries.LUN.find(r=>r.dipendente==='LUCA').attivita=[{id:'att-sc',da:'10:00',a:'12:00'}];}
   if(k==='A4'||k==='A4C'){const a=acts[0];D.entries.LUN.find(r=>r.dipendente==='LUCA').attivita=[{id:'att-sc',da:a.ora_da,a:a.ora_a}];}
   const A=GOPVWeekAudit.forState(D).auditSchedule();
   const fin=A.errors.filter(e=>/^LUN|LUN /.test(e.message)||e.message.includes('LUN')).map(e=>e.code+': '+e.message).slice(0,4);
   return {sim:{esito:sim.esito,dopo:w.dopo.esito,prima:w.prima.esito,problemi:w.dopo.problemi.map(x=>x.livello+' '+x.msg)},prep,fin};},[S,k]);
  res[k+(v?' '+v:'')]=out;console.log('=== '+k+(v?' '+v:''),'ferie',out.sim.esito,'| prepara',out.prep.stato,'| finale',out.fin.length);}
 const R=k=>res[k],J=JSON.stringify;
 // A1: le tre fasi vedono la mancanza; Prepara nomina entrambe le attività e la causa (non «presidio»)
 a.equal(R('A1').sim.esito,'rosso');a.equal(R('A1').prep.stato,'Mancanza certa');
 a.ok(R('A1').prep.righe.some(x=>/Preparazione ordini web/.test(x)&&/impegnate alla stessa ora in: LUCA \(attività «Scarico merce»\)/.test(x)&&/MARIO \(ferie\)/.test(x)),J(R('A1').prep));
 a.ok(R('A1').fin.some(x=>/^ATTIVITA_PERSONE_MANCANTI/.test(x)));
 // A2: presidio 2/3 in ferie, Prepara e finale
 a.equal(R('A2').sim.esito,'rosso');a.ok(R('A2').sim.problemi.some(x=>/presidio vendita 2\/3/.test(x)));a.ok(R('A2').prep.righe.some(x=>/Minimo negozio impossibile/.test(x)));a.ok(R('A2').fin.some(x=>/presidio 2\/3/.test(x)));
 // A3: ogni reparto
 for(const rep of ['CALZATURE','TESSILE','CASSA']){const o=R('A3 '+rep);a.equal(o.sim.esito,'rosso',rep);a.ok(o.prep.righe.some(x=>new RegExp('Minimo '+rep+' impossibile').test(x)),rep+J(o.prep));a.ok(o.fin.some(x=>new RegExp(rep+' 0/1').test(x)),rep);}
 // A4: chiavi all'apertura e alla chiusura; controprova true = nessuna mancanza nelle tre fasi
 for(const k of ['A4','A4C']){const o=R(k+' false'),t=R(k+' true');a.equal(o.sim.esito,'rosso',k);a.equal(o.prep.stato,'Mancanza certa',k+J(o.prep));
  a.ok(o.prep.righe.some(x=>/Chiavi (apertura|chiusura) impossibili/.test(x)&&/LUCA \(obbligatoria in attività «Scarico merce»/.test(x)),J(o.prep));a.ok(o.fin.some(x=>/^CHIAVI_/.test(x)));
  a.equal(t.sim.esito,'verde');a.equal(t.prep.stato,'Nessuna impossibilità evidente');a.deepEqual(t.fin,[]);}
 a.deepEqual(errs,[],'nessun errore JavaScript');
 console.log('PASS A1–A4: simulazione ferie, Prepara la settimana e controllo finale concordano (mancanza certa); controprove A4 senza mancanze');
 await b.close();srv.kill();})().catch(e=>{console.error(e);srv.kill();process.exit(1);});
