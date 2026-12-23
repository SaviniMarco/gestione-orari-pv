'use strict';
// Excel unico del negozio (T-269, richiesta Marco 11/12), solo dati sintetici: un file con tutti i dati inseriti a mano
// (negozio, orari, regole, presidio per fascia, reparti, dipendenti, turni A/B/C, dipendenti altro, ferie e assenze, dati
// dell'anno). Verifica: andata e ritorno senza differenze; cella vuota = invariato; «-» cancella; persone assenti dal file
// non eliminate; 2026 e 2027 caricati uno dopo l'altro restano entrambi; settimana a cavallo d'anno legge ogni giorno dal
// suo anno; errori chiari (codice regola inventato, matricola sconosciuta, tipo di assenza) senza salvataggio.
const a=require('node:assert/strict');
const M=require('../app/master98.js'),X=require('../app/annuale98.js'),B=require('../app/productivity86.js'),G=require('../app/calendario330.js');
const JSZip=require('../app/jszip.min.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const grp=n=>({nome:n,righe:2,min_persone:1,vincolo_min_attivo:true});
const blank=()=>({nome_pv:'Negozio prova',codice_negozio:'T001',nome_manager:'Direttore prova',patrono_data:'06-24',patrono_nome:'San Giovanni',
 week_start:'2026-12-28',week_status_by_week:{},entries:{},_dipOrdine:[],produttivita:{},ferie_annuali:{},
 gruppi_presidio:[grp('CASSA'),grp('VENDITA')],
 turni_db:{'ROSSI ANNA':{nome:'ROSSI ANNA',cognome:'ROSSI',nome_dip:'ANNA',matricola:'001',fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'CASSA',fless:true,wk_disponibile:true},
  'BIANCHI LUCA':{nome:'BIANCHI LUCA',cognome:'BIANCHI',nome_dip:'LUCA',matricola:'002',fte:24,giorni_lav_contratto:4,riposi_min:3,gruppo_presidio:'VENDITA',fless:true,wk_disponibile:true}},
 scheduler_cfg:{apertura:'09:00',chiusura:'20:00',apertura_gg:{LUN:'09:00',SAB:'09:00'},chiusura_gg:{LUN:'20:00',SAB:'21:00'},chiuso_gg:{DOM:true},presidio_min_default:3,
  rules_v61:{vincoli:{presidio_min_generale:'hard',riposi_consecutivi:'soft'},limiti:{min_ore_turno:3,presidio_min_default:3}},
  solver_strategy:{mode:'heavy_colab',gran_slot_final:15,tempo_max_a_min:25,tempo_max_b_min:12,n_workers:2},money_time_v100:{mode:'auto',soglia:80},
  zucchetti_profile:{date_format:'DD/MM/YYYY',confirmed:true}}});
const at=(T,sheet,first,col)=>{const i=T[sheet].findIndex(r=>String(r[0])===String(first));a.ok(i>0,sheet+' '+first);return [i,T[sheet][0].indexOf(col)];};
const set=(T,sheet,first,col,v)=>{const [i,j]=at(T,sheet,first,col);a.ok(j>=0,sheet+' col '+col);T[sheet][i][j]=v;};
const rule=(T,code,v)=>{const i=T.Regole.findIndex(r=>r[4]===code);a.ok(i>0,code);T.Regole[i][2]=v;};
const st=blank();
// assenza già presente (ferie 2 giorni) e un dato 2026 del libro annuale
st.ferie_annuali={2026:{'ROSSI ANNA':{'2026-08-10':{tipo:'ferie',ore:8,stato:'approvato',note:''},'2026-08-11':{tipo:'ferie',ore:8,stato:'approvato',note:''}}}};
B.apply(B.book(st.produttivita),2026,[{path:['traffic','1|10:00|LUN'],old:undefined,value:{value:40,from:600,to:660}}],'prova');

// ---------- 1. modello completo e andata/ritorno senza differenze ----------
(async()=>{
const T=M.tables(st,2026);
for(const n of ['Istruzioni','Anno','Negozio','Orari negozio','Regole','Presidio per fascia','Reparti','Fasce reparto','Regole reparto','Dipendenti','Turni ABC','Dipendenti altro','Ferie e assenze','Giorni','Settimane','Ingressi','Periodi','Festività'])a.ok(T[n],'foglio '+n);
a.ok(T.Istruzioni.some(r=>/PER UN’AI/.test(r[0])),'istruzioni per l’AI');a.ok(T.Istruzioni.some(r=>/NON SONO NEL FILE/.test(r[0])),'dichiara cosa resta fuori');
a.deepEqual(T['Ferie e assenze'].slice(1).map(r=>r.slice(0,5)),[['001','ROSSI ANNA','Ferie','10/08/2026','11/08/2026']],'giorni consecutivi uguali = una riga');
a.equal(T.Negozio.find(r=>r[0]==='Patrono (GG/MM)')[1],'24/06');
a.equal(T.Regole.find(r=>r[4]==='rules_v61.vincoli.presidio_min_generale')[2],'Obbligatoria');
let r=M.inspect(st,T);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.deepEqual(r.changes,[],JSON.stringify(r.changes.slice(0,5)));
// stesso giro passando dal file xlsx vero (scrittura + lettura)
const zip=await JSZip.loadAsync(await M.write(T,JSZip,'nodebuffer'));
a.ok(zip.file('xl/workbook.xml'));const wb=await zip.file('xl/workbook.xml').async('string');a.ok(/name="Ferie e assenze"/.test(wb)&&/name="Regole"/.test(wb));
console.log('PASS modello con 18 fogli, istruzioni per l’AI, andata e ritorno senza differenze');

// ---------- 2. modifiche in tutti i fogli; cella vuota = invariato; «-» cancella; persone assenti non eliminate ----------
const T2=M.tables(st,2026);
set(T2,'Negozio','Store manager','Valore','Nuovo direttore');set(T2,'Negozio','Ore settimanali di un tempo pieno','Valore',38);set(T2,'Negozio','Nome del patrono','Valore','-');
set(T2,'Orari negozio','Sabato','Chiusura','22:00');set(T2,'Orari negozio','Domenica','Aperto','Sì');set(T2,'Orari negozio','Domenica','Apertura','10:00');set(T2,'Orari negozio','Domenica','Chiusura','19:00');
rule(T2,'presidio_min_default',4);rule(T2,'rules_v61.vincoli.riposi_consecutivi','Obbligatoria');rule(T2,'rules_v61.limiti.min_ore_turno','3,5');
rule(T2,'money_time_v100.mode','Mista');rule(T2,'solver_strategy.gran_slot_final',30);rule(T2,'zucchetti_profile.date_format','AAAA-MM-GG');
set(T2,'Presidio per fascia','18:00','SAB',5);
// Dipendenti: tolgo BIANCHI dal foglio (non deve sparire) e aggiungo una persona nuova
T2.Dipendenti=T2.Dipendenti.filter(r=>r[0]!=='002');const H=T2.Dipendenti[0],np=H.map(h=>({Matricola:'003',Cognome:'Verdi',Nome:'Sara','Ore settimanali':30,Reparto:'VENDITA','Tipo orario':'Flessibile','Giorni di lavoro':5}[h]??''));T2.Dipendenti.push(np);
T2['Dipendenti altro'].push(['003','','A mano dal direttore','No','','2','','']);
set(T2,'Dipendenti altro','001','Max chiusure a settimana',3);
T2['Ferie e assenze'].push(['003','','Ferie','28/12/2026','02/01/2027','','','','','Natale','']);
T2['Ferie e assenze'].push(['001','','Permesso a ore','15/01/2026','','14:00','18:00','','In attesa','','']);
T2['Ferie e assenze'].push(['001','','','11/08/2026','','','','','','','Sì']);
set(T2,'Giorni','25/12/2026','Chiuso','Sì');
r=M.inspect(st,T2);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.equal(r.ready,true);
const n=r.next;
a.equal(n.nome_manager,'Nuovo direttore');a.equal(n.ore_full_time,38);a.equal(n.patrono_nome,'');a.equal(n.nome_pv,'Negozio prova','cella vuota = invariato');
a.equal(n.scheduler_cfg.chiusura_gg.SAB,'22:00');a.equal(n.scheduler_cfg.chiuso_gg.DOM,false);a.equal(n.scheduler_cfg.apertura_gg.DOM,'10:00');a.equal(n.scheduler_cfg.chiusura_gg.LUN,'20:00');
a.equal(n.scheduler_cfg.presidio_min_default,4);a.equal(n.scheduler_cfg.rules_v61.limiti.presidio_min_default,4,'come Regole e presidi: limite allineato');
a.equal(n.scheduler_cfg.rules_v61.vincoli.riposi_consecutivi,'hard');a.equal(n.scheduler_cfg.rules_v61.limiti.min_ore_turno,3.5);
a.equal(n.scheduler_cfg.money_time_v100.mode,'misto');a.equal(n.scheduler_cfg.solver_strategy.gran_slot_final,30);
a.deepEqual([n.scheduler_cfg.zucchetti_profile.date_format,n.scheduler_cfg.zucchetti_profile.confirmed],['YYYY-MM-DD',false],'formato data cambiato = profilo da verificare');
a.equal(n.scheduler_cfg.presidio_min_fasce.SAB['18:00'],5);
a.ok(n.turni_db['BIANCHI LUCA'],'persona assente dal file non eliminata');a.ok(n.turni_db['Verdi Sara']||n.turni_db['VERDI SARA'],'persona nuova');
const verdi=Object.values(n.turni_db).find(p=>p.matricola==='003');a.equal(verdi.pianificazione,'manuale');a.equal(verdi.max_aperture_sett,2);
a.equal(n.turni_db['ROSSI ANNA'].max_chiusure_sett,3);
const vn=verdi.nome;a.equal(n.ferie_annuali[2026][vn]['2026-12-28'].tipo,'ferie');a.equal(n.ferie_annuali[2027][vn]['2027-01-02'].note,'Natale','assenza a cavallo d’anno: ogni giorno nel suo anno');
a.equal(n.ferie_annuali[2026][vn]['2026-12-28'].ore,6,'ore al giorno = contratto ÷ giorni');
const pe=n.ferie_annuali[2026]['ROSSI ANNA']['2026-01-15'];a.deepEqual([pe.tipo,pe.ore,pe.stato,pe.fascia_dal,pe.fascia_al],['permesso_ore',4,'da_approvare','14:00','18:00']);
a.equal(n.ferie_annuali[2026]['ROSSI ANNA']['2026-08-11'],undefined,'Elimina = Sì toglie il giorno');a.ok(n.ferie_annuali[2026]['ROSSI ANNA']['2026-08-10']);
a.equal(n.produttivita.annual86.years[2026].events['2026-12-25'].type,'Chiusura');
a.ok(r.changes.some(c=>c.area==='Regole'&&/Zucchetti/.test(c.text)));
a.equal(JSON.stringify(st.turni_db['ROSSI ANNA']).includes('max_chiusure'),false,'lo stato di partenza non cambia (anteprima su copia)');
// ricaricato sul nuovo stato: nessuna differenza
const T3=M.tables(n,2026);const again=M.inspect(n,T3);a.deepEqual(again.errors,[]);a.deepEqual(again.changes,[],JSON.stringify(again.changes.slice(0,5)));
console.log('PASS tutti i fogli applicati; vuoto = invariato; «-» cancella; persone assenti non eliminate; ricaricato = 0 differenze');

// ---------- 3. più file per più anni: 2026 oggi, 2027 domani, restano entrambi ----------
const f26=M.tables(n,2026);set(f26,'Ingressi',12,'LUN',70);// dicembre 2026, prima fascia
const s26=M.inspect(n,f26).next;
const f27=M.tables(s26,2027);a.equal(f27.Anno[1][1],2027);set(f27,'Ingressi',1,'VEN',55);// gennaio 2027
const W27=B.weeks(2027,'iso')[0].start;f27.Settimane[1][6]='130.000';
const r27=M.inspect(s26,f27);a.deepEqual(r27.errors,[]);a.equal(r27.year,2027);const s27=r27.next;
const y26=s27.produttivita.annual86.years[2026],y27=s27.produttivita.annual86.years[2027];
a.equal(y26.traffic['12|09:00|LUN'].value,70,'2026 conservato dopo il file 2027');a.equal(y26.traffic['1|10:00|LUN'].value,40);
a.equal(y27.traffic['1|09:00|VEN'].value,55);a.equal(y27.weeks[W27].budget.sales,130000);
// settimana 28/12/2026–03/01/2027: lunedì legge dicembre 2026, venerdì 1/1 legge gennaio 2027
a.equal(B.profile(s27.produttivita.annual86,'2026-12-28','LUN',540,600).value,70);
a.equal(B.profile(s27.produttivita.annual86,'2027-01-01','VEN',540,600).value,55);
a.equal(B.year('2026-12-28','iso'),2026,'la settimana appartiene all’anno commerciale 2026 (budget settimanale)');
// anagrafica e regole del file 2027 uguali: nessuna modifica fuori dall'anno
a.deepEqual(r27.changes.filter(c=>!['Settimane','Ingressi'].includes(c.area)),[]);
console.log('PASS 2026 e 2027 caricati in sequenza restano entrambi; settimana a cavallo d’anno legge ogni giorno dal suo anno');

// ---------- 3b. due file scaricati insieme e caricati insieme: il secondo non riporta indietro il primo ----------
const base=n,fa=M.tables(base,2026),fb=M.tables(base,2027);
rule(fa,'presidio_min_default',6);set(fa,'Dipendenti','001','Ore settimanali',36);
rule(fb,'rules_v61.limiti.min_ore_turno',4);set(fb,'Settimane',1,'BDG FTE',7);
let s1=M.inspect(base,M.onlyEdits(fa,M.tables(base,2026))).next;
const rb=M.inspect(s1,M.onlyEdits(fb,M.tables(base,2027)));a.deepEqual(rb.errors,[]);const sb=rb.next;
a.equal(sb.scheduler_cfg.presidio_min_default,6,'il secondo file (valore precompilato 4) non riporta indietro il primo');a.equal(sb.turni_db['ROSSI ANNA'].fte,36);
a.equal(sb.scheduler_cfg.rules_v61.limiti.min_ore_turno,4);a.equal(Object.values(sb.produttivita.annual86.years[2027].weeks)[0].budget.fte,7);
a.deepEqual(rb.changes.map(c=>c.area).sort(),['Regole','Settimane']);
// senza il filtro il secondo file avrebbe riportato il presidio a 4: è il caso che il filtro evita
a.equal(M.inspect(s1,fb).next.scheduler_cfg.presidio_min_default,4);
const old1=M.tables(base,2026);old1.Anno.find(r=>r[0]==='Scaricato il')[1]='2020-01-01 10:00';
a.ok(M.inspect({...base,master98_ultimo_import:'2026-12-11 10:00'},old1).warnings.some(w=>/scaricato il 2020-01-01 10:00, prima dell’ultimo caricamento/.test(w.message)),'avviso file vecchio');
console.log('PASS due file caricati insieme: dal secondo entrano solo le sue modifiche, non i valori precompilati');

// ---------- 4. errori chiari, niente salvato ----------
const bad=(mut,re)=>{const t=M.tables(st,2026);mut(t);const x=M.inspect(st,t);a.ok(x.errors.some(e=>re.test(e.message)),re+' → '+JSON.stringify(x.errors));a.equal(x.next,null);};
bad(t=>t.Regole.push(['Riposi','Inventata',5,'','rules_v61.limiti.inventata']),/sconosciuta/);
bad(t=>rule(t,'rules_v61.vincoli.riposi_consecutivi','Forse'),/scegli tra/);
bad(t=>rule(t,'rules_v61.limiti.min_ore_turno',20),/da 1 a 12/);
bad(t=>t['Ferie e assenze'].push(['999','','Ferie','01/02/2026','','','','','','','']),/Matricola «999» non presente/);
bad(t=>t['Ferie e assenze'].push(['001','','Vacanza','01/02/2026','','','','','','','']),/Tipo: scegli tra/);
bad(t=>t['Ferie e assenze'].push(['001','','Permesso a ore','01/02/2026','','','','','','','']),/Dalle/);
bad(t=>t['Ferie e assenze'].push(['001','','Ferie','05/02/2026','01/02/2026','','','','','','']),/dopo «Dal»/);
bad(t=>t['Dipendenti altro'].push(['777','','Automatica (Colab)','','','','','']),/non presente/);
bad(t=>set(t,'Orari negozio','Lunedì','Chiusura','08:00'),/dopo l’apertura/);
bad(t=>t.Negozio.push(['Colore preferito','blu','']),/sconosciuto/);
bad(t=>{delete t.Anno;},/Manca il foglio «Anno»/);
const x=M.inspect(st,{Foglio1:[['a','b'],[1,2]]});a.match(x.errors[0].message,/nessuno dei fogli/);
// reparto mancante: serve la conferma, come nell'import anagrafica
const t5=M.tables(st,2026);set(t5,'Dipendenti','001','Reparto','MAGAZZINO');let r5=M.inspect(st,t5);
a.deepEqual(r5.pending.missing,['MAGAZZINO']);a.equal(r5.next,null);r5=M.inspect(st,t5,{createMissing:true});a.equal(r5.ready,true);a.ok(r5.next.gruppi_presidio.some(g=>g.nome==='MAGAZZINO'));
console.log('PASS 12 casi di errore senza salvataggio; reparto mancante con conferma');

// ---------- 5. file vecchi: solo anagrafica (senza «Anno») e Excel dell'anno ----------
const onlyAnag={Dipendenti:M.tables(st,2026).Dipendenti};onlyAnag.Dipendenti[1][onlyAnag.Dipendenti[0].indexOf('Ore settimanali')]=36;
const ra=M.inspect(st,onlyAnag);a.deepEqual(ra.errors,[]);a.equal(ra.next.turni_db['ROSSI ANNA'].fte,36);a.equal(ra.year,null);
const yearOnly=X.tables(st,2027);yearOnly.Settimane[1][4]=9;const ry=M.inspect(st,yearOnly);a.deepEqual(ry.errors,[]);a.equal(ry.year,2027);
console.log('PASS accetta anche i file vecchi (anagrafica, Excel dell’anno)');
})().catch(e=>{console.error(e);process.exit(1);});
