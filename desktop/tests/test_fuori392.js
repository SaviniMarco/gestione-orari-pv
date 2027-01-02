'use strict';
// D-392 (Marco 21/12, scheda «Sì, per giorno e per data» + 16:01 «minimo di persone come il presidio e flag su tutti o
// reparti o persone»): pre-apertura e post-chiusura SENZA attività. Regola per giorno della settimana, eccezione per data,
// a chi si applica; blocco per Colab; controllo finale (minimo e turni fuori orario ammessi); Prepara; Excel unico.
const a=require('node:assert/strict'),path=require('path');const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVCal=require(app('calendario330.js'));global.GOPVRisorse=require(app('risorse100.js'));
const F=require(app('fuori392.js'));global.GOPVFuori=F;global.GOPVWeekAudit=require(app('week-audit83.js'));const W=global.GOPVWeekAudit,M=require(app('master98.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const P=(r,m)=>({gruppo_presidio:r,fte:40,giorni_lav_contratto:5,riposi_min:2,matricola:m,fless:true,wk_disponibile:true});
const make=()=>({week_start:'2027-03-01',nome_pv:'Prova',week_status_by_week:{},ferie_annuali:{},produttivita:{},
 turni_db:{'ROSSI ANNA':P('CASSE','1'),'BIANCHI LUCA':P('CASSE','2'),'VERDI SARA':P('VENDITA','3'),'NERI PAOLO':P('VENDITA','4')},gruppi_presidio:[{nome:'CASSE',righe:2,min_persone:0},{nome:'VENDITA',righe:2,min_persone:0}],
 entries:Object.fromEntries(DAYS.map(g=>[g,[]])),scheduler_cfg:{apertura:'09:00',chiusura:'20:00',chiuso_gg:{DOM:true},presidio_min_default:0}});
// 1. regola e validazione
let D=make();
a.throws(()=>F.setGeneral(D,'pre','LUN',{minuti:50,min:2}),/passi di 15/);a.throws(()=>F.setGeneral(D,'pre','LUN',{minuti:60,min:99}),/persone/);
F.setGeneral(D,'pre','LUN',{minuti:60,min:2});F.setGeneral(D,'post','SAB',{minuti:'30',min:'1'});F.setGeneral(D,'pre','DOM',{minuti:60,min:2});
let W1=F.windows(D);a.deepEqual(W1.map(x=>[x.g,x.tipo,x.da,x.a,x.min]),[['LUN','pre','08:00','09:00',2],['SAB','post','20:00','20:30',1]],'1: finestre (domenica chiusa ignorata)');
a.equal(W1[0].ammessi.length,4,'1: predefinito = tutti');
F.setGeneral(D,'post','SAB',null);a.deepEqual(F.windows(D).map(x=>x.g),['LUN'],'1: valore vuoto = niente');
console.log('PASS 1 regola per giorno della settimana: minuti a passi di 15, giorno chiuso ignorato, vuoto = niente');
// 2. a chi si applica
F.setChi(D,'pre',{modo:'reparti',reparti:['CASSE']});a.deepEqual(F.eligible(D,'pre'),['ROSSI ANNA','BIANCHI LUCA']);
F.setChi(D,'pre',{modo:'persone',persone:['NERI PAOLO','VERDI SARA']});a.deepEqual(F.eligible(D,'pre').sort(),['NERI PAOLO','VERDI SARA']);
F.setChi(D,'pre',{modo:'tutti'});a.equal(F.eligible(D,'pre').length,4);
console.log('PASS 2 a chi si applica: tutti, reparti, persone');
// 3. eccezione per data (anche orario del giorno dal calendario)
F.setDate(D,'2027-03-02',{pre:{minuti:90,min:3}});F.setDate(D,'2027-03-01',{pre:{minuti:0,min:0}});
a.deepEqual(F.windows(D).map(x=>[x.g,x.da,x.min,x.src]),[['MAR','07:30',3,'D']],'3: data = vince sulla regola del giorno, 0 = niente');
D.produttivita={annual86:{years:{2027:{events:{'2027-03-02':{type:'Apertura speciale',from:'10:00',to:'22:00'}}}}}};
a.deepEqual(F.windows(D).map(x=>[x.da,x.a]),[['08:30','10:00']],'3: segue l’orario effettivo del giorno');
F.setDate(D,'2027-03-02',{});a.equal(F.dateOverride(D,'2027-03-02','pre'),undefined);D.produttivita={};
console.log('PASS 3 eccezione per data e orario effettivo del giorno');
// 4. blocco per Colab
D=make();F.setGeneral(D,'pre','LUN',{minuti:60,min:2});F.setChi(D,'pre',{modo:'reparti',reparti:['CASSE']});
a.deepEqual(F.solverBlock(D),{LUN:[{tipo:'pre',da:'08:00',a:'09:00',slots:[480,495,510,525],min:2,ammessi:['ROSSI ANNA','BIANCHI LUCA']}]});
a.equal(F.solverBlock(make()),null,'4: senza regola il file per Colab non cambia');
console.log('PASS 4 blocco per Colab (fasce, minimo, ammessi)');
// 5. controllo finale: turno alle 8 ammesso solo per chi è indicato; minimo segnalato
D.entries.LUN=[{dipendente:'ROSSI ANNA',_grp:'CASSE',e1:'08:00',u1:'14:00'},{dipendente:'VERDI SARA',_grp:'VENDITA',e1:'08:00',u1:'14:00'},{dipendente:'NERI PAOLO',_grp:'VENDITA',e1:'09:00',u1:'15:00'}];
let au=W.forState(D).auditSchedule(),codes=x=>[...au.errors].filter(e=>e.code===x);
a.deepEqual(codes('FUORI_APERTURA').map(e=>e.key),['FUORI_APERTURA|VERDI SARA|LUN|0'],'5: fuori orario solo chi non è ammesso');
a.equal(codes('FUORI_ORARIO_MINIMO').length,0,'5: presenti in 2 (conta chiunque ci sia)');
D.entries.LUN[1].e1='08:30';au=W.forState(D).auditSchedule();
const mi=codes('FUORI_ORARIO_MINIMO');a.equal(mi.length,1);a.match(mi[0].message,/LUN 08:00–09:00: pre-apertura 1\/2 persone \(dalle 08:00\)/);
D.entries.LUN[1].causale='FERIE';au=W.forState(D).auditSchedule();a.match(codes('FUORI_ORARIO_MINIMO')[0].message,/1\/2/,'5: assenze non contano');
console.log('PASS 5 controllo finale: fuori orario ammesso per chi è indicato, minimo come il presidio');
// 6. Prepara: persone insufficienti
D=make();F.setGeneral(D,'pre','LUN',{minuti:60,min:2});F.setChi(D,'pre',{modo:'persone',persone:['ROSSI ANNA','BIANCHI LUCA']});
D.ferie_annuali={'2027':{'BIANCHI LUCA':{'2027-03-01':{tipo:'ferie',stato:'approvato'}}}};
a.deepEqual(F.feasibility(D).map(x=>[x.g,x.disponibili]),[['LUN',1]],'6: una sola persona libera');
D.turni_db['ROSSI ANNA'].off_days_fissi=['MAR'];F.setGeneral(D,'pre','MAR',{minuti:30,min:1});
a.deepEqual(F.feasibility(D).map(x=>x.g),['LUN'],'6: martedì BIANCHI c’è');
console.log('PASS 6 Prepara: segnala se tra le persone indicate non ce ne sono abbastanza');
// 7. Excel unico: colonne nel foglio Orari negozio, andata e ritorno, modifica, file vecchio
D=make();Object.entries(D.turni_db).forEach(([n,p])=>{const [c,nm]=n.split(' ');p.nome=n;p.cognome=c;p.nome_dip=nm;});F.setGeneral(D,'pre','LUN',{minuti:60,min:2});
let T=M.tables(D,2027);const O=T['Orari negozio'];a.deepEqual(O[0].slice(4),['Pre-apertura minuti','Pre-apertura persone','Post-chiusura minuti','Post-chiusura persone','Pre-apertura responsabili','Pre-apertura con le chiavi','Post-chiusura responsabili','Post-chiusura con le chiavi']);
a.deepEqual(O[1].slice(4),[60,2,'','','','','',''],'7: lunedì esportato');
let r=M.inspect(D,T);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.deepEqual(r.changes,[],JSON.stringify(r.changes));
T=M.tables(D,2027);T['Orari negozio'][1][4]='';T['Orari negozio'][1][5]='';T['Orari negozio'][6][6]=30;T['Orari negozio'][6][7]=2;
r=M.inspect(D,T);a.deepEqual(r.errors,[]);a.equal(F.general(r.next.scheduler_cfg,'LUN','pre'),null);a.deepEqual(F.general(r.next.scheduler_cfg,'SAB','post'),{minuti:30,min:2});
T=M.tables(D,2027);T['Orari negozio']=T['Orari negozio'].map(x=>x.slice(0,4));r=M.inspect(D,T);a.deepEqual(r.errors,[]);a.deepEqual(F.general(r.next.scheduler_cfg,'LUN','pre'),{minuti:60,min:2},'7: file vecchio = invariato');
T=M.tables(D,2027);T['Orari negozio'][1][4]=50;r=M.inspect(D,T);a.ok(r.errors.some(e=>/passi di 15/.test(e.message)),'7: errore segnalato');
console.log('PASS 7 Excel unico: colonne facoltative, andata e ritorno, modifica, file vecchio, errore');
