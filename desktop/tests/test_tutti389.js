'use strict';
// D-389 (Marco 20/12, scheda «Sì, anche i nuovi assunti»): «Tutti» in un'attività = chiunque, anche chi verrà assunto,
// tranne gli esclusi. È una scelta esplicita (D-386 resta: nessuno indicato = attività ferma). Stessa regola nel calcolo
// (blocco per Colab), nell'editor matrice, nell'elenco «da completare» e nell'Excel unico (colonna «Tutti abilitati»).
const a=require('node:assert/strict'),path=require('path');const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));const R=require(app('risorse100.js'));global.GOPVRisorse=R;global.GOPV95Presidi=require(app('presidi95.js'));
const X=require(app('matrice100.js')),M=require(app('master98.js'));
const P=(c,n,m)=>({nome:c+' '+n,cognome:c,nome_dip:n,matricola:m,fte:40,giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'VENDITA',fless:true,wk_disponibile:true});
const W='2027-03-01',D={nome_pv:'Prova',week_start:W,week_status_by_week:{},entries:{},ferie_annuali:{},produttivita:{},gruppi_presidio:[{nome:'VENDITA',righe:2,min_persone:1}],
 scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{}},turni_db:{'ROSSI ANNA':P('ROSSI','ANNA','001'),'BIANCHI LUCA':P('BIANCHI','LUCA','002'),'VERDI SARA':P('VERDI','SARA','003')}};
['LUN','MAR','MER','GIO','VEN','SAB','DOM'].forEach(g=>D.entries[g]=[]);
R.upsert(D,R.blank({id:'sc',nome:'Scarico merce',modalita:'fissa',ora_da:'09:00',ora_a:'11:00',ricorrenza:{tipo:'giorni',giorni:['LUN']},persone:{tutti:true,abilitate:[],obbligatorie:[],preferenziali:[],escluse:['VERDI SARA'],responsabili:[]}}));
R.upsert(D,R.blank({id:'vi',nome:'Visual',modalita:'fissa',ora_da:'14:00',ora_a:'16:00',ricorrenza:{tipo:'giorni',giorni:['MAR']}}));
const h={dbFor:n=>D.turni_db[n]||{}},en=id=>Object.keys(D.turni_db).filter(n=>R.enabledFor(R.byId(D,id),n,h));
// 1. Tutti: tutte le persone tranne gli esclusi; non è «da completare»
a.deepEqual(en('sc'),['ROSSI ANNA','BIANCHI LUCA'],'1: tutti tranne l’escluso');a.equal(R.needsPeople(R.byId(D,'sc')),false);a.equal(R.allEnabled(R.byId(D,'sc')),true);
a.deepEqual(X.eligible(R.byId(D,'sc'),Object.keys(D.turni_db)),['ROSSI ANNA','BIANCHI LUCA'],'1: editor matrice con la stessa regola');
// 2. D-386 invariata: senza persone e senza «Tutti» resta ferma
a.deepEqual(en('vi'),[]);a.deepEqual(R.toComplete(D).map(x=>x.id),['vi'],'2: solo Visual da completare');
// 3. nuovo assunto: entra da solo, senza toccare l'attività
D.turni_db['NERI PAOLO']=P('NERI','PAOLO','004');
a.deepEqual(en('sc'),['ROSSI ANNA','BIANCHI LUCA','NERI PAOLO'],'3: il nuovo assunto è abilitato');
const sb=R.solverBlock(D,{gran:15});a.deepEqual(sb.map(b=>b.id),['sc'],'3: Colab riceve solo l’attività con persone');
a.deepEqual(sb[0].abilitati.sort(),['BIANCHI LUCA','NERI PAOLO','ROSSI ANNA'],'3: abilitati per Colab, escluso tolto');
// 4. obbligatoria con Tutti: resta obbligatoria e gli altri restano abilitati
R.byId(D,'sc').persone.obbligatorie=['BIANCHI LUCA'];a.deepEqual(en('sc'),['ROSSI ANNA','BIANCHI LUCA','NERI PAOLO'],'4: obbligatoria + tutti');
// 5. Excel unico: andata e ritorno senza differenze; «No» toglie Tutti (e la riporta da completare se non ci sono persone)
const T=M.tables(D,2027);const j=T['Attività'][0].indexOf('Tutti abilitati');a.ok(j>=0,'5: colonna presente');
const rs=T['Attività'].find(r=>String(r[0])==='sc');a.equal(rs[j],'Sì');
let r=M.inspect(D,T);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.deepEqual(r.changes,[],JSON.stringify(r.changes));
const T2=M.tables(D,2027);T2['Attività'].find(x=>String(x[0])==='sc')[j]='No';r=M.inspect(D,T2);a.deepEqual(r.errors,[]);
a.ok(r.changes.some(c=>/solo le persone indicate/.test(c.text)),JSON.stringify(r.changes));a.equal(!!R.byId(r.next,'sc').persone.tutti,false);
const T3=M.tables(D,2027);T3['Attività'].find(x=>String(x[0])==='vi')[j]='Sì';r=M.inspect(D,T3);a.equal(R.toComplete(r.next).length,0,'5: Visual con Tutti non è più da completare');
// 6. file Excel senza la colonna (modello precedente): Tutti invariato
const T4=M.tables(D,2027);T4['Attività']=T4['Attività'].map(x=>x.filter((_,i)=>i!==j));r=M.inspect(D,T4);a.deepEqual(r.errors,[]);a.equal(R.byId(r.next,'sc').persone.tutti,true,'6: invariato');
console.log('test_tutti389: 6 scenari PASS');
