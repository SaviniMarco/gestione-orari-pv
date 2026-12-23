'use strict';
// EV-23 (blocco F): sostituzione di un'assenza. Dati SINTETICI. Proposte simulate con il controllo finale (stesse regole),
// mai chi ha «R» o è assente, nessuna scrittura finché il direttore non conferma, ordine per copertura recuperata.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const S=require(app('sostituzioni100.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function state(){const entries={};DAYS.forEach(g=>entries[g]=[]);
 const row=(n,e1,u1,e2,u2)=>({dipendente:n,e1,u1,e2:e2||'',u2:u2||'',_grp:'VENDITA',dept:'VENDITA'});
 entries.LUN=[row('Anna','11:00','15:00'),row('Bruno','09:00','15:00'),row('Carla','15:00','21:00'),row('Dario','15:00','21:00'),{dipendente:'Elena',e1:'',u1:'',riposo_esplicito:true,solver_mode:'locked'}];
 const db=n=>({fte:30,giorni_lav_contratto:5,riposi_min:1,matricola:n,gruppo_presidio:'VENDITA',chiavi_apertura:true,chiavi_chiusura:true});
 return {week_start:'2027-03-01',turni_db:Object.fromEntries(['Anna','Bruno','Carla','Dario','Elena','Franco'].map(n=>[n,db(n)])),entries,gruppi_presidio:[{nome:'VENDITA'}],
  scheduler_cfg:{gran_slot:15,apertura_gg:Object.fromEntries(DAYS.map(g=>[g,'09:00'])),chiusura_gg:Object.fromEntries(DAYS.map(g=>[g,'21:00'])),chiuso_gg:{MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true},
   presidio_min_default:2,chiusura_policy:'riposo_tutti',rules_v61:{vincoli:{ore_contrattuali:'soft'},limiti:{max_ore_giorno:10,min_ore_turno:3,apertura_min_chiavi:1,chiusura_min_chiavi:1}}}};}
// Carla in malattia lunedì: si perde 15-21
const D=state();const lost=S.lostShift(D.entries.LUN.find(r=>r.dipendente==='Carla'));
a.deepEqual(lost.segs,[{a:900,b:1260}]);
Object.assign(D.entries.LUN.find(r=>r.dipendente==='Carla'),{e1:'',u1:'',causale:'MALATTIA'});
const snap=JSON.stringify(D);
const r=S.propose(D,'Carla','LUN',lost);
a.equal(JSON.stringify(D),snap,'nessuna scrittura durante la simulazione');
a.equal(r.scoperto.store,480,'prima: 1 persona mancante 9-11 e 15-21 = 480 minuti-persona');
a.ok(r.scartate.some(x=>x.nome==='Elena'&&/riposo deciso/.test(x.motivo)),'«R» mai proposto');
a.ok(!r.proposte.some(p=>p.nome==='Elena'||p.nome==='Carla'));
a.ok(r.proposte.length>=2,JSON.stringify(r.proposte.map(p=>p.nome)));
a.deepEqual(r.proposte.map(p=>p.lettera).slice(0,2),['A','B']);
const first=r.proposte[0];a.equal(first.scoperto_dopo,120,'la prima proposta copre tutto il turno perso (resta il buco 9-11 già presente)');
a.ok(r.proposte.every((p,i,L)=>i===0||L[i-1].recuperati>=p.recuperati),'ordinate per copertura recuperata');
const fr=r.proposte.find(p=>p.nome==='Franco');a.ok(fr,'Franco libero (cella vuota) viene chiamato');a.equal(fr.tipo,'chiama');a.equal(fr.ore_aggiuntive,6);
const an=r.proposte.find(p=>p.nome==='Anna');a.ok(an,'Anna 11-15 può allungare');a.equal(an.tipo,'estendi');a.equal(an.parziale,true,'oltre 6 h continue non si può: estensione parziale');
a.deepEqual(an.segs,[{a:660,b:1020}],'11-17');a.ok(an.conseguenze.some(c=>/allunga il turno di 2 h.*parziale/.test(c)),an.conseguenze.join('|'));
a.ok(r.scartate.some(x=>x.nome==='Bruno'&&/più di 6 h di fila/.test(x.motivo)),'Bruno 9-15: già 6 h continue, nessuna estensione');
console.log('PASS EV-23 proposte: «R» e assenti esclusi, simulazione senza scritture, ordine per copertura, chiamata e estensione con ore aggiuntive');
// regole del controllo finale: oltre le ore massime (turno a mano) = avviso mostrato come conseguenza; oltre 6 h continue = scartata
const D2=state();D2.scheduler_cfg.rules_v61.limiti.max_ore_giorno=5;Object.assign(D2.entries.LUN.find(r=>r.dipendente==='Carla'),{e1:'',u1:'',causale:'MALATTIA'});
const r2=S.propose(D2,'Carla','LUN',lost);const fr2=r2.proposte.find(p=>p.nome==='Franco');
a.ok(fr2&&fr2.avvisi.some(x=>/massimo 5h/.test(x)),JSON.stringify(fr2&&fr2.avvisi));a.ok(fr2.conseguenze.some(x=>/massimo 5h/.test(x)));
a.ok(r2.proposte.indexOf(fr2)>r2.proposte.findIndex(p=>p.recuperati===fr2.recuperati&&!p.avvisi.length)||!r2.proposte.some(p=>p.recuperati===fr2.recuperati&&!p.avvisi.length),'a parità di copertura prima chi non ha avvisi');
console.log('PASS EV-23 regole del controllo finale: turno oltre le ore massime proposto con avviso («'+fr2.avvisi[0].slice(0,60)+'»); oltre 6 h continue scartato');
// applica: solo dopo conferma, scrive solo la riga scelta
const D3=JSON.parse(snap);const other=JSON.stringify(D3.entries.LUN.filter(x=>x.dipendente!==first.nome));
S.apply(D3,first);
const row=D3.entries.LUN.find(x=>x.dipendente===first.nome);a.ok(GOPVHours.rowMinutes(row)>0);a.match(row.note,/sostituzione/);
a.equal(JSON.stringify(D3.entries.LUN.filter(x=>x.dipendente!==first.nome)),other,'le altre righe non cambiano');
a.equal(S.shortage(D3,'LUN').store,120);
console.log('PASS EV-23 applica: scritta solo la riga di',first.nome,'(nota «sostituzione»), presidio coperto');
// senza turno perso noto: si usano le fasce scoperte del giorno
const r4=S.propose(JSON.parse(snap),'Carla','LUN',null);a.deepEqual(r4.finestra,[{a:540,b:660},{a:900,b:1260}]);a.ok(r4.proposte.length>0);
console.log('PASS EV-23 senza turno perso: finestra = fasce scoperte del giorno (9–11 e 15–21)');
// EV-24 ottimizza selezione: solo dentro la fascia scelta, pochi cambiamenti, stato attuale conservato se non migliora
{const D5=JSON.parse(snap);const snap5=JSON.stringify(D5);
 const o=S.optimize(D5,'LUN',{a:900,b:1080});
 a.equal(JSON.stringify(D5),snap5,'ottimizzazione simulata: nessuna scrittura');
 a.equal(o.prima,180,'selezione 15-18: 1 persona mancante per 3 h');a.equal(o.dopo,0);a.ok(o.migliorato);a.ok(o.passi.length>=1&&o.passi.length<=2,JSON.stringify(o.passi));
 a.equal(o.fuori_dopo,o.fuori_prima,'fuori dalla selezione la mancanza non cambia (9-11 e 18-21 restano)');
 for(const st of o.passi)for(const sg of st.segs){const was=(D5.entries.LUN.find(r=>r.dipendente===st.nome)||{});const old=GOPVHours.segments(was).map(x=>({a:x.from,b:x.to}));
  for(let m=sg.a;m<sg.b;m++)if(m<900||m>=1080)a.ok(old.some(x=>x.a<=m&&m<x.b),st.nome+': minuto '+m+' aggiunto fuori selezione');}
 S.applyOptimize(D5,o);a.equal(S.shortage(D5,'LUN').slots.filter(x=>x.t>=900&&x.t<1080).length,0);
 console.log('PASS EV-24 ottimizza 15–18: da 3 h a 0 con',o.passi.length,'cambiamento/i (',o.passi.map(p=>p.nome).join(', '),'), nulla fuori selezione');
 const D6=JSON.parse(snap);const o6=S.optimize(D6,'LUN',{a:900,b:1080,names:['Bruno']});
 a.equal(o6.migliorato,false);a.equal(o6.passi.length,0);a.equal(o6.ampliamento,'tutta la giornata');a.ok(o6.scartate.some(x=>x.nome==='Bruno'));
 console.log('PASS EV-24 impossibile con la sola persona scelta: nessuna modifica, motivo («'+o6.scartate[0].motivo.slice(0,50)+'») e ampliamento minimo suggerito');}
