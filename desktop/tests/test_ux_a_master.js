'use strict';
// Revisione UX/UI 15/12, blocco A (dati sintetici): Excel unico portato su un'installazione NUOVA.
// 3.2 il reparto segnaposto «GRUPPO 1» dell'installazione sparisce SOLO se nessun dato lo usa e il file non lo elenca;
//     un «GRUPPO 1» usato da una persona o elencato nel file resta. UX-A: codici attività di un'altra installazione
//     (att-001…) non bloccano l'importazione: stessa attività per nome o nuova attività con quel codice.
const a=require('node:assert/strict');
const M=require('../app/master98.js'),R=require('../app/risorse100.js');
const grp=(n,x={})=>({nome:n,righe:2,min_persone:1,vincolo_min_attivo:true,...x});
const person=(n,m,g)=>({nome:n,cognome:n.split(' ')[0],nome_dip:n.split(' ')[1],matricola:m,fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:g,fless:true,wk_disponibile:true});
const cfg=()=>({apertura:'09:00',chiusura:'20:00',chiuso_gg:{},presidio_min_default:2,rules_v61:{vincoli:{},limiti:{min_ore_turno:3}},zucchetti_profile:{date_format:'DD/MM/YYYY',confirmed:true}});
const shop=()=>({nome_pv:'Negozio prova',codice_negozio:'T001',nome_manager:'Direttore prova',week_start:'2026-12-14',week_status_by_week:{},entries:{},_dipOrdine:[],produttivita:{},ferie_annuali:{},
 gruppi_presidio:[grp('CASSA'),grp('VENDITA')],turni_db:{'ROSSI ANNA':person('ROSSI ANNA','001','CASSA'),'BIANCHI LUCA':person('BIANCHI LUCA','002','VENDITA')},scheduler_cfg:cfg()});
// installazione nuova: come _defaultState di index.html (reparto segnaposto + posti vuoti in griglia)
const fresh=()=>({week_start:'2026-12-14',week_status_by_week:{},entries:{LUN:[{dipendente:'',_grp:'GRUPPO 1'},{dipendente:'',_grp:'GRUPPO 1'}]},_dipOrdine:[],produttivita:{},ferie_annuali:{},
 gruppi_presidio:[grp('GRUPPO 1',{_segnaposto:true})],turni_db:{},scheduler_cfg:cfg()});
const names=s=>(s.gruppi_presidio||[]).map(g=>g.nome);
const src=shop();
// attività con codici dell'installazione di origine (anche matrice) e persone assegnate
const P=ab=>({obbligatorie:[],preferenziali:[],abilitate:ab,escluse:[],responsabili:[]}),RIC=g=>({tipo:'giorni',giorni:g,ogni_n:1,inizio:'',date:[],giorno_mese:1});
for(const x of [{nome:'Scarico merce',modalita:'fissa',ora_da:'07:30',ora_a:'09:30',persone_min:1,persone_desiderate:1,persone_max:2,ricorrenza:RIC(['LUN']),persone:P(['ROSSI ANNA'])},
 {nome:'Riassortimento',modalita:'matrice',ricorrenza:RIC([]),matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{MAR:[{da:'07:30',a:'08:30',min:2,des:2,max:2}]}},persone:P(['BIANCHI LUCA'])}]){
 const r=R.upsert(src,R.blank(x));a.ok(!r?.errors?.length,JSON.stringify(r?.errors||''));}
const T=M.tables(src,2026);
const codes=(T['Attività']||[]).slice(1).map(r=>r[0]).filter(Boolean);a.ok(codes.length>=2,'codici attività nel file: '+codes);
(async()=>{
// 1. installazione nuova + file con reparti veri: segnaposto tolto, posti vuoti del segnaposto tolti, attività create coi codici del file
let r=M.inspect(fresh(),T,{createMissing:true});
a.deepEqual(r.errors,[],'nessun errore: '+JSON.stringify(r.errors.slice(0,5)));
a.deepEqual(names(r.next).sort(),['CASSA','VENDITA'],'GRUPPO 1 inutilizzato tolto');
a.ok(r.changes.some(c=>/segnaposto/.test(c.text)),'la modifica è dichiarata in anteprima');
a.ok(!(r.next.entries.LUN||[]).some(x=>x._grp==='GRUPPO 1'),'righe vuote del segnaposto tolte');
const cat=r.next.attivita_v100?.catalogo||[];
a.deepEqual(cat.map(x=>x.nome).sort(),['Riassortimento','Scarico merce']);
for(const c of codes)a.ok(cat.some(x=>x.id===c),'codice conservato '+c);
a.ok(cat.find(x=>x.nome==='Scarico merce').persone?.abilitate?.includes('ROSSI ANNA'),'persone attività');
a.ok(cat.find(x=>x.nome==='Riassortimento').matrice?.giorni?.MAR?.length,'fasce matrice');
// 2. stessa attività già presente con codice diverso: usa quella per nome (nessun doppione)
const f2=fresh();R.upsert(f2,R.blank({nome:'Scarico merce',modalita:'fissa',ora_da:'07:00',ora_a:'08:00',persone_min:1,persone_desiderate:1,persone_max:1,ricorrenza:RIC(['GIO']),persone:P([])}));
const oldId=f2.attivita_v100.catalogo[0].id;
// programma con attività proprie: un codice sconosciuto con un nome nuovo resta un errore (regola di test_ev_excel)
r=M.inspect(f2,T,{createMissing:true});a.ok(r.errors.some(e=>/att-002.*sconosciuto/.test(e.message))&&r.next===null,'nome nuovo + codice sconosciuto = errore: '+JSON.stringify(r.errors.slice(0,3)));
R.upsert(f2,R.blank({nome:'Riassortimento',modalita:'fissa',ora_da:'07:00',ora_a:'08:00',persone_min:1,persone_desiderate:1,persone_max:1,ricorrenza:RIC(['MAR']),persone:P([])}));
r=M.inspect(f2,T,{createMissing:true});a.deepEqual(r.errors,[],JSON.stringify(r.errors.slice(0,5)));
a.equal(r.next.attivita_v100.catalogo.filter(x=>x.nome==='Scarico merce').length,1,'nessun doppione');
a.ok(r.next.attivita_v100.catalogo.some(x=>x.id===oldId&&x.nome==='Scarico merce'),'attività esistente aggiornata');
// 3. GRUPPO 1 usato da una persona (non nel file): resta
const f3=fresh();f3.turni_db['VERDI GINO']=person('VERDI GINO','099','GRUPPO 1');
r=M.inspect(f3,T,{createMissing:true});a.deepEqual(r.errors,[],JSON.stringify(r.errors.slice(0,5)));
a.ok(names(r.next).includes('GRUPPO 1'),'GRUPPO 1 usato resta');a.ok(!r.changes.some(c=>/segnaposto/.test(c.text)));
// 4. GRUPPO 1 elencato nel file come reparto vero: resta
const s4=shop();s4.gruppi_presidio.push(grp('GRUPPO 1'));s4.turni_db['VERDI GINO']=person('VERDI GINO','099','GRUPPO 1');
r=M.inspect(fresh(),M.tables(s4,2026),{createMissing:true});a.deepEqual(r.errors,[],JSON.stringify(r.errors.slice(0,5)));
a.ok(names(r.next).includes('GRUPPO 1'),'GRUPPO 1 nel file resta');
// 5. negozio già configurato (nessun reparto creato): mai toccato
const s5=shop();s5.gruppi_presidio.push(grp('GRUPPO 1'));
r=M.inspect(s5,M.tables(shop(),2026),{createMissing:true});a.ok(names(r.next).includes('GRUPPO 1'),'reparto esistente mai cancellato');
// 6. codice non valido: errore chiaro
const T6=M.tables(src,2026);T6['Attività'][1][0]='att 001 !';
r=M.inspect(fresh(),T6,{createMissing:true});a.ok(r.errors.some(e=>/odice/.test(e.message)),'codice non valido segnalato: '+JSON.stringify(r.errors.slice(0,3)));
console.log('PASS test_ux_a_master');})().catch(e=>{console.error(e);process.exit(1);});
