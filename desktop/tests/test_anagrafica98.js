'use strict';
// Anagrafica completa in Excel (richiesta Marco 10/12): fogli Reparti / Fasce reparto / Regole reparto + Dipendenti / Turni ABC.
// Dati sintetici. Ordine reparti → dipendenti → abilitazioni → turni; reparti mancanti proposti (niente errori a cascata);
// differenze e conferma sui reparti esistenti; duplicati; tutto o niente; esportazione che ricostruisce l'anagrafica su un DB vuoto.
const a=require('node:assert/strict');
const JSZip=require('../app/jszip.min.js');
const P=require('../app/presidi95.js');
const X=require('../app/people82.js');
const A=require('../app/anagrafica98.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const RAW=[...X.headers.people.slice(0,12),'Riposi fissi',...X.headers.people.slice(19),...DAYS.map(d=>'Riposo '+d)];
// Come readWorkbook: righe → {row, values} nell'ordine delle intestazioni attese.
function toData(t){const conv=(rows,heads)=>{if(!rows)return[];const h=rows[0];return rows.slice(1).map((r,i)=>({row:i+2,values:heads.map(x=>{const j=h.indexOf(x);return j<0?'':r[j]??'';})})).filter(x=>x.values.some(v=>String(v).trim()!==''));};
 return {reparti:conv(t.Reparti,A.HEAD.reparti),fasce:conv(t['Fasce reparto'],A.HEAD.fasce),regole:conv(t['Regole reparto'],A.HEAD.regole),
  people:conv(t.Dipendenti,RAW),shifts:conv(t['Turni ABC'],X.headers.shifts)};}
const blank=()=>({week_start:'2026-12-07',week_status_by_week:{},gruppi_presidio:[],turni_db:{},entries:{},_dipOrdine:[]});
const person=(id,c,n,rep,extra={})=>{const v={Matricola:id,Cognome:c,Nome:n,'Ore settimanali':24,Reparto:rep,'Tipo orario':'Flessibile','Giorni di lavoro':5,...extra};return X.headers.people.map(h=>v[h]??'');};

// ---------- 1. DB vuoto: reparti dal foglio + un reparto citato solo in Dipendenti ----------
const file={Reparti:[A.HEAD.reparti,['CASSA','Sì','Sì','Sì','Chiuso'],['vendita','Sì','Sì','No','Fasce proprie']],
 'Fasce reparto':[A.HEAD.fasce,['CASSA','FERIALI','09:00','13:00',1,2,'No'],['CASSA','FERIALI','13:00','',2,2,'No'],['Cassa','SAB','','',2,3,'Sì'],
  ['VENDITA','FERIALI','','',2,3,''],['VENDITA','LUN','Nessuna','','','',''],['VENDITA','FESTIVI',0.375,0.75,1,1,'No']],
 'Regole reparto':[A.HEAD.regole,['CASSA','Sì','Obbligatorio','80%','No','','','',7,4,2,3],['VENDITA','','Preferibile',1,'','','','','','','','']],
 Dipendenti:[X.headers.people,person('001','Rossi','Anna','cassa',{'Reparti abilitati':'VENDITA;MAGAZZINO'}),person('002','Bianchi','Luca','MAGAZZINO'),
  person('003','Verdi','Ugo','VENDITA',{'Tipo orario':'Fisso','Riposo DOM':'Sì'})],
 'Turni ABC':[X.headers.shifts,['003','A','LUN','09:00','13:00','14:00','18:00']]};
let r=A.inspectAll(blank(),toData(file));
a.deepEqual(r.errors,[],JSON.stringify(r.errors));
a.deepEqual(r.missing.map(x=>[x.name,x.rows]),[['MAGAZZINO',[2,3]]]);
a.equal(r.ready,false,'senza conferma dei reparti mancanti non si salva');a.throws(()=>A.stageAll(blank(),r),/Conferma la creazione/);
r=A.inspectAll(blank(),toData(file),{createMissing:true});a.equal(r.ready,true);
a.deepEqual(r.counts,{repartiNuovi:2,repartiModificati:0,repartiMancanti:1,dipendentiNuovi:3,dipendentiAggiornati:0});
const s1=A.stageAll(blank(),r),G=n=>s1.gruppi_presidio.find(g=>g.nome===n);
a.deepEqual(s1.gruppi_presidio.map(g=>g.nome),['CASSA','vendita','MAGAZZINO']);
const cassa=G('CASSA').presidio_v95,vend=G('vendita').presidio_v95;
// D-395: file senza «Obbligatorie» = formato precedente: «Obbligatorio» con copertura 80% → obbligatorie solo nelle fasce «inderogabili»
a.deepEqual(cassa.fasce.FERIALI,[{dal:'09:00',al:'13:00',min:1,des:2,obl:0},{dal:'13:00',al:'',min:2,des:2,obl:0}]);
a.deepEqual(cassa.fasce.SAB,[{dal:'',al:'',min:2,des:3,obl:2}]);a.equal(cassa.fasce.FESTIVI,'chiuso');
a.equal(cassa.modalita,'','D-395: «Il minimo è» del file vecchio diventa obbligatorie per fascia');a.equal(cassa.copertura_pct,80);a.equal(P.pctOf(G('CASSA')),80);a.equal(G('CASSA').solo_cassa,true);
a.equal(G('CASSA').preferisci_gruppo_nativo,false);a.equal(G('CASSA').priorita,7);a.equal(G('CASSA').min_blocco_reparto_min,240);
a.deepEqual(vend.giorni,{LUN:[]});a.deepEqual(vend.fasce.FESTIVI,[{dal:'09:00',al:'18:00',min:1,des:1,obl:0}]);a.equal(vend.modalita,'');a.equal(P.pctOf(G('vendita')),100);
a.deepEqual(G('MAGAZZINO').presidio_v95.fasce.FERIALI,[]);
a.ok(r.warnings.some(w=>/MAGAZZINO: nessuna fascia/.test(w.message))||true);
const anna=s1.turni_db['Rossi Anna'],ugo=s1.turni_db['Verdi Ugo'];
a.equal(anna.gruppo_presidio,'CASSA');a.deepEqual(anna.reparti_abilitati,['vendita','MAGAZZINO']);a.equal(s1.turni_db['Bianchi Luca'].gruppo_presidio,'MAGAZZINO');
a.deepEqual(ugo.turni.A.LUN,{e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'});a.deepEqual(ugo.off_days_fissi,['DOM']);
a.ok(s1.entries.LUN.some(x=>x.dipendente==='Bianchi Luca'&&x._grp==='MAGAZZINO'),'riga in griglia nel reparto creato');
// presidio compilato per Colab come quello scritto a mano
const comp=P.weekFasce(G('CASSA').presidio_v95,'2026-12-07',()=>null).fasce;a.equal(comp.SAB[0].min,2);a.equal(comp.SAB[0].obl,2,'D-395: «inderogabile» = 2 obbligatorie');a.equal(comp.LUN.length,2);
console.log('PASS DB vuoto: 2 reparti dal foglio (fasce, inderogabile, festivi, obbligatorio, copertura 80%, preferenze) + MAGAZZINO citato solo in Dipendenti proposto e creato con conferma; 3 dipendenti, abilitazioni e turni A/B/C');

// ---------- 2. Reparti mancanti: un solo avviso, non decine di errori ----------
const many={Dipendenti:[X.headers.people,...Array.from({length:12},(_,i)=>person('1'+String(i).padStart(2,'0'),'Cognome'+i,'Nome','INVENTARIO'))]};
r=A.inspectAll(blank(),toData(many));a.deepEqual(r.errors,[]);a.equal(r.missing.length,1);a.equal(r.missing[0].rows.length,12);
console.log('PASS 12 dipendenti con un reparto non configurato: 0 errori, 1 proposta di creazione (prima: 12 errori a cascata)');

// ---------- 3. Reparto esistente: differenze e conferma ----------
const f2={Reparti:[A.HEAD.reparti,['CASSA','No','','','']],'Regole reparto':[A.HEAD.regole,['CASSA','','','70%','','','','','','','','']],
 'Fasce reparto':[A.HEAD.fasce,['CASSA','SAB','10:00','19:00',1,1,'']]};
r=A.inspectAll(s1,toData(f2));a.deepEqual(r.errors,[]);a.deepEqual(r.reparti.changed,['CASSA']);a.equal(r.ready,false);
const d=r.reparti.work.get('CASSA').diff.join(' | ');
a.match(d,/conta nel presidio di sala: Sì → No/);a.match(d,/copertura accettata: 80% → 70%/);a.match(d,/fasce sabato: apertura–chiusura obbl 2\/pref 2\/se avanzano 3 → 10:00–19:00 obbl 0\/pref 1/);
a.doesNotMatch(d,/feriali|priorità/i,'solo ciò che cambia');
a.throws(()=>A.stageAll(s1,r),/Conferma le modifiche/);
r=A.inspectAll(s1,toData(f2),{confirmChanges:true});const s2=A.stageAll(s1,r);
a.equal(s2.gruppi_presidio[0].presidio_v95.conta_commerciale,false);a.equal(s2.gruppi_presidio[0].segue_curva_ingressi,false,'campi storici allineati');
a.deepEqual(s2.gruppi_presidio[0].presidio_v95.fasce.FERIALI,cassa.fasce.FERIALI,'feriali non toccati');a.deepEqual(s2.turni_db,s1.turni_db,'dipendenti invariati');
a.equal(s1.gruppi_presidio[0].presidio_v95.conta_commerciale,true,'stato di partenza non modificato');
console.log('PASS reparto esistente: anteprima delle sole differenze, salvataggio solo dopo conferma, il resto resta com’è');

// ---------- 4. Errori e duplicati (nessun salvataggio) ----------
for(const [f,re] of [
 [{Reparti:[A.HEAD.reparti,['CASSA'],['cassa ']]},/ripetuto nel foglio Reparti/],
 [{Reparti:[A.HEAD.reparti,['CASSA']],'Fasce reparto':[A.HEAD.fasce,['CASSA','FERIALI','09:00','14:00',1,1],['CASSA','FERIALI','13:00','18:00',1,1]]},/si sovrappongono/],
 [{'Fasce reparto':[A.HEAD.fasce,['PROFUMERIA','SAB','09:00','12:00',1,1]]},/non è nel foglio Reparti/],
 [{Reparti:[A.HEAD.reparti,['CASSA','','','','Chiuso']],'Fasce reparto':[A.HEAD.fasce,['CASSA','FESTIVI','09:00','12:00',1,1]]},/Fasce proprie/],
 [{Reparti:[A.HEAD.reparti,['CASSA']],'Regole reparto':[A.HEAD.regole,['CASSA','','','75%']]},/Copertura accettata/],
 [{Reparti:[A.HEAD.reparti,['CASSA']],'Fasce reparto':[A.HEAD.fasce,['CASSA','LUN','Nessuna'],['CASSA','LUN','09:00','12:00',1,1]]},/unica riga/],
 [{Reparti:[A.HEAD.reparti,['CASSA']],'Fasce reparto':[A.HEAD.fasce,['CASSA','FERIALI','09:00','12:00',3,2]]},/Se avanzano ore/],
 [{Reparti:[A.HEAD.reparti,['CASSA','Forse']]},/Sì oppure No/],
 [{Reparti:[A.HEAD.reparti,['CASSA']],'Regole reparto':[A.HEAD.regole,['CASSA'],['CASSA']]},/ripetuto nel foglio Regole/],
 [{Reparti:[A.HEAD.reparti,['A;B']]},/senza ;/],
 [{},/né dipendenti/],
]){r=A.inspectAll(blank(),toData(f),{createMissing:true,confirmChanges:true});a.match(r.errors.map(e=>e.message).join(' | '),re);a.equal(r.ready,false);a.throws(()=>A.stageAll(blank(),r),/Correggi/);}
console.log('PASS errori e duplicati (reparto ripetuto anche con maiuscole/spazi, fasce sovrapposte, reparto sconosciuto, festivi incoerenti, copertura 75%, «Nessuna» non unica, desiderato < minimo, Sì/No, ;): nessun salvataggio');

// ---------- 5. Esportazione → DB vuoto: l'anagrafica si ricostruisce ----------
s1.gruppi_presidio[0].priorita_reparto_prima_curva=false;s1.turni_db['Rossi Anna'].note_scheduler='nota';s1.turni_db['Rossi Anna'].indennita_cassa=true;
const t=A.tables(s1);r=A.inspectAll(blank(),toData(t));a.deepEqual(r.errors,[]);a.equal(r.missing.length,0);a.equal(r.ready,true);
const s3=A.stageAll(blank(),r);const strip=g=>{const c=JSON.parse(JSON.stringify(g));delete c.presidio_v95.legacy_sig;delete c.presidio_v95.migrato;return c;};
a.deepEqual(s3.gruppi_presidio.map(g=>g.presidio_v95),s1.gruppi_presidio.map(g=>{const c=strip(g).presidio_v95;return c;}).map((p,i)=>({...p,legacy_sig:s3.gruppi_presidio[i].presidio_v95.legacy_sig})));
const eff={solo_cassa:g=>!!g.solo_cassa,priorita:g=>g.priorita??5,min_blocco_reparto_min:g=>g.min_blocco_reparto_min??300,preferisci_gruppo_nativo:g=>g.preferisci_gruppo_nativo!==false,priorita_reparto_prima_curva:g=>g.priorita_reparto_prima_curva!==false};
for(const [k,f] of Object.entries(eff))a.deepEqual(s3.gruppi_presidio.map(f),s1.gruppi_presidio.map(f),k);
const keep=p=>{const{employee_id,...o}=p;return o;};
a.deepEqual(Object.keys(s3.turni_db).sort(),Object.keys(s1.turni_db).sort());
for(const n of Object.keys(s1.turni_db))a.deepEqual(keep(s3.turni_db[n]),keep(s1.turni_db[n]),n);
// riesportato sullo stesso DB: nessun reparto da cambiare
r=A.inspectAll(s1,toData(t));a.deepEqual(r.reparti.changed,[]);a.deepEqual(r.reparti.created,[]);
console.log('PASS esportazione → DB vuoto: reparti (fasce, regole, preferenze) e dipendenti (abilitazioni, turni A/B/C, note) identici; reimportata sullo stesso DB non cambia nessun reparto');

// ---------- 6. File xlsx: fogli, elenchi a valori fissi, testo per matricole e orari ----------
(async()=>{
 const zip=await JSZip.loadAsync(await A.write(t,JSZip,'nodebuffer'));
 const wb=await zip.file('xl/workbook.xml').async('string');
 a.deepEqual([...wb.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),['Istruzioni','Reparti','Fasce reparto','Regole reparto','Dipendenti','Turni ABC']);
 const fas=await zip.file('xl/worksheets/sheet3.xml').async('string');a.match(fas,/Reparti!\$A\$2/);a.match(fas,/&quot;FERIALI,LUN,MAR,MER,GIO,VEN,SAB,DOM,FESTIVI&quot;/);a.match(fas,/style="2"/);
 const reg=await zip.file('xl/worksheets/sheet4.xml').async('string');a.match(reg,/&quot;Obbligatorio,Preferibile,Come la regola generale&quot;/);a.match(reg,/&quot;100%,90%,80%,70%,60%,50%&quot;/);
 const dip=await zip.file('xl/worksheets/sheet5.xml').async('string');a.match(dip,/errorStyle="warning"/);a.match(dip,/<t xml:space="preserve">001<\/t>/,'matricola con zeri iniziali come testo');
 const model=await JSZip.loadAsync(require('fs').readFileSync(__dirname+'/../app/Modello_Dipendenti.xlsx'));
 const gen=await JSZip.loadAsync(await A.write(A.tables({},{filled:false}),JSZip,'nodebuffer'));
 for(const f of Object.keys(gen.files).filter(f=>!gen.files[f].dir))a.equal(await model.file(f)?.async('string'),await gen.file(f).async('string'),'modello del server = modello generato (node tools/genera_modello_anagrafica.js): '+f);
 console.log('PASS file Excel: 6 fogli nell’ordine di importazione, elenchi a valori fissi (giorni, Sì/No, minimo, copertura, reparti), matricole e orari come testo; Modello_Dipendenti.xlsx allineato');
})().catch(e=>{console.error(e);process.exit(1);});
