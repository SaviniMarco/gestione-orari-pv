'use strict';
// EV-14 (blocco C): controllo preventivo per fascia con le attività operative, dati SINTETICI.
// Stessa capacità condivisa tra presidio, reparti e attività (chi scarica alle 10 non è in vendita alle 10), attività che
// contano nel presidio vendita, persone abilitate insufficienti, monte ore della settimana, attività non obbligatoria =
// solo obiettivo, disponibilità teorica/effettiva/impegnata/residua alla fascia, copertura reparti, nessuna attività =
// risultato identico.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
require(app('presidi95.js'));const F=require(app('feasibility92.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const pay=(people,acts,extra={})=>({week_start:'2027-03-01',config:{gran_slot:15,apertura_min:540,chiusura_min:1140,chiuso_gg:{SAB:true,DOM:true},presidio_min_default:2,ore_full_time:40,
 chiusura_policy:'riposo_tutti',apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
 gruppi_presidio:extra.gruppi||[],dipendenti:people.map(p=>({giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],fte:40,...p})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{},
 ...(acts?{attivita_v100:acts}:{})});
const slots=(d,a,b,mn,mx=mn)=>{const o=[];for(let s=a;s<b;s+=15)o.push([d,s,mn,mx]);return o;};
const act=(o)=>({id:'att-001',gruppo:'ATT:ATT-001',nome:'Scarico merce',vendita:false,obbligatoria:true,abilitati:[],obbligatori:[],obbligatori_assenti:[],responsabili:[],responsabili_min:0,slot_min:[],totali:[],fuori_apertura_min:0,...o});
const P3=[{nome:'P1'},{nome:'P2'},{nome:'P3'}],ALL=['P1','P2','P3'];
const slotProbs=r=>r.problemi.filter(p=>p.giorno==='LUN'&&p.dal);

// A) presidio 2 + scarico obbligatorio di 2 persone 10-12 con 3 persone: impossibile; senza attività nessuna mancanza
const base=F.analyze(pay(P3));a.equal(slotProbs(base).length,0,JSON.stringify(base.problemi));
const rA=F.analyze(pay(P3,[act({abilitati:ALL,slot_min:slots('LUN',600,720,2)})]));
const pA=slotProbs(rA);a.ok(pA.length>=1,JSON.stringify(rA.problemi));a.ok(pA.every(p=>p.dal==='10:00'&&p.al==='12:00'),JSON.stringify(pA));
console.log(`PASS A: presidio 2 + scarico 2 persone con 3 presenti → mancanza certa LUN 10-12 («${pA[0].tipo}»), senza attività nessuna`);
// B) la stessa attività conta nel presidio vendita: nessuna mancanza
const rB=F.analyze(pay(P3,[act({abilitati:ALL,vendita:true,slot_min:slots('LUN',600,720,2)})]));a.equal(slotProbs(rB).length,0,JSON.stringify(rB.problemi));
console.log('PASS B: attività che conta nel presidio vendita → nessuna mancanza');
// C) una sola persona abilitata per un'attività da 2: «Attività … impossibile» con motivo
const rC=F.analyze(pay([...P3,{nome:'P4'},{nome:'P5'}],[act({abilitati:['P1'],slot_min:slots('LUN',600,720,2)})]));
const pC=rC.problemi.find(p=>/^Attività «Scarico merce» impossibile/.test(p.tipo));a.ok(pC,JSON.stringify(rC.problemi));a.equal(pC.attivita,'att-001');a.match(pC.perche,/abilitate: 1/);a.match(pC.dove_correggere,/Catalogo attività/);// D-387: voce rinominata
a.match(pC.dove,/attività «Scarico merce»/);
console.log('PASS C: persone abilitate insufficienti → «Attività «Scarico merce» impossibile», dove correggere: Attività operative');
// D) monte ore settimanale oltre le ore delle abilitate (1 persona da 10 h, monte 20 h)
const rD=F.analyze(pay([...P3,{nome:'P4'},{nome:'W',fte:10}],[act({nome:'Ordini web',abilitati:['W'],totali:[{slots:DAYS.slice(0,5).flatMap(d=>Array.from({length:40},(_,i)=>[d,540+i*15])),need:80,max_per_slot:1}]})]));
const pD=rD.problemi.find(p=>/Ore della settimana insufficienti · attività «Ordini web»/.test(p.tipo));a.ok(pD,JSON.stringify(rD.problemi.map(p=>p.tipo)));a.equal(pD.ore_mancanti,10);
console.log('PASS D: monte ore della settimana 20 h con 10 h disponibili → mancano 10 h');
// E) attività non obbligatoria: nessuna mancanza certa, solo obiettivo a rischio
const pE=pay(P3,[act({obbligatoria:false,abilitati:ALL,slot_min:slots('LUN',600,720,2)})]);
a.equal(slotProbs(F.analyze(pE)).length,0);const lv=F.analyzeLevels(pE);a.ok(!lv.problemi.some(p=>p.giorno==='LUN'&&p.dal),'non è mancanza');a.ok((lv.obiettivi||[]).some(p=>p.giorno==='LUN'&&p.dal==='10:00'),JSON.stringify(lv.obiettivi));
console.log('PASS E: attività non obbligatoria → solo obiettivo a rischio, nessuna mancanza certa');
// F) disponibilità alla fascia
const pF=pay([...P3,{nome:'P4',indisponibile_settimana:['LUN']}],[act({abilitati:ALL,slot_min:slots('LUN',600,720,2)})]);
const sF=F.slotAvailability(pF,'LUN',600);a.deepEqual([sF.teorica,sF.effettiva,sF.attivita_fuori_presidio,sF.richiesta,sF.residua,sF.esito],[4,3,2,2,-1,'rosso'],JSON.stringify(sF));
a.equal(sF.assenti[0].nome,'P4');const sF2=F.slotAvailability(pF,'LUN',540);a.deepEqual([sF2.residua,sF2.esito],[1,'giallo']);a.equal(F.slotAvailability(pF,'SAB',600),null);
console.log('PASS F: LUN 10:00 teorica 4, effettiva 3 (P4 assente), attività 2, richiesta 2 → residua −1 (rosso); 09:00 residua 1 (giallo)');
// G) copertura reparti: persone impegnate nell'attività obbligatoria non coprono il reparto
const gr=[{nome:'CALZATURE',fasce_v95:Object.fromEntries(DAYS.slice(0,5).map(d=>[d,[{dal:'09:00',al:'19:00',min:1,des:1}]])),festivi_v95:[],modalita_v95:'hard',vincolo_min_attivo:true,segue_curva_ingressi:false}];
const ppl=[{nome:'C1',gruppo_presidio:'CALZATURE'},{nome:'C2',gruppo_presidio:'CALZATURE'},{nome:'V1'},{nome:'V2'}];
const g0=F.groupCoverage(pay(ppl,null,{gruppi:gr})).reparti[0],g1=F.groupCoverage(pay(ppl,[act({abilitati:['C1','C2'],slot_min:slots('LUN',600,720,2)})],{gruppi:gr})).reparti[0];
a.equal(g0.ore_mancanti,0);a.equal(g1.ore_mancanti,2,JSON.stringify(g1));a.ok(g1.fasce.some(f=>f.giorno==='LUN'&&f.dal==='10:00'&&f.al==='12:00'));
console.log('PASS G: copertura reparti — C1 e C2 allo scarico 10-12 → CALZATURE scoperto 2 h LUN 10-12');
// H) nessuna attività: risultato identico con o senza chiave vuota
const h0=pay(P3),h1=pay(P3,[]);a.equal(JSON.stringify(F.analyze(h0)),JSON.stringify(F.analyze(h1)));a.equal(JSON.stringify(F.groupCoverage(h0)),JSON.stringify(F.groupCoverage(h1)));
console.log('PASS H: senza attività il controllo è identico');
// I) «Prepara la settimana»: la riga della mancanza porta la disponibilità alla fascia
const PR=require(app('prepare94.js'));const rI=PR.analyze(pay(P3,[act({abilitati:ALL,slot_min:slots('LUN',600,720,2)})]),{});
const rowI=rI.righe.find(r=>r.categoria==='mancanza'&&r.disponibilita);a.ok(rowI,JSON.stringify(rI.righe.map(r=>r.testo)));a.equal(rowI.disponibilita.residua,-1);a.equal(rI.stato,'Mancanza certa');
console.log('PASS I: Prepara la settimana mostra margine −1 alle 10:00 nella riga della mancanza');
// J) Risoluzione guidata: annullare o spostare l'attività solo questa settimana, con prima/dopo, senza toccare la serie
{const R=require(app('risorse100.js'));const old=global.D,oldC=global.GOPV92Coverage;
 try{global.D={week_start:'2027-03-01',week_status_by_week:{},scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{SAB:true,DOM:true}},turni_db:Object.fromEntries(ALL.map(n=>[n,{nome:n}]))};
  R.upsert(global.D,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['LUN'],ogni_n:1,inizio:'',date:[],giorno_mese:1},persone:{obbligatorie:[],preferenziali:[],abilitate:ALL,escluse:[],responsabili:[]}}));
  global.GOPV92Coverage={dryRunPayload:()=>({payload:pay(P3,R.solverBlock(global.D,{gran:15})||undefined)})};
  const payload=global.GOPV92Coverage.dryRunPayload().payload,prob=PR.analyze(payload,{}).righe.find(r=>r.categoria==='mancanza'&&r.giorno==='LUN');a.ok(prob);
  const occ=PR.actInSlot(prob);a.equal(occ.length,1);a.equal(occ[0].def.nome,'Scarico merce');
  const v1=PR.actPreview(payload,prob,occ[0],'annulla');a.ok(v1.ok);a.match(v1.righe[1],/prima → 0 dopo/);a.ok(v1.risolte.length>=1);
  const v2=PR.actPreview(payload,prob,occ[0],'sposta','07:00','09:00');a.ok(v2.ok,JSON.stringify(v2));a.match(v2.righe[0],/da 10–12 a 7–9/);a.match(v2.righe[1],/→ 0 dopo/);
  a.equal(R.byId(global.D,'att-001').eccezioni.length,0,'la prova non salva nulla');
  const v3=PR.actPreview(payload,prob,occ[0],'sposta','','');a.equal(v3.ok,false);
  a.ok(PR.actApply(occ[0],v2.eccezione));const ex=R.byId(global.D,'att-001').eccezioni;a.equal(ex.length,1);a.equal(ex[0].tipo,'sposta');a.equal(ex[0].ora_da,'07:00');
  a.equal(R.byId(global.D,'att-001').ora_da,'10:00','la serie non cambia');
  a.equal(PR.analyze(global.GOPV92Coverage.dryRunPayload().payload,{}).mancanze,0,'dopo lo spostamento nessuna mancanza');
  console.log('PASS J: Risolvi → annulla o sposta l’attività solo questa settimana, prima/dopo (mancanze 1 → 0), serie invariata');
 }finally{if(old===undefined)delete global.D;else global.D=old;if(oldC===undefined)delete global.GOPV92Coverage;else global.GOPV92Coverage=oldC;}}
// K) Incastri obbligati con propagazione: solo P1 sa fare lo scarico → P1 obbligato; la CASSA (P1 o P2) resta a P2
{const cassa=[{nome:'CASSA',solo_cassa:true,fasce_v95:Object.fromEntries(DAYS.slice(0,5).map(d=>[d,[{dal:'09:00',al:'19:00',min:1,des:1}]])),festivi_v95:[],modalita_v95:'hard',vincolo_min_attivo:true,segue_curva_ingressi:false}];
 const pK=pay([{nome:'P1',indennita_cassa:true},{nome:'P2',indennita_cassa:true},{nome:'P3'},{nome:'P4'}],[act({abilitati:['P1'],slot_min:slots('LUN',600,720,1)})],{gruppi:cassa});
 const before=JSON.stringify(pK),fK=F.forcedAssignments(pK);
 const p1=fK.find(x=>x.persona==='P1'&&x.giorno==='LUN'&&x.tipo==='attivita');a.ok(p1,JSON.stringify(fK));a.deepEqual([p1.dal,p1.al,p1.dove],['10:00','12:00','Scarico merce']);
 const p2=fK.find(x=>x.persona==='P2'&&x.giorno==='LUN'&&x.tipo==='reparto'&&x.dal==='10:00');a.ok(p2,JSON.stringify(fK));a.equal(p2.al,'12:00');a.equal(p2.dove,'CASSA');
 a.ok(!fK.some(x=>x.giorno==='MAR'),'martedì nessun incastro: due persone per la cassa');a.equal(JSON.stringify(pK),before,'nessuna modifica al file per Colab');
 console.log('PASS K: incastri obbligati — P1 allo scarico LUN 10-12 ⇒ P2 in cassa 10-12 (propagazione), nessun vincolo aggiunto');}
// L) Mappa coperture delle attività: controllo a 15' (una fascia scoperta non si compensa con un'altra eccedente)
{const R=require(app('risorse100.js'));const D={week_start:'2027-03-01',scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{SAB:true,DOM:true}},turni_db:{P1:{},P2:{},P3:{}},entries:{}};
 R.upsert(D,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:2,persone_desiderate:2,persone_max:2,ricorrenza:{tipo:'giorni',giorni:['LUN'],ogni_n:1,inizio:'',date:[],giorno_mese:1}}));
 R.upsert(D,R.blank({nome:'Ordini web',modalita:'monte_settimana',monte_min:120,obbligatoria:false,persone_min:1,persone_desiderate:1,persone_max:1,ricorrenza:{tipo:'settimanale',giorni:['MAR'],ogni_n:1,inizio:'',date:[],giorno_mese:1}}));
 // 10-11 tre persone (una oltre il massimo), 11-12 una sola: in media 2, ma 11-12 è scoperta
 D.entries.LUN=[{dipendente:'P1',e1:'09:00',u1:'15:00',attivita:[{id:'att-001',da:'10:00',a:'12:00'}]},{dipendente:'P2',e1:'09:00',u1:'15:00',attivita:[{id:'att-001',da:'10:00',a:'11:00'}]},{dipendente:'P3',e1:'09:00',u1:'15:00',attivita:[{id:'att-001',da:'10:00',a:'11:00'}]}];
 D.entries.MER=[{dipendente:'P3',e1:'09:00',u1:'15:00',attivita:[{id:'att-002',da:'09:00',a:'10:00'}]}];
 const cw=R.coverageWeek(D),sc=cw.find(r=>r.id==='att-001'),wb=cw.find(r=>r.id==='att-002');
 a.deepEqual([sc.cells[0].req,sc.cells[0].miss,sc.cells[0].over,sc.cells[0].worst],[240,60,60,'bad'],JSON.stringify(sc.cells[0]));a.equal(sc.cells[1],null);
 a.deepEqual([wb.sett.req,wb.sett.have,wb.sett.miss,wb.sett.worst],[120,60,60,'pref']);a.equal(wb.tot.worst,'pref');
 a.deepEqual(R.coverageWeek({week_start:'2027-03-01'}),[]);
 console.log('PASS L: mappa attività — LUN 10-11 eccedente non compensa 11-12 scoperta (−1 h·p, ⛔); monte web 1/2 h');}
